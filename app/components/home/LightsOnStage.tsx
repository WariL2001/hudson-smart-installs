"use client";

import { useRef, type ReactNode } from "react";
import { gsap, ScrollTrigger, useGSAP, MOTION_QUERIES } from "../motion/gsap";

/**
 * Layers, bottom to top: `lit` (full), `dark` (full, covers it), and a fixed-size round spotlight
 * window holding another copy of the lit image at stage size.
 *
 * The window moves by transform and its image moves the opposite way by the same amount, so the lit
 * pixels stay registered with the dark image underneath. Only transforms change (no mask or
 * background repaint); the soft edge is a static mask on the window. Without JS the window rests in
 * the center (CSS).
 * - Desktop: follows the cursor (smoothed), drifts back to center on leave. Listeners and
 *   will-change exist only while the stage is on screen.
 * - Touch / narrow: the spotlight travels across the house as the visitor scrolls (scrubbed by
 *   ScrollTrigger, so it moves only while the stage is in view and never on a timer).
 * - Reduced motion: no spotlight; the dark layer fades out once to show the lit house.
 */
export default function LightsOnStage({
  dark,
  lit,
  spot,
  label,
  className = "",
}: {
  dark: ReactNode;
  lit: ReactNode;
  spot: ReactNode;
  label: string;
  className?: string;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const spotRef = useRef<HTMLDivElement>(null);
  const spotImgRef = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    const stage = stageRef.current, win = spotRef.current, img = spotImgRef.current;
    if (!stage || !win || !img) return;

    // Stage size and window radius, kept current by a ResizeObserver (no layout reads per frame).
    let w = stage.clientWidth, h = stage.clientHeight, r = win.offsetWidth / 2;
    const pos = { x: 0.5, y: 0.5 }; // fractions of the stage
    const render = () => {
      const x = pos.x * w, y = pos.y * h;
      win.style.transform = `translate3d(${x - r}px, ${y - r}px, 0)`;
      img.style.transform = `translate3d(${r - x}px, ${r - y}px, 0)`;
    };
    const ro = new ResizeObserver(() => {
      w = stage.clientWidth;
      h = stage.clientHeight;
      r = win.offsetWidth / 2;
      if (win.style.transform) render();
    });
    ro.observe(stage);

    const reset = () => {
      gsap.killTweensOf(pos);
      pos.x = pos.y = 0.5;
      win.style.transform = img.style.transform = win.style.willChange = img.style.willChange = "";
    };
    const promote = (on: boolean) => {
      win.style.willChange = img.style.willChange = on ? "transform" : "";
    };

    const mm = gsap.matchMedia();

    mm.add(MOTION_QUERIES.desktop, () => {
      const toX = gsap.quickTo(pos, "x", { duration: 0.55, ease: "power3.out", onUpdate: render });
      const toY = gsap.quickTo(pos, "y", { duration: 0.55, ease: "power3.out", onUpdate: render });
      const move = (e: PointerEvent) => {
        const b = stage.getBoundingClientRect();
        toX(gsap.utils.clamp(0, 1, (e.clientX - b.left) / b.width));
        toY(gsap.utils.clamp(0, 1, (e.clientY - b.top) / b.height));
      };
      const center = () => {
        toX(0.5);
        toY(0.5);
      };
      const listen = (on: boolean) => {
        promote(on);
        if (on) {
          stage.addEventListener("pointermove", move);
          stage.addEventListener("pointerleave", center);
        } else {
          stage.removeEventListener("pointermove", move);
          stage.removeEventListener("pointerleave", center);
        }
      };
      const st = ScrollTrigger.create({ trigger: stage, start: "top bottom", end: "bottom top", onToggle: (self) => listen(self.isActive) });
      return () => {
        st.kill();
        listen(false);
        reset();
      };
    });

    mm.add(MOTION_QUERIES.mobile, () => {
      // Path across the house: left to right, dipping from the upper windows to the doors and back.
      const p = { v: 0 };
      const tween = gsap.to(p, {
        v: 1,
        ease: "none",
        onUpdate: () => {
          pos.x = 0.18 + 0.64 * p.v;
          pos.y = 0.47 - 0.15 * Math.cos(p.v * Math.PI * 2);
          render();
        },
        scrollTrigger: { trigger: stage, start: "top 85%", end: "bottom 15%", scrub: 0.6, onToggle: (self) => promote(self.isActive) },
      });
      return () => {
        tween.scrollTrigger?.kill();
        tween.kill();
        reset();
      };
    });

    mm.add(MOTION_QUERIES.reduced, () => {
      stage.dataset.reduced = "true";
      const io = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            stage.dataset.lit = "true";
            io.disconnect();
          }
        },
        { threshold: 0.4 },
      );
      io.observe(stage);
      return () => {
        io.disconnect();
        delete stage.dataset.reduced;
        delete stage.dataset.lit;
      };
    });

    return () => {
      mm.revert();
      ro.disconnect();
    };
  });

  return (
    <div
      ref={stageRef}
      role="img"
      aria-label={label}
      className={`lights-stage relative overflow-hidden rounded-[20px] border border-night-line bg-night-ink ${className}`}
    >
      <div className="absolute inset-0">{lit}</div>
      <div className="lights-dark absolute inset-0">{dark}</div>
      <div ref={spotRef} className="lights-spot" aria-hidden="true">
        <div ref={spotImgRef} className="lights-spot-img">
          {spot}
        </div>
      </div>
    </div>
  );
}
