"use client";

import { useActionState, useId, useState } from "react";
import { loginAction, type LoginState } from "../login/actions";

type Mode = "link" | "password";

/**
 * Sign-in form: "Email me a link" by default, "Use password" as a switch, and "Forgot password?" in
 * password mode. All three post to one server action (loginAction), told apart by the submit
 * button's `intent`. Without JavaScript the form still posts (never a GET, so the email never lands in
 * a URL) and the default magic-link mode works.
 * Messages stay generic so the form never reveals whether an email has an account.
 */
export default function LoginForm({ initial }: { initial: LoginState }) {
  const [mode, setMode] = useState<Mode>("link");
  const [state, formAction, pending] = useActionState(loginAction, initial);
  const [dismissed, setDismissed] = useState(false);
  const emailId = useId();
  const passwordId = useId();
  const notice = dismissed ? null : state;

  const field =
    "mt-1.5 block h-12 w-full rounded-xl border border-night-line bg-night-ink px-3.5 text-base text-night-text placeholder:text-night-muted/70 focus:border-signal focus:outline-2 focus:outline-offset-0 focus:outline-signal/40";
  const primary =
    "mt-1 h-12 rounded-xl bg-brand-orange px-5 text-base font-bold text-night-ink transition-colors hover:bg-brand-orange-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal disabled:cursor-wait disabled:opacity-70";
  const link =
    "h-11 rounded-xl text-[15px] font-semibold text-signal underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal";

  return (
    <form action={formAction} onSubmit={() => setDismissed(false)} className="mt-6 grid gap-4">
      <div>
        <label htmlFor={emailId} className="text-sm font-semibold">
          Email
        </label>
        <input
          id={emailId}
          name="email"
          type="email"
          required
          autoComplete="username"
          inputMode="email"
          maxLength={254}
          defaultValue={state?.email}
          className={field}
        />
      </div>

      {mode === "password" && (
        <div>
          <label htmlFor={passwordId} className="text-sm font-semibold">
            Password
          </label>
          <input
            id={passwordId}
            name="password"
            type="password"
            required
            autoComplete="current-password"
            maxLength={200}
            className={field}
          />
        </div>
      )}

      {/* The first submit button is the one Enter presses. */}
      <button type="submit" name="intent" value={mode} disabled={pending} className={primary}>
        {pending ? "Please wait…" : mode === "link" ? "Email me a link" : "Sign in"}
      </button>

      {mode === "password" && (
        <button type="submit" name="intent" value="reset" formNoValidate disabled={pending} className={link}>
          Forgot password? Email me a reset link
        </button>
      )}

      <button
        type="button"
        onClick={() => {
          setMode(mode === "link" ? "password" : "link");
          setDismissed(true);
        }}
        className={link}
      >
        {mode === "link" ? "Use password" : "Email me a link instead"}
      </button>

      <p
        role="status"
        aria-live="polite"
        className={`min-h-5 text-center text-sm ${notice?.tone === "error" ? "text-brand-orange-soft" : "text-night-muted"}`}
      >
        {notice?.message}
      </p>
    </form>
  );
}
