/**
 * Camera planner geometry, ported from design/prototype.html. Pure functions, no DOM or React.
 * Coordinates are SVG user units of the 640x420 lot drawing.
 */

export type Lens = "wide" | "std" | "tele";
export type Camera = { x: number; y: number; a: number; l: Lens };
export type Zone = { n: string; x: number; y: number };

export const LOT = { x: 20, y: 20, w: 600, h: 370 };
export const HOUSE = { x: 200, y: 120, w: 250, h: 170 };
export const MAX_CAMERAS = 8;

export const LENS: Record<Lens, { fov: number; r: number; name: string }> = {
  wide: { fov: 110, r: 160, name: "wide" },
  std: { fov: 80, r: 220, name: "standard" },
  tele: { fov: 46, r: 320, name: "long range" },
};

export const ZONES: Zone[] = [
  { n: "Front door", x: 285, y: 305 },
  { n: "Driveway", x: 415, y: 350 },
  { n: "Backyard", x: 325, y: 65 },
  { n: "Left side gate", x: 110, y: 205 },
  { n: "Right side", x: 540, y: 205 },
  { n: "Sidewalk", x: 150, y: 375 },
];

/**
 * Starting layouts, found by searching mounts on the house walls and the lot's fence corners with the
 * geometry below. "front": the street side (front door, driveway, sidewalk, right side), about 36% of
 * the yard. "full": every key spot and about two-thirds of the yard; the far corners stay out of range
 * of any lens, as they would with real cameras.
 */
export const PRESETS: Record<2 | 4, Camera[]> = {
  2: [
    { x: 26, y: 384, a: 340, l: "tele" }, // front-left fence corner, down the front of the house
    { x: 614, y: 384, a: 220, l: "std" }, // front-right fence corner, driveway and right side
  ],
  4: [
    { x: 614, y: 26, a: 140, l: "std" }, // back-right fence corner, backyard and right side
    { x: 26, y: 384, a: 320, l: "std" }, // front-left fence corner, left side gate and sidewalk
    { x: 396, y: 114, a: 220, l: "std" }, // back wall, backyard toward the left
    { x: 254, y: 296, a: 20, l: "tele" }, // front wall by the door, front door and driveway
  ],
};

const WALLS: [number, number, number, number][] = [
  [HOUSE.x, HOUSE.y, HOUSE.x + HOUSE.w, HOUSE.y],
  [HOUSE.x + HOUSE.w, HOUSE.y, HOUSE.x + HOUSE.w, HOUSE.y + HOUSE.h],
  [HOUSE.x, HOUSE.y + HOUSE.h, HOUSE.x + HOUSE.w, HOUSE.y + HOUSE.h],
  [HOUSE.x, HOUSE.y, HOUSE.x, HOUSE.y + HOUSE.h],
];

/** Distance along the ray (ox,oy)+t(dx,dy) to the nearest house wall, or Infinity. */
export function hit(ox: number, oy: number, dx: number, dy: number) {
  let best = Infinity;
  for (const [x1, y1, x2, y2] of WALLS) {
    const ex = x2 - x1;
    const ey = y2 - y1;
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((x1 - ox) * ey - (y1 - oy) * ex) / den;
    const u = ((x1 - ox) * dy - (y1 - oy) * dx) / den;
    if (t > 0.5 && u >= 0 && u <= 1 && t < best) best = t;
  }
  return best;
}

/** Whether camera c sees point (px,py): within range and field of view, not behind the house. */
export function visible(c: Camera, px: number, py: number) {
  const L = LENS[c.l];
  const dx = px - c.x;
  const dy = py - c.y;
  const d = Math.hypot(dx, dy);
  if (d > L.r || d < 1) return d < 1;
  let diff = ((Math.atan2(dy, dx) * 180) / Math.PI - c.a) % 360;
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;
  if (Math.abs(diff) > L.fov / 2) return false;
  return hit(c.x, c.y, dx / d, dy / d) >= d - 0.5;
}

/** Keep a camera on the lot and out of the house footprint (pushed to the nearest wall). */
export function clampCam(c: Camera): Camera {
  let x = Math.min(LOT.x + LOT.w - 4, Math.max(LOT.x + 4, c.x));
  let y = Math.min(LOT.y + LOT.h - 4, Math.max(LOT.y + 4, c.y));
  const inX = x > HOUSE.x && x < HOUSE.x + HOUSE.w;
  const inY = y > HOUSE.y && y < HOUSE.y + HOUSE.h;
  if (inX && inY) {
    const d = [x - HOUSE.x, HOUSE.x + HOUSE.w - x, y - HOUSE.y, HOUSE.y + HOUSE.h - y];
    const m = d.indexOf(Math.min(...d));
    if (m === 0) x = HOUSE.x - 6;
    else if (m === 1) x = HOUSE.x + HOUSE.w + 6;
    else if (m === 2) y = HOUSE.y - 6;
    else y = HOUSE.y + HOUSE.h + 6;
  }
  return { ...c, x, y };
}

/** Polygon of what a camera sees, clipped by the house and the lot edges. */
export function conePolygon(c: Camera, steps = 48): [number, number][] {
  const L = LENS[c.l];
  const pts: [number, number][] = [[c.x, c.y]];
  for (let k = 0; k <= steps; k++) {
    const ang = ((c.a - L.fov / 2 + (L.fov * k) / steps) * Math.PI) / 180;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    let t = Math.min(L.r, hit(c.x, c.y, dx, dy));
    const bx = dx > 0 ? (LOT.x + LOT.w - c.x) / dx : dx < 0 ? (LOT.x - c.x) / dx : Infinity;
    const by = dy > 0 ? (LOT.y + LOT.h + 30 - c.y) / dy : dy < 0 ? (LOT.y - c.y) / dy : Infinity;
    t = Math.min(t, bx, by);
    pts.push([c.x + dx * t, c.y + dy * t]);
  }
  return pts;
}

/** Coverage of the yard on a 16-unit grid: percentage, blind points and per-zone status. */
export function computeCoverage(cams: Camera[]) {
  const STEP = 16;
  const blind: [number, number][] = [];
  let total = 0;
  let covered = 0;
  for (let y = LOT.y + 8; y < LOT.y + LOT.h; y += STEP) {
    for (let x = LOT.x + 8; x < LOT.x + LOT.w; x += STEP) {
      if (x > HOUSE.x - 2 && x < HOUSE.x + HOUSE.w + 2 && y > HOUSE.y - 2 && y < HOUSE.y + HOUSE.h + 2) continue;
      total++;
      if (cams.some((c) => visible(c, x, y))) covered++;
      else blind.push([x, y]);
    }
  }
  const zones = ZONES.map((z) => ({ ...z, ok: cams.some((c) => visible(c, z.x, z.y)) }));
  return { pct: total ? Math.round((covered / total) * 100) : 0, blind, zones };
}

/** Plain-text summary for the quote form. */
export function planSummary(cams: Camera[]) {
  const { pct, zones } = computeCoverage(cams);
  const covered = zones.filter((z) => z.ok).map((z) => z.n);
  const missing = zones.filter((z) => !z.ok).map((z) => z.n);
  const lines = [
    `Camera plan: ${cams.length} ${cams.length === 1 ? "camera" : "cameras"}, about ${pct}% of the yard covered.`,
    `Lenses: ${cams.map((c, i) => `${i + 1} ${LENS[c.l].name}`).join(", ") || "none"}.`,
    `Covered: ${covered.join(", ") || "none"}.`,
  ];
  if (missing.length) lines.push(`Still open: ${missing.join(", ")}.`);
  return lines.join("\n");
}
