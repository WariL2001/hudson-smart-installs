// Builds the About portrait (slot A1 in design/MEDIA.md) from the installer's photo in
// design/media-source/about/portrait.jpg (git-ignored): an 864x1152 portrait supplied by
// the business, with a stylized background. Shown as a portrait, never as a job photo. EXIF is dropped.
//
// Usage: node scripts/encode-about.mjs
//
// Crop: 4:5 (864x1080) from the 3:4 source, starting 36 px down, so the hard hat keeps its headroom
// and the crossed arms stay in. Export AVIF + WebP at 800x1000 and 480x600.

import { mkdirSync, statSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const SRC = path.join(process.cwd(), "design", "media-source", "about", "portrait.jpg");
const OUT = path.join(process.cwd(), "public", "media", "about");
mkdirSync(OUT, { recursive: true });

const CROP = { left: 0, top: 36, width: 864, height: 1080 };
for (const w of [800, 480]) {
  const img = sharp(SRC).rotate().extract(CROP).resize(w, (w * 5) / 4, { kernel: "lanczos3" });
  for (const [ext, fmt] of [["avif", { quality: 60, effort: 6 }], ["webp", { quality: 80 }]]) {
    const file = path.join(OUT, `portrait-${w}.${ext}`);
    await img.clone()[ext](fmt).toFile(file);
    console.log(`${path.relative(process.cwd(), file)}  ${(statSync(file).size / 1024).toFixed(0)} KiB`);
  }
}
