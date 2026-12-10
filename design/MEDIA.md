# Homepage media slots

Every image or video the new homepage needs. Until a file exists, the page shows a labeled
placeholder (`app/components/home/MediaSlot.tsx`) that reserves the final aspect ratio, so
dropping in the real file causes no layout shift.

Rules (AGENTS.md):
- **Higgsfield** = atmosphere and illustration only. Never presented as a customer's home or a
  finished job. Estimate the cost and get the owner's approval before each generation; video
  always needs explicit approval.
- **Real photo** = jobs and the owner. Never AI.
- Files go in `public/media/<section>/`: WebP/AVIF images, MP4 + WebM video, a lighter mobile
  version and a poster for every video.

| Slot | Section | Purpose | Size and format | Source | Status |
|---|---|---|---|---|---|
| **H1** | Hero (`Hero.tsx`) | Scroll-scrubbed night pull-back: camera close-up on a brick wall -> the row house -> the block -> aerial with the Manhattan skyline. Three Higgsfield clips joined, duplicate frames at the joins trimmed. Desktop only. | 13.9 s, 1280x720, 24 fps, keyframe every 8 frames, no audio. MP4 4.3 MB + WebM 3.0 MB | Higgsfield (video, approved and supplied by the owner) | Done: `scripts/encode-hero.mjs`; sources in `design/media-source/hero/` (git-ignored) |
| **H1-poster** | Hero | Desktop/landscape: the video's first frame (seamless swap to video). Portrait phones/tablets: the house still, cropped to portrait. LCP image; the only hero media on touch devices and with reduced motion. | Landscape 1280x720 (36 KB WebP), portrait 900x1500 (119 KB WebP); next/image serves AVIF/WebP per width | Higgsfield (from H1 and the house still) | Done. Scrim contrast checked with `scripts/check-hero-contrast.mjs` |
| **H2** | Lights on (`LightsOn.tsx`) | The row house at night with everything on: lit rooms, two cameras, video doorbell, keypad, street lamps. Shown underneath, and inside the spotlight. | Desktop 16:9 at 1600 and 2400 w; mobile 1:1 960x960 (4:5 cut off the corner cameras). AVIF + WebP; lit 49 KB / 40 KB AVIF | Higgsfield (image, supplied by the owner) | Done: `scripts/encode-lights-on.mjs`; sources in `design/media-source/lights-on/` (git-ignored) |
| **H3** | Lights on | The same frame with the lights off; covers H2. | Same sizes as H2; dark 12 KB / 7 KB AVIF | Higgsfield (image, supplied by the owner) | Done. Aligned to H2 by edge matching: stretched 2.4% x / 1.1% y and moved down 2 px |
| **I0-I5** | Install scene (`InstallStage.tsx`, `InstallScene.tsx`) | The same cutaway house at night: I0 bare, then cumulative I1 cabling, I2 cameras, I3 smart home, I4 access control, I5 TV. Desktop: stacked and crossfaded on scroll inside the pinned scene. Phones: one image per step (I1-I5). AI illustration, not a customer's home. | Desktop: a 2.4:1 canvas (the render plus sky and ground filled from a blurred copy of I0, edges feathered), house at 60% of the height and 40% across, at 1600, 2400 and 3200 w (I0-I5; 2400 w: 13-27 KB AVIF), drawn full-bleed behind the pinned scene. Mobile: 5:4 crop with the house at 90% of the width, 900x720 (I1-I5, 18-31 KB AVIF). AVIF + WebP. Only I0 is preloaded (desktop media query); the rest are lazy, size reserved | Higgsfield (images, supplied by the owner) | Done: `scripts/encode-install.mjs`; sources in `design/media-source/install/` (git-ignored). Aligned to I1 by a per-axis scale + shift fitted on up to 16 fixed points (roof peak, eaves, wall and base corners, floor slab, windows): residuals at most 3.8 px at 2688 w |
| **S1-S5** | What I install (`Services.tsx`) | One card image per service: S1 cameras, S2 cabling, S3 smart home, S4 access control, S5 TV mounting. Footnote: illustrations, not customer installs. | 4:3, 720 and 1200 w. AVIF + WebP (14-44 KB AVIF), lazy, aspect reserved | Higgsfield (images, supplied by the owner) | Done: `scripts/encode-sections.mjs`; sources in `design/media-source/sections/` (git-ignored) |
| **B1** | Businesses (`Businesses.tsx`), Homes column | The lit row house (the hero's house still, cropped 4:3). | Same as S | Higgsfield (from the H1 house still) | Done |
| **B2** | Businesses, Shops & restaurants column | Corner shop at dusk. The restaurant image is in the sources but unused: a second image would make this column taller than the others. | Same as S | Higgsfield (image, supplied by the owner) | Done |
| **B3** | Businesses, Small offices column | Small office at night with an access keypad. Footnote under the section: illustrations, not customer sites. | Same as S | Higgsfield (image, supplied by the owner) | Done |
| **PL1** | Camera planner (`PlannerBoard.tsx`) | Top-down drone view of a corner lot at night: roof in the middle, fenced backyard, driveway on the right, walkway with the porch light, streets on three sides. The planner geometry (roof, lot, key spots, presets) in `app/lib/planner.ts` is measured on it. AI illustration, not a customer's home. | Square crop around the lot (x 480-2080, y 0-1600 of the 2528x1696 source) at 640, 1000 and 1600 px. AVIF + WebP (22 / 49 / 142 KB AVIF), lazy, aspect reserved | Higgsfield (image, supplied by the owner) | Done: `scripts/encode-planner.mjs`; source in `design/media-source/planner/` (git-ignored) |
| **O1** | Owl flight to the navbar (`OwlFlight.tsx`, hero slot in `Hero.tsx`) | The logo owl flapping its wings on a flat green background, 4 s. Keyed out to alpha (chromakey, then our own colour pass: green spill clamped, eye whites kept neutral white, orange mapped to the logo's #EB6E2E); its folded first/last frame lines up with the logo's owl, where it hands over to crops of `public/logohsi.png` and then to the untouched file. AI animation of our own logo, not a photo. | Desktop only. `owl-atlas.webp`: every 2nd frame (49), 360x240 cells, 568 KB, drawn to a canvas by scroll in every browser (a VP9-alpha WebM was tried first; per-frame seeking was unreliable). Rest pose `owl-rest` AVIF/WebP 18/22 KB, lazy. Lossless crops `logo-owl.webp`, `logo-wordmark.webp` cut from the logo file, no redraw. Mobile, touch and reduced motion load none of them | Higgsfield (video, supplied by the owner; source was 960x960 24 fps) | Done: `scripts/encode-owl.mjs` (also writes `owl-geometry.ts`); source in `design/media-source/owl/` (git-ignored) |
| **P1** | Before/after (`Proof.tsx`) | A network closet of one of the owner's jobs, as found: rack tipped over, cables on the floor. | 3:4 portrait, 720 and 1200 w. AVIF + WebP (98 / 207 KB AVIF), lazy, aspect reserved | Real photo (owner), upscaled | Done: `scripts/encode-proof.mjs`; sources in `design/media-source/proof/` (git-ignored). Every sticker and label with text blurred (client privacy; the upscale also garbled the text). Nothing else retouched |
| **P2** | Before/after | The same closet after the job. | Same as P1 (56 / 115 KB AVIF) | Real photo (owner), upscaled | Done. Taken from a slightly different spot: re-projected onto P1 with a homography fitted on 13 fixed wall points (residuals under 6 px at 2160 w), then both cropped to the same 3:4 frame (94.8% of the width). The door jamb at the far left is closer to the camera and still shifts a little (parallax). `PROOF_SOURCE=original` rebuilds from the untouched 864x1152 originals |
| **A1** | About (`About.tsx`) | The owner at work on a job. Shown 4:5 on desktop, cropped to 16:10 on mobile, so keep the subject centered. | 4:5, 1200x1500. AVIF + WebP | Real photo (owner) | Labeled placeholder |


**Still open, a real photo from the owner (never AI):** A1 (owner on a job). It shows a labeled
placeholder until then.

## Old homepage images

The new homepage uses none of the old images. The unused ones were deleted (owner approval,
2026-12-10). Old logo variants were moved out of `public/` to `design/brand/` for reference; the site
uses only `public/logohsi.png`. `public/images/hs1-hs3.png` and `public/services/*.svg` stay while
`/services` and `/about` still use them.
