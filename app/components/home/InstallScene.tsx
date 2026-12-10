import Link from "next/link";
import { preload } from "react-dom";
import InstallStage from "./InstallStage";
import { INSTALL_STEPS } from "./install-steps";
import { INSTALL_SIZES, installMobile, installSrcSet } from "./install-media";

/**
 * Pinned install scene (prototype "Watch a full install").
 * Steps are server-rendered. From 901px up, InstallStage shows the stacked renders of the cutaway
 * house; on desktop it pins this block for about 250vh and crossfades them from scroll. Phones
 * get no pin: each step carries its own render, lazy-loaded.
 */
export default function InstallScene() {
  // Only the first stage image is preloaded, and only where the stage is shown.
  preload("/media/install/step0-1600.avif", {
    as: "image",
    type: "image/avif",
    imageSrcSet: installSrcSet(0, "avif"),
    imageSizes: INSTALL_SIZES,
    media: "(min-width: 901px)",
  });

  return (
    <section id="install" aria-labelledby="install-title" className="bg-night-band text-night-text">
      <div
        data-install-pin
        className="mx-auto grid max-w-[1440px] items-center gap-[clamp(20px,3vw,48px)] px-4 py-[clamp(48px,7vw,104px)] md:px-[5vw] min-[901px]:h-[calc(100svh-var(--header-h,73px))] min-[901px]:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] min-[901px]:py-5"
      >
        <InstallStage />

        <div className="install-steps">
          <h2 id="install-title" className="font-display text-[clamp(28px,3vw,40px)] font-extrabold leading-[1.05]">
            Watch a full install, room by room
          </h2>
          <ol className="mt-5 grid gap-2 max-[900px]:gap-8">
            {INSTALL_STEPS.map((step, i) => (
              <li key={step.title} data-step={i} className="install-step rounded-[14px] border border-transparent px-4 py-3.5 max-[900px]:px-0">
                <picture className="mb-3 block min-[901px]:hidden">
                  <source type="image/avif" srcSet={installMobile(i + 1, "avif")} />
                  <img
                    src={installMobile(i + 1, "webp")}
                    alt={step.alt}
                    width={900}
                    height={675}
                    loading="lazy"
                    decoding="async"
                    className="aspect-[4/3] w-full rounded-[16px] border border-night-line bg-[#13202f] object-cover"
                  />
                </picture>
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
