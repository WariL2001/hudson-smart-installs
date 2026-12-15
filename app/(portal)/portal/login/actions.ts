"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { siteOrigin } from "../_lib/auth";
import { createClient } from "../_lib/supabase/server";

// `email` refills the field: React resets a form after its action runs (React 19).
export type LoginState = { message: string; tone: "info" | "error"; email?: string } | null;

// Generic messages (design/PORTAL_PLAN.md section 4): the same text whether or not the email has an
// account, whether the account is active, or whether Supabase refused for another reason.
const LINK_SENT = "If that email belongs to a staff account, a sign-in link is on its way. It works once and expires in 1 hour.";
const RESET_SENT = "If that email belongs to a staff account, a password reset link is on its way.";
const BAD_LOGIN = "Email or password is incorrect.";
const BAD_EMAIL = "Enter a valid email address.";

const email = z.string().trim().toLowerCase().max(254).email();
const password = z.string().min(1).max(200);

/** One action for the three buttons of the sign-in form, told apart by the submit button's `intent`. */
export async function loginAction(_prev: LoginState, form: FormData): Promise<LoginState> {
  const intent = form.get("intent");
  const parsedEmail = email.safeParse(form.get("email"));
  if (!parsedEmail.success) return { message: BAD_EMAIL, tone: "error" };
  const keep = { email: parsedEmail.data };

  const supabase = await createClient();

  if (intent === "password") {
    const parsedPassword = password.safeParse(form.get("password"));
    if (!parsedPassword.success) return { message: BAD_LOGIN, tone: "error", ...keep };
    const { error } = await supabase.auth.signInWithPassword({
      email: parsedEmail.data,
      password: parsedPassword.data,
    });
    if (error) {
      logAuthError("password", error);
      return { message: BAD_LOGIN, tone: "error", ...keep };
    }
    redirect("/portal");
  }

  const redirectTo = `${await siteOrigin()}/portal`;

  if (intent === "reset") {
    const { error } = await supabase.auth.resetPasswordForEmail(parsedEmail.data, { redirectTo });
    if (error) logAuthError("reset", error);
    return { message: RESET_SENT, tone: "info", ...keep };
  }

  // Default: magic link. shouldCreateUser: false keeps sign-in invite-only even if public sign-ups
  // were turned back on by mistake.
  const { error } = await supabase.auth.signInWithOtp({
    email: parsedEmail.data,
    options: { shouldCreateUser: false, emailRedirectTo: redirectTo },
  });
  if (error) logAuthError("magic link", error);
  return { message: LINK_SENT, tone: "info", ...keep };
}

/** Server log for unexpected failures. Never logs the email address or the password. */
function logAuthError(flow: string, error: { status?: number; code?: string; name?: string }) {
  // Expected for unknown or invited-but-unconfirmed addresses; not worth a log line.
  const expected = ["invalid_credentials", "otp_disabled", "signup_disabled", "user_not_found", "email_not_confirmed"];
  if (error.code && expected.includes(error.code)) return;
  console.error(`[portal auth] ${flow} failed`, { status: error.status, code: error.code, name: error.name });
}
