// Encodes the hero scroll-scrub video and posters from the Higgsfield sources (slot H1 in
// design/MEDIA.md). Sources live in design/media-source/hero/ (git-ignored, not published).
//
// Usage: node scripts/encode-hero.mjs
//
// The three clips are one continuous pull-back (camera close-up -> house -> block -> aerial with
// Manhattan). Frame matching (mean squared error on 160x90 grayscale frames) found:
//   - clip 1's last frame = clip 2's frame 27, so clip 2's first 28 frames repeat ground already
//     covered and are trimmed;
//   - clip 3's frame 0 duplicates clip 2's last frame and is trimmed.
//
// Output (public/media/hero/):
//   hero.mp4 / hero.webm   1280x720, 24 fps, no audio, keyframe every 8 frames (smooth seeking)
//   hero-poster.webp       desktop poster = first video frame (1280x720)
//   hero-poster-mobile.webp  mobile poster = the house still, cropped to portrait (900x1500)

import { execFileSync } from "node:child_process";
import { mkdirSync, statSync } from "node:fs";
import path from "node:path";
import ffmpeg from "./ffmpeg-path.mjs";
import sharp from "sharp";

const SRC = path.join(process.cwd(), "design", "media-source", "hero");
const OUT = path.join(process.cwd(), "public", "media", "hero");
mkdirSync(OUT, { recursive: true });

const FPS = 24;
const GOP = 8;
const TRIM = [
  { file: "clip1.mp4", from: 0 },
  { file: "clip2.mp4", from: 28 },
  { file: "clip3.mp4", from: 1 },
];

const inputs = TRIM.flatMap((t) => ["-i", path.join(SRC, t.file)]);
const filter =
  TRIM.map((t, i) => `[${i}:v]trim=start_frame=${t.from},setpts=PTS-STARTPTS,fps=${FPS},scale=1280:720:flags=lanczos,setsar=1[v${i}]`).join(";") +
  `;${TRIM.map((_, i) => `[v${i}]`).join("")}concat=n=${TRIM.length}:v=1:a=0,format=yuv420p[v]`;

const common = [
  "-y", "-hide_banner", "-loglevel", "error",
  ...inputs,
  "-filter_complex", filter, "-map", "[v]",
  "-an", "-r", String(FPS),
  "-g", String(GOP), "-keyint_min", String(GOP),
];

const mp4 = path.join(OUT, "hero.mp4");
execFileSync(ffmpeg, [
  ...common,
  "-c:v", "libx264", "-preset", "slow", "-crf", process.env.CRF_MP4 ?? "24", "-pix_fmt", "yuv420p",
  "-sc_threshold", "0", "-movflags", "+faststart",
  mp4,
]);

const webm = path.join(OUT, "hero.webm");
execFileSync(ffmpeg, [
  ...common,
  "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", process.env.CRF_WEBM ?? "36", "-row-mt", "1", "-deadline", "good", "-cpu-used", "2",
  webm,
]);

// Desktop poster: the first frame of the encoded video, so the swap to video is seamless.
const firstFrame = execFileSync(ffmpeg, [
  "-hide_banner", "-loglevel", "error", "-i", mp4,
  "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-",
]);
const poster = path.join(OUT, "hero-poster.webp");
await sharp(firstFrame).webp({ quality: 85 }).toFile(poster);

// Mobile poster: the house still, cropped to portrait around the house (centered horizontally).
const house = sharp(path.join(SRC, "still-house.png"));
const { width, height } = await house.metadata();
const cropW = Math.round(height * 0.6);
const left = Math.round(width * Number(process.env.HOUSE_X ?? 0.5) - cropW / 2);
const mobilePoster = path.join(OUT, "hero-poster-mobile.webp");
await house
  .extract({ left: Math.max(0, Math.min(width - cropW, left)), top: 0, width: cropW, height })
  .resize(900, 1500)
  .webp({ quality: 82 })
  .toFile(mobilePoster);

for (const f of [mp4, webm, poster, mobilePoster]) {
  console.log(`${path.relative(process.cwd(), f)}  ${(statSync(f).size / 1024).toFixed(0)} KiB`);
}
