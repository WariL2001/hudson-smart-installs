/**
 * Site-wide switches.
 *
 * SHOW_GOOGLE_REVIEWS: everything tied to the Google Business Profile, its rating and its reviews.
 * Off while the profile is suspended; set to true to bring all of it back. It controls:
 * - the "5.0 on Google" item in the hero trust row (home/Hero.tsx)
 * - the stars, "5.0 on Google" and "Read what customers say" in the before/after section (home/Proof.tsx)
 * - the "Testimonials" link in the navbar drawer and the footer, and "Leave a Google review" in the footer
 * - the /testimonials page (live Google reviews; while off it redirects to the homepage) and its sitemap entry
 * - the Google Maps profile links (hasMap, sameAs) in the LocalBusiness JSON-LD (app/layout.tsx).
 *   The JSON-LD never carries a rating or review count, switch on or off.
 */
export const SHOW_GOOGLE_REVIEWS = false;

/** The Business Profile: "write a review" short link and the Maps place page. */
export const GOOGLE_REVIEW_URL = "https://g.page/r/Ca8MnC9PLM60EAE/review";
export const GOOGLE_PLACE_ID = "ChIJY_V_ThTzww0RrwycL08szrQ";
export const GOOGLE_MAPS_URL = `https://www.google.com/maps/place/?q=place_id:${GOOGLE_PLACE_ID}`;
