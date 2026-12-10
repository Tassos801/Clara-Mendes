/**
 * The homepage line rail as a ring the visitor turns by hand, on phones.
 *
 * The prints sit round a cylinder, as the covers do in the journal ring,
 * but nothing drifts: the ring turns only as far as the visitor swipes.
 * The swipe is the browser's own sideways scroll. The rail's wrapper
 * becomes a scroll box holding a long empty track of snap stops, the ring
 * stays pinned over it (position: sticky), and each scroll position is one
 * angle. Momentum, snapping and telling a tap from a swipe therefore stay
 * native, and every print is still a plain link.
 *
 * The track is several turns long and the box returns to the middle turn
 * whenever it comes to rest. A whole turn is the same picture, so the
 * visitor never sees the move and the ring has no end.
 *
 * What makes it feel like an object rather than a slider:
 * - the print arriving at the front grows a little and its shadow deepens;
 * - prints turned away take less light, and their picture slides a few
 *   pixels inside its mount (a window, not a sticker);
 * - the prints hang: they lean against a fast turn and swing back to rest;
 * - a row of ticks under the ring shows which of the lines is in front;
 * - the first time the ring scrolls into view in a visit it sweeps round
 *   a quarter turn into place. After that it only moves under a finger.
 *
 * Server markup, no JavaScript, reduced motion, tablets, desktops and mouse
 * pointers keep the flat row; the styles live in LineRail.tsx.
 *
 * No imports: scripts/lineRail.node-test.mjs loads the helpers in plain
 * Node.
 */

/** A touch screen under 768px that has not asked for less motion. */
export const LINE_RAIL_RING_QUERY =
  '(max-width: 767px) and (pointer: coarse) and (prefers-reduced-motion: no-preference)';

/** Fewer prints than this leave gaps in a ring; the row stays flat. */
export const LINE_RAIL_RING_MIN = 6;

/** Turns of track. The box rests in the middle one, four turns from an end. */
export const LINE_RAIL_RING_TURNS = 9;

/** Space between two neighbouring prints at the front, in px. */
const GAP = 22;

/** How much larger the front print is than its layout size. */
const POP = 0.1;

/** The furthest a fast turn leans the hung prints, in degrees. */
const LEAN_MAX = 7;

/** The entrance: degrees swept, and how long it takes. */
const INTRO_SWEEP = 98;
const INTRO_MS = 1400;

/** sessionStorage: the print left at the front, for the way back. */
const FRONT_KEY = 'cm:line-rail:front';
/** sessionStorage: the entrance has played in this visit. */
const MET_KEY = 'cm:line-rail:met';

export type RingGeometry = {
  /** Cylinder radius in px. */
  radius: number;
  /** Angle between two neighbouring prints. */
  stepDeg: number;
  /** Swipe distance that brings the next print to the front. */
  stepPx: number;
};

/**
 * The cylinder that seats `count` prints of `itemWidth` px edge to edge
 * with `gap` px between them. One swipe step equals the arc between two
 * neighbours, so the front print follows the finger.
 */
export function ringGeometry(
  count: number,
  itemWidth: number,
  gap = GAP,
): RingGeometry {
  const radius = Math.round((itemWidth + gap) / 2 / Math.tan(Math.PI / count));
  return {
    radius,
    stepDeg: 360 / count,
    stepPx: Math.round((radius * 2 * Math.PI) / count),
  };
}

/**
 * Opacity of a print by how far it faces the visitor (`facing` is the
 * cosine of its angle): the front print and its neighbours are solid, the
 * next pair fades, and the back half of the ring is not drawn.
 */
export function facingOpacity(facing: number): number {
  if (facing <= 0.02) return 0;
  return Math.min(1, 0.12 + facing * 1.15);
}

/**
 * How much a print is "the front one", 0 to 1: 0 for a neighbour at rest
 * and for everything behind it, rising smoothly to 1 at the very front.
 */
export function frontPop(facing: number): number {
  const t = Math.min(1, Math.max(0, (facing - 0.84) / 0.16));
  return t * t * (3 - 2 * t);
}

/** The track slot nearest to `current` that puts print `index` in front. */
export function nearestSlot(
  current: number,
  index: number,
  count: number,
): number {
  const ahead = (((index - current) % count) + count) % count;
  return current + (ahead > count / 2 ? ahead - count : ahead);
}

/** The slot in the middle turn that shows the same print as `slot`. */
export function homeSlot(
  slot: number,
  count: number,
  turns = LINE_RAIL_RING_TURNS,
): number {
  const index = ((slot % count) + count) % count;
  return Math.floor(turns / 2) * count + index;
}

/**
 * The ring fetches its own pictures.
 *
 * The markup marks every picture after the second `loading="lazy"`, which
 * suits the flat row: the browser fetches a picture when the row scrolls
 * it into view. In the ring a print comes into view by turning, and
 * iPhones did not fetch its picture then: the four prints that fit the
 * screen in the flat row had their picture, every print after them was an
 * empty circle (the owner's iPhone, 10 Dec 2026). Changing `loading` from
 * lazy to eager starts the fetch at once in every browser, so the ring
 * does that itself: for a print as soon as it is drawn (`drawn`), and for
 * all the others once the page has loaded or the visitor touches the
 * ring, whichever comes first (`all`).
 */
export function ringPictureFetcher(
  pictures: readonly ({loading: string} | null | undefined)[],
) {
  const waiting = pictures.map((picture) => picture ?? null);
  let left = waiting.filter(Boolean).length;
  const drawn = (index: number) => {
    const picture = waiting[index];
    if (!picture) return;
    waiting[index] = null;
    left -= 1;
    if (picture.loading === 'lazy') picture.loading = 'eager';
  };
  const all = () => {
    for (let index = 0; left > 0 && index < waiting.length; index++) {
      drawn(index);
    }
  };
  return {all, drawn};
}

function recall(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function remember(key: string, value: string) {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Private mode or storage off: the ring opens on the first print.
  }
}

function recallFront(count: number): number {
  const stored = Number(recall(FRONT_KEY));
  return Number.isInteger(stored) && stored >= 0 && stored < count ? stored : 0;
}

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));

/**
 * Turns `turn` (the rail's `.line-rail__turn` wrapper) into the ring and
 * returns the function that puts the flat row back.
 */
export function startLineRailRing(turn: HTMLElement): () => void {
  const stage = turn.querySelector<HTMLElement>('.line-rail__stage');
  const ring = turn.querySelector<HTMLElement>('.line-rail__list');
  const stops = turn.querySelector<HTMLElement>('.line-rail__stops');
  const items = ring ? (Array.from(ring.children) as HTMLElement[]) : [];
  const count = items.length;
  if (!stage || !ring || !stops || count < LINE_RAIL_RING_MIN) {
    return () => {};
  }

  // The class first: it gives the wrapper a box and the prints their size.
  turn.classList.add('is-ring');
  const width = turn.clientWidth;
  const {radius, stepDeg, stepPx} = ringGeometry(
    count,
    items[0].offsetWidth || 112,
  );
  const turnPx = count * stepPx;
  turn.style.setProperty('--rail-w', `${width}px`);
  turn.style.setProperty('--rail-step', `${stepPx}px`);

  // The track: one snap stop per print per turn, plus one screen of stops
  // so the last turn can still scroll to its start.
  const slots = LINE_RAIL_RING_TURNS * count + Math.ceil(width / stepPx) + 1;
  // The track's length is set in px. Left to the stops' own width
  // (max-content), WebKit made the track one screen wide, the pinned stage
  // had no room to stay pinned, and iPhones showed an empty band.
  turn.style.setProperty('--rail-track', `${slots * stepPx}px`);
  const track = document.createDocumentFragment();
  for (let slot = 0; slot < slots; slot++) {
    const stop = document.createElement('span');
    stop.className = 'line-rail__stop';
    track.appendChild(stop);
  }
  stops.appendChild(track);

  // One tick per line under the ring; the long one is the line in front.
  const ticks = document.createElement('div');
  ticks.className = 'line-rail__ticks';
  ticks.setAttribute('aria-hidden', 'true');
  const tickMarks = items.map(() => {
    const tick = document.createElement('span');
    tick.className = 'line-rail__tick';
    ticks.appendChild(tick);
    return tick;
  });
  stage.appendChild(ticks);

  let frame = 0;
  let restTimer = 0;
  let touching = false;
  let lastLeft = 0;
  let lastTime = 0;
  // The hung prints' lean in degrees, and its speed (a damped spring).
  let lean = 0;
  let leanSpeed = 0;
  // The entrance: extra angle still to sweep, and when the sweep began.
  let intro = 0;
  let introStart = 0;
  let watcher: IntersectionObserver | null = null;
  // The prints at the back are not drawn. Their styles are left alone until
  // they come round again: each change costs the browser a style pass.
  const unseen = items.map(() => false);
  const tickOn = items.map(() => '');
  // The browser's lazy loading does not see a print come round.
  const pictures = ringPictureFetcher(
    items.map((item) => item.querySelector('img')),
  );

  const wake = () => {
    if (!frame) frame = window.requestAnimationFrame(draw);
  };

  function draw(now: number) {
    frame = 0;
    // Frames of 60Hz since the last drawing, so a 120Hz screen swings the
    // prints as far and as long as a 60Hz one.
    const beat = clamp((now - lastTime) / (1000 / 60), 0.4, 3);
    lastTime = now;
    const left = turn.scrollLeft;
    // How far the ring turned since the last drawing, in px of swipe. The
    // move back to the middle turn is a whole number of turns and counts
    // as no movement.
    let moved = left - lastLeft;
    moved -= Math.round(moved / turnPx) * turnPx;
    lastLeft = left;

    if (introStart) {
      const t = Math.min(1, (now - introStart) / INTRO_MS);
      const next = INTRO_SWEEP * Math.pow(1 - t, 4);
      moved += ((intro - next) / stepDeg) * stepPx;
      intro = next;
      if (t >= 1) {
        intro = 0;
        introStart = 0;
      }
    }

    // A fast turn pulls the prints off the vertical; the spring brings
    // them back with one small swing.
    const pull = clamp((moved / beat) * -0.2, -LEAN_MAX, LEAN_MAX);
    leanSpeed = (leanSpeed + (pull - lean) * 0.14 * beat) * Math.pow(0.8, beat);
    lean += leanSpeed * beat;
    const swinging =
      pull !== 0 || Math.abs(lean) > 0.03 || Math.abs(leanSpeed) > 0.03;
    if (!swinging) {
      lean = 0;
      leanSpeed = 0;
    }

    const angle = -(left / stepPx) * stepDeg + intro;
    ring!.style.transform = `translateZ(${-radius}px) rotateY(${angle}deg)`;
    const leanDeg = `${lean.toFixed(2)}deg`;

    for (let index = 0; index < count; index++) {
      const theta = ((index * stepDeg + angle) * Math.PI) / 180;
      const facing = Math.cos(theta);
      const opacity = facingOpacity(facing);
      if (opacity === 0 && unseen[index]) continue;
      unseen[index] = opacity === 0;
      if (opacity > 0) pictures.drawn(index);
      const pop = frontPop(facing);
      const item = items[index];
      item.style.transform = `rotateY(${index * stepDeg}deg) translateZ(${radius}px) scale(${(1 + POP * pop).toFixed(4)})`;
      item.style.opacity = opacity.toFixed(3);
      // Only the prints that face the visitor take a tap; a swipe that
      // starts on a faded one still turns the ring.
      item.style.pointerEvents = facing > 0.5 ? '' : 'none';
      // For the light, the label and the picture's slide (LineRail.tsx).
      item.style.setProperty('--face', facing.toFixed(3));
      item.style.setProperty('--side', Math.sin(theta).toFixed(3));
      item.style.setProperty('--pop', pop.toFixed(3));
      item.style.setProperty('--lean', leanDeg);
    }

    const frontAt = (((-angle / stepDeg) % count) + count) % count;
    for (let index = 0; index < count; index++) {
      const away = Math.abs(index - frontAt);
      const on = clamp(1 - Math.min(away, count - away), 0, 1).toFixed(3);
      if (on === tickOn[index]) continue;
      tickOn[index] = on;
      tickMarks[index].style.setProperty('--on', on);
    }

    if (introStart || swinging || Math.abs(moved) > 0.05) wake();
  }

  // At rest: note the front print and go back to the middle turn.
  const rest = () => {
    if (touching) return;
    const slot = Math.round(turn.scrollLeft / stepPx);
    const home = homeSlot(slot, count);
    remember(FRONT_KEY, String(home % count));
    if (home !== slot) turn.scrollLeft = home * stepPx;
  };

  // "At rest" is a pause without scroll events, which a finger still on
  // the glass holds off. The scrollend event is a second, earlier signal
  // where a browser sends it; not every browser does after a touch swipe.
  const restSoon = () => {
    window.clearTimeout(restTimer);
    restTimer = window.setTimeout(rest, 160);
  };

  const onScroll = () => {
    wake();
    restSoon();
  };

  // A finger on the ring: it may turn any print to the front.
  const onTouchStart = () => {
    touching = true;
    pictures.all();
  };

  const onTouchEnd = (event: TouchEvent) => {
    touching = event.touches.length > 0;
    if (!touching) restSoon();
  };

  // A keyboard or switch user who reaches a print brings it to the front.
  const onFocusIn = (event: FocusEvent) => {
    const item = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      '.line-rail__item',
    );
    const index = item ? items.indexOf(item) : -1;
    if (index < 0) return;
    pictures.all();
    const slot = Math.round(turn.scrollLeft / stepPx);
    const target = nearestSlot(slot, index, count);
    if (target !== slot) {
      turn.scrollTo({behavior: 'smooth', left: target * stepPx});
    }
  };

  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    window.cancelAnimationFrame(frame);
    window.clearTimeout(restTimer);
    watcher?.disconnect();
    window.removeEventListener('load', pictures.all);
    turn.removeEventListener('scroll', onScroll);
    turn.removeEventListener('scrollend', rest);
    turn.removeEventListener('touchstart', onTouchStart);
    turn.removeEventListener('touchend', onTouchEnd);
    turn.removeEventListener('touchcancel', onTouchEnd);
    turn.removeEventListener('focusin', onFocusIn);
    stops.replaceChildren();
    ticks.remove();
    turn.classList.remove('is-ring', 'is-waiting');
    turn.style.removeProperty('--rail-w');
    turn.style.removeProperty('--rail-step');
    turn.style.removeProperty('--rail-track');
    ring.style.transform = '';
    items.forEach((item) => {
      item.style.transform = '';
      item.style.opacity = '';
      item.style.pointerEvents = '';
      item.style.removeProperty('--face');
      item.style.removeProperty('--side');
      item.style.removeProperty('--pop');
      item.style.removeProperty('--lean');
    });
  };

  const home = homeSlot(recallFront(count), count) * stepPx;
  turn.scrollLeft = home;
  lastLeft = turn.scrollLeft;
  lastTime = performance.now();
  draw(lastTime);

  // Proof before use. The ring is right only if the box really scrolled to
  // the middle turn, the stage is still pinned at the box's left edge, and
  // the front print is in the middle of the box where a visitor can see
  // it. A browser that sizes, pins or draws these boxes another way gets
  // the flat row back, never an empty band.
  const box = turn.getBoundingClientRect();
  const front =
    items[Math.round(home / stepPx) % count].getBoundingClientRect();
  const scrolled = Math.abs(turn.scrollLeft - home) <= 1;
  const pinned = Math.abs(stage.getBoundingClientRect().left - box.left) <= 1;
  const seen =
    front.width > 0 &&
    Math.abs(front.left + front.width / 2 - (box.left + box.width / 2)) <=
      width / 4 &&
    front.top >= box.top - 40 &&
    front.bottom <= box.bottom + 40;
  if (!scrolled || !pinned || !seen) {
    stop();
    return stop;
  }

  turn.addEventListener('scroll', onScroll, {passive: true});
  turn.addEventListener('scrollend', rest);
  turn.addEventListener('touchstart', onTouchStart, {passive: true});
  turn.addEventListener('touchend', onTouchEnd, {passive: true});
  turn.addEventListener('touchcancel', onTouchEnd, {passive: true});
  turn.addEventListener('focusin', onFocusIn);

  // The pictures of the prints at the back wait for the page to finish
  // loading, so they do not compete with the hero.
  if (document.readyState === 'complete') pictures.all();
  else window.addEventListener('load', pictures.all, {once: true});

  // The entrance, once a visit: the ring waits a quarter turn away and
  // sweeps into place when most of it is in view. A ring that starts out
  // of sight below the hero also fades in; one that is already on screen
  // must not blink, so it only turns. The observer watches the swipe box,
  // a plain block in the page, not the pinned stage inside it.
  if (!recall(MET_KEY) && 'IntersectionObserver' in window) {
    intro = INTRO_SWEEP;
    if (box.top >= window.innerHeight || box.bottom <= 0) {
      turn.classList.add('is-waiting');
    }
    watcher = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        watcher?.disconnect();
        watcher = null;
        remember(MET_KEY, '1');
        turn.classList.remove('is-waiting');
        introStart = performance.now();
        wake();
      },
      {threshold: 0.6},
    );
    watcher.observe(turn);
    draw(performance.now());
  }

  return stop;
}
