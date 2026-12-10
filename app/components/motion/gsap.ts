"use client";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

// Register once, in one place. Every animated component imports from here.
gsap.registerPlugin(ScrollTrigger, useGSAP);

/**
 * Media query conditions shared by every gsap.matchMedia() call.
 * gsap.matchMedia reverts a context automatically when its query stops matching,
 * so a user switching on "reduce motion" mid-visit tears down scrubbing and pins.
 */
export const MOTION_QUERIES = {
  desktop: "(min-width: 901px) and (prefers-reduced-motion: no-preference)",
  mobile: "(max-width: 900px) and (prefers-reduced-motion: no-preference)",
  reduced: "(prefers-reduced-motion: reduce)",
} as const;

export type MotionConditions = { [K in keyof typeof MOTION_QUERIES]: boolean };

export { gsap, ScrollTrigger, useGSAP };
