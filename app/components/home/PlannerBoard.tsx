"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import {
  HOUSE,
  LENS,
  LOT,
  MAX_CAMERAS,
  PRESETS,
  VIEW,
  clampCam,
  computeCoverage,
  conePolygon,
  planSummary,
  type Camera,
  type Lens,
} from "../../lib/planner";
import { setQuotePrefill } from "./quote-prefill";
import { scrollToElement } from "../motion/scroll";

type Drag = { mode: "move"; i: number; ox: number; oy: number } | { mode: "aim"; i: number };

const LENS_OPTIONS: { id: Lens; label: string }[] = [
  { id: "wide", label: "Wide" },
  { id: "std", label: "Standard" },
  { id: "tele", label: "Long range" },
];

/** Aerial background (slot PL1 in design/MEDIA.md), the square VIEW, built by scripts/encode-planner.mjs. */
const AERIAL = (ext: "avif" | "webp") =>
  [640, 1000, 1600].map((w) => `/media/planner/aerial-${w}.${ext} ${w}w`).join(", ");
const AERIAL_SIZES = "(min-width: 1240px) 740px, (min-width: 901px) 58vw, 92vw";

const toolButton =
  "min-h-11 rounded-[10px] border border-night-line bg-[#0f2233] px-3.5 text-[15px] font-medium text-night-text hover:border-signal disabled:opacity-50";

/**
 * Interactive camera planner over an aerial photo of a corner lot: drag a camera to move it, drag
 * its dot to aim it. Keyboard: focus the board, then arrow keys move the selected camera (Shift =
 * faster), [ and ] rotate it, 1-8 select a camera. Blind areas are shaded red: the lot minus the
 * roof minus every camera's view polygon, softened with a blurred mask.
 */
export default function PlannerBoard() {
  const [cams, setCams] = useState<Camera[]>(() => PRESETS[2].map((c) => ({ ...c })));
  const [sel, setSel] = useState(0);
  const [announce, setAnnounce] = useState("");
  // Icons, handles and labels grow on narrow boards so they stay readable and easy to grab.
  const [k, setK] = useState(1);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const ro = new ResizeObserver(([entry]) => {
      const w = entry.contentRect.width;
      if (w) setK(Math.min(1.8, Math.max(1, 620 / w)));
    });
    ro.observe(svg);
    return () => ro.disconnect();
  }, []);

  const coverage = useMemo(() => computeCoverage(cams), [cams]);
  const cones = useMemo(() => cams.map((c) => conePolygon(c, 64).map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" ")), [cams]);
  const selected = cams[sel];

  const say = (next: Camera[]) => {
    const c = computeCoverage(next);
    const open = c.zones.filter((z) => !z.ok).length;
    setAnnounce(`${c.pct}% of the yard covered. ${open ? `${open} key ${open === 1 ? "spot" : "spots"} still blind.` : "All key spots covered."}`);
  };

  const update = (i: number, patch: Partial<Camera>, announceNow = true) => {
    setCams((prev) => {
      const next = prev.map((c, k) => (k === i ? clampCam({ ...c, ...patch }) : c));
      if (announceNow) say(next);
      return next;
    });
  };

  const toLot = (e: PointerEvent) => {
    const svg = svgRef.current!;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    return pt.matrixTransform(svg.getScreenCTM()!.inverse());
  };

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    const target = e.target as Element;
    const handle = target.closest<SVGElement>("[data-handle]");
    const cam = target.closest<SVGElement>("[data-cam]");
    if (handle) {
      drag.current = { mode: "aim", i: Number(handle.dataset.handle) };
    } else if (cam) {
      const i = Number(cam.dataset.cam);
      const p = toLot(e);
      setSel(i);
      drag.current = { mode: "move", i, ox: p.x - cams[i].x, oy: p.y - cams[i].y };
    } else {
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  };

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d) return;
    const p = toLot(e);
    const c = cams[d.i];
    if (d.mode === "move") update(d.i, { x: p.x - d.ox, y: p.y - d.oy }, false);
    else update(d.i, { a: (Math.atan2(p.y - c.y, p.x - c.x) * 180) / Math.PI }, false);
  };

  const endDrag = () => {
    if (drag.current) say(cams);
    drag.current = null;
  };

  const onKeyDown = (e: KeyboardEvent<SVGSVGElement>) => {
    if (/^[1-8]$/.test(e.key) && Number(e.key) <= cams.length) {
      setSel(Number(e.key) - 1);
      e.preventDefault();
      return;
    }
    if (!selected) return;
    const step = e.shiftKey ? 48 : 16;
    const moves: Record<string, Partial<Camera>> = {
      ArrowLeft: { x: selected.x - step },
      ArrowRight: { x: selected.x + step },
      ArrowUp: { y: selected.y - step },
      ArrowDown: { y: selected.y + step },
      "[": { a: selected.a - 10 },
      "]": { a: selected.a + 10 },
    };
    const patch = moves[e.key];
    if (!patch) return;
    update(sel, patch);
    e.preventDefault();
  };

  const loadPreset = (n: 2 | 4) => {
    const next = PRESETS[n].map((c) => ({ ...c }));
    setCams(next);
    setSel(0);
    say(next);
  };

  const addCamera = () => {
    if (cams.length >= MAX_CAMERAS) return;
    const next = [...cams, clampCam({ x: 420 + (cams.length % 5) * 100, y: 120, a: 90, l: "std" })];
    setCams(next);
    setSel(next.length - 1);
    say(next);
  };

  const removeCamera = () => {
    if (!cams.length) return;
    const next = cams.filter((_, i) => i !== sel);
    setCams(next);
    setSel(Math.max(0, sel - 1));
    say(next);
  };

  const sendPlan = () => {
    setQuotePrefill(planSummary(cams), ["Cameras"]);
    const quote = document.getElementById("quote");
    const name = quote?.querySelector<HTMLInputElement>('input[name="name"]');
    if (!quote) return;
    name?.focus({ preventScroll: true });
    scrollToElement(quote);
  };

  const aim = selected ? Math.round(((selected.a % 360) + 360) % 360) : 0;

  return (
    <div className="mt-8 grid items-start gap-[clamp(18px,3vw,36px)] min-[901px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div>
        <div className="relative aspect-square overflow-hidden rounded-[20px] border border-night-line bg-[#141c22]">
          <picture>
            <source type="image/avif" srcSet={AERIAL("avif")} sizes={AERIAL_SIZES} />
            <source type="image/webp" srcSet={AERIAL("webp")} sizes={AERIAL_SIZES} />
            <img
              src="/media/planner/aerial-1000.webp"
              alt=""
              width={1600}
              height={1600}
              loading="lazy"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover"
            />
          </picture>
          <svg
            ref={svgRef}
            viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`}
            className="absolute inset-0 block h-full w-full touch-none select-none focus-visible:outline-none"
            role="application"
            aria-roledescription="camera planner"
            aria-label={`Aerial view of a corner lot at night: house in the middle, fenced backyard at the top, driveway on the right, front walkway and sidewalk at the bottom. Camera ${sel + 1} of ${cams.length} selected. Arrow keys move it, [ and ] rotate it, number keys select a camera.`}
            tabIndex={0}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onKeyDown={onKeyDown}
          >
            <defs>
              <filter id="planner-soft" x="-5%" y="-5%" width="110%" height="110%">
                <feGaussianBlur stdDeviation="7" />
              </filter>
              {/* Blind = lot, minus the roof, minus everything a camera sees. */}
              <mask id="planner-blind" maskUnits="userSpaceOnUse" x={VIEW.x} y={VIEW.y} width={VIEW.w} height={VIEW.h}>
                <g filter="url(#planner-soft)">
                  <rect x={LOT.x} y={LOT.y} width={LOT.w} height={LOT.h} fill="#fff" />
                  <rect x={HOUSE.x} y={HOUSE.y} width={HOUSE.w} height={HOUSE.h} fill="#000" />
                  {cones.map((pts, i) => (
                    <polygon key={i} points={pts} fill="#000" />
                  ))}
                </g>
              </mask>
              {cams.map((c, i) => (
                <radialGradient key={i} id={`planner-cone-${i}`} gradientUnits="userSpaceOnUse" cx={c.x} cy={c.y} r={LENS[c.l].r}>
                  <stop offset="0" stopColor="#5fd4ff" stopOpacity={i === sel ? 0.7 : 0.58} />
                  <stop offset="0.6" stopColor="#5fd4ff" stopOpacity={i === sel ? 0.4 : 0.3} />
                  <stop offset="1" stopColor="#5fd4ff" stopOpacity="0.1" />
                </radialGradient>
              ))}
            </defs>

            <rect x={LOT.x} y={LOT.y} width={LOT.w} height={LOT.h} fill="#ff3d5f" fillOpacity={0.3} mask="url(#planner-blind)" />

            <g>
              {cones.map((pts, i) => (
                <polygon
                  key={i}
                  points={pts}
                  fill={`url(#planner-cone-${i})`}
                  stroke="#5fd4ff"
                  strokeOpacity={i === sel ? 0.75 : 0.35}
                  strokeWidth={1.5 * k}
                  strokeLinejoin="round"
                />
              ))}
            </g>

            <g fontFamily="Inter, sans-serif" fontWeight={600}>
              {coverage.zones.map((z) => (
                <g key={z.n}>
                  <circle cx={z.x} cy={z.y} r={11 * k} fill={z.ok ? "#ffcf6b" : "#0b1620"} fillOpacity={z.ok ? 1 : 0.55} stroke="#ffcf6b" strokeWidth={3.5 * k} />
                  <text
                    x={z.x}
                    y={z.y + 30 * k}
                    textAnchor="middle"
                    fontSize={15 * k}
                    fill="#f4f8fb"
                    stroke="#0b1620"
                    strokeWidth={4 * k}
                    strokeLinejoin="round"
                    paintOrder="stroke"
                    aria-hidden="true"
                  >
                    {z.n}
                  </text>
                </g>
              ))}
            </g>

            <g>
              {cams.map((c, i) => {
                const reach = 84 * k;
                const hx = c.x + Math.cos((c.a * Math.PI) / 180) * reach;
                const hy = c.y + Math.sin((c.a * Math.PI) / 180) * reach;
                const isSel = i === sel;
                return (
                  <g key={i}>
                    <g data-cam={i} className="cursor-grab active:cursor-grabbing">
                      {isSel && <line x1={c.x} y1={c.y} x2={hx} y2={hy} stroke="#e6eef4" strokeWidth={2 * k} strokeDasharray={`${6 * k} ${4 * k}`} />}
                      <circle cx={c.x} cy={c.y} r={36 * k} fill="transparent" />
                      {/* Top-down camera: mount, body and a lens wedge pointing along the aim. */}
                      <g transform={`translate(${c.x} ${c.y}) rotate(${c.a}) scale(${1.35 * k})`}>
                        <rect x={-24} y={-5} width={8} height={10} rx={2} fill="#a9bccb" stroke="#0b1620" strokeWidth={2} />
                        <rect x={-17} y={-11} width={27} height={22} rx={6} fill="#e6eef4" stroke={isSel ? "#5fd4ff" : "#0b1620"} strokeWidth={isSel ? 3 : 2.5} />
                        <path d="M9 -7 L22 -12 L22 12 L9 7 Z" fill="#1b3346" stroke="#0b1620" strokeWidth={2} strokeLinejoin="round" />
                        <rect x={20} y={-9} width={3} height={18} rx={1.5} fill="#5fd4ff" />
                      </g>
                      <g transform={`translate(${c.x - 26 * k} ${c.y - 26 * k}) scale(${1.25 * k})`}>
                        <circle r={10} fill={isSel ? "#5fd4ff" : "#0b1620"} stroke={isSel ? "#0b1620" : "#e6eef4"} strokeWidth={1.5} />
                        <text y={4.5} textAnchor="middle" fontSize={13} fontWeight={700} fontFamily="Inter, sans-serif" fill={isSel ? "#0b1620" : "#f4f8fb"}>
                          {i + 1}
                        </text>
                      </g>
                    </g>
                    {isSel && (
                      <circle data-handle={i} cx={hx} cy={hy} r={12 * k} fill="#5fd4ff" stroke="#0b1620" strokeWidth={3 * k} className="cursor-crosshair" />
                    )}
                  </g>
                );
              })}
            </g>
          </svg>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={toolButton} onClick={addCamera} disabled={cams.length >= MAX_CAMERAS}>
            Add camera
          </button>
          <button type="button" className={toolButton} onClick={removeCamera} disabled={!cams.length}>
            Remove selected
          </button>
          <button type="button" className={toolButton} onClick={() => loadPreset(2)}>
            2 cameras: front
          </button>
          <button type="button" className={toolButton} onClick={() => loadPreset(4)}>
            4 cameras: whole yard
          </button>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-3.5 text-sm text-night-muted">
          <span className="flex items-center gap-1.5"><i aria-hidden="true" className="h-3 w-5 rounded-sm bg-[linear-gradient(90deg,#5fd4ffaa,#5fd4ff22)]" />Camera view</span>
          <span className="flex items-center gap-1.5"><i aria-hidden="true" className="h-3 w-5 rounded-sm bg-alert/50" />Blind area</span>
          <span className="flex items-center gap-1.5"><i aria-hidden="true" className="size-3 rounded-full border-2 border-lamp" />Key spot</span>
        </div>
      </div>

      <div className="grid gap-[18px] rounded-[20px] border border-night-line bg-night-panel p-[22px]">
        <div>
          <p className="font-display text-[clamp(48px,6vw,72px)] font-extrabold leading-none text-signal tabular-nums">
            {coverage.pct}%{" "}<span className="ml-1 font-sans text-[17px] font-medium text-night-muted">of the yard covered</span>
          </p>
          <p className="mt-1.5 text-[13px] text-night-muted">
            {cams.length} {cams.length === 1 ? "camera" : "cameras"} placed
            {cams.length ? ` · camera ${sel + 1} selected` : ""}
          </p>
          <p className="sr-only" aria-live="polite">{announce}</p>
        </div>
        <ul className="grid gap-1.5 text-[15px]">
          {coverage.zones.map((z) => (
            <li key={z.n} className="flex justify-between gap-2.5 rounded-[10px] bg-[#0f2233] px-3 py-2">
              <span>{z.n}</span>
              <span className={`whitespace-nowrap font-semibold ${z.ok ? "text-[#5ff0a8]" : "text-alert"}`}>
                {z.ok ? "Covered" : "Blind spot"}
              </span>
            </li>
          ))}
        </ul>
        <div className="grid gap-2.5">
          <label htmlFor="planner-aim" className="text-sm text-night-muted">Aim of selected camera</label>
          <input
            id="planner-aim"
            type="range"
            min={0}
            max={359}
            value={aim}
            disabled={!selected}
            onChange={(e) => update(sel, { a: Number(e.target.value) })}
            className="h-7 w-full accent-signal"
          />
          <span id="planner-lens" className="text-[13px] text-night-muted">Lens</span>
          <div role="group" aria-labelledby="planner-lens" className="flex flex-wrap gap-1.5">
            {LENS_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={selected?.l === opt.id}
                disabled={!selected}
                onClick={() => update(sel, { l: opt.id })}
                className={`${toolButton} aria-pressed:border-signal aria-pressed:bg-[#173a52]`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <button type="button" className="btn btn-primary min-h-12 text-base" onClick={sendPlan}>
          Send this plan with my quote
        </button>
      </div>
    </div>
  );
}
