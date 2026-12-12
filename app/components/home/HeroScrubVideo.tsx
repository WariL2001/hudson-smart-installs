"use client";

import { useRef } from "react";
import { gsap, ScrollTrigger, useGSAP, MOTION_QUERIES } from "../motion/gsap";

type Sources = { mp4: string; webm: string };

type Props = {
  /** Selector of the hero copy (inside the closest ancestor <section>) that fades out as the scene plays. */
  copySelector: string;
  /** Encodes for large desktop viewports (those matching `largeQuery`). */
  large: Sources;
  /** Lighter encodes for every other desktop viewport. */
  small: Sources;
  largeQuery: string;
};

/**
 * Desktop-only scroll-scrubbed video layered over the server-rendered poster.
 *
 * - The <video> renders with no src, so mobile and reduced-motion visitors
 *   download zero video bytes. Sources are attached only inside the desktop
 *   gsap.matchMedia() context, and removed again if that context reverts.
 * - The encode size is picked once, when that context starts: resizing across
 *   `largeQuery` later does not swap files mid-scene (no second download).
 * - Nothing is pinned or faded until the first frame is decoded. If the video
 *   never loads or errors, the hero stays a static poster with visible copy.
 * - Seeks are coalesced on GSAP's ticker: at most one per frame, skipped while
 *   a seek is pending or the change is smaller than half a frame, and only
 *   while the hero's ScrollTrigger is active.
 */
export default function HeroScrubVideo({ copySelector, large, small, largeQuery }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useGSAP(() => {
    const video = videoRef.current;
    const section = video?.closest("section");
    if (!video || !section) return;

    const mm = gsap.matchMedia();

    mm.add(MOTION_QUERIES.desktop, () => {
      const FRAME = 1 / 24;
      // Scroll progress (0-1) is the only state kept. The target time is derived from it and
      // the video's duration on every tick, so a late or changed duration can never leave a
      // stationary scroll position on the wrong frame.
      let progress = 0;
      let scene: gsap.core.Timeline | null = null;
      let reveal: gsap.core.Tween | null = null;
      // Set once the visitor starts in-page navigation (or arrives on a #fragment). A pin
      // inserted after that would push the destination down after Lenis measured it.
      let navigated = window.location.hash.length > 1;
      const onAnchorClick = (e: MouseEvent) => {
        if ((e.target as Element | null)?.closest('a[href^="#"]')) navigated = true;
      };

      const headerHeight = () =>
        document.querySelector("body > header")?.getBoundingClientRect().height ?? 0;
      // Document scroll position at which the pin would start (section top meets the header).
      const pinStartScroll = () => section.getBoundingClientRect().top + window.scrollY - headerHeight();

      // Outside the hero's scroll range the target is fixed (0 or the end), so once the
      // video reaches it this returns immediately and no more seeks are issued.
      const seek = () => {
        if (video.readyState < 1 || video.seeking) return;
        const duration = Number.isFinite(video.duration) ? video.duration : 0;
        const target = progress * duration;
        if (Math.abs(video.currentTime - target) < FRAME / 2) return;
        video.currentTime = target;
      };

      // The pin and the copy fade exist only while there is a decoded frame to show.
      // Until then (or if the video never loads) the hero stays a static, fully visible poster.
      const enableScene = () => {
        // If the visitor already scrolled into the hero, or started an anchor jump, inserting
        // the pin now would move the page under them. Keep the static poster for this visit.
        if (navigated || window.scrollY > pinStartScroll() + 1) return;

        const copy = section.querySelector(copySelector);
        scene = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            trigger: section,
            // Pin below the sticky site header, not under it. Measured on every refresh.
            start: () => `top ${headerHeight()}px`,
            end: "+=150%",
            invalidateOnRefresh: true,
            pin: true,
            scrub: 0.3,
            onUpdate: (self) => {
              progress = self.progress;
            },
          },
        });
        if (copy) scene.to(copy, { autoAlpha: 0, y: -60, duration: 0.4 }, 0.5);
        // The text scrim is only needed under the copy: lighten it as the copy fades so the last
        // shots (the block and the skyline) are not hidden. Contrast is checked only where the copy
        // is fully opaque (scripts/check-hero-contrast.mjs).
        const scrim = section.querySelector("[data-hero-scrim]");
        if (scrim) scene.to(scrim, { opacity: 0.3, duration: 0.4 }, 0.5);
        scene.to({}, { duration: 1 }, 0); // timeline spans the full scroll range

        // This pin can arrive after later sections created theirs (the install scene): re-sort by
        // position and recompute, so their start and end account for the hero's pin spacer.
        ScrollTrigger.sort();
        ScrollTrigger.refresh();

        gsap.ticker.add(seek);
        reveal = gsap.to(video, { autoAlpha: 1, duration: 0.4 });
      };

      // Back to the static hero: unpin, restore the copy, show the poster.
      const disableScene = () => {
        gsap.ticker.remove(seek);
        // Stop a reveal still in flight, or its next tick would fade the failed video back in.
        reveal?.kill();
        reveal = null;
        if (scene) {
          scene.scrollTrigger?.kill(true); // true: revert the pin and its spacer
          scene.revert(); // restore the copy's opacity and position
          scene = null;
          ScrollTrigger.refresh(); // later pins move up by the removed spacer
        }
        gsap.set(video, { autoAlpha: 0 });
      };

      // Capture phase: runs before the smooth-scroll handler measures the target.
      document.addEventListener("click", onAnchorClick, true);
      video.addEventListener("loadeddata", enableScene, { once: true });
      video.addEventListener("error", disableScene);
      // preload="none" is only the server default; on desktop the clip is wanted.
      video.preload = "auto";
      const { mp4, webm } = window.matchMedia(largeQuery).matches ? large : small;
      video.src = video.canPlayType('video/webm; codecs="vp9"') ? webm : mp4;
      video.load();

      return () => {
        document.removeEventListener("click", onAnchorClick, true);
        video.removeEventListener("loadeddata", enableScene);
        video.removeEventListener("error", disableScene);
        disableScene();
        video.preload = "none";
        video.removeAttribute("src");
        video.load(); // abort any in-flight download
      };
    });

    return () => mm.revert();
  });

  return (
    <video
      ref={videoRef}
      className="invisible absolute inset-0 h-full w-full object-cover opacity-0"
      muted
      playsInline
      preload="none"
      disablePictureInPicture
      aria-hidden="true"
      tabIndex={-1}
    />
  );
}
