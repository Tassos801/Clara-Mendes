/**
 * Standing there and looking up: the sky as a picture with a level horizon.
 *
 * The projection is stereographic around a point on the horizon, so the
 * horizon is a straight line, every constellation keeps its shape, and a
 * portrait sheet reaches almost to the zenith.
 */
import type {SkyPositions} from '../astro.ts';
import {clamp} from './random.ts';

const DEG = Math.PI / 180;

/** Half the picture's width, in degrees along the horizon. */
export const HALF_WIDTH_DEG = 46;

export type View = {
  /** Compass bearing at the middle of the picture, 0–359. */
  facing: number;
  /** Middle of the picture, in sheet points. */
  cx: number;
  horizonY: number;
  /** Sheet points per projection unit. */
  unit: number;
};

export function viewOf({
  facing,
  left,
  right,
  horizonY,
}: {
  facing: number;
  left: number;
  right: number;
  horizonY: number;
}): View {
  const half = 2 * Math.tan((HALF_WIDTH_DEG * DEG) / 2);
  return {
    facing,
    cx: (left + right) / 2,
    horizonY,
    unit: (right - left) / 2 / half,
  };
}

/** Signed bearing from the middle of the picture, −180..180 (right is +). */
export const bearingFrom = (facing: number, az: number) =>
  ((((az - facing + 180) % 360) + 360) % 360) - 180;

/** Sheet position of a direction, or null when it is behind the viewer. */
export function project(view: View, alt: number, az: number) {
  const a = alt * DEG;
  const d = bearingFrom(view.facing, az) * DEG;
  const depth = 1 + Math.cos(a) * Math.cos(d);
  if (depth < 0.15) return null;
  const k = (2 * view.unit) / depth;
  return {
    x: view.cx + k * Math.cos(a) * Math.sin(d),
    y: view.horizonY - k * Math.sin(a),
  };
}

const POINTS = [
  'north',
  'north-east',
  'east',
  'south-east',
  'south',
  'south-west',
  'west',
  'north-west',
] as const;

/** 225 → "south-west". */
export const compassWord = (bearing: number) =>
  POINTS[Math.round((((bearing % 360) + 360) % 360) / 45) % 8];

export const SUN_VISIBLE_ALTITUDE = -0.8;

/**
 * Where to look when the customer hasn't turned: the bearing whose picture
 * holds the most light, with the Moon (or a low Sun) off-centre rather than
 * dead in the middle. Whole tens of degrees. `current` is kept while it is
 * nearly as good, so a small change of time doesn't turn the picture round.
 */
export function bestFacing(sky: SkyPositions, current?: number | null) {
  // By day the Sun is the picture; the stars are there, but faint.
  const pale = 1 - 0.75 * clamp((sky.sun.alt + 8) / 12);
  const lights: Array<{alt: number; az: number; weight: number}> = [];
  for (const star of sky.stars) {
    if (star.mag > 2.6) break; // brightest first
    lights.push({alt: star.alt, az: star.az, weight: pale * 10 ** (-0.25 * star.mag)});
  }
  for (const planet of sky.planets) {
    lights.push({
      alt: planet.alt,
      az: planet.az,
      weight:
        pale * (planet.name === 'Venus' || planet.name === 'Jupiter' ? 2.6 : 1.1),
    });
  }
  const main: Array<{alt: number; az: number; weight: number}> = [];
  if (sky.moon.alt > 4 && sky.moon.alt < 68) {
    main.push({...sky.moon, weight: pale * (7 + 5 * sky.moon.phaseFraction)});
  }
  if (sky.sun.alt > SUN_VISIBLE_ALTITUDE && sky.sun.alt < 60) {
    main.push({...sky.sun, weight: 16});
  }
  // At dawn and dusk the side where the Sun is below the horizon has the
  // colour; without a bright Moon, that is where anyone would look.
  const twilight = sky.sun.alt <= SUN_VISIBLE_ALTITUDE && sky.sun.alt > -15;
  const score = (facing: number) => {
    let sum = 0;
    for (const {alt, az, weight} of lights) {
      if (alt < 5 || alt > 70) continue;
      const off = Math.abs(bearingFrom(facing, az));
      if (off < 42) sum += weight * Math.cos(off * DEG);
    }
    for (const {az, weight} of main) {
      const off = Math.abs(bearingFrom(facing, az));
      if (off < 30) sum += weight * (off < 7 ? 0.8 : off < 20 ? 1 : 0.7);
    }
    if (twilight) {
      const off = bearingFrom(facing, sky.sun.az);
      sum += 4.5 * (1 + Math.cos(off * DEG));
    }
    return sum;
  };
  let best = 180;
  let most = -1;
  for (let facing = 0; facing < 360; facing += 10) {
    const s = score(facing);
    if (s > most + 1e-9) {
      most = s;
      best = facing;
    }
  }
  return current != null && score(current) > most * 0.8 ? current : best;
}
