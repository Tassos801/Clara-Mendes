/**
 * The outline of a picture, as a brush would draw it: the picture's dark
 * contours and colour borders become a few hundred strokes at most, each a
 * line of points with the brush's width at every point.
 *
 * It runs on a small copy of the picture the page is already showing, so a
 * new artwork needs no file of its own. No DOM in here: the page passes
 * pixels in (app/lib/ink/picture.ts) and so do the tests.
 */

/** x, y and the brush's radius at that point, all in the small copy's pixels. */
export type InkPoint = [x: number, y: number, radius: number];
export type InkStroke = InkPoint[];

export type InkTraceOptions = {
  /** The most strokes to keep, the strongest first. */
  strokes?: number;
  /** The part of the picture the ink may cover before thinning. */
  cover?: number;
  /** Lines shorter than this many pixels are specks, not strokes. */
  shortest?: number;
};

const STROKES = 170;

/** The longest side of the copy that is traced. */
export const INK_TRACE_SIZE = 420;

/** A drawing whose lines are shorter than this on average is confetti. */
const BUSY = 46;

/**
 * Work that can be put down between two steps, so that a slow phone goes on
 * scrolling while a picture is being traced.
 */
type Tracing<Result> = Generator<undefined, Result, undefined>;

/** All of it at once. */
export function traceInk(...picture: Parameters<typeof inkTracing>): InkStroke[] {
  const tracing = inkTracing(...picture);
  let step = tracing.next();
  while (!step.done) step = tracing.next();
  return step.value;
}

/**
 * Traces with a fine brush. A picture full of small touches (leaves, dots,
 * broken paint) falls apart into specks that way, so there the large shapes
 * are looked for first, through half-closed eyes, and drawn boldly; the fine
 * lines come after them, thinner, where there is still room.
 */
export function* inkTracing(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  options: InkTraceOptions = {},
): Tracing<InkStroke[]> {
  const fine = yield* traceAt(rgba, width, height, 1, options);
  if (averageLength(fine) >= BUSY) return fine;
  const bold = yield* traceAt(rgba, width, height, 2, options);
  // Nothing large to see (a wallpaper of small flowers): the specks are it.
  if (bold.length < 8 && fine.length >= 8) return fine;
  const taken = near(bold, width, height);
  const details = fine
    .filter((stroke) => {
      const on = stroke.filter(([x, y]) => taken[Math.round(y) * width + Math.round(x)]);
      return on.length < stroke.length * 0.4;
    })
    .map((stroke) => stroke.map(([x, y, radius]): InkPoint => [x, y, radius * 0.68]));
  return [...bold, ...details].slice(0, options.strokes ?? STROKES);
}

/** The pixels within a few steps of the strokes. */
function near(strokes: InkStroke[], width: number, height: number) {
  const taken = new Uint8Array(width * height);
  const reach = 5;
  for (const stroke of strokes)
    for (const [x, y] of stroke)
      for (let dy = -reach; dy <= reach; dy += 1)
        for (let dx = -reach; dx <= reach; dx += 1) {
          const column = Math.round(x) + dx;
          const row = Math.round(y) + dy;
          if (column >= 0 && column < width && row >= 0 && row < height)
            taken[row * width + column] = 1;
        }
  return taken;
}

function averageLength(strokes: InkStroke[]) {
  if (!strokes.length) return 0;
  return (strokes.reduce((sum, stroke) => sum + stroke.length, 0) * POINT_EVERY) / strokes.length;
}

/** One point of a stroke for this many pixels of the line. */
const POINT_EVERY = 3;

function* traceAt(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  softness: 1 | 2,
  {strokes = STROKES, cover = 0.1, shortest = 13}: InkTraceOptions,
): Tracing<InkStroke[]> {
  const ink = yield* contours(rgba, width, height, softness);
  yield;
  const mask = inkMask(ink, width, height, cover);
  const radius = distances(mask, width, height);
  yield;
  yield* thin(mask, width);
  yield;
  // A line along the very edge is where the picture ends, not part of it.
  const edge = 5;
  const inside = (at: number) => {
    const x = at % width;
    const y = (at / width) | 0;
    return x >= edge && x < width - edge && y >= edge && y < height - edge;
  };
  return follow(mask, width, height)
    .filter((line) => line.length >= shortest * softness && line.some(inside))
    .map((line) => {
      let strength = 0;
      for (const at of line) strength += ink[at];
      return {line, weight: Math.sqrt(line.length) * strength};
    })
    .sort((a, b) => b.weight - a.weight)
    .slice(0, strokes)
    .map(({line}) => brush(line, radius, width));
}

/** How much darker, or how differently coloured, each pixel is than what is round it. */
function* contours(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  softness: number,
): Tracing<Float32Array> {
  const size = width * height;
  const light = new Float32Array(size);
  const warm = new Float32Array(size);
  const blue = new Float32Array(size);
  for (let i = 0, p = 0; i < size; i += 1, p += 4) {
    const r = rgba[p];
    const g = rgba[p + 1];
    const b = rgba[p + 2];
    light[i] = 0.3 * r + 0.59 * g + 0.11 * b;
    warm[i] = r - g;
    blue[i] = (r + g) / 2 - b;
  }
  const ink = new Float32Array(size);
  const add = (plane: Float32Array, share: number, bothSides: boolean) => {
    const near = blur(plane, width, height, softness === 1 ? 1 : 3);
    const far = blur(near, width, height, softness === 1 ? 3 : 5);
    for (let i = 0; i < size; i += 1) {
      const dip = far[i] - near[i];
      const value = share * (bothSides ? Math.abs(dip) : dip);
      if (value > ink[i]) ink[i] = value;
    }
  };
  yield;
  add(light, 1, false);
  yield;
  add(warm, 0.45, true);
  yield;
  add(blue, 0.35, true);
  yield;
  return quietened(ink, width, height);
}

/**
 * A line counts for more on a calm ground than among a hundred others: so a
 * patterned blanket does not use up the ink its sofa's outline needs.
 */
function quietened(ink: Float32Array, width: number, height: number) {
  const round = blur(ink, width, height, Math.round(Math.max(width, height) / 22));
  let mean = 0;
  for (const value of ink) mean += value;
  mean /= ink.length;
  return ink.map((value, i) => (value * 2 * mean) / (mean + round[i]));
}

/** Two passes of a box, close enough to a soft blur and fast. */
function blur(from: Float32Array, width: number, height: number, reach: number) {
  let plane = from;
  for (let pass = 0; pass < 2; pass += 1) {
    plane = boxRows(plane, width, height, reach);
    plane = boxColumns(plane, width, height, reach);
  }
  return plane;
}

/** Each pixel becomes the mean of its row's `reach` neighbours on both sides. */
function boxRows(from: Float32Array, width: number, height: number, reach: number) {
  const to = new Float32Array(from.length);
  const span = reach * 2 + 1;
  const last = width - 1;
  // Only near the ends does a neighbour have to be made up.
  const calm = Math.max(reach, last - reach);
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    let sum = 0;
    for (let x = -reach; x <= reach; x += 1) sum += from[row + Math.min(last, Math.max(0, x))];
    let x = 0;
    for (; x < reach; x += 1) {
      to[row + x] = sum / span;
      sum += from[row + Math.min(last, x + reach + 1)] - from[row];
    }
    for (; x < calm; x += 1) {
      to[row + x] = sum / span;
      sum += from[row + x + reach + 1] - from[row + x - reach];
    }
    for (; x < width; x += 1) {
      to[row + x] = sum / span;
      sum += from[row + last] - from[row + Math.max(0, x - reach)];
    }
  }
  return to;
}

/** The same down the columns, all of them side by side: memory is read in order. */
function boxColumns(from: Float32Array, width: number, height: number, reach: number) {
  const to = new Float32Array(from.length);
  const span = reach * 2 + 1;
  const sums = new Float64Array(width);
  const rowAt = (y: number) => Math.min(height - 1, Math.max(0, y)) * width;
  for (let y = -reach; y <= reach; y += 1) {
    const row = rowAt(y);
    for (let x = 0; x < width; x += 1) sums[x] += from[row + x];
  }
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    const next = rowAt(y + reach + 1);
    const gone = rowAt(y - reach);
    for (let x = 0; x < width; x += 1) {
      to[row + x] = sums[x] / span;
      sums[x] += from[next + x] - from[gone + x];
    }
  }
  return to;
}

/**
 * The strongest `cover` of the picture, and the weaker pixels that touch it.
 * A plain picture (a wall, a sky) keeps fewer: below `faintest` is paper.
 */
function inkMask(ink: Float32Array, width: number, height: number, cover: number) {
  const faintest = 3.2;
  const bins = new Uint32Array(512);
  // Judged by the middle: some pictures stand in a white margin, whose edge
  // would otherwise take all the ink.
  const [side, top] = [Math.round(width * 0.13), Math.round(height * 0.13)];
  let left = 0;
  for (let y = top; y < height - top; y += 1)
    for (let x = side; x < width - side; x += 1) {
      bins[Math.min(511, Math.max(0, (ink[y * width + x] * 8) | 0))] += 1;
      left += cover;
    }
  let bin = 511;
  while (bin > 0 && left > 0) left -= bins[bin--];
  const strong = Math.max(faintest, bin / 8);
  const weak = Math.max(faintest * 0.7, strong * 0.55);
  const mask = new Uint8Array(ink.length);
  const queue: number[] = [];
  for (let y = 1; y < height - 1; y += 1)
    for (let x = 1; x < width - 1; x += 1) {
      const at = y * width + x;
      if (ink[at] >= strong) {
        mask[at] = 1;
        queue.push(at);
      }
    }
  const round = neighbours(width);
  while (queue.length) {
    const at = queue.pop()!;
    for (const step of round) {
      const next = at + step;
      if (mask[next] || ink[next] < weak) continue;
      const x = next % width;
      if (x < 1 || x > width - 2 || next < width || next >= ink.length - width) continue;
      mask[next] = 1;
      queue.push(next);
    }
  }
  return mask;
}

/** Clockwise from the pixel above. */
const neighbours = (width: number) => [
  -width, 1 - width, 1, width + 1, width, width - 1, -1, -width - 1,
];

/** Each ink pixel's distance to the paper: half the brush's width there. */
function distances(mask: Uint8Array, width: number, height: number) {
  const far = new Float32Array(mask.length);
  const slant = Math.SQRT2;
  for (let i = 0; i < mask.length; i += 1) far[i] = mask[i] ? 99 : 0;
  for (let y = 1; y < height - 1; y += 1)
    for (let x = 1; x < width - 1; x += 1) {
      const at = y * width + x;
      if (!mask[at]) continue;
      far[at] = Math.min(
        far[at], far[at - 1] + 1, far[at - width] + 1,
        far[at - width - 1] + slant, far[at - width + 1] + slant,
      );
    }
  for (let y = height - 2; y > 0; y -= 1)
    for (let x = width - 2; x > 0; x -= 1) {
      const at = y * width + x;
      if (!mask[at]) continue;
      far[at] = Math.min(
        far[at], far[at + 1] + 1, far[at + width] + 1,
        far[at + width + 1] + slant, far[at + width - 1] + slant,
      );
    }
  return far;
}

/** Zhang and Suen's thinning: peels the ink down to its middle line. */
function* thin(mask: Uint8Array, width: number): Tracing<void> {
  // What is still ink stands at the front of the list, in the picture's order.
  const ink = new Uint32Array(mask.length);
  const gone = new Uint32Array(mask.length);
  let left = 0;
  for (let i = 0; i < mask.length; i += 1) if (mask[i]) ink[left++] = i;
  for (let turn = 0; turn < 40; turn += 1) {
    let peeled = 0;
    for (const second of [false, true]) {
      let out = 0;
      for (let n = 0; n < left; n += 1) {
        const at = ink[n];
        // Clockwise from the pixel above.
        const a = mask[at - width];
        const b = mask[at - width + 1];
        const c = mask[at + 1];
        const d = mask[at + width + 1];
        const e = mask[at + width];
        const f = mask[at + width - 1];
        const g = mask[at - 1];
        const h = mask[at - width - 1];
        const count = a + b + c + d + e + f + g + h;
        if (count < 2 || count > 6) continue;
        const changes =
          (b & ~a) + (c & ~b) + (d & ~c) + (e & ~d) + (f & ~e) + (g & ~f) + (h & ~g) + (a & ~h);
        if (changes !== 1) continue;
        if (second ? a && g && (c || e) : c && e && (a || g)) continue;
        gone[out++] = at;
      }
      if (!out) continue;
      for (let n = 0; n < out; n += 1) mask[gone[n]] = 0;
      peeled += out;
      let kept = 0;
      for (let n = 0; n < left; n += 1) if (mask[ink[n]]) ink[kept++] = ink[n];
      left = kept;
    }
    if (!peeled) break;
    yield;
  }
}

/**
 * Walks the thin lines pixel by pixel, first from their ends and then round
 * the closed ones, and goes straight on where lines cross.
 */
function follow(mask: Uint8Array, width: number, height: number) {
  const round = neighbours(width);
  const walked = new Uint8Array(mask.length);
  const lines: number[][] = [];
  const degree = (at: number) => {
    let count = 0;
    for (const step of round) count += mask[at + step];
    return count;
  };
  const walk = (start: number) => {
    const line = [start];
    walked[start] = 1;
    for (;;) {
      const at = line[line.length - 1];
      const back = line[Math.max(0, line.length - 7)];
      const dx = (at % width) - (back % width);
      const dy = ((at / width) | 0) - ((back / width) | 0);
      let best = -1;
      let bestScore = -Infinity;
      for (const step of round) {
        const next = at + step;
        if (!mask[next] || walked[next]) continue;
        const nx = (next % width) - (at % width);
        const ny = ((next / width) | 0) - ((at / width) | 0);
        const score =
          (nx * dx + ny * dy) / Math.hypot(nx, ny) / (Math.hypot(dx, dy) || 1);
        if (score > bestScore) {
          best = next;
          bestScore = score;
        }
      }
      // A sharp turn at a crossing is another line's business.
      if (best < 0 || (line.length > 6 && bestScore < -0.2)) return line;
      walked[best] = 1;
      line.push(best);
    }
  };
  for (const ends of [true, false])
    for (let y = 1; y < height - 1; y += 1)
      for (let x = 1; x < width - 1; x += 1) {
        const at = y * width + x;
        if (!mask[at] || walked[at] || (ends && degree(at) !== 1)) continue;
        lines.push(walk(at));
      }
  return lines;
}

/** Pixels into a stroke: the steps smoothed away, thick and thin eased, thin ends. */
function brush(line: number[], radius: Float32Array, width: number): InkStroke {
  let points: InkStroke = line.map((at) => [at % width, (at / width) | 0, radius[at]]);
  for (let pass = 0; pass < 3; pass += 1)
    points = points.map((point, i) => {
      const a = points[Math.max(0, i - 2)];
      const b = points[Math.max(0, i - 1)];
      const c = points[Math.min(points.length - 1, i + 1)];
      const d = points[Math.min(points.length - 1, i + 2)];
      return [0, 1, 2].map(
        (n) => (a[n] + 2 * b[n] + 3 * point[n] + 2 * c[n] + d[n]) / 9,
      ) as InkPoint;
    });
  const kept = points.filter((_, i) => i % POINT_EVERY === 0 || i === points.length - 1);
  const last = kept.length - 1;
  return kept.map(([x, y, r], i) => {
    const end = Math.min(1, 0.3 + Math.min(i, last - i) / 3.5);
    return [x, y, Math.min(2.6, Math.max(0.45, r * 0.72)) * end];
  });
}
