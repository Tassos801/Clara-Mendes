import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const shellSkipLink = () =>
  readFileSync(path.join(ROOT, 'app/components/ClaraShell.tsx'), 'utf8');
const homepageSource = readFileSync(
  path.join(ROOT, 'app/routes/_index.tsx'),
  'utf8',
);

function getPhoneCss() {
  const start = homepageSource.indexOf('@media (max-width: 768px) {');
  assert.notEqual(start, -1, 'missing the phone viewport treatment');
  return homepageSource.slice(start, homepageSource.indexOf('@media', start + 10));
}

function getShortMobileCss() {
  const start = homepageSource.indexOf(
    '@media (max-width: 768px) and (max-height: 680px)',
  );
  const end = homepageSource.indexOf('@media (prefers-reduced-motion: reduce)');

  assert.notEqual(start, -1, 'missing the short-mobile viewport treatment');
  assert.ok(end > start, 'short-mobile rules must precede motion fallbacks');
  return homepageSource.slice(start, end);
}

test('phone landing pages keep the hero in flow so the words never meet the pill', () => {
  const css = getPhoneCss();

  // Pill and headline/link group as grid rows at every phone height: the hero can
  // never be shorter than its content (an absolute block at 46% slid under
  // the pill on phones whose browser reported a short viewport).
  assert.match(
    css,
    /\.hm-ui-layer\s*\{[^}]*display:\s*grid;[^}]*grid-template-rows:\s*auto 1fr;/s,
  );
  // One full-width column (the flex layout's space-between would shrink it).
  assert.match(css, /\.hm-ui-layer\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\);/s);
  assert.match(
    css,
    /\.hm-hero-text\s*\{[^}]*grid-row:\s*2;[^}]*position:\s*static;[^}]*transform:\s*none;/s,
  );
  // The product footnote left the hero on 2026-10-23.
  assert.doesNotMatch(homepageSource, /hm-coords/);
});

test('short mobile landing pages compact the hero', () => {
  const css = getShortMobileCss();

  // The grid itself comes from the phone rules; this query only tightens it.
  assert.doesNotMatch(css, /display:\s*grid;/);
  assert.match(css, /\.hm-ui-layer\s*\{[^}]*row-gap:\s*8px;/s);
  // The one-row phone header from the 768px rules is not overridden here.
  assert.doesNotMatch(css, /\.hm-header-top\s*\{/);
});

test('the hero holds the headline and one accessible shop link', () => {
  // The headline remains the only line of brand copy.
  for (const gone of ['hm-prompt-sub', 'hm-hero-action']) {
    assert.doesNotMatch(homepageSource, new RegExp(gone), gone);
  }
  // tabIndex -1: the skip link on the homepage lands on the headline.
  assert.match(homepageSource, /<h1 id="home-title" className="hm-prompt-main" tabIndex=\{-1\}>/);
  assert.match(shellSkipLink(), /pathname === '\/' \? '#home-title' : '#main'/);
  // One real link works before hydration and never navigates on touchstart.
  const link = homepageSource.match(/<Link\s+to="\/collections\/all"\s+className="hm-label-enter"[^>]*>[\s\S]*?<\/Link>/);
  assert.ok(link);
  assert.match(link[0], /Enter the shop/);
  assert.doesNotMatch(link[0].split('>')[0], /tabIndex|aria-hidden/);
  assert.doesNotMatch(homepageSource, /pressTimer|hm-orb-btn/);
  assert.match(homepageSource, /\.hm-label-enter\s*\{[^}]*min-height:\s*48px;[^}]*pointer-events:\s*auto;/s);
  assert.doesNotMatch(homepageSource, /\.hm-label-enter\s*\{[^}]*(opacity:\s*0|display:\s*none)/s);
});

test('phones get one calm header row that opens the site menu', () => {
  const css = getPhoneCss();
  assert.match(css, /\.hm-nav-group\s*\{[^}]*display:\s*none;/s);
  assert.match(css, /\.hm-menu-button,\s*\.hm-header-icons\s*\{[^}]*display:\s*inline-flex;/s);
  assert.match(homepageSource, /onClick=\{\(\) => open\('mobile'\)\}/);
  assert.match(homepageSource, /aria-label="Open menu"/);
});

test('the hero header renders the short shared navigation list', () => {
  assert.match(homepageSource, /PRIMARY_LINKS\.map/);
  assert.doesNotMatch(homepageSource, /NAV_LINKS|hm-cart-link/);
});
