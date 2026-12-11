// Builds the camera planner background (slot PL1 in design/MEDIA.md) from the Higgsfield aerial in
// design/media-source/planner/aerial.png (git-ignored, 2528x1696): a corner lot at night seen
// straight down. AI illustration, not a customer's home.
//
// Usage: node scripts/encode-planner.mjs
//
// The planner works in half-size photo pixels (app/lib/planner.ts). Its square VIEW, x 240-1040 and
// y 0-800, is the crop exported here (x 480-2080, y 0-1600 at full size), as AVIF + WebP at 640, 1000
// and 1600 px.

import { mkdirSync, statSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const SRC = path.join(process.cwd(), "design", "media-source", "planner", "aerial.png");
const OUT = path.join(process.cwd(), "public", "media", "planner");
mkdirSync(OUT, { recursive: true });

const CROP = { left: 480, top: 0, width: 1600, height: 1600 };
const lines = [];
for (const w of [640, 1000, 1600]) {
  const img = sharp(SRC).extract(CROP).resize(w, w, { kernel: "lanczos3" });
  await save(img.clone().avif({ quality: 60, effort: 6 }), `aerial-${w}.avif`);
  await save(img.clone().webp({ quality: 80 }), `aerial-${w}.webp`);
}
console.log(lines.join("\n"));

async function save(img, file) {
  const out = path.join(OUT, file);
  await img.toFile(out);
  lines.push(`${path.relative(process.cwd(), out)}  ${(statSync(out).size / 1024).toFixed(0)} KiB`);
}
