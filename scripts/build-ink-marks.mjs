/**
 * Writes app/styles/ink-marks.css: the brush marks the shop's pages use
 * (underlines, an arrow, a tick, a circle), each as the outline of one brush
 * stroke. Every mark comes three times with small differences, so that it can
 * tremble while it is pointed at. Same numbers in, same file out.
 *
 *   node scripts/build-ink-marks.mjs
 */
import {writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const OUT = process.argv[2] ?? path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../app/styles/ink-marks.css',
);
const INK = '#15130F';
const PAPER = '#F5F0E8';

/** Small, repeatable noise. */
function noise(seed) {
  let state = seed * 7919 + 17;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647 - 0.5;
  };
}

/** A smooth line through the points, as `steps` points. */
function curve(points, steps) {
  const at = (i) => points[Math.min(points.length - 1, Math.max(0, i))];
  return Array.from({length: steps + 1}, (_, n) => {
    const t = (n / steps) * (points.length - 1);
    const i = Math.min(points.length - 2, Math.floor(t));
    const f = t - i;
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    return [0, 1].map(
      (k) =>
        0.5 *
        (2 * b[k] +
          (c[k] - a[k]) * f +
          (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f +
          (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f),
    );
  });
}

/**
 * One stroke's outline. `width` gives the brush's half width from 0 (start)
 * to 1 (end); `rough` shakes its edges, `sway` its whole line.
 */
function stroke({points, rough = 0.35, seed, steps = 34, sway = 0.5, width}) {
  const random = noise(seed);
  const middle = curve(points, steps).map(([x, y]) => [x + random() * sway, y + random() * sway]);
  const left = [];
  const right = [];
  middle.forEach(([x, y], i) => {
    const a = middle[Math.max(0, i - 1)];
    const b = middle[Math.min(steps, i + 1)];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / length;
    const ny = (b[0] - a[0]) / length;
    const half = Math.max(0.15, width(i / steps));
    const one = half + random() * rough;
    const two = half + random() * rough;
    left.push([x + nx * one, y + ny * one]);
    right.unshift([x - nx * two, y - ny * two]);
  });
  const number = (value) => String(Math.round(value * 10) / 10);
  const [first, ...rest] = [...left, ...right];
  return `M${first.map(number).join(' ')}L${rest.map((p) => p.map(number).join(' ')).join(' ')}Z`;
}

/** Lands heavy, runs even, lifts off thin. */
const swell = (most, least = 0.4) => (t) =>
  least + (most - least) * Math.min(1, t * 9) * (1 - 0.62 * t ** 1.6) * (t > 0.94 ? (1 - t) / 0.06 : 1);

const MARKS = {
  // One stroke that rises at the end.
  'line-a': {
    box: [300, 14], stretch: true,
    strokes: [{points: [[2, 8], [60, 6.4], [140, 8.6], [220, 7.2], [297, 3.6]], width: swell(3.3), steps: 40}],
  },
  // Two strokes, there and back.
  'line-b': {
    box: [300, 14], stretch: true,
    strokes: [
      {points: [[3, 5.4], [90, 3.6], [190, 5], [296, 3.4]], width: swell(2.3), steps: 34},
      {points: [[262, 9.6], [180, 10.4], [110, 9.4], [48, 11]], width: swell(1.6), steps: 24},
    ],
  },
  // A loose wave.
  'line-c': {
    box: [300, 14], stretch: true,
    strokes: [{points: [[2, 9], [44, 5], [92, 9.4], [146, 5.2], [198, 9.2], [250, 5.4], [297, 7.6]], width: swell(2.5), steps: 44}],
  },
  arrow: {
    box: [44, 24],
    strokes: [
      {points: [[2, 13], [12, 11.4], [26, 12.6], [41, 11.8]], width: swell(2.3, 0.7), steps: 18, sway: 0.4, rough: 0.3},
      {points: [[30.5, 3], [35, 8.4], [42, 11.9], [35, 16], [29.5, 21.6]], width: (t) => 0.7 + 1.5 * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.08)), steps: 18, sway: 0.4, rough: 0.3},
    ],
  },
  tick: {
    box: [40, 34],
    strokes: [{points: [[3, 18.5], [8, 22], [13.5, 29.5], [21, 17], [37.5, 3]], width: (t) => 0.7 + 2.3 * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.1)) * (1 - t * 0.55), steps: 24, sway: 0.3, rough: 0.3}],
  },
  // Once round and a little more, open at the top right.
  circle: {
    box: [120, 52], stretch: true,
    strokes: [{points: [[74, 3.6], [40, 4.4], [9, 14], [4, 29], [24, 43.5], [62, 48], [99, 42], [115.5, 27], [106, 11], [80, 4.8], [58, 6.6]], width: swell(1.7, 0.5), steps: 56, sway: 0.5, rough: 0.25}],
  },
};

const image = (mark, seed, fill) => {
  const {box, strokes, stretch} = MARKS[mark];
  const d = strokes.map((one, i) => stroke({...one, seed: seed * 31 + i * 7 + mark.length})).join('');
  return `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${box.join(' ')}'${stretch ? " preserveAspectRatio='none'" : ''}><path d='${d}' fill='${fill}'/></svg>`,
  ).replace(/%20/g, ' ').replace(/%3D/g, '=').replace(/%2F/g, '/').replace(/%3A/g, ':').replace(/'/g, '%27')}")`;
};

const lines = [];
for (const mark of Object.keys(MARKS))
  for (const seed of [1, 2, 3])
    lines.push(`  --ink-${mark}-${seed}: ${image(mark, seed, INK)};`);
// On the shop's dark wall the brush is dipped in paper white.
lines.push(`  --ink-line-paper: ${image('line-a', 1, PAPER)};`);

writeFileSync(
  OUT,
  `/* Written by scripts/build-ink-marks.mjs: change the marks there. */\nhtml[data-look='shop'] {\n${lines.join('\n')}\n}\n`,
);
process.stdout.write(`${OUT}: ${lines.length} marks\n`);
