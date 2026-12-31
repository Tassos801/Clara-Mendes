import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, readdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {inkTracing, traceInk} from '../app/lib/ink/trace.ts';
import {INK_BOOT_SCRIPT, inkModeFor, inkPageName} from '../app/lib/ink/view.ts';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const readText = (file) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const read = (file) => readText(path.join(ROOT, file));
const inkCss = read('app/styles/ink.css').replace(/\/\*[\s\S]*?\*\//g, '');

/** The two parts of an address that count. */
function at(address) {
  const {pathname, search} = new URL(address, 'https://shop.test');
  return {pathname, search};
}

/** Runs the script from <head> in a made-up browser and returns <html>'s attributes. */
function boot({calm = false, observer = true, address, saveData = false, seen, storage = true}) {
  const attributes = new Map();
  const timers = [];
  const window = observer ? {IntersectionObserver: class {}} : {};
  vm.runInNewContext(INK_BOOT_SCRIPT, {
    document: {
      documentElement: {
        hasAttribute: (name) => attributes.has(name),
        setAttribute: (name, value) => attributes.set(name, value),
      },
    },
    location: at(address),
    matchMedia: () => ({matches: calm}),
    navigator: {connection: {saveData}, deviceMemory: 8},
    sessionStorage: {
      getItem: () => {
        if (!storage) throw new Error('blocked');
        return seen ? JSON.stringify(seen) : null;
      },
    },
    setTimeout: (run, wait) => timers.push({run, wait}),
    window,
  });
  return {attributes, mode: attributes.get('data-ink') ?? null, timers};
}

const PATHS = [
  '/',
  '/gifts',
  '/our-story',
  '/collections/all',
  '/collections/all?type=Mugs',
  '/collections/all?view=list&sort=new',
  '/collections/all?type=Art%20Prints',
  '/?type=Mugs',
  '/artists/hokusai',
  '/products/irises-blanket',
  '/cart',
  '/account',
  '/account/orders',
  '/policies/refund-policy',
];

test('the landing page is never drawn, and buying pages only get small marks', () => {
  assert.equal(inkModeFor(at('/'), []), null);
  assert.equal(inkModeFor(at('/gifts'), []), 'draw');
  for (const buying of ['/products/irises-blanket', '/cart', '/account', '/account/orders'])
    assert.equal(inkModeFor(at(buying), []), 'marks', buying);
});

test('a page is drawn once in a visit', () => {
  assert.equal(inkModeFor(at('/gifts'), ['/gifts']), 'done');
  assert.equal(inkModeFor(at('/cart'), ['/cart']), 'done');
  assert.equal(inkModeFor(at('/gifts'), ['/artists']), 'draw');
  // Shop, then its mugs, then back to the shop.
  const shop = inkPageName(at('/collections/all'));
  const mugs = inkPageName(at('/collections/all?type=Mugs'));
  assert.equal(inkModeFor(at('/collections/all?type=Mugs'), [shop]), 'draw');
  assert.equal(inkModeFor(at('/collections/all'), [shop, mugs]), 'done');
  // A filter, a sorting or a campaign's address is the same page.
  assert.equal(inkPageName(at('/collections/all?type=Mugs&sort=new')), mugs);
  assert.equal(inkPageName(at('/collections/all?utm_source=x&capsule=quiet-form')), shop);
});

test('the script in <head> decides as the app does', () => {
  for (const address of PATHS)
    for (const seen of [[], ['/gifts', '/collections/all'], PATHS.map((path) => inkPageName(at(path)))])
      assert.equal(boot({address, seen}).mode, inkModeFor(at(address), seen), `${address} ${seen}`);
  assert.equal(boot({address: '/gifts', storage: false}).mode, 'draw');
});

test('nobody waits for a drawing they did not ask for', () => {
  assert.equal(boot({calm: true, address: '/gifts'}).mode, null);
  assert.equal(boot({observer: false, address: '/gifts'}).mode, null);
  assert.equal(boot({address: '/gifts', saveData: true}).mode, 'done');
  // The app never came: the page is shown finished.
  const {attributes, timers} = boot({address: '/gifts'});
  assert.equal(timers.length, 1);
  assert.ok(timers[0].wait <= 5000);
  timers[0].run();
  assert.equal(attributes.get('data-ink'), 'done');
});

test('the script runs before the stylesheets, with the page’s nonce', () => {
  const root = read('app/root.tsx');
  const script = root.lastIndexOf('INK_BOOT_SCRIPT');
  assert.ok(script > root.indexOf('<head>') && script < root.indexOf('href={resetStyles}'));
  assert.match(root.slice(root.lastIndexOf('<script', script), script + 60), /nonce=\{nonce\}/);
});

test('ink.css knows every frame and line the drawing code measures', () => {
  const page = read('app/lib/ink/page.ts');
  const list = (name) => {
    const [, body] = new RegExp(`${name} = \\[([\\s\\S]*?)\\] as const`).exec(page);
    return [...body.matchAll(/'([^']+)'/g)].map(([, selector]) => selector);
  };
  // Every `:is(…)` list that holds the frames, as sets of selectors.
  const groups = [...inkCss.matchAll(/:is\(([^()]*)\):not\(\[data-inked\]\)/g)].map(([, inside]) =>
    inside.split(',').map((selector) => selector.trim()),
  );
  const frames = list('INK_FRAMES').sort();
  const lines = list('INK_LINES');
  assert.ok(frames.length > 15 && lines.length > 3);
  const waiting = groups.filter((group) => group.includes('.sf-set'));
  assert.equal(waiting.length, 2);
  const [all, ground] = waiting.sort((a, b) => b.length - a.length);
  assert.deepEqual([...all].sort(), [...frames, ...lines].sort());
  assert.deepEqual([...ground].sort(), frames);
});

test('nothing waits outside the drawing modes, in print or with less motion', () => {
  const at = inkCss.indexOf("@media screen and (prefers-reduced-motion: no-preference)");
  assert.ok(at > 0);
  const still = inkCss.slice(0, at);
  assert.doesNotMatch(still, /:not\(\[data-inked\]\)/);
  assert.doesNotMatch(still, /\[data-ink=/);
  assert.doesNotMatch(still, /\banimation\b/);
});

test('pictures that are drawn are marked, never products to buy', () => {
  for (const file of ['ClaraProductCard.tsx', 'CartLineItem.tsx', 'CartMain.tsx'])
    assert.doesNotMatch(read(`app/components/${file}`), /data-ink-picture/, file);
  for (const file of ['products.$handle.tsx', 'products.art-tough-phone-case.tsx', 'cart.tsx'])
    assert.doesNotMatch(read(`app/routes/${file}`), /data-ink-|drawing="/, file);
  assert.doesNotMatch(read('app/routes/_index.tsx'), /data-ink|InkArrow|InkTick|drawing=/);
});

test('every work drawn on a plane has its picture', () => {
  const heads = readdirSync(path.join(ROOT, 'public/images/shop-front/heads'));
  const works = [...read('app/components/PageHead.tsx').matchAll(/^ {2}\| '([a-z-]+)'/gm)];
  assert.ok(works.length > 4);
  for (const [, work] of works) assert.ok(heads.includes(`${work}-560.jpg`), work);
});

test('the marks file is what its script writes', () => {
  const folder = mkdtempSync(path.join(tmpdir(), 'ink-marks-'));
  try {
    const out = path.join(folder, 'ink-marks.css');
    execFileSync(process.execPath, [path.join(ROOT, 'scripts/build-ink-marks.mjs'), out]);
    assert.equal(readText(out), read('app/styles/ink-marks.css'));
  } finally {
    rmSync(folder, {force: true, recursive: true});
  }
});

/** White paper with whatever `ink` says is black. */
function picture(width, height, ink) {
  const rgba = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1)
      if (ink(x, y)) rgba.fill(20, (y * width + x) * 4, (y * width + x) * 4 + 3);
  return rgba;
}

test('the tracer follows the lines of a picture', () => {
  const [width, height] = [240, 160];
  const ring = picture(width, height, (x, y) => Math.abs(Math.hypot(x - 120, y - 80) - 50) < 3);
  const strokes = traceInk(ring, width, height);
  const points = strokes.flat();
  assert.ok(points.length > 40, `${points.length} points`);
  for (const [x, y, radius] of points) {
    assert.ok(Math.abs(Math.hypot(x - 120, y - 80) - 50) < 9, `${x}, ${y} is off the ring`);
    assert.ok(radius > 0 && radius < 12);
  }
  // All the way round it.
  const quarters = new Set(points.map(([x, y]) => `${x > 120}${y > 80}`));
  assert.equal(quarters.size, 4);
});

test('an empty picture gives no lines, and tracing can be done in steps', () => {
  const [width, height] = [120, 90];
  assert.deepEqual(traceInk(picture(width, height, () => false), width, height), []);
  const cross = picture(width, height, (x, y) => Math.abs(x - 60) < 3 || Math.abs(y - 45) < 3);
  const work = inkTracing(cross, width, height);
  let steps = 0;
  let step = work.next();
  while (!step.done) {
    steps += 1;
    step = work.next();
  }
  assert.ok(steps > 6, `${steps} steps`);
  assert.deepEqual(step.value, traceInk(cross, width, height));
});
