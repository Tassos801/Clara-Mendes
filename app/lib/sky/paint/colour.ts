/**
 * Paint colours, mixed in OKLab so blue into yellow passes through soft
 * greens instead of grey, and the palette of the hour: what the sky looks
 * like for the Sun's true height at that place and minute.
 */
import {clamp} from './random.ts';

/** OKLab lightness, green–red, blue–yellow. */
export type Colour = readonly [number, number, number];

const toLinear = (c: number) =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const toGamma = (c: number) =>
  c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;

export function colour(hex: string): Colour {
  const n = parseInt(hex.slice(1), 16);
  const r = toLinear(((n >> 16) & 255) / 255);
  const g = toLinear(((n >> 8) & 255) / 255);
  const b = toLinear((n & 255) / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

const byte = (c: number) => Math.round(clamp(toGamma(clamp(c))) * 255);

/** 0xRRGGBB for an OKLab colour. */
export function rgb([L, A, B]: Colour) {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return (
    (byte(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) << 16) |
    (byte(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) << 8) |
    byte(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  );
}

export const hex = (c: Colour) => `#${rgb(c).toString(16).padStart(6, '0')}`;

export const mix = (a: Colour, b: Colour, t: number): Colour => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

export const lighten = (c: Colour, by: number): Colour => [
  clamp(c[0] + by),
  c[1],
  c[2],
];

export const PAPER = '#f5f0e4';
export const INK = '#1d1b18';
export const INK_SOFT = '#5d574c';

export const YELLOW = colour('#f3c63f');
export const GOLD = colour('#e8a22c');
export const CREAM = colour('#fbf0c4');
export const PALE = colour('#cfe0cf');
export const ICE = colour('#9cc7cf');
export const WHITE = colour('#fffbe9');

/** Heights of the six colour stops, horizon (0) to the top of the view (1). */
const STOPS = [0, 0.1, 0.22, 0.42, 0.68, 1] as const;

export type HourPalette = {
  /** Main colour from the horizon up. */
  sky: Colour[];
  /** What the second brush carries. */
  second: Colour[];
  /** Land from far to near. */
  land: Colour[];
};

const palette = (sky: string, second: string, land: string): HourPalette => ({
  sky: sky.split(' ').map(colour),
  second: second.split(' ').map(colour),
  land: land.split(' ').map(colour),
});

const NIGHT = palette(
  '#5f93ad #437da6 #2b5f98 #1d4888 #153268 #0d1f47',
  '#a9c3a8 #74a9b0 #4b8cb4 #2f68aa #255296 #1c3c82',
  '#24505a #1b3d45 #122a3a #0c1a2c',
);
const DAY = palette(
  '#e6e8d6 #cfe1dc #acd0dc #7fb4d3 #5797c8 #3a78b6',
  '#f8ecc4 #e8ecdc #cfe3e4 #a9cfdf #7fb3d6 #5b98cb',
  '#9db184 #7b9a70 #567a5f #3a5a52',
);
const LOW_SUN = palette(
  '#f6c884 #f1d6a8 #d6dcc6 #9cc3d0 #5f98c6 #376fb0',
  '#fbdf8c #f6e3b2 #e6e4cc #bcd6d8 #86b4d2 #5a8fc6',
  '#7f9a78 #5f8068 #41625a #2a464a',
);
const EVENING: Array<[number, HourPalette]> = [
  [-18, NIGHT],
  [
    -12,
    palette(
      '#e8995a #ddae76 #93b1a8 #3a7aa8 #1c4890 #10255a',
      '#f3c96c #e0cb9b #9dbdb5 #5f9cba #3368ae #23458d',
      '#34525a #264350 #1a3044 #121d33',
    ),
  ],
  [
    -4,
    palette(
      '#f2a35c #efbd7c #cfc09f #6d9fb6 #2c5fa6 #18387c',
      '#f9d777 #f1d9a0 #dcd6b8 #a3c3c6 #5f95c4 #3564a8',
      '#4f6b62 #3b5659 #28404e #1a2c40',
    ),
  ],
  [5, LOW_SUN],
  [20, DAY],
];
const MORNING: Array<[number, HourPalette]> = [
  [-18, NIGHT],
  [
    -12,
    palette(
      '#f2a884 #edb99e #c9b3c0 #7391c3 #3464a8 #1a3b7e',
      '#f7cb8c #eeccb4 #cdc3cf #94abce #5684bf #2c5698',
      '#4a6670 #38525f #274052 #1b2b44',
    ),
  ],
  [
    -4,
    palette(
      '#f6b98a #f3c9a6 #dcbfc0 #96acd0 #4a76b8 #24499a',
      '#fce09a #f6d8bd #e6d2d2 #bfcbdd #87a8d2 #4f7ebc',
      '#66827a #4d6a6b #35505c #223650',
    ),
  ],
  [5, LOW_SUN],
  [20, DAY],
];

const mixAll = (a: Colour[], b: Colour[], t: number) =>
  a.map((c, i) => mix(c, b[i], t));

/** The palette for the Sun's altitude in degrees. */
export function paletteFor(sunAltitude: number, rising: boolean): HourPalette {
  const keys = rising ? MORNING : EVENING;
  if (sunAltitude <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [to, next] = keys[i];
    if (sunAltitude > to) continue;
    const [from, previous] = keys[i - 1];
    const t = (sunAltitude - from) / (to - from);
    return {
      sky: mixAll(previous.sky, next.sky, t),
      second: mixAll(previous.second, next.second, t),
      land: mixAll(previous.land, next.land, t),
    };
  }
  return keys[keys.length - 1][1];
}

/** Colour at a height (0 horizon, 1 top) on six stops. */
export function atHeight(stops: Colour[], height: number): Colour {
  if (height <= 0) return stops[0];
  for (let i = 1; i < STOPS.length; i++) {
    if (height <= STOPS[i]) {
      return mix(
        stops[i - 1],
        stops[i],
        (height - STOPS[i - 1]) / (STOPS[i] - STOPS[i - 1]),
      );
    }
  }
  return stops[stops.length - 1];
}
