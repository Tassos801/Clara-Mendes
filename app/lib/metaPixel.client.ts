import {normalizeMetaPixelIds} from './metaPixel.ts';

type Fbq = ((...args: unknown[]) => void) & {
  allowDuplicatePageViews?: boolean;
  callMethod?: (...args: unknown[]) => void;
  disablePushState?: boolean;
  loaded?: boolean;
  push?: Fbq;
  queue: unknown[];
  version?: string;
};

type RuntimeScript = {async: boolean; src: string};

export type MetaPixelRuntime = {
  document: {
    createElement: (tagName: 'script') => RuntimeScript;
    head: {appendChild: (node: RuntimeScript) => unknown};
  };
  window: {_fbq?: Fbq; fbq?: Fbq; __claraMetaPixelIds?: string[]};
};

export const META_PIXEL_SCRIPT =
  'https://connect.facebook.net/en_US/fbevents.js';

export function getBrowserMetaPixelRuntime(): MetaPixelRuntime | null {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return null;
  }
  return {
    document: document as unknown as MetaPixelRuntime['document'],
    window: window as unknown as MetaPixelRuntime['window'],
  };
}

/**
 * Meta's base code: a queueing `fbq` stub, the fbevents.js script, then one
 * `init` per dataset. Every later `track` goes to all of them. Runs once per
 * page load; returns false without a valid id.
 */
export function initializeMetaPixels(
  pixelIds: readonly string[],
  runtime = getBrowserMetaPixelRuntime(),
) {
  const ids = normalizeMetaPixelIds(pixelIds.join(','));
  if (!ids.length || !runtime) return false;
  const win = runtime.window;
  if (win.__claraMetaPixelIds) return true;
  win.__claraMetaPixelIds = ids;

  if (!win.fbq) {
    const fbq = function (...args: unknown[]) {
      if (fbq.callMethod) fbq.callMethod(...args);
      else fbq.queue.push(args);
    } as Fbq;
    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = '2.0';
    fbq.queue = [];
    win.fbq = fbq;
    win._fbq = win._fbq ?? fbq;

    const script = runtime.document.createElement('script');
    script.async = true;
    script.src = META_PIXEL_SCRIPT;
    runtime.document.head.appendChild(script);
  }

  // fbevents.js otherwise fires its own PageView on every history
  // pushState/replaceState; MetaPixelAnalytics already tracks PageView on
  // Hydrogen's PAGE_VIEWED, so it stays the single owner of page views.
  win.fbq.disablePushState = true;
  // It also drops every PageView after a pixel's first one, until the page is
  // loaded again; in this shop a visitor moves on without a load. The views
  // are already counted once each (`lastViews` in MetaPixelAnalytics).
  win.fbq.allowDuplicatePageViews = true;
  for (const id of ids) win.fbq('init', id);
  return true;
}

export function trackMetaEvent(
  event: 'AddToCart' | 'PageView' | 'ViewContent',
  parameters?: Record<string, unknown>,
  runtime = getBrowserMetaPixelRuntime(),
) {
  const fbq = runtime?.window.__claraMetaPixelIds ? runtime.window.fbq : null;
  if (!fbq) return false;
  if (parameters) fbq('track', event, parameters);
  else fbq('track', event);
  return true;
}

/** The visitor changed marketing consent after the pixel loaded. */
export function setMetaConsent(
  granted: boolean,
  runtime = getBrowserMetaPixelRuntime(),
) {
  const fbq = runtime?.window.__claraMetaPixelIds ? runtime.window.fbq : null;
  fbq?.('consent', granted ? 'grant' : 'revoke');
  return Boolean(fbq);
}
