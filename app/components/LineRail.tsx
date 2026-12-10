import {useEffect, useRef} from 'react';
import {Link} from 'react-router';
import type {LineRailEntry} from '~/lib/lineRail';
import {
  LINE_RAIL_RING_MIN,
  LINE_RAIL_RING_QUERY,
  startLineRailRing,
} from '~/lib/lineRailRing';

/**
 * The product lines as a row of story circles under the homepage hero (a
 * round photo in a gradient ring, as in Instagram's story row; the owner's
 * choice of 8 Dec 2026, replacing the square paper mounts): one centred row
 * on desktop, a swipe row on tablets and narrow windows whose last visible
 * circle is cut at the edge so the row reads as scrollable, and on phones a
 * ring the visitor turns by swiping (lineRailRing.ts). Each link is named
 * by its label, so the photo in the circle is decorative.
 */
export function LineRail({entries}: {entries: readonly LineRailEntry[]}) {
  const turnRef = useRef<HTMLDivElement | null>(null);
  const count = entries.length;

  // The server sends the flat row. A phone swaps it for the ring after
  // hydration and gets the row back if it stops being one (a rotated
  // screen, a mouse plugged in, reduced motion switched on).
  useEffect(() => {
    const turn = turnRef.current;
    const band = turn?.parentElement;
    if (!turn || !band || count < LINE_RAIL_RING_MIN) return;

    const phone = window.matchMedia(LINE_RAIL_RING_QUERY);
    let stop: (() => void) | null = null;
    let width = 0;

    const sync = () => {
      stop?.();
      stop = phone.matches ? startLineRailRing(turn) : null;
      width = band.clientWidth;
    };

    // The ring is measured in px, so a new width builds it again.
    const resized = new ResizeObserver(() => {
      if (stop && band.clientWidth !== width) sync();
    });

    sync();
    phone.addEventListener('change', sync);
    resized.observe(band);

    return () => {
      phone.removeEventListener('change', sync);
      resized.disconnect();
      stop?.();
    };
  }, [count]);

  if (!count) return null;

  return (
    <nav aria-label="Shop by line" className="line-rail">
      <style suppressHydrationWarning>{lineRailCss}</style>
      {/* turn, sweep and stage are boxes only while the phone ring runs. */}
      <div className="line-rail__turn" ref={turnRef}>
        <div className="line-rail__sweep">
          <div className="line-rail__stage">
            <ul className="line-rail__list">
              {entries.map((entry, index) => (
                <li className="line-rail__item" key={entry.key}>
                  <Link className="line-rail__link" prefetch="intent" to={entry.href}>
                    <span className="line-rail__mount">
                      {/* The window clips the hover zoom inside the paper inset.
                          Lazy loading is for the flat row; the phone ring
                          fetches its own pictures (ringPictureFetcher). */}
                      <span className="line-rail__window">
                        <img
                          alt=""
                          decoding="async"
                          height={entry.image.height}
                          loading={index < 2 ? 'eager' : 'lazy'}
                          src={entry.image.src}
                          style={
                            entry.objectPosition
                              ? {objectPosition: entry.objectPosition}
                              : undefined
                          }
                          width={entry.image.width}
                        />
                      </span>
                    </span>
                    <span className="line-rail__label">{entry.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          {/* The swipe track; lineRailRing.ts fills it with snap stops. */}
          <div aria-hidden="true" className="line-rail__stops" />
        </div>
      </div>
    </nav>
  );
}

const lineRailCss = `
.line-rail {
  background: var(--color-oat, #f4f0e8);
  padding: clamp(28px, 4vw, 44px) clamp(16px, 2.5vw, 48px);
}

/* Sized so thirteen prints fit one row from 1200px, a desktop scrollbar
   included: 74px mounts there, 120px from about 1970px. */
.line-rail__list {
  --mount: clamp(74px, 6.1vw, 120px);
  display: flex;
  gap: clamp(13px, 1.1vw, 36px);
  justify-content: center;
  list-style: none;
  margin: 0;
  padding: 0;
}

/* The label is centred under its circle, as under an Instagram story. */
.line-rail__link {
  align-items: center;
  color: var(--color-ink);
  display: flex;
  flex-direction: column;
  gap: 12px;
  text-decoration: none;
}

.line-rail__link:focus-visible {
  border-radius: 8px;
  outline: 2px solid var(--color-ink);
  outline-offset: 4px;
}

/* A story circle, as in Instagram's story row: the photo in a circle, a
   gradient ring round it and a clear gap between the two. The gap is
   transparent, so the band (or the phone ring's light) shows through. */
.line-rail__mount {
  --story-ring: 3px;
  border-radius: 50%;
  box-sizing: border-box;
  display: block;
  height: var(--mount);
  padding: calc(var(--story-ring) + 3px);
  position: relative;
  width: var(--mount);
}

/* The ring: a gradient disc masked to its outer 3px. It turns half a
   circle on hover, as a story ring spins while a story opens. */
.line-rail__mount::before {
  background: linear-gradient(45deg, #f6c25a, #ee8a3c 28%, #dc4470 62%, #9640a8);
  border-radius: 50%;
  content: "";
  inset: 0;
  -webkit-mask-image: radial-gradient(farthest-side, transparent calc(100% - var(--story-ring) - 0.5px), #000 calc(100% - var(--story-ring)));
  mask-image: radial-gradient(farthest-side, transparent calc(100% - var(--story-ring) - 0.5px), #000 calc(100% - var(--story-ring)));
  pointer-events: none;
  position: absolute;
  transition: transform 700ms cubic-bezier(0.25, 1, 0.5, 1);
}

/* clip-path, not only the radius: WebKit lets a transformed picture
   escape a rounded overflow box. */
.line-rail__window {
  border-radius: 50%;
  clip-path: circle(50%);
  display: block;
  height: 100%;
  overflow: hidden;
  width: 100%;
}

.line-rail__window img {
  display: block;
  height: 100%;
  object-fit: cover;
  transition: transform 600ms cubic-bezier(0.25, 1, 0.5, 1);
  width: 100%;
}

.line-rail__link:hover .line-rail__mount::before,
.line-rail__link:focus-visible .line-rail__mount::before {
  transform: rotate(180deg);
}

.line-rail__link:hover img,
.line-rail__link:focus-visible img {
  transform: scale(1.04);
}

.line-rail__label {
  font-family: var(--sans);
  font-size: var(--text-base);
  font-weight: 500;
  letter-spacing: 0.01em;
  line-height: 1.2;
  white-space: nowrap;
}

/* From 1200px to 1559px the mounts are 74px to 95px wide. One type step
   down keeps the longest label ("Book Nooks") close to its mount. */
@media (min-width: 1200px) and (max-width: 1559px) {
  .line-rail__label {
    font-size: var(--text-sm);
  }
}

/* In the one-row layout each print is exactly as wide as its mount, so
   the thirteen stay evenly spaced and the row's width does not depend on
   the labels. A label wider than its mount ("Book Nooks" at 1200px) runs
   a few pixels into the gaps on both sides, centred. */
@media (min-width: 1200px) {
  .line-rail__link {
    width: var(--mount);
  }
}

/* Below 1200px thirteen desktop prints no longer fit, so the row swipes. */
@media (max-width: 1199px) {
  .line-rail {
    padding: 20px 0;
  }

  /* The block padding keeps the focus outline inside the scroll box. */
  .line-rail__list {
    --mount: 88px;
    gap: 16px;
    justify-content: flex-start;
    overflow-x: auto;
    padding: 8px 0 8px 20px;
    scroll-padding-inline: 20px;
    scroll-snap-type: x mandatory;
    scrollbar-width: none;
    -webkit-overflow-scrolling: touch;
  }

  .line-rail__list::-webkit-scrollbar {
    display: none;
  }

  .line-rail__item {
    flex: 0 0 auto;
    scroll-snap-align: start;
  }

  /* Auto margins centre a row that fits and fall to 0 once it overflows. */
  .line-rail__item:first-child {
    margin-left: auto;
  }

  /* End padding of a scroll box is not scrollable everywhere; the item's is. */
  .line-rail__item:last-child {
    margin-right: auto;
    padding-right: 20px;
  }
}

/* A mouse cannot swipe: a narrow desktop window gets a thin scrollbar. */
@media (max-width: 1199px) and (hover: hover) and (pointer: fine) {
  .line-rail__list {
    scrollbar-color: var(--color-clay) transparent;
    scrollbar-width: thin;
  }

  .line-rail__list::-webkit-scrollbar {
    display: block;
    height: 6px;
  }

  .line-rail__list::-webkit-scrollbar-thumb {
    background: var(--color-clay);
    border-radius: 3px;
  }
}

/* The ring's wrappers have no boxes of their own in the flat row. */
.line-rail__turn,
.line-rail__sweep,
.line-rail__stage {
  display: contents;
}

.line-rail__stops {
  display: none;
}

/* Phones (the query of LINE_RAIL_RING_QUERY): the band is as tall as the
   ring before the ring starts, so nothing below it moves when it does.
   --ring-mount keeps both neighbours of the front print inside a 320px
   screen. */
@media (max-width: 767px) and (pointer: coarse) and (prefers-reduced-motion: no-preference) {
  .line-rail {
    --ring-mount: clamp(96px, 30vw, 112px);
    min-height: calc(var(--ring-mount) + 120px);
  }
}

/* The ring (lineRailRing.ts sets .is-ring, --rail-w, --rail-step and
   --rail-track). The wrapper is the swipe box: its only real width is the
   empty track. */
.line-rail__turn.is-ring {
  display: block;
  overflow-x: auto;
  overflow-y: hidden;
  overscroll-behavior-x: contain;
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
}

.line-rail__turn.is-ring::-webkit-scrollbar {
  display: none;
}

/* Stage and track share one grid cell, so the stage lies over the track.
   The width is the track's length in px: with max-content WebKit makes
   this box one screen wide and the stage cannot stay pinned. */
.line-rail__turn.is-ring .line-rail__sweep {
  display: grid;
  grid-template-columns: var(--rail-track);
  width: var(--rail-track);
}

/* Pinned to the box's left edge for the whole length of the track. The
   prints at the screen's edges melt into the band instead of being cut. */
.line-rail__turn.is-ring .line-rail__stage {
  display: block;
  grid-area: 1 / 1;
  height: calc(var(--ring-mount, 112px) + 80px);
  justify-self: start;
  left: 0;
  -webkit-mask-image: linear-gradient(90deg, transparent, #000 30px, #000 calc(100% - 30px), transparent);
  mask-image: linear-gradient(90deg, transparent, #000 30px, #000 calc(100% - 30px), transparent);
  overflow: hidden;
  perspective: 720px;
  perspective-origin: 50% 38%;
  position: sticky;
  transition: opacity 700ms ease, transform 900ms cubic-bezier(0.2, 0.7, 0.2, 1);
  width: var(--rail-w);
  z-index: 1;
}

/* Before its entrance the ring waits out of sight. The stage fades, never
   the list: opacity on the list would flatten its 3D scene. */
.line-rail__turn.is-ring.is-waiting .line-rail__stage {
  opacity: 0;
  transform: translateY(18px);
  transition: none;
}

/* A pool of light on the band behind the front print. */
.line-rail__turn.is-ring .line-rail__stage::before {
  background: radial-gradient(closest-side, rgb(255 255 255 / 0.85), rgb(255 255 255 / 0));
  content: "";
  height: 210px;
  left: 50%;
  margin-left: -150px;
  pointer-events: none;
  position: absolute;
  top: -26px;
  width: 300px;
}

/* overflow must be visible: a scroll box cannot hold a 3D scene. */
.line-rail__turn.is-ring .line-rail__list {
  --mount: var(--ring-mount, 112px);
  display: block;
  height: 100%;
  overflow: visible;
  padding: 0;
  position: relative;
  scroll-snap-type: none;
  transform-style: preserve-3d;
}

.line-rail__turn.is-ring .line-rail__item {
  left: 50%;
  margin: 0 0 0 calc(var(--mount) / -2);
  padding: 0;
  position: absolute;
  scroll-snap-align: none;
  top: 20px;
  width: var(--mount);
}

/* The prints hang from a point above the mount: --lean swings them when
   the ring is turned fast (lineRailRing.ts). */
.line-rail__turn.is-ring .line-rail__link {
  align-items: center;
  gap: 10px;
  transform: rotate(var(--lean, 0deg));
  transform-origin: 50% -30px;
}

/* --pop is 1 on the front print and 0 on the others; --face is 1 on a
   print seen head-on and falls to 0 as it turns side-on. The front circle
   takes a deeper shadow. */
.line-rail__turn.is-ring .line-rail__item .line-rail__link .line-rail__mount {
  box-shadow: 0 calc(6px + 10px * var(--pop, 0)) calc(14px + 14px * var(--pop, 0)) -8px
    rgb(58 44 30 / calc(0.16 + 0.22 * var(--pop, 0)));
}

/* A circle turned away takes less light. */
.line-rail__turn.is-ring .line-rail__mount::after {
  background: rgb(46 36 26 / calc((1 - var(--face, 1)) * 0.4));
  border-radius: 50%;
  content: "";
  inset: 0;
  pointer-events: none;
  position: absolute;
}

/* The picture sits a little behind its mount: it is cut 12% larger and
   slides against the turn (--side runs from -1 at the left to 1 at the
   right). The selector outweighs the hover rules. */
.line-rail__turn.is-ring .line-rail__item .line-rail__window img {
  transform: scale(1.12) translateX(calc(var(--side, 0) * -5%));
  transition: none;
}

/* The front print's name is full size and solid, its neighbours' names a
   step smaller and lighter. The two prints at the edges, seen almost
   side-on, keep their picture and lose their squeezed label. */
.line-rail__turn.is-ring .line-rail__label {
  opacity: clamp(0, calc((var(--face, 1) - 0.5) * 2.2), 1);
  transform: translateY(calc((1 - var(--pop, 0)) * -2px)) scale(calc(0.9 + 0.12 * var(--pop, 0)));
  transform-origin: 50% 0;
}

/* One tick for each line; the long one is the line in front (--on). */
.line-rail__ticks {
  bottom: 9px;
  display: flex;
  gap: 5px;
  justify-content: center;
  left: 0;
  pointer-events: none;
  position: absolute;
  right: 0;
}

.line-rail__tick {
  background: var(--color-ink);
  border-radius: 2px;
  height: 3px;
  opacity: calc(0.16 + 0.64 * var(--on, 0));
  width: calc(4px + 14px * var(--on, 0));
}

.line-rail__turn.is-ring .line-rail__stops {
  display: flex;
  grid-area: 1 / 1;
}

.line-rail__stop {
  flex: 0 0 var(--rail-step);
  height: 1px;
  scroll-snap-align: start;
}

/* A tap leaves :hover stuck on touch screens; the ring and photo rest. */
@media (hover: none) {
  .line-rail__link:hover:not(:focus-visible) .line-rail__mount::before {
    transform: none;
  }

  .line-rail__link:hover:not(:focus-visible) img {
    transform: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .line-rail__mount::before,
  .line-rail__window img {
    transition: none;
  }

  .line-rail__link:hover .line-rail__mount::before,
  .line-rail__link:focus-visible .line-rail__mount::before,
  .line-rail__link:hover img,
  .line-rail__link:focus-visible img {
    transform: none;
  }
}
`;
