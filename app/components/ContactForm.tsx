"use client";

import { useEffect, useId, useRef, useState } from "react";
import { getQuotePrefill, subscribeQuotePrefill } from "./home/quote-prefill";
import { QUOTE_LIMITS, tooLongMessage, type QuoteField } from "../lib/quote-limits";

export const SERVICES = ["Cameras", "Cabling & Wi-Fi", "Smart home", "Access control", "TV mounting"] as const;

type Tone = "light" | "night";

const STYLES: Record<Tone, { field: string; label: string; chip: string; ok: string; error: string }> = {
  light: {
    field:
      "w-full rounded-xl border border-brand-navy/15 bg-brand-cream/40 px-4 py-3 text-ink-900 placeholder-ink-500 outline-none transition focus:border-brand-orange/50 focus:bg-white focus:ring-2 focus:ring-brand-orange/20",
    label: "mb-1 block text-sm text-ink-700",
    chip: "border-brand-navy/15 bg-brand-cream/40 text-ink-900",
    ok: "text-emerald-700",
    error: "text-red-700",
  },
  night: {
    field:
      "min-h-12 w-full rounded-[10px] border border-night-line bg-[#0f2233] px-3 py-3 text-night-text placeholder-night-muted/70 outline-none transition focus:border-signal",
    label: "mb-1.5 block text-sm text-[#c6d5e0]",
    chip: "border-night-line bg-[#0f2233] text-night-text",
    ok: "rounded-xl bg-[#123a2c] p-3 text-[#bff5d9]",
    error: "rounded-xl bg-[#3a1220] p-3 text-[#ffd0da]",
  },
};

/**
 * Quote form used on the homepage (night tone) and /contact (light tone).
 * Same submit flow, status states and honeypot for both.
 */
export default function ContactForm({ tone = "light" }: { tone?: Tone }) {
  const [status, setStatus] = useState<"" | "sending" | "ok" | "error">("");
  const [errors, setErrors] = useState<Partial<Record<QuoteField, string>>>({});
  const formRef = useRef<HTMLFormElement>(null);
  // The plan text last inserted by the camera planner, so a revised plan replaces it.
  const lastPlan = useRef<string | null>(null);
  const uid = useId();
  const s = STYLES[tone];
  const id = (name: string) => `${uid}-${name}`;

  // Camera planner hand-off: put the plan at the top of the details and tick "Cameras". A revised
  // plan replaces the previous one (if the visitor left it in place) instead of stacking up.
  useEffect(() => {
    const apply = () => {
      const prefill = getQuotePrefill();
      const form = formRef.current;
      if (!prefill || !form) return;
      const details = form.elements.namedItem("details") as HTMLTextAreaElement | null;
      if (details) {
        const previous = lastPlan.current;
        details.value =
          previous && details.value.includes(previous)
            ? details.value.replace(previous, prefill.details)
            : prefill.details + (details.value ? `\n\n${details.value}` : "");
        lastPlan.current = prefill.details;
      }
      for (const service of prefill.services) {
        const box = form.querySelector<HTMLInputElement>(`input[name="services"][value="${CSS.escape(service)}"]`);
        if (box) box.checked = true;
      }
    };
    return subscribeQuotePrefill(apply);
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const formData = new FormData(form);

    // maxLength stops typing past a limit, but not a planner hand-off or a paste into a long text:
    // check every limit here, with a message that says which field and by how much.
    const tooLong: Partial<Record<QuoteField, string>> = {};
    for (const field of Object.keys(QUOTE_LIMITS) as QuoteField[]) {
      const length = String(formData.get(field) || "").trim().length;
      if (length > QUOTE_LIMITS[field]) tooLong[field] = tooLongMessage(field, length);
    }
    if (Object.keys(tooLong).length) {
      setErrors(tooLong);
      setStatus("error");
      (form.elements.namedItem(Object.keys(tooLong)[0]) as HTMLElement | null)?.focus();
      return;
    }
    setErrors({});
    setStatus("sending");

    const optional = (key: string) => String(formData.get(key) || "").trim() || undefined;
    const body = {
      name: String(formData.get("name") || ""),
      email: String(formData.get("email") || ""),
      phone: optional("phone"),
      town: optional("town"),
      services: formData.getAll("services").map(String),
      details: String(formData.get("details") || ""),
      hp: String(formData.get("hp") || ""), // honeypot
    };

    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (res.ok) {
        setStatus("ok");
        form.reset();
        lastPlan.current = null;
      } else {
        const reply = (await res.json().catch(() => null)) as { errors?: Partial<Record<QuoteField, string>> } | null;
        setErrors(reply?.errors ?? {});
        setStatus("error");
      }
    } catch {
      setStatus("error");
    }
  }

  return (
    // method/action are the no-JS fallback: before hydration the browser POSTs the form to the API
    // (never a GET that would put the visitor's details in the URL). With JS, handleSubmit sends JSON.
    <form ref={formRef} onSubmit={handleSubmit} method="post" action="/api/contact" className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={id("name")} className={s.label}>Name</label>
          <input id={id("name")} name="name" type="text" required maxLength={QUOTE_LIMITS.name} aria-invalid={!!errors.name || undefined} autoComplete="name" className={s.field} />
        </div>
        <div>
          <label htmlFor={id("phone")} className={s.label}>Phone (optional)</label>
          <input id={id("phone")} name="phone" type="tel" maxLength={QUOTE_LIMITS.phone} aria-invalid={!!errors.phone || undefined} autoComplete="tel" className={s.field} />
        </div>
        <div>
          <label htmlFor={id("email")} className={s.label}>Email</label>
          <input id={id("email")} name="email" type="email" required maxLength={QUOTE_LIMITS.email} aria-invalid={!!errors.email || undefined} autoComplete="email" className={s.field} />
        </div>
        <div>
          <label htmlFor={id("town")} className={s.label}>Town (optional)</label>
          <input id={id("town")} name="town" type="text" maxLength={QUOTE_LIMITS.town} aria-invalid={!!errors.town || undefined} autoComplete="address-level2" className={s.field} />
        </div>
      </div>

      <fieldset>
        <legend className={`${s.label} mb-2`}>What do you need?</legend>
        <div className="flex flex-wrap gap-2">
          {SERVICES.map((service) => (
            <label
              key={service}
              className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] border px-3.5 text-[15px] ${s.chip}`}
            >
              <input type="checkbox" name="services" value={service} className="size-[18px] accent-signal" />
              {service}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor={id("details")} className={s.label}>Details</label>
        <textarea
          id={id("details")}
          name="details"
          required
          maxLength={QUOTE_LIMITS.details}
          aria-invalid={!!errors.details || undefined}
          rows={5}
          className={`${s.field} min-h-28 resize-y`}
          placeholder="Home or business, size of the space, anything you already have"
        />
      </div>

      {/* Honeypot: hidden from people, filled by bots. */}
      <input type="text" name="hp" className="hidden" tabIndex={-1} autoComplete="off" aria-hidden="true" />

      <button type="submit" disabled={status === "sending"} className="btn btn-primary min-h-12 justify-self-start px-6 text-base">
        {status === "sending" ? "Sending..." : "Request my quote"}
      </button>

      <p role="status" className="text-sm empty:hidden">
        {status === "ok" && <span className={`block ${s.ok}`}>Thanks, your request was sent. You will hear back within 24 hours.</span>}
        {status === "error" && (
          <span className={`block ${s.error}`}>
            {Object.keys(errors).length ? (
              <>
                Please fix this and send again:
                {Object.values(errors).map((message) => (
                  <span key={message} className="mt-1 block">{message}</span>
                ))}
              </>
            ) : (
              "Something went wrong. Please try again, or call (551) 304-7001."
            )}
          </span>
        )}
      </p>
    </form>
  );
}
