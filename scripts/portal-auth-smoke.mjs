// Portal Auth smoke test against the LOCAL Supabase stack (npx supabase start). Never point it at a
// hosted project: it creates and deletes a user and runs the first-admin bootstrap.
//
//   node scripts/portal-auth-smoke.mjs        (or: npm run test:portal-auth)
//
// Checks, through the real Auth and Data APIs (not synthetic JWT claims):
//   1. public sign-up is rejected (invite-only);
//   2. an invited user accepts the invite, sets a password, and is made admin by the bootstrap;
//   3. password sign-in gives aal1, and at aal1 admin-only data comes back empty;
//   4. TOTP enrolment + challenge + verify gives aal2 with a fresh totp amr entry;
//   5. at aal2 the same admin-only query returns rows; a wrong TOTP code is refused.
import { execFileSync, execSync } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";

const PROJECT_ID = "hudson-smart-installs"; // supabase/config.jsonc project_id
const DB_CONTAINER = `supabase_db_${PROJECT_ID}`;
const EMAIL = "portal.smoke.admin@example.test";
const SIGNUP_EMAIL = "portal.smoke.signup@example.test";

let failures = 0;
function check(ok, label, detail = "") {
  console.log(`${ok ? "ok    " : "FAILED"} ${label}${detail ? `  (${detail})` : ""}`);
  if (!ok) failures++;
}

function status() {
  const out = execSync("npx supabase status -o json", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const s = JSON.parse(out.slice(out.indexOf("{")));
  const api = new URL(s.API_URL);
  if (!["127.0.0.1", "localhost"].includes(api.hostname)) throw new Error(`refusing to run against ${api.hostname}`);
  return { api: s.API_URL, anon: s.ANON_KEY, service: s.SERVICE_ROLE_KEY };
}

function sql(query) {
  return execFileSync("docker", ["exec", DB_CONTAINER, "psql", "-U", "postgres", "-d", "postgres", "-Atq", "-v", "ON_ERROR_STOP=1", "-c", query], {
    encoding: "utf8",
  }).trim();
}

function cleanup() {
  const ids = sql(`select string_agg(quote_literal(id::text), ',') from auth.users where email in ('${EMAIL}', '${SIGNUP_EMAIL}')`);
  if (!ids) return;
  sql(`delete from auth.users where id::text in (${ids}); delete from public.audit_log where row_id in (${ids}) or actor_id::text in (${ids});`);
}

async function call(cfg, path, { method = "GET", token, key = cfg.anon, body } = {}) {
  const res = await fetch(cfg.api + path, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${token ?? key}`,
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, json };
}

function claims(jwt) {
  return JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString("utf8"));
}

// RFC 6238 TOTP (SHA-1, 6 digits, 30 s), as authenticator apps compute it.
function base32(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of secret.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, "0");
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}
function totp(secret, at = Date.now()) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 1000 / 30)));
  const h = createHmac("sha1", base32(secret)).update(counter).digest();
  const o = h[h.length - 1] & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

async function main() {
  const cfg = status();
  cleanup();
  if (sql("select count(*) from public.profiles where role = 'admin' and active") !== "0") {
    throw new Error("the local database already has an active admin; run `npx supabase db reset` first");
  }

  // 1. Public sign-up is off.
  const signup = await call(cfg, "/auth/v1/signup", { method: "POST", body: { email: SIGNUP_EMAIL, password: randomBytes(12).toString("hex") } });
  check(signup.status >= 400 && signup.status < 500, "public sign-up is rejected", `${signup.status} ${signup.json?.error_code ?? signup.json?.code ?? ""}`);
  check(sql(`select count(*) from auth.users where email = '${SIGNUP_EMAIL}'`) === "0", "no user was created by the sign-up attempt");

  // 2. Invite (server side, secret key), accept, set a password, bootstrap to admin.
  const invite = await call(cfg, "/auth/v1/admin/generate_link", { method: "POST", key: cfg.service, body: { type: "invite", email: EMAIL } });
  check(invite.status === 200, "admin can create an invitation", String(invite.status));
  const accepted = await call(cfg, "/auth/v1/verify", { method: "POST", body: { type: "invite", token_hash: invite.json?.hashed_token ?? invite.json?.properties?.hashed_token } });
  check(accepted.status === 200 && !!accepted.json?.access_token, "the invitation link signs the user in", String(accepted.status));
  const password = randomBytes(16).toString("base64url");
  const setPw = await call(cfg, "/auth/v1/user", { method: "PUT", token: accepted.json.access_token, body: { password } });
  check(setPw.status === 200, "the invited user sets a password", String(setPw.status));
  const adminId = sql(`select private.bootstrap_admin('${EMAIL}')`);
  check(/^[0-9a-f-]{36}$/.test(adminId), "first-admin bootstrap succeeds on a database without an admin");

  // 3. Password sign-in: aal1, no admin data.
  const signin = await call(cfg, "/auth/v1/token?grant_type=password", { method: "POST", body: { email: EMAIL, password } });
  check(signin.status === 200, "invited admin signs in with the password", String(signin.status));
  const aal1 = signin.json.access_token;
  check(claims(aal1).aal === "aal1", "password sign-in is aal1");
  const auditAal1 = await call(cfg, `/rest/v1/audit_log?select=id&row_id=eq.${adminId}`, { token: aal1 });
  check(auditAal1.status === 200 && Array.isArray(auditAal1.json) && auditAal1.json.length === 0, "at aal1 audit_log returns nothing", JSON.stringify(auditAal1.json));

  // 4. TOTP enrolment, challenge, verify.
  const factor = await call(cfg, "/auth/v1/factors", { method: "POST", token: aal1, body: { factor_type: "totp", friendly_name: "smoke" } });
  check(factor.status === 200 && !!factor.json?.totp?.secret, "TOTP enrolment is enabled", `${factor.status} ${factor.json?.msg ?? factor.json?.message ?? ""}`);
  const secret = factor.json.totp.secret;

  const badChallenge = await call(cfg, `/auth/v1/factors/${factor.json.id}/challenge`, { method: "POST", token: aal1 });
  const badCode = totp(secret, Date.now() - 10 * 60 * 1000); // a code from 10 minutes ago
  const bad = await call(cfg, `/auth/v1/factors/${factor.json.id}/verify`, { method: "POST", token: aal1, body: { challenge_id: badChallenge.json?.id, code: badCode } });
  check(bad.status >= 400, "a wrong TOTP code is refused", String(bad.status));

  const challenge = await call(cfg, `/auth/v1/factors/${factor.json.id}/challenge`, { method: "POST", token: aal1 });
  check(challenge.status === 200, "TOTP challenge created", String(challenge.status));
  const verified = await call(cfg, `/auth/v1/factors/${factor.json.id}/verify`, { method: "POST", token: aal1, body: { challenge_id: challenge.json.id, code: totp(secret) } });
  check(verified.status === 200 && !!verified.json?.access_token, "TOTP verify succeeds", String(verified.status));
  const aal2 = verified.json.access_token;
  const c2 = claims(aal2);
  const totpAmr = (c2.amr ?? []).find((m) => m.method === "totp");
  check(c2.aal === "aal2", "after TOTP the session is aal2");
  check(!!totpAmr && Date.now() / 1000 - totpAmr.timestamp < 120, "the amr claim carries a fresh totp timestamp (used by is_admin)");
  check(!!c2.session_id, "the token carries session_id (used by session_ok)");

  // 5. aal2: admin-only data is visible through the Data API.
  const auditAal2 = await call(cfg, `/rest/v1/audit_log?select=id,table_name,action&row_id=eq.${adminId}`, { token: aal2 });
  check(auditAal2.status === 200 && Array.isArray(auditAal2.json) && auditAal2.json.some((r) => r.table_name === "profiles"),
    "at aal2 audit_log returns the bootstrap record", JSON.stringify(auditAal2.json));
  const anonAudit = await call(cfg, "/rest/v1/audit_log?select=id", {});
  check(anonAudit.status === 401 || anonAudit.status === 403, "anon is denied audit_log", String(anonAudit.status));
}

try {
  await main();
} catch (err) {
  failures++;
  console.error("FAILED", err.message);
} finally {
  try {
    cleanup();
  } catch (err) {
    console.error("cleanup failed:", err.message);
  }
}
console.log(failures ? `\n${failures} check(s) failed` : "\nAll Auth smoke checks passed");
process.exit(failures ? 1 : 0);
