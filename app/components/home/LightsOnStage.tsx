"use client";

import { useRef, type ReactNode } from "react";
import { gsap, useGSAP, MOTION_QUERIES } from "../motion/gsap";

/**
 * Two stacked layers: `dark` underneath, `lit` on top, masked to a soft spotlight at
 * (--lx, --ly). Without JS the spotlight rests in the middle.
 * - Desktop: the spotlight follows the cursor (smoothed) and drifts back to center on leave.
 * - Mobile / touch: it jumps to where the visitor taps or drags.
 * - Reduced motion: the whole lit image is shown, nothing follows the pointer.
 */
export default function LightsOnStage({ dark, lit, className = "" }: { dark: ReactNode; lit: ReactNode; className?: string }) {
  const stageRef = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const mm = gsap.matchMedia();

    // Spotlight position in % of the stage, eased through a proxy and written to CSS variables.
    const spot = { x: 50, y: 50 };
    const apply = () => {
      stage.style.setProperty("--lx", `${spot.x}%`);
      stage.style.setProperty("--ly", `${spot.y}%`);
    };
    const follow = (smooth: number) => {
      const toX = gsap.quickTo(spot, "x", { duration: smooth, ease: "power3.out", onUpdate: apply });
      const toY = gsap.quickTo(spot, "y", { duration: smooth, ease: "power3.out", onUpdate: apply });
      const move = (e: PointerEvent) => {
        const r = stage.getBoundingClientRect();
        toX(((e.clientX - r.left) / r.width) * 100);
        toY(((e.clientY - r.top) / r.height) * 100);
      };
      const center = () => {
        toX(50);
        toY(50);
      };
      return { move, center };
    };

    mm.add(MOTION_QUERIES.desktop, () => {
      const { move, center } = follow(0.6);
      stage.addEventListener("pointermove", move);
      stage.addEventListener("pointerleave", center);
      return () => {
        stage.removeEventListener("pointermove", move);
        stage.removeEventListener("pointerleave", center);
        gsap.killTweensOf(spot);
        spot.x = spot.y = 50;
        apply();
      };
    });

    mm.add(MOTION_QUERIES.mobile, () => {
      const { move } = follow(0.35);
      stage.addEventListener("pointerdown", move);
      stage.addEventListener("pointermove", move);
      return () => {
        stage.removeEventListener("pointerdown", move);
        stage.removeEventListener("pointermove", move);
        gsap.killTweensOf(spot);
        spot.x = spot.y = 50;
        apply();
      };
    });

    mm.add(MOTION_QUERIES.reduced, () => {
      stage.dataset.full = "true";
      return () => {
        delete stage.dataset.full;
      };
    });

    return () => mm.revert();
  });

  return (
    <div ref={stageRef} className={`lights-stage relative overflow-hidden rounded-[20px] border border-night-line ${className}`}>
      <div className="absolute inset-0">{dark}</div>
      <div className="lights-lit absolute inset-0">{lit}</div>
    </div>
  );
}
