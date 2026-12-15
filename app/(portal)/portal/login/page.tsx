import type { Metadata } from "next";
import Image from "next/image";
import LoginForm from "../_components/LoginForm";

export const metadata: Metadata = { title: "Sign in" };

// Staff sign-in (design/PORTAL_PLAN.md section 3). Step 2: UI only. Step 4 wires the magic link and
// password sign-in to Supabase, with the same generic message whether or not the email exists.
export default function LoginPage() {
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
          <LoginForm />
        </div>
      </div>
    </main>
  );
}
