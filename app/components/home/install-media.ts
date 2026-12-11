/** Install scene images (slots I0-I5 in design/MEDIA.md), built by scripts/encode-install.mjs. */

/**
 * Desktop canvas: the 2688x1512 render frame placed on a 4752x1980 (2.4:1) canvas, house at 60% of
 * the height and centred at 40% of the width. The stage covers the viewport with it (see
 * .install-cover in globals.css), so the house stays left of centre at any desktop aspect.
 */
export const INSTALL_CANVAS = { width: 4752, height: 1980, frame: { left: 557, top: 322, width: 2688, height: 1512 } };

/** Desktop stage: the canvas at 1600, 2400 and 3200 wide. */
export const installSrcSet = (step: number, ext: "avif" | "webp") =>
  [1600, 2400, 3200].map((w) => `/media/install/step${step}-${w}.${ext} ${w}w`).join(", ");

/**
 * The stage covers the pinned viewport: the canvas is drawn max(100vw, 2.4 x stage height) wide,
 * about 125-160vw on common desktop screens.
 */
export const INSTALL_SIZES = "140vw";

/** Phones: a 5:4 crop around the house (eaves at 90% of the width), 900x720, one per step (1-5). */
export const installMobile = (step: number, ext: "avif" | "webp") => `/media/install/step${step}-mobile.${ext}`;
