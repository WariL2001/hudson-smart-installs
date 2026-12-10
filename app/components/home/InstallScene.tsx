import Link from "next/link";
import InstallStage from "./InstallStage";
import { INSTALL_STEPS } from "./install-steps";

/**
 * Pinned install scene (prototype "Watch a full install").
 * Steps are server-rendered. On desktop InstallStage pins this block for about 250vh and drives
 * the cutaway house from scroll; on mobile, touch and reduced motion it reads as a fully
 * installed illustration followed by all five steps.
 */
export default function InstallScene() {
  return (
    <section id="install" aria-labelledby="install-title" className="bg-night-band text-night-text">
      <div
        data-install-pin
        className="mx-auto grid max-w-[1440px] items-center gap-[clamp(20px,3vw,48px)] px-4 py-[clamp(48px,7vw,104px)] md:px-[5vw] min-[901px]:h-[calc(100svh-var(--header-h,73px))] min-[901px]:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] min-[901px]:py-5"
      >
        {/* The whole house always fits (SVG "meet", anchored to the ground). When the stage is wider
            than the drawing, this background continues the night sky and the 60/560 ground strip. */}
        <div className="relative aspect-[800/560] overflow-hidden rounded-[20px] border border-night-line bg-[linear-gradient(to_top,#10302b_10.72%,#0b1926_10.72%)] min-[901px]:aspect-auto min-[901px]:h-full min-[901px]:max-h-[640px]">
          <InstallStage />
        </div>

        <div className="install-steps">
          <h2 id="install-title" className="font-display text-[clamp(28px,3vw,40px)] font-extrabold leading-[1.05]">
            Watch a full install, room by room
          </h2>
          <ol className="mt-5 grid gap-2">
            {INSTALL_STEPS.map((step, i) => (
              <li key={step.title} data-step={i} className="install-step rounded-[14px] border border-transparent px-4 py-3.5">
                <h3 className="flex items-center gap-2.5 font-display text-lg font-extrabold">
                  <i aria-hidden="true" className="install-dot size-2.5 shrink-0 rounded-full" />
                  {step.title}
                </h3>
                <p className="mt-1 pl-5 text-[15px] text-night-muted">
                  {step.text}{" "}
                  <Link href={step.href} className="whitespace-nowrap text-signal underline underline-offset-2">
                    More<span className="sr-only"> about {step.title.toLowerCase()}</span>
                  </Link>
                </p>
              </li>
            ))}
          </ol>
          <div aria-hidden="true" className="mt-4 hidden h-1 overflow-hidden rounded bg-night-line" data-install-bar-track>
            <i data-install-bar className="block h-full origin-left bg-signal" />
          </div>
        </div>
      </div>
    </section>
  );
}
