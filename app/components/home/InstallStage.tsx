"use client";

import { useRef } from "react";
import { gsap, ScrollTrigger, useGSAP, MOTION_QUERIES } from "../motion/gsap";
import { INSTALL_STEPS } from "./install-steps";
import { INSTALL_CANVAS, installSrcSet, INSTALL_SIZES } from "./install-media";

const STEPS = INSTALL_STEPS.length;
/** 1x1 transparent GIF: phones pick this source for step0, so its eager image costs nothing there. */
const BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
/** Wide screens without the desktop motion query: touch tablets and reduced motion. */
const WIDE_STATIC = [
  "(min-width: 901px) and (prefers-reduced-motion: reduce)",
  "(min-width: 901px) and (hover: none)",
  "(min-width: 901px) and (pointer: coarse)",
].join(", ");

/**
 * The new element(s) of each step, in percent of the 16:9 render frame, for a soft glow pulse while
 * scrubbing (mapped onto the wide canvas by toCanvas):
 * the network panel; the three cameras; the ceiling lights and thermostat; the keypad; the TV.
 */
const GLOWS: { step: number; x: number; y: number; size: number }[] = [
  { step: 0, x: 32.5, y: 31, size: 9 },
  { step: 1, x: 25.5, y: 24, size: 7 },
  { step: 1, x: 75, y: 24, size: 7 },
  { step: 1, x: 71.5, y: 61, size: 6 },
  { step: 2, x: 36.5, y: 24, size: 8 },
  { step: 2, x: 61.5, y: 24, size: 8 },
  { step: 2, x: 37, y: 51, size: 8 },
  { step: 2, x: 61, y: 51, size: 8 },
  { step: 2, x: 39.5, y: 57, size: 5 },
  { step: 3, x: 67.5, y: 67, size: 7 },
  { step: 4, x: 36, y: 63, size: 15 },
];

/** Render-frame percent -> canvas percent (the frame sits inside the wider canvas). */
const toCanvas = ({ x, y, size }: { x: number; y: number; size: number }) => {
  const { width: W, height: H, frame: f } = INSTALL_CANVAS;
  return { x: ((f.left + (x / 100) * f.width) / W) * 100, y: ((f.top + (y / 100) * f.height) / H) * 100, size: (size * f.width) / W };
};

/**
 * Stage of the install scene (slots I0-I5 in design/MEDIA.md): six aligned renders of the same
 * cutaway house, stacked. Shown from 901px up, full-bleed behind the pinned scene (the step list sits
 * on a panel over it); phones get one image per step in the list instead.
 *
 * - No JS: every layer is visible, so the top one (the finished install) shows.
 * - Desktop motion: one scrubbed timeline pinned for 250vh. The bare house shows first; each
 *   step's render fades in over the previous one as its text becomes active (cumulative), and a
 *   soft glow pulses once on what that step added. Everything follows scroll; nothing loops.
 * - Wide touch or reduced motion: no pin and no fades. The stage shows the finished install, and
 *   hovering or focusing a step shows that step's render at once.
 */
export default function InstallStage() {
  const stageRef = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    const stage = stageRef.current;
    const pin = stage?.closest<HTMLElement>("[data-install-pin]");
    if (!stage || !pin) return;
    const steps = [...pin.querySelectorAll<HTMLElement>("[data-step]")];
    const layers = [...stage.querySelectorAll<HTMLElement>("[data-layer]")];
    const bar = pin.querySelector<HTMLElement>("[data-install-bar]");
    const track = pin.querySelector<HTMLElement>("[data-install-bar-track]");
    const markSteps = (index: number) =>
      steps.forEach((li, i) => {
        li.dataset.state = i === index ? "active" : i < index ? "done" : "next";
        if (i === index) li.setAttribute("aria-current", "step");
        else li.removeAttribute("aria-current");
      });
    const clearSteps = () =>
      steps.forEach((li) => {
        delete li.dataset.state;
        li.removeAttribute("aria-current");
      });

    const mm = gsap.matchMedia();
    mm.add(MOTION_QUERIES.desktop, () => {
      let current = -1;
      const setStep = (index: number) => {
        if (index === current) return;
        current = index;
        markSteps(index);
      };
      pin.dataset.animated = "true";
      track?.classList.remove("hidden");
      setStep(0);

      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: pin,
          start: () => `top ${document.querySelector("body > header")?.getBoundingClientRect().height ?? 0}px`,
          end: "+=250%",
          pin: true,
          scrub: 0.5,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            setStep(Math.min(STEPS - 1, Math.floor(self.progress * STEPS)));
            if (bar) gsap.set(bar, { scaleX: self.progress });
          },
        },
      });

      // One unit per step. Opacity only (never visibility), so lazy images still load.
      for (let i = 0; i < STEPS; i++) {
        tl.fromTo(layers[i + 1], { opacity: 0 }, { opacity: 1, duration: 0.6 }, i + 0.1);
        const glows = stage.querySelectorAll(`[data-glow="${i}"]`);
        tl.fromTo(glows, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.25, ease: "sine.out" }, i + 0.5);
        tl.to(glows, { opacity: 0, scale: 1.25, duration: 0.35, ease: "sine.in" }, i + 0.75);
      }
      tl.to({}, { duration: 0.3 }, 4.8); // hold the finished house before the pin releases

      // The hero above may add its own pin later (after its video loads); keep order right.
      ScrollTrigger.sort();

      // Keyboard: tabbing onto a step's link scrolls the pinned scene to that step, so the house
      // and the highlighted step match the focused link (CSS keeps a focused step open meanwhile).
      const onFocusIn = (e: FocusEvent) => {
        const index = steps.findIndex((li) => li.contains(e.target as Node));
        const st = tl.scrollTrigger;
        if (index < 0 || !st || index === current) return;
        const y = st.start + ((st.end - st.start) * (index + 0.5)) / STEPS;
        window.scrollTo({ top: Math.round(y), behavior: "instant" });
      };
      pin.addEventListener("focusin", onFocusIn);

      return () => {
        pin.removeEventListener("focusin", onFocusIn);
        delete pin.dataset.animated;
        track?.classList.add("hidden");
        clearSteps();
      };
    });

    mm.add(WIDE_STATIC, () => {
      const show = (index: number) => {
        layers.forEach((layer, i) => (layer.style.opacity = i <= index + 1 ? "" : "0"));
        markSteps(index);
      };
      pin.dataset.static = "true";
      const handlers = steps.map((li, i) => {
        const on = () => show(i);
        li.addEventListener("pointerenter", on);
        li.addEventListener("focusin", on);
        return [li, on] as const;
      });
      return () => {
        delete pin.dataset.static;
        handlers.forEach(([li, on]) => {
          li.removeEventListener("pointerenter", on);
          li.removeEventListener("focusin", on);
        });
        layers.forEach((layer) => (layer.style.opacity = ""));
        clearSteps();
      };
    });

    return () => mm.revert();
  });

  return (
    <div
      ref={stageRef}
      role="img"
      aria-label="Illustration: cutaway of a two-storey house at night, fitted step by step with network cabling, security cameras, smart lights and thermostat, a door keypad and a wall-mounted TV"
      className="install-stage absolute inset-0 overflow-hidden bg-[#0d1b2e] max-[900px]:hidden"
    >
      {/* The canvas box, covering the stage like object-fit: cover at 40% / 50%; images and glows share it. */}
      <div className="install-cover">
        {Array.from({ length: STEPS + 1 }, (_, i) => (
          <picture key={i} data-layer={i} className="absolute inset-0">
            {i === 0 && <source media="(max-width: 900px)" srcSet={BLANK} />}
            <source type="image/avif" srcSet={installSrcSet(i, "avif")} sizes={INSTALL_SIZES} />
            <source type="image/webp" srcSet={installSrcSet(i, "webp")} sizes={INSTALL_SIZES} />
            <img
              src={`/media/install/step${i}-1600.webp`}
              alt=""
              width={INSTALL_CANVAS.width}
              height={INSTALL_CANVAS.height}
              // step0 is preloaded (InstallScene) and shows first; the others load as the stage nears.
              loading={i === 0 ? "eager" : "lazy"}
              decoding="async"
              className="h-full w-full"
            />
          </picture>
        ))}
        {GLOWS.map((g, i) => {
          const c = toCanvas(g);
          return (
            <i
              key={i}
              aria-hidden="true"
              data-glow={g.step}
              className="install-glow"
              style={{ left: `${c.x}%`, top: `${c.y}%`, width: `${c.size}%` }}
            />
          );
        })}
      </div>
      {/* Darkens the right side a little under the step panel. */}
      <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(to_left,rgb(7_14_25/0.55),transparent_55%)]" />
    </div>
  );
}
