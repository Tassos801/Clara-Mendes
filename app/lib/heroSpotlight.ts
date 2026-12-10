/**
 * The homepage hero's sharp spotlight on touch screens. Desktops move it
 * with the mouse (app/routes/_index.tsx); phones and tablets have no hover,
 * so there it drifts slowly over the room on its own and follows a finger
 * on the hero, drifting again a moment after the finger lifts.
 *
 * Positions are percentages of the hero box, as the CSS mask reads them.
 */

/**
 * Blur of the hero photo outside the sharp spotlight, on the homepage and
 * on Our Story (app/routes/our-story.tsx). Owner, 10 Dec 2026: softer, so
 * the room still reads as a room (it was 30 px here, 40 px on Our Story).
 */
export const HERO_BLUR_PX = 12;

/** Spotlight radius where a mouse moves it (it was 350 px). */
export const DESKTOP_SPOTLIGHT_RADIUS_PX = 480;

/**
 * Our Story's spotlight radius (it was 320 px). Smaller than the homepage
 * circle because Our Story's white intro text sits in the blurred, darkened
 * part on the left: a wider clear circle lightens the wall behind it. With
 * this circle and brightness 0.65 the text keeps the contrast it had with
 * the old 40 px blur. The circle stays in the middle on touch screens.
 */
export const OUR_STORY_SPOTLIGHT_RADIUS_PX = 400;

/** Spotlight radius on touch screens (it was 170 px). */
export const TOUCH_SPOTLIGHT_RADIUS_PX = 220;

/** How long a lifted finger keeps the spotlight in place. */
export const TOUCH_RESUME_DELAY_MS = 2000;

/** Share of the remaining distance covered per frame (smooth follow). */
export const SPOTLIGHT_EASE = 0.06;

const X_PERIOD_MS = 19000;
const Y_PERIOD_MS = 13000;

/**
 * The drift path at `elapsedMs`: a slow Lissajous loop over the middle of
 * the room (the armchair and the tree on a phone's crop), never at the
 * edges and never repeating a straight line.
 */
export function spotlightDriftPoint(elapsedMs: number): {x: number; y: number} {
  const x = 52 + 24 * Math.sin((2 * Math.PI * elapsedMs) / X_PERIOD_MS);
  const y = 52 + 16 * Math.sin((2 * Math.PI * elapsedMs) / Y_PERIOD_MS + 1);
  return {x, y};
}

/** A touch point as hero percentages, clamped to the hero. */
export function touchPointInHero(
  clientX: number,
  clientY: number,
  hero: {left: number; top: number; width: number; height: number},
): {x: number; y: number} {
  const clamp = (value: number) => Math.min(100, Math.max(0, value));
  return {
    x: clamp(((clientX - hero.left) / hero.width) * 100),
    y: clamp(((clientY - hero.top) / hero.height) * 100),
  };
}
