import {useEffect, useLayoutEffect} from 'react';
import {useLocation} from 'react-router';
import {inkPageName, openInkPage} from '~/lib/ink/view';

const useBeforePaint = typeof document === 'undefined' ? useEffect : useLayoutEffect;

/** Drawings that are part of the page: a still page has them too, finished. */
const LASTING = '[data-ink-thread], [data-ink-drawing]';

const inkCode = () => import('~/lib/ink/page');

// The page we landed on is waiting to be drawn: fetch the code at once, not
// only when the whole app has started.
if (typeof document !== 'undefined' && document.documentElement.dataset.ink === 'draw')
  inkCode()
    .then(({prepareInk}) => prepareInk())
    // It is asked for again below, where a failure shows the page finished.
    .catch(() => {});

/**
 * Draws the page that is open, in brush and ink (app/lib/ink). The drawing
 * code is fetched only where there is something to draw, and never on the
 * landing page.
 */
export function InkPage() {
  const {pathname, search} = useLocation();
  const page = inkPageName({pathname, search});

  useBeforePaint(() => {
    openInkPage({pathname, search});
    // Not again for a filter or a sorting: it is the same page.
  }, [page]);

  useEffect(() => {
    const moving = document.documentElement.hasAttribute('data-ink');
    if (pathname === '/' || !(moving || document.querySelector(LASTING))) return;
    let gone = false;
    let stop: (() => void) | undefined;
    inkCode()
      .then(({startInk}) => {
        if (!gone) stop = startInk();
      })
      // Without the drawing code nothing may stay hidden.
      .catch(() => {
        if (moving) document.documentElement.setAttribute('data-ink', 'done');
      });
    return () => {
      gone = true;
      stop?.();
    };
  }, [page, pathname]);

  return null;
}
