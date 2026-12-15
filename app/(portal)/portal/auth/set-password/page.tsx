import type { Metadata } from "next";
import Link from "next/link";
import SetPasswordForm from "../../_components/SetPasswordForm";
import { requireUser } from "../../_lib/auth";

export const metadata: Metadata = { title: "Set a password" };

// After an invite or a reset link (/portal/auth/confirm sends both here), or any time from the portal.
// A password is optional for technicians: they can keep signing in with email links.
export default async function SetPasswordPage() {
  const { claims } = await requireUser();

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm rounded-2xl border border-night-line bg-night-band p-5 sm:p-7">
        <h1 className="font-display text-2xl font-extrabold">Set a password</h1>
        <p className="mt-1.5 text-[15px] text-night-muted">
          For <span className="font-semibold text-night-text">{claims.email}</span>. You can also keep signing in
          with an email link.
        </p>
        <SetPasswordForm email={String(claims.email ?? "")} />
        <Link
          href="/portal"
          className="mt-2 flex h-11 items-center justify-center rounded-xl text-[15px] font-semibold text-signal underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
        >
          Skip for now
        </Link>
      </div>
    </main>
  );
}
