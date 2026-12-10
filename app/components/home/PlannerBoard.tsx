"use client";

import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import {
  MAX_CAMERAS,
  PRESETS,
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

const toolButton =
  "min-h-11 rounded-[10px] border border-night-line bg-[#0f2233] px-3.5 text-[15px] font-medium text-night-text hover:border-signal disabled:opacity-50";

/**
 * Interactive camera planner (design/prototype.html): drag a camera to move it, drag its dot to
 * aim it. Keyboard: focus the board, then arrow keys move the selected camera (Shift = faster),
 * [ and ] rotate it, 1-8 select a camera.
 */
export default function PlannerBoard() {
  const [cams, setCams] = useState<Camera[]>(() => PRESETS[2].map((c) => ({ ...c })));
  const [sel, setSel] = useState(0);
  const [announce, setAnnounce] = useState("");
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);

  const coverage = useMemo(() => computeCoverage(cams), [cams]);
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
    const step = e.shiftKey ? 24 : 8;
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
    const next = [...cams, clampCam({ x: 120, y: 60 + (cams.length % 5) * 60, a: 0, l: "std" })];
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
        <div className="overflow-hidden rounded-[20px] border border-night-line bg-[#0b1926]">
          <svg
            ref={svgRef}
            viewBox="0 0 640 420"
            className="block h-auto w-full touch-none select-none focus-visible:outline-none"
            role="application"
            aria-roledescription="camera planner"
            aria-label={`Top view of a house lot. Camera ${sel + 1} of ${cams.length} selected. Arrow keys move it, [ and ] rotate it, number keys select a camera.`}
            tabIndex={0}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onKeyDown={onKeyDown}
          >
            <rect width="640" height="420" fill="#0b1926" />
            <rect x="20" y="20" width="600" height="370" rx="6" fill="#10302b" />
            <rect x="0" y="390" width="640" height="30" fill="#14303d" />
            <rect x="380" y="290" width="70" height="100" fill="#2a4555" />
            <rect x="270" y="290" width="30" height="100" fill="#2a4555" />
            <path d="M20 20h600" stroke="#355b78" strokeWidth="4" strokeDasharray="8 6" />
            <g>
              {coverage.blind.map(([x, y]) => (
                <circle key={`${x}-${y}`} cx={x} cy={y} r={2.6} fill="#ff4f6d" fillOpacity={0.75} />
              ))}
            </g>
            <g>
              {cams.map((c, i) => (
                <polygon
                  key={i}
                  points={conePolygon(c).map((p) => p.join(",")).join(" ")}
                  fill="#5fd4ff"
                  fillOpacity={i === sel ? 0.34 : 0.2}
                  stroke="#5fd4ff"
                  strokeOpacity={0.5}
                />
              ))}
            </g>
            <rect x="200" y="120" width="250" height="170" fill="#2c516e" stroke="#3f6b8c" strokeWidth="3" />
            <path d="M200 120 325 205 450 120M200 290 325 205 450 290" stroke="#3f6b8c" strokeWidth="2" fill="none" />
            <g>
              {coverage.zones.map((z) => (
                <circle key={z.n} cx={z.x} cy={z.y} r={7} fill={z.ok ? "#ffcf6b" : "none"} stroke="#ffcf6b" strokeWidth={2.5} />
              ))}
            </g>
            <g>
              {cams.map((c, i) => {
                const hx = c.x + Math.cos((c.a * Math.PI) / 180) * 34;
                const hy = c.y + Math.sin((c.a * Math.PI) / 180) * 34;
                const isSel = i === sel;
                return (
                  <g key={i}>
                    <g data-cam={i} className="cursor-grab active:cursor-grabbing">
                      {isSel && <line x1={c.x} y1={c.y} x2={hx} y2={hy} stroke="#e6eef4" strokeWidth={2} strokeDasharray="4 3" />}
                      <circle cx={c.x} cy={c.y} r={16} fill="transparent" />
                      <circle cx={c.x} cy={c.y} r={isSel ? 11 : 9} fill="#e6eef4" stroke={isSel ? "#5fd4ff" : "#0b1620"} strokeWidth={3} />
                      <text x={c.x} y={c.y + 4} textAnchor="middle" fontSize={11} fontWeight={700} fontFamily="Inter, sans-serif" fill="#0b1620">
                        {i + 1}
                      </text>
                    </g>
                    {isSel && (
                      <circle data-handle={i} cx={hx} cy={hy} r={9} fill="#5fd4ff" stroke="#0b1620" strokeWidth={2} className="cursor-crosshair" />
                    )}
                  </g>
                );
              })}
            </g>
            <text x="325" y="410" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="13" fill="#a9bccb">
              Street
            </text>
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
          <span className="flex items-center gap-1.5"><i aria-hidden="true" className="size-3 rounded-full bg-signal" />Camera view</span>
          <span className="flex items-center gap-1.5"><i aria-hidden="true" className="size-3 rounded-full bg-alert" />Blind spot</span>
          <span className="flex items-center gap-1.5"><i aria-hidden="true" className="size-3 rounded-full bg-lamp" />Key spot</span>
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
