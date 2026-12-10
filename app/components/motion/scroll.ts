import type Lenis from "lenis";

/** The running Lenis instance (desktop only), registered by SmoothScroll. */
let lenis: Lenis | null = null;

export function registerLenis(instance: Lenis | null) {
  lenis = instance;
}

/**
 * Scroll to an element the same way anchor links do: through Lenis when it runs (it applies the
 * header scroll-padding), natively otherwise. Respects reduced motion.
 */
export function scrollToElement(el: HTMLElement) {
  if (lenis) {
    lenis.scrollTo(el);
    return;
  }
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
}
