"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import Lenis from "lenis";
import { gsap, ScrollTrigger, useGSAP, MOTION_QUERIES } from "./gsap";
import { jumpToElement, registerLenis } from "./scroll";

const HEADER_SELECTOR = "body > header";

function headerHeight() {
  return document.querySelector(HEADER_SELECTOR)?.getBoundingClientRect().height ?? 0;
}

/** Move focus to an in-page anchor target so keyboard and screen-reader users land there too. */
function focusTarget(el: HTMLElement) {
  if (!el.hasAttribute("tabindex") && !el.matches("a[href], button, input, select, textarea")) {
    el.setAttribute("tabindex", "-1");
  }
  el.focus({ preventScroll: true });
}

/**
 * Lenis smooth scrolling, desktop only and never with reduced motion.
 * Touch devices keep native scrolling.
 *
 * One shared update loop: GSAP's ticker drives Lenis, and Lenis scroll events
 * update ScrollTrigger. No separate requestAnimationFrame loop.
 *
 * On every device the sticky header's height is published as --header-h, which
 * native anchor scrolling uses through scroll-padding-top (see globals.css).
 */
export default function SmoothScroll() {
  const pathname = usePathname();

  useEffect(() => {
    const header = document.querySelector(HEADER_SELECTOR);
    if (!header) return;
    const publish = () =>
      document.documentElement.style.setProperty("--header-h", `${headerHeight()}px`);
    publish();
    const ro = new ResizeObserver(publish);
    ro.observe(header);
    return () => ro.disconnect();
  }, []);

  // Deep links (/#faq, or the navbar's /#planner from another page): the browser jumps to the
  // target before the pinned scenes add their scroll space, which pushes the target down by the
  // pin length. Re-align after each ScrollTrigger refresh during load, until the visitor scrolls.
  // This component lives in the root layout and is not remounted on a client-side navigation, so the
  // effect re-runs on every route change (e.g. the navbar's /#services clicked on /about).
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id || !document.getElementById(id)) return;
    const INPUT = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
    const realign = () => {
      const el = document.getElementById(id);
      if (el) jumpToElement(el);
    };
    const stop = () => {
      ScrollTrigger.removeEventListener("refresh", realign);
      INPUT.forEach((t) => window.removeEventListener(t, stop));
      window.clearTimeout(timer);
    };
    INPUT.forEach((t) => window.addEventListener(t, stop, { passive: true }));
    ScrollTrigger.addEventListener("refresh", realign);
    const raf = requestAnimationFrame(realign);
    const timer = window.setTimeout(stop, 5000);
    return () => {
      cancelAnimationFrame(raf);
      stop();
    };
  }, [pathname]);

  useGSAP(() => {
    const mm = gsap.matchMedia();

    mm.add(MOTION_QUERIES.desktop, () => {
      const lenis = new Lenis({ autoRaf: false });
      registerLenis(lenis);

      lenis.on("scroll", ScrollTrigger.update);
      const tick = (time: number) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);

      // Same-page anchor links: scroll through Lenis. Lenis subtracts the html
      // scroll-padding-top (header height + 1rem), so no extra offset is needed here.
      // Focus moves to the target right away (without scrolling), so nothing is left pending:
      // an interrupted scroll cannot lose focus and a later Tab is never overridden.
      // Keyboard activation (click event with detail 0) jumps instantly instead of animating.
      const onClick = (e: MouseEvent) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const link = (e.target as Element | null)?.closest<HTMLAnchorElement>('a[href^="#"]');
        const id = link ? decodeURIComponent(link.hash.slice(1)) : "";
        const target = id ? document.getElementById(id) : null;
        if (!link || !target) return;
        e.preventDefault();
        history.pushState(null, "", link.hash);
        focusTarget(target);
        lenis.scrollTo(target, { immediate: e.detail === 0 });
      };
      document.addEventListener("click", onClick);

      return () => {
        document.removeEventListener("click", onClick);
        gsap.ticker.remove(tick);
        gsap.ticker.lagSmoothing(500, 33);
        registerLenis(null);
        lenis.destroy();
      };
    });

    return () => mm.revert();
  });

  return null;
}
