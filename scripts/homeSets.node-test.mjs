import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {
  ART_PRODUCT_CATALOG,
  FAMILY_SPECS,
  artProductByHandle,
  isArtProductOnSale,
} from '../app/lib/artProductCatalog.ts';
import {
  HOME_SET_ANCHOR,
  HOME_SET_DISCOUNT,
  HOME_SET_RULE_LINE,
  HOME_SETS_PATH,
  SETS_PAGE_COPY,
  buyableVariants,
  homeSetPrice,
  homeSetPurchase,
  variantLabel,
} from '../app/lib/homeSetPricing.ts';
import {
  HOME_SET_FAMILIES,
  homeSetForHandle,
  homeSetPath,
  listHomeSets,
} from '../app/lib/homeSets.ts';
import {SHOP_LINKS} from '../app/lib/navLinks.ts';
import {CUSTOM_SITEMAP_PATHS} from '../app/lib/sitemap.ts';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(ROOT, file), 'utf8');
const money = (amount, currencyCode = 'EUR') => ({amount, currencyCode});

const sets = listHomeSets();

test('a set is the throw, cushion and mug of one artwork, all on sale in one collection', () => {
  assert.ok(sets.length > 0);
  const seen = new Set();
  for (const set of sets) {
    assert.equal(set.handles.length, 3);
    set.handles.forEach((handle, index) => {
      const product = artProductByHandle(handle);
      assert.ok(product, handle);
      assert.equal(product.family, HOME_SET_FAMILIES[index], handle);
      assert.equal(product.collection, set.collection, handle);
      assert.equal(product.artworkId, set.artworkId, handle);
      assert.ok(isArtProductOnSale(product), handle);
      assert.ok(!seen.has(handle), `${handle} is in two sets`);
      seen.add(handle);
      assert.deepEqual(homeSetForHandle(handle), set);
    });
    assert.match(set.name, / set$/);
    assert.equal(homeSetPath(set), `/products/${set.handles[0]}#${HOME_SET_ANCHOR}`);
  }
  const milkmaid = homeSetForHandle('the-milkmaid-mug');
  assert.equal(milkmaid?.name, 'The Milkmaid set');
  assert.deepEqual(milkmaid?.handles, [
    'the-milkmaid-blanket',
    'the-milkmaid-cushion',
    'the-milkmaid-mug',
  ]);
});

test('an artwork without all three pieces offers no set', () => {
  // Line & Colour has cushions and blankets but no mug; Art & Words has
  // blankets only.
  for (const handle of [
    'landscape-with-two-poplars-cushion',
    'houses-at-murnau-blanket',
    'the-great-wave-off-kanagawa-quote-blanket',
    'irises-art-print',
    '',
    null,
  ]) {
    assert.equal(homeSetForHandle(handle), null, String(handle));
  }
  // The plain Great Wave blanket belongs to its own set, not to the quote
  // blanket of the same artwork.
  assert.deepEqual(homeSetForHandle('the-great-wave-off-kanagawa-blanket')?.handles, [
    'the-great-wave-off-kanagawa-blanket',
    'the-great-wave-off-kanagawa-cushion',
    'the-great-wave-off-kanagawa-mug',
  ]);
});

test('the constants mirror the Shopify automatic discount', () => {
  // Admin: 10% off Blankets, Cushions and Mugs, minimum quantity 3.
  assert.deepEqual(HOME_SET_DISCOUNT, {
    title: 'Home set 10% off',
    percent: 10,
    minimumPieces: 3,
    productTypes: ['Blankets', 'Cushions', 'Mugs'],
  });
  // Every piece of a set is a product type the discount covers.
  for (const family of HOME_SET_FAMILIES) {
    assert.ok(
      HOME_SET_DISCOUNT.productTypes.includes(FAMILY_SPECS[family].productType),
      family,
    );
  }
  // The storefront states the rule as Shopify applies it: any three pieces.
  assert.equal(
    HOME_SET_RULE_LINE,
    '10% off any three throws, cushions or mugs. Taken off in your cart.',
  );
});

test('the set price takes 10% off each piece, the saving rounded down per piece like checkout', () => {
  // Real carts on 15 Dec 2026 (Cyprus and Germany): 5.19 + 4.49 + 2.49 off.
  assert.deepEqual(
    homeSetPrice([money('51.99'), money('44.99'), money('24.99')]),
    {full: money('121.97'), saving: money('12.17'), total: money('109.80')},
  );
  // With the cushion insert: 5.19 + 6.49 + 2.49 off.
  assert.deepEqual(
    homeSetPrice([money('51.99'), money('64.99'), money('24.99')]),
    {full: money('141.97'), saving: money('14.17'), total: money('127.80')},
  );
  // Three of one mug: 2.49 off each, not 10% of the line.
  assert.deepEqual(
    homeSetPrice([money('24.99'), money('24.99'), money('24.99')]),
    {full: money('74.97'), saving: money('7.47'), total: money('67.50')},
  );
  // US prices, as the Storefront API writes them.
  assert.deepEqual(
    homeSetPrice([money('57.0', 'USD'), money('50.0', 'USD'), money('28.0', 'USD')]),
    {
      full: money('135.00', 'USD'),
      saving: money('13.50', 'USD'),
      total: money('121.50', 'USD'),
    },
  );
  // Fewer than three pieces, mixed currencies and bad amounts show nothing.
  assert.equal(homeSetPrice([money('51.99'), money('44.99')]), null);
  assert.equal(
    homeSetPrice([money('51.99'), money('44.99'), money('28.0', 'USD')]),
    null,
  );
  for (const bad of ['', 'NaN', '-1', '0', '1e3', '12.345']) {
    assert.equal(
      homeSetPrice([money('51.99'), money('44.99'), money(bad)]),
      null,
      bad,
    );
  }
  assert.equal(homeSetPrice([money('51.99'), null, money('24.99')]), null);
});

function member(handle, variants) {
  return {
    id: `gid://shopify/Product/${handle}`,
    handle,
    title: handle,
    vendor: 'Clara Mendes',
    productType: 'Blankets',
    image: {url: `https://cdn.shopify.com/${handle}-scene.jpg`},
    variants,
  };
}
const variant = (id, amount, options = [], availableForSale = true) => ({
  id,
  availableForSale,
  price: money(amount),
  selectedOptions: options.map(([name, value]) => ({name, value})),
});
const CUSHION_VARIANTS = [
  variant('c-18-cover', '44.99', [['Size', '18 × 18 in'], ['Filling', 'Cover only']]),
  variant('c-18-insert', '64.99', [['Size', '18 × 18 in'], ['Filling', 'With insert']]),
  variant('c-22-cover', '49.99', [['Size', '22 × 22 in'], ['Filling', 'Cover only']]),
];
const MEMBERS = [
  member('throw', [variant('t', '51.99', [['Size', '50 × 60 in']])]),
  member('cushion', CUSHION_VARIANTS),
  member('mug', [variant('m', '24.99', [['Title', 'Default Title']])]),
];

test('the purchase is one piece of each member, the cushion as the buyer chose it', () => {
  const first = homeSetPurchase(MEMBERS);
  assert.deepEqual(
    first.lines.map((line) => [line.merchandiseId, line.quantity]),
    [['t', 1], ['c-18-cover', 1], ['m', 1]],
  );
  assert.equal(first.price.total.amount, '109.80');
  // Each line carries what the cart shows while the add is in flight.
  assert.equal(first.lines[1].selectedVariant.product.handle, 'cushion');
  assert.equal(first.lines[1].selectedVariant.image.url, MEMBERS[1].image.url);
  assert.ok(!('variants' in first.lines[1].selectedVariant.product));

  const insert = homeSetPurchase(MEMBERS, {cushion: 'c-18-insert'});
  assert.equal(insert.lines[1].merchandiseId, 'c-18-insert');
  assert.deepEqual(insert.price, {
    full: money('141.97'),
    saving: money('14.17'),
    total: money('127.80'),
  });
  // An unknown or sold-out choice falls back to the first buyable variant.
  assert.equal(
    homeSetPurchase(MEMBERS, {cushion: 'gone'}).lines[1].merchandiseId,
    'c-18-cover',
  );
  const soldOutFirst = [
    MEMBERS[0],
    member('cushion', [
      {...CUSHION_VARIANTS[0], availableForSale: false},
      CUSHION_VARIANTS[1],
    ]),
    MEMBERS[2],
  ];
  assert.equal(
    homeSetPurchase(soldOutFirst, {cushion: 'c-18-cover'}).lines[1].merchandiseId,
    'c-18-insert',
  );
  assert.deepEqual(buyableVariants(soldOutFirst[1]).map((v) => v.id), ['c-18-insert']);
});

test('no set is offered unless every piece can be bought', () => {
  const soldOutMug = [
    MEMBERS[0],
    MEMBERS[1],
    member('mug', [variant('m', '24.99', [], false)]),
  ];
  assert.equal(homeSetPurchase(soldOutMug), null);
  assert.equal(homeSetPurchase(MEMBERS.slice(0, 2)), null);
  assert.equal(homeSetPurchase([]), null);
});

test('a variant label reads as its options, without Shopify\'s placeholder', () => {
  assert.equal(variantLabel(CUSHION_VARIANTS[1]), '18 × 18 in · With insert');
  assert.equal(variantLabel(MEMBERS[2].variants[0]), '');
});

test('the product page offers the set under the purchase panel and never depends on it', () => {
  const pdp = read('app/routes/products.$handle.tsx');
  assert.match(
    pdp,
    /loadHomeSet\(context\.storefront, homeSetForHandle\(product\.handle\)\)/,
  );
  // After the order reassurance list, before the details.
  const assurance = pdp.indexOf('className="product-assurance-list"');
  const mount = pdp.indexOf('<HomeSetPurchase currentHandle={product.handle} set={homeSet} />');
  const details = pdp.indexOf('className="product-details-list"');
  assert.ok(assurance > 0 && mount > assurance && details > mount);

  const server = read('app/lib/homeSets.server.ts');
  // A failed read or an unlisted, missing or unbuyable piece drops the block.
  assert.match(server, /catch \{\s*return null;\s*\}/);
  assert.match(server, /filterDemoProducts\(/);
  assert.match(server, /return homeSetPurchase\(data\.members\) \? data : null;/);
  assert.match(server, /cache: storefront\.CacheShort\(\)/);
  // A set read never creates a cart.
  assert.doesNotMatch(server, /cartCreate|\.mutate\(/);

  const block = read('app/components/HomeSetPurchase.tsx');
  assert.match(block, /id=\{HOME_SET_ANCHOR\}/);
  assert.match(block, /\{HOME_SET_RULE_LINE\}/);
  assert.match(block, /Add the set/);
  assert.match(block, /lines=\{built\.lines\}/);
});

test('the Sets page lists the sets and is linked from the shop menu, the footer, Gifts and the sitemap', () => {
  assert.equal(HOME_SETS_PATH, '/sets');
  const route = read('app/routes/sets.tsx');
  assert.match(route, /loadHomeSets\(storefront\)/);
  assert.match(route, /\{HOME_SET_RULE_LINE\}/);
  assert.match(route, /to=\{set\.path\}/);
  assert.match(SETS_PAGE_COPY.metaDescription, /10% off any three throws, cushions or mugs/);

  const labels = SHOP_LINKS.map((link) => link.label);
  assert.deepEqual(
    SHOP_LINKS.find((link) => link.to === HOME_SETS_PATH),
    {to: '/sets', label: 'Sets'},
  );
  assert.equal(labels.indexOf('Sets'), labels.indexOf('Gifts') + 1);
  assert.ok(CUSTOM_SITEMAP_PATHS.includes(HOME_SETS_PATH));
  assert.match(read('app/components/ClaraShell.tsx'), /<Link to="\/sets">Sets<\/Link>/);
  assert.match(read('app/routes/gifts.tsx'), /to=\{HOME_SETS_PATH\}/);
});

test('the Sets page tells a failed read apart from "no set ships here"', () => {
  const route = read('app/routes/sets.tsx');
  // A failed read is flagged and logged. It is never an empty list that
  // reads as "no set ships to you".
  assert.doesNotMatch(route, /loadHomeSets\(storefront\)\.catch\(\(\) => \[\]\)/);
  assert.match(route, /readFailed = true;/);
  assert.match(route, /console\.error\(\s*'sets: the product read failed/);
  assert.match(route, /countryPhrase: countryPhrase\(storefront\.i18n\.country\),\s+readFailed,/);
  // Order on the page: the sets, else the retry message, else the
  // delivery message.
  const grid = route.indexOf('sets.length > 0 ? (');
  const failed = route.indexOf(') : readFailed ? (');
  const retry = route.indexOf('The sets did not load.');
  const noSet = route.indexOf('No complete set ships to {country}');
  assert.ok(grid > -1 && grid < failed && failed < retry && retry < noSet);
  // Both messages keep a way on: try again, or the whole shop.
  assert.match(route, /href=\{HOME_SETS_PATH\}>\s*Try again/);
  assert.equal(route.match(/to="\/collections\/all">\s*Shop everything/g)?.length, 2);
});

test('the Sets page reads each discounted product type in one page', () => {
  const server = read('app/lib/homeSets.server.ts');
  const first = Number(server.match(/products\(first: (\d+), query: \$query\)/)?.[1]);
  assert.equal(first, 60);
  for (const productType of HOME_SET_DISCOUNT.productTypes) {
    const onSale = ART_PRODUCT_CATALOG.products.filter(
      (product) =>
        FAMILY_SPECS[product.family].productType === productType &&
        isArtProductOnSale(product),
    ).length;
    assert.ok(onSale > 0 && onSale < first, `${productType}: ${onSale}`);
  }
});

test('the homepage stays as the owner left it: no set block', () => {
  assert.doesNotMatch(read('app/routes/_index.tsx'), /HomeSet|homeSet|home-set/);
});
