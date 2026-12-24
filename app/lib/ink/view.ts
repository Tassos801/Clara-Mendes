/**
 * Which pages draw themselves, and when. The first time a page is opened in a
 * visit it is drawn; after that it stands there finished. The landing page is
 * never drawn, pages where people buy only get the small marks, and a visitor
 * who asks for less motion gets everything finished.
 *
 * The answer is `data-ink` on <html>, which app/styles/ink.css reads:
 *   draw   frames, colour planes, pictures and marks wait to be drawn
 *   marks  only the small marks do
 *   done   nothing waits
 *   (none) no script, less motion, or the landing page: the same as done
 */
export type InkMode = 'draw' | 'marks' | 'done';

const SEEN_KEY = 'cm-ink';
/** Pages where people buy: photographs, prices and buttons never wait. */
const BUYING = /^\/(products\/|cart(\/|$)|account|discount\/)/;
/** Whoever has a connection slower than this gets the page without a drawing. */
const PATIENCE_MS = 3000;

/** A kind of piece and the full list are pages of their own; a filter is not. */
const KIND = /[?&](?:type|view)=([^&]+)/;

type Address = {pathname: string; search: string};

/** The name a page is remembered by. */
export function inkPageName({pathname, search}: Address): string {
  const kind = KIND.exec(search);
  return kind ? `${pathname}?${kind[1]}` : pathname;
}

export function inkModeFor(address: Address, seen: readonly string[]): InkMode | null {
  if (address.pathname === '/') return null;
  if (seen.includes(inkPageName(address))) return 'done';
  return BUYING.test(address.pathname) ? 'marks' : 'draw';
}

/**
 * Runs in <head>, before the first paint, so a page never shows itself
 * finished and then starts again. It repeats inkModeFor in plain old
 * JavaScript; scripts/ink.node-test.mjs holds the two together. If the app
 * has not started drawing in time, it gives up and shows the page finished.
 */
export const INK_BOOT_SCRIPT = `(function(){try{var d=document.documentElement,p=location.pathname,c=navigator.connection;if(p==='/'||!window.IntersectionObserver||matchMedia('(prefers-reduced-motion: reduce)').matches)return;var k=${KIND}.exec(location.search),n=k?p+'?'+k[1]:p,s=[];try{s=JSON.parse(sessionStorage.getItem('${SEEN_KEY}'))||[]}catch(e){}if(c&&c.saveData||navigator.deviceMemory<2)s=[n];d.setAttribute('data-ink',s.indexOf(n)>-1?'done':${BUYING}.test(p)?'marks':'draw');if(!s.length)d.setAttribute('data-ink-first','');setTimeout(function(){if(!d.hasAttribute('data-ink-on'))d.setAttribute('data-ink','done')},${PATIENCE_MS})}catch(e){}})()`;

/** The page that is open. React runs effects twice while developing. */
let open: {name: string; mode: InkMode | null} | undefined;

function readSeen(): string[] {
  try {
    const seen: unknown = JSON.parse(sessionStorage.getItem(SEEN_KEY) ?? '[]');
    return Array.isArray(seen) ? seen.filter((path) => typeof path === 'string') : [];
  } catch {
    return [];
  }
}

/** Sets the page's mode and remembers that it has been opened in this visit. */
export function openInkPage(address: Address): InkMode | null {
  const name = inkPageName(address);
  if (open?.name === name) return open.mode;
  const root = document.documentElement;
  const first = !open;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const seen = readSeen();
  let mode = calm ? null : inkModeFor(address, seen);
  // The page we landed on: the script in <head> has decided already, and may
  // have given up waiting.
  if (first) mode = root.getAttribute('data-ink') as InkMode | null;
  else root.removeAttribute('data-ink-first');
  open = {name, mode};
  if (mode) root.setAttribute('data-ink', mode);
  else root.removeAttribute('data-ink');
  root.removeAttribute('data-ink-on');
  if (address.pathname !== '/' && !seen.includes(name))
    try {
      sessionStorage.setItem(SEEN_KEY, JSON.stringify([...seen, name]));
    } catch {
      // Storage is off: the page is drawn again next time.
    }
  return mode;
}
