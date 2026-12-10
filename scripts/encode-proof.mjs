// Builds the before/after pair (slots P1/P2 in design/MEDIA.md) from the owner's REAL job photos in
// design/media-source/proof/ (git-ignored). Nothing in the installation is retouched: the only
// changes are a perspective re-projection of the "after" shot, a shared crop and blurred labels.
//
// Usage: node scripts/encode-proof.mjs            (upscaled sources, 2160x2880)
//        PROOF_SOURCE=original node scripts/encode-proof.mjs   (untouched 864x1152 originals)
//
// 1. Alignment. The two shots were taken from slightly different positions. A homography was fitted
//    to 13 fixed points on the back wall (wall bracket, junction boxes, alarm panel and keypad,
//    thermostat, outlet box, conduit clamp), refined by patch matching: residuals 0.5-5.4 px at
//    2160 px wide. The "after" photo is warped into the "before" frame with it, so the wall, panel
//    and outlet stay put while the slider moves. The door jamb at the far left is closer to the
//    camera than the wall, so it shifts slightly (parallax); it cannot be fixed without distorting
//    the photo.
// 2. Crop. Largest 3:4 rectangle fully covered by the warped "after": 2048x2731 (94.8% of width).
// 3. Privacy. Every sticker and label with text is blurred in both images (alarm panel stickers,
//    thermostat card, rack brand labels, patch panel and switch label strips, UPS/battery labels,
//    a cable tag). The upscale also garbled that text.
// 4. Export, AVIF + WebP: 3:4 at 1200x1600 (desktop) and 720x960 (mobile).

import { mkdirSync, statSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const SRC = path.join(process.cwd(), "design", "media-source", "proof");
const OUT = path.join(process.cwd(), "public", "media", "proof");
mkdirSync(OUT, { recursive: true });

const ORIGINAL = process.env.PROOF_SOURCE === "original";
const FILES = ORIGINAL
  ? { before: "original-1.jpg", after: "original-2.jpg" }
  : { before: "before-upscaled.png", after: "after-upscaled.png" };

// Everything below is in "upscaled" pixel space (2160x2880); K scales it to the actual source.
const REF_W = 2160;
// Homography before -> after (normalized by S), fitted on the upscaled pair.
const HOM = {
  h: [0.9554967128675272, -0.026861143356878562, 0.07861420509330229, 0.00824085301602531, 0.9224266765852391, 0.20445018372987206, 0.000508668829455121, -0.018119320349863157],
  S: 1000,
};
const CROP = { left: 0, top: 0, width: 2048, height: 2731 };

// Label regions in the cropped frame [x0, y0, x1, y1]; the frames share coordinates after alignment.
// The thin white label strips on the patch panels are found automatically (STRIP_WINDOWS below).
const BLUR = {
  before: [
    [1375, 435, 1475, 545], [1455, 410, 1565, 565], [1625, 385, 1755, 535], // alarm panel stickers
    [1870, 640, 2048, 755], // thermostat card
    [1625, 945, 1710, 1015], // rack brand label
    [1390, 835, 1505, 882], // yellow sticker
    [1290, 1168, 1390, 1197], // switch label
    [235, 2015, 365, 2090], // label on the black unit on the floor
    [1175, 2435, 1250, 2540], // cable tag
  ],
  after: [
    [1375, 435, 1480, 545], [1455, 415, 1565, 567], [1625, 385, 1755, 535], // alarm panel stickers
    [1590, 915, 1730, 1045], // red label on the alarm panel
    [1870, 640, 2048, 757], // thermostat card
    [1022, 286, 1076, 344], // rack brand label (measured from its red pixels)
    [693, 368, 729, 399], // patch panel logo
    [735, 626, 880, 658], // switch front label
    [935, 1655, 1120, 1760], [1105, 1630, 1225, 1695], // UPS labels
    [775, 1795, 995, 1880], [875, 1887, 970, 1930], // UPS model text
    [1018, 1966, 1243, 2145], // battery label
  ],
};

// Search windows for the patch panel label strips: white, wide and short connected shapes inside
// these windows are blurred (white patch cables are long and thin, so they are not picked up).
const STRIP_WINDOWS = {
  before: [[1380, 975, 1830, 1060]],
  after: [[715, 330, 1315, 405], [715, 425, 1315, 490], [740, 770, 1320, 840]],
};

const lines = [];
const k = await (async () => (await sharp(path.join(SRC, FILES.before)).metadata()).width / REF_W)();

const before = await frame(FILES.before, false);
const after = await frame(FILES.after, true);
for (const [name, img] of [["before", before], ["after", after]]) {
  const strips = await findStrips(img, STRIP_WINDOWS[name]);
  console.log(`${name}: ${strips.length} label strips found`);
  const blurred = await blurLabels(img, [...BLUR[name], ...strips]);
  for (const [w, h] of [[1200, 1600], [720, 960]]) {
    const base = sharp(blurred).resize(w, h, { kernel: "lanczos3" });
    await save(base.clone().avif({ quality: 55, effort: 6 }), `${name}-${w}.avif`);
    await save(base.clone().webp({ quality: 80 }), `${name}-${w}.webp`);
  }
}
console.log(lines.join("\n"));

/** Source image in the shared, cropped frame (the "after" one re-projected), at reference scale. */
async function frame(file, warp) {
  const src = sharp(path.join(SRC, file)).rotate().removeAlpha();
  if (!warp) {
    return src.resize(REF_W).extract(CROP).raw().toBuffer({ resolveWithObject: true }).then(toPng);
  }
  const { data, info } = await src.raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = CROP;
  const out = Buffer.alloc(W * H * 3);
  const { h, S } = HOM;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const nx = (x + CROP.left) / S, ny = (y + CROP.top) / S;
      const z = h[6] * nx + h[7] * ny + 1;
      // after-frame position in reference px, then in actual source px
      const u = ((S * (h[0] * nx + h[1] * ny + h[2])) / z) * k, v = ((S * (h[3] * nx + h[4] * ny + h[5])) / z) * k;
      if (u < 0 || v < 0 || u >= info.width - 1 || v >= info.height - 1) continue;
      const x0 = u | 0, y0 = v | 0, fx = u - x0, fy = v - y0, o = (y * W + x) * 3;
      for (let c = 0; c < 3; c++) {
        const i = (y0 * info.width + x0) * 3 + c, r = info.width * 3;
        out[o + c] = Math.round((data[i] * (1 - fx) + data[i + 3] * fx) * (1 - fy) + (data[i + r] * (1 - fx) + data[i + r + 3] * fx) * fy);
      }
    }
  }
  return toPng({ data: out, info: { width: W, height: H, channels: 3 } });
}

function toPng({ data, info }) {
  return sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } }).png().toBuffer();
}

/**
 * Label strips inside the windows: white connected shapes no taller than 30 px (label strips, tabs
 * and strip pieces between cables; white cables crossing a window are taller and are skipped). Each
 * window is cut into six vertical slices and the kept pixels of each slice get one padded box, so
 * the boxes follow the tilt of the strips.
 */
async function findStrips(png, windows) {
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  const W = info.width, found = [], SLICES = 6;
  for (const [wx0, wy0, wx1, wy1] of windows) {
    const w = wx1 - wx0, h = wy1 - wy0, seen = new Uint8Array(w * h), keep = new Uint8Array(w * h);
    const white = (x, y) => {
      const i = ((wy0 + y) * W + wx0 + x) * 3, r = data[i], g = data[i + 1], b = data[i + 2];
      return Math.min(r, g, b) > 150 && Math.max(r, g, b) - Math.min(r, g, b) < 45;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (seen[y * w + x] || !white(x, y)) continue;
        const pixels = [], stack = [[x, y]];
        let minY = y, maxY = y;
        seen[y * w + x] = 1;
        while (stack.length) {
          const [cx, cy] = stack.pop();
          pixels.push(cy * w + cx);
          minY = Math.min(minY, cy); maxY = Math.max(maxY, cy);
          for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
            if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen[ny * w + nx] || !white(nx, ny)) continue;
            seen[ny * w + nx] = 1;
            stack.push([nx, ny]);
          }
        }
        if (maxY - minY + 1 <= 30 && pixels.length >= 12) for (const p of pixels) keep[p] = 1;
      }
    }
    for (let s = 0; s < SLICES; s++) {
      const sx0 = Math.floor((s * w) / SLICES), sx1 = Math.floor(((s + 1) * w) / SLICES);
      // Only the dense band of rows (the strip itself), not stray white bits such as connector clips.
      const rows = Array.from({ length: h }, (_, y) => {
        let n = 0;
        for (let x = sx0; x < sx1; x++) n += keep[y * w + x];
        return n;
      });
      const peak = Math.max(...rows);
      if (peak < 8) continue;
      let y0 = rows.indexOf(peak), y1 = y0;
      while (y0 > 0 && rows[y0 - 1] >= peak * 0.25) y0--;
      while (y1 < h - 1 && rows[y1 + 1] >= peak * 0.25) y1++;
      let minX = Infinity, maxX = -1;
      for (let y = y0; y <= y1; y++) for (let x = sx0; x < sx1; x++) if (keep[y * w + x]) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
      }
      found.push([wx0 + minX - 3, wy0 + y0 - 3, wx0 + maxX + 4, wy0 + y1 + 4]);
    }
  }
  return found;
}

/**
 * Strong Gaussian blur inside each rectangle, feathered over a few pixels at the edge. Each region
 * is blurred on its own (with padding, so the blur does not pull in the frame edge) and composited
 * back with an alpha mask computed here, so no step depends on sharp's internal operation order.
 */
async function blurLabels(png, rects) {
  const { width, height } = await sharp(png).metadata();
  const PAD = 40, FEATHER = 6;
  const layers = [];
  for (const [x0, y0, x1, y1] of rects) {
    const left = Math.max(0, x0 - PAD), top = Math.max(0, y0 - PAD);
    const w = Math.min(width, x1 + PAD) - left, h = Math.min(height, y1 + PAD) - top;
    // Thin strips get a lighter blur so the cables next to them do not smear into the strip.
    const sigma = Math.min(18, Math.max(5, (y1 - y0) / 3));
    const rgb = await sharp(png).extract({ left, top, width: w, height: h }).blur(sigma).raw().toBuffer();
    const rgba = Buffer.alloc(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const gx = left + x, gy = top + y;
        // 1 inside the rect, fading to 0 over FEATHER px outside it
        const dx = Math.max(x0 - gx, 0, gx - (x1 - 1)), dy = Math.max(y0 - gy, 0, gy - (y1 - 1));
        const a = Math.max(0, 1 - Math.hypot(dx, dy) / FEATHER);
        const i = y * w + x;
        rgba[i * 4] = rgb[i * 3];
        rgba[i * 4 + 1] = rgb[i * 3 + 1];
        rgba[i * 4 + 2] = rgb[i * 3 + 2];
        rgba[i * 4 + 3] = Math.round(a * 255);
      }
    }
    layers.push({ input: rgba, raw: { width: w, height: h, channels: 4 }, left, top });
  }
  return sharp(png).composite(layers).png().toBuffer();
}

async function save(img, file) {
  const out = path.join(OUT, file);
  await img.toFile(out);
  lines.push(`${path.relative(process.cwd(), out)}  ${(statSync(out).size / 1024).toFixed(0)} KiB`);
}
