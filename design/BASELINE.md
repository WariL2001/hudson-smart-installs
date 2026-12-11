# Lighthouse baseline (before the motion redesign)

The redesign must match or beat these numbers.

| | |
|---|---|
| URL | https://www.hudsonsmartinstalls.com/ (production, serving `main` at `b972c72`; the live H1 matches `main`) |
| Date | 2026-12-10, about 15:22 UTC |
| Tool | Lighthouse 13.8.0, headless Chrome, run locally |
| Mobile | Default preset: emulated mid-tier phone, simulated slow 4G |
| Desktop | `--preset=desktop` |
| Method | 3 runs per form factor. Each value below is the median of its own 3 runs. |

## Scores (median of 3)

| Category | Mobile | Desktop |
|---|---|---|
| Performance | **94** (runs: 95, 81, 94) | **100** (100, 100, 100) |
| Accessibility | **93** | **96** |
| Best practices | **100** | **100** |
| SEO | **100** | **100** |

## Core Web Vitals and lab metrics (median of 3)

| Metric | Mobile | Desktop | Target ("good") |
|---|---|---|---|
| LCP | **3.13 s** (2.90 / 3.16 / 3.13) ❌ | **0.63 s** (0.63 / 0.52 / 0.74) | ≤ 2.5 s |
| CLS | **0** (0 / **0.25** / 0) ⚠ | **0** | ≤ 0.1 |
| TBT (lab proxy for INP) | **8 ms** | **0 ms** | ≤ 200 ms |
| INP | not measurable in a lab run (see below) | — | ≤ 200 ms |
| FCP | 0.96 s | 0.31 s | ≤ 1.8 s |
| Speed Index | 1.42 s | 0.54 s | ≤ 3.4 s |

**INP:** Lighthouse navigation runs can't measure INP because nothing is clicked. TBT stands in for
it, and it is near zero today. Real INP comes from field data: the Chrome UX Report or Search
Console's Core Web Vitals report, if the site has enough traffic. Otherwise, add the `web-vitals`
library to GA4.

## What these numbers show

- **Mobile LCP fails (3.1 s).** The LCP element on both mobile and desktop is the hero `<img>` "Technician
  arriving for a low-voltage installation" (`/images/hs1.png`, a PNG). In the unthrottled
  breakdown, render delay (about 270–350 ms) is the biggest part, larger than the download. The
  redesign's hero poster must beat this: AVIF/WebP, correctly sized, and high fetch priority.
- **CLS spike in 1 of 3 mobile runs (0.25).** The shifting node is the hero `<section class="hero-surface">`.
  It's intermittent, probably caused by the late-loading web fonts (Sora and Source Sans 3) or the
  hero image. Watch it when the hero is rebuilt.
- **Performance outlier:** mobile run 2 scored 81, which matches the CLS spike in that run.
- **Accessibility (both form factors):**
  - `color-contrast`: white text on `bg-brand-orange` (#FF7A00) buttons ("Free Quote", "Request a
    Free Quote"), and the orange "Learn more" text on white. Orange #FF7A00 with white is about
    2.6:1, below the 4.5:1 needed. This matters for the redesign, which plans orange primary CTAs:
    use dark text on orange, or a darker orange for text and button fills.
  - `aria-dialog-name`: the mobile menu drawer `<aside id="mobile-drawer" role="dialog">` has no
    accessible name. It needs an `aria-label` or `aria-labelledby`.
- **SEO 100 and best practices 100.** Lighthouse doesn't check the OG image 404, the sitemap
  coverage or the structured data. Those were fixed separately in commit `c55cf28`.

## How to rerun

```bash
npx lighthouse https://www.hudsonsmartinstalls.com/ --only-categories=performance,accessibility,best-practices,seo --output=json --output-path=mobile-1.json --chrome-flags="--headless=new"
npx lighthouse https://www.hudsonsmartinstalls.com/ --preset=desktop --only-categories=performance,accessibility,best-practices,seo --output=json --output-path=desktop-1.json --chrome-flags="--headless=new"
```

Run each 3 times and take the median. Compare against a production deploy (preview URL), not `next dev`.
