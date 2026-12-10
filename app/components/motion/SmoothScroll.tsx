"use client";

import Lenis from "lenis";
import { gsap, ScrollTrigger, useGSAP, MOTION_QUERIES } from "./gsap";

/**
 * Lenis smooth scrolling, desktop only and never with reduced motion.
 * Touch devices keep native scrolling.
 *
 * One shared update loop: GSAP's ticker drives Lenis, and Lenis scroll events
 * update ScrollTrigger. No separate requestAnimationFrame loop.
 */
export default function SmoothScroll() {
  useGSAP(() => {
    const mm = gsap.matchMedia();

    mm.add(MOTION_QUERIES.desktop, () => {
      const lenis = new Lenis({
        autoRaf: false,
        // In-page anchor links scroll through Lenis, clear of the sticky header.
        anchors: { offset: -80 },
      });

      lenis.on("scroll", ScrollTrigger.update);
      const tick = (time: number) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);

      return () => {
        gsap.ticker.remove(tick);
        gsap.ticker.lagSmoothing(500, 33);
        lenis.destroy();
      };
    });

    return () => mm.revert();
  });

  return null;
}
