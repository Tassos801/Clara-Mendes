import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import test from 'node:test';

const read = (file) => readFileSync(resolve(file), 'utf8').replaceAll('\r\n', '\n');
const pdp = read('app/routes/products.$handle.tsx');
const casePage = read('app/routes/products.art-tough-phone-case.tsx');
const css = read('app/styles/product-page.css');

test('both kinds of product page take the shop\'s style', () => {
  for (const page of [pdp, casePage]) {
    assert.match(page, /import productStyles from '~\/styles\/product-page\.css\?url';/);
    assert.match(page, /\{rel: 'stylesheet', href: productStyles\}/);
    assert.match(page, /className="product-page pdp[ "]/);
  }
});

test('the logo\'s colours are written once, in app.css', () => {
  const app = read('app/styles/app.css');
  const root = app.slice(app.indexOf(':root {'), app.indexOf('\n}', app.indexOf(':root {')));
  for (const name of ['line', 'red', 'blue', 'yellow', 'ground']) {
    assert.match(root, new RegExp(`--sf-${name}: #`), name);
    for (const file of ['product-page', 'shop-front', 'shop-pages'])
      assert.doesNotMatch(read(`app/styles/${file}.css`), new RegExp(`--sf-${name}:`), file);
  }
});

test('the price and the delivery facts are two planes side by side', () => {
  for (const page of [pdp, casePage]) {
    const planes = page.slice(page.indexOf('<div className="pdp-planes">'), page.indexOf('<BlackFridayProductLine'));
    assert.match(planes, /className="product-intro-price"/);
    assert.match(planes, /className="product-availability-row"/);
  }
  assert.match(css, /\.pdp-planes > \.product-intro-price \{[^}]*background: var\(--sf-yellow\)/);
  // The star map's studio shares it (app/components/SkyStudio.tsx).
  assert.match(css, /:is\(\.pdp, \.your-sky-studio\) \.product-availability-row \{[^}]*background: var\(--sf-blue\)/);
});

test('the set and the details stand below the picture, across the page', () => {
  const composition = pdp.indexOf('product-detail-layout--heading-first\' : \'\'');
  const end = pdp.indexOf('\n      </section>', composition);
  const set = pdp.indexOf('<HomeSetPurchase currentHandle');
  const details = pdp.indexOf('<section className="pdp-details"');
  assert.ok(composition > 0 && end > composition && set > end && details > set);
  // What it is first, then how it comes.
  assert.ok(pdp.indexOf('<h2>About this piece</h2>') < pdp.indexOf('<h2>Delivery and returns</h2>'));
  assert.ok(pdp.indexOf('<h2>Delivery and returns</h2>') < pdp.indexOf('label="Shipping"'));
  assert.ok(pdp.indexOf('id="size-guide"') < pdp.indexOf('<h2>Delivery and returns</h2>'));
});

test('small pictures lead to the photographs, small files after the large one', () => {
  const thumbs = pdp.slice(pdp.indexOf('className="product-gallery-thumbs"'), pdp.indexOf('{zoomImage ? ('));
  assert.match(thumbs, /aria-label=\{`View image \$\{index \+ 1\}`\}/);
  assert.match(thumbs, /aria-label="View print scale diagram"/);
  assert.match(thumbs, /src=\{sizedImageUrl\(image\.url, THUMB_WIDTH\)\}/);
  assert.match(thumbs, /\{fetchpriority: 'low'\}/);
  // Moving the row must not move the page.
  assert.doesNotMatch(pdp, /thumb\w*\.scrollIntoView\(/);
});

test('no soft boxes: square corners and no glass on a product page', () => {
  for (const [, value] of css.matchAll(/border-radius: ([^;]+);/g)) assert.match(value, /^0(px)?$/);
  for (const [, value] of css.matchAll(/backdrop-filter: ([^;]+);/g)) assert.equal(value, 'none');
});
