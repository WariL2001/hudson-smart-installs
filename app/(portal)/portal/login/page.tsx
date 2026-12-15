import type { Metadata } from "next";
import Image from "next/image";
import LoginForm from "../_components/LoginForm";
import type { LoginState } from "./actions";

export const metadata: Metadata = { title: "Sign in" };

// Messages for the redirects that land here (?error=...). Unknown values show nothing.
const NOTICES: Record<string, LoginState> = {
  link: { message: "That link is invalid or has expired. Request a new one.", tone: "error" },
  expired: { message: "Your session has expired. Sign in again.", tone: "info" },
};

// Staff sign-in (design/PORTAL_PLAN.md section 3): magic link (default) or email and password, with
// the same generic message whether or not the email exists. Signed-in visitors are sent to /portal
// by proxy.ts.
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string | string[] }> }) {
  const { error } = await searchParams;
  const initial = (typeof error === "string" && Object.hasOwn(NOTICES, error) && NOTICES[error]) || null;
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-5 py-10 lg:bg-[radial-gradient(ellipse_at_top,var(--color-night-band),var(--color-night-ink)_70%)]">
      <div className="w-full max-w-sm">
        {/* The logo has navy lettering, so it sits on a light plate (same as the public navbar). */}
        <div className="mx-auto w-fit rounded-xl bg-brand-cream px-2 py-1.5">
          <Image
            src="/logohsi.png"
            alt="Hudson Smart Installs"
            width={94}
            height={94}
            preload
            className="logo-crop h-12 w-[94px]"
          />
        </div>

        <div className="mt-8 rounded-2xl border border-night-line bg-night-band p-5 sm:p-7">
          <h1 className="font-display text-2xl font-extrabold">Staff sign in</h1>
          <p className="mt-1.5 text-[15px] text-night-muted">For Hudson Smart Installs staff only.</p>
          <LoginForm initial={initial} />
        </div>
      </div>
    </main>
  );
}
