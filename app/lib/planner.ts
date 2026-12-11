/**
 * Camera planner geometry. Pure functions, no DOM or React.
 * Coordinates are planner units: pixels of the aerial photo (slot PL1 in design/MEDIA.md) at half
 * size, 1264x848. The board shows the square VIEW around the lot. Features were measured on the
 * photo: the roof (the only thing that blocks a view), the lot (fence on the back and sides, the
 * front sidewalk at the bottom), the driveway on the right and the walkway to the porch light.
 */

export type Lens = "wide" | "std" | "tele";
export type Camera = { x: number; y: number; a: number; l: Lens };
export type Zone = { n: string; x: number; y: number };

/** The board's viewBox: the lot plus a strip of each street. */
export const VIEW = { x: 240, y: 0, w: 800, h: 800 };
/** The lot: back fence (top), side fences, front sidewalk edge (bottom). */
export const LOT = { x: 365, y: 50, w: 568, h: 646 };
/** The roof seen from above; walls under the eaves block camera views. */
export const HOUSE = { x: 458, y: 248, w: 338, h: 288 };
export const MAX_CAMERAS = 8;

/** Useful range for spotting a person at night, in planner units (about 40 units per metre). */
export const LENS: Record<Lens, { fov: number; r: number; name: string }> = {
  wide: { fov: 110, r: 230, name: "wide" },
  std: { fov: 80, r: 310, name: "standard" },
  tele: { fov: 46, r: 440, name: "long range" },
};

export const ZONES: Zone[] = [
  { n: "Front door", x: 628, y: 556 }, // under the porch light
  { n: "Driveway", x: 820, y: 610 },
  { n: "Backyard", x: 640, y: 140 },
  { n: "Left side gate", x: 410, y: 522 }, // where the left fence meets the house
  { n: "Right side", x: 880, y: 300 }, // the gate across the top of the driveway
  { n: "Sidewalk", x: 520, y: 714 },
];

/**
 * Starting layouts, found by searching mounts on the house eaves and the lot's fence corners and
 * posts (every 10 degrees, every lens) with the geometry below. "front": both cameras on the street
 * half, covering the front door, driveway and sidewalk, about 38% of the lot. "whole yard": every
 * key spot and about 79% of the lot; strips along the side fences stay blind, as they would.
 */
export const PRESETS: Record<2 | 4, Camera[]> = {
  2: [
    { x: 804, y: 544, a: 160, l: "tele" }, // house front-right corner, across the front yard and walkway
    { x: 927, y: 690, a: 230, l: "std" }, // front-right fence post, up the driveway
  ],
  4: [
    { x: 927, y: 56, a: 140, l: "std" }, // back-right fence corner, backyard and driveway gate
    { x: 450, y: 544, a: 20, l: "tele" }, // house front-left corner, front door and driveway
    { x: 371, y: 690, a: 320, l: "wide" }, // front-left corner, sidewalk and left side gate
    { x: 371, y: 56, a: 50, l: "std" }, // back-left fence corner, backyard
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

/** Mounts stay this far outside the roof, so a camera on a wall never sees through that wall. */
const EAVE = 8;

/** Keep a camera on the lot and out of the house footprint (pushed just outside the nearest wall). */
export function clampCam(c: Camera): Camera {
  let x = Math.min(LOT.x + LOT.w - 6, Math.max(LOT.x + 6, c.x));
  let y = Math.min(LOT.y + LOT.h - 6, Math.max(LOT.y + 6, c.y));
  const inX = x > HOUSE.x - EAVE && x < HOUSE.x + HOUSE.w + EAVE;
  const inY = y > HOUSE.y - EAVE && y < HOUSE.y + HOUSE.h + EAVE;
  if (inX && inY) {
    const d = [x - HOUSE.x, HOUSE.x + HOUSE.w - x, y - HOUSE.y, HOUSE.y + HOUSE.h - y];
    const m = d.indexOf(Math.min(...d));
    if (m === 0) x = HOUSE.x - EAVE;
    else if (m === 1) x = HOUSE.x + HOUSE.w + EAVE;
    else if (m === 2) y = HOUSE.y - EAVE;
    else y = HOUSE.y + HOUSE.h + EAVE;
  }
  return { ...c, x, y };
}

/** Polygon of what a camera sees, clipped by the house and the edges of the board. */
export function conePolygon(c: Camera, steps = 48): [number, number][] {
  const L = LENS[c.l];
  const pts: [number, number][] = [[c.x, c.y]];
  for (let k = 0; k <= steps; k++) {
    const ang = ((c.a - L.fov / 2 + (L.fov * k) / steps) * Math.PI) / 180;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    let t = Math.min(L.r, hit(c.x, c.y, dx, dy));
    const bx = dx > 0 ? (VIEW.x + VIEW.w - c.x) / dx : dx < 0 ? (VIEW.x - c.x) / dx : Infinity;
    const by = dy > 0 ? (VIEW.y + VIEW.h - c.y) / dy : dy < 0 ? (VIEW.y - c.y) / dy : Infinity;
    t = Math.min(t, bx, by);
    pts.push([c.x + dx * t, c.y + dy * t]);
  }
  return pts;
}

/** Coverage of the lot (house excluded) on a 16-unit grid: percentage and per-zone status. */
export function computeCoverage(cams: Camera[]) {
  const STEP = 16;
  let total = 0;
  let covered = 0;
  for (let y = LOT.y + 8; y < LOT.y + LOT.h; y += STEP) {
    for (let x = LOT.x + 8; x < LOT.x + LOT.w; x += STEP) {
      if (x > HOUSE.x - 2 && x < HOUSE.x + HOUSE.w + 2 && y > HOUSE.y - 2 && y < HOUSE.y + HOUSE.h + 2) continue;
      total++;
      if (cams.some((c) => visible(c, x, y))) covered++;
    }
  }
  const zones = ZONES.map((z) => ({ ...z, ok: cams.some((c) => visible(c, z.x, z.y)) }));
  return { pct: total ? Math.round((covered / total) * 100) : 0, zones };
}

/** Plain-text summary for the quote form. */
export function planSummary(cams: Camera[]) {
  const { pct, zones } = computeCoverage(cams);
  const covered = zones.filter((z) => z.ok).map((z) => z.n);
  const missing = zones.filter((z) => !z.ok).map((z) => z.n);
  const lines = [
    `Camera plan: ${cams.length} ${cams.length === 1 ? "camera" : "cameras"}, about ${pct}% of the yard covered.`,
    // One entry per camera, by number: "Camera 1: long range, Camera 2: standard".
    cams.length ? `${cams.map((c, i) => `Camera ${i + 1}: ${LENS[c.l].name}`).join(", ")}.` : "No cameras placed.",
    `Covered: ${covered.join(", ") || "none"}.`,
  ];
  if (missing.length) lines.push(`Still open: ${missing.join(", ")}.`);
  return lines.join("\n");
}
