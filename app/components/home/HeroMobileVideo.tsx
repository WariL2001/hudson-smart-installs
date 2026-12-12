"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

type Props = {
  mp4: string;
  webm: string;
  /** Viewports that get the vertical clip (phones and tablets in portrait, motion allowed). */
  query: string;
  /** Selector, inside the closest ancestor <section>, of the empty slot the pause/play button renders into. */
  controlsSelector: string;
};

type State = "off" | "playing" | "paused" | "ended";

type NetworkInformation = { saveData?: boolean; effectiveType?: string };

/** Save-Data on, or a 2g/3g-class connection: keep the poster. Unknown (no API) counts as fine. */
function constrainedNetwork() {
  const connection = (navigator as Navigator & { connection?: NetworkInformation }).connection;
  if (!connection) return false;
  return connection.saveData === true || ["slow-2g", "2g", "3g"].includes(connection.effectiveType ?? "");
}

/**
 * Phones and tablets in portrait: the vertical hero clip plays once over the server-rendered poster,
 * muted and inline, and holds on its last frame. No scroll scrubbing.
 *
 * - The poster stays the LCP element: the <video> renders with no src and is attached only after the
 *   window `load` event (plus an idle callback), and only if `query` matches and the network is not
 *   constrained (Save-Data, 2g/3g). Reduced motion is part of `query`.
 * - The video fades in only once it is actually playing. If autoplay is refused (e.g. iOS Low Power
 *   Mode) or the file fails, the poster stays and no button is shown.
 * - A pause/play/replay button (WCAG 2.2.2) is portaled into a slot in the copy layer, so it sits above
 *   the scrim and stays clickable.
 * - If `query` stops matching (rotation, reduced motion switched on), the clip pauses and hides.
 */
export default function HeroMobileVideo({ mp4, webm, query, controlsSelector }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<State>("off");
  const [slot, setSlot] = useState<Element | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    setSlot(video.closest("section")?.querySelector(controlsSelector) ?? null);

    const mq = window.matchMedia(query);
    let started = false;
    let cancelled = false;
    let idle = 0;

    const onPlaying = () => setState("playing");
    const onPause = () => setState((s) => (s === "off" || video.ended ? s : "paused"));
    const onEnded = () => setState("ended");
    const onError = () => {
      setState("off");
      video.removeAttribute("src");
      video.load();
    };
    video.addEventListener("playing", onPlaying);
    video.addEventListener("pause", onPause);
    video.addEventListener("ended", onEnded);
    video.addEventListener("error", onError);

    const start = () => {
      if (cancelled || started || !mq.matches || constrainedNetwork()) return;
      started = true;
      video.muted = true; // set as a property too: some browsers ignore the attribute for autoplay
      video.preload = "auto";
      video.src = video.canPlayType('video/webm; codecs="vp9"') ? webm : mp4;
      video.play().catch(onError);
    };

    const schedule = () => {
      const ric = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 200));
      idle = ric(start, { timeout: 2000 });
    };

    const onQueryChange = () => {
      if (mq.matches) {
        if (!started) schedule();
        else if (video.currentSrc) setState(video.ended ? "ended" : "paused"); // shown again, paused
      } else if (started) {
        video.pause();
        setState("off");
      }
    };

    if (document.readyState === "complete") schedule();
    else window.addEventListener("load", schedule, { once: true });
    mq.addEventListener("change", onQueryChange);

    return () => {
      cancelled = true;
      window.removeEventListener("load", schedule);
      mq.removeEventListener("change", onQueryChange);
      if (idle) (window.cancelIdleCallback ?? window.clearTimeout)(idle);
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("ended", onEnded);
      video.removeEventListener("error", onError);
      video.pause();
      video.removeAttribute("src");
      video.load(); // abort any in-flight download
    };
  }, [mp4, webm, query, controlsSelector]);

  const toggle = () => {
    const video = videoRef.current;
    if (!video) return;
    if (state === "playing") video.pause();
    else {
      if (state === "ended") video.currentTime = 0;
      video.play().catch(() => setState("paused"));
    }
  };

  const label = state === "playing" ? "Pause hero video" : state === "ended" ? "Replay hero video" : "Play hero video";

  return (
    <>
      <video
        ref={videoRef}
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${state === "off" ? "opacity-0" : "opacity-100"}`}
        muted
        playsInline
        preload="none"
        disablePictureInPicture
        aria-hidden="true"
        tabIndex={-1}
      />
      {slot && state !== "off"
        ? createPortal(
            <button
              type="button"
              onClick={toggle}
              aria-label={label}
              title={label}
              className="flex size-11 items-center justify-center rounded-full border border-white/30 bg-night-ink/70 text-white backdrop-blur-sm transition-colors hover:bg-night-ink/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" fill="currentColor">
                {state === "playing" ? (
                  <path d="M5 3h3.5v14H5zM11.5 3H15v14h-3.5z" />
                ) : state === "ended" ? (
                  <path d="M10 3.5a6.5 6.5 0 1 1-6.4 7.6h2.1A4.5 4.5 0 1 0 10 5.5V8L5.8 4.5 10 1z" />
                ) : (
                  <path d="M6 3.5v13l10.5-6.5z" />
                )}
              </svg>
            </button>,
            slot,
          )
        : null}
    </>
  );
}
