import Image from "next/image";
import HeroScrubVideo from "./HeroScrubVideo";

const MEDIA = {
  poster: "/media/hero/hero-poster.webp",
  // Neutral dark placeholder generated locally (scripts/make-placeholder-hero.mjs) until the real
  // Higgsfield clip is approved. Slot H1 in design/MEDIA.md.
  mp4: "/media/hero/hero-placeholder.mp4",
  webm: "/media/hero/hero-placeholder.webm",
};

const trust = [
  { label: "5.0 on Google", icon: "star" },
  { label: "Homes & small businesses", icon: "check" },
  { label: "Calls returned within 24 hours", icon: "check" },
] as const;

/**
 * Hero: everything a visitor or crawler needs is server-rendered HTML.
 * The poster is the LCP image. The scroll-scrubbed video is a desktop-only
 * enhancement layered on top of it (see HeroScrubVideo).
 */
export default function Hero() {
  return (
    <section
      id="top"
      aria-labelledby="hero-title"
      className="relative isolate flex min-h-[88svh] items-center overflow-hidden bg-night-ink text-night-text md:min-h-svh"
    >
      <div className="absolute inset-0 -z-10" aria-hidden="true">
        <Image
          src={MEDIA.poster}
          alt=""
          fill
          preload
          fetchPriority="high"
          sizes="100vw"
          className="object-cover"
        />
        <HeroScrubVideo copySelector="[data-hero-copy]" mp4={MEDIA.mp4} webm={MEDIA.webm} />
        {/* Scrim keeps text contrast on the brightest video frames. */}
        <div className="absolute inset-0 bg-gradient-to-r from-night-ink/90 via-night-ink/60 to-night-ink/10" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-night-ink to-transparent" />
      </div>

      <div data-hero-copy className="mx-auto w-full max-w-6xl px-4 py-20 md:py-28">
        <div className="max-w-2xl">
          <h1 id="hero-title">
            <span className="block text-sm font-semibold uppercase tracking-[0.18em] text-brand-orange">
              Low-voltage installation in North Jersey &amp; Hudson County
            </span>
            <span className="mt-4 block font-display text-4xl font-extrabold leading-[1.05] text-white md:text-6xl">
              Your home and business, wired right.
            </span>
          </h1>

          <p className="mt-5 max-w-xl text-lg text-night-muted">
            Security cameras, structured cabling, smart home, access control and TV mounting across Hudson
            County and North Jersey. Installed clean, configured properly, explained in plain words.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <a href="#quote" className="btn btn-primary min-h-12 px-6 text-base">
              Get a free quote
            </a>
            <a href="#planner" className="btn btn-ghost min-h-12 px-6 text-base">
              Plan your cameras
            </a>
          </div>

          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-sm text-night-muted">
            {trust.map((item) => (
              <li key={item.label} className="flex items-center gap-2">
                {item.icon === "star" ? (
                  <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
                    <path d="m10 1.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L10 14.8 4.8 17.6l1-5.8L1.5 7.7l5.9-.8z" fill="var(--color-lamp)" />
                  </svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
                    <path d="M3 10.5 8 15l9-10" fill="none" stroke="var(--color-signal)" strokeWidth="2.4" strokeLinecap="round" />
                  </svg>
                )}
                {item.label}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
