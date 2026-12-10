// Exports the service and business illustrations (Higgsfield, supplied by the owner) from
// design/media-source/sections/ (git-ignored) to public/media/sections/.
//
// Usage: node scripts/encode-sections.mjs
//
// Sources are 2400x1792 (about 4:3), plus "home": the lit row-house still from the hero sources
// (2752x1536, the house is centered). Output per image, AVIF + WebP, exact 4:3 center crop:
//   <name>-1200   desktop (cards are at most ~600 CSS px wide, so this covers 2x screens)
//   <name>-720    mobile

import { mkdirSync, statSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const SRC = path.join(process.cwd(), "design", "media-source", "sections");
const OUT = path.join(process.cwd(), "public", "media", "sections");
mkdirSync(OUT, { recursive: true });

// "restaurant" is in the sources but unused on the site (the Shops & restaurants column has one image).
const NAMES = ["cameras", "cabling", "smart-home", "access-control", "tv-mounting", "shop", "office", "home"];
const SOURCE = (name) =>
  name === "home"
    ? path.join(process.cwd(), "design", "media-source", "hero", "still-house.png")
    : path.join(SRC, `${name}.png`);
const SIZES = [1200, 720];

const lines = [];
for (const name of NAMES) {
  const src = sharp(SOURCE(name)).removeAlpha();
  const { width, height } = await src.metadata();
  const cropW = Math.min(width, Math.round((height * 4) / 3));
  const cropH = Math.round((cropW * 3) / 4);
  const base = src.extract({ left: Math.round((width - cropW) / 2), top: Math.round((height - cropH) / 2), width: cropW, height: cropH });
  for (const w of SIZES) {
    const img = base.clone().resize(w, (w * 3) / 4, { kernel: "lanczos3" });
    for (const [ext, enc] of [
      ["avif", (i) => i.avif({ quality: 52, effort: 6 })],
      ["webp", (i) => i.webp({ quality: 78 })],
    ]) {
      const out = path.join(OUT, `${name}-${w}.${ext}`);
      await enc(img.clone()).toFile(out);
      lines.push(`${path.relative(process.cwd(), out)}  ${(statSync(out).size / 1024).toFixed(0)} KiB`);
    }
  }
}
console.log(lines.join("\n"));
