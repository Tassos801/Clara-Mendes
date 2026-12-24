import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {listShopCapsules} from '../app/lib/capsules.ts';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(ROOT, file), 'utf8');

/** A stylesheet without comments, as `selector {` heads with their at-rules. */
function selectors(css) {
  return [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g)]
    .map(([, head]) => head.trim())
    .filter((head) => !/^(@|from$|to$|\d)/.test(head));
}

test('every page but the landing page wears the shop style', () => {
  const root = read('app/root.tsx');
  assert.match(root, /data-look=\{pathname === '\/' \? undefined : 'shop'\}/);
  assert.match(root, /href: siteStyles|href=\{siteStyles\}/);
  // The landing page draws none of the shop's planes.
  const home = read('app/routes/_index.tsx');
  assert.doesNotMatch(home, /PageHead|sf-plane|sp-line|site-style/);
});

test('the shared stylesheet cannot reach the landing page', () => {
  // Classes that only the other pages have; everything else must be scoped.
  const own = /\.(ph|sf|sp)(-|\b)/;
  const home = read('app/routes/_index.tsx');
  const shell = read('app/components/ClaraShell.tsx');
  assert.doesNotMatch(home + shell, /className="[^"]*\b(ph|sf|sp)-/);
  for (const head of selectors(read('app/styles/site-style.css'))) {
    for (const selector of head.split(/,(?![^(]*\))/)) {
      assert.ok(
        /\[data-look='shop'\]/.test(selector) || own.test(selector),
        `unscoped selector in site-style.css: ${selector.trim()}`,
      );
    }
  }
});

test('the opening of the shop keeps its phone rules to itself', () => {
  // These once moved the blue plane of every page top out of its row.
  const phone = read('app/styles/shop-front.css').split('@media').slice(1).join('@media');
  assert.doesNotMatch(phone, /(^|\n) {2}\.sf-plane--/);
});

test('page tops come from one component', () => {
  for (const route of [
    'app/routes/artists._index.tsx',
    'app/routes/blogs.$blogHandle._index.tsx',
    'app/routes/blogs.$blogHandle.$articleHandle.tsx',
    'app/routes/book-nooks.tsx',
    'app/routes/cart.tsx',
    'app/routes/clothing.tsx',
    'app/routes/collections.$handle.tsx',
    'app/routes/collections.all.tsx',
    'app/routes/contact.tsx',
    'app/routes/gifts.tsx',
    'app/routes/our-story.tsx',
    'app/routes/pastel-forms.tsx',
    'app/routes/policies._index.tsx',
    'app/routes/policies.$handle.tsx',
    'app/routes/search.tsx',
    'app/routes/sets.tsx',
    'app/routes/your-sky.tsx',
  ])
    assert.match(read(route), /<(PageHead|WordsHead)\b/, route);
});

test('Our Story shows a picture for each capsule it links to', () => {
  const story = read('app/routes/our-story.tsx');
  assert.match(story, /\/images\/shop-front\/collections\/\$\{/);
  const capsules = listShopCapsules();
  assert.ok(capsules.length >= 5);
  for (const {slug} of capsules)
    for (const size of ['', '-560'])
      assert.ok(
        existsSync(path.join(ROOT, `public/images/shop-front/collections/${slug}${size}.jpg`)),
        `no picture for ${slug}${size}`,
      );
});
