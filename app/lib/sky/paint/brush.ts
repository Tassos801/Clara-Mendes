/**
 * One loaded brush pulled along a path, drawn on any surface: the canvas on
 * the page, the print PDF, or an SVG for our own pictures. A stroke is a
 * tapered ribbon with a few bristle lines over it, lighter on one side and
 * darker on the other, which reads as the ridge a thick brush leaves.
 */
import {lighten, rgb, type Colour} from './colour.ts';
import {clamp, type Random} from './random.ts';

/** Flat [x0, y0, x1, y1, …] in sheet points, y downwards. */
export type Path = ArrayLike<number>;

export interface Surface {
  /** Fill a closed shape. `colour` is 0xRRGGBB. */
  fill(path: Path, length: number, colour: number, alpha: number): void;
  /** Stroke an open line with round ends. */
  line(
    path: Path,
    length: number,
    colour: number,
    width: number,
    alpha: number,
  ): void;
}

/** Bristle lines need their own chance, so skipping them moves no stroke. */
export type BrushOptions = {
  random: Random;
  bristleRandom: Random;
  /** Loose bristle lines per stroke besides the ridge and the groove. */
  bristles: 0 | 1 | 2;
};

const MAX_POINTS = 64;

export class Brush {
  surface: Surface;
  random: Random;
  bristleRandom: Random;
  bristles: number;
  /** Shapes laid down so far. */
  count = 0;
  private outline = new Float64Array(MAX_POINTS * 4);
  private normals = new Float64Array(MAX_POINTS * 2);
  private ridge = new Float64Array(MAX_POINTS * 2);

  constructor(surface: Surface, options: BrushOptions) {
    this.surface = surface;
    this.random = options.random;
    this.bristleRandom = options.bristleRandom;
    this.bristles = options.bristles;
  }

  shape(path: number[], colour: Colour, alpha = 1) {
    this.count++;
    this.surface.fill(path, path.length, rgb(colour), alpha);
  }

  thread(path: number[], colour: Colour, width: number, alpha = 1) {
    this.count++;
    this.surface.line(path, path.length, rgb(colour), width, alpha);
  }

  /** A round touch of paint, not quite a circle. */
  dab(x: number, y: number, radius: number, colour: Colour, wobble = 0.14, alpha = 1) {
    const path: number[] = [];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const k = radius * (1 - wobble / 2 + wobble * this.random());
      path.push(x + Math.cos(a) * k, y + Math.sin(a) * k);
    }
    this.shape(path, colour, alpha);
  }

  stroke(
    path: Path,
    width: number,
    colour: Colour,
    {
      relief = 0.06,
      alpha = 1,
      taper = 0.35,
      loose = this.bristles,
      length = path.length,
    }: {
      relief?: number;
      alpha?: number;
      taper?: number;
      loose?: number;
      length?: number;
    } = {},
  ) {
    const n = Math.min(MAX_POINTS, length >> 1);
    if (n < 2) return;
    const {outline, normals, ridge, random} = this;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1) * 2;
      const b = Math.min(n - 1, i + 1) * 2;
      const dx = path[b] - path[a];
      const dy = path[b + 1] - path[a + 1];
      const m = Math.sqrt(dx * dx + dy * dy) || 1;
      const nx = -dy / m;
      const ny = dx / m;
      normals[i * 2] = nx;
      normals[i * 2 + 1] = ny;
      const t = i / (n - 1);
      const swell = Math.min(1, 0.55 + (t / taper) * 0.45);
      const lift = t > 1 - taper ? 0.25 + 0.75 * Math.sqrt((1 - t) / taper) : 1;
      const half = (width / 2) * swell * lift * (0.92 + 0.16 * random());
      const x = path[i * 2];
      const y = path[i * 2 + 1];
      outline[i * 2] = x + nx * half;
      outline[i * 2 + 1] = y + ny * half;
      const back = (2 * n - 1 - i) * 2;
      outline[back] = x - nx * half;
      outline[back + 1] = y - ny * half;
    }
    this.count++;
    this.surface.fill(outline, n * 4, rgb(colour), alpha);
    if (!relief) return;
    const chance = this.bristleRandom;
    for (let b = 0; b < 2 + loose; b++) {
      const side = b === 0 ? -0.36 : b === 1 ? 0.38 : (chance() - 0.5) * 0.74;
      const tone =
        b === 0
          ? relief * 1.25
          : b === 1
            ? -relief * 1.25
            : (chance() < 0.5 ? -1 : 1) * relief * (0.5 + chance());
      const start = Math.floor(chance() * 0.3 * n);
      const end = n - Math.floor(chance() * 0.35 * n);
      if (end - start < 2) continue;
      let length = 0;
      for (let i = start; i < end; i++) {
        ridge[length++] = path[i * 2] + normals[i * 2] * side * width * 0.9;
        ridge[length++] =
          path[i * 2 + 1] + normals[i * 2 + 1] * side * width * 0.9;
      }
      this.count++;
      this.surface.line(
        ridge,
        length,
        rgb(lighten(colour, tone)),
        Math.max(0.18, width * 0.13),
        clamp(0.85 * alpha),
      );
    }
  }
}
