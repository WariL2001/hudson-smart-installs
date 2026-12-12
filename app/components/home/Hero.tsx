import { getImageProps } from "next/image";
import { preload } from "react-dom";
import HeroMobileVideo from "./HeroMobileVideo";
import HeroScrubVideo from "./HeroScrubVideo";
import OwlFlight from "./OwlFlight";
import { SHOW_GOOGLE_REVIEWS } from "../../lib/site-config";

// Slot H1 in design/MEDIA.md: Higgsfield night pull-back (camera close-up -> house -> block ->
// aerial with Manhattan). Encoded by scripts/encode-hero.mjs. AI atmosphere, not a customer's home.
const MEDIA = {
  poster: "/media/hero/hero-poster.webp", // first video frame, 1920x1080
  posterMobile: "/media/hero/hero-poster-mobile.webp", // house still, portrait 900x1500
  // Desktop only. 1920x1080 for viewports 1440px and wider or high-density screens (2x and up, e.g. a
  // 1280px-wide Retina laptop), 1280x720 otherwise.
  video1080: { mp4: "/media/hero/hero-1080.mp4", webm: "/media/hero/hero-1080.webm" },
  video720: { mp4: "/media/hero/hero-720.mp4", webm: "/media/hero/hero-720.webm" },
  // Phones and tablets in portrait: vertical 720x1280 cut, plays once after load (HeroMobileVideo).
  videoMobile: { mp4: "/media/hero/hero-mobile.mp4", webm: "/media/hero/hero-mobile.webm" },
};
// A comma is "or". -webkit-min-device-pixel-ratio covers Safari before 16 (no min-resolution).
const LARGE_DESKTOP = "(min-width: 1440px), (min-resolution: 2dppx), (-webkit-min-device-pixel-ratio: 2)";

// Portrait phones and tablets get the portrait crop; everything else gets the first video frame,
// so the swap to the scroll video on desktop is seamless.
const PORTRAIT = "(max-width: 900px) and (orientation: portrait)";

// The Google rating shows only while SHOW_GOOGLE_REVIEWS is on (app/lib/site-config.ts).
const trust = [
  ...(SHOW_GOOGLE_REVIEWS ? [{ label: "5.0 on Google", icon: "star" } as const] : []),
  { label: "Homes & small businesses", icon: "check" },
  { label: "Same tech from quote to install", icon: "check" },
] as const;

/**
 * Hero: everything a visitor or crawler needs is server-rendered HTML.
 * The poster is the LCP image. The scroll-scrubbed video is a desktop-only
 * enhancement layered on top of it (see HeroScrubVideo).
 */
export default function Hero() {
  // Art direction needs <picture>, which next/image's `preload` prop does not cover, so each poster
  // gets its own media-scoped preload (the browser fetches only the matching one).
  const common = { alt: "", sizes: "100vw", quality: 75, fetchPriority: "high", loading: "eager" } as const;
  const {
    props: { srcSet: portraitSrcSet },
  } = getImageProps({ ...common, src: MEDIA.posterMobile, width: 900, height: 1500 });
  const { props: landscape } = getImageProps({ ...common, src: MEDIA.poster, width: 1920, height: 1080 });
  preload(MEDIA.posterMobile, { as: "image", imageSrcSet: portraitSrcSet, imageSizes: "100vw", media: PORTRAIT, fetchPriority: "high" });
  preload(MEDIA.poster, { as: "image", imageSrcSet: landscape.srcSet, imageSizes: "100vw", media: `not all and ${PORTRAIT}`, fetchPriority: "high" });

  return (
    <section
      id="top"
      aria-labelledby="hero-title"
      className="relative isolate flex min-h-[88svh] items-center overflow-hidden bg-night-ink text-night-text md:min-h-svh"
    >
      <div className="absolute inset-0 -z-10" aria-hidden="true">
        <picture>
          <source media={PORTRAIT} srcSet={portraitSrcSet} sizes="100vw" />
          {/* eslint-disable-next-line jsx-a11y/alt-text -- props come from getImageProps, with alt="" */}
          <img {...landscape} className="absolute inset-0 h-full w-full object-cover" />
        </picture>
        <HeroScrubVideo
          copySelector="[data-hero-copy]"
          large={MEDIA.video1080}
          small={MEDIA.video720}
          largeQuery={LARGE_DESKTOP}
        />
        <HeroMobileVideo
          {...MEDIA.videoMobile}
          query={`${PORTRAIT} and (prefers-reduced-motion: no-preference)`}
          controlsSelector="[data-hero-video-controls]"
        />
        <OwlFlight />
        {/* Scrims keep every line of hero text at 4.5:1 or better on the brightest frame (checked per
            frame by scripts/check-hero-contrast.mjs). Portrait: text spans the width, so a vertical
            scrim. Landscape: text sits on the left, so a left-to-right scrim. */}
        <div data-hero-scrim className="hero-scrim absolute inset-0" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-night-ink to-transparent" />
      </div>

      <div data-hero-copy className="mx-auto w-full max-w-6xl px-4 py-20 md:py-28">
        <div className="max-w-2xl">
          {/* The logo owl at rest (the wing-flap clip's first frame). Shown only where it can fly
              into the navbar (desktop with motion, see .hero-owl); lazy, so it costs nothing elsewhere. */}
          <div data-hero-owl="" className="hero-owl" aria-hidden="true">
            <div data-hero-owl-art="" className="hero-owl-art">
              <span className="owl-glow" />
              <picture>
                <source type="image/avif" srcSet="/media/owl/owl-rest.avif" />
                <img src="/media/owl/owl-rest.webp" alt="" width={576} height={384} loading="lazy" decoding="async" />
              </picture>
            </div>
          </div>
          <h1 id="hero-title">
            <span className="block text-sm font-semibold uppercase tracking-[0.18em] text-brand-orange-soft">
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

      {/* Pause/play for the mobile hero video (rendered by HeroMobileVideo only while it plays).
          Out of the flow, so showing it never shifts layout. */}
      <div data-hero-video-controls="" className="absolute right-4 bottom-4 z-10" />
    </section>
  );
}
