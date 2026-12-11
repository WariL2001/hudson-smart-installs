import Link from "next/link";
import { COUNTIES } from "../../lib/service-areas";

const FAQS = [
  {
    q: "Do you work with small businesses?",
    a: "Yes. Storefronts, restaurants, salons and small offices: cameras, network cabling, Wi-Fi and door access sized to the space.",
  },
  {
    q: "Can I watch my cameras from my phone?",
    a: "Yes. I set up the app on your phone during the install and show you how to review recordings and share access with family or staff.",
  },
  {
    q: "Do you supply the equipment, or can I buy my own?",
    a: "Either works. I can recommend and supply gear that fits your budget, or install equipment you already bought after checking that it's compatible.",
  },
  {
    q: "Do I need a monthly subscription?",
    a: "Not necessarily. Many systems record locally to a recorder you own, with no monthly fee. If you want cloud storage, we'll go over the options.",
  },
  {
    q: "How long does an install take?",
    a: "It depends on the size of the job. Your quote includes the expected timeline so you can plan around it.",
  },
];

/** FAQPage structured data, built from the same questions shown on the page. */
const FAQ_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQS.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
};

const HUDSON = COUNTIES.find((c) => c.name === "Hudson County")?.cities ?? [];

export default function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-title" className="bg-night-ink px-4 py-[clamp(48px,7vw,104px)] text-night-text md:px-[5vw]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_JSON_LD).replace(/</g, "\\u003c") }}
      />
      <div className="mx-auto grid max-w-[1240px] gap-[clamp(20px,4vw,56px)] md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div>
          <h2 id="faq-title" className="h2-display">Questions people ask</h2>
          <p className="lede">Where I work most often:</p>
          <ul className="mt-5 flex flex-wrap gap-2">
            {HUDSON.map((town) => (
              <li key={town} className="whitespace-nowrap rounded-full border border-night-line bg-night-panel px-3 py-1.5 text-sm">
                {town}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-night-muted">
            Plus Essex and Bergen counties.{" "}
            <Link href="/service-areas" className="text-signal underline underline-offset-2">See all service areas</Link>
          </p>
        </div>
        <div>
          {FAQS.map((f, i) => (
            <details key={f.q} open={i === 0} className="faq-item border-b border-night-line py-4">
              <summary className="flex min-h-7 cursor-pointer list-none justify-between gap-4 text-[17px] font-semibold">
                {f.q}
              </summary>
              <p className="mt-2.5 max-w-[66ch] text-night-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
