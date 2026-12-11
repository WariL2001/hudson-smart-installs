import ContactForm from "../ContactForm";

export default function Quote() {
  return (
    <section
      id="quote"
      aria-labelledby="quote-title"
      className="bg-gradient-to-b from-night-band to-[#0b1a28] px-4 py-[clamp(48px,7vw,104px)] text-night-text md:px-[5vw]"
    >
      <div className="mx-auto grid max-w-[1240px] items-start gap-[clamp(20px,4vw,56px)] md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div>
          <h2 id="quote-title" className="h2-display">Tell me about your place</h2>
          <p className="lede">
            A few details and I&apos;ll get back to you with a clear quote. No pressure, no upsell.
          </p>
          <ul className="mt-8 grid gap-2 text-[15px] text-night-muted">
            <li>
              Prefer to talk? <a href="tel:+15513047001" className="font-semibold text-signal">Call (551) 304-7001</a>
            </li>
            <li>Mon-Sat, 8:00 AM - 6:00 PM. Calls returned within 24 hours.</li>
          </ul>
        </div>
        <div className="rounded-[20px] border border-night-line bg-night-panel p-[clamp(18px,3vw,28px)]">
          <ContactForm tone="night" />
        </div>
      </div>
    </section>
  );
}
