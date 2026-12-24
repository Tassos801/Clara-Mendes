/**
 * Paints a composed sky, stroke by stroke. A generator, so the page can lay
 * down a few strokes per frame and let the customer watch, while the print
 * route simply runs it to the end. Same painting, same strokes, either way.
 */
import {Brush, type Surface} from './brush.ts';
import {
  atHeight,
  colour,
  CREAM,
  GOLD,
  ICE,
  lighten,
  mix,
  PALE,
  paletteFor,
  WHITE,
  YELLOW,
  type Colour,
} from './colour.ts';
import type {Light, Painting} from './composition.ts';
import {paintLand} from './land.ts';
import {paintPeople} from './people.ts';
import {clamp, noiseFrom, randomFrom, smooth} from './random.ts';
import {moonEdge, moonShape} from './underpaint.ts';

export type PaintOptions = {
  /** Fewer loose bristle lines: for small previews, where they can't show. */
  bristles?: 0 | 1 | 2;
  /**
   * Only the sky, or only what stands under it. The land and the figures
   * have a chance of their own, so the page can keep a finished sky and
   * change what is below it; 'all' lays down exactly both in turn.
   */
  part?: 'all' | 'sky' | 'land';
};

/** How much of the work is sky. */
const SKY_SHARE = 0.86;

/** Grid spacing of the wind, in sheet points. */
const CELL = 3;
const AROUND = 30;

const EMBER = colour('#e2683a');
const ROSE = colour('#f0915a');

/** Yields the finished share, 0..1, every few dozen strokes. */
export function* paint(
  painting: Painting,
  surface: Surface,
  {bristles = 2, part = 'all'}: PaintOptions = {},
): Generator<number, void, void> {
  const {box, view, lights, seed, river} = painting;
  const {horizonY} = view;
  const skyHeight = horizonY - box.y0;
  let random = randomFrom(seed);
  const brush = new Brush(surface, {
    random,
    bristleRandom: randomFrom(seed ^ 0x5bd1e995),
    bristles,
  });
  const swirl = noiseFrom(seed ^ 1);
  const patch = noiseFrom(seed ^ 2);
  const palette = paletteFor(painting.sunAltitude, painting.rising);
  const daylight = clamp((painting.sunAltitude + 8) / 12);
  // Moonlight lifts a night; without a Moon it is a shade deeper.
  const nightLift = (0.035 * painting.moonlight - 0.018) * (1 - daylight);

  // ---- the wind: worked out once, then every stroke follows it ----
  const left = box.x0 - AROUND;
  const top = box.y0 - AROUND;
  const columns = Math.ceil((box.x1 - box.x0 + AROUND * 2) / CELL) + 1;
  const rows = Math.ceil((skyHeight + AROUND * 2) / CELL) + 1;
  const windX = new Float32Array(columns * rows);
  const windY = new Float32Array(columns * rows);
  const milk = new Float32Array(columns * rows);
  const glow = new Float32Array(columns * rows);
  const phase = swirl(3, 7) * 6;
  for (let j = 0; j < rows; j++) {
    const y = top + j * CELL;
    const v = (y - box.y0) / skyHeight;
    const calm = 1 - smooth(0.7, 1, v) * 0.85;
    for (let i = 0; i < columns; i++) {
      const x = left + i * CELL;
      const u = (x - box.x0) / 508;
      const k = j * columns + i;
      const angle =
        Math.sin(u * 5.2 + v * 3.1 + phase) * 0.75 * (1 - 0.65 * v) +
        (swirl(x / 92 + 40, y / 92 + 40) - 0.5) * 3.4 * calm;
      let vx = Math.cos(angle);
      let vy = Math.sin(angle);
      // The Milky Way runs through the paint like a river.
      let strongest = 0;
      let rx = 0;
      let ry = 0;
      for (const reach of river) {
        const dx = reach.x1 - reach.x0;
        const dy = reach.y1 - reach.y0;
        const l2 = dx * dx + dy * dy || 1;
        const t = clamp(((x - reach.x0) * dx + (y - reach.y0) * dy) / l2);
        const ox = x - reach.x0 - dx * t;
        const oy = y - reach.y0 - dy * t;
        const d2 = (ox * ox + oy * oy) / (reach.width * reach.width);
        if (d2 > 5) continue;
        const strength = Math.exp(-d2) * reach.strength;
        if (strength > strongest) {
          strongest = strength;
          const m = Math.sqrt(l2);
          rx = dx / m;
          ry = dy / m;
        }
      }
      milk[k] = strongest;
      if (strongest > 0.15) {
        const pull = smooth(0.15, 0.7, strongest) * 0.85;
        const same = rx * vx + ry * vy < 0 ? -1 : 1;
        vx = vx * (1 - pull) + rx * same * pull;
        vy = vy * (1 - pull) + ry * same * pull;
      }
      let brightest = 0;
      for (const light of lights) {
        const dx = x - light.x;
        const dy = y - light.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        const near = light.halo * 1.7;
        if (d < near) brightest = Math.max(brightest, (1 - d / near) ** 1.5);
        const far = light.halo * 1.5;
        if (d > far * 1.6 || d < 0.01) continue;
        const pull = Math.exp(-((d / far) ** 4) * 1.1);
        vx = vx * (1 - pull) + (-dy / d) * light.spin * pull;
        vy = vy * (1 - pull) + (dx / d) * light.spin * pull;
      }
      glow[k] = brightest;
      const m = Math.sqrt(vx * vx + vy * vy) || 1;
      windX[k] = vx / m;
      windY[k] = vy / m;
    }
    if (j % 12 === 11) yield 0;
  }
  const cell = (x: number, y: number) =>
    clamp(Math.round((y - top) / CELL), 0, rows - 1) * columns +
    clamp(Math.round((x - left) / CELL), 0, columns - 1);

  // ---- one pull of the brush along the wind ----
  const path = new Float64Array(64);
  const STEP = 4;
  const pull = (x: number, y: number, length: number) => {
    const each = Math.min(15, Math.ceil(length / 2 / STEP));
    path[each * 2] = x;
    path[each * 2 + 1] = y;
    for (let direction = -1; direction <= 1; direction += 2) {
      let px = x;
      let py = y;
      for (let s = 1; s <= each; s++) {
        const u = clamp((px - left) / CELL, 0, columns - 1.001);
        const v = clamp((py - top) / CELL, 0, rows - 1.001);
        const i = u | 0;
        const j = v | 0;
        const a = u - i;
        const b = v - j;
        const k = j * columns + i;
        const at = (field: Float32Array) =>
          (field[k] * (1 - a) + field[k + 1] * a) * (1 - b) +
          (field[k + columns] * (1 - a) + field[k + columns + 1] * a) * b;
        const wx = at(windX);
        const wy = at(windY);
        const m = Math.sqrt(wx * wx + wy * wy) || 1;
        px += (wx / m) * STEP * direction;
        py += (wy / m) * STEP * direction;
        const q = (each + s * direction) * 2;
        path[q] = px;
        path[q + 1] = py;
      }
    }
    return (each * 2 + 1) * 2;
  };

  // ---- the colour of the sky at a point, never twice quite the same ----
  const warmSide = smooth(-19, -7, painting.sunAltitude) * (1 - daylight * 0.8);
  const skyColour = (x: number, y: number, brighter: number): Colour => {
    const v = clamp((horizonY - y) / skyHeight);
    // Twilight glows on the side where the Sun is; away from it the warm
    // band is thin.
    const bearing =
      painting.sunBearing - (Math.atan2(x - view.cx, view.unit) * 180) / Math.PI;
    const away = (1 - Math.cos((bearing * Math.PI) / 180)) / 2;
    const height = v + warmSide * away * 0.2;
    const k = cell(x, y);
    let c = mix(
      atHeight(palette.sky, height),
      atHeight(palette.second, height),
      clamp(
        smooth(0.35, 0.75, patch(x / 38 + 9, y / 26 + 9)) * 0.7 +
          (random() - 0.5) * 0.5,
      ),
    );
    if (milk[k] > 0.1) {
      c = mix(
        c,
        random() < 0.3 ? CREAM : PALE,
        smooth(0.1, 0.95, milk[k]) * (0.34 + 0.3 * random()),
      );
    }
    if (glow[k] > 0.01) c = mix(c, random() < 0.5 ? PALE : ICE, glow[k] * 0.55);
    return [
      clamp(c[0] + (random() - 0.5) * 0.075 + brighter + nightLift),
      c[1] + (random() - 0.5) * 0.018,
      c[2] + (random() - 0.5) * 0.02,
    ];
  };

  if (part !== 'land') yield* paintSky();
  if (part !== 'sky') {
    random = brush.random = randomFrom(seed ^ 0x2545f491);
    brush.bristleRandom = randomFrom(seed ^ 0x1b873593);
    const share = part === 'all' ? SKY_SHARE : 0;
    yield* paintLand({
      brush,
      painting,
      palette,
      skyColour,
      share,
      part: 0.98 - share,
    });
    brush.random = randomFrom(seed ^ 0x3c6ef372);
    paintPeople({brush, painting, palette});
  }
  yield 1;

  /** Broken rings of short strokes, the way he painted stars. */
  function paintHalo(light: Light) {
    const {x, y, core, halo, spin} = light;
    const gap = clamp(halo * 0.13, 1.6, 6.2);
    // Around a crescent the rings are pale and stand off a little, so the
    // only yellow is the crescent itself.
    const crescent =
      light.kind === 'moon' ? 1 - smooth(0.3, 0.75, painting.moon!.fraction) : 0;
    const inner = core * (1.05 + 0.22 * crescent);
    for (let radius = halo; radius > inner; radius -= gap) {
      const t = (radius - core) / (halo - core);
      const segment = clamp(radius * 0.8, 3, 21);
      const count = Math.max(
        4,
        Math.round((2 * Math.PI * radius) / (segment * 1.12)),
      );
      const offset = random() * 7;
      for (let i = 0; i < count; i++) {
        if (random() < 0.1 + 0.42 * t) continue;
        const start = offset + (i / count) * Math.PI * 2;
        const span = (segment / radius) * (0.7 + 0.5 * random());
        const r = radius + (random() - 0.5) * gap * 0.7;
        const arc: number[] = [];
        for (let j = 0; j < 6; j++) {
          const a = start + (span * j * spin) / 5;
          arc.push(x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
        let c =
          t < 0.28
            ? mix(YELLOW, CREAM, random() * 0.7)
            : t < 0.6
              ? mix(
                  mix(PALE, YELLOW, 0.55 * light.warmth),
                  CREAM,
                  random() * 0.5,
                )
              : mix(PALE, ICE, random());
        if (light.name === 'Mars') c = mix(c, EMBER, 0.45);
        if (crescent) c = mix(c, mix(PALE, CREAM, 0.35 * random()), 0.85 * crescent);
        brush.stroke(
          arc,
          gap * (0.62 + 0.4 * random()),
          lighten(c, (random() - 0.5) * 0.05),
          {alpha: 1 - 0.35 * t, loose: Math.min(1, bristles)},
        );
      }
    }
  }

  function paintCore({x, y, core, name, kind}: Light) {
    const c =
      name === 'Mars'
        ? ROSE
        : kind === 'sun'
          ? YELLOW
          : mix(CREAM, YELLOW, 0.25);
    brush.dab(x, y, core * 1.12, mix(c, GOLD, 0.3), kind === 'sun' ? 0.05 : 0.14);
    if (kind === 'sun') {
      dapple(x, y, core, () => true, YELLOW, CREAM);
      return;
    }
    brush.dab(x - core * 0.08, y - core * 0.1, core * 0.82, c);
    brush.dab(x - core * 0.18, y - core * 0.2, core * 0.42, WHITE);
  }

  /** Short curved touches that fill a disc. */
  function dapple(
    x: number,
    y: number,
    radius: number,
    lit: (x: number, y: number) => boolean,
    from: Colour,
    to: Colour,
  ) {
    for (let i = 0; i < radius * 6.5; i++) {
      const a = random() * Math.PI * 2;
      const q = Math.sqrt(random()) * radius * 0.92;
      const px = x + Math.cos(a) * q;
      const py = y + Math.sin(a) * q;
      const turn = a + Math.PI / 2;
      const s = 2 + 2.4 * random();
      const touch: number[] = [];
      let inside = true;
      for (let j = -1; j <= 1; j++) {
        const tx = px + Math.cos(turn) * s * j;
        const ty = py + Math.sin(turn) * s * j;
        inside &&= lit(tx, ty);
        touch.push(tx, ty);
      }
      const c = mix(
        random() < 0.5 ? from : to,
        random() < 0.3 ? GOLD : WHITE,
        random() * 0.6,
      );
      if (inside) brush.stroke(touch, 2.1, c, {relief: 0.05, loose: 0});
    }
  }

  function paintMoon({x, y, core}: Light) {
    const {fraction, limb} = painting.moon!;
    const cos = Math.cos(limb);
    const sin = Math.sin(limb);
    // The dark part is the sky it hangs in with a little light in it, in
    // rounds that follow the edge, the way he painted his own crescent.
    const dark = (px: number, py: number) =>
      mix(skyColour(px, py, 0.02), CREAM, 0.16 + 0.14 * random());
    brush.dab(x, y, core * 1.02, mix(skyColour(x, y, 0), CREAM, 0.18), 0.03);
    for (let r = core * 0.94; r > 1; r -= 2.3) {
      const count = Math.max(3, Math.round((r * 6.3) / 8.5));
      const offset = random() * 7;
      for (let i = 0; i < count; i++) {
        const start = offset + (i / count) * Math.PI * 2;
        const span = (8.6 / r) * (0.8 + 0.4 * random());
        const arc: number[] = [];
        for (let j = 0; j < 5; j++) {
          const a = start + (span * j) / 4;
          arc.push(x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
        brush.stroke(arc, 2.7, dark(arc[4], arc[5]), {relief: 0.03, loose: 0});
      }
    }
    const k = moonEdge(fraction);
    brush.shape(
      moonShape(painting.moon!, core),
      mix(YELLOW, CREAM, 0.1 + 0.6 * daylight),
    );
    const lit = (px: number, py: number) => {
      const dx = (px - x) / core;
      const dy = (py - y) / core;
      const u = dx * cos + dy * sin;
      const v = -dx * sin + dy * cos;
      if (Math.abs(v) > 0.95) return false;
      const w = Math.sqrt(1 - v * v);
      return u < w * 0.95 && u > k * w + 0.04;
    };
    dapple(x, y, core, lit, mix(YELLOW, CREAM, 0.6 * daylight), CREAM);
  }

  function* paintSky(): Generator<number, void, void> {
    // ---- three layers of sky: broad, middle, fine ----
    // Under them the plain colours of the hour, so a gap between two strokes
    // never shows a spot of the wrong one.
    const bands = 18;
    const bandHeight = (horizonY + 14 - box.y0) / bands;
    for (let i = 0; i < bands; i++) {
      const top = box.y0 - 4 + i * bandHeight;
      brush.shape(
        [box.x0 - 4, top, box.x1 + 4, top, box.x1 + 4, top + bandHeight + 1, box.x0 - 4, top + bandHeight + 1],
        atHeight(palette.sky, clamp((horizonY - top - bandHeight / 2) / skyHeight)),
      );
    }
    const layers = [
      {gap: 12, width: 11, length: 46, brighter: -0.03, keep: 1, relief: 0.045},
      {gap: 8.5, width: 6, length: 34, brighter: 0, keep: 1, relief: 0.06},
      {gap: 8, width: 3.4, length: 24, brighter: 0.045, keep: 0.62, relief: 0.07},
    ];
    let share = 0.02;
    for (const [index, layer] of layers.entries()) {
      const spots: number[] = [];
      for (let y = box.y0 - 6; y < horizonY + 8; y += layer.gap * 0.62) {
        for (let x = box.x0 - 8; x < box.x1 + 8; x += layer.gap) {
          spots.push(
            x + (random() - 0.5) * layer.gap,
            y + (random() - 0.5) * layer.gap,
          );
        }
      }
      const total = spots.length / 2;
      for (let i = total - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        const x = spots[i * 2];
        const y = spots[i * 2 + 1];
        spots[i * 2] = spots[j * 2];
        spots[i * 2 + 1] = spots[j * 2 + 1];
        spots[j * 2] = x;
        spots[j * 2 + 1] = y;
      }
      const part = [0.18, 0.32, 0.2][index];
      for (let i = 0; i < total; i++) {
        if (layer.keep < 1 && random() > layer.keep) continue;
        const x = spots[i * 2];
        const y = spots[i * 2 + 1];
        const length = pull(x, y, layer.length * (0.7 + 0.6 * random()));
        brush.stroke(
          path,
          layer.width * (0.75 + 0.5 * random()),
          skyColour(x, y, layer.brighter),
          {relief: layer.relief, length},
        );
        if (i % 24 === 23) yield share + (part * i) / total;
      }
      share += part;
    }

    // ---- small stars: single touches ----
    for (const [i, star] of painting.stars.entries()) {
      const k = clamp((5.8 - star.mag) / 2.7);
      brush.dab(
        star.x,
        star.y,
        0.55 + 1.25 * k,
        mix(CREAM, WHITE, random()),
        0.35,
        (0.55 + 0.45 * k) * (1 - 0.35 * daylight),
      );
      if (i % 60 === 59) yield share;
    }

    // ---- constellations: a thin line of light, drawn by hand ----
    for (const [x0, y0, x1, y1] of painting.lines) {
      const length = Math.hypot(x1 - x0, y1 - y0) || 1;
      const bow = (random() - 0.5) * Math.min(2.2, length * 0.03);
      const thread: number[] = [];
      for (let i = 0; i <= 4; i++) {
        const t = i / 4;
        const o = Math.sin(t * Math.PI) * bow;
        thread.push(
          x0 + (x1 - x0) * t - ((y1 - y0) / length) * o,
          y0 + (y1 - y0) * t + ((x1 - x0) / length) * o,
        );
      }
      brush.thread(thread, CREAM, 0.62, 0.58 - 0.18 * daylight);
    }
    yield (share += 0.03);

    // ---- the lights: every halo first, small ones underneath, then the
    // lights themselves, so no ring ever crosses a star or the Moon ----
    const byHalo = [...lights].sort((a, b) => a.halo - b.halo);
    for (const [i, light] of byHalo.entries()) {
      paintHalo(light);
      yield share + (0.1 * (i + 1)) / byHalo.length;
    }
    for (const light of byHalo) {
      if (light.kind === 'moon' && painting.moon) paintMoon(light);
      else paintCore(light);
    }
  }
}
