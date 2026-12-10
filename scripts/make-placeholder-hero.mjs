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

// Night-sky gradient that warms up over time (stand-in for "lights coming on"),
// with a small test pattern + frame counter in the corner so scrubbing is visible.
const filter = [
  `gradients=s=${W}x${H}:r=${FPS}:d=${SECONDS}:c0=0x0a1622:c1=0x173a55:c2=0x0e1e2d:speed=0.004[bg]`,
  `testsrc=s=256x144:r=${FPS}:d=${SECONDS}[ts]`,
  `[bg]eq=brightness='0.10*t/${SECONDS}':eval=frame[warm]`,
  `[warm][ts]overlay=x=W-w-32:y=H-h-32:format=auto,format=yuv420p[v]`,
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
const poster = path.join(OUT, "hero-poster.webp");
await sharp(framePng).webp({ quality: 80 }).toFile(poster);

for (const f of [mp4, webm, poster]) {
  console.log(`${path.relative(process.cwd(), f)}  ${(statSync(f).size / 1024).toFixed(0)} KiB`);
}
