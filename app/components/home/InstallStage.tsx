"use client";

import { useRef } from "react";
import { gsap, ScrollTrigger, useGSAP, MOTION_QUERIES } from "../motion/gsap";
import { INSTALL_STEPS } from "./install-steps";

const STEPS = INSTALL_STEPS.length;
/** Pivot of each view cone: the camera lens it comes from (SVG user units). */
const CONE_ORIGINS = ["146 196", "654 196", "652 402"];

/**
 * Cutaway house from design/prototype.html. The markup's base state is the finished install,
 * which is what mobile, touch, reduced motion and no-JS visitors see.
 *
 * Desktop: one scrubbed timeline pinned for 250vh, one unit per step:
 *   0 cables draw in, 1 cameras appear and their view cones sweep, 2 lights glow and the
 *   doorbell ring lights, 3 the keypad turns green and the bolt slides, 4 the TV is mounted.
 * Everything is driven by scroll position; nothing loops on its own.
 */
export default function InstallStage() {
  const svgRef = useRef<SVGSVGElement>(null);

  useGSAP(() => {
    const svg = svgRef.current;
    const pin = svg?.closest<HTMLElement>("[data-install-pin]");
    if (!svg || !pin) return;
    const steps = [...pin.querySelectorAll<HTMLElement>("[data-step]")];
    const bar = pin.querySelector<HTMLElement>("[data-install-bar]");
    const track = pin.querySelector<HTMLElement>("[data-install-bar-track]");
    const q = gsap.utils.selector(svg);

    const mm = gsap.matchMedia();
    mm.add(MOTION_QUERIES.desktop, () => {
      let current = -1;
      const setStep = (index: number) => {
        if (index === current) return;
        current = index;
        steps.forEach((li, i) => {
          li.dataset.state = i === index ? "active" : i < index ? "done" : "next";
          if (i === index) li.setAttribute("aria-current", "step");
          else li.removeAttribute("aria-current");
        });
      };
      pin.dataset.animated = "true";
      track?.classList.remove("hidden");
      setStep(0);

      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: pin,
          start: () => `top ${document.querySelector("body > header")?.getBoundingClientRect().height ?? 0}px`,
          end: "+=250%",
          pin: true,
          scrub: 0.5,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            setStep(Math.min(STEPS - 1, Math.floor(self.progress * STEPS)));
            if (bar) gsap.set(bar, { scaleX: self.progress });
          },
        },
      });

      // 0. Cabling: each run draws from the network point outwards, slightly staggered.
      tl.fromTo(q(".cab"), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.8, stagger: 0.04 }, 0);
      tl.fromTo(q(".led"), { fill: "#2a4a60" }, { fill: "#5fd4ff", duration: 0.2 }, 0.8);

      // 1. Cameras appear, then their cones sweep left and right and settle, all on scroll.
      tl.fromTo(q(".cam"), { autoAlpha: 0, y: -8 }, { autoAlpha: 1, y: 0, duration: 0.25, stagger: 0.05 }, 1);
      tl.fromTo(q(".cone"), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.25 }, 1.1);
      const svgOrigin = (i: number) => CONE_ORIGINS[i];
      tl.fromTo(q(".cone"), { rotation: -8, svgOrigin }, { rotation: 8, svgOrigin, duration: 0.4, ease: "sine.inOut" }, 1.3);
      tl.to(q(".cone"), { rotation: 0, svgOrigin, duration: 0.3, ease: "sine.inOut" }, 1.7);

      // 2. Smart home: rooms light up one after another, the doorbell ring glows.
      tl.fromTo(q(".glow"), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.6, stagger: 0.1 }, 2);
      tl.fromTo(q(".ring"), { autoAlpha: 0, scale: 0.6 }, { autoAlpha: 1, scale: 1, duration: 0.3, transformOrigin: "50% 50%" }, 2.5);

      // 3. Access control: keypad goes from red to green, the bolt slides back, "Unlocked".
      tl.fromTo(q(".keyled"), { fill: "#ff4f6d" }, { fill: "#5ff0a8", duration: 0.2 }, 3.1);
      tl.fromTo(q(".bolt"), { x: 0 }, { x: -10, duration: 0.3 }, 3.2);
      tl.fromTo(q(".ok"), { autoAlpha: 0, y: 6 }, { autoAlpha: 1, y: 0, duration: 0.3 }, 3.4);

      // 4. TV: lifted onto the wall and settled.
      tl.fromTo(q(".tv"), { autoAlpha: 0, y: -24 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: "power2.out" }, 4.1);
      tl.to({}, { duration: 0.4 }, 4.6); // hold the finished house before the pin releases

      // The hero above may add its own pin later (after its video loads); keep order right.
      ScrollTrigger.sort();

      return () => {
        delete pin.dataset.animated;
        track?.classList.add("hidden");
        steps.forEach((li) => {
          delete li.dataset.state;
          li.removeAttribute("aria-current");
        });
      };
    });

    return () => mm.revert();
  });

  return (
    <svg
      ref={svgRef}
      className="absolute inset-0 h-full w-full"
      viewBox="0 0 800 560"
      preserveAspectRatio="xMidYMax meet"
      role="img"
      aria-label="Cutaway of a two-storey house showing cabling, cameras, smart lights, door access and a mounted TV"
    >
      <defs>
        <radialGradient id="install-lamp">
          <stop offset="0" stopColor="#ffcf6b" stopOpacity=".55" />
          <stop offset="1" stopColor="#ffcf6b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="install-cone" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5fd4ff" stopOpacity=".42" />
          <stop offset="1" stopColor="#5fd4ff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="install-tv" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2f7fb0" />
          <stop offset="1" stopColor="#5fd4ff" />
        </linearGradient>
      </defs>
      <rect width="800" height="560" fill="#0b1926" />
      <g fill="#15304a">
        <rect x="0" y="420" width="40" height="80" />
        <rect x="44" y="380" width="30" height="120" />
        <rect x="690" y="400" width="50" height="100" />
        <rect x="744" y="360" width="56" height="140" />
      </g>
      <rect y="500" width="800" height="60" fill="#10302b" />
      <polygon className="cone" points="146,196 30,500 150,500" fill="url(#install-cone)" />
      <polygon className="cone" points="654,196 650,500 790,500" fill="url(#install-cone)" />
      <polygon className="cone" points="652,402 680,500 800,500" fill="url(#install-cone)" />
      <polygon points="132,174 400,64 668,174" fill="#24435a" />
      <polygon points="400,64 668,174 600,174" fill="#1d384d" />
      <rect x="160" y="172" width="480" height="328" fill="#1c374c" />
      <rect x="168" y="180" width="228" height="146" fill="#21405a" />
      <rect x="404" y="180" width="228" height="146" fill="#1f3d55" />
      <rect x="168" y="334" width="288" height="166" fill="#21405a" />
      <rect x="464" y="334" width="168" height="166" fill="#1f3d55" />
      <circle className="glow" cx="282" cy="200" r="90" fill="url(#install-lamp)" />
      <circle className="glow" cx="518" cy="200" r="90" fill="url(#install-lamp)" />
      <circle className="glow" cx="312" cy="354" r="100" fill="url(#install-lamp)" />
      <circle className="glow" cx="548" cy="354" r="80" fill="url(#install-lamp)" />
      <g fill="#355b78">
        <rect x="276" y="180" width="12" height="6" />
        <rect x="512" y="180" width="12" height="6" />
        <rect x="306" y="334" width="12" height="6" />
        <rect x="542" y="334" width="12" height="6" />
      </g>
      <rect x="190" y="270" width="46" height="56" rx="4" fill="#0f2233" stroke="#36607e" strokeWidth="2" />
      <g className="led" fill="#5fd4ff">
        <rect x="198" y="280" width="30" height="5" rx="2" />
        <rect x="198" y="292" width="30" height="5" rx="2" />
        <rect x="198" y="304" width="30" height="5" rx="2" />
      </g>
      <rect x="262" y="290" width="100" height="8" fill="#355b78" />
      <rect x="290" y="258" width="46" height="30" rx="3" fill="#0f2233" stroke="#36607e" strokeWidth="2" />
      <rect x="430" y="276" width="150" height="34" rx="6" fill="#2b4e6a" />
      <rect x="430" y="264" width="40" height="18" rx="5" fill="#3a6585" />
      <path d="M470 500 470 478 492 478 492 456 514 456 514 434 536 434 536 412 558 412 558 390 580 390 580 334" fill="none" stroke="#355b78" strokeWidth="6" />
      <rect x="596" y="398" width="40" height="102" rx="3" fill="#13283a" stroke="#36607e" strokeWidth="2" />
      <rect className="bolt" x="602" y="446" width="14" height="5" rx="2" fill="#a9bccb" transform="translate(-10 0)" />
      <rect x="574" y="424" width="14" height="22" rx="3" fill="#0b1620" stroke="#36607e" strokeWidth="1.5" />
      <circle className="keyled" cx="581" cy="430" r="3" fill="#5ff0a8" />
      <g className="ok">
        <rect x="520" y="372" width="62" height="22" rx="11" fill="#5ff0a8" />
        <text x="551" y="387" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="12" fontWeight="600" fill="#08261a">
          Unlocked
        </text>
      </g>
      <circle cx="420" cy="402" r="9" fill="#0f2233" stroke="#a9bccb" strokeWidth="2" />
      <circle className="ring" cx="420" cy="402" r="16" fill="none" stroke="#ffcf6b" strokeWidth="2" />
      <rect x="190" y="458" width="150" height="34" rx="10" fill="#2b4e6a" />
      <rect x="190" y="446" width="26" height="46" rx="8" fill="#325a79" />
      <rect x="314" y="446" width="26" height="46" rx="8" fill="#325a79" />
      <g className="tv">
        <rect x="240" y="372" width="124" height="70" rx="4" fill="#0b1620" stroke="#4a7697" strokeWidth="2" />
        <rect x="246" y="378" width="112" height="58" rx="2" fill="url(#install-tv)" opacity=".85" />
        <path d="M262 420l22-18 16 12 18-16 22 22" fill="none" stroke="#e6f6ff" strokeWidth="2.5" strokeOpacity=".7" />
      </g>
      <g className="cables" fill="none" stroke="#5fd4ff" strokeWidth="3" strokeLinecap="round" strokeDasharray="1" style={{ filter: "drop-shadow(0 0 3px #5fd4ff)" }}>
        <path className="cab" pathLength={1} d="M213 270V186H150" />
        <path className="cab" pathLength={1} d="M236 282H250V190H652" />
        <path className="cab" pathLength={1} d="M200 326V360H300V372" />
        <path className="cab" pathLength={1} d="M216 326V350H420V393" />
        <path className="cab" pathLength={1} d="M226 326V342H581V424" />
        <path className="cab" pathLength={1} d="M226 342H660V396" />
      </g>
      <g className="cam">
        <rect x="128" y="178" width="30" height="16" rx="5" fill="#e6eef4" />
        <circle cx="140" cy="188" r="4.5" fill="#0b1620" />
      </g>
      <g className="cam">
        <rect x="642" y="178" width="30" height="16" rx="5" fill="#e6eef4" />
        <circle cx="660" cy="188" r="4.5" fill="#0b1620" />
      </g>
      <g className="cam">
        <rect x="646" y="392" width="12" height="20" rx="3" fill="#e6eef4" />
        <circle cx="652" cy="400" r="3" fill="#0b1620" />
      </g>
    </svg>
  );
}
