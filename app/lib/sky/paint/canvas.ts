/**
 * The easel on the page: paints a sky onto a canvas while the customer
 * watches, a few hundred strokes a frame, as many as the device keeps up
 * with. A finished sky is kept, so changing what stands under it (water or
 * hills, who is there) repaints only that.
 */
import type {Path, Surface} from './brush.ts';
import type {Painting} from './composition.ts';
import {paint, type PaintOptions} from './painter.ts';
import {underpaint} from './underpaint.ts';

const css = (colour: number) => `#${colour.toString(16).padStart(6, '0')}`;

export class CanvasSurface implements Surface {
  private context: CanvasRenderingContext2D;
  private fillColour = -1;
  private lineColour = -1;

  constructor(context: CanvasRenderingContext2D) {
    this.context = context;
    context.lineCap = 'round';
    context.lineJoin = 'round';
  }

  private trace(path: Path, length: number) {
    const {context} = this;
    context.beginPath();
    context.moveTo(path[0], path[1]);
    for (let i = 2; i < length; i += 2) context.lineTo(path[i], path[i + 1]);
  }

  fill(path: Path, length: number, colour: number, alpha: number) {
    const {context} = this;
    if (colour !== this.fillColour) {
      this.fillColour = colour;
      context.fillStyle = css(colour);
    }
    context.globalAlpha = alpha;
    this.trace(path, length);
    context.fill();
  }

  line(path: Path, length: number, colour: number, width: number, alpha: number) {
    const {context} = this;
    if (colour !== this.lineColour) {
      this.lineColour = colour;
      context.strokeStyle = css(colour);
    }
    context.globalAlpha = alpha;
    context.lineWidth = width;
    this.trace(path, length);
    context.stroke();
  }
}

export type PaintingKeys = {
  /** Same key, same sky: everything but the land and the figures. */
  sky: string;
  /** Same key, same picture. */
  picture: string;
};

/**
 * Finished share of the painting laid down per frame. A fast computer could
 * do it in half a second; the customer should see it being painted.
 */
const SLOWEST = 0.004;
const FASTEST = 0.013;
/** Work per frame, in ms, that still leaves the page time to move. */
const FRAME_MS = 12;
/** For a picture nobody sees being painted: whatever fits in a frame. */
const UNWATCHED = 'unwatched';

/** The next frame, or soon after when the page is hidden and has none. */
function nextFrame(run: () => void) {
  let done = false;
  const once = () => {
    if (done) return;
    cancel();
    run();
  };
  const frame = window.requestAnimationFrame(once);
  const timer = window.setTimeout(once, 120);
  const cancel = () => {
    done = true;
    window.cancelAnimationFrame(frame);
    window.clearTimeout(timer);
  };
  return cancel;
}

export class Easel {
  private canvas: HTMLCanvasElement;
  private onFinish: (picture: string) => void;
  private finishedSky: {key: string; canvas: HTMLCanvasElement} | null = null;
  private working = '';
  private stop: () => void = () => {};
  /** Share per frame, kept between paintings: the device doesn't change. */
  private pace = 0.01;

  constructor(
    canvas: HTMLCanvasElement,
    onFinish: (picture: string) => void,
  ) {
    this.canvas = canvas;
    this.onFinish = onFinish;
  }

  /** Flat colours at once: while the customer moves the hour or turns. */
  sketch(painting: Painting) {
    this.stop();
    this.working = '';
    const context = this.context(this.canvas, painting);
    if (context) underpaint(painting, new CanvasSurface(context));
  }

  /** `instant`: no strokes to watch; the finished picture replaces the old. */
  paint(painting: Painting, keys: PaintingKeys, {instant = false} = {}) {
    if (this.working === keys.picture) return;
    this.stop();
    this.working = keys.picture;
    const target = instant ? this.blank() : this.canvas;
    const kept =
      this.finishedSky?.key === keys.sky &&
      this.finishedSky.canvas.width === this.canvas.width
        ? this.finishedSky.canvas
        : null;
    const context = this.context(target, painting);
    if (!context) return;
    const surface = new CanvasSurface(context);
    const bristles: PaintOptions['bristles'] = this.canvas.width < 900 ? 1 : 2;
    const land = () => {
      if (kept) this.copy(kept, context);
      this.run(
        paint(painting, surface, {bristles, part: 'land'}),
        instant ? UNWATCHED : kept ? 0.2 : 0.06,
        () => {
          if (instant) {
            const visible = this.context(this.canvas, painting);
            if (visible) this.copy(target, visible);
          }
          this.onFinish(keys.picture);
        },
      );
    };
    if (kept) {
      land();
      return;
    }
    underpaint(painting, surface);
    const pace = instant ? UNWATCHED : null;
    this.run(paint(painting, surface, {bristles, part: 'sky'}), pace, () => {
      const sky = this.finishedSky?.canvas ?? this.blank();
      sky.width = target.width;
      sky.height = target.height;
      sky.getContext('2d')?.drawImage(target, 0, 0);
      this.finishedSky = {key: keys.sky, canvas: sky};
      land();
    });
  }

  dispose() {
    this.stop();
    this.working = '';
  }

  /** Runs strokes over as many frames as they need; null follows the pace. */
  private run(
    strokes: Generator<number, void, void>,
    perFrame: number | typeof UNWATCHED | null,
    then: () => void,
  ) {
    const unwatched = perFrame === UNWATCHED;
    let done = 0;
    let before = 0;
    const step = () => {
      const now = performance.now();
      if (perFrame === null && before) {
        const took = now - before;
        // A page in the background has no frames to keep smooth.
        if (took > 100) this.pace = Math.max(this.pace * 0.8, SLOWEST * 2);
        else if (took > 30) this.pace *= 0.75;
        else if (took < 21) this.pace *= 1.08;
        this.pace = Math.min(FASTEST, Math.max(SLOWEST, this.pace));
      }
      before = now;
      const until = unwatched ? Infinity : done + (perFrame ?? this.pace);
      while (done < until) {
        const next = strokes.next();
        if (next.done) {
          then();
          return;
        }
        done = Math.max(done, next.value);
        // Working out the wind reports no progress; don't hold a frame for it.
        if (
          (unwatched || next.value === 0) &&
          performance.now() - now > FRAME_MS
        )
          break;
      }
      this.stop = nextFrame(step);
    };
    this.stop = nextFrame(step);
  }

  private blank() {
    const canvas = document.createElement('canvas');
    canvas.width = this.canvas.width;
    canvas.height = this.canvas.height;
    return canvas;
  }

  /** Ready to paint in sheet points, just past the painted edge at most. */
  private context(canvas: HTMLCanvasElement, painting: Painting) {
    const context = canvas.getContext('2d');
    if (!context) return null;
    const {box, width} = painting;
    const scale = canvas.width / width;
    // Undoes the clip of the painting before, if there was one.
    context.restore();
    context.save();
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.beginPath();
    context.rect(
      box.x0 - 6,
      box.y0 - 6,
      box.x1 - box.x0 + 12,
      box.y1 - box.y0 + 12,
    );
    context.clip();
    return context;
  }

  private copy(from: HTMLCanvasElement, to: CanvasRenderingContext2D) {
    to.save();
    to.setTransform(1, 0, 0, 1, 0, 0);
    to.globalAlpha = 1;
    to.drawImage(from, 0, 0);
    to.restore();
  }
}
