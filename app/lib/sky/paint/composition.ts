/**
 * What goes where in a painted sky: the real Moon, planets, stars and Milky
 * Way for the customer's place and minute, placed on the sheet as seen when
 * facing one way. Pure data; painter.ts turns it into brushstrokes and
 * sketch.ts into pencil lines.
 */
import {
  skyPositions,
  type HorizontalPoint,
  type SkyPositions,
} from '../astro.ts';
import type {SkyCatalog} from '../catalog.ts';
import {maxTextWidth} from '../fit.ts';
import {SKY_CREDIT} from '../scene.ts';
import type {PaintedParams, SkyLand, SkyPeople} from '../params.ts';
import {SKY_SIZES, type SkySizeKey} from '../products.ts';
import {localToUtc} from '../time.ts';
import {clamp, seedFrom} from './random.ts';
import {BRIGHT_STARS} from './starNames.ts';
import {
  bearingFrom,
  project,
  SUN_VISIBLE_ALTITUDE,
  viewOf,
  type View,
} from './view.ts';

/** Every painting is composed on a sheet this many points wide. */
export const SHEET_WIDTH = 576;
const MARGIN = 34;
const CAPTION_BAND = 114;
export const LAND_HEIGHT = 92;

export type Box = {x0: number; y0: number; x1: number; y1: number};

/** A light with a halo of its own: the wind turns around it. */
export type Light = {
  kind: 'moon' | 'sun' | 'planet' | 'star';
  name: string | null;
  x: number;
  y: number;
  /** Radius of the light itself. */
  core: number;
  /** Radius of its halo. */
  halo: number;
  /** Which way the strokes run round it. */
  spin: 1 | -1;
  /** 0 pale … 1 strong yellow. */
  warmth: number;
};

export type PaintedMoon = {
  x: number;
  y: number;
  /** Lit part of the disc, 0..1. */
  fraction: number;
  waxing: boolean;
  /** Direction of the lit side on the sheet, radians. */
  limb: number;
};

/** One reach of the Milky Way between two samples of the galactic plane. */
export type RiverReach = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  width: number;
  strength: number;
};

export type Painting = {
  width: number;
  height: number;
  box: Box;
  view: View;
  /** Everything random grows from this. */
  seed: number;
  /** The hills, the shore and the painted edge: the same all night. */
  landSeed: number;
  sunAltitude: number;
  /** The Sun is climbing: dawn colours rather than dusk. */
  rising: boolean;
  /** Bearing of the Sun from the middle of the picture. */
  sunBearing: number;
  /** 0 no Moon … 1 a high full Moon. */
  moonlight: number;
  lights: Light[];
  moon: PaintedMoon | null;
  /** Small stars: single touches of paint. */
  stars: Array<{x: number; y: number; mag: number}>;
  /** Constellation lines, or none when the customer leaves them out. */
  lines: Array<[number, number, number, number]>;
  river: RiverReach[];
  land: SkyLand;
  people: SkyPeople;
  caption: PaintingCaption;
  /** Named things in the picture, brightest first. */
  inPicture: string[];
};

export type PaintingCaption = {
  title: string;
  titleY: number;
  titleSize: number;
  titleTwoLineMaxSize: number;
  place: string;
  rest: string;
  lineY: number;
  lineSize: number;
  credit: string;
  creditY: number;
  creditSize: number;
  maxWidth: number;
};

const PLANET_BRIGHTNESS: Record<string, number> = {
  Venus: -4,
  Jupiter: -2.3,
  Mars: 0.3,
  Saturn: 0.6,
  Mercury: 0.2,
};

const MONTHS = [
  'JANUARY',
  'FEBRUARY',
  'MARCH',
  'APRIL',
  'MAY',
  'JUNE',
  'JULY',
  'AUGUST',
  'SEPTEMBER',
  'OCTOBER',
  'NOVEMBER',
  'DECEMBER',
];

/** Sheet of a print size in painting points: always 576 wide. */
export function sheetOf(size: SkySizeKey) {
  const [w, h] = SKY_SIZES[size].points;
  return {width: SHEET_WIDTH, height: (SHEET_WIDTH * h) / w};
}

/**
 * The sheet, where the picture sits on it and the seed of everything that
 * belongs to the place rather than the minute: known without the stars.
 */
export function frameOf(
  p: Pick<PaintedParams, 'lat' | 'lon' | 'land'>,
  size: SkySizeKey,
) {
  const {width, height} = sheetOf(size);
  const box: Box = {
    x0: MARGIN,
    y0: MARGIN,
    x1: width - MARGIN,
    y1: height - CAPTION_BAND,
  };
  return {
    width,
    height,
    box,
    landSeed: seedFrom(`${p.lat}|${p.lon}|${p.land}`),
  };
}

export function captionOf(p: PaintedParams, height: number): PaintingCaption {
  const [y, m, d] = p.date.split('-').map(Number);
  const time = p.marks.includes('time') ? ` · ${p.time}` : '';
  return {
    title: p.title,
    titleY: height - 65,
    titleSize: 32,
    titleTwoLineMaxSize: 17,
    place: p.place.toUpperCase(),
    rest: `${d} ${MONTHS[m - 1]} ${y}${time}`,
    // With no title the line stands alone, a little higher.
    lineY: height - (p.title ? 41 : 60),
    lineSize: p.title ? 10 : 12.5,
    credit: SKY_CREDIT,
    creditY: height - 17,
    creditSize: 5.5,
    maxWidth: maxTextWidth(SHEET_WIDTH),
  };
}

export function positionsFor(
  p: Pick<PaintedParams, 'date' | 'time' | 'tz' | 'lat' | 'lon'>,
  catalog: SkyCatalog,
) {
  return skyPositions({
    date: localToUtc(p.date, p.time, p.tz),
    lat: p.lat,
    lon: p.lon,
    catalog,
  });
}

/**
 * A point one degree from `from` along the great circle to `to`: the Moon's
 * lit side faces the Sun that way, also when the Sun is below the horizon.
 */
function stepToward(from: HorizontalPoint, to: HorizontalPoint) {
  const vector = ({alt, az}: HorizontalPoint) => {
    const a = (alt * Math.PI) / 180;
    const z = (az * Math.PI) / 180;
    return [Math.cos(a) * Math.cos(z), Math.cos(a) * Math.sin(z), Math.sin(a)];
  };
  const u = vector(from);
  const v = vector(to);
  const along = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const t = v.map((c, i) => c - along * u[i]);
  const m = Math.hypot(t[0], t[1], t[2]) || 1;
  const q = u.map((c, i) => c + (t[i] / m) * 0.0175);
  return {
    alt: (Math.asin(clamp(q[2] / Math.hypot(q[0], q[1], q[2]), -1, 1)) * 180) / Math.PI,
    az: (Math.atan2(q[1], q[0]) * 180) / Math.PI,
  };
}

/** How far down the magnitudes the eye reaches in this light. */
function faintest(sunAltitude: number, moonlight: number) {
  const dark = 5.7 - 0.7 * moonlight;
  return dark - 2 * clamp((sunAltitude + 16) / 18);
}

export function composePainting({
  params,
  size,
  catalog,
  positions,
}: {
  params: PaintedParams;
  size: SkySizeKey;
  catalog: SkyCatalog;
  /** Pass the positions when they are already known for this minute. */
  positions?: SkyPositions;
}): Painting {
  const {width, height, box, landSeed} = frameOf(params, size);
  const sky = positions ?? positionsFor(params, catalog);
  const horizonY = box.y1 - LAND_HEIGHT;
  const view = viewOf({
    facing: params.facing,
    left: box.x0,
    right: box.x1,
    horizonY,
  });
  const within = (q: {x: number; y: number}, reach: number) =>
    q.x > box.x0 - reach &&
    q.x < box.x1 + reach &&
    q.y > box.y0 - reach &&
    q.y < horizonY + reach;
  const place = (alt: number, az: number, reach: number) => {
    const q = project(view, alt, az);
    return q && within(q, reach) ? q : null;
  };

  // The Sun an instant later tells dawn from dusk.
  const later = localToUtc(params.date, params.time, params.tz).getTime() + 6e5;
  const next = skyPositions({
    date: new Date(later),
    lat: params.lat,
    lon: params.lon,
    catalog: {stars: [], lines: []},
  });
  const rising = next.sun.alt > sky.sun.alt;
  const daylight = clamp((sky.sun.alt + 8) / 12);

  const moonlight =
    sky.moon.alt > 0
      ? sky.moon.phaseFraction * Math.min(1, sky.moon.alt / 20)
      : 0;

  const lights: Light[] = [];
  let moon: PaintedMoon | null = null;
  const inPicture: string[] = [];

  if (sky.sun.alt > SUN_VISIBLE_ALTITUDE) {
    const q = place(sky.sun.alt, sky.sun.az, 10);
    if (q) {
      lights.push({...q, kind: 'sun', name: 'the Sun', core: 22, halo: 104, spin: 1, warmth: 1});
      inPicture.push('the Sun');
    }
  }
  // A new Moon can't be seen, so it isn't painted.
  if (sky.moon.alt > -1 && sky.moon.phaseFraction > 0.012) {
    const q = place(sky.moon.alt, sky.moon.az, 10);
    if (q) {
      const toward = stepToward(sky.moon, sky.sun);
      const step = project(view, toward.alt, toward.az);
      const limb = step ? Math.atan2(step.y - q.y, step.x - q.x) : 0;
      moon = {
        ...q,
        fraction: sky.moon.phaseFraction,
        waxing: sky.moon.waxing,
        limb,
      };
      lights.push({
        ...q,
        kind: 'moon',
        name: 'the Moon',
        core: 18.5,
        halo: (48 + 28 * sky.moon.phaseFraction) * (1 - 0.35 * daylight),
        spin: 1,
        warmth: 1,
      });
      inPicture.push('the Moon');
    }
  }
  const planets = sky.planets
    .filter((b) => b.alt > 0.5)
    .sort((a, b) => PLANET_BRIGHTNESS[a.name] - PLANET_BRIGHTNESS[b.name]);
  for (const planet of planets) {
    const q = place(planet.alt, planet.az, 6);
    if (!q) continue;
    const m = PLANET_BRIGHTNESS[planet.name];
    lights.push({
      ...q,
      kind: 'planet',
      name: planet.name,
      core: 5.2 - m * 0.55,
      halo: (34 - m * 4.2) * (1 - 0.5 * daylight),
      spin: -1,
      warmth: 1,
    });
    if (within(q, -4)) inPicture.push(planet.name);
  }

  const stars: Painting['stars'] = [];
  const limit = faintest(sky.sun.alt, moonlight);
  // By day only the very brightest keep a halo.
  const haloLimit = 3.1 - 1.9 * daylight;
  for (const star of sky.stars) {
    if (star.alt <= 0.6 || star.mag > limit) continue;
    const q = place(star.alt, star.az, 30);
    if (!q) continue;
    if (star.mag > haloLimit) {
      if (within(q, -3)) stars.push({...q, mag: star.mag});
      continue;
    }
    // A few bright stars are two catalogue entries on one spot.
    if (lights.some((l) => l.kind === 'star' && Math.hypot(l.x - q.x, l.y - q.y) < 0.6)) {
      continue;
    }
    const k = clamp((3.3 - star.mag) / 3.6);
    const name =
      BRIGHT_STARS.find(
        ([, ra, dec]) =>
          Math.abs(dec - star.dec) < 0.25 &&
          Math.abs(((ra - star.ra + 540) % 360) - 180) *
            Math.cos((dec * Math.PI) / 180) <
            0.25,
      )?.[0] ?? null;
    lights.push({
      ...q,
      kind: 'star',
      name,
      core: 1.9 + 4 * k,
      halo: (7 + 27 * k ** 1.25) * (1 - 0.3 * daylight),
      spin: Math.round(star.ra * 10) % 2 ? 1 : -1,
      warmth: star.mag > 1.6 ? 0.55 : 1,
    });
    if (name && within(q, -4)) inPicture.push(name);
  }
  // The Moon and the Sun are painted far larger than they are. Whatever that
  // hides is left out, and no other halo crosses them.
  const discs = lights.filter((l) => l.kind === 'moon' || l.kind === 'sun');
  const behind = (q: {x: number; y: number}, reach: number) =>
    discs.some((d) => Math.hypot(d.x - q.x, d.y - q.y) < d.core + reach);
  for (let i = lights.length - 1; i >= 0; i--) {
    const light = lights[i];
    if (discs.includes(light) || !behind(light, light.core * 0.6)) continue;
    lights.splice(i, 1);
    const named = inPicture.indexOf(light.name ?? '');
    if (named >= 0) inPicture.splice(named, 1);
  }
  for (const light of lights) {
    for (const disc of discs) {
      if (light === disc) continue;
      const d = Math.hypot(light.x - disc.x, light.y - disc.y);
      const room = d - disc.core * 1.12;
      if (light.halo > room) light.halo = Math.max(light.core * 1.5, room);
    }
  }
  // Close neighbours: the smaller halo gives way to the larger one.
  for (const a of lights) {
    for (const b of lights) {
      if (a === b || a.halo > b.halo) continue;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < a.halo + b.halo * 0.8) {
        a.halo = Math.max(a.core * 1.9, Math.min(a.halo, d - b.halo * 0.62));
      }
    }
  }

  const lines: Painting['lines'] = [];
  if (params.marks.includes('lines')) {
    for (const [a, b] of sky.segments) {
      if (a.alt < -2 && b.alt < -2) continue;
      const p = project(view, a.alt, a.az);
      const q = project(view, b.alt, b.az);
      if (!p || !q || (!within(p, 0) && !within(q, 0))) continue;
      if (Math.hypot(p.x - q.x, p.y - q.y) > 260) continue;
      lines.push([p.x, p.y, q.x, q.y]);
    }
  }

  const river: RiverReach[] = [];
  const degree = view.unit * (Math.PI / 180);
  sky.galaxy.forEach((from, i) => {
    const to = sky.galaxy[(i + 1) % sky.galaxy.length];
    if (from.alt < -14 || to.alt < -14) return;
    const p = project(view, from.alt, from.az);
    const q = project(view, to.alt, to.az);
    if (!p || !q || Math.hypot(p.x - q.x, p.y - q.y) > 160) return;
    if (!within(p, 90) && !within(q, 90)) return;
    river.push({
      x0: p.x,
      y0: p.y,
      x1: q.x,
      y1: q.y,
      width: ((from.width + to.width) / 2) * degree * 1.25,
      strength:
        ((from.intensity + to.intensity) / 2) *
        (1 - 0.45 * moonlight) *
        (1 - 0.7 * daylight),
    });
  });

  return {
    width,
    height,
    box,
    view,
    seed: seedFrom(
      `${params.date}|${params.time}|${params.lat}|${params.lon}|${params.facing}`,
    ),
    landSeed,
    sunAltitude: sky.sun.alt,
    rising,
    sunBearing: bearingFrom(params.facing, sky.sun.az),
    moonlight,
    lights,
    moon,
    stars: stars.filter((star) => !behind(star, 1.5)),
    lines,
    river,
    land: params.land,
    people: params.people,
    caption: captionOf(params, height),
    inPicture,
  };
}
