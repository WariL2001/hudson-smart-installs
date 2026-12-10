// Builds a free, locally generated placeholder for the hero scroll-scrub video,
// plus a matching poster. No AI generation. Replace these files with the real
// (approved) hero clip later, keeping the same encode settings.
//
// Usage: node scripts/make-placeholder-hero.mjs
//
// Output (public/media/hero/):
//   hero-placeholder.mp4   H.264, 1280x720, 24 fps, 7 s, keyframe every 8 frames, no audio
//   hero-placeholder.webm  VP9, same timing
//   hero-poster.webp       first frame of the clip, used as the LCP image (next/image serves AVIF/WebP)

import { execFileSync } from "node:child_process";
import { mkdirSync, statSync } from "node:fs";
import path from "node:path";
import ffmpeg from "ffmpeg-static";
import sharp from "sharp";

const OUT = path.join(process.cwd(), "public", "media", "hero");
mkdirSync(OUT, { recursive: true });

const W = 1280, H = 720, FPS = 24, SECONDS = 7, GOP = 8;

// Neutral night gradient that warms slightly over time (a stand-in for "lights coming on").
const filter = [
  `gradients=s=${W}x${H}:r=${FPS}:d=${SECONDS}:c0=0x0a1622:c1=0x173a55:c2=0x0e1e2d:speed=0.004[bg]`,
  `[bg]eq=brightness='0.06*t/${SECONDS}':eval=frame,format=yuv420p[v]`,
].join(";");

const common = [
  "-y", "-hide_banner", "-loglevel", "error",
  "-filter_complex", filter, "-map", "[v]",
  "-an", "-r", String(FPS),
  "-g", String(GOP), "-keyint_min", String(GOP),
];

const mp4 = path.join(OUT, "hero-placeholder.mp4");
execFileSync(ffmpeg, [
  ...common,
  "-c:v", "libx264", "-preset", "slow", "-crf", "26", "-pix_fmt", "yuv420p",
  "-sc_threshold", "0", "-movflags", "+faststart",
  mp4,
]);

const webm = path.join(OUT, "hero-placeholder.webm");
execFileSync(ffmpeg, [
  ...common,
  "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "36", "-row-mt", "1", "-deadline", "good",
  webm,
]);

// Poster = first frame, so the swap from poster to video is seamless.
const framePng = execFileSync(ffmpeg, [
  "-hide_banner", "-loglevel", "error", "-i", mp4,
  "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-",
]);
// Light grain on the poster only (grain in every video frame multiplies the clip's size). It
// hides banding and gives the poster enough detail for Chrome to count it as the LCP image:
// an almost empty image is skipped as an LCP candidate.
const grain = Buffer.alloc(W * H * 4);
let seed = 7;
for (let i = 0; i < W * H; i++) {
  seed = (seed * 1103515245 + 12345) >>> 0;
  const v = seed >>> 24;
  grain.set([v, v, v, 14], i * 4);
}
const poster = path.join(OUT, "hero-poster.webp");
await sharp(framePng)
  .composite([{ input: grain, raw: { width: W, height: H, channels: 4 } }])
  .webp({ quality: 80 })
  .toFile(poster);

for (const f of [mp4, webm, poster]) {
  console.log(`${path.relative(process.cwd(), f)}  ${(statSync(f).size / 1024).toFixed(0)} KiB`);
}
