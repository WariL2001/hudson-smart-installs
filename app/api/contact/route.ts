// app/api/contact/route.ts
import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { z } from "zod";

export const runtime = "nodejs";

const schema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  phone: z.string().max(40).optional(),
  town: z.string().max(80).optional(),
  services: z.array(z.string().max(40)).max(10).optional(),
  details: z.string().min(1).max(5000),
  hp: z.string().optional(),
});

type ContactBody = z.infer<typeof schema>;

/**
 * The quote form normally sends JSON (ContactForm's handleSubmit). If it is submitted before the
 * page hydrates, the browser POSTs it natively as form data instead: read that too, and answer with
 * a small HTML page rather than JSON.
 */
async function readBody(req: NextRequest): Promise<{ data: Partial<ContactBody>; native: boolean }> {
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("application/x-www-form-urlencoded") || type.includes("multipart/form-data")) {
    const form = await req.formData().catch(() => null);
    if (!form) return { data: {}, native: true };
    const optional = (key: string) => String(form.get(key) ?? "").trim() || undefined;
    return {
      native: true,
      data: {
        name: String(form.get("name") ?? ""),
        email: String(form.get("email") ?? ""),
        phone: optional("phone"),
        town: optional("town"),
        services: form.getAll("services").map(String),
        details: String(form.get("details") ?? ""),
        hp: String(form.get("hp") ?? ""),
      },
    };
  }
  return { data: (await req.json().catch(() => ({}))) as Partial<ContactBody>, native: false };
}

function nativeReply(ok: boolean, status: number) {
  const message = ok
    ? "Thanks, your request was sent. You will hear back within 24 hours."
    : "Something went wrong. Please go back and try again, or call (551) 304-7001.";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Hudson Smart Installs</title></head><body style="font-family:system-ui,sans-serif;max-width:560px;margin:15vh auto;padding:0 20px;line-height:1.5"><p>${message}</p><p><a href="/">Back to Hudson Smart Installs</a></p></body></html>`;
  return new NextResponse(html, { status, headers: { "content-type": "text/html; charset=utf-8" } });
}

export async function POST(req: NextRequest) {
  const { data, native } = await readBody(req);
  const reply = (ok: boolean, status: number) => (native ? nativeReply(ok, status) : NextResponse.json({ ok }, { status }));
  try {
    const parsed = schema.safeParse(data);
    if (!parsed.success || parsed.data.hp) {
      return reply(false, 400);
    }

    const host = process.env.SMTP_HOST?.trim();
    const port = Number(process.env.SMTP_PORT ?? 587);
    const user = process.env.EMAIL_USER?.trim();
    const pass = process.env.EMAIL_PASS?.trim();

    if (!host || !user || !pass) {
      console.error("Missing SMTP envs", { host, userSet: !!user, passSet: !!pass });
      return reply(false, 500);
    }

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465, // 587=false (STARTTLS), 465=true (SSL)
      auth: { user, pass },
    });

    // Optional: verify helps surface real SMTP errors in logs
    await transporter.verify().catch((e) => {
      console.error("SMTP verify failed:", e?.message || e);
      throw e;
    });

    await transporter.sendMail({
      from: `"Hudson Smart Installs" <${user}>`, // must match auth user
      to: user,
      replyTo: parsed.data.email,
      subject: `New contact from ${parsed.data.name}`,
      text: [
        `Name: ${parsed.data.name}`,
        `Email: ${parsed.data.email}`,
        `Phone: ${parsed.data.phone ?? "-"}`,
        `Town: ${parsed.data.town ?? "-"}`,
        `Services: ${parsed.data.services?.length ? parsed.data.services.join(", ") : "-"}`,
        "",
        parsed.data.details,
      ].join("\n"),
    });

    return reply(true, 200);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("POST /api/contact error:", msg);
    return reply(false, 500);
  }
}
