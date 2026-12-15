"use client";

import { useEffect, useId, useState } from "react";

type Mode = "link" | "password";

/**
 * Sign-in form: "Email me a link" by default, "Use password" as a switch.
 * Step 2 (portal shell): UI only, nothing is sent. Step 4 replaces onSubmit with server actions.
 * Until then nothing can leave the page, even without JavaScript: the inputs have no name (nothing
 * to serialize), the form posts (never a GET with the email in the URL), and the submit button stays
 * disabled until hydration (a disabled default button also blocks submitting with Enter).
 * Messages stay generic so the form never reveals whether an email has an account.
 */
export default function LoginForm() {
  const [mode, setMode] = useState<Mode>("link");
  const [notice, setNotice] = useState("");
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const emailId = useId();
  const passwordId = useId();

  const field =
    "mt-1.5 block h-12 w-full rounded-xl border border-night-line bg-night-ink px-3.5 text-base text-night-text placeholder:text-night-muted/70 focus:border-signal focus:outline-2 focus:outline-offset-0 focus:outline-signal/40";

  return (
    <form
      method="post"
      className="mt-6 grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setNotice("Sign-in is not available yet.");
      }}
    >
      <div>
        <label htmlFor={emailId} className="text-sm font-semibold">
          Email
        </label>
        <input id={emailId} type="email" required autoComplete="username" inputMode="email" className={field} />
      </div>

      {mode === "password" && (
        <div>
          <label htmlFor={passwordId} className="text-sm font-semibold">
            Password
          </label>
          <input
            id={passwordId}
            type="password"
            required
            minLength={12}
            autoComplete="current-password"
            className={field}
          />
        </div>
      )}

      <button
        type="submit"
        disabled={!hydrated}
        className="mt-1 h-12 rounded-xl bg-brand-orange px-5 disabled:cursor-wait text-base font-bold text-night-ink transition-colors hover:bg-brand-orange-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
      >
        {mode === "link" ? "Email me a link" : "Sign in"}
      </button>

      <button
        type="button"
        onClick={() => {
          setMode(mode === "link" ? "password" : "link");
          setNotice("");
        }}
        className="h-11 rounded-xl text-[15px] font-semibold text-signal underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
      >
        {mode === "link" ? "Use password" : "Email me a link instead"}
      </button>

      <p role="status" aria-live="polite" className="min-h-5 text-center text-sm text-night-muted">
        {notice}
      </p>
    </form>
  );
}
