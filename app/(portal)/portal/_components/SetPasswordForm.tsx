"use client";

import { useActionState, useId } from "react";
import { setPasswordAction } from "../auth/actions";

export default function SetPasswordForm({ email }: { email: string }) {
  const [state, formAction, pending] = useActionState(setPasswordAction, null);
  const passwordId = useId();
  const confirmId = useId();
  const hintId = useId();

  const field =
    "mt-1.5 block h-12 w-full rounded-xl border border-night-line bg-night-ink px-3.5 text-base text-night-text focus:border-signal focus:outline-2 focus:outline-offset-0 focus:outline-signal/40";

  return (
    <form action={formAction} className="mt-6 grid gap-4">
      {/* Lets password managers save the new password under the right account. Not sent to the action. */}
      <input type="email" autoComplete="username" value={email} readOnly hidden />
      <div>
        <label htmlFor={passwordId} className="text-sm font-semibold">
          New password
        </label>
        <input
          id={passwordId}
          name="password"
          type="password"
          required
          minLength={12}
          maxLength={72}
          autoComplete="new-password"
          aria-describedby={hintId}
          className={field}
        />
        <p id={hintId} className="mt-1.5 text-sm text-night-muted">
          At least 12 characters.
        </p>
      </div>
      <div>
        <label htmlFor={confirmId} className="text-sm font-semibold">
          Repeat the password
        </label>
        <input
          id={confirmId}
          name="confirm"
          type="password"
          required
          minLength={12}
          maxLength={72}
          autoComplete="new-password"
          className={field}
        />
      </div>

      <button
        type="submit"
        disabled={pending}
        className="mt-1 h-12 rounded-xl bg-brand-orange px-5 text-base font-bold text-night-ink transition-colors hover:bg-brand-orange-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal disabled:cursor-wait disabled:opacity-70"
      >
        {pending ? "Saving…" : "Save password"}
      </button>

      <p role="status" aria-live="polite" className="min-h-5 text-center text-sm text-brand-orange-soft">
        {state?.message}
      </p>
    </form>
  );
}
