// Where the media scripts find ffmpeg. Not an npm dependency on purpose: ffmpeg-static downloads a
// ~80 MB binary in its install script, and Vercel (which installs devDependencies too) must never do
// that. Order: $FFMPEG_PATH, then a local copy in design/media-source/bin/ (git-ignored), then
// `ffmpeg` on PATH (e.g. `winget install Gyan.FFmpeg` or `brew install ffmpeg`).
import { existsSync } from "node:fs";
import path from "node:path";

const local = path.join(process.cwd(), "design", "media-source", "bin", process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg");

const ffmpeg = process.env.FFMPEG_PATH || (existsSync(local) ? local : "ffmpeg");
export default ffmpeg;
