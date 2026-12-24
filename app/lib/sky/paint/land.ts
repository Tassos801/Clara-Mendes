/** The ground under the sky: water that carries the lights, or hills at night. */
import type {Brush} from './brush.ts';
import {
  atHeight,
  CREAM,
  GOLD,
  lighten,
  mix,
  PALE,
  YELLOW,
  type Colour,
  type HourPalette,
} from './colour.ts';
import type {Painting} from './composition.ts';
import {clamp, noiseFrom, smooth, type Noise} from './random.ts';

type LandJob = {
  brush: Brush;
  painting: Painting;
  palette: HourPalette;
  skyColour: (x: number, y: number, brighter: number) => Colour;
  share: number;
  part: number;
};

/** The slope the figures stand on: high on their side, gone on the other. */
export function groundLine(painting: Painting, noise = groundNoise(painting)) {
  const {box} = painting;
  const side = peopleSide(painting);
  const from = side < 0 ? box.x0 : box.x1;
  const width = box.x1 - box.x0;
  const hills = painting.land === 'hills';
  return (x: number) => {
    const t = Math.abs(x - from) / width;
    const fall = hills ? 30 * smooth(0.3, 1, t) : 62 * smooth(0.26, 0.78, t);
    return box.y1 - (hills ? 40 : 30) + fall - 5 * (noise(x / 60, 4) - 0.5);
  };
}

export const groundNoise = (painting: Painting) => noiseFrom(painting.landSeed);

/** Figures stand away from the main light, so they look towards it. */
export function peopleSide(painting: Painting): -1 | 1 {
  const main = painting.lights.reduce<(typeof painting.lights)[number] | null>(
    (best, l) => (!best || l.halo > best.halo ? l : best),
    null,
  );
  return main && main.x < painting.view.cx ? 1 : -1;
}

export function* paintLand(job: LandJob): Generator<number, void, void> {
  const noise = groundNoise(job.painting);
  if (job.painting.land === 'hills') yield* paintHills(job, noise);
  else yield* paintWater(job, noise);
  if (job.painting.people !== 'none') paintGround(job, noise);
}

function* paintWater(
  {brush, painting, palette, skyColour, share, part}: LandJob,
  noise: Noise,
): Generator<number, void, void> {
  const {box, lights, view} = painting;
  const {horizonY} = view;
  const {random} = brush;
  const bottom = box.y1;
  const depth = bottom - horizonY;
  const deep = atHeight(palette.sky, 0.78);
  const middle = atHeight(palette.sky, 0.38);
  brush.shape(
    [box.x0 - 4, horizonY - 1, box.x1 + 4, horizonY - 1, box.x1 + 4, bottom + 4, box.x0 - 4, bottom + 4],
    deep,
  );
  // Underneath, the sky's own colour deepens towards us, so no gap between
  // two waves shows a hard dark hole near the horizon.
  for (let i = 0; i < 14; i++) {
    const v = i / 14;
    const y = horizonY + depth * v * v * 0.9;
    for (let x = box.x0 - 12; x < box.x1; x += 46) {
      const c = mix(
        mix(skyColour(x + 20, horizonY - 12, -0.06), middle, smooth(0, 0.42, v)),
        deep,
        smooth(0.05, 0.9, v),
      );
      brush.stroke(
        [x, y + 2, x + 28, y + 2.6, x + 62, y + 2],
        5 + 7 * v,
        c,
        {relief: 0, taper: 0.2},
      );
    }
  }
  // The far shore.
  const shoreAt = shoreLine(horizonY, noise);
  const shore = [box.x0 - 4, horizonY + 2];
  for (let x = box.x0 - 4; x <= box.x1 + 6; x += 6) shore.push(x, shoreAt(x));
  shore.push(box.x1 + 6, horizonY + 2);
  brush.shape(shore, palette.land[1]);
  for (let i = 0; i < 270; i++) {
    const x = box.x0 + random() * (box.x1 - box.x0);
    const y = shoreAt(x);
    const at = y + random() * (horizonY - y);
    brush.stroke(
      [x - 5, at + 0.4, x, at, x + 6, at + 0.3],
      2.2,
      mix(palette.land[Math.floor(random() * 3)], middle, random() * 0.25),
      {relief: 0.04, loose: 0},
    );
  }
  yield share;
  for (let y = horizonY + 1; y < bottom + 3; ) {
    const v = (y - horizonY) / depth;
    for (let x = box.x0 - 12; x < box.x1 + 8; x += 7.5 + 16 * v) {
      const length = (10 + 22 * v) * (0.7 + 0.7 * random());
      const x0 = x + random() * 9;
      const at = y + (random() - 0.5) * 2;
      // Close to the horizon the water holds the sky right above it.
      let c = mix(
        mix(skyColour(x0, horizonY - 12, 0), middle, smooth(0, 0.42, v)),
        deep,
        smooth(0.1, 1, v) * 0.9,
      );
      if (random() < 0.24) c = mix(c, PALE, 0.22);
      const wave: number[] = [];
      for (let i = 0; i <= 4; i++) {
        wave.push(
          x0 + (length * i) / 4,
          at + Math.sin(i * 1.4 + x) * (0.5 + 0.9 * v),
        );
      }
      brush.stroke(
        wave,
        1.8 + 3.6 * v,
        lighten(c, (random() - 0.5) * 0.08),
        {loose: 0},
      );
    }
    y += 2.1 + v * 2;
    yield share + part * 0.7 * clamp(v);
  }
  // Every light lies on the water, straight below itself.
  for (const light of [...lights].sort((a, b) => a.halo - b.halo)) {
    if (light.x < box.x0 + 3 || light.x > box.x1 - 3) continue;
    const main = light.kind === 'moon' || light.kind === 'sun';
    const power = main ? clamp(light.halo / 74, 0.55, 1.15) : clamp(light.halo / 46);
    if (power < 0.2) continue;
    const length = depth * Math.min(0.97, 0.3 + 0.66 * power);
    const wide = 3 + 25 * power;
    for (let y = horizonY + 2; y < horizonY + length; ) {
      const v = (y - horizonY) / length;
      if (random() >= 0.12 + 0.4 * v) {
        const half = wide * (0.35 + 0.75 * v) * (0.5 + 0.6 * random());
        const x = light.x + (random() - 0.5) * wide * 0.35 * (0.4 + v);
        const c = mix(
          mix(YELLOW, CREAM, random() * 0.8),
          PALE,
          0.15 + 0.5 * v * random(),
        );
        brush.stroke(
          [x - half, y + random(), x - half * 0.3, y, x + half * 0.4, y + 0.6 * random(), x + half, y + random()],
          1.7 + 1.5 * power + 1.2 * v,
          c,
          {relief: 0.05, loose: 0, alpha: 0.95 - 0.35 * v},
        );
      }
      y += 2.4 + 2.2 * ((y - horizonY) / depth);
    }
  }
  yield share + part;
}

/** Height of the far shore at x. */
export const shoreLine = (horizonY: number, noise: Noise) => (x: number) =>
  horizonY - 5 - 9 * noise(x / 70 + 9, 3) ** 1.6 - 1.5 * noise(x / 9, 5);

/** The hills, far to near, each with its skyline. */
export const ridgesOf = (horizonY: number, noise: Noise) =>
  [
    {base: horizonY - 16, rise: 46, wave: 150, brush: 2.6},
    {base: horizonY + 12, rise: 38, wave: 120, brush: 3.2},
    {base: horizonY + 40, rise: 26, wave: 170, brush: 4},
    {base: horizonY + 68, rise: 18, wave: 130, brush: 4.6},
  ].map(({base, rise, wave, brush}, index) => ({
    brush,
    line: (x: number) =>
      base -
      rise * (noise(x / wave + index * 13.7, index + 2) - 0.25) -
      3 * noise(x / 17, index + 9),
  }));

function* paintHills(
  {brush, painting, palette, share, part}: LandJob,
  noise: Noise,
): Generator<number, void, void> {
  const {box, view} = painting;
  const {horizonY} = view;
  const {random} = brush;
  const haze = atHeight(palette.sky, 0.24);
  const ridges = ridgesOf(horizonY, noise);
  for (const [index, ridge] of ridges.entries()) {
    const {line} = ridge;
    const next = ridges[index + 1]?.line;
    const shape = [box.x0 - 4, box.y1 + 4];
    for (let x = box.x0 - 4; x <= box.x1 + 6; x += 5) shape.push(x, line(x));
    shape.push(box.x1 + 6, box.y1 + 4);
    const base = palette.land[index];
    brush.shape(shape, base);
    // Follow the ridge down until the next one covers it.
    for (let d = 0; d < 96; d += ridge.brush * 0.85) {
      for (let x = box.x0 - 14; x < box.x1 + 4; x += 11) {
        const x0 = x + random() * 10;
        const length = 13 + 10 * random();
        const tone = random();
        const haziness = random();
        const width = ridge.brush * (0.8 + 0.5 * random());
        const sway = (at: number) => d * (1 + 0.14 * Math.sin(at / 40));
        const y0 = line(x0) + sway(x0);
        if (y0 > box.y1 + 4 || (next && y0 > next(x0) + 8)) continue;
        const furrow: number[] = [];
        for (let i = 0; i <= 3; i++) {
          const at = x0 + (length * i) / 3;
          furrow.push(
            at,
            line(at) + sway(at) + 1.4 + 0.8 * tone,
          );
        }
        const c = mix(
          base,
          haze,
          (0.12 + 0.3 * haziness) * (1 - index * 0.2) * Math.max(0.15, 1 - d / 60),
        );
        brush.stroke(furrow, width, lighten(c, (tone - 0.4) * 0.07), {
          relief: 0.05,
          loose: 0,
        });
      }
    }
    // A few windows still lit, in twos and threes.
    if (index === 1 && painting.sunAltitude < 2) {
      const village = box.x0 + 70 + random() * 330;
      for (let i = 0; i < 9; i++) {
        const x =
          i < 6
            ? village + (random() - 0.5) * 74
            : box.x0 + 24 + random() * (box.x1 - box.x0 - 48);
        const y = line(x) + 8 + random() * 11;
        const s = 1.2 + 0.5 * random();
        brush.dab(x, y, s * 2.4, mix(base, GOLD, 0.35), 0.3, 0.6);
        brush.shape(
          [x - s, y - s * 1.2, x + s, y - s * 1.1, x + s * 0.95, y + s * 1.2, x - s, y + s * 1.1],
          random() < 0.6 ? YELLOW : GOLD,
        );
      }
    }
    yield share + (part * (index + 1)) / ridges.length;
  }
}

/** A dark slope in front, with grass, for the figures to stand on. */
function paintGround({brush, painting, palette}: LandJob, noise: Noise) {
  const {box} = painting;
  const {random} = brush;
  const line = groundLine(painting, noise);
  const base = lighten(palette.land[3], -0.03);
  const light = palette.land[1];
  const shape = [box.x0 - 4, box.y1 + 4];
  for (let x = box.x0 - 4; x <= box.x1 + 6; x += 5) shape.push(x, line(x));
  shape.push(box.x1 + 6, box.y1 + 4);
  brush.shape(shape, base);
  for (let d = 2; d < 46; d += 3.4) {
    for (let x = box.x0 - 10; x < box.x1; x += 10) {
      const x0 = x + random() * 9;
      const tone = random();
      const y0 = line(x0) + d;
      if (y0 > box.y1 + 4) continue;
      const length = 12 + 9 * random();
      brush.stroke(
        [x0, y0, x0 + length / 2, line(x0 + length / 2) + d + tone, x0 + length, line(x0 + length) + d],
        3.6,
        mix(base, light, (0.1 + 0.34 * tone) * (1 - d / 70)),
        {relief: 0.045, loose: 0},
      );
    }
  }
  for (let x = box.x0; x < box.x1; x += 1.6 + 5 * noise(x / 24, 6) ** 2) {
    const at = x + random() * 2.4;
    const y = line(at);
    const height = 2 + 8 * noise(x / 24, 6) * (0.4 + 0.8 * random());
    const lean = 1.4 + (random() - 0.5) * 5;
    if (y > box.y1 + 1) continue;
    brush.stroke(
      [at, y + 2.4, at + lean * 0.3, y - height * 0.5, at + lean, y - height],
      1.1,
      mix(base, light, 0.15 + 0.5 * random()),
      {relief: 0, taper: 0.8},
    );
  }
}
