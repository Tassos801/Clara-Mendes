/**
 * One long brush line that runs down a page and ties its sections together.
 * It leaves the arrow of the blue plane, keeps to the margins and to the gaps
 * between the sections, never under a word, and ends at the last one. The
 * reader's scrolling draws it, and takes it back.
 */
type Point = {x: number; y: number};
type Piece = {element: SVGPathElement; /** How far down the reader must be. */ due: number};
type Box = {top: number; bottom: number; left: number; right: number};

const SVG = 'http://www.w3.org/2000/svg';
/** Where on the screen the brush is, from the top. */
const READING = 0.74;
/** The top of the page is drawn first; then the brush sets off. */
const HEAD_START_MS = 550;
/** The most it moves in one frame, however far the page has jumped. */
const FASTEST = 34;

export function startThread(main: HTMLElement, moving: boolean): () => void {
  const root = main.querySelector<HTMLElement>('[data-ink-thread]');
  if (!root) return () => {};
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('ink-thread');
  root.append(svg);

  let pieces: Piece[] = [];
  let shown = 0;
  let reach = moving ? 0 : Infinity;
  let frame = 0;
  let rebuild = 0;
  let size = '';

  const build = () => {
    const now = `${root.clientWidth}x${root.clientHeight}`;
    if (now === size) return;
    size = now;
    svg.setAttribute('viewBox', `0 0 ${root.clientWidth} ${root.clientHeight}`);
    pieces = drawThread(root);
    svg.replaceChildren(...pieces.map(({element}) => element));
    shown = 0;
    show();
  };

  /** Shows the pieces the brush has passed and hides the rest. */
  const show = () => {
    while (shown < pieces.length && pieces[shown].due <= reach)
      pieces[shown++].element.removeAttribute('visibility');
    while (shown > 0 && pieces[shown - 1].due > reach)
      pieces[--shown].element.setAttribute('visibility', 'hidden');
  };

  const follow = () => {
    frame = 0;
    const target = window.innerHeight * READING - root.getBoundingClientRect().top;
    const left = target - reach;
    // The brush glides after the page instead of jumping with the wheel.
    reach =
      Math.abs(left) < 1
        ? target
        : reach + Math.max(-FASTEST * 3, Math.min(FASTEST, left * 0.12));
    show();
    if (reach !== target) ask();
  };
  const ask = () => {
    if (!frame) frame = requestAnimationFrame(follow);
  };

  // Pictures and fonts change the page's height as they arrive.
  const resized = new ResizeObserver(() => {
    window.clearTimeout(rebuild);
    rebuild = window.setTimeout(build, size ? 160 : 0);
  });
  resized.observe(root);
  build();
  const start = window.setTimeout(
    () => {
      if (!moving) return;
      // From where the line begins, not from the top of the page.
      reach = pieces[0]?.due ?? 0;
      window.addEventListener('scroll', ask, {passive: true});
      ask();
    },
    moving ? HEAD_START_MS : 0,
  );
  return () => {
    resized.disconnect();
    window.clearTimeout(rebuild);
    window.clearTimeout(start);
    cancelAnimationFrame(frame);
    window.removeEventListener('scroll', ask);
    svg.remove();
  };
}

function drawThread(root: HTMLElement): Piece[] {
  const origin = root.getBoundingClientRect();
  const box = (element: Element): Box => {
    const rect = element.getBoundingClientRect();
    return {
      top: rect.top - origin.top,
      bottom: rect.bottom - origin.top,
      left: rect.left - origin.left,
      right: rect.right - origin.left,
    };
  };
  const head = root.querySelector('.ph-grid');
  const sections = [...root.children].filter((child) => child.matches('section'));
  if (!head || sections.length < 2) return [];
  const width = root.clientWidth;
  const narrow = width < 721;
  const start = box(head);
  const plane = box(root.querySelector('.ph .sf-plane--blue') ?? head);
  const blocks = sections.map(box);
  // The middle of the margin beside the sections, never far from them.
  const margin = Math.min(blocks[0].left / 2, 44);
  const sides = {left: blocks[0].left - margin, right: blocks[0].right + margin};
  const sway = Math.min(margin * 0.42, 11);
  const line = narrow ? 2.7 : 4.8;

  const path: Point[] = [];
  const last = blocks.length - 1;
  // Out of the arrow, across to the left margin.
  let gap = {from: start.bottom, to: blocks[0].top};
  path.push({x: plane.right - 30, y: gap.from + 3});
  across(path, plane.right - 34, sides.left, gap, narrow, false);
  let side: 'left' | 'right' = 'left';
  for (let i = 0; i < last; i += 1) {
    const {top, bottom} = blocks[i];
    down(path, sides[side], top - 4, bottom + 4, sway, i);
    gap = {from: bottom, to: blocks[i + 1].top};
    if (i < last - 1) {
      const next: 'left' | 'right' = side === 'left' ? 'right' : 'left';
      across(path, sides[side], sides[next], gap, narrow, true);
      side = next;
    } else {
      const end = blocks[last].left + (blocks[last].right - blocks[last].left) * (narrow ? 0.5 : 0.36);
      across(path, sides[side], end, {from: gap.from, to: gap.to - 6}, narrow, true);
      path.push({x: end - 3, y: gap.to - 16}, {x: end, y: gap.to - 7});
    }
  }
  const smooth = even(eased(even(path, 5)), narrow ? 8 : 10);
  const total = smooth.length - 1;
  const height = smooth[total].y;
  const pieces: Piece[] = [];
  let due = 0;
  for (let i = 1; i <= total; i += 1) {
    // Half by height and half by length, so that the way across takes some
    // scrolling too; never less than the piece before.
    due = Math.max(due, 0.62 * smooth[i].y + 0.38 * ((i / total) * height));
    const thick = line * (0.74 + 0.2 * Math.sin(i * 0.15) + 0.13 * Math.sin(i * 0.47 + 1));
    const ends = Math.min(1, 0.35 + i / 12);
    // From the middle of one step to the middle of the next, bent round the
    // point between them: no corners.
    const [a, b, c] = [smooth[i - 1], smooth[i], smooth[Math.min(total, i + 1)]];
    const from = i === 1 ? a : middleOf(a, b);
    pieces.push({due, element: piece(from, b, i === total ? b : middleOf(b, c), thick * ends)});
  }
  // The head of the arrow it ends in.
  const tip = smooth[total];
  const wing = narrow ? 9 : 13;
  for (const [side, lift] of [[-1, 0.95], [1, 1.05]]) {
    const from = {x: tip.x + side * wing * 0.8, y: tip.y - wing * lift};
    const bend = {x: tip.x + side * wing * 0.28, y: tip.y - wing * 0.55};
    pieces.push({due: due + 4, element: piece(from, bend, tip, line * 0.86)});
  }
  return pieces;
}

const middleOf = (a: Point, b: Point): Point => ({x: (a.x + b.x) / 2, y: (a.y + b.y) / 2});

function piece(from: Point, bend: Point, to: Point, thick: number) {
  const element = document.createElementNS(SVG, 'path');
  const n = (value: number) => value.toFixed(1);
  element.setAttribute(
    'd',
    `M${n(from.x)} ${n(from.y)}Q${n(bend.x)} ${n(bend.y)} ${n(to.x)} ${n(to.y)}`,
  );
  element.setAttribute('stroke-width', thick.toFixed(2));
  element.setAttribute('visibility', 'hidden');
  return element;
}

/** Down a margin, swaying a little. */
function down(path: Point[], x: number, top: number, bottom: number, sway: number, turn: number) {
  const steps = Math.max(2, Math.round((bottom - top) / 40));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const calm = Math.sin(Math.PI * t);
    path.push({
      x: x + sway * calm * Math.sin(t * steps * 0.42 + turn * 2),
      y: top + (bottom - top) * t,
    });
  }
}

/** Through the gap between two sections, with a loop on the way. */
function across(
  path: Point[],
  from: number,
  to: number,
  gap: {from: number; to: number},
  narrow: boolean,
  loop: boolean,
) {
  const room = gap.to - gap.from;
  // Low in the gap when it loops, for the loop stands above the line.
  const middle = gap.from + room * (loop ? 0.68 : 0.5);
  const heading = Math.sign(to - from) || 1;
  const wave = Math.min(room * 0.12, 8);
  const steps = Math.max(8, Math.round(Math.abs(to - from) / 26));
  const radius = Math.min(room * 0.27, narrow ? 13 : 20);
  const where = Math.round(steps * 0.6);
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const x = from + (to - from) * t;
    const y = middle + wave * Math.sin(t * Math.PI * (narrow ? 2 : 3.4));
    path.push({x, y});
    if (!loop || i !== where) continue;
    for (let turn = 1; turn < 14; turn += 1) {
      const angle = (turn / 14) * Math.PI * 2;
      path.push({
        x: x + heading * (Math.sin(angle) * radius + turn * 0.9),
        y: y - radius + Math.cos(angle) * radius,
      });
    }
  }
}

/** The same path with a point every `step` pixels. */
function even(path: Point[], step: number): Point[] {
  const points = [path[0]];
  let left = step;
  for (let i = 1; i < path.length; i += 1) {
    let from = path[i - 1];
    const to = path[i];
    let length = Math.hypot(to.x - from.x, to.y - from.y);
    while (length >= left) {
      const t = left / length;
      from = {x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t};
      points.push(from);
      length -= left;
      left = step;
    }
    left -= length;
  }
  points.push(path[path.length - 1]);
  return points;
}

/** Corners rounded off. */
function eased(points: Point[]): Point[] {
  let line = points;
  for (let pass = 0; pass < 5; pass += 1)
    line = line.map((point, i) => {
      if (i === 0 || i === line.length - 1) return point;
      const a = line[i - 1];
      const b = line[i + 1];
      return {x: (a.x + 2 * point.x + b.x) / 4, y: (a.y + 2 * point.y + b.y) / 4};
    });
  return line;
}
