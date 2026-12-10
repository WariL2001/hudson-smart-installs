import Link from "next/link";
import BeforeAfter from "./BeforeAfter";
import MediaSlot from "./MediaSlot";

/**
 * Before/after and rating (prototype "Clean work you can see behind the wall").
 * The comparison must use REAL photos from one job (slots P1 and P2 in design/MEDIA.md).
 */
export default function Proof() {
  return (
    <section aria-labelledby="proof-title" className="bg-night-ink px-4 py-[clamp(48px,7vw,104px)] text-night-text md:px-[5vw]">
      <div className="mx-auto grid max-w-[1240px] items-center gap-[clamp(20px,4vw,56px)] md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div>
          <BeforeAfter
            before={<MediaSlot slot="P1" label="Before: network closet as found" source="Real photo" className="h-full" />}
            after={<MediaSlot slot="P2" label="After: same closet, same angle" source="Real photo" tone="lit" className="h-full" />}
          />
          <p className="mt-2.5 text-[13px] text-night-muted">Real job photos go here: one closet or rack, before and after.</p>
        </div>
        <div>
          <h2 id="proof-title" className="h2-display">Clean work you can see behind the wall</h2>
          <p className="lede">
            Every cable labeled, every port documented, every system tested in front of you. When the job is done you
            get the logins, a map of what went where, and a quick walkthrough.
          </p>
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
        </div>
      </div>
    </section>
  );
}
