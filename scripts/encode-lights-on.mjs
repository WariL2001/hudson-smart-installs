// Exports the "Lights on" pair (slots H2/H3 in design/MEDIA.md) from the Higgsfield sources in
// design/media-source/lights-on/ (git-ignored).
//
// Usage: node scripts/encode-lights-on.mjs
//
// Alignment: lit.png is 2752x1536, dark.png 2688x1520. Edge-map correlation over the house showed
// the same field of view rendered at a slightly different aspect: the best fit is dark stretched to
// lit's exact size (x 2.4%, y 1.1%) and moved down 2 px. Window frames, doors and the doorbell then
// match within a few pixels at full size. Lit is the reference.
//
// Output (public/media/lights-on/), AVIF + WebP each:
//   {dark,lit}-1600 / -2400   16:9 desktop (center crop of the 1.79:1 source)
//   {dark,lit}-mobile         1:1, 960x960, centered on the house (the stage is square below 640px;
//                             4:5 would cut off the corner cameras)

import { mkdirSync, statSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const SRC = path.join(process.cwd(), "design", "media-source", "lights-on");
const OUT = path.join(process.cwd(), "public", "media", "lights-on");
mkdirSync(OUT, { recursive: true });

const W = 2752, H = 1536, SHIFT_Y = 2;

const lit = await sharp(path.join(SRC, "lit.png")).removeAlpha().toBuffer();
const dark = await sharp(path.join(SRC, "dark.png"))
  .removeAlpha()
  .resize({ width: W, height: H, fit: "fill", kernel: "lanczos3" })
  .extend({ top: SHIFT_Y, background: "#000" })
  .extract({ left: 0, top: 0, width: W, height: H - SHIFT_Y })
  // Repeat the last rows instead of leaving the shifted band black at the bottom edge.
  .extend({ bottom: SHIFT_Y, extendWith: "copy" })
  .toBuffer();

// 16:9 desktop crop: full height, trim the sides evenly.
const dW = Math.round((H * 16) / 9), dLeft = Math.round((W - dW) / 2);
// Square mobile crop: full height, centered on the house (house center is the frame center).
const mW = H, mLeft = Math.round((W - mW) / 2);

const jobs = [];
for (const [name, buf] of [["dark", dark], ["lit", lit]]) {
  for (const width of [1600, 2400]) {
    const base = sharp(buf).extract({ left: dLeft, top: 0, width: dW, height: H }).resize(width, Math.round((width * 9) / 16));
    jobs.push(save(base.clone().avif({ quality: name === "dark" ? 62 : 50, effort: 6 }), `${name}-${width}.avif`));
    jobs.push(save(base.clone().webp({ quality: 78 }), `${name}-${width}.webp`));
  }
  const mob = sharp(buf).extract({ left: mLeft, top: 0, width: mW, height: H }).resize(960, 960);
  jobs.push(save(mob.clone().avif({ quality: name === "dark" ? 62 : 50, effort: 6 }), `${name}-mobile.avif`));
  jobs.push(save(mob.clone().webp({ quality: 76 }), `${name}-mobile.webp`));
}
for (const line of await Promise.all(jobs)) console.log(line);

async function save(img, file) {
  const out = path.join(OUT, file);
  await img.toFile(out);
  return `${path.relative(process.cwd(), out)}  ${(statSync(out).size / 1024).toFixed(0)} KiB`;
}
