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

/** Jump (no animation) to an element, honoring the header scroll-padding like anchor links do. */
export function jumpToElement(el: HTMLElement) {
  if (lenis) {
    // Pins may have just grown the page; Lenis caches the scroll limit, so re-measure first.
    lenis.resize();
    lenis.scrollTo(el, { immediate: true, force: true });
    return;
  }
  el.scrollIntoView({ behavior: "auto", block: "start" });
}
