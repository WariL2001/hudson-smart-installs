"use client";

import { useRef } from "react";
import { gsap, useGSAP, MOTION_QUERIES } from "../motion/gsap";

type Props = {
  /** Selector of the hero copy (inside the closest ancestor <section>) that fades out as the scene plays. */
  copySelector: string;
  mp4: string;
  webm: string;
};

/**
 * Desktop-only scroll-scrubbed video layered over the server-rendered poster.
 *
 * - The <video> renders with no src, so mobile and reduced-motion visitors
 *   download zero video bytes. Sources are attached only inside the desktop
 *   gsap.matchMedia() context, and removed again if that context reverts.
 * - The poster stays visible until the first frame is decoded, and stays if
 *   the video fails to load.
 * - Seeks are coalesced on GSAP's ticker: at most one per frame, skipped while
 *   a seek is pending or the change is smaller than half a frame, and only
 *   while the hero's ScrollTrigger is active.
 */
export default function HeroScrubVideo({ copySelector, mp4, webm }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useGSAP(() => {
    const video = videoRef.current;
    const section = video?.closest("section");
    if (!video || !section) return;

    const mm = gsap.matchMedia();

    mm.add(MOTION_QUERIES.desktop, () => {
      const FRAME = 1 / 24;
      let target = 0;
      let duration = 0;

      const onMeta = () => {
        duration = video.duration || 0;
      };
      const onFirstFrame = () => gsap.to(video, { autoAlpha: 1, duration: 0.4 });

      video.addEventListener("loadedmetadata", onMeta);
      video.addEventListener("loadeddata", onFirstFrame, { once: true });
      video.src = video.canPlayType('video/webm; codecs="vp9"') ? webm : mp4;
      video.load();

      const copy = section.querySelector(copySelector);
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: section,
          // Pin below the sticky site header, not under it. Measured on every refresh.
          start: () => `top ${document.querySelector("body > header")?.getBoundingClientRect().height ?? 0}px`,
          end: "+=150%",
          invalidateOnRefresh: true,
          pin: true,
          scrub: 0.3,
          onUpdate: (self) => {
            target = self.progress * duration;
          },
        },
      });
      if (copy) tl.to(copy, { autoAlpha: 0, y: -60, duration: 0.4 }, 0.5);
      tl.to({}, { duration: 1 }, 0); // timeline spans the full scroll range

      // Outside the hero's scroll range the target is fixed (0 or the end), so once the
      // video reaches it this returns immediately and no more seeks are issued.
      const seek = () => {
        if (video.readyState < 1 || video.seeking) return;
        if (Math.abs(video.currentTime - target) < FRAME / 2) return;
        video.currentTime = target;
      };
      gsap.ticker.add(seek);

      return () => {
        gsap.ticker.remove(seek);
        video.removeEventListener("loadedmetadata", onMeta);
        video.removeEventListener("loadeddata", onFirstFrame);
        gsap.set(video, { autoAlpha: 0 });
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
