"use client";

import { useRef } from "react";
import { gsap, useGSAP, MOTION_QUERIES } from "../motion/gsap";

/**
 * Street with a house, a corner shop and a small office (design/prototype.html).
 * The base markup shows every camera cone. When motion is allowed, the cones fade and widen in,
 * building by building, the first time the street scrolls into view.
 */
export default function StreetIllustration() {
  const svgRef = useRef<SVGSVGElement>(null);

  useGSAP(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const mm = gsap.matchMedia();
    mm.add(`${MOTION_QUERIES.desktop}, ${MOTION_QUERIES.mobile}`, () => {
      const buildings = gsap.utils.toArray<SVGGElement>(svg.querySelectorAll("[data-building]"));
      const tl = gsap.timeline({ scrollTrigger: { trigger: svg, start: "top 75%", once: true } });
      buildings.forEach((b, i) => {
        tl.from(
          b.querySelectorAll(".street-cone"),
          { autoAlpha: 0, scaleX: 0.3, transformOrigin: "50% 0%", duration: 0.6, ease: "power2.out" },
          i * 0.25
        );
      });
    });
    return () => mm.revert();
  });

  return (
    <svg
      ref={svgRef}
      className="block h-auto w-full"
      viewBox="0 0 1200 360"
      role="img"
      aria-label="Street with a house, a corner shop and a small office, each covered by cameras"
    >
      <defs>
        <linearGradient id="street-cone" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5fd4ff" stopOpacity=".38" />
          <stop offset="1" stopColor="#5fd4ff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="1200" height="360" fill="#0c1b28" />
      <g fill="#132b40">
        <rect x="0" y="120" width="70" height="170" />
        <rect x="380" y="90" width="60" height="200" />
        <rect x="760" y="70" width="60" height="220" />
        <rect x="1130" y="110" width="70" height="180" />
      </g>
      <rect y="290" width="1200" height="70" fill="#14303d" />
      <path d="M0 330h1200" stroke="#ffcf6b" strokeOpacity=".25" strokeWidth="3" strokeDasharray="40 36" />

      <g data-building="house">
        <polygon className="street-cone" points="130,140 40,290 190,290" fill="url(#street-cone)" />
        <polygon className="street-cone" points="318,140 270,290 400,290" fill="url(#street-cone)" />
        <rect x="120" y="150" width="210" height="140" fill="#223f56" />
        <polygon points="100,154 225,80 350,154" fill="#2c516e" />
        <g fill="#ffcf6b">
          <rect x="146" y="180" width="44" height="36" rx="2" />
          <rect x="262" y="180" width="44" height="36" rx="2" opacity=".8" />
        </g>
        <rect x="206" y="226" width="38" height="64" rx="2" fill="#152a39" />
        <rect x="116" y="146" width="20" height="11" rx="3" fill="#e6eef4" />
        <rect x="314" y="146" width="20" height="11" rx="3" fill="#e6eef4" />
      </g>

      <g data-building="shop">
        <polygon className="street-cone" points="508,150 470,290 620,290" fill="url(#street-cone)" />
        <polygon className="street-cone" points="700,150 600,290 740,290" fill="url(#street-cone)" />
        <rect x="490" y="110" width="230" height="180" fill="#2a3f52" />
        <rect x="490" y="104" width="230" height="16" fill="#344e66" />
        <path d="M486 150h238l-14 30H500z" fill="#ff7a5c" />
        <path d="M510 150v30M540 150v30M570 150v30M600 150v30M630 150v30M660 150v30M690 150v30" stroke="#d65a40" strokeWidth="10" />
        <rect x="508" y="196" width="120" height="70" fill="#ffcf6b" opacity=".85" />
        <rect x="644" y="196" width="56" height="94" fill="#152a39" />
        <rect x="684" y="236" width="8" height="14" rx="2" fill="#0b1620" />
        <circle cx="688" cy="241" r="2" fill="#5ff0a8" />
        <rect x="496" y="134" width="20" height="11" rx="3" fill="#e6eef4" />
        <rect x="692" y="134" width="20" height="11" rx="3" fill="#e6eef4" />
      </g>

      <g data-building="office">
        <polygon className="street-cone" points="878,120 840,290 990,290" fill="url(#street-cone)" />
        <polygon className="street-cone" points="1072,120 990,290 1120,290" fill="url(#street-cone)" />
        <rect x="860" y="90" width="230" height="200" fill="#1e3a50" />
        <g fill="#5fd4ff" opacity=".28">
          <rect x="876" y="108" width="62" height="44" />
          <rect x="944" y="108" width="62" height="44" />
          <rect x="1012" y="108" width="62" height="44" />
          <rect x="876" y="160" width="62" height="44" />
          <rect x="1012" y="160" width="62" height="44" />
        </g>
        <rect x="944" y="160" width="62" height="44" fill="#ffcf6b" opacity=".8" />
        <rect x="944" y="222" width="62" height="68" fill="#152a39" />
        <rect x="1014" y="240" width="9" height="16" rx="2" fill="#0b1620" />
        <circle cx="1018.5" cy="246" r="2" fill="#5ff0a8" />
        <rect x="866" y="106" width="20" height="11" rx="3" fill="#e6eef4" />
        <rect x="1064" y="106" width="20" height="11" rx="3" fill="#e6eef4" />
      </g>
    </svg>
  );
}
