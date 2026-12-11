"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { gsap, ScrollTrigger, useGSAP, MOTION_QUERIES } from "../motion/gsap";
import { LOGO_BOXES, OWL_CLIP, OWL_FOLDED } from "./owl-geometry";

// Slot O1 in design/MEDIA.md, built by scripts/encode-owl.mjs.
const MEDIA = {
  atlas: "/media/owl/owl-atlas.webp",
  owl: "/media/owl/logo-owl.webp",
  wordmark: "/media/owl/logo-wordmark.webp",
};

/** Scroll range of the flight, in viewport heights from the top of the page. */
const RANGE = { start: 0.04, end: 1.05 };
/** Share of the scroll range spent flying (the clip plays through); the rest is the landing. */
const FLY = 0.86;
/** Share of the range over which the navbar's own owl leaves the chip as the hero owl takes off. */
const LIFT = 0.06;
const LAST_FRAME = OWL_CLIP.frames - 1;
/** Share of the flight over which the clip plays; the rest is a glide with the wings folded. */
const CLIP_END = 0.92;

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
 * Desktop (MOTION_QUERIES.desktop):
 * - At rest (top of the page) the owl sits large in the hero ([data-hero-owl], the clip's first
 *   frame, on a soft light glow) and the navbar chip shows the static logo.
 * - As the flight starts, the chip's static logo is swapped for its two exact crops (owl + wordmark,
 *   pixel-identical together) and the chip's owl fades out: the chip keeps the wordmark and waits.
 * - One fixed-position canvas flies a curve from the hero slot to the chip, shrinking, drawing the
 *   wing-flap frame for the scroll position from a WebP frame atlas (all browsers; the drawn frame
 *   index is mirrored to canvas[data-frame]). The clip ends folded, sized and placed so its owl
 *   covers the logo's owl in the chip; there it cross-fades to the owl crop, and at the end the crops
 *   hand back to the untouched logohsi.png <Image>. Fully reversible.
 * - Start and end rects are read on every render, so a refresh, resize or late layout cannot leave
 *   the owl landing off target.
 * Mobile and touch: no flight and nothing downloaded; the navbar logo fades in after the hero.
 * Reduced motion: nothing runs; the navbar shows the static logo.
 *
 * Positioning that the effect depends on is set inline here, not only in globals.css, so a stale or
 * missing stylesheet cannot drop the flyer into the page flow.
 */
export default function OwlFlight() {
  const [host, setHost] = useState<HTMLElement | null>(null);
  const flyerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => setHost(document.body), []);

  useGSAP(
    () => {
      const flyer = flyerRef.current;
      const canvas = canvasRef.current;
      const root = document.documentElement;
      const nav = document.querySelector<HTMLElement>("[data-nav-logo]");
      const slot = nav?.querySelector<HTMLElement>("[data-logo-slot]");
      const full = slot?.querySelector<HTMLElement>("[data-logo-full]");
      const rest = document.querySelector<HTMLElement>("[data-hero-owl]");
      const hero = rest?.closest("section");
      const ctx = canvas?.getContext("2d");
      if (!flyer || !canvas || !ctx || !nav || !slot || !full || !rest || !hero) return;

      const mm = gsap.matchMedia();

      mm.add(MOTION_QUERIES.desktop, () => {
        root.dataset.owl = "desktop";
        const restArt = rest.querySelector<HTMLElement>("[data-hero-owl-art]");

        // Owl-only and wordmark-only crops of the logo, laid exactly over the Image's own pixels.
        const crop = (src: string) => {
          const img = document.createElement("img");
          img.src = src;
          img.alt = "";
          img.decoding = "async";
          img.className = "owl-crop";
          Object.assign(img.style, { position: "absolute", maxWidth: "none", opacity: "0", pointerEvents: "none" });
          slot.append(img);
          return img;
        };
        const owlCrop = crop(MEDIA.owl);
        const wordCrop = crop(MEDIA.wordmark);
        // .logo-crop: the 1024px square is drawn slot-width wide, its overflow shifted by 45.3%.
        const inSlot = (b: Rect): Rect => {
          const k = slot.clientWidth / LOGO_BOXES.size;
          const shift = (slot.clientWidth - slot.clientHeight) * 0.453;
          return { x: b.x * k, y: b.y * k - shift, w: b.w * k, h: b.h * k };
        };
        const place = (img: HTMLImageElement, r: Rect) =>
          Object.assign(img.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
        const layout = () => {
          place(owlCrop, inSlot({ ...LOGO_BOXES.owl }));
          place(wordCrop, inSlot({ ...LOGO_BOXES.wordmark }));
        };

        // Frames: one WebP atlas, drawn to the canvas (desktop only: requested here, not in HTML).
        const { cols, cellW, cellH, step } = OWL_CLIP.atlas;
        canvas.width = cellW;
        canvas.height = cellH;
        let drawn = -1;
        let wanted = 0;
        const atlas = new Image();
        atlas.decoding = "async";
        const draw = () => {
          const cell = Math.round(wanted / step);
          if (cell === drawn || !atlas.complete || !atlas.naturalWidth) return;
          ctx.clearRect(0, 0, cellW, cellH);
          ctx.drawImage(atlas, (cell % cols) * cellW, Math.floor(cell / cols) * cellH, cellW, cellH, 0, 0, cellW, cellH);
          drawn = cell;
          canvas.dataset.frame = String(cell * step);
        };
        atlas.onload = draw;
        atlas.src = MEDIA.atlas;

        const state = { p: 0 };
        const render = () => {
          const p = state.p;
          layout();

          // Start: the hero slot's art box (live, the hero may be pinned or not).
          const r = (restArt ?? rest).getBoundingClientRect();
          // End: the clip frame placed so its folded owl covers the logo's owl in the chip (live).
          const s = slot.getBoundingClientRect();
          const o = inSlot({ ...LOGO_BOXES.owl });
          const endH = o.h / OWL_FOLDED.h;
          const endW = endH * OWL_CLIP.aspect;
          const end = {
            x: s.left + o.x + o.w / 2 - (OWL_FOLDED.x + OWL_FOLDED.w / 2) * endW + endW / 2,
            y: s.top + o.y - OWL_FOLDED.y * endH + endH / 2,
          };
          const start = { x: r.left + r.width / 2, y: r.top + r.height / 2 };

          // Fly: rise up and to the left out of the hero, then glide in from the left at chip height,
          // so the owl never crosses the wordmark or the header's bottom edge on its way in. It
          // shrinks evenly, and the clip finishes (wings folded) before the last stretch of the glide.
          const u = seg(p, 0, FLY);
          const t = gsap.parseEase("power1.inOut")(u);
          const vh = window.innerHeight;
          const c1 = { x: Math.max(24, start.x - 140), y: start.y - 0.22 * vh };
          const c2 = { x: Math.max(24, end.x - 200), y: end.y };
          const x = cubic(start.x, c1.x, c2.x, end.x, t);
          const y = cubic(start.y, c1.y, c2.y, end.y, t);
          const scale = gsap.utils.interpolate(r.width, endW, gsap.parseEase("power1.inOut")(u)) / r.width;
          const tilt = -Math.sin(Math.min(1, u / CLIP_END) * Math.PI) * 7;
          Object.assign(flyer.style, {
            width: `${r.width}px`,
            height: `${r.height}px`,
            transform: `translate(${x - r.width / 2}px, ${y - r.height / 2}px) scale(${scale}) rotate(${tilt}deg)`,
          });
          wanted = Math.round(Math.min(1, u / CLIP_END) * LAST_FRAME);
          draw();

          // Chip: the static logo whenever the flight is not running; during it, the wordmark crop
          // stays and the owl crop leaves (take-off) and comes back (landing) under the flyer.
          const flying = p > 0.001 && p < 0.999;
          full.style.opacity = flying ? "0" : "";
          wordCrop.style.opacity = flying ? "1" : "0";
          owlCrop.style.opacity = flying ? String(Math.max(1 - seg(p, 0, LIFT), seg(p, FLY, 0.95))) : "0";
          flyer.style.visibility = flying ? "visible" : "hidden";
          flyer.style.opacity = String(1 - seg(p, FLY, 0.95));
          flyer.style.setProperty("--glow", String(1 - seg(p, 0.5, FLY)));
          if (restArt) restArt.style.opacity = p > 0.001 ? "0" : "";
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
        ScrollTrigger.addEventListener("refresh", render);
        window.addEventListener("resize", render);
        render();

        return () => {
          ScrollTrigger.removeEventListener("refresh", render);
          window.removeEventListener("resize", render);
          tween.scrollTrigger?.kill();
          tween.kill();
          atlas.onload = null;
          atlas.src = "";
          owlCrop.remove();
          wordCrop.remove();
          full.style.removeProperty("opacity");
          restArt?.style.removeProperty("opacity");
          flyer.style.cssText = FLYER_STYLE;
          delete canvas.dataset.frame;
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
    <div ref={flyerRef} className="owl-flyer" aria-hidden="true" style={FLYER_INLINE}>
      <span className="owl-glow" />
      <canvas ref={canvasRef} style={{ position: "relative", display: "block", width: "100%", height: "100%" }} />
    </div>,
    host,
  );
}

const FLYER_INLINE = {
  position: "fixed",
  left: 0,
  top: 0,
  zIndex: 1101,
  visibility: "hidden",
  pointerEvents: "none",
  transformOrigin: "50% 50%",
} as const;
const FLYER_STYLE =
  "position: fixed; left: 0px; top: 0px; z-index: 1101; visibility: hidden; pointer-events: none; transform-origin: 50% 50%;";
