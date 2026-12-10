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
// 2. Frame. 2688x1512 (16:9): the step1 frame minus 4 px top and bottom.
// 3. Export, AVIF + WebP:
//    desktop  step0-5, 16:9 at 1600x900 and 1000x563 (the stacked, scroll-crossfaded stage)
//    mobile   step1-5, a 4:3 crop around the house at 900x675 (one image per step in the list)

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
// 4:3 crop for phones, centred on the house (roof peak at x 1345).
const MOBILE = { left: 337, top: 0, width: 2016, height: 1512 };

const lines = [];
for (let i = 0; i <= 5; i++) {
  const png = await aligned(i);
  for (const [w, h] of [[1600, 900], [1000, 563]]) {
    await both(sharp(png).resize(w, h, { kernel: "lanczos3" }), `step${i}-${w}`);
  }
  if (i > 0) await both(sharp(png).extract(MOBILE).resize(900, 675, { kernel: "lanczos3" }), `step${i}-mobile`);
}
console.log(lines.join("\n"));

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
