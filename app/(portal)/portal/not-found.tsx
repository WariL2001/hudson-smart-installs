import Link from "next/link";

export default function PortalNotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-5 py-10">
      <div className="text-center">
        <p className="font-display text-5xl font-extrabold">404</p>
        <h1 className="mt-3 text-lg font-semibold">This portal page does not exist.</h1>
        <Link
          href="/portal/login"
          className="mt-6 inline-flex min-h-11 items-center rounded-xl border border-night-line px-5 font-semibold text-night-text hover:bg-night-panel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
        >
          Go to sign in
        </Link>
      </div>
    </main>
  );
}
