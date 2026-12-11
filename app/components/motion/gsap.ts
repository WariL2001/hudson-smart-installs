"use client";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

// Register once, in one place. Every animated component imports from here.
gsap.registerPlugin(ScrollTrigger, useGSAP);

/**
 * Media query conditions shared by every gsap.matchMedia() call. Exactly one matches at a time.
 * gsap.matchMedia reverts a context automatically when its query stops matching,
 * so a user switching on "reduce motion" mid-visit tears down scrubbing and pins.
 */
export const MOTION_QUERIES = {
  // "Desktop" means a wide viewport AND a mouse-like primary input. Wide touch devices
  // (tablets, landscape phones) match neither hover nor a fine pointer, so they get the
  // mobile treatment: no video download, no pinning, native scrolling.
  desktop:
    "(min-width: 901px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
  mobile:
    "((max-width: 900px) or (hover: none) or (pointer: coarse)) and (prefers-reduced-motion: no-preference)",
  reduced: "(prefers-reduced-motion: reduce)",
} as const;

export type MotionConditions = { [K in keyof typeof MOTION_QUERIES]: boolean };

export { gsap, ScrollTrigger, useGSAP };
