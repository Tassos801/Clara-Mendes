import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import * as family from '../app/lib/artProductCatalog.ts';
import {ARTIST_PRODUCT_FAMILIES} from '../app/lib/artistShops.ts';
import {
  hasFeedShipping,
  merchantFeedRows,
  merchantFeedTsv,
} from '../app/lib/merchantFeed.ts';
import {museumMetaDescription} from '../app/lib/museumProductFacts.ts';
import {PRINT_CATALOG} from '../app/lib/printCatalog.ts';
import {renderSuppliedPreview} from './lib/art-product-assets.mjs';
import {
  expectedFamilyProduct,
  suppliedAssetPlan,
  syncFamilyProducts,
} from './lib/art-product-pipeline.mjs';

/**
 * Museum-art plant pots (2026-12): Prodigi's PLANT-POT, the glossy white
 * 9 × 10.2 cm pot the four Pastel Forms pots are printed on, through the
 * Prodigi Shopify channel. One wraparound file per work, made outside the
 * repo by museum/pots/build_pots.py (pots-2026-12/builder/POT-SPEC.md).
 * Museum Masterpieces offers it at the Pastel pots' EUR 29.99. Twelve
 * museum pots went on sale on 11 Dec 2026, on the owner's word ("Yes, map
 * and release"), each mapped to its own listing on Prodigi's channel.
 */

const collectionOf = (slug) =>
  PRINT_CATALOG.collections.find((entry) => entry.slug === slug);
const artCollectionOf = (slug, catalog = family.ART_PRODUCT_CATALOG) =>
  catalog.collections.find((entry) => entry.slug === slug);
const MM = collectionOf('museum-masterpieces');
const IRISES = MM.prints.find((print) => print.slug === 'irises');
const WILLOW = MM.prints.find((print) => print.slug === 'willow-bough');
const FW = collectionOf('floating-world');
const WAVE = FW.prints.find(
  (print) => print.slug === 'the-great-wave-off-kanagawa',
);
const WAVE_POT = 'the-great-wave-off-kanagawa-plant-pot';
const FILE_ISSUE =
  'the owner’s approval of this ceramic plant pot file (its crop)';
const SHA = 'a'.repeat(64);
const LAUNCH = path.join('X:', 'launches');

/**
 * A copy of the catalogue with one pot in it, made the way `prepare` adds
 * it, with a recorded file. Floating World does not offer pots: a test that
 * uses the Great Wave (its artist is in the tags) offers them there first.
 */
function withPot(collection, print, {released = false, sha256 = SHA} = {}) {
  const catalog = structuredClone(family.ART_PRODUCT_CATALOG);
  const config = artCollectionOf(collection.slug, catalog).families;
  config['plant-pot'] ??= {prices: {pot: '29.99'}, providerSku: 'PLANT-POT'};
  syncFamilyProducts(catalog, collection, {
    families: ['plant-pot'],
    prints: [print],
  });
  const product = catalog.products.find(
    (entry) => entry.handle === family.familyHandle(print, 'plant-pot'),
  );
  product.released = released;
  product.assets = {
    files: {
      'plant-pot': {dpi: 300, height: 1287, ppi: 390.9, sha256, width: 2291},
    },
    ppi: 390.9,
  };
  return {catalog, product};
}

test('a plant pot is one PLANT-POT variant on Prodigi’s channel, from one wide file', () => {
  const spec = family.FAMILY_SPECS['plant-pot'];
  assert.equal(family.ART_PRODUCT_FAMILIES.at(-1), 'plant-pot');
  assert.equal(spec.route, 'channel');
  assert.equal(spec.providerSku, 'PLANT-POT');
  assert.equal(spec.productType, 'Plant Pots');
  assert.equal(spec.artistFamily, 'Plant pots');
  assert.ok(ARTIST_PRODUCT_FAMILIES.includes(spec.artistFamily));
  assert.equal(spec.titleSuffix, 'Plant Pot');
  assert.equal(spec.shape, null);
  assert.equal(spec.single, null);
  // Prodigi's list: not every country (no US), as the Pastel pots.
  assert.equal(spec.shippingReach, 'selected');
  assert.equal(spec.fileApproval, true);
  assert.equal(spec.ownReproduction, true);
  assert.ok(spec.tags.includes('Plant Pots'));
  assert.deepEqual(family.familyOptionNames('plant-pot'), ['Size']);

  const defs = family.familyVariantDefs('plant-pot', 'landscape');
  assert.deepEqual(
    defs.map((def) => [
      def.key,
      def.values,
      def.skuSuffix,
      def.file,
      def.providerSku,
    ]),
    [['pot', ['9 × 10.2 cm'], 'POT', 'plant-pot', 'PLANT-POT']],
  );
  // One wrap file whatever the work's shape.
  assert.deepEqual(family.familyVariantDefs('plant-pot', 'portrait'), defs);

  // Prodigi's template: 194 × 109 mm at 300 dpi, 33 px bleed a side.
  assert.deepEqual(family.PLANT_POT.file, {
    bleedPx: 33,
    dpi: 300,
    height: 1287,
    width: 2291,
  });
  assert.deepEqual(spec.suppliedFiles['plant-pot'], {
    dpi: 300,
    landscape: {height: 1287, width: 2291},
    portrait: {height: 1287, width: 2291},
  });

  assert.equal(family.familyHandle(IRISES, 'plant-pot'), 'irises-plant-pot');
  assert.equal(family.familyTitle(IRISES, 'plant-pot'), 'Irises Plant Pot');
  assert.equal(
    family.familySku(MM, IRISES, 'plant-pot', 'pot'),
    'CM-MM-01-POT',
  );
  // No other product's SKU ends the way a museum pot's does.
  for (const product of family.ART_PRODUCT_CATALOG.products)
    for (const variant of product.variants)
      assert.equal(
        variant.sku.endsWith('-POT'),
        product.family === 'plant-pot',
        variant.sku,
      );
});

// The museum pots fleet's three themes (11 Dec 2026): botanical, rimpa and
// pattern. [handle, artwork, SKU, fit of its file].
const POTS = [
  ['new-zealand-fern-plant-pot', 'mia-99168', 'CM-MM-21-POT', 'cover'],
  ['vase-of-flowers-plant-pot', 'cma-1958.46', 'CM-MM-22-POT', 'cover'],
  ['pasture-rose-plant-pot', 'cma-1959.15', 'CM-MM-23-POT', 'cover'],
  ['amaryllis-lutea-plant-pot', 'mia-4237', 'CM-MM-24-POT', 'cover'],
  ['morning-glories-plant-pot', 'met-48982', 'CM-MM-25-POT', 'cover'],
  ['wisteria-plant-pot', 'cma-1988.23.2.16', 'CM-MM-26-POT', 'cover'],
  ['hydrangea-plant-pot', 'cma-1988.23.2.13', 'CM-MM-27-POT', 'cover'],
  [
    'paulownias-and-chrysanthemums-plant-pot',
    'cma-1964.386',
    'CM-MM-28-POT',
    'cover',
  ],
  ['peony-plant-pot', 'cma-1937.700', 'CM-MM-29-POT', 'tile'],
  ['floral-sea-plant-pot', 'cma-1950.348', 'CM-MM-30-POT', 'cover'],
  ['oriental-poppies-plant-pot', 'cma-1969.236', 'CM-MM-31-POT', 'tile'],
  ['schatten-plant-pot', 'rijks-BK-1983-93-A', 'CM-MM-32-POT', 'tile'],
];

// Each pot's listing on Prodigi's Shopify channel (mapped 11 Dec 2026):
// PLANT-POT, its approved file at 0° / 100 % / 0,0, Standard shipping.
const PRODIGI_LISTINGS = {
  'new-zealand-fern-plant-pot': '7636410',
  'vase-of-flowers-plant-pot': '7636411',
  'pasture-rose-plant-pot': '7636412',
  'amaryllis-lutea-plant-pot': '7636413',
  'morning-glories-plant-pot': '7636548',
  'wisteria-plant-pot': '7636549',
  'hydrangea-plant-pot': '7636550',
  'paulownias-and-chrysanthemums-plant-pot': '7636552',
  'peony-plant-pot': '7636553',
  'floral-sea-plant-pot': '7636554',
  'oriental-poppies-plant-pot': '7636555',
  'schatten-plant-pot': '7636556',
};

test('Museum Masterpieces offers pots at EUR 29.99; twelve museum pots approved, mapped and on sale', () => {
  const config = artCollectionOf('museum-masterpieces').families['plant-pot'];
  assert.deepEqual(config.prices, {pot: '29.99'});
  assert.equal(config.providerSku, 'PLANT-POT');
  assert.match(config.providerSettings, /147873595726/);
  // Prepared from museum/pots/build_pots.py files, staged, then released.
  const pots = family.ART_PRODUCT_CATALOG.products.filter(
    (product) => product.family === 'plant-pot',
  );
  assert.deepEqual(
    pots.map((product) => [
      product.handle,
      product.artworkId,
      product.variants[0].sku,
      family.variantFile(product, product.variants[0]).provenance.aiFill.fit,
    ]),
    POTS,
  );
  for (const product of pots) {
    assert.equal(product.released, true, product.handle);
    assert.equal(family.isArtProductOnSale(product), true, product.handle);
    assert.equal(product.variants[0].priceEUR, '29.99');
    assert.equal(product.variants[0].providerSku, 'PLANT-POT');
    const file = family.variantFile(product, product.variants[0]);
    assert.deepEqual([file.width, file.height, file.dpi], [2291, 1287, 300]);
    assert.equal(file.provenance.aiFill.block_identical, true);
    // Schatten is the one under 300 ppi: 2052 museum px across (accepted).
    assert.ok(file.ppi >= 268, `${product.handle}: ${file.ppi} ppi`);
    assert.ok(product.shopify?.productId, product.handle);
    // The owner approved each file by its sha256 (11 Dec 2026); a rebuilt
    // file would need a new approval.
    assert.equal(family.detailApproved(product), true, product.handle);
    assert.equal(config.detailApprovals[product.artworkId].sha256, file.sha256);
    assert.equal(config.detailApprovals[product.artworkId].by, 'Tassos');
    // Mapped on the approved file, to the pot's own Prodigi listing.
    assert.deepEqual(product.variants[0].mapping, {
      assetSha256: file.sha256,
      channelProductId: PRODIGI_LISTINGS[product.handle],
      verified: true,
      verifiedAt: '2026-12-11',
    });
  }
  assert.equal(new Set(Object.values(PRODIGI_LISTINGS)).size, POTS.length);
  assert.deepEqual(
    family.validateArtProductCatalog(family.ART_PRODUCT_CATALOG),
    [],
  );

  // prepare adds a Draft-to-be: not released, untracked stock off, unmapped.
  const {product} = withPot(MM, WILLOW);
  assert.equal(product.handle, 'willow-bough-plant-pot');
  assert.equal(product.title, 'Willow Bough Plant Pot');
  assert.equal(product.orientation, 'portrait');
  assert.equal(product.released, false);
  assert.deepEqual(product.variants.length, 1);
  const [variant] = product.variants;
  assert.equal(variant.sku, 'CM-MM-15-POT');
  assert.equal(variant.option, '9 × 10.2 cm');
  assert.equal(variant.priceEUR, '29.99');
  assert.equal(variant.providerSku, 'PLANT-POT');
  assert.equal(variant.file, 'plant-pot');
  assert.deepEqual(variant.mapping, {verified: false});
  assert.equal(variant.inventory.tracked, true);
  assert.equal(family.isArtProductOnSale(product), false);

  // A collection that does not offer pots gets none.
  assert.throws(
    () =>
      expectedFamilyProduct(
        FW,
        WAVE,
        'plant-pot',
        artCollectionOf('floating-world').families['plant-pot'],
        artCollectionOf('floating-world'),
      ),
    /floating-world does not offer plant-pot/,
  );
});

test('each pot file needs the owner’s own approval, bound to its sha256', () => {
  const {catalog, product} = withPot(MM, IRISES, {released: true});
  const issuesOf = (data) =>
    family.familyReleaseIssues(
      data.products.find((entry) => entry.handle === product.handle),
      {catalog: data},
    );
  // The work's crop approval does not cover the pot's band: only the
  // owner's approval of this very file does.
  assert.ok(issuesOf(catalog).includes(FILE_ISSUE));
  assert.ok(!issuesOf(catalog).includes('crop approval'));
  assert.equal(family.detailApproved(product, catalog), false);

  const record = {
    at: '2026-12-10',
    by: 'Owner',
    note: 'Test: approved this pot file.',
    sha256: SHA,
  };
  artCollectionOf('museum-masterpieces', catalog).families[
    'plant-pot'
  ].detailApprovals = {[IRISES.artworkId]: record};
  assert.ok(!issuesOf(catalog).includes(FILE_ISSUE));
  assert.equal(family.detailApproved(product, catalog), true);
  // The catalogue check names a released pot without its approval.
  const unapproved = withPot(MM, IRISES, {released: true}).catalog;
  assert.ok(
    family
      .validateArtProductCatalog(unapproved)
      .includes(`art-product irises-plant-pot: released without ${FILE_ISSUE}`),
  );
  // A rebuilt file (another sha256) needs a new approval.
  const rebuilt = withPot(MM, IRISES, {released: true, sha256: 'b'.repeat(64)});
  artCollectionOf('museum-masterpieces', rebuilt.catalog).families[
    'plant-pot'
  ].detailApprovals = {[IRISES.artworkId]: record};
  assert.ok(issuesOf(rebuilt.catalog).includes(FILE_ISSUE));
});

/** A manifest row and AI-fill log as build_pots.py writes them. */
function potFixture() {
  const row = {
    aspect_trim_percent: 0,
    dpi: 300,
    file: 'products/met-384022/met-384022-plant-pot.jpg',
    fit: 'cover',
    hanger_strip_mm: 0,
    pixels: [2291, 1287],
    product: 'plant-pot',
    rotated_90: false,
    sha256: 'b'.repeat(64),
    sku: 'PLANT-POT',
    source_master: 'masters/met-384022/pot.png',
    source_sha256: 'c'.repeat(64),
    work: 'met-384022',
  };
  const assembly = {
    'met-384022/pot': {
      block_identical: true,
      canvas: [2985, 1677],
      fit: 'cover',
      status: 'ok',
    },
  };
  return {assembly, manifest: [row], row};
}

test('prepare takes a pot file drawn for PLANT-POT at 2291 × 1287 only', () => {
  const {product} = withPot(MM, WILLOW);
  const {assembly, manifest} = potFixture();
  const options = {
    artCollection: artCollectionOf('museum-masterpieces'),
    assembly,
    collection: MM,
    launchRoot: LAUNCH,
    manifest,
    masterPixels: () => null,
  };
  const plan = suppliedAssetPlan(product, options);
  assert.deepEqual(plan.problems, []);
  const [file] = plan.files;
  assert.equal(
    file.path,
    'museum/seven-products-mm/products/met-384022/met-384022-plant-pot.jpg',
  );
  // 2985 museum pixels across the 2291 px (7.64 in) file.
  assert.equal(file.ppi, 390.9);
  assert.equal(plan.minPpi, 195);
  assert.equal(file.provenance.manifestSku, 'PLANT-POT');
  assert.equal(
    plan.preview.path,
    'museum-masterpieces/plant-pot/web/willow-bough-plant-pot.webp',
  );

  const wrong = potFixture();
  wrong.row.sku = 'GLOBAL-MUG';
  wrong.row.pixels = [1287, 2291];
  const refused = suppliedAssetPlan(product, {
    ...options,
    manifest: wrong.manifest,
  });
  assert.equal(refused.problems.length, 2);
  assert.match(refused.problems.join('\n'), /drawn for GLOBAL-MUG/);
  assert.match(refused.problems.join('\n'), /file must be 2291×1287/);
});

const feedProduct = (product, {tags, original = false} = {}) => ({
  handle: product.handle,
  title: product.title,
  productType: 'Plant Pots',
  tags,
  description: original
    ? 'A soft pastel arc. Glossy white ceramic plant pot, 9 cm across'
    : 'A towering wave. Glossy white ceramic plant pot, 9 cm across the top and 10.2 cm tall, with a drainage hole',
  descriptionHtml: original
    ? '<p>A soft pastel arc.</p><ul><li>Glossy white ceramic plant pot, 9 cm across</li></ul>'
    : '<p>A towering wave.</p><ul><li>Glossy white ceramic plant pot, 9 cm across the top and 10.2 cm tall, with a drainage hole</li></ul>',
  featuredImage: {url: 'https://cdn.example/pot.jpg'},
  variants: {
    nodes: product.variants.map((variant) => ({
      sku: variant.sku,
      availableForSale: true,
      price: {amount: '29.99', currencyCode: 'EUR'},
      selectedOptions: [{name: 'Size', value: variant.option}],
    })),
  },
});

test('the feeds list a museum pot only once it is on sale, at the pot rates', () => {
  const tags = ['Museum Reproduction', 'Katsushika Hokusai', 'Plant Pots'];
  const draft = withPot(FW, WAVE);
  const live = feedProduct(draft.product, {tags});
  assert.equal(live.handle, WAVE_POT);
  // Not released: no row in any feed, whatever Shopify says.
  for (const feed of ['fixed', 'printful'])
    assert.deepEqual(
      merchantFeedRows([live], feed, 'CY', {artProducts: draft.catalog}),
      [],
      feed,
    );

  const {catalog: artProducts} = withPot(FW, WAVE, {released: true});
  assert.deepEqual(
    merchantFeedRows([live], 'printful', 'CY', {artProducts}),
    [],
  );
  const [row, ...rest] = merchantFeedRows([live], 'fixed', 'CY', {
    artProducts,
  });
  assert.equal(rest.length, 0);
  assert.equal(row.id, 'CM-FW-01-POT');
  assert.equal(row.line, 'pot');
  assert.equal(
    row.title,
    'Ceramic Plant Pot, The Great Wave off Kanagawa by Katsushika Hokusai — 9 × 10.2 cm',
  );
  // Google product taxonomy 721.
  assert.equal(
    row.google_product_category,
    'Home & Garden > Lawn & Garden > Gardening > Pots & Planters',
  );
  assert.equal(row.material, 'Glossy ceramic');
  assert.equal(row.price, '29.99 EUR');
  assert.ok(
    row.description.startsWith(
      'Ceramic plant pot printed with a band of The Great Wave off Kanagawa by Katsushika Hokusai, 9 × 10.2 cm. Glossy white ceramic plant pot',
    ),
    row.description,
  );
  // The Pastel Forms pots' rates: EUR 6.99 in Cyprus and the EU, none to
  // the US.
  const cells = merchantFeedTsv([row])
    .trimEnd()
    .split('\n')[1]
    .split('\t')
    .filter((cell) => /^[A-Z]{2}:/.test(cell));
  assert.ok(
    cells.some((cell) => cell.startsWith('CY:6.99 EUR:')),
    cells[0],
  );
  assert.ok(cells.some((cell) => cell.startsWith('DE:6.99 EUR:')));
  assert.ok(!cells.some((cell) => cell.startsWith('US:')));
  assert.equal(hasFeedShipping(row, {market: 'US'}), false);

  // A Pastel Forms pot keeps its own title and the page's copy.
  const pastel = feedProduct(
    {
      handle: 'blush-arc-pastel-plant-pot',
      title: 'Blush Arc Pastel Plant Pot',
      variants: [{sku: 'CM-POT-BLUSH', option: '9 × 10.2 cm'}],
    },
    {original: true, tags: ['Clara Mendes Original', 'Plant Pots']},
  );
  const [studio] = merchantFeedRows([pastel], 'fixed', 'CY', {artProducts});
  assert.equal(studio.title, 'Blush Arc Pastel Plant Pot — 9 × 10.2 cm');
  assert.equal(studio.google_product_category, row.google_product_category);
  assert.ok(studio.description.startsWith('A soft pastel arc.'));
});

test('the page and search descriptions lead with the pot, its size, the work and the artist', () => {
  const {catalog: artProducts} = withPot(FW, WAVE, {released: true});
  assert.match(
    museumMetaDescription(WAVE_POT, {artProducts}),
    /^Ceramic plant pot, 9 × 10\.2 cm: The Great Wave off Kanagawa by Katsushika Hokusai/,
  );
  // Not on sale: no museum description.
  assert.equal(
    museumMetaDescription(WAVE_POT, {artProducts: withPot(FW, WAVE).catalog}),
    null,
  );
});

test('the copy says whether the band is a cut of the work or a pattern repeat', () => {
  const [pot] = family.ART_PRODUCT_CATALOG.products.filter(
    (product) => product.family === 'plant-pot',
  );
  assert.match(
    family.familyReproduction(pot),
    /a part of the work cut to the pot’s wide band, and nothing is redrawn/,
  );
  const tile = structuredClone(pot);
  tile.assets.files['plant-pot'].provenance.aiFill.fit = 'tile';
  assert.match(
    family.familyReproduction(tile),
    /one repeat of the pattern, cut from the work, is set side by side/,
  );
  // The browser's copy keeps only `fit: 'cover'`.
  assert.equal(
    family.familyReproduction({...pot, assets: undefined, fit: 'cover'}),
    family.familyReproduction(pot),
  );
  assert.equal(
    family.familyReproduction({...pot, assets: undefined}),
    family.familyReproduction(tile),
  );
});

test('the preview shows the pot from the front, the middle of the file facing', async () => {
  const {height, width, bleedPx} = family.PLANT_POT.file;
  // Green bleed, blue outer thirds, red middle third: the front is red and
  // no bleed shows.
  const third = Math.round((width - 2 * bleedPx) / 3);
  const file = await sharp({
    create: {background: '#00ff00', channels: 3, height, width},
  })
    .composite([
      {
        input: {
          create: {
            background: '#0000ff',
            channels: 3,
            height: height - 2 * bleedPx,
            width: width - 2 * bleedPx,
          },
        },
        left: bleedPx,
        top: bleedPx,
      },
      {
        input: {
          create: {
            background: '#ff0000',
            channels: 3,
            height: height - 2 * bleedPx,
            width: third,
          },
        },
        left: bleedPx + third,
        top: bleedPx,
      },
    ])
    .jpeg()
    .toBuffer();
  const preview = await renderSuppliedPreview(
    {
      family: 'plant-pot',
      files: [{provenance: {rotated90: false}}],
      handle: WAVE_POT,
      preview: {height: 2000, width: 1600},
    },
    file,
  );
  const {data, info} = await sharp(preview)
    .raw()
    .toBuffer({resolveWithObject: true});
  assert.deepEqual([info.width, info.height], [1600, 2000]);
  let red = 0;
  let blue = 0;
  let green = 0;
  for (let index = 0; index < data.length; index += info.channels) {
    const [r, g, b] = [data[index], data[index + 1], data[index + 2]];
    if (r > 120 && g < 80 && b < 80) red += 1;
    if (b > 120 && r < 80 && g < 80) blue += 1;
    if (g > 120 && r < 80 && b < 80) green += 1;
  }
  // The front third fills most of the visible half of the pot.
  assert.ok(red > 500_000, `${red} red pixels`);
  assert.ok(blue > 0 && blue < red / 3, `${blue} blue, ${red} red`);
  assert.equal(green, 0, 'the bleed is not shown');
});

test('the Pastel Forms page lists the museum pots on sale, in catalogue order', async () => {
  const pots = await import('../app/lib/plantPots.ts');
  assert.equal(pots.PLANT_POTS_QUERY, 'product_type:"Plant Pots"');
  const handles = pots.museumPotHandles();
  assert.deepEqual(
    handles,
    family.ART_PRODUCT_CATALOG.products
      .filter((product) => product.family === 'plant-pot' && product.released)
      .map((product) => product.handle),
  );
  assert.equal(handles.length, 12);
  // A staged pot is not listed.
  const {catalog, product} = withPot(MM, IRISES);
  assert.ok(!pots.museumPotHandles(catalog).includes(product.handle));
  // Storefront order does not matter; pastel pots and missing pots drop out.
  const storefront = [
    {handle: handles[2]},
    {handle: 'blush-arc-pastel-plant-pot'},
    {handle: handles[0]},
  ];
  assert.deepEqual(
    pots.museumPotsInOrder(storefront, handles).map((entry) => entry.handle),
    [handles[0], handles[2]],
  );
});
