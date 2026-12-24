/**
 * A picture that is drawn and then painted: a sheet of paper lies over the
 * photograph, a brush draws the outline on it, and wide strokes wipe the
 * paper away. The photograph is underneath all the time, so nothing is lost
 * when a step fails: the sheet is taken off and the page is as it was.
 */
import {INK_TRACE_SIZE, inkTracing, type InkPoint, type InkStroke} from './trace';

const INK = '#15130F';
const PAPER = '#F5F0E8';

/** An outline in the frame's own pixels. */
type Outline = {strokes: InkStroke[]; width: number; height: number};
type Frame = {left: number; top: number; width: number; height: number};

/** Pictures larger than this are drawn and painted more slowly. */
const LARGE = 420;

export type InkDrawing = {
  /** Takes the sheet off at once and leaves the photograph. */
  stop: () => void;
  done: Promise<void>;
};

const outlines = new WeakMap<HTMLImageElement, Promise<Outline | null>>();

/** The part of the picture its frame shows, traced once. */
export function outlineOf(image: HTMLImageElement): Promise<Outline | null> {
  const known = outlines.get(image);
  if (known) return known;
  const outline = trace(image).catch(() => null);
  outlines.set(image, outline);
  // The frame changes shape with the window: trace it again then.
  window.addEventListener('resize', () => outlines.delete(image), {once: true});
  return outline;
}

async function trace(
  image: HTMLImageElement,
  box = {width: image.clientWidth, height: image.clientHeight},
  /** Traced at least this large: a small drawing then has finer lines. */
  least = 260,
): Promise<Outline | null> {
  await loaded(image);
  if (box.width < 40 || box.height < 40 || !image.naturalWidth) return null;
  const side = Math.max(box.width, box.height);
  const scale = Math.max(least, Math.min(side, INK_TRACE_SIZE)) / side;
  const width = Math.round(box.width * scale);
  const pixels = await readable(image, width);
  const crop = shownPart(image, pixels, box);
  const height = Math.round(box.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', {willReadFrequently: true});
  if (!context) return null;
  context.imageSmoothingQuality = 'high';
  // The whole picture, shifted: browsers disagree about the units of a part of
  // one that comes in several sizes (srcset).
  const zoom = width / crop.width;
  context.drawImage(
    pixels,
    -crop.x * zoom,
    -crop.y * (height / crop.height),
    pixels.naturalWidth * zoom,
    pixels.naturalHeight * (height / crop.height),
  );
  const {data} = context.getImageData(0, 0, width, height);
  const strokes = await inTurn(() =>
    unhurried(inkTracing(data, width, height, {strokes: side < LARGE ? 80 : 170})),
  );
  if (strokes.length < 3) return null;
  return {strokes, width, height};
}

/** One picture is traced after the other. */
let queue: Promise<unknown> = Promise.resolve();

function inTurn<Result>(work: () => Promise<Result>): Promise<Result> {
  const turn = queue.then(work);
  queue = turn.catch(() => {});
  return turn;
}

/** Works in short spells and lets the page draw, scroll and answer in between. */
const SPELL_MS = 8;

/** While the app is still starting, only its idle moments are taken. */
const pause = () =>
  new Promise<unknown>((resolve) => {
    if ('requestIdleCallback' in window && !document.documentElement.hasAttribute('data-ink-on'))
      window.requestIdleCallback(resolve, {timeout: 60});
    else setTimeout(resolve);
  });

async function unhurried<Result>(work: Generator<undefined, Result, undefined>): Promise<Result> {
  let began = performance.now();
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
    if (performance.now() - began < SPELL_MS) continue;
    await pause();
    began = performance.now();
  }
}

function loaded(image: HTMLImageElement): Promise<void> {
  if (image.complete) return Promise.resolve();
  return new Promise((resolve, reject) => {
    image.addEventListener('load', () => resolve(), {once: true});
    image.addEventListener('error', () => reject(new Error('no picture')), {once: true});
  });
}

/** Too small a picture gives coarse lines: then this one is traced instead. */
const COPY_WIDTH = 480;

/**
 * Another site's picture cannot be read off the page, a copy that was asked
 * for by script can. The same address comes out of the browser's cache, so
 * the picture is not downloaded twice.
 */
async function readable(image: HTMLImageElement, needed: number): Promise<HTMLImageElement> {
  const url = new URL(image.currentSrc || image.src, window.location.href);
  if (url.origin === window.location.origin || url.protocol === 'data:') return image;
  const shown = Number(url.searchParams.get('width'));
  const tall = Number(url.searchParams.get('height'));
  if (shown && shown < needed * 0.75) {
    if (tall) url.searchParams.set('height', String(Math.round((tall * COPY_WIDTH) / shown)));
    url.searchParams.set('width', String(COPY_WIDTH));
  }
  const copy = new Image();
  copy.crossOrigin = 'anonymous';
  copy.src = url.toString();
  await copy.decode();
  return copy;
}

/** What `object-fit: cover` leaves of the picture, in the copy's pixels. */
function shownPart(
  image: HTMLImageElement,
  pixels: HTMLImageElement,
  box: {width: number; height: number},
) {
  const width = pixels.naturalWidth;
  const height = pixels.naturalHeight;
  // A picture that is not on the page has no style: it fills its box.
  const {objectFit, objectPosition} = image.isConnected
    ? getComputedStyle(image)
    : {objectFit: 'cover', objectPosition: '50% 50%'};
  if (objectFit !== 'cover') return {x: 0, y: 0, width, height};
  const scale = Math.max(box.width / width, box.height / height);
  const cropWidth = box.width / scale;
  const cropHeight = box.height / scale;
  const [across = 0.5, down = 0.5] = objectPosition
    .split(' ')
    .map((part) => (part.endsWith('%') ? Number.parseFloat(part) / 100 : 0.5));
  return {
    x: (width - cropWidth) * across,
    y: (height - cropHeight) * down,
    width: cropWidth,
    height: cropHeight,
  };
}

/** A canvas exactly over the picture, in the element that holds it. */
function sheetOver(image: HTMLImageElement, className: string) {
  const frame: Frame = {
    left: image.offsetLeft,
    top: image.offsetTop,
    width: image.clientWidth,
    height: image.clientHeight,
  };
  const canvas = document.createElement('canvas');
  const dots = Math.min(2, window.devicePixelRatio || 1);
  canvas.className = className;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = Math.round(frame.width * dots);
  canvas.height = Math.round(frame.height * dots);
  Object.assign(canvas.style, {
    left: `${frame.left}px`,
    top: `${frame.top}px`,
    width: `${frame.width}px`,
    height: `${frame.height}px`,
  });
  return {canvas, context: canvas.getContext('2d')};
}

type Hand = {stroke: InkStroke; start: number; length: number; at: number};

/**
 * Who draws when: the strongest lines first, moving across the sheet, a few
 * hands at a time. `start` and `length` are parts of the whole drawing.
 */
function hands({strokes, width}: Outline): Hand[] {
  const last = Math.max(1, strokes.length - 1);
  return strokes.map((stroke, rank) => {
    const across = stroke[0][0] / width;
    const length = Math.min(0.36, 0.1 + stroke.length * 0.006);
    return {
      stroke,
      start: (0.5 * (rank / last) + 0.5 * across) * (1 - length),
      length,
      at: 0,
    };
  });
}

/** One piece of a stroke, from the last point drawn to the next. */
function press(
  context: CanvasRenderingContext2D,
  from: InkPoint,
  to: InkPoint,
  scale: number,
  weight = 1,
) {
  context.lineWidth = Math.max(0.8, (from[2] + to[2]) * scale * weight);
  context.beginPath();
  context.moveTo(from[0] * scale, from[1] * scale);
  context.lineTo(to[0] * scale, to[1] * scale);
  context.stroke();
}

const eased = (t: number) => 1 - (1 - t) ** 2;

/** Draws every hand up to `progress`; only what is new since the last call. */
function draw(
  context: CanvasRenderingContext2D,
  all: Hand[],
  progress: number,
  scale: number,
  weight = 1,
) {
  for (const hand of all) {
    const share = Math.min(1, Math.max(0, (progress - hand.start) / hand.length));
    const end = Math.round(eased(share) * (hand.stroke.length - 1));
    while (hand.at < end) {
      press(context, hand.stroke[hand.at], hand.stroke[hand.at + 1], scale, weight);
      hand.at += 1;
    }
  }
}

type Sweep = {y: number; reach: number; back: boolean; hairs: Array<{off: number; lead: number; thick: number}>; at: number};

/** The wide strokes of the painting, one under the other, there and back. */
function sweeps(width: number, height: number): Sweep[] {
  const count = Math.max(4, Math.min(7, Math.round(height / (width * 0.13))));
  const reach = (height / count) * 0.82;
  return Array.from({length: count}, (_, i) => ({
    y: ((i + 0.5) * height) / count,
    reach,
    back: i % 2 === 1,
    at: 0,
    hairs: hairs(reach, i),
  }));
}

/**
 * The hairs of one wide stroke. Its middle runs ahead of its edges and single
 * hairs lag, so the paint ends in a ragged tongue and not in a comb.
 */
function hairs(reach: number, turn: number) {
  const count = Math.max(24, Math.min(64, Math.round(reach / 1.7)));
  return Array.from({length: count}, (_, n) => {
    const from = ((n + 0.5) / count - 0.5) * 2;
    const clump = 0.5 + 0.5 * Math.sin(n * 0.55 + turn * 2.3) * Math.cos(n * 0.21 + turn);
    return {
      off: from * reach,
      lead: 0.045 * from * from + 0.05 * clump + 0.045 * Math.random() ** 3,
      thick: ((2 * reach) / count) * (1.15 + Math.random() * 0.9),
    };
  });
}

/** Wipes the paper away with the hairs of a wide brush. */
function paint(context: CanvasRenderingContext2D, all: Sweep[], progress: number, width: number) {
  const step = 0.6 / Math.max(1, all.length - 1);
  all.forEach((sweep, i) => {
    const share = Math.min(1, Math.max(0, (progress - i * step) / 0.4));
    if (share <= sweep.at) return;
    const run = width * 1.12;
    for (const hair of sweep.hairs) {
      const from = Math.max(0, sweep.at * 1.15 - hair.lead) * run - width * 0.03;
      const to = Math.max(0, share * 1.15 - hair.lead) * run - width * 0.03;
      const slope = (x: number) => sweep.y + hair.off + Math.sin(x / (width * 0.16) + i) * sweep.reach * 0.09;
      const place = (x: number) => (sweep.back ? width - x : x);
      context.lineWidth = hair.thick;
      context.beginPath();
      context.moveTo(place(from), slope(from));
      context.lineTo(place((from + to) / 2), slope((from + to) / 2));
      context.lineTo(place(to), slope(to));
      context.stroke();
    }
    sweep.at = share;
  });
}

/**
 * Draws the picture's outline on paper, then paints the photograph in.
 * `lift` is called when the canvas has taken over from the paper that
 * ink.css put there before the page's scripts ran.
 */
export function drawPicture(
  image: HTMLImageElement,
  {delay = 0, lift}: {delay?: number; lift: () => void},
): InkDrawing {
  // Finding the outline counts as waiting: nobody waits twice.
  const from = performance.now() + delay;
  let frame = 0;
  let stopped = false;
  let canvas: HTMLCanvasElement | undefined;
  let finish = () => {};
  const done = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const stop = () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frame);
    canvas?.remove();
    lift();
    finish();
  };

  void outlineOf(image).then((outline) => {
    if (stopped) return;
    const holder = image.closest<HTMLElement>('[data-ink-picture]');
    if (!outline || !holder) return stop();
    const sheet = sheetOver(image, 'ink-sheet');
    const context = sheet.context;
    if (!context) return stop();
    canvas = sheet.canvas;
    const {width, height} = canvas;
    const scale = width / outline.width;
    const large = Math.max(image.clientWidth, image.clientHeight) >= LARGE;
    // Quick: a visitor came for the picture (owner, 2026-12-24).
    const drawing = large ? 700 : 460;
    const painting = large ? 500 : 380;
    // The paint follows while the last lines are still being drawn.
    const paintFrom = drawing * 0.66;
    context.fillStyle = PAPER;
    context.fillRect(0, 0, width, height);
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = INK;
    holder.append(canvas);
    lift();

    const all = hands(outline);
    const wide = sweeps(width, height);
    let began = 0;
    const tick = (now: number) => {
      if (!began) began = Math.max(now, from);
      const time = now - began;
      if (time >= 0) {
        context.globalCompositeOperation = 'source-over';
        context.lineCap = 'round';
        if (time < drawing + 60) draw(context, all, time / drawing, scale);
        if (time > paintFrom) {
          context.globalCompositeOperation = 'destination-out';
          context.lineCap = 'butt';
          paint(context, wide, (time - paintFrom) / painting, width);
        }
      }
      if (time < paintFrom + painting) {
        frame = requestAnimationFrame(tick);
        return;
      }
      // Whatever the hairs left behind goes with the sheet.
      canvas?.classList.add('is-lifted');
      window.setTimeout(stop, 200);
    };
    frame = requestAnimationFrame(tick);
  });
  return {done, stop};
}

/** The same line three times, each a little different: shown in turn, it trembles. */
function trembling({strokes}: Outline): InkStroke[][] {
  return [0, 1, 2].map((take) =>
    strokes.map((stroke, n) =>
      stroke.map(([x, y, radius], i): InkPoint => {
        const phase = n * 1.7 + take * 2.1 + i * 0.55;
        return [
          x + Math.sin(phase) * 0.75,
          y + Math.cos(phase * 1.13) * 0.75,
          radius * (1 + 0.16 * Math.sin(phase * 2)),
        ];
      }),
    ),
  );
}

/** Over a finished picture the brush is finer: the work comes first. */
const FINER = 0.55;

/** Draws the outline in a moment and then lets it tremble, until it is stopped. */
function tremble(
  canvas: HTMLCanvasElement,
  outline: Outline,
  {drawn = false, weight = 1}: {drawn?: boolean; weight?: number},
) {
  const context = canvas.getContext('2d')!;
  const scale = canvas.width / outline.width;
  const all = hands(outline);
  const takes = trembling(outline);
  let frame = 0;
  let began = 0;
  let shown = -1;
  const tick = (now: number) => {
    if (!began) began = drawn ? now - 460 : now;
    const time = now - began;
    if (time < 460) draw(context, all, time / 420, scale, weight);
    else {
      const take = Math.floor(time / 130) % 3;
      if (take !== shown) {
        shown = take;
        whole(context, takes[take], scale, weight);
      }
    }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}

/** All of a drawing at once. */
function whole(
  context: CanvasRenderingContext2D,
  strokes: InkStroke[],
  scale: number,
  weight = 1,
) {
  context.clearRect(0, 0, context.canvas.width, context.canvas.height);
  for (const stroke of strokes)
    for (let i = 1; i < stroke.length; i += 1)
      press(context, stroke[i - 1], stroke[i], scale, weight);
}

function inked(context: CanvasRenderingContext2D) {
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.strokeStyle = INK;
}

/**
 * The outline over the finished picture while the pointer is on it: drawn in
 * a moment, then trembling until `stop`.
 */
export function wakePicture(image: HTMLImageElement): () => void {
  let stopped = false;
  let still = () => {};
  let canvas: HTMLCanvasElement | undefined;
  void outlineOf(image).then((outline) => {
    const holder = image.closest<HTMLElement>('[data-ink-picture]');
    if (stopped || !outline || !holder) return;
    const sheet = sheetOver(image, 'ink-sheet ink-sheet--awake');
    if (!sheet.context) return;
    canvas = sheet.canvas;
    inked(sheet.context);
    holder.append(canvas);
    still = tremble(canvas, outline, {weight: FINER});
  });
  return () => {
    stopped = true;
    still();
    const leaving = canvas;
    if (!leaving) return;
    leaving.classList.add('is-lifted');
    window.setTimeout(() => leaving.remove(), 320);
  };
}

/** The shop's cuts of the works are three by two. */
const WORK_RATIO = 1.5;
/** A plane narrower or lower than this has no room for a drawing. */
const PLANE_ROOM = {width: 300, height: 84, gap: 20};

export type PlaneDrawing = {stop: () => void; wake: () => () => void};

/**
 * A work from the shop drawn in ink straight on a plane of colour, at its
 * right-hand end: for the pages that have no picture of their own.
 */
export function drawOnPlane(
  plane: HTMLElement,
  work: string,
  {delay, still}: {delay: number; still: boolean},
): PlaneDrawing {
  let frame = 0;
  let stopped = false;
  let finished = false;
  let outline: Outline | null = null;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');

  const begin = async () => {
    const room = {width: plane.clientWidth, height: plane.clientHeight};
    if (!context || room.width < PLANE_ROOM.width || room.height < PLANE_ROOM.height) return;
    const height = Math.min(room.height, 190);
    // Never into the words that stand at the plane's left.
    const words = plane.firstElementChild?.getBoundingClientRect().right ?? 0;
    const free = plane.getBoundingClientRect().right - words - PLANE_ROOM.gap;
    const width = Math.round(Math.min(height * WORK_RATIO, words ? free : room.width));
    if (width < height * 0.8) return;
    const box = {width, height};
    const image = new Image();
    image.src = `/images/shop-front/heads/${work}-560.jpg`;
    const traced = await trace(image, box, 330);
    if (stopped || !traced) return;
    outline = traced;
    const dots = Math.min(2, window.devicePixelRatio || 1);
    canvas.className = 'ink-on-plane';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.width = Math.round(box.width * dots);
    canvas.height = Math.round(box.height * dots);
    canvas.style.width = `${box.width}px`;
    canvas.style.height = `${box.height}px`;
    inked(context);
    plane.append(canvas);
    const scale = canvas.width / outline.width;
    if (still) {
      whole(context, outline.strokes, scale);
      finished = true;
      return;
    }
    const all = hands(outline);
    const began = performance.now() + delay;
    const tick = (now: number) => {
      const time = now - began;
      if (time >= 0) draw(context, all, time / 900, scale);
      if (time < 960) frame = requestAnimationFrame(tick);
      else finished = true;
    };
    frame = requestAnimationFrame(tick);
  };
  // Without the picture the plane is simply a plane.
  begin().catch(() => {});

  return {
    stop: () => {
      stopped = true;
      cancelAnimationFrame(frame);
      canvas.remove();
    },
    wake: () => {
      if (!outline || !finished || !context) return () => {};
      const {strokes} = outline;
      const rest = tremble(canvas, outline, {drawn: true});
      return () => {
        rest();
        whole(context, strokes, canvas.width / outline!.width);
      };
    },
  };
}
