// Builds the install scene images (slots I0-I5 in design/MEDIA.md) from the Higgsfield renders in
// design/media-source/install/ (git-ignored): step0 = the bare house, step1-5 = cumulative installs
// (cabling, cameras, smart home, access control, TV). AI illustration, not a customer's home.
//
// Usage: node scripts/encode-install.mjs
//
// 1. Alignment. The renders differ slightly in size and framing (step0 is 2752x1536, the rest
//    2688x1520). Each one is mapped onto step1's frame with a per-axis scale + translation fitted by
//    least squares on up to 16 fixed points (roof peak, eave tips, wall tops, base corners, floor slab
//    ends, basement windows, centre wall, stair top, door, window), each located by gradient patch
//    matching. Residuals are at most 3.8 px at 2688 px wide (about 2 px at 1600), so the crossfades
//    do not jump. Points hidden behind a light cone or redrawn by the generator were dropped.
// 2. Frame. 2688x1512 (16:9): the step1 frame minus 4 px top and bottom. In it the house (roof peak
//    to foundation) spans y 76-1260 and the eaves x 630-2058.
// 3. Desktop canvas (full-bleed stage). 4752x1980 (2.4:1): the frame is placed so the house is 60% of
//    the canvas height and its centre sits at 40% of the width, so with object-fit: cover and
//    object-position 40% the house stays left of centre at any desktop aspect up to 2.4:1. Around
//    the frame, the canvas is filled from a heavily blurred copy of the bare house (step0, no light
//    cones), edge-extended and darkened from 300 px out; the frame's own edges are feathered into it
//    over 420 px, so cones fade out instead of smearing. Same fill for every step, so crossfades
//    stay aligned.
// 4. Export, AVIF + WebP:
//    desktop  step0-5, the canvas at 1600, 2400 and 3200 wide
//    mobile   step1-5, a 5:4 crop around the house (eaves at 90% of the width) at 900x720

import { mkdirSync, statSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const SRC = path.join(process.cwd(), "design", "media-source", "install");
const OUT = path.join(process.cwd(), "public", "media", "install");
mkdirSync(OUT, { recursive: true });

// Reference frame (step1) -> source pixel: u = a*x + tx, v = b*y + ty.
const FIT = {
  0: { a: 1.02401, b: 1.01055, tx: -0.1, ty: 0.9 },
  1: { a: 1, b: 1, tx: 0, ty: 0 },
  2: { a: 0.99871, b: 0.99876, tx: 1.0, ty: -0.6 },
  3: { a: 0.99954, b: 0.99875, tx: -0.8, ty: -1.8 },
  4: { a: 0.99859, b: 0.99958, tx: 0.3, ty: -4.2 },
  5: { a: 0.99881, b: 1.00017, tx: -0.3, ty: -5.6 },
};
const FRAME = { width: 2688, height: 1512, top: 4 };
const CANVAS = { width: 4752, height: 1980, left: 557, top: 322 };
const FEATHER = 420;
// 5:4 crop for phones, centred on the house: the eaves (x 630-2058) fill 90% of the width.
const MOBILE = { left: 551, top: 30, width: 1588, height: 1270 };

const lines = [];
const fill = await canvasFill();
for (let i = 0; i <= 5; i++) {
  const png = await aligned(i);
  const wide = await onCanvas(png, fill);
  for (const w of [1600, 2400, 3200]) {
    await both(sharp(wide).resize(w, Math.round((w * CANVAS.height) / CANVAS.width), { kernel: "lanczos3" }), `step${i}-${w}`);
  }
  if (i > 0) await both(sharp(png).extract(MOBILE).resize(900, 720, { kernel: "lanczos3" }), `step${i}-mobile`);
}
console.log(lines.join("\n"));

/** The canvas around the frame: blurred step0, edge-extended, darkened away from the frame. */
async function canvasFill() {
  const step0 = await aligned(0);
  const { data } = await sharp(step0).blur(28).raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H, left: L, top: T } = CANVAS;
  const out = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) {
    const fy = Math.min(FRAME.height - 1, Math.max(0, y - T));
    const dy = Math.max(0, T - y, y - (T + FRAME.height - 1));
    for (let x = 0; x < W; x++) {
      const fx = Math.min(FRAME.width - 1, Math.max(0, x - L));
      const dx = Math.max(0, L - x, x - (L + FRAME.width - 1));
      const k = 1 - 0.42 * Math.min(1, Math.max(0, Math.hypot(dx, dy) - 300) / 1200);
      const o = (y * W + x) * 3, i = (fy * FRAME.width + fx) * 3;
      for (let c = 0; c < 3; c++) out[o + c] = Math.round(data[i + c] * k);
    }
  }
  return out;
}

/** One aligned frame laid on the canvas fill, its edges feathered into it. */
async function onCanvas(png, fillData) {
  const { data } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H, left: L, top: T } = CANVAS;
  const out = Buffer.from(fillData);
  const ease = (t) => t * t * (3 - 2 * t);
  for (let fy = 0; fy < FRAME.height; fy++) {
    const ay = Math.min(fy, FRAME.height - 1 - fy) / FEATHER;
    for (let fx = 0; fx < FRAME.width; fx++) {
      const ax = Math.min(fx, FRAME.width - 1 - fx) / FEATHER;
      const a = ease(Math.min(1, ax, ay));
      const o = ((fy + T) * W + fx + L) * 3, i = (fy * FRAME.width + fx) * 3;
      for (let c = 0; c < 3; c++) out[o + c] = Math.round(data[i + c] * a + out[o + c] * (1 - a));
    }
  }
  return sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
}

/** Source image re-sampled into the shared 2688x1512 frame (edge pixels repeat for the few px of shift). */
async function aligned(i) {
  const { data, info } = await sharp(path.join(SRC, `step${i}.png`)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { a, b, tx, ty } = FIT[i];
  const { width: W, height: H } = FRAME;
  const out = Buffer.alloc(W * H * 3);
  const sw = info.width, sh = info.height;
  for (let y = 0; y < H; y++) {
    const v = Math.min(sh - 1.001, Math.max(0, b * (y + FRAME.top) + ty));
    const y0 = v | 0, fy = v - y0;
    for (let x = 0; x < W; x++) {
      const u = Math.min(sw - 1.001, Math.max(0, a * x + tx));
      const x0 = u | 0, fx = u - x0, o = (y * W + x) * 3, i0 = (y0 * sw + x0) * 3, r = sw * 3;
      for (let c = 0; c < 3; c++) {
        const top = data[i0 + c] * (1 - fx) + data[i0 + 3 + c] * fx;
        const bot = data[i0 + r + c] * (1 - fx) + data[i0 + r + 3 + c] * fx;
        out[o + c] = Math.round(top * (1 - fy) + bot * fy);
      }
    }
  }
  return sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
}

async function both(img, name) {
  // Dark gradients block up below about q60.
  await save(img.clone().avif({ quality: 62, effort: 6 }), `${name}.avif`);
  await save(img.clone().webp({ quality: 80 }), `${name}.webp`);
}

async function save(img, file) {
  const out = path.join(OUT, file);
  await img.toFile(out);
  lines.push(`${path.relative(process.cwd(), out)}  ${(statSync(out).size / 1024).toFixed(0)} KiB`);
}
