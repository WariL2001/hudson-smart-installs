"use client";

import { useState, type ReactNode } from "react";

/**
 * Before/after comparison: the "after" layer is clipped at the slider position. A native range
 * input sits on top, so it works with mouse, touch and keyboard and is announced as a slider.
 */
export default function BeforeAfter({ before, after }: { before: ReactNode; after: ReactNode }) {
  const [x, setX] = useState(50);
  return (
    <div className="relative aspect-[3/4] overflow-hidden rounded-[20px] border border-night-line bg-night-panel">
      <div className="absolute inset-0">{before}</div>
      <div className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${x}%)` }}>
        {after}
      </div>
      <span aria-hidden="true" className="pointer-events-none absolute left-3.5 top-3.5 rounded-full bg-night-ink/80 px-3 py-1 text-sm font-semibold">
        Before
      </span>
      <span aria-hidden="true" className="pointer-events-none absolute right-3.5 top-3.5 rounded-full bg-night-ink/80 px-3 py-1 text-sm font-semibold">
        After
      </span>
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-[3px] -translate-x-1/2 bg-night-text" style={{ left: `${x}%` }}>
        <span className="absolute left-1/2 top-1/2 size-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-night-text shadow-[0_0_0_6px_#0a162299]" />
      </div>
      <input
        type="range"
        min={0}
        max={100}
        value={x}
        onChange={(e) => setX(Number(e.target.value))}
        aria-label="Compare before and after"
        aria-valuetext={`${x}% after`}
        className="absolute inset-0 m-0 h-full w-full cursor-ew-resize opacity-0"
      />
    </div>
  );
}
