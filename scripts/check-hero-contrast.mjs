// Checks that every line of hero text keeps WCAG 4.5:1 contrast over the hero media plus the scrim.
//
// Usage: node scripts/check-hero-contrast.mjs   (after scripts/encode-hero.mjs)
//
// - Landscape viewports: every frame of both desktop encodes, public/media/hero/hero-1080.mp4 and
//   hero-720.mp4 (frame 0 is the poster). Each viewport is checked against both: the size served is
//   picked by viewport width, but sharpening differs slightly between them.
// - Portrait phones/tablets: public/media/hero/hero-poster-mobile.webp and every frame of the vertical
//   clip hero-mobile.mp4 (it plays once over the poster; the copy never fades on mobile).
// The scrim stops are read from the .hero-scrim rules in app/globals.css. Text line rects were measured in
// Chrome; re-measure if the hero layout changes. The check is strict: the brightest background
// pixel anywhere inside a text box must still give 4.5:1.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import ffmpeg from "./ffmpeg-path.mjs";
import sharp from "sharp";

const INK = [10, 22, 34];
// eyebrow = --color-brand-orange-soft
const COLORS = { eyebrow: "#FFA352", h1: "#FFFFFF", body: "#A9BCCB", trust: "#A9BCCB" };

// [sectionWidth, sectionHeight, portrait, text: name -> line rects [x0, x1, y0, y1]], measured in Chrome
// (Range.getClientRects of each text element, as fractions of the hero section).
const VIEWPORTS = {
  "1920x1080": [1905, 1080, false, { eyebrow: [[0.206, 0.5305, 0.2875, 0.3032]], h1: [[0.206, 0.4566, 0.3181, 0.3792], [0.206, 0.4694, 0.3764, 0.4375], [0.206, 0.2937, 0.4347, 0.4958]], body: [[0.206, 0.5053, 0.5162, 0.5356], [0.206, 0.4739, 0.5421, 0.5616], [0.206, 0.4848, 0.5681, 0.5875]], trust: [[0.206, 0.4858, 0.6958, 0.7125]] }],
  "1440x900": [1425, 900, false, { eyebrow: [[0.107, 0.5408, 0.245, 0.2639]], h1: [[0.107, 0.442, 0.2817, 0.355], [0.107, 0.4591, 0.3517, 0.425], [0.107, 0.2242, 0.4217, 0.495]], body: [[0.107, 0.5071, 0.5194, 0.5428], [0.107, 0.4651, 0.5506, 0.5739], [0.107, 0.4797, 0.5817, 0.605]], trust: [[0.107, 0.4811, 0.735, 0.755]] }],
  "1280x720": [1265, 720, false, { eyebrow: [[0.0573, 0.5459, 0.1812, 0.2049]], h1: [[0.0573, 0.4346, 0.2271, 0.3187], [0.0573, 0.4539, 0.3146, 0.4063], [0.0573, 0.1893, 0.4021, 0.4938]], body: [[0.0573, 0.508, 0.5243, 0.5535], [0.0573, 0.4607, 0.5632, 0.5924], [0.0573, 0.4771, 0.6021, 0.6312]], trust: [[0.0573, 0.4787, 0.7937, 0.8187]] }],
  "1120x800": [1120, 849, false, { eyebrow: [[0.0143, 0.5661, 0.3263, 0.3463]], h1: [[0.0143, 0.4404, 0.3651, 0.4429], [0.0143, 0.4622, 0.4393, 0.5171], [0.0143, 0.1634, 0.5135, 0.5913]], body: [[0.0143, 0.5233, 0.6172, 0.6419], [0.0143, 0.4699, 0.6502, 0.6749], [0.0143, 0.4884, 0.6832, 0.7079]], trust: [[0.0143, 0.431, 0.8445, 0.8681]] }],
  "1024x768": [1009, 768, false, { eyebrow: [[0.0159, 0.6284, 0.2012, 0.2233]], h1: [[0.0159, 0.4889, 0.2441, 0.3301], [0.0159, 0.5131, 0.3262, 0.4121], [0.0159, 0.1814, 0.4082, 0.4941]], body: [[0.0159, 0.5809, 0.5228, 0.5501], [0.0159, 0.5216, 0.5592, 0.5866], [0.0159, 0.5422, 0.5957, 0.623]], trust: [[0.0159, 0.5441, 0.7754, 0.7988]] }],
  "958x910": [943, 910, false, { eyebrow: [[0.017, 0.672, 0.248, 0.267]], h1: [[0.017, 0.523, 0.284, 0.357], [0.017, 0.549, 0.353, 0.426], [0.017, 0.194, 0.422, 0.495]], body: [[0.017, 0.622, 0.519, 0.542], [0.017, 0.558, 0.55, 0.573], [0.017, 0.58, 0.581, 0.604]], trust: [[0.017, 0.582, 0.732, 0.752]] }],
  "844x390": [829, 685, false, { eyebrow: [[0.019, 0.765, 0.165, 0.19]], h1: [[0.019, 0.595, 0.213, 0.309], [0.019, 0.625, 0.305, 0.402], [0.019, 0.221, 0.397, 0.493]], body: [[0.019, 0.707, 0.525, 0.556], [0.019, 0.635, 0.566, 0.597], [0.019, 0.66, 0.607, 0.638]], trust: [[0.019, 0.662, 0.809, 0.835]] }],
  "390x844": [375, 743, true, { eyebrow: [[0.043, 0.821, 0.129, 0.152], [0.043, 0.896, 0.156, 0.179]], h1: [[0.043, 0.806, 0.2, 0.254], [0.043, 0.845, 0.251, 0.305], [0.043, 0.31, 0.302, 0.356]], body: [[0.043, 0.909, 0.387, 0.415], [0.043, 0.861, 0.424, 0.453], [0.043, 0.899, 0.462, 0.49], [0.043, 0.715, 0.5, 0.528], [0.043, 0.928, 0.537, 0.566], [0.043, 0.198, 0.575, 0.603]], trust: [[0.043, 0.364, 0.761, 0.785], [0.043, 0.592, 0.804, 0.828], [0.043, 0.466, 0.847, 0.871]] }],
  "768x1024": [753, 1024, true, { eyebrow: [[0.021, 0.842, 0.276, 0.292]], h1: [[0.021, 0.655, 0.308, 0.373], [0.021, 0.688, 0.37, 0.434], [0.021, 0.243, 0.431, 0.496]], body: [[0.021, 0.778, 0.517, 0.538], [0.021, 0.699, 0.544, 0.565], [0.021, 0.727, 0.572, 0.592]], trust: [[0.021, 0.729, 0.707, 0.724]] }],
};

// HeroScrubVideo fades the copy out from 50% of the scroll (copy fully opaque only up to there), and
// the video time follows scroll progress linearly, so only the first half of the frames sit under
// fully opaque text. Touch and narrow screens never leave frame 0 (the poster).
const OPAQUE_UNTIL = 0.5;

// --- scrim stops from globals.css -------------------------------------------------------------
const css = readFileSync("app/globals.css", "utf8");
const rules = [...css.matchAll(/\.hero-scrim\s*\{\s*background:\s*linear-gradient\(([^;]+)\);/g)].map((m) => m[1]);
if (rules.length !== 3) throw new Error("expected three .hero-scrim gradients (wide, narrow landscape, portrait)");
const stops = (g) => [...g.matchAll(/\/\s*([\d.]+)\)\s*([\d.]+)%/g)].map((m) => [Number(m[2]) / 100, Number(m[1])]);
const SCRIM = { wide: stops(rules[0]), narrow: stops(rules[1]), portrait: stops(rules[2]) };
const scrimFor = (W, portrait) => (portrait ? SCRIM.portrait : W <= 1100 ? SCRIM.narrow : SCRIM.wide);
const alphaAt = (s, t) => {
  if (t <= s[0][0]) return s[0][1];
  for (let i = 1; i < s.length; i++) {
    if (t <= s[i][0]) {
      const [t0, a0] = s[i - 1], [t1, a1] = s[i];
      return a0 + ((a1 - a0) * (t - t0)) / (t1 - t0);
    }
  }
  return s.at(-1)[1];
};

// --- color math -------------------------------------------------------------------------------
const lin = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

// --- media ------------------------------------------------------------------------------------
const SW = 640, SH = 360;
const frameSize = SW * SH * 3;
const frames = ["hero-1080.mp4", "hero-720.mp4"].flatMap((file) => {
  const raw = execFileSync(ffmpeg, ["-hide_banner", "-loglevel", "error", "-i", `public/media/hero/${file}`, "-vf", `scale=${SW}:${SH}`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 1 << 30 });
  const all = Array.from({ length: raw.length / frameSize }, (_, i) => raw.subarray(i * frameSize, (i + 1) * frameSize));
  // HeroScrubVideo fades the copy out from 50% of the scroll, so only the first half sits under opaque text.
  return all.slice(0, Math.floor(OPAQUE_UNTIL * (all.length - 1)) + 1);
});
const mob = await sharp("public/media/hero/hero-poster-mobile.webp").removeAlpha().raw().toBuffer({ resolveWithObject: true });
const MW = 360, MH = 640;
const rawMobile = execFileSync(ffmpeg, ["-hide_banner", "-loglevel", "error", "-i", "public/media/hero/hero-mobile.mp4", "-vf", `scale=${MW}:${MH}`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 1 << 30 });
// Portrait images: the poster first, then every frame of the vertical clip.
const portraitImages = [
  { data: mob.data, w: mob.info.width, h: mob.info.height },
  ...Array.from({ length: rawMobile.length / (MW * MH * 3) }, (_, i) => ({ data: rawMobile.subarray(i * MW * MH * 3, (i + 1) * MW * MH * 3), w: MW, h: MH })),
];

// Worst (lowest) contrast of `color` inside a line rect over one image drawn with object-fit: cover.
function worst(img, iw, ih, W, H, portrait, [x0, x1, y0, y1], color) {
  const s = Math.max(W / iw, H / ih), ox = (W - iw * s) / 2, oy = (H - ih * s) / 2;
  const fg = lum(...hex(color)), stopsFor = scrimFor(W, portrait);
  let min = Infinity;
  for (let y = Math.floor(y0 * H); y < y1 * H; y += 2) {
    for (let x = Math.floor(x0 * W); x < x1 * W; x += 2) {
      const sx = Math.min(iw - 1, Math.max(0, Math.floor((x - ox) / s)));
      const sy = Math.min(ih - 1, Math.max(0, Math.floor((y - oy) / s)));
      const i = (sy * iw + sx) * 3, a = alphaAt(stopsFor, portrait ? y / H : x / W);
      const c = [0, 1, 2].map((k) => a * INK[k] + (1 - a) * img[i + k]);
      min = Math.min(min, ratio(fg, lum(...c)));
    }
  }
  return min;
}

let fail = false;
for (const [name, [W, H, portrait, boxes]] of Object.entries(VIEWPORTS)) {
  const line = [];
  for (const [part, box] of Object.entries(boxes)) {
    let min = Infinity, at = 0;
    for (const rect of box) {
      if (portrait) portraitImages.forEach((img, n) => { const r = worst(img.data, img.w, img.h, W, H, true, rect, COLORS[part]); if (r < min) { min = r; at = n; } });
      else frames.forEach((f, n) => { const r = worst(f, SW, SH, W, H, false, rect, COLORS[part]); if (r < min) { min = r; at = n; } });
    }
    if (min < 4.5) fail = true;
    line.push(`${part} ${min.toFixed(2)}${portrait ? (at ? `@f${at - 1}` : "@poster") : `@f${at}`}${min < 4.5 ? " FAIL" : ""}`);
  }
  console.log(`${name.padEnd(9)} ${portrait ? `poster + ${portraitImages.length - 1} frames` : `${frames.length} frames`}: ${line.join("  ")}`);
}
process.exitCode = fail ? 1 : 0;
