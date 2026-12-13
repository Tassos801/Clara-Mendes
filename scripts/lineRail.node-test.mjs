import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {SKY_PRODUCT_HANDLE} from '../app/lib/catalogFilters.ts';
import {catalogPictures, lineRailEntries} from '../app/lib/lineRail.ts';
import {
  LINE_RAIL_RING_MIN,
  LINE_RAIL_RING_QUERY,
  LINE_RAIL_RING_TURNS,
  facingOpacity,
  frontPop,
  homeSlot,
  nearestSlot,
  ringGeometry,
  ringPictureFetcher,
} from '../app/lib/lineRailRing.ts';

const LINE_RAIL_ENTRIES = lineRailEntries();
import {TOUGH_CASE_HANDLE} from '../app/lib/toughCase.ts';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const LABELS = [
  'Prints',
  'Gifts',
  'Blankets',
  'Cushions',
  'Mugs',
  'Socks',
  'Puzzles',
  'Artists',
  'Clothing',
  'Book Nooks',
  'Cases',
  'Your Sky',
  'Pots',
];

const POT_HANDLE = JSON.parse(
  readFileSync(path.join(ROOT, 'data/pastel-plant-pots.json'), 'utf8'),
).designs[0].handle;

const keys = (entries) => entries.map((entry) => entry.key);

test('the live rail: unique keys, prints first, site links, sized images', () => {
  const entryKeys = keys(LINE_RAIL_ENTRIES);
  assert.equal(new Set(entryKeys).size, entryKeys.length);
  assert.equal(entryKeys[0], 'prints');
  assert.ok(entryKeys.includes('prints'));
  assert.ok(entryKeys.includes('clothing'));
  for (const entry of LINE_RAIL_ENTRIES) {
    assert.match(entry.href, /^\//, `${entry.key} links inside the site`);
    assert.match(
      entry.image.src,
      /^(\/images\/|https:\/\/cdn\.shopify\.com\/)/,
      `${entry.key} image is local or on the Shopify CDN`,
    );
    assert.ok(entry.image.width > 0 && entry.image.height > 0);
  }
});

test('labels are sentence case and keep the rail order', () => {
  const positions = LINE_RAIL_ENTRIES.map((entry) =>
    LABELS.indexOf(entry.label),
  );
  assert.ok(
    positions.every((position) => position >= 0),
    'known labels',
  );
  assert.deepEqual(
    positions,
    [...positions].sort((a, b) => a - b),
  );
});

test('blankets, cushions and mugs open the shop filtered to their type', () => {
  const hrefs = Object.fromEntries(
    LINE_RAIL_ENTRIES.map((entry) => [entry.key, entry.href]),
  );
  assert.equal(hrefs.blankets, '/collections/all?type=Blankets');
  assert.equal(hrefs.cushions, '/collections/all?type=Cushions');
  assert.equal(hrefs.mugs, '/collections/all?type=Mugs');
  assert.deepEqual(keys(LINE_RAIL_ENTRIES).slice(1, 5), [
    'gifts',
    'blankets',
    'cushions',
    'mugs',
  ]);
});

test('socks open the shop filtered to Socks, right after mugs, while on sale', () => {
  const entryKeys = keys(LINE_RAIL_ENTRIES);
  const socks = LINE_RAIL_ENTRIES.find((entry) => entry.key === 'socks');
  assert.equal(socks?.href, '/collections/all?type=Socks');
  assert.equal(socks?.label, 'Socks');
  assert.equal(entryKeys.indexOf('socks'), entryKeys.indexOf('mugs') + 1);
  assert.ok(!keys(lineRailEntries({artProductTypes: []})).includes('socks'));
  // The worn photo, all year and at Christmas, under two names (10 Dec 2026).
  const picture = (today) =>
    lineRailEntries({today}).find((entry) => entry.key === 'socks').image.src;
  assert.equal(picture('2026-06-01'), '/images/line-rail/socks-worn.jpg');
  assert.equal(
    picture('2026-12-10'),
    '/images/line-rail/socks-worn-christmas.jpg',
  );
});

test('clothing shows the worn hoodie photo, all year and at Christmas', () => {
  // The Counter-Diagonal hoodie, worn (10 Dec 2026), under two names.
  const picture = (today) =>
    lineRailEntries({today}).find((entry) => entry.key === 'clothing').image;
  assert.deepEqual(picture('2026-06-01'), {
    src: '/images/line-rail/clothing-worn.jpg',
    width: 360,
    height: 360,
  });
  assert.equal(
    picture('2026-12-10').src,
    '/images/line-rail/clothing-worn-christmas.jpg',
  );
});

test('puzzles open the shop filtered to Jigsaw Puzzles, right after socks, while on sale', () => {
  const entryKeys = keys(LINE_RAIL_ENTRIES);
  const puzzles = LINE_RAIL_ENTRIES.find((entry) => entry.key === 'puzzles');
  // The shop's Product type tab reads the type from the query string.
  assert.equal(puzzles?.href, '/collections/all?type=Jigsaw+Puzzles');
  assert.equal(
    new URLSearchParams(puzzles.href.split('?')[1]).get('type'),
    'Jigsaw Puzzles',
  );
  assert.equal(puzzles?.label, 'Puzzles');
  assert.equal(entryKeys.indexOf('puzzles'), entryKeys.indexOf('socks') + 1);
  const picture = (today) =>
    lineRailEntries({today}).find((entry) => entry.key === 'puzzles').image
      .src;
  assert.equal(picture('2026-06-01'), '/images/line-rail/puzzles.jpg');
  assert.equal(
    picture('2026-12-09'),
    '/images/line-rail/puzzles-christmas.jpg',
  );
  assert.ok(!keys(lineRailEntries({artProductTypes: []})).includes('puzzles'));
  assert.ok(
    !keys(lineRailEntries({artProductTypes: ['Socks']})).includes('puzzles'),
  );
});

test('pots show a museum pot, all year and at Christmas', () => {
  // Anna Atkins's fern pot (11 Dec 2026), under two names.
  const picture = (today) =>
    lineRailEntries({today, productFlags: {[POT_HANDLE]: true}}).find(
      (entry) => entry.key === 'pots',
    ).image;
  assert.deepEqual(picture('2026-06-01'), {
    src: '/images/line-rail/pots-atkins.jpg',
    width: 360,
    height: 360,
  });
  assert.equal(
    picture('2026-12-11').src,
    '/images/line-rail/pots-atkins-christmas.jpg',
  );
});

test('an unreleased line never appears', () => {
  assert.ok(!keys(lineRailEntries({artists: 0})).includes('artists'));
  assert.ok(!keys(lineRailEntries({bookNooks: 0})).includes('book-nooks'));
  const noProducts = keys(lineRailEntries({productFlags: {}}));
  assert.ok(!noProducts.includes('cases'));
  assert.ok(!noProducts.includes('pots'));
  assert.ok(
    !keys(lineRailEntries({personalisedFlags: {}})).includes('your-sky'),
  );
});

test('every line released gives the full rail in order', () => {
  const entries = lineRailEntries({
    artists: 1,
    bookNooks: 1,
    productFlags: {[TOUGH_CASE_HANDLE]: true, [POT_HANDLE]: true},
    personalisedFlags: {[SKY_PRODUCT_HANDLE]: true},
  });
  assert.deepEqual(keys(entries), [
    'prints',
    'gifts',
    'blankets',
    'cushions',
    'mugs',
    'socks',
    'puzzles',
    'artists',
    'clothing',
    'book-nooks',
    'cases',
    'your-sky',
    'pots',
  ]);
  assert.deepEqual(
    entries.map((entry) => entry.label),
    LABELS,
  );
});

test('the rail component swipes on phones and names links by label', () => {
  const source = readFileSync(
    path.join(ROOT, 'app/components/LineRail.tsx'),
    'utf8',
  );
  assert.match(source, /scroll-snap-type: x mandatory/);
  assert.match(source, /overflow-x: auto/);
  assert.match(source, /prefers-reduced-motion/);
  const portrait = readFileSync(path.join(ROOT, 'app/components/GalleryPortrait.tsx'), 'utf8');
  assert.match(portrait, /alt=""/);
  assert.match(source, /aria-label="Shop by line"/);
  assert.match(source, /suppressHydrationWarning/);
  assert.match(portrait, /loading=\{index < 2 \? 'eager' : 'lazy'\}/);
});

test('home and catalogue use the same arch without changing the links', () => {
  const read = (file) => readFileSync(path.join(ROOT, file), 'utf8');
  const css = read('app/styles/app.css');
  assert.match(css, /\.gallery-portrait \{[^}]*border-radius: 50% 50% 3px 3px/);
  assert.match(read('app/components/LineRail.tsx'), /<GalleryPortrait picture=\{entry\}/);
  const shop = read('app/routes/collections.all.tsx');
  assert.match(shop, /<GalleryPortrait picture=\{data.pictures\[category.label\]\}/);
  assert.match(shop, /to=\{category.path\}/);
  assert.match(shop, /aria-current=\{category.active/);
  assert.match(shop, /aria-label="More categories"/);
  assert.doesNotMatch(shop, /fit-content\(100px\)/);
  assert.match(shop, /\.cv-shop \.cv-type-tabs \{[^}]*overflow-x: auto;/);
});

test('the catalogue pictures follow the store season and separate frames from canvas', () => {
  const winter = catalogPictures('2026-12-13');
  const spring = catalogPictures('2027-03-10');
  assert.match(winter['Art Prints'].image.src, /prints-christmas\.jpg$/);
  assert.match(spring['Art Prints'].image.src, /prints\.jpg$/);
  assert.match(spring['Framed Art'].image.src, /framed-print/);
  assert.match(spring['Canvas Art'].image.src, /canvas/);
  assert.equal(winter['All products'], undefined);
});

test('the phone ring is an upgrade: the flat row is the markup and the fallback', () => {
  const component = readFileSync(
    path.join(ROOT, 'app/components/LineRail.tsx'),
    'utf8',
  );
  const ring = readFileSync(
    path.join(ROOT, 'app/lib/lineRailRing.ts'),
    'utf8',
  );
  // Touch phones that have not asked for less motion, and nothing else.
  assert.equal(
    LINE_RAIL_RING_QUERY,
    '(max-width: 767px) and (pointer: coarse) and (prefers-reduced-motion: no-preference)',
  );
  // The band reserves the ring's height under the same query, before the
  // script runs, so the page below it does not jump.
  assert.ok(component.includes(`@media ${LINE_RAIL_RING_QUERY} {`));
  assert.match(component, /min-height: calc\(var\(--ring-mount\) \+ 120px\)/);
  // Without the script's class the ring's wrappers have no boxes.
  assert.match(
    component,
    /\.line-rail__turn,\s*\.line-rail__sweep,\s*\.line-rail__stage \{\s*display: contents;/,
  );
  assert.match(component, /window\.matchMedia\(LINE_RAIL_RING_QUERY\)/);
  assert.match(component, /count < LINE_RAIL_RING_MIN/);
  // The swipe is the browser's own scroll; the ring is pinned over it.
  assert.match(component, /\.line-rail__turn\.is-ring \{[^}]*overflow-x: auto;[^}]*scroll-snap-type: x mandatory;/);
  assert.match(component, /position: sticky;/);
  // Nothing turns the ring on a timer, and the helpers load in plain Node.
  assert.doesNotMatch(ring, /setInterval/);
  assert.doesNotMatch(ring, /^import /m);
  assert.match(ring, /classList\.remove\('is-ring', 'is-waiting'\)/);
});

test('the phone ring cannot leave an empty band', () => {
  const component = readFileSync(
    path.join(ROOT, 'app/components/LineRail.tsx'),
    'utf8',
  );
  const ring = readFileSync(
    path.join(ROOT, 'app/lib/lineRailRing.ts'),
    'utf8',
  );
  // The track's length is given in px. With max-content WebKit made the
  // track one screen wide, the pinned stage scrolled away, and iPhones
  // showed an empty band (4 Dec 2026).
  assert.ok(!component.includes('width: max-content'));
  assert.ok(component.includes('width: var(--rail-track);'));
  assert.ok(ring.includes("setProperty('--rail-track', `${slots * stepPx}px`)"));
  // Before the ring is used it proves that the box scrolled, the stage is
  // pinned and the front print can be seen; otherwise the flat row stays.
  const proof = ring.indexOf('if (!scrolled || !pinned || !seen) {');
  assert.ok(proof > 0);
  assert.match(ring.slice(proof, proof + 90), /stop\(\);\s*return stop;/);
  // The proof runs before any listener is added and before the ring hides
  // itself for its entrance.
  assert.ok(proof < ring.indexOf("addEventListener('scroll'"));
  assert.ok(proof < ring.indexOf("classList.add('is-waiting')"));
  // The entrance watches the swipe box, a plain block, not the pinned stage.
  assert.ok(ring.includes('watcher.observe(turn)'));
});

test('the phone ring fetches its own pictures, so no circle stays empty', () => {
  // The owner's iPhone, 10 Dec 2026: the four prints that fit the screen
  // in the flat row had a picture, every print after them was an empty
  // circle. The browser's lazy loading did not see a print come round.
  const component = readFileSync(
    path.join(ROOT, 'app/components/GalleryPortrait.tsx'),
    'utf8',
  );
  const ring = readFileSync(
    path.join(ROOT, 'app/lib/lineRailRing.ts'),
    'utf8',
  );
  // The flat row keeps lazy loading after its first two pictures.
  assert.ok(component.includes("loading={index < 2 ? 'eager' : 'lazy'}"));

  const rail = () =>
    Array.from({length: 13}, (_, index) => ({
      loading: index < 2 ? 'eager' : 'lazy',
    }));
  const eager = (list) =>
    list.flatMap((picture, index) =>
      picture.loading === 'eager' ? [index] : [],
    );

  // A print that is drawn has its picture fetched; the others still wait.
  let list = rail();
  let pictures = ringPictureFetcher(list);
  assert.deepEqual(eager(list), [0, 1]);
  for (const index of [11, 12, 0, 1, 2]) pictures.drawn(index);
  assert.deepEqual(eager(list), [0, 1, 2, 11, 12]);
  // Turned on to Socks (index 5): its picture and its neighbours' follow.
  for (const index of [3, 4, 5, 6, 7]) pictures.drawn(index);
  assert.deepEqual(eager(list), [0, 1, 2, 3, 4, 5, 6, 7, 11, 12]);
  // A print is asked for once: a second call changes nothing.
  list[5].loading = 'lazy';
  pictures.drawn(5);
  assert.equal(list[5].loading, 'lazy');

  // A touch, or the end of the page load, fetches every picture left.
  list = rail();
  pictures = ringPictureFetcher(list);
  pictures.all();
  assert.equal(eager(list).length, 13);
  pictures.all();
  assert.equal(eager(list).length, 13);
  // A print without a picture is passed over.
  const gappy = [null, {loading: 'lazy'}, undefined];
  pictures = ringPictureFetcher(gappy);
  pictures.drawn(0);
  pictures.all();
  assert.equal(gappy[1].loading, 'eager');

  // The ring uses it: for each print it draws, on a touch, on keyboard
  // focus, and for the rest when the page has loaded.
  assert.ok(ring.includes('if (opacity > 0) pictures.drawn(index);'));
  assert.match(
    ring,
    /const onTouchStart = \(\) => \{\s*touching = true;\s*pictures\.all\(\);/,
  );
  assert.match(ring, /if \(index < 0\) return;\s*pictures\.all\(\);/);
  assert.ok(
    ring.includes("if (document.readyState === 'complete') pictures.all();"),
  );
  assert.ok(
    ring.includes(
      "else window.addEventListener('load', pictures.all, {once: true});",
    ),
  );
  assert.ok(ring.includes("window.removeEventListener('load', pictures.all);"));
});

test('the phone ring leaves the prints at the back alone while it turns', () => {
  const ring = readFileSync(
    path.join(ROOT, 'app/lib/lineRailRing.ts'),
    'utf8',
  );
  // A print that is not drawn gets no style changes until it comes round.
  assert.ok(ring.includes('if (opacity === 0 && unseen[index]) continue;'));
  // The sway is set on the prints that are drawn, not on the list: a custom
  // property on the list restyles all eleven prints on each frame.
  assert.ok(ring.includes("item.style.setProperty('--lean', leanDeg);"));
  assert.ok(!ring.includes("ring!.style.setProperty('--lean'"));
  // A tick is written only when its value changes.
  assert.ok(ring.includes('if (on === tickOn[index]) continue;'));
});

test('ring geometry: neighbours never overlap and one swipe step is one print', () => {
  assert.deepEqual(ringGeometry(11, 112), {
    radius: 228,
    stepDeg: 360 / 11,
    stepPx: 130,
  });
  for (let count = LINE_RAIL_RING_MIN; count <= 14; count++) {
    for (const width of [96, 104, 112]) {
      const {radius, stepDeg, stepPx} = ringGeometry(count, width);
      // The prints are the sides of a regular polygon round the cylinder.
      const side = 2 * radius * Math.tan(Math.PI / count);
      assert.ok(side >= width + 20, `${count} prints of ${width}px`);
      assert.ok(Math.abs(stepDeg * count - 360) < 1e-9);
      // The arc between two prints, so the front print follows the finger.
      assert.ok(Math.abs(stepPx - (2 * Math.PI * radius) / count) <= 0.5);
    }
  }
});

test('ring light: front and neighbours solid, the back half not drawn, one print grows', () => {
  const neighbour = Math.cos((2 * Math.PI) / 11);
  const second = Math.cos((4 * Math.PI) / 11);
  const halfway = Math.cos(Math.PI / 11);
  assert.equal(facingOpacity(1), 1);
  assert.equal(facingOpacity(neighbour), 1);
  assert.ok(facingOpacity(second) > 0.4 && facingOpacity(second) < 0.8);
  assert.equal(facingOpacity(0), 0);
  assert.equal(facingOpacity(-1), 0);
  assert.equal(frontPop(1), 1);
  assert.ok(frontPop(neighbour) < 0.01, 'a neighbour at rest keeps its size');
  assert.equal(frontPop(second), 0);
  // Between two prints both are most of the way out: the front is never empty.
  assert.ok(frontPop(halfway) > 0.75);
});

test('ring track: the shortest way round, and rest in the middle turn', () => {
  const middle = Math.floor(LINE_RAIL_RING_TURNS / 2) * 11;
  assert.equal(nearestSlot(44, 0, 11), 44);
  assert.equal(nearestSlot(44, 1, 11), 45);
  assert.equal(nearestSlot(44, 10, 11), 43, 'Pots is one step back from Prints');
  assert.equal(nearestSlot(54, 0, 11), 55);
  assert.equal(nearestSlot(47, 9, 11), 42);
  for (let slot = 0; slot < LINE_RAIL_RING_TURNS * 11; slot++) {
    const home = homeSlot(slot, 11);
    assert.ok(home >= middle && home < middle + 11);
    assert.equal(home % 11, slot % 11, 'the same print stays in front');
  }
  // At least three turns of track on each side of the resting turn.
  assert.ok(middle >= 3 * 11);
  assert.ok(LINE_RAIL_RING_TURNS * 11 - (middle + 11) >= 3 * 11);
});

test('the Christmas pictures show 1 November to 6 January, then revert', async () => {
  const {heroBackdropFor} = await import('../app/lib/heroBackdrop.ts');
  const srcs = (today) =>
    lineRailEntries({
      artists: 1,
      bookNooks: 1,
      personalisedFlags: {[SKY_PRODUCT_HANDLE]: true},
      productFlags: {[TOUGH_CASE_HANDLE]: true, [POT_HANDLE]: true},
      today,
    }).map((entry) => entry.image.src);
  for (const today of ['2026-11-01', '2026-12-25', '2026-12-31', '2027-01-06']) {
    assert.ok(srcs(today).every((src) => src.endsWith('-christmas.jpg')), today);
    assert.match(heroBackdropFor(today).large, /hero-christmas-neutral\.jpg$/);
  }
  for (const today of ['2026-10-31', '2027-01-07', '2027-01-15']) {
    const year = srcs(today);
    assert.ok(year.every((src) => !src.includes('christmas')), today);
    assert.equal(year.length, 13);
    assert.equal(heroBackdropFor(today).large, '/images/backdrops/hero-interior.jpg');
  }
  // Every local picture exists in public/.
  for (const src of [...srcs('2026-12-01'), ...srcs('2027-01-15')])
    if (src.startsWith('/'))
      assert.ok(readFileSync(path.join(ROOT, 'public', src)), src);
});
