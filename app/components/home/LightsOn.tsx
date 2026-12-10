import MediaSlot from "./MediaSlot";
import LightsOnStage from "./LightsOnStage";

/**
 * "Lights on" reveal (design/PLAN.md section 2): the same night scene dark and lit, with the lit
 * version revealed under a spotlight that follows the cursor. Both images are Higgsfield
 * atmosphere (slots H2 and H3 in design/MEDIA.md) and are placeholders for now.
 */
export default function LightsOn() {
  return (
    <section aria-labelledby="lights-title" className="bg-night-ink px-4 py-[clamp(48px,7vw,104px)] text-night-text md:px-[5vw]">
      <div className="mx-auto max-w-[1240px]">
        <h2 id="lights-title" className="h2-display">Switch the lights on</h2>
        <p className="lede">
          Move the light across the house. Cameras, lighting, Wi-Fi and the TV: this is what a wired home looks like
          at night.
        </p>
        <LightsOnStage
          className="mt-9 aspect-[4/5] sm:aspect-video"
          dark={<MediaSlot slot="H3" label="House at night, lights off" source="Higgsfield" className="h-full" />}
          lit={<MediaSlot slot="H2" label="Same frame, lights on" source="Higgsfield" tone="lit" className="h-full" />}
        />
        <p className="mt-3 text-[13px] text-night-muted">Illustration. Not a photo of a customer&apos;s home.</p>
      </div>
    </section>
  );
}
