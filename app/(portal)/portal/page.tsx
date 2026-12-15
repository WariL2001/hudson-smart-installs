import type { Metadata } from "next";
import Link from "next/link";
import { signOutAction } from "./auth/actions";
import { requireUser } from "./_lib/auth";

export const metadata: Metadata = { title: "Today" };

// Signed-in landing (step 4). The real Today screen (check-in card, today's visits) comes in step 9;
// for now it confirms who is signed in and offers the account actions.
export default async function PortalHome({ searchParams }: { searchParams: Promise<{ password?: string }> }) {
  const { claims } = await requireUser();
  const { password } = await searchParams;

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-5 py-10">
      <h1 className="font-display text-3xl font-extrabold">Today</h1>
      <p className="mt-2 text-night-muted">
        Signed in as <span className="font-semibold text-night-text">{claims.email}</span>
      </p>
      {password === "set" && (
        <p role="status" className="mt-4 rounded-xl border border-night-line bg-night-band px-4 py-3 text-sm">
          Your password is saved.
        </p>
      )}
      <p className="mt-6 text-[15px] text-night-muted">Your projects, visits and hours will appear here.</p>

      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        <Link
          href="/portal/auth/set-password"
          className="flex h-12 items-center justify-center rounded-xl border border-night-line px-5 font-semibold hover:bg-night-panel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
        >
          Set a password
        </Link>
        <form action={signOutAction}>
          <button
            type="submit"
            className="h-12 w-full rounded-xl bg-brand-orange px-5 font-bold text-night-ink hover:bg-brand-orange-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
          >
            Sign out
          </button>
        </form>
      </div>
    </main>
  );
}
