"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { gsap, ScrollTrigger, useGSAP, MOTION_QUERIES } from "../motion/gsap";
import { LOGO_BOXES, OWL_CLIP, OWL_FOLDED } from "./owl-geometry";

// Slot O1 in design/MEDIA.md, built by scripts/encode-owl.mjs.
const MEDIA = {
  webm: "/media/owl/owl-flap.webm",
  atlas: "/media/owl/owl-atlas.webp",
  owl: "/media/owl/logo-owl.webp",
  wordmark: "/media/owl/logo-wordmark.webp",
};

/** Scroll range of the flight, in viewport heights from the top of the page. */
const RANGE = { start: 0.05, end: 1.05 };
/** Share of the scroll range spent flying (the clip plays through); the rest is the landing. */
const FLY = 0.86;
const LAST_FRAME = OWL_CLIP.frames - 1;

/** 0-1 position of p inside [a, b], clamped. */
const seg = (p: number, a: number, b: number) => Math.min(1, Math.max(0, (p - a) / (b - a)));
const cubic = (a: number, b: number, c: number, d: number, t: number) => {
  const u = 1 - t;
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
};

type Rect = { x: number; y: number; w: number; h: number };

/**
 * "The owl flies and lands in the navbar" (homepage only).
 *
 * Desktop (MOTION_QUERIES.desktop): the owl rests large in the hero (owl-rest, the clip's first
 * frame, in [data-hero-owl]). Scrolling the first viewport height scrubs one fixed-position flyer
 * along a curve into the navbar logo slot, shrinking, with the wing-flap clip frames scrubbed to
 * scroll. The clip ends on the folded pose, sized and placed so its owl covers the logo's owl;
 * there it cross-fades to the owl cropped from logohsi.png, the plate and wordmark fade in, and at
 * the very end the crops hand over to the untouched logohsi.png <Image>. Fully reversible.
 *   Clip: VP9 WebM with alpha, seeked per frame. Where the decoder drops the alpha (Safari), a WebP
 *   frame atlas drawn to a canvas is used instead; that is checked on the first decoded frame.
 * Mobile and touch: no flight and no clip download; the navbar logo fades in after the hero.
 * Reduced motion: nothing runs; the navbar shows the static logo.
 * Before this runs, globals.css hides the homepage navbar logo (with a timed fail-safe) so it does
 * not flash at the top of the page.
 */
export default function OwlFlight() {
  const [host, setHost] = useState<HTMLElement | null>(null);
  const flyerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => setHost(document.body), []);

  useGSAP(
    () => {
      const flyer = flyerRef.current;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const root = document.documentElement;
      const nav = document.querySelector<HTMLElement>("[data-nav-logo]");
      const slot = nav?.querySelector<HTMLElement>("[data-logo-slot]");
      const full = slot?.querySelector<HTMLElement>("[data-logo-full]");
      const plate = nav?.querySelector<HTMLElement>("[data-logo-plate]");
      const rest = document.querySelector<HTMLElement>("[data-hero-owl]");
      const hero = rest?.closest("section");
      if (!flyer || !video || !canvas || !nav || !slot || !full || !plate || !rest || !hero) return;

      const mm = gsap.matchMedia();

      mm.add(MOTION_QUERIES.desktop, () => {
        root.dataset.owl = "desktop";
        const restImg = rest.querySelector("img");

        // Owl-only and wordmark-only crops of the logo, laid exactly over the Image's own pixels.
        const crop = (src: string) => {
          const img = document.createElement("img");
          img.src = src;
          img.alt = "";
          img.decoding = "async";
          img.className = "owl-crop";
          slot.append(img);
          return img;
        };
        const owlCrop = crop(MEDIA.owl);
        const wordCrop = crop(MEDIA.wordmark);
        // .logo-crop: the 1024px square is drawn slot-width wide, its overflow shifted by 45.3%.
        const inSlot = (b: { x: number; y: number; w: number; h: number }): Rect => {
          const k = slot.clientWidth / LOGO_BOXES.size;
          const shift = (slot.clientWidth - slot.clientHeight) * 0.453;
          return { x: b.x * k, y: b.y * k - shift, w: b.w * k, h: b.h * k };
        };
        const place = (img: HTMLImageElement, r: Rect) =>
          Object.assign(img.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
        const layout = () => {
          place(owlCrop, inSlot(LOGO_BOXES.owl));
          place(wordCrop, inSlot(LOGO_BOXES.wordmark));
        };
        layout();

        // Frame source: the WebM, or the atlas if this browser does not keep its alpha.
        let frame = -1;
        let wanted = 0;
        let atlas: HTMLImageElement | null = null;
        const ctx = canvas.getContext("2d");
        const drawAtlas = (i: number) => {
          if (!atlas?.complete || !ctx) return;
          const { cols, cellW, cellH, step } = OWL_CLIP.atlas;
          const cell = Math.round(i / step);
          ctx.clearRect(0, 0, cellW, cellH);
          ctx.drawImage(atlas, (cell % cols) * cellW, Math.floor(cell / cols) * cellH, cellW, cellH, 0, 0, cellW, cellH);
        };
        const switchToAtlas = () => {
          if (atlas) return;
          video.removeAttribute("src");
          video.load();
          video.hidden = true;
          canvas.hidden = false;
          canvas.width = OWL_CLIP.atlas.cellW;
          canvas.height = OWL_CLIP.atlas.cellH;
          atlas = new Image();
          atlas.onload = () => drawAtlas(wanted);
          atlas.src = MEDIA.atlas;
        };
        const checkAlpha = () => {
          // A corner of the first frame is fully transparent in the clip.
          const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
          if (!probe) return;
          probe.drawImage(video, 0, 0, 8, 8);
          if (probe.getImageData(0, 0, 1, 1).data[3] > 24) switchToAtlas();
        };
        video.addEventListener("loadeddata", checkAlpha, { once: true });
        video.addEventListener("error", switchToAtlas, { once: true });
        video.hidden = false;
        canvas.hidden = true;
        video.preload = "auto";
        video.src = MEDIA.webm;
        video.load();

        // One seek per frame at most, only when the wanted frame changed and no seek is pending.
        const seek = () => {
          if (frame === wanted) return;
          if (atlas) {
            drawAtlas(wanted);
            frame = wanted;
          } else if (video.readyState >= 1 && !video.seeking) {
            video.currentTime = (wanted + 0.5) / OWL_CLIP.fps;
            frame = wanted;
          }
        };
        gsap.ticker.add(seek);

        const state = { p: 0 };
        let baseW = 0;
        let baseH = 0;
        const render = () => {
          const p = state.p;
          const r = rest.getBoundingClientRect();
          if (!baseW) {
            baseW = r.width;
            baseH = r.height;
            Object.assign(flyer.style, { width: `${baseW}px`, height: `${baseH}px` });
          }
          const flying = p > 0.001;
          flyer.style.visibility = flying ? "visible" : "hidden";
          if (restImg) restImg.style.opacity = flying ? "0" : "";

          // Landing frame: the clip's folded owl covers the logo's owl in the navbar.
          const s = slot.getBoundingClientRect();
          const o = inSlot(LOGO_BOXES.owl);
          const owl = { x: s.left + o.x, y: s.top + o.y, w: o.w, h: o.h };
          const endH = owl.h / OWL_FOLDED.h;
          const endW = endH * OWL_CLIP.aspect;
          const end = {
            x: owl.x + owl.w / 2 - (OWL_FOLDED.x + OWL_FOLDED.w / 2) * endW + endW / 2,
            y: owl.y - OWL_FOLDED.y * endH + endH / 2,
          };
          const start = { x: r.left + r.width / 2, y: r.top + r.height / 2 };

          // Fly: a swoop out to the right and back into the slot, shrinking as it goes.
          const u = seg(p, 0, FLY);
          const t = gsap.parseEase("power1.inOut")(u);
          const vw = window.innerWidth;
          const vh = window.innerHeight;
          const c1 = { x: start.x + 0.22 * vw, y: start.y - 0.12 * vh };
          const c2 = { x: end.x + 0.3 * vw, y: end.y + 0.32 * vh };
          const x = cubic(start.x, c1.x, c2.x, end.x, t);
          const y = cubic(start.y, c1.y, c2.y, end.y, t);
          const scale = gsap.utils.interpolate(1, endH / baseH, gsap.parseEase("power2.in")(u));
          // Bank slightly into the turn: tilt follows the horizontal velocity, level at both ends.
          const tilt = Math.sin(u * Math.PI) * (u < 0.5 ? 9 : -6);
          flyer.style.transform = `translate(${x - baseW / 2}px, ${y - baseH / 2}px) scale(${scale}) rotate(${tilt}deg)`;
          wanted = Math.round(u * LAST_FRAME);

          // Land: plate in, flyer out to the logo's own owl, wordmark in, then the untouched logo.
          const landed = p >= 0.999;
          plate.style.opacity = String(seg(p, 0.78, 0.9));
          flyer.style.opacity = String(1 - seg(p, FLY, 0.95));
          owlCrop.style.opacity = landed ? "0" : String(seg(p, FLY, 0.95));
          wordCrop.style.opacity = landed ? "0" : String(seg(p, 0.9, 0.995));
          full.style.opacity = landed ? "" : "0";
        };

        const tween = gsap.to(state, {
          p: 1,
          ease: "none",
          onUpdate: render,
          scrollTrigger: {
            start: () => RANGE.start * window.innerHeight,
            end: () => RANGE.end * window.innerHeight,
            scrub: 0.4,
            invalidateOnRefresh: true,
          },
        });
        const onRefresh = () => {
          baseW = 0;
          layout();
          render();
        };
        ScrollTrigger.addEventListener("refresh", onRefresh);
        render();

        return () => {
          ScrollTrigger.removeEventListener("refresh", onRefresh);
          gsap.ticker.remove(seek);
          tween.scrollTrigger?.kill();
          tween.kill();
          video.removeEventListener("loadeddata", checkAlpha);
          video.removeEventListener("error", switchToAtlas);
          video.preload = "none";
          video.removeAttribute("src");
          video.load();
          atlas = null;
          owlCrop.remove();
          wordCrop.remove();
          for (const el of [plate, full, restImg]) el?.style.removeProperty("opacity");
          flyer.removeAttribute("style");
          delete root.dataset.owl;
        };
      });

      mm.add(MOTION_QUERIES.mobile, () => {
        root.dataset.owl = "mobile";
        // Logo in once the hero has scrolled up under the header. An observer, not a ScrollTrigger:
        // it is a plain toggle and cannot go stale when the layout above it settles late.
        const header = document.querySelector<HTMLElement>("body > header");
        const show = (on: boolean) =>
          gsap.to(nav, { opacity: on ? 1 : 0, duration: on ? 0.45 : 0.25, overwrite: true });
        gsap.set(nav, { opacity: 0 });
        const io = new IntersectionObserver(
          ([entry]) => show(!entry.isIntersecting && entry.boundingClientRect.top < 0),
          { rootMargin: `-${header?.offsetHeight ?? 0}px 0px 0px 0px` },
        );
        io.observe(hero);
        return () => {
          io.disconnect();
          gsap.killTweensOf(nav);
          nav.style.removeProperty("opacity");
          delete root.dataset.owl;
        };
      });

      return () => mm.revert();
    },
    { dependencies: [host] },
  );

  if (!host) return null;
  return createPortal(
    <div ref={flyerRef} className="owl-flyer" aria-hidden="true">
      <video ref={videoRef} muted playsInline preload="none" disablePictureInPicture tabIndex={-1} hidden />
      <canvas ref={canvasRef} hidden />
    </div>,
    host,
  );
}
