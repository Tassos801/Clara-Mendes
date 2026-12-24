/**
 * The picture before the brush: flat colours of the hour, the lights where
 * they stand and the shape of the land. Cheap enough for every frame, so the
 * sky moves under the customer's finger; the strokes go over it at rest.
 */
import type {Surface} from './brush.ts';
import {
  atHeight,
  CREAM,
  lighten,
  mix,
  PALE,
  paletteFor,
  rgb,
  YELLOW,
  type Colour,
} from './colour.ts';
import type {Painting} from './composition.ts';
import {groundNoise, ridgesOf, shoreLine} from './land.ts';
import {clamp} from './random.ts';

const BANDS = 48;

export function underpaint(painting: Painting, surface: Surface) {
  const {box, view, lights, moon, stars, lines, river} = painting;
  const {horizonY} = view;
  const palette = paletteFor(painting.sunAltitude, painting.rising);
  const daylight = clamp((painting.sunAltitude + 8) / 12);
  const left = box.x0 - 4;
  const right = box.x1 + 4;
  const shape = (path: number[], colour: Colour, alpha = 1) =>
    surface.fill(path, path.length, rgb(colour), alpha);
  const band = (y0: number, y1: number, colour: Colour) =>
    shape([left, y0, right, y0, right, y1 + 0.6, left, y1 + 0.6], colour);
  const disc = (x: number, y: number, r: number, colour: Colour, alpha = 1) => {
    const path: number[] = [];
    const n = r < 3 ? 8 : 28;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      path.push(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    shape(path, colour, alpha);
  };

  const step = (horizonY - box.y0 + 8) / BANDS;
  for (let i = 0; i < BANDS; i++) {
    const y = box.y0 - 4 + i * step;
    const v = clamp((horizonY - y - step / 2) / (horizonY - box.y0));
    band(y, y + step, mix(atHeight(palette.sky, v), atHeight(palette.second, v), 0.3));
  }
  for (const reach of river) {
    const path = [reach.x0, reach.y0, reach.x1, reach.y1];
    for (const wide of [1.7, 1.1, 0.6]) {
      surface.line(path, 4, rgb(PALE), reach.width * wide, 0.1 * reach.strength);
    }
  }
  for (const line of lines) surface.line(line, 4, rgb(CREAM), 0.7, 0.5);
  for (const star of stars) {
    const k = clamp((5.8 - star.mag) / 2.7);
    disc(star.x, star.y, 0.55 + 1.1 * k, CREAM, (0.55 + 0.45 * k) * (1 - 0.35 * daylight));
  }
  for (const light of lights) {
    const {x, y, halo, core} = light;
    disc(x, y, halo, PALE, 0.12);
    disc(x, y, core + (halo - core) * 0.55, PALE, 0.18);
    if (light.kind === 'moon' && moon) continue;
    disc(x, y, core * 1.1, light.kind === 'sun' ? YELLOW : mix(CREAM, YELLOW, 0.4));
  }
  if (moon) {
    const {core} = lights.find((l) => l.kind === 'moon')!;
    const sky = atHeight(palette.sky, clamp((horizonY - moon.y) / (horizonY - box.y0)));
    disc(moon.x, moon.y, core, mix(sky, CREAM, 0.2));
    shape(moonShape(moon, core), mix(YELLOW, CREAM, 0.15));
  }

  const noise = groundNoise(painting);
  const under = (line: (x: number) => number, bottom: number, colour: Colour) => {
    const path = [left, bottom];
    for (let x = left; x <= right + 6; x += 6) path.push(x, line(x));
    path.push(right + 6, bottom);
    shape(path, colour);
  };
  if (painting.land === 'hills') {
    ridgesOf(horizonY, noise).forEach(({line}, i) =>
      under(line, box.y1 + 4, palette.land[i]),
    );
    return;
  }
  const depth = box.y1 - horizonY;
  for (let i = 0; i < 16; i++) {
    const v = i / 16;
    const near = mix(atHeight(palette.sky, 0.02), atHeight(palette.sky, 0.38), clamp(v / 0.4));
    const y = horizonY + depth * v;
    band(y, y + depth / 16 + 4, lighten(mix(near, atHeight(palette.sky, 0.78), clamp(v * 1.1)), -0.02));
  }
  under(shoreLine(horizonY, noise), horizonY + 2, palette.land[1]);
}

/**
 * The lit part of the Moon. The painted Moon is far larger than the real
 * one, so a hairline crescent gets the width of a brush.
 */
export function moonShape(
  {x, y, fraction, limb}: NonNullable<Painting['moon']>,
  core: number,
) {
  const k = moonEdge(fraction);
  const cos = Math.cos(limb);
  const sin = Math.sin(limb);
  const path: number[] = [];
  const place = (u: number, v: number) =>
    path.push(x + (u * cos - v * sin) * core, y + (u * sin + v * cos) * core);
  for (let i = 0; i <= 24; i++) {
    const a = -Math.PI / 2 + (i / 24) * Math.PI;
    place(Math.cos(a), Math.sin(a));
  }
  for (let i = 24; i >= 0; i--) {
    const a = -Math.PI / 2 + (i / 24) * Math.PI;
    place(k * Math.cos(a), Math.sin(a));
  }
  return path;
}

/** Where the edge of the light crosses the disc, 1 … −1. */
export const moonEdge = (fraction: number) => 1 - 2 * Math.max(fraction, 0.2);
