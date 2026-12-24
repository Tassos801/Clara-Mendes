/**
 * Draws a page as it is read. The black lines and frames follow the scroll,
 * forwards and back; headings, arrows and pictures are drawn once, when they
 * come into view; and a drawing trembles while the pointer is on it.
 *
 * It only sets attributes and custom properties on what the page already
 * has: app/styles/ink.css says what they look like, and without them
 * everything is finished.
 */
import {drawOnPlane, drawPicture, outlineOf, wakePicture, type InkDrawing} from './picture';

/** Frames whose lines are a black ground showing between their cells. */
export const INK_FRAMES = [
  '.sf-set',
  '.sf-room',
  '.sf-artists > ul',
  '.sp-story',
  '.sp-cells',
  '.artists-letter',
  '.artists-clothing .artists-list',
  '.clothing-lines-list',
  '.contact-channels',
  '.gifts-christmas',
  '.kot-ledger-list',
  '.os-cells',
  '.os-close',
  '.os-letter',
  '.pastel-forms__product',
  '.pastel-forms__series',
  '.policies-list',
  '.search-artists ul',
  '.your-sky-close',
  '.your-sky-closer',
  '.your-sky-hours ul',
  '.your-sky-occasions ul',
] as const;

/** A single black line with its coloured tab, over a section. */
export const INK_LINES = [
  '.sp-line',
  '.sf-artists',
  '.sf-place',
  '.artists-group-title',
] as const;

const RULES = [...INK_FRAMES, ...INK_LINES].join(',');
const MARKS = ':is(h1, h2):has(i), .ink-arrow, .ph .sf-plane--yellow, .site-footer';
const PICTURES = '[data-ink-picture]';

type Stop = () => void;

/** The header's logo is drawn by then: ink.css has its times. */
const LOGO_MS = 1500;
/** The planes at the top of a page fill in first; then they are drawn on. */
const PLANE_MS = 600;

/** Of the sizes a picture may have for phone and computer, the one in use. */
const shownImage = (picture: Element) =>
  [...picture.querySelectorAll('img')].find((one) => one.clientWidth > 0);

/**
 * Finds the outlines of the pictures on the first screen while the app is
 * still starting. It only reads the page: nothing may change before React
 * has taken it over.
 */
export function prepareInk() {
  if (document.documentElement.getAttribute('data-ink') !== 'draw') return;
  for (const picture of document.querySelectorAll(PICTURES)) {
    if (picture.getBoundingClientRect().top > window.innerHeight) continue;
    const image = shownImage(picture);
    if (image) void outlineOf(image);
  }
}

export function startInk(): Stop {
  const root = document.documentElement;
  const main = document.querySelector<HTMLElement>('main');
  if (!main) return () => {};
  root.setAttribute('data-ink-on', '');
  // None for a visitor who asks for less motion: what follows is then still.
  const mode = root.getAttribute('data-ink');
  const stops: Stop[] = mode ? [wakeUnderPointer(main)] : [];
  if (mode === 'draw' || mode === 'marks') {
    const scans = [drawMarks(document.body)];
    if (mode === 'draw') scans.push(drawRules(main), drawPictures(main));
    stops.push(...scans.map(({stop}) => stop));
    stops.push(watch(main, () => scans.forEach(({scan}) => scan())));
  }
  if (mode !== 'marks') stops.push(drawPlanes(main, mode));
  // Once the logo has been drawn it rests, and can be woken like the rest.
  const logo = window.setTimeout(() => root.removeAttribute('data-ink-first'), LOGO_MS);
  stops.push(() => window.clearTimeout(logo));
  let gone = false;
  if (main.querySelector('[data-ink-thread]'))
    void import('./thread').then(({startThread}) => {
      if (!gone) stops.push(startThread(main, mode === 'draw'));
    });
  return () => {
    gone = true;
    stops.forEach((stop) => stop());
  };
}

/** Calls back, once per frame, when the page gets new content (a filter, a late row). */
function watch(main: HTMLElement, onChange: () => void): Stop {
  let frame = 0;
  const observer = new MutationObserver(() => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      onChange();
    });
  });
  observer.observe(main, {childList: true, subtree: true});
  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
  };
}

/** Elements the page gets, now and later, each handed over once. */
function eachNew(scope: HTMLElement, selector: string, meet: (element: HTMLElement) => void) {
  const met = new WeakSet<Element>();
  return () => {
    for (const element of scope.querySelectorAll<HTMLElement>(selector)) {
      if (met.has(element)) continue;
      met.add(element);
      meet(element);
    }
  };
}

/** Underlines, arrows and circles: once, as they come up the screen. */
function drawMarks(scope: HTMLElement) {
  const timers = new Set<number>();
  const observer = new IntersectionObserver(
    (entries) => {
      entries
        .filter(({isIntersecting}) => isIntersecting)
        .forEach(({target}, order) => {
          observer.unobserve(target);
          const timer = window.setTimeout(
            () => {
              timers.delete(timer);
              target.setAttribute('data-inked', '');
            },
            100 + Math.min(order, 8) * 60,
          );
          timers.add(timer);
        });
    },
    {rootMargin: '0px 0px -10% 0px'},
  );
  const scan = eachNew(scope, MARKS, (element) => observer.observe(element));
  scan();
  return {
    scan,
    stop: () => {
      observer.disconnect();
      timers.forEach((timer) => window.clearTimeout(timer));
    },
  };
}

/** Outline first, then paint: once, one picture shortly after the other. */
function drawPictures(main: HTMLElement) {
  const drawings = new Set<InkDrawing>();
  const observer = new IntersectionObserver(
    (entries) => {
      entries
        .filter(({isIntersecting}) => isIntersecting)
        .forEach(({target}, order) => {
          observer.unobserve(target);
          const lift = () => target.setAttribute('data-inked', '');
          const image = shownImage(target);
          if (!image) return lift();
          const drawing = drawPicture(image, {delay: Math.min(order, 5) * 60, lift});
          drawings.add(drawing);
          void drawing.done.then(() => drawings.delete(drawing));
        });
    },
    {rootMargin: '0px 0px -6% 0px', threshold: 0.12},
  );
  const scan = eachNew(main, PICTURES, (element) => observer.observe(element));
  scan();
  return {
    scan,
    stop: () => {
      observer.disconnect();
      drawings.forEach((drawing) => drawing.stop());
    },
  };
}

/** A work in ink on the yellow plane of a page that has no picture. */
function drawPlanes(main: HTMLElement, mode: string | null): Stop {
  const stops = [...main.querySelectorAll<HTMLElement>('[data-ink-drawing]')].map((plane) => {
    const drawing = drawOnPlane(plane, plane.dataset.inkDrawing!, {
      delay: PLANE_MS,
      still: mode !== 'draw',
    });
    let rest: Stop | undefined;
    const wake = (event: PointerEvent) => {
      if (mode && event.pointerType === 'mouse') rest = drawing.wake();
    };
    const sleep = () => {
      rest?.();
      rest = undefined;
    };
    plane.addEventListener('pointerenter', wake);
    plane.addEventListener('pointerleave', sleep);
    return () => {
      plane.removeEventListener('pointerenter', wake);
      plane.removeEventListener('pointerleave', sleep);
      sleep();
      drawing.stop();
    };
  });
  return () => stops.forEach((stop) => stop());
}

/**
 * How much of a line or a frame is drawn, from 0 to 1, when its top is `top`
 * pixels down a window of `view` pixels: it starts as it comes in at the
 * bottom and is complete a little past the middle. What is taller than the
 * window goes on being drawn while it is read.
 */
export function ruleProgress(top: number, height: number, view: number) {
  const distance = view * 0.42 + Math.max(0, height - view * 0.55) * 0.9;
  return Math.min(1, Math.max(0, (view * 0.97 - top) / distance));
}

/** Lines on the first screen have no scroll to follow: they take this long. */
const FIRST_SCREEN_MS = 550;

function drawRules(main: HTMLElement) {
  const began = performance.now() + 100;
  const near = new Set<HTMLElement>();
  /** Those already on screen when the page opened. */
  const early = new WeakSet<HTMLElement>();
  let opening = true;
  let frame = 0;

  const measure = () => {
    frame = 0;
    const view = window.innerHeight;
    const share = Math.min(1, Math.max(0, (performance.now() - began) / FIRST_SCREEN_MS));
    // All positions first, then all changes: one layout per frame.
    const drawn = [...near].map((rule) => {
      const {height, top, width} = rule.getBoundingClientRect();
      const scrolled = ruleProgress(top, height, view);
      return {
        rule,
        slant: width > height * 1.5 ? 112 : 150,
        value: early.has(rule) ? Math.max(scrolled, 1 - (1 - share) ** 2) : scrolled,
      };
    });
    for (const {rule, slant, value} of drawn) {
      if (value >= 1) {
        rule.setAttribute('data-inked', '');
        rule.style.removeProperty('--drawn');
        continue;
      }
      rule.style.setProperty('--drawn', value.toFixed(4));
      rule.style.setProperty('--slant', `${slant}deg`);
      rule.removeAttribute('data-inked');
    }
    if (share < 1) ask();
  };
  const ask = () => {
    if (!frame) frame = requestAnimationFrame(measure);
  };

  const observer = new IntersectionObserver(
    (entries) => {
      for (const {isIntersecting, target} of entries) {
        const rule = target as HTMLElement;
        if (isIntersecting) {
          if (opening && rule.getBoundingClientRect().top < window.innerHeight * 0.97)
            early.add(rule);
          near.add(rule);
        } else {
          near.delete(rule);
          // Left upwards, however fast: drawn. Left downwards: not begun.
          const above = rule.getBoundingClientRect().bottom < 0;
          rule.style.removeProperty('--drawn');
          rule.toggleAttribute('data-inked', above);
        }
      }
      opening = false;
      ask();
    },
    {rootMargin: '4% 0px'},
  );
  const scan = eachNew(main, RULES, (element) => observer.observe(element));
  scan();
  window.addEventListener('scroll', ask, {passive: true});
  window.addEventListener('resize', ask);
  return {
    scan,
    stop: () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', ask);
      window.removeEventListener('resize', ask);
    },
  };
}

/** Long enough that a pointer crossing the page on its way wakes nothing. */
const REST_MS = 110;
/** A tap has no end to wait for: the outline stays this long. */
const TAP_MS = 1700;

/**
 * A picture's outline comes back over it, trembling, while a mouse rests on
 * it, or for a moment after it was tapped.
 */
function wakeUnderPointer(main: HTMLElement): Stop {
  let host: HTMLElement | null = null;
  let timer = 0;
  let sleep: Stop | undefined;
  let touched = false;
  const leave = () => {
    window.clearTimeout(timer);
    sleep?.();
    sleep = undefined;
    host = null;
  };
  const pictureUnder = (event: Event) =>
    (event.target as Element | null)?.closest<HTMLElement>(PICTURES) ?? null;
  const wake = (picture: HTMLElement) => {
    // One that is still being drawn has its own hands busy.
    if (picture.querySelector('.ink-sheet')) return;
    const image = shownImage(picture);
    if (image?.complete) sleep = wakePicture(image);
  };
  const over = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    const next = pictureUnder(event);
    if (next === host) return;
    leave();
    host = next;
    if (next) timer = window.setTimeout(() => wake(next), REST_MS);
  };
  const down = (event: PointerEvent) => {
    touched = event.pointerType !== 'mouse';
  };
  const tap = (event: MouseEvent) => {
    const picture = touched ? pictureUnder(event) : null;
    if (!picture) return;
    leave();
    wake(picture);
    timer = window.setTimeout(leave, TAP_MS);
  };
  main.addEventListener('pointerover', over);
  main.addEventListener('pointerleave', leave);
  main.addEventListener('pointerdown', down);
  main.addEventListener('click', tap);
  return () => {
    main.removeEventListener('pointerover', over);
    main.removeEventListener('pointerleave', leave);
    main.removeEventListener('pointerdown', down);
    main.removeEventListener('click', tap);
    leave();
  };
}
