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
 * - If `query` stops matching (rotation, reduced motion switched on), the clip pauses and hides but keeps
 *   its source; when it matches again the clip resumes (unless the visitor paused it). That pause
 *   cancels a pending play() attempt; it is not treated as a failure.
 */
export default function HeroMobileVideo({ mp4, webm, query, controlsSelector }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<State>("off");
  const [slot, setSlot] = useState<Element | null>(null);

  // Set by the button: a visitor's own pause or play choice wins over automatic resume on rotation.
  const userPaused = useRef(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    setSlot(video.closest("section")?.querySelector(controlsSelector) ?? null);

    const mq = window.matchMedia(query);
    // The one gate on assigning a source: true only after the window `load` event.
    let loaded = document.readyState === "complete";
    let started = false; // a source is attached (reset whenever it is cleared)
    let attempt = 0; // bumped by every play() call and every intentional pause
    let cancelled = false;
    let idle = 0;

    const clearSource = () => {
      attempt++;
      started = false; // a later rotation or load may try again
      setState("off");
      video.removeAttribute("src");
      video.load();
    };

    // Starts or resumes playback. Only the latest attempt may act on the outcome: a pause() during a
    // pending play() rejects it with AbortError, and that is a cancellation, not a failure.
    const play = () => {
      const id = ++attempt;
      video.play().catch((err: unknown) => {
        if (id !== attempt || cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
        clearSource(); // autoplay refused (e.g. iOS Low Power Mode): keep the poster
      });
    };

    const onPlaying = () => setState("playing");
    const onPause = () => setState((s) => (s === "off" || video.ended ? s : "paused"));
    const onEnded = () => setState("ended");
    video.addEventListener("playing", onPlaying);
    video.addEventListener("pause", onPause);
    video.addEventListener("ended", onEnded);
    video.addEventListener("error", clearSource);

    const start = () => {
      idle = 0;
      if (cancelled || !loaded || started || !mq.matches || constrainedNetwork()) return;
      started = true;
      video.muted = true; // set as a property too: some browsers ignore the attribute for autoplay
      video.preload = "auto";
      video.src = video.canPlayType('video/webm; codecs="vp9"') ? webm : mp4;
      play();
    };

    const schedule = () => {
      if (!loaded || idle) return;
      const ric = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 200));
      idle = ric(start, { timeout: 2000 });
    };

    const onLoad = () => {
      loaded = true;
      schedule();
    };

    const onQueryChange = () => {
      if (!mq.matches) {
        if (!started) return;
        attempt++; // supersede a pending play(); its AbortError is ignored
        video.pause(); // keep the source, so returning to portrait resumes it
        setState("off");
        return;
      }
      if (!started) schedule(); // no-op before load: onLoad schedules then
      else if (video.ended) setState("ended");
      else if (userPaused.current) setState("paused");
      else play();
    };

    if (loaded) schedule();
    else window.addEventListener("load", onLoad, { once: true });
    mq.addEventListener("change", onQueryChange);

    return () => {
      cancelled = true;
      window.removeEventListener("load", onLoad);
      mq.removeEventListener("change", onQueryChange);
      if (idle) (window.cancelIdleCallback ?? window.clearTimeout)(idle);
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("ended", onEnded);
      video.removeEventListener("error", clearSource);
      video.pause();
      video.removeAttribute("src");
      video.load(); // abort any in-flight download
    };
  }, [mp4, webm, query, controlsSelector]);

  const toggle = () => {
    const video = videoRef.current;
    if (!video) return;
    if (state === "playing") {
      userPaused.current = true;
      video.pause();
    } else {
      userPaused.current = false;
      if (state === "ended") video.currentTime = 0;
      video.play().catch(() => setState("paused"));
    }
  };

  const label = state === "playing" ? "Pause hero video" : state === "ended" ? "Replay hero video" : "Play hero video";

  return (
    <>
      {/* 1px short of the poster at the bottom (hidden under the hero's solid bottom fade): LCP keeps
          any strictly larger later paint, and at a sub-pixel hero height the video's first frame
          measured a few px² larger than the poster and replaced it as the LCP element. */}
      <video
        ref={videoRef}
        className={`absolute inset-x-0 top-0 bottom-px h-[calc(100%-1px)] w-full object-cover transition-opacity duration-700 ${state === "off" ? "opacity-0" : "opacity-100"}`}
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
