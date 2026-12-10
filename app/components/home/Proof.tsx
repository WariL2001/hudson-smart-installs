import Link from "next/link";
import BeforeAfter from "./BeforeAfter";
import { SHOW_GOOGLE_REVIEWS } from "../../lib/site-config";

/**
 * Before/after and rating (prototype "Clean work you can see behind the wall"). The rating and the
 * link to /testimonials (live Google reviews) show only while SHOW_GOOGLE_REVIEWS is on.
 * REAL photos of one of the owner's jobs (slots P1/P2 in design/MEDIA.md), built by
 * scripts/encode-proof.mjs: aligned on the back wall, cropped to 3:4, labels blurred.
 */
const PHOTOS = {
  before: "Before: the network closet as found, an open rack tipped against the wall with a tangle of loose cables across the floor.",
  after: "After: the same closet with the rack standing upright, patch panels and switch neatly cabled and the power equipment mounted at the bottom.",
};
const SIZES = "(min-width: 768px) 480px, 92vw";

function Photo({ name }: { name: keyof typeof PHOTOS }) {
  const set = (ext: string) => `/media/proof/${name}-720.${ext} 720w, /media/proof/${name}-1200.${ext} 1200w`;
  return (
    <picture>
      <source type="image/avif" srcSet={set("avif")} sizes={SIZES} />
      <source type="image/webp" srcSet={set("webp")} sizes={SIZES} />
      <img
        src={`/media/proof/${name}-720.webp`}
        alt={PHOTOS[name]}
        width={1200}
        height={1600}
        loading="lazy"
        decoding="async"
        className="h-full w-full object-cover"
      />
    </picture>
  );
}

export default function Proof() {
  return (
    <section aria-labelledby="proof-title" className="bg-night-ink px-4 py-[clamp(48px,7vw,104px)] text-night-text md:px-[5vw]">
      <div className="mx-auto grid max-w-[1240px] items-center gap-[clamp(20px,4vw,56px)] md:grid-cols-[auto_minmax(0,1fr)]">
        {/* Portrait 3:4: capped at 480px wide, and by the viewport height so it fits on screen. */}
        <div className="mx-auto w-full max-w-[min(480px,calc((100svh-150px)*0.75))] md:w-[min(480px,calc((100svh-150px)*0.75),42vw)]">
          <BeforeAfter before={<Photo name="before" />} after={<Photo name="after" />} />
          <p className="mt-2.5 text-[13px] text-night-muted">
            One of my jobs: the same network closet before and after. Labels blurred for the client&apos;s privacy.
          </p>
        </div>
        <div>
          <h2 id="proof-title" className="h2-display">Clean work you can see behind the wall</h2>
          <p className="lede">
            Every cable labeled, every port documented, every system tested in front of you. When the job is done you
            get the logins, a map of what went where, and a quick walkthrough.
          </p>
          {SHOW_GOOGLE_REVIEWS && (
            <>
              <div className="mt-5 flex items-center gap-3">
                <svg width="120" height="22" viewBox="0 0 120 22" aria-hidden="true">
                  <g fill="#ffcf6b">
                    {[0, 24, 48, 72, 96].map((dx) => (
                      <path key={dx} transform={`translate(${dx} 0)`} d="m11 1 3 6.2 6.8.9-5 4.7 1.2 6.7L11 16.3 5 19.5l1.2-6.7-5-4.7 6.8-.9z" />
                    ))}
                  </g>
                </svg>
                <p className="font-semibold">5.0 on Google</p>
              </div>
              <Link href="/testimonials" className="mt-3 inline-block text-[15px] text-signal hover:underline">
                Read what customers say
              </Link>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
