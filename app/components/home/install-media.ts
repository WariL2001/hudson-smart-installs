/** Install scene images (slots I0-I5 in design/MEDIA.md), built by scripts/encode-install.mjs. */

/** Desktop stage, 16:9: 1000 and 1600 wide. */
export const installSrcSet = (step: number, ext: "avif" | "webp") =>
  `/media/install/step${step}-1000.${ext} 1000w, /media/install/step${step}-1600.${ext} 1600w`;

/** The stage is the left grid column, shown from 901px up. */
export const INSTALL_SIZES = "(min-width: 1440px) 760px, 55vw";

/** Phones, 4:3 crop around the house, one per step (step 1-5). */
export const installMobile = (step: number, ext: "avif" | "webp") => `/media/install/step${step}-mobile.${ext}`;
