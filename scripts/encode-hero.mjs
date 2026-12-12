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
// Processing, per size (one lossless FFV1 intermediate, then both codecs from it):
//   - deband on the 8-bit source (the night sky bands in the source clips), then 16-bit 4:4:4 for
//     every later step, so the final drop to 8-bit 4:2:0 is dithered instead of re-banding;
//   - 1080p: lanczos upscale from the 720p sources plus light luma-only unsharp;
//     720p: native size, a lighter unsharp.
//   - No added grain: temporal grain doubled-to-tripled the size at the same CRF.
//
// Output (public/media/hero/), all 24 fps, no audio, keyframe every 8 frames (smooth seeking):
//   hero-1080.mp4 / .webm   1920x1080, desktop viewports 1440px and wider, or any desktop at 2x density
//   hero-720.mp4 / .webm    1280x720, other desktop viewports (901-1439px at under 2x density)
//   hero-mobile.mp4 / .webm 720x1280 vertical cut, phones and tablets in portrait (autoplays once, see
//                           HeroMobileVideo); normal GOP (2-4 s), it is played, never scrubbed
//   hero-poster.webp        desktop poster = first frame of the 1080p video (1920x1080)
//   hero-poster-mobile.webp mobile poster = the house still, cropped to portrait (900x1500)
//
// Vertical cut: a 405x720 (9:16) window of the 720p stream, upscaled to 720x1280. The center crop
// works from the house onward; the opening close-up has the camera right of center and drifting
// right, so the window follows it (CROP_X keyframes, smoothstep between them) and eases back to
// center as the house comes in. Checked on contact sheets of every 8th frame.
//
// Rates: x264 CRF 21 (CRF 18 measured 17.8 MB at 1080p for an SSIM gain of under 0.001), aq-mode 3
// for the dark gradients; VP9 CRF 24 with aq-mode 2. Override with CRF_MP4 / CRF_WEBM.

import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, statSync } from "node:fs";
import os from "node:os";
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
const SIZES = [
  { name: "1080", w: 1920, h: 1080, unsharp: "5:5:0.5:3:3:0.0" },
  { name: "720", w: 1280, h: 720, unsharp: "5:5:0.3:3:3:0.0" },
];

// Vertical cut: [frame of the joined 24 fps stream, left edge of the 405 px window].
const CROP_W = 405;
const CROP_X = [[0, 470], [24, 560], [48, 690], [64, 730], [100, (1280 - CROP_W) / 2]];
const cropX = CROP_X.slice(0, -1).reduceRight((rest, [a, v0], i) => {
  const [b, v1] = CROP_X[i + 1];
  const t = `(n-${a})/${b - a}`;
  return `if(lt(n,${b}),${v0}+(${v1 - v0})*(3*pow(${t},2)-2*pow(${t},3)),${rest})`;
}, String(CROP_X.at(-1)[1]));

const run = (args) => execFileSync(ffmpeg, ["-y", "-hide_banner", "-loglevel", "error", ...args], { maxBuffer: 1 << 30 });
const inputs = TRIM.flatMap((t) => ["-i", path.join(SRC, t.file)]);
const joined =
  TRIM.map((t, i) => `[${i}:v]trim=start_frame=${t.from},setpts=PTS-STARTPTS,setsar=1[v${i}]`).join(";") +
  `;${TRIM.map((_, i) => `[v${i}]`).join("")}concat=n=${TRIM.length}:v=1:a=0,fps=${FPS}` +
  ",deband=1thr=0.012:2thr=0.012:3thr=0.012:range=16:blur=1,format=yuv444p16le";

const outputs = [];
for (const size of SIZES) {
  const master = path.join(os.tmpdir(), `hero-master-${size.name}.mkv`);
  run([
    ...inputs,
    "-filter_complex",
    `${joined},scale=${size.w}:${size.h}:flags=lanczos+accurate_rnd+full_chroma_int,unsharp=${size.unsharp}[v]`,
    "-map", "[v]", "-c:v", "ffv1", "-level", "3", master,
  ]);

  const common = ["-i", master, "-vf", "format=yuv420p", "-an", "-r", String(FPS), "-g", String(GOP), "-keyint_min", String(GOP)];

  const mp4 = path.join(OUT, `hero-${size.name}.mp4`);
  run([
    ...common,
    "-c:v", "libx264", "-preset", "slow", "-crf", process.env.CRF_MP4 ?? "21", "-pix_fmt", "yuv420p",
    "-x264-params", "aq-mode=3:aq-strength=0.9", "-sc_threshold", "0", "-movflags", "+faststart",
    mp4,
  ]);

  const webm = path.join(OUT, `hero-${size.name}.webm`);
  run([
    ...common,
    "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", process.env.CRF_WEBM ?? "24", "-aq-mode", "2",
    "-row-mt", "1", "-tile-columns", "2", "-deadline", "good", "-cpu-used", "2",
    webm,
  ]);
  rmSync(master);
  outputs.push(mp4, webm);
}

// Vertical cut for phones and tablets in portrait.
{
  const master = path.join(os.tmpdir(), "hero-master-mobile.mkv");
  run([
    ...inputs,
    "-filter_complex",
    `${joined.replace(",format=yuv444p16le", "")},crop=${CROP_W}:720:x='${cropX}':y=0,format=yuv444p16le,` +
      "scale=720:1280:flags=lanczos+accurate_rnd+full_chroma_int,unsharp=5:5:0.4:3:3:0.0[v]",
    "-map", "[v]", "-c:v", "ffv1", "-level", "3", master,
  ]);
  const common = ["-i", master, "-vf", "format=yuv420p", "-an", "-r", String(FPS)];
  const mp4 = path.join(OUT, "hero-mobile.mp4");
  run([
    ...common, "-g", "48",
    "-c:v", "libx264", "-preset", "slow", "-crf", process.env.CRF_MOBILE_MP4 ?? "26", "-pix_fmt", "yuv420p",
    "-x264-params", "aq-mode=3:aq-strength=0.9", "-movflags", "+faststart",
    mp4,
  ]);
  const webm = path.join(OUT, "hero-mobile.webm");
  run([
    ...common, "-g", "96",
    "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", process.env.CRF_MOBILE_WEBM ?? "32", "-aq-mode", "2",
    "-row-mt", "1", "-deadline", "good", "-cpu-used", "2",
    webm,
  ]);
  rmSync(master);
  outputs.push(mp4, webm);
}

// Desktop poster: the first frame of the 1080p video, so the swap to video is seamless.
const firstFrame = run(["-i", path.join(OUT, "hero-1080.mp4"), "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-"]);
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

for (const f of [...outputs, poster, mobilePoster]) {
  console.log(`${path.relative(process.cwd(), f)}  ${(statSync(f).size / 1024 / 1024).toFixed(2)} MB`);
}
