import LightsOnStage from "./LightsOnStage";

/**
 * "Lights on" reveal (design/PLAN.md section 2): the same night scene dark and lit, the lit version
 * revealed under a spotlight. Both images are Higgsfield atmosphere (slots H2/H3 in
 * design/MEDIA.md), exported by scripts/encode-lights-on.mjs. Not a customer's home.
 */
export default function LightsOn() {
  return (
    <section id="lights" aria-labelledby="lights-title" className="bg-night-ink px-4 py-[clamp(48px,7vw,104px)] text-night-text md:px-[5vw]">
      <div className="mx-auto max-w-[1240px]">
        <h2 id="lights-title" className="h2-display">Switch the lights on</h2>
        <p className="lede">
          Move the light across the house. Cameras, lighting, Wi-Fi and the TV: this is what a wired home looks like
          at night.
        </p>
        <LightsOnStage
          className="mt-9 aspect-square sm:aspect-video"
          label="Illustration of a row house at night. A spotlight reveals it with the lights on: lit rooms, two security cameras, a video doorbell and a keypad lock."
          lit={<Shot name="lit" />}
          dark={<Shot name="dark" />}
          spot={<Shot name="lit" />}
        />
        <p className="mt-3 text-[13px] text-night-muted">Illustration. Not a photo of a customer&apos;s home.</p>
      </div>
    </section>
  );
}

const DIR = "/media/lights-on";
// Below 640px the stage is square and gets the square crop; from 640px it is 16:9.
const MOBILE = "(max-width: 639px)";
const SIZES = "(min-width: 1360px) 1240px, 90vw";

/** Pre-encoded AVIF/WebP (scripts/encode-lights-on.mjs), so no next/image re-encoding. */
function Shot({ name }: { name: "dark" | "lit" }) {
  const wide = (ext: string) => `${DIR}/${name}-1600.${ext} 1600w, ${DIR}/${name}-2400.${ext} 2400w`;
  return (
    <picture>
      <source media={MOBILE} type="image/avif" srcSet={`${DIR}/${name}-mobile.avif`} />
      <source media={MOBILE} type="image/webp" srcSet={`${DIR}/${name}-mobile.webp`} />
      <source type="image/avif" srcSet={wide("avif")} sizes={SIZES} />
      <source type="image/webp" srcSet={wide("webp")} sizes={SIZES} />
      <img
        src={`${DIR}/${name}-1600.webp`}
        alt=""
        width={1600}
        height={900}
        loading="lazy"
        decoding="async"
        className="h-full w-full object-cover"
      />
    </picture>
  );
}
