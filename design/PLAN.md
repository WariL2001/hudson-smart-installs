# Motion redesign plan

Source of truth for layout and sections: `design/prototype.html`.
Rules: `AGENTS.md`. Branch: `redesign-motion`.

Scope: the home page (`app/page.tsx`) plus the shared shell (navbar, footer, theme).
The existing subpages (`/services`, `/service-areas`, `/testimonials`, `/about`, `/contact`, legal
pages) stay, keep their URLs for SEO, and are restyled to the new theme in later, separate commits.
`/it-support`, `/networking-cabling` and `/smart-home-office` are not pages: they are permanent
(308) redirects to `/services` in `next.config.ts`. `/reviews` redirects to `/testimonials`.

---

## 0. Foundations (first commits, before any section)

### Theme and brand
- The prototype palette is a night palette: ink `#0a1622`, band `#0e1e2d`, panel `#132a3d`,
  line `#24445e`, signal cyan `#5fd4ff`, window lamp `#ffcf6b` and coral `#ff7a5c`.
- **Logo conflict.** The prototype draws a placeholder SVG logo, but we keep `public/logohsi.png`
  unchanged. That file is a transparent PNG with **navy** text and an orange owl, so navy text on a
  night background has almost no contrast. Fix it without touching the file: show the logo on a
  light "plate" (a rounded light chip behind it) in the navbar and footer.
- **Accent adaptation.** The logo's brand color is orange (around `#F07A2C`, close to the current
  `--color-brand-orange: #FF7A00`).
  - Primary CTAs use the brand orange, not the prototype's cyan buttons: night-ink text
    `#0A1622` on the exact brand orange `#FF7A00` (6.98:1, see the CTA contrast target below).
  - Cyan stays as the "signal" color for cables, camera cones and data. It works as a cool
    complement to orange.
  - The prototype's coral `#ff7a5c` for blind spots and "warn" is too close to the brand orange.
    Move it to a distinct red-pink (for example `#ff4f6d`) so blind spots never read as "brand".
- Add the new tokens to the `@theme` block in `app/globals.css`, next to the existing
  `brand-*`/`ink-*` tokens. Keep the old tokens until the subpages are migrated.
- Fonts: the prototype uses Archivo (expanded, 800) for display and Inter for text. Load both with
  `next/font/google` in `app/layout.tsx`, replacing Sora and Source Sans 3.

### Motion infrastructure (`app/components/motion/`)
| File | Type | Purpose |
|---|---|---|
| `SmoothScroll.tsx` | client | Lenis provider in `layout.tsx`. Disabled when `prefers-reduced-motion` is set. Drives `ScrollTrigger.update` from Lenis's `raf`. |
| `gsap.ts` | client util | Registers `ScrollTrigger` once and exports `gsap` and `useGSAP` (from `@gsap/react`). |
| `useReducedMotion.ts` | hook | Wraps `matchMedia('(prefers-reduced-motion: reduce)')`. Motion's own `useReducedMotion` covers Motion components. |
| `useIsMobile.ts` | hook | `matchMedia('(max-width: 900px)')`. Used to pick lighter media and shorter pins. GSAP `matchMedia()` is used inside timelines. |

- Remove `html.scroll-smooth` from `layout.tsx`, because Lenis takes over.
- Keep the `.reveal-up` CSS fallback while it is still used.

### Server/client split (SEO)
Every section is a **server component** that renders its heading, copy, lists and links as HTML.
Animation is a client "stage" child that receives no text it would be the only source of.
If JS is off or `prefers-reduced-motion` is set, the page reads complete.

### Shell
| Prototype | Component | Existing code |
|---|---|---|
| Sticky nav with blurred background, section anchors and a "Free quote" CTA | `app/components/Navbar.tsx` (restyle) | **Reuse** the mobile menu state and logic. Restyle to night colors. Logo on the light plate. Anchors: Services `#install`, Businesses `#business`, Camera planner `#planner`, About `#about`, FAQ `#faq`. Keep the links to the subpages (in the menu or a dropdown). |
| Footer | `app/components/Footer.tsx` (restyle) | **Reuse** the links. Logo on the light plate. ⚠ The prototype says "Hudson Smart Installs LLC": confirm the legal name before using "LLC". |
| — | `app/components/MobileCta.tsx` | **Reuse** as is, restyled. |
| — | `app/components/HeroAnimation.tsx` (empty file) | **Delete.** |

---

### Logo owl flight (homepage)

`app/components/home/OwlFlight.tsx` (client, rendered by `Hero.tsx`), media slot O1.
- **Desktop with motion, at the top:** the logo owl rests large above the hero eyebrow (the clip's first
  frame on a soft light radial glow, `[data-hero-owl]`, shown only under the desktop query so nothing
  shifts), and the navbar chip shows the static logo.
- **Flight (first viewport height of scroll):** the chip's static logo is swapped for its two exact crops
  and the owl crop fades out, so the chip keeps the wordmark and never looks empty. One fixed canvas
  rises up and left out of the hero, then glides in from the left at chip height (never across the
  wordmark or the header's edge), shrinking evenly. The wing-flap frame for the scroll position is drawn
  from a WebP atlas (`canvas[data-frame]` shows the index); the wings are folded for the last stretch.
  The folded owl lands on the logo's owl, cross-fades to the owl crop, and the crops hand back to the
  untouched `logohsi.png` `<Image>`. Start and end rects are read on every render, refresh and resize.
  Fully reversible. A custom curve, not MotionPathPlugin: both ends move (hero pin, header layout).
- **Robustness:** the flyer's and crops' positioning is inline, so a stale stylesheet (seen once with a
  dev server that missed a `globals.css` change) cannot drop them into the page flow.
- **Mobile and touch:** no flight, nothing downloaded; the navbar logo fades in once the hero has
  scrolled under the header (IntersectionObserver), hidden from first paint with a 4 s fail-safe.
- **Reduced motion:** the static navbar logo.

## 1. Hero: scroll-scrubbed video

Prototype: a full-bleed night street with an SVG house, sweeping camera cones and the title in the sky.

| Part | Component | Notes |
|---|---|---|
| Copy | `app/components/home/Hero.tsx` (server) | `h1` "Your home and business, wired right.", the lede, CTAs (Get a free quote → `#quote`, Plan your cameras → `#planner`) and the trust row (5.0 on Google while `SHOW_GOOGLE_REVIEWS` is on, Homes & small businesses, Same tech from quote to install). |
| Stage | `app/components/home/HeroScrubVideo.tsx` (client) | `<video muted playsInline preload>` pinned with ScrollTrigger (about 150–200vh), mapping scroll progress to `currentTime` through a smoothed tween. The copy fades and lifts as the scene plays. |

- **Mobile:** no scrubbing (iOS seeking is janky). Play the lighter clip once, muted and inline, or
  show the poster only. Use a shorter pin or none.
- **Reduced motion:** poster image only, no pin.
- **Replaces:** the current hero in `app/page.tsx` (orbs, grid, the `hs1.png` card and the
  "Service focus" aside). Keep the `metadata` export.
- **Higgsfield media:**
  - A 6–8 s night scene. The camera slowly pushes in on a two-storey Hudson County row house at
    dusk, the windows warm up, and faint cyan light traces along the eaves. No people, no readable
    text, no brand marks.
  - Atmosphere only, never presented as a customer job.
- **Encoding:**
  - Desktop: 1920x1080 (viewports 1440px+) and 1280x720, 24 fps, H.264 MP4 plus VP9 WebM, keyframe
    every 8 frames (smooth seeking). Built by `scripts/encode-hero.mjs`.
  - Phones and tablets in portrait: a vertical 720x1280 cut (crop follows the camera in the opening),
    about 1.6 MB, autoplayed once after page load, muted and inline, holding on the last frame, with a
    pause/play button. Not loaded with Save-Data, reduced motion or 2g/3g (`HeroMobileVideo.tsx`).
  - Landscape touch devices and reduced motion: no video at all, poster only.
  - Posters: landscape first frame and portrait house still, served as AVIF/WebP by next/image.
  - Text contrast: `scripts/check-hero-contrast.mjs` checks every line at 4.5:1 over every frame
    under opaque copy, plus the portrait poster and every frame of the vertical clip.
  - Files: `public/media/hero/`.

## 2. Lights-on reveal (cursor): new, not in the prototype

There is no matching block in the prototype. It goes between the hero and the install scene and
works as the bridge from "dark street" to "your home, switched on".

| Part | Component | Notes |
|---|---|---|
| Copy | `app/components/home/LightsOn.tsx` (server) | A short `h2` and one line (for example, "Move the light. See what a wired home looks like."). |
| Stage | `app/components/home/LightsOnStage.tsx` (client) | Two stacked images: dark and lit. The lit layer is masked with `mask-image: radial-gradient(circle at var(--x) var(--y), …)`. Pointer position is smoothed with Motion `useSpring`. The mask radius grows on scroll into view. |

- **Touch:** the light follows a finger drag, and otherwise auto-sweeps on scroll.
- **Reduced motion:** show the lit image.
- **Higgsfield media:**
  - Two stills of the same frame: the house interior and exterior at night, dark versus lit
    (lights, TV glow, camera status LEDs).
  - Generate the lit version first, then edit it to make the dark version, so the two align pixel
    for pixel.
  - Desktop 2400 px and mobile 1200 px, AVIF plus WebP, in `public/media/lights-on/`.

## 3. Pinned install scene

Prototype: a sticky stage with the cutaway house (now rendered images, slots I0-I5 in MEDIA.md) and five steps (cabling, cameras, smart home,
access control, TV). Cables draw on, cameras appear, rooms glow, the door unlocks and the TV
mounts. There is also a progress bar.

| Part | Component | Notes |
|---|---|---|
| Section and steps | `app/components/home/InstallScene.tsx` (server) | `h2` "Watch a full install, room by room" and an `<ol>` of the five steps with full text. Each step gets a "Learn more" link to its subpage or `/services#id`, which keeps internal linking from the current services grid. |
| Stage | `app/components/home/InstallStage.tsx` (client) | Six aligned renders stacked (bare house, then one per step, cumulative). One GSAP timeline with ScrollTrigger `pin: true`, `scrub: 0.5`: each step's render fades in over the previous one as its text becomes active, with one soft glow pulse on what the step added. A step index callback highlights the active `<li>`. (Replaced the prototype's SVG, 2026-12-10.) Full-bleed since 2026-12-10: the renders sit on a wider 2.4:1 canvas and cover the viewport-high pinned block (house at 60% of the height, anchored at 40% across, 58% below 1280px); the steps sit on a translucent blurred panel on the right. |
| Shared data | `app/components/home/install-steps.ts` | The step titles, text and links, used by both. |

- **Mobile:** no pin. Each step carries its own render, edge to edge, directly above its text: a 5:4 crop
  with the house at 90% of the width, the same crop for every step, lazy-loaded.
- **Reduced motion and wide touch screens:** no pin and no fades. The stage shows the finished
  install; hovering or focusing a step shows that step's render at once. No JS: the finished install.
- **Replaces:** the "Services" grid and the "Why us" section in `app/page.tsx`. The six service
  descriptions move into the step text and links. "Low-voltage electrical work" folds into the
  cabling step.
- **Higgsfield media:** six renders of the same cutaway house, I0-I5 (see MEDIA.md).

## 4. Businesses

Prototype: `h2` "Homes, and the shop on the corner too", a street SVG (house, corner shop, office
with camera cones) and three columns (Homes, Shops & restaurants, Small offices).

| Part | Component | Notes |
|---|---|---|
| Section | `app/components/home/Businesses.tsx` (server) | Columns as real HTML. |
| Illustration | `app/components/home/StreetIllustration.tsx` | The prototype's SVG ported. Camera cones fade in with Motion `whileInView`, staggered per building. Columns rise in with a stagger. |

- **Replaces:** the "Residential / Business" cards in `app/page.tsx`. Merge their bullets into the
  three columns.
- **Higgsfield media:** none required. Optional atmosphere variant later.

## 5. Camera planner

Prototype: a top-view lot SVG where you drag cameras and aim handles. Now drawn over an aerial photo
of a corner lot (slot PL1 in MEDIA.md), with the geometry measured on the photo. Coverage % is computed on a
16 px grid with ray-casting against the house walls. There are six key zones, lens presets
(wide/standard/long range), 2- and 4-camera presets, add/remove, and "Send this plan with my
quote", which pre-fills the form.

| Part | Component | Notes |
|---|---|---|
| Copy | `app/components/home/CameraPlanner.tsx` (server wrapper) | `h2` and instructions. |
| Interactive board | `app/components/home/planner/PlannerBoard.tsx` (client) | Pointer events with `setPointerCapture`, as in the prototype. Keyboard support: arrow keys move the selected camera, `[`/`]` rotate it. |
| Results panel | `app/components/home/planner/PlannerResult.tsx` (client) | `aria-live` coverage %, zone list, aim slider and lens toggle. Motion `animate` count-up for the %. |
| Geometry | `app/lib/planner.ts` | **Pure TS**, ported from the prototype: `LENS`, `ZONES`, `PRESETS`, `hit`, `visible`, `clampCam`, `computeCoverage`. Testable and kept separate from React. |
| Hand-off to the form | `app/components/home/quote-prefill.ts` | A tiny store (`useSyncExternalStore`) that the planner writes and the quote form reads. It pre-fills the details text and ticks "Cameras", then scrolls to `#quote` (through Lenis when it's on). |

- **Mobile:** the board goes full width and the result panel stacks below. `touch-action: none` is
  set on the board only.
- **Higgsfield media:** one aerial still (PL1). The overlay stays vector: soft red mask on blind
  ground, cyan gradient view cones, top-down camera icons with number badges.
- **New:** no existing code is replaced.

## 6. Before / after and reviews

Prototype: a before/after slider (range input clipping the "after" layer), copy "Clean work you can
see behind the wall" and a 5-star Google line.

| Part | Component | Notes |
|---|---|---|
| Section | `app/components/home/Proof.tsx` (server) | Copy and reviews. |
| Slider | `app/components/home/BeforeAfter.tsx` (client) | An accessible range input and `clip-path`. Motion spring on the divider. |
| Reviews | Reuse the Google Places fetch | Reuse the fetch in `app/testimonials/page.tsx` (`GOOGLE_PLACES_API_KEY` / `GOOGLE_PLACE_ID`). Extract it to `app/lib/google-reviews.ts` and show 2–3 live reviews plus the rating. This replaces the hard-coded `testimonials` array in `app/page.tsx`. |

- ⚠ **Before/after must use REAL job photos.** No Higgsfield here. Needed from the owner: at least
  one before/after pair from the same angle (a rack or network closet works best).
- Until the photos arrive, ship the prototype's SVG illustration with a visible "Illustration"
  caption. It must not be presented as a job.
- **Confirm the gallery images.** `public/images/hs1–hs3.png` and `hs4–hs6.webp` are currently
  captioned "Real work" and "Recent install". The owner must confirm they are real job photos
  before we reuse them with that wording. If not, drop or recaption them.
- **Replaces:** the "Gallery" and "Testimonials" sections in `app/page.tsx`.

## 7. About

Prototype: a photo slot and `h2` "A field tech who also writes code", with first-person copy
and four fact tiles. Built (2026-12-10) as `h2` "Your installer is also a tech", neutral copy with no
personal details, the installer's portrait (A1, caption "W. Lojano, installer & network technician")
and four fact tiles.

| Part | Component | Notes |
|---|---|---|
| Section | `app/components/home/About.tsx` (server) | Photo with `next/image`. Fact tiles rise in with Motion `whileInView`. |

- ⚠ **Media:** a REAL photo of the owner on a job. No AI.
- **Reuse:** cross-check the wording with `app/about/page.tsx` and link to `/about`.

## 8. FAQ

Prototype: `h2` "Questions people ask", town chips and five `<details>` items.

| Part | Component | Notes |
|---|---|---|
| Section | `app/components/home/Faq.tsx` (server) | Native `<details>`/`<summary>`, with Motion only for the +/− icon. Add `FAQPage` JSON-LD. |

- **Town chips:** the prototype list is marked "sample". Use the real counties and towns from
  `app/service-areas/page.tsx` (extract them to `app/lib/service-areas.ts`) and link the chips to
  `/service-areas`.
- **Replaces:** the "Service areas" navy band in `app/page.tsx`.

## 9. Quote form

Prototype: name, phone, email, town, service checkboxes and details.

| Part | Component | Notes |
|---|---|---|
| Section | `app/components/home/Quote.tsx` (server) | Copy and contact facts. |
| Form | `app/components/ContactForm.tsx` (extend, don't fork) | Add the `town` and `services[]` fields and read `quote-prefill`. Restyle to night colors. **Reuse** the submit flow, status states and honeypot. `/contact` keeps working with the same component. Translate the leftover Spanish comments to English. |
| API | `app/api/contact/route.ts` (extend) | The zod schema gets an optional `town` and `services: string[]`, and they are added to the email body. Email stays required, since the server needs it for `replyTo`. |

---

## Media summary (Higgsfield)

| # | Section | Asset | Kind | Variants |
|---|---|---|---|---|
| H1 | Hero | Night pull-back: camera close-up -> house -> block -> Manhattan aerial (done, see `design/MEDIA.md`) | **Video** 13.9 s | Desktop 1920x1080 / 1280x720 MP4 + WebM, keyframe every 8 frames; portrait phones/tablets play a vertical 720x1280 cut once after load; landscape touch and reduced motion get the poster only |
| H2 | Lights-on | Lit house still | Image | 2400w + 1200w, AVIF + WebP |
| H3 | Lights-on | The same frame, dark (edit of H2) | Image edit | 2400w + 1200w, AVIF + WebP |
| H4 (optional) | Install / OG | Night-sky backdrop, or a 1200×630 OG image | Image | — |

- Cost is estimated per AGENTS.md (`estimate_*_cost` / CLI) and approved by the owner before each
  generation. Video always needs explicit approval.
- Everything else is either vector (planner overlay) or **must be real photography**
  (before/after, about photo, job gallery).

## npm packages

| Action | Package |
|---|---|
| Install | `gsap` (includes ScrollTrigger) |
| Install | `@gsap/react` (`useGSAP` hook, cleans up on unmount) |
| Install | `motion` (import from `motion/react`) |
| Install | `lenis` |
| Install (dev) | `sharp` (image optimize script: AVIF/WebP, desktop and mobile sizes) |
| Not installed | `ffmpeg-static` was removed (2026-12-10): its install script downloads a binary, and Vercel installs devDependencies too. The media scripts find ffmpeg via `scripts/ffmpeg-path.mjs`: `$FFMPEG_PATH`, then `design/media-source/bin/` (git-ignored), then PATH. |
| Remove | `lottie-react` (installed but not imported anywhere) |
| Keep | `leaflet` (used by `ServiceAreaMap.tsx` on `/service-areas`) |
| Keep | `nodemailer` and `zod` (quote API) |
| Housekeeping | `eslint-config-next` is pinned to 15.5.4 while `next` is 16.0.7. Bump it to match. |

Add a script `scripts/optimize-media.mjs` (sharp + a local ffmpeg) that turns raw files in
`media-src/` (git-ignored) into `public/media/**`.

## Performance and accessibility targets

Baseline: `design/BASELINE.md` (Lighthouse medians of 3 runs on the live site, 2026-12-10).
Every section commit is checked against these targets on a production build (preview deploy, not
`next dev`), using the median of 3 Lighthouse runs.

| Metric | Baseline (mobile / desktop) | Target |
|---|---|---|
| Mobile LCP | 3.13 s | **under 2.5 s** |
| Performance | 94 / 100 | **94+ on mobile, 100 on desktop** (never below the baseline) |
| Accessibility | 93 / 96 | **95+ on both** |
| CLS | 0 (one run at 0.25) / 0 | ≤ 0.1 in every run |

- **Hero LCP:** the LCP element becomes the hero poster. Serve it with `next/image` and `priority`
  as AVIF/WebP, sized correctly for each breakpoint. It is not a PNG, not a CSS background, and not
  a video frame. On mobile the vertical clip is requested only after the window `load` event.
- **Accessibility:** fix the two baseline failures: CTA contrast (next item) and the missing
  accessible name on the mobile menu drawer.
- **CTA contrast:** every text/background pair on a CTA must reach **4.5:1** (WCAG AA for normal
  text). The current white on `#FF7A00` is 2.61:1 and fails. **Decision:** keep the exact brand
  orange `#FF7A00` as the button fill, and use night-ink text `#0A1622` on it (**6.98:1**). Hover
  and focus states keep the dark text. Never use white text on `#FF7A00`.
  - Orange as **text** is allowed only on the dark backgrounds: `#FF7A00` on `#0A1622` is 6.98:1
    and on `#0E1E2D` is 6.47:1.
  - Orange text on white or cream (2.61:1) is not allowed. This affects the "Learn more" links on
    the light subpages until they are restyled.

## Copy and claims checklist
- The site must never say "licensed" or "insured". The current code is clean, and the prototype
  doesn't say it either. Re-check on each section.
- Confirm "LLC" in the footer, "Same tech from quote to install" and "5.0 on Google". The site copy
  carries no personal details (no country, no "owner", no first name): the installer is "W. Lojano"
  (2026-12-10); the JSON-LD `legalName` stays the LLC name. Everything tied to the Google
  Business Profile (rating, review links, /testimonials, the Maps links in the JSON-LD) is behind one
  switch, `SHOW_GOOGLE_REVIEWS` in `app/lib/site-config.ts`: off since 2026-12-10, while the profile is
  suspended. The JSON-LD never carries a rating.
- The phone number `(551) 304-7001` and the GA tag stay as they are.

## Build order (one commit per item, `/codex:adversarial-review` after each)
1. Packages, theme tokens, fonts, motion infrastructure, navbar and footer (logo plate)
2. Hero (with a poster placeholder until the video is approved)
3. Install scene
4. Lights-on reveal (needs H2 and H3)
5. Businesses
6. Camera planner and form prefill
7. Quote form and API extension
8. Proof: before/after and live reviews
9. About
10. FAQ and JSON-LD
11. Media generation and optimization pass (with approvals)
12. Subpage restyle, then a Lighthouse and a11y pass

## Later

Deferred items. Review findings follow the review rule (highs fixed at once, mediums listed here).

From the homepage adversarial review (Codex, base `bc5d42b`, 2026-12-10). All five are small fixes:
1. **Install step links hidden by scroll** (`globals.css`, install-step rule). On animated desktop only the
   active step's paragraph is shown, so the other four "More" links leave the tab order and the
   accessibility tree. Keep every description visible; highlight the active step only.
2. ~~Planner camera on the house wall sees through the house~~ Fixed with the aerial planner
   (2026-12-10): mounts stay 8 units outside the roof.
3. **Form does not enforce the API limits** (`ContactForm.tsx` vs `/api/contact`). Phone 40, town 80,
   details 5000 characters are rejected by the API with a generic error. Add `maxLength`, share the
   limits, and show field-specific errors.
4. **Sending a revised camera plan duplicates it** (`ContactForm.tsx` prefill). Replace the previous
   planner summary instead of prepending another.
5. **No abuse limit on `/api/contact`**: no request-size cap, unbounded name, SMTP `verify()` on every
   request, honeypot only. Add a body-size cap and field bounds now; a shared rate limit needs a store
   (for example Vercel KV / Upstash).

Other open items:
- **Live Google reviews** (section 6 above) are not wired yet; the homepage shows the 5.0 rating and links
  to `/testimonials`.
- **Motion (`motion/react`) is not installed**: the micro-interactions so far are CSS or GSAP. Add it
  only when an interaction needs it.
- **Subpages** still use the old light theme under the new night navbar and footer (build order item 12).

From the final Codex adversarial review (2026-12-10, branch vs `main`). Fixed: per-page canonicals,
a native POST fallback for the quote form, shared field limits with field-specific errors
(`app/lib/quote-limits.ts`), a revised camera plan replacing the old one in the details, keyboard
access to the install scene's step links, and `ffmpeg-static` removed from the install. Still open:
- **Open Graph `url`** is still "/" on every page (inherited from the layout).
