// Builds the "owl flies into the navbar" media (slot O1 in design/MEDIA.md).
//
// Sources (git-ignored): design/media-source/owl/owl-flap.mp4, a Higgsfield clip of the logo owl
// flapping its wings on flat green (960x960, 24 fps, 97 frames; the first and last frames are the
// same folded pose). And public/logohsi.png, the company logo, which is only READ here.
//
// Usage: node scripts/encode-owl.mjs
//
// Outputs in public/media/owl/:
//   owl-atlas.webp       every 2nd frame (49) at 360x240 in a 7x7 grid, drawn to a canvas by scroll
//   owl-rest.webp/.avif  the first frame (wings folded), the hero's static owl
//   logo-owl.webp        the owl of logohsi.png, cropped, pixel-exact (lossless)
//   logo-wordmark.webp   the wordmark of logohsi.png, cropped, pixel-exact (lossless)
// And app/components/home/owl-geometry.ts with the measured boxes the animation needs.
//
// Keying: ffmpeg chromakey on the background green (1,187,69), then our own colour pass per pixel
// (cleanFrame): green spill is clamped (G <= max(R, B), which leaves white and orange alone, unlike
// ffmpeg's despill that turned the eye whites pink), near-white is made neutral white, and the clip's
// darker orange (214,101,46) is mapped to the logo's (235,110,46). The navy already matches.
// The clip is cropped to the union of the owl's bounding boxes over all frames, padded slightly.
// (A VP9-alpha WebM was dropped: seeking it per scroll frame was unreliable; the atlas is exact.)

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import ffmpeg from "./ffmpeg-path.mjs";
import sharp from "sharp";

const ROOT = process.cwd();
const CLIP = path.join(ROOT, "design", "media-source", "owl", "owl-flap.mp4");
const LOGO = path.join(ROOT, "public", "logohsi.png");
const OUT = path.join(ROOT, "public", "media", "owl");
const GEOMETRY = path.join(ROOT, "app", "components", "home", "owl-geometry.ts");
mkdirSync(OUT, { recursive: true });

const KEY = "chromakey=0x01BB45:0.13:0.06";
const lines = [];

// 1. Key every frame to RGBA PNGs and measure the owl.
const tmp = mkdtempSync(path.join(os.tmpdir(), "owl-"));
try {
  execFileSync(ffmpeg, ["-v", "error", "-i", CLIP, "-vf", `${KEY},format=rgba`, path.join(tmp, "%03d.png")]);
  const frames = readdirSync(tmp).filter((f) => f.endsWith(".png")).sort().map((f) => path.join(tmp, f));
  await Promise.all(frames.map(cleanFrame));
  const boxes = await Promise.all(frames.map((f) => alphaBox(f, 40)));
  const union = boxes.reduce((u, b) => [Math.min(u[0], b[0]), Math.min(u[1], b[1]), Math.max(u[2], b[2]), Math.max(u[3], b[3])]);
  // Crop: the union box, padded by 6 px and rounded to an even 3:2 frame.
  const PAD = 6;
  const crop = { left: union[0] - PAD, top: union[1] - PAD, width: union[2] - union[0] + 2 * PAD, height: 0 };
  crop.width += crop.width % 2;
  crop.height = Math.round((crop.width * 2) / 3 / 2) * 2;
  crop.top = Math.max(0, Math.round((union[1] + union[3]) / 2 - crop.height / 2));
  const folded = boxes[0]; // first frame = last frame: the resting pose
  const rel = (b) => ({
    x: (b[0] - crop.left) / crop.width,
    y: (b[1] - crop.top) / crop.height,
    w: (b[2] - b[0]) / crop.width,
    h: (b[3] - b[1]) / crop.height,
  });

  // 2. Atlas of every 2nd frame, 360x240 per cell, 7 columns.
  const CELL = { w: 360, h: 240 }, COLS = 7;
  const picked = frames.filter((_, i) => i % 2 === 0);
  const rows = Math.ceil(picked.length / COLS);
  const cells = await Promise.all(
    picked.map(async (f, i) => ({
      input: await sharp(f).extract(crop).resize(CELL.w, CELL.h, { kernel: "lanczos3" }).png().toBuffer(),
      left: (i % COLS) * CELL.w,
      top: Math.floor(i / COLS) * CELL.h,
    })),
  );
  const atlas = path.join(OUT, "owl-atlas.webp");
  await sharp({ create: { width: COLS * CELL.w, height: rows * CELL.h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(cells)
    .webp({ quality: 72, alphaQuality: 80, effort: 6 })
    .toFile(atlas);
  note(atlas);

  // 3. The resting owl for the hero (first frame), at 576x384 for sharp 2x-3x screens.
  const rest = sharp(frames[0]).extract(crop).resize(576, 384, { kernel: "lanczos3" });
  await rest.clone().webp({ quality: 88, alphaQuality: 90 }).toFile(path.join(OUT, "owl-rest.webp"));
  await rest.clone().avif({ quality: 70 }).toFile(path.join(OUT, "owl-rest.avif"));
  note(path.join(OUT, "owl-rest.webp"));
  note(path.join(OUT, "owl-rest.avif"));

  // 4. Owl-only and wordmark-only crops of the original logo: exact pixels, lossless.
  const logo = await sharp(LOGO).metadata();
  const art = await alphaBox(LOGO, 8);
  const gap = await gapColumn(LOGO, art);
  const owlBox = await alphaBox(LOGO, 8, [art[0], art[1], gap, art[3]]);
  const wordBox = await alphaBox(LOGO, 8, [gap, art[1], art[2], art[3]]);
  for (const [name, b] of [["logo-owl", owlBox], ["logo-wordmark", wordBox]]) {
    const file = path.join(OUT, `${name}.webp`);
    await sharp(LOGO)
      .extract({ left: b[0], top: b[1], width: b[2] - b[0] + 1, height: b[3] - b[1] + 1 })
      .webp({ lossless: true, effort: 6 })
      .toFile(file);
    note(file);
  }

  const box = (b) => ({ x: b[0], y: b[1], w: b[2] - b[0] + 1, h: b[3] - b[1] + 1 });
  writeFileSync(
    GEOMETRY,
    `// Generated by scripts/encode-owl.mjs. Do not edit by hand.

/** Clip frames (owl-atlas.webp): count, frame rate and aspect (width / height). */
export const OWL_CLIP = { frames: ${frames.length}, fps: 24, aspect: ${crop.width / crop.height}, atlas: { cols: ${COLS}, cellW: ${CELL.w}, cellH: ${CELL.h}, step: 2 } } as const;

/** The folded owl (first and last frame) inside a clip frame, as fractions of the frame. */
export const OWL_FOLDED = ${JSON.stringify(rel(folded))} as const;

/** public/logohsi.png (${logo.width}x${logo.height}) pixel boxes: the whole artwork, the owl, the wordmark. */
export const LOGO_BOXES = {
  size: ${logo.width},
  art: ${JSON.stringify(box(art))},
  owl: ${JSON.stringify(box(owlBox))},
  wordmark: ${JSON.stringify(box(wordBox))},
} as const;
`,
  );
  lines.push(`${path.relative(ROOT, GEOMETRY)} written (crop ${JSON.stringify(crop)})`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
// The old WebM output, if present, is no longer used.
const oldWebm = path.join(OUT, "owl-flap.webm");
if (existsSync(oldWebm)) unlinkSync(oldWebm);
console.log(lines.join("\n"));

/** [x0, y0, x1, y1] (inclusive) of pixels with alpha above `min`, optionally inside a region. */
async function alphaBox(file, min, region) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const [rx0, ry0, rx1, ry1] = region ?? [0, 0, info.width - 1, info.height - 1];
  const b = [Infinity, Infinity, -1, -1];
  for (let y = ry0; y <= ry1; y++)
    for (let x = rx0; x <= rx1; x++)
      if (data[(y * info.width + x) * 4 + 3] > min) {
        if (x < b[0]) b[0] = x;
        if (y < b[1]) b[1] = y;
        if (x > b[2]) b[2] = x;
        if (y > b[3]) b[3] = y;
      }
  return b;
}

/** Middle of the widest run of fully empty columns inside the artwork: between owl and wordmark. */
async function gapColumn(file, art) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const empty = (x) => {
    for (let y = art[1]; y <= art[3]; y++) if (data[(y * info.width + x) * 4 + 3] > 8) return false;
    return true;
  };
  let best = [0, 0], start = -1;
  for (let x = art[0]; x <= art[2] + 1; x++) {
    if (x <= art[2] && empty(x)) {
      if (start < 0) start = x;
    } else if (start >= 0) {
      if (x - start > best[1] - best[0]) best = [start, x];
      start = -1;
    }
  }
  return Math.round((best[0] + best[1]) / 2);
}

function note(file) {
  lines.push(`${path.relative(ROOT, file)}  ${(statSync(file).size / 1024).toFixed(0)} KiB`);
}

/** Colour pass on a keyed RGBA frame, in place (see the header). */
async function cleanFrame(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const ORANGE = { r: 235 / 214, g: 110 / 101 };
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    let r = data[i], g = data[i + 1], b = data[i + 2];
    g = Math.min(g, Math.max(r, b)); // green spill
    const lo = Math.min(r, g, b), hi = Math.max(r, g, b);
    if (hi - lo < 28 && lo > 190) {
      // near-white, low chroma: ease to pure white
      const t = Math.min(1, (lo - 190) / 40);
      r += (255 - r) * t; g += (255 - g) * t; b += (255 - b) * t;
    } else {
      // orange (red well above blue, green in between): scale toward the logo's orange
      const w = Math.min(1, Math.max(0, (r - b - 70) / 50)) * (g > b && g < r ? 1 : 0);
      r *= 1 + (ORANGE.r - 1) * w; g *= 1 + (ORANGE.g - 1) * w;
    }
    data[i] = Math.min(255, Math.round(r)); data[i + 1] = Math.min(255, Math.round(g)); data[i + 2] = Math.round(b);
  }
  await sharp(data, { raw: info }).png().toFile(file + ".tmp");

  renameSync(file + ".tmp", file);
}
