# AGENTS.md — rules for all AI agents working in this repo

## Stack
- Next.js 16.0.7 (App Router, Turbopack), React 19.2.1, TypeScript 5.9
- Tailwind CSS 4.1.14 (via `@tailwindcss/postcss`)
- Check `package.json` before assuming APIs; versions above are what is installed as of 2026-12-10.

## Language
- All code, comments, variable names and commit messages are in English.

## Goal
A premium, cinematic motion website:
- scroll-scrubbed hero video
- cursor "lights on" reveal
- pinned install scene

`design/prototype.html` is the layout and section reference. `design/PLAN.md` maps it to components.

## Animation
- GSAP + ScrollTrigger for scroll scenes.
- Motion (`motion/react`) for UI micro-interactions.
- Lenis for smooth scrolling.
- Always respect `prefers-reduced-motion` (static fallback, no scrubbing, no smooth scroll).
- Ship lighter versions on mobile (smaller media, fewer/simpler effects).
- Mobile and touch get zero video bytes, posters only. One exception: the hero's vertical clip
  (`HeroMobileVideo.tsx`, about 1.5-2 MB) for phones and tablets in portrait. It loads only after the
  window `load` event, never with Save-Data, reduced motion or a 2g/3g connection; it plays once,
  muted and inline, with a pause/play button, and the poster stays the LCP element.

## SEO
- Metadata, headings and body text stay as real server-rendered HTML.
- Animation lives in client components that wrap or enhance server-rendered content; never render core text only from JS, canvas or video.

## Brand
- Keep the existing company logo exactly as it is: `public/logohsi.png` (used in `app/components/Navbar.tsx` and `app/components/Footer.tsx`). Same file, no recolor, no redraw.
- If accent colors clash with the logo, adapt the accent colors, never the logo.

## Claims
- Never claim "licensed" or "insured" anywhere on the site.

## AI-generated media (Higgsfield skills/CLI)
- Only for atmosphere, scenes and illustrations.
- Never present AI images as photos of completed customer jobs. Job photos must be real.
- Before any Higgsfield generation, estimate the cost and ask the owner first. Always ask before generating video.
- Store generated media in `public/media`, optimized: WebP/AVIF for images, MP4/WebM for video. Provide a lighter mobile version and a poster image for every video.

## Workflow
- Small, focused commits: one section per change.
- After each section, run `/codex:adversarial-review` before moving on.
