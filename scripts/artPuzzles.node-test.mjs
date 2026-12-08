import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import * as family from '../app/lib/artProductCatalog.ts';
import {shopProductTypes} from '../app/lib/catalogFilters.ts';
import {
  hasFeedShipping,
  merchantFeedRows,
  merchantFeedTsv,
} from '../app/lib/merchantFeed.ts';
import {
  museumMetaDescription,
  museumProductFacts,
} from '../app/lib/museumProductFacts.ts';
import {PRINT_CATALOG} from '../app/lib/printCatalog.ts';
import {
  hasPuzzleShippingFees,
  PUZZLE_PRODUCT_TYPE,
  PUZZLE_SHIPPING_FEES,
  puzzleFeeTableIssues,
  puzzleShippingFee,
} from '../app/lib/puzzleShipping.ts';
import {
  CLOUDPRINTER_DISPATCH_WINDOW_BUSINESS_DAYS,
  CLOUDPRINTER_PRODUCT_TYPES,
  fulfilmentWindows,
} from '../app/lib/storefrontBasics.ts';
import {renderSuppliedPreview} from './lib/art-product-assets.mjs';
import {
  buildFamilyProductInput,
  familyHandoffRows,
  familyImageAlt,
  familyStatus,
  parseFamilyMappings,
} from './lib/art-product-pipeline.mjs';

/**
 * Museum-art jigsaw puzzles (2026-12): Cloudprinter's 1000-piece puzzle,
 * 68 × 48 cm, printed in Germany and sent inside the EU. The first family a
 * third supplier makes. Six works are in the catalogue, staged in the data
 * only: no Shopify ids, no approved price, not released.
 */
const collectionOf = (slug) =>
  PRINT_CATALOG.collections.find((entry) => entry.slug === slug);
const artCollectionOf = (slug, catalog = family.ART_PRODUCT_CATALOG) =>
  catalog.collections.find((entry) => entry.slug === slug);
const FW = collectionOf('floating-world');
const WAVE = FW.prints.find(
  (print) => print.slug === 'the-great-wave-off-kanagawa',
);
const puzzles = (catalog = family.ART_PRODUCT_CATALOG) =>
  catalog.products.filter((product) => product.family === 'puzzle');
const WAVE_HANDLE = 'the-great-wave-off-kanagawa-jigsaw-puzzle';
const wavePuzzle = (catalog = family.ART_PRODUCT_CATALOG) =>
  catalog.products.find((product) => product.handle === WAVE_HANDLE);
/** The order-routing contract with the Cloudprinter fulfilment work. */
const PUZZLE_SKU = /-PUZZLE\d+$/;
const FEES = {DE: '7.90', FR: '9.90', CY: '12.90'};
const FEE_ISSUE = 'a shipping fee per country in app/lib/puzzleShipping.ts';

/** A copy of the catalogue where the Great Wave puzzle is on sale. */
function withWaveReleased() {
  const catalog = structuredClone(family.ART_PRODUCT_CATALOG);
  artCollectionOf('floating-world', catalog).families.puzzle.prices = {
    1000: '39.99',
  };
  const product = wavePuzzle(catalog);
  product.released = true;
  for (const variant of product.variants) {
    variant.priceEUR = '39.99';
    variant.inventory.tracked = false;
  }
  return catalog;
}

test('a puzzle is one 1000-piece variant on Cloudprinter, from one wide file', () => {
  const spec = family.FAMILY_SPECS.puzzle;
  assert.equal(spec.route, 'cloudprinter');
  assert.equal(spec.productType, 'Jigsaw Puzzles');
  assert.equal(spec.productType, PUZZLE_PRODUCT_TYPE);
  assert.ok(CLOUDPRINTER_PRODUCT_TYPES.includes(spec.productType));
  assert.equal(spec.artistFamily, 'Puzzles');
  assert.equal(spec.shippingReach, 'eu');
  assert.deepEqual(family.familyOptionNames('puzzle'), ['Pieces']);
  const defs = family.familyVariantDefs('puzzle', 'landscape');
  assert.deepEqual(
    defs.map((def) => [def.key, def.values, def.skuSuffix, def.file]),
    [['1000', ['1000 pieces'], 'PUZZLE1000', 'puzzle-1000']],
  );
  // Landscape only: an upright work would get the same wide file.
  assert.deepEqual(family.familyVariantDefs('puzzle', 'portrait'), defs);
  // Cloudprinter's product and its printed box (dashboard, 2026-12-08).
  assert.equal(defs[0].providerSku, 'puzzle_680x480_mm_1000_pieces');
  assert.deepEqual(defs[0].providerAttributes, {
    box: 'puzzle_box_printed_373x273x56_mm',
  });

  // The 690 × 490 mm page: 68 × 48 cm plus 5 mm bleed a side, 300 dpi.
  assert.deepEqual(family.puzzleFilePixels(), {height: 5787, width: 8150});
  assert.deepEqual(spec.suppliedFiles['puzzle-1000'], {
    dpi: 300,
    landscape: {height: 5787, width: 8150},
    portrait: {height: 5787, width: 8150},
  });
  for (const key of family.PUZZLE_1000.provisional)
    assert.ok(key in family.PUZZLE_1000, key);

  assert.equal(family.familyHandle(WAVE, 'puzzle'), WAVE_HANDLE);
  assert.equal(
    family.familyTitle(WAVE, 'puzzle'),
    'The Great Wave off Kanagawa Jigsaw Puzzle',
  );
  const sku = family.familySku(FW, WAVE, 'puzzle', '1000');
  assert.equal(sku, 'CM-FW-01-PUZZLE1000');
  assert.match(sku, PUZZLE_SKU);
  // No other family's SKU ends the way the fulfilment work routes puzzles.
  for (const product of family.ART_PRODUCT_CATALOG.products)
    for (const variant of product.variants)
      assert.equal(
        PUZZLE_SKU.test(variant.sku),
        product.family === 'puzzle',
        variant.sku,
      );

  // Cloudprinter's windows, not Prodigi's (provisional).
  assert.equal(
    fulfilmentWindows(spec.productType, WAVE_HANDLE, spec.tags, null).dispatch,
    CLOUDPRINTER_DISPATCH_WINDOW_BUSINESS_DAYS,
  );
});

test('six works are in the data: staged nowhere, unpriced, not on sale', () => {
  assert.deepEqual(
    puzzles().map((product) => [
      product.handle,
      product.variants.map((variant) => variant.sku),
    ]),
    [
      [WAVE_HANDLE, ['CM-FW-01-PUZZLE1000']],
      ['irises-jigsaw-puzzle', ['CM-MM-01-PUZZLE1000']],
      [
        'wheatstacks-snow-effect-morning-jigsaw-puzzle',
        ['CM-MM-03-PUZZLE1000'],
      ],
      ['strawberry-thief-jigsaw-puzzle', ['CM-MM-06-PUZZLE1000']],
      ['the-night-cafe-jigsaw-puzzle', ['CM-MM-07-PUZZLE1000']],
      ['roses-in-a-vase-jigsaw-puzzle', ['CM-MM-09-PUZZLE1000']],
    ],
  );
  for (const product of puzzles()) {
    assert.equal(product.released, false, product.handle);
    assert.equal(product.orientation, 'landscape', product.handle);
    assert.equal(product.shopify, undefined, product.handle);
    assert.equal(product.assets, undefined, product.handle);
    assert.equal(family.isArtProductOnSale(product), false);
    assert.equal(family.isUnreleasedArtProductHandle(product.handle), true);
    assert.equal(family.artProductPage(product.handle), null);
    assert.equal(museumProductFacts(product.handle), null);
    const [variant] = product.variants;
    assert.equal(variant.priceEUR, undefined, 'no approved price');
    assert.deepEqual(variant.inventory, {
      policy: 'DENY',
      quantity: 0,
      tracked: true,
    });
    assert.deepEqual(variant.mapping, {verified: false});
    assert.deepEqual(
      familyStatus(product),
      {
        current: false,
        mapped: false,
        next: 'prepare --families',
        released: false,
        retired: null,
        staged: false,
      },
      product.handle,
    );
  }
  assert.ok(!family.releasedArtProductTypes().includes('Jigsaw Puzzles'));
  assert.ok(!shopProductTypes().includes('Jigsaw Puzzles'));
  assert.deepEqual(family.validateArtProductCatalog(), []);
});

test('the proposed price is not an approval: nothing can be staged with it', () => {
  for (const slug of ['floating-world', 'museum-masterpieces']) {
    const config = artCollectionOf(slug).families.puzzle;
    assert.deepEqual(config.proposedPrices, {1000: '39.99'});
    assert.equal(config.prices, undefined);
    assert.equal(config.priceEUR, undefined);
  }
  assert.throws(
    () =>
      buildFamilyProductInput(wavePuzzle(), {
        artCollection: artCollectionOf('floating-world'),
        collection: FW,
      }),
    /no approved puzzle price yet/,
  );
  // Shopify ids without an approved price are refused.
  const staged = structuredClone(family.ART_PRODUCT_CATALOG);
  wavePuzzle(staged).shopify = {
    productId: 'gid://shopify/Product/1',
    variantIds: {1000: 'gid://shopify/ProductVariant/1'},
  };
  assert.ok(
    family
      .validateArtProductCatalog(staged)
      .includes(
        `art-product ${WAVE_HANDLE}: staged or released without an approved puzzle price`,
      ),
  );
  // A proposal must name a real size and look like a price.
  const wrong = structuredClone(family.ART_PRODUCT_CATALOG);
  artCollectionOf('floating-world', wrong).families.puzzle.proposedPrices = {
    500: '29.9',
  };
  const problems = family.validateArtProductCatalog(wrong);
  assert.ok(
    problems.some((p) =>
      /puzzle proposed price "500" is not one of 1000/.test(p),
    ),
    problems.join('\n'),
  );
  assert.ok(problems.some((p) => /proposed price 500 must look like/.test(p)));
});

test('no puzzle is released while the fee table is empty', () => {
  assert.equal(hasPuzzleShippingFees(), false, 'no fees until the quotes');
  assert.deepEqual(puzzleFeeTableIssues(), []);
  const issues = (fees) =>
    family.familyReleaseIssues({...wavePuzzle(), released: true}, {fees});
  assert.ok(issues(PUZZLE_SHIPPING_FEES).includes(FEE_ISSUE));
  assert.ok(!issues(FEES).includes(FEE_ISSUE));
  // A released puzzle with no table fails the catalogue check.
  const released = withWaveReleased();
  assert.ok(
    family
      .validateArtProductCatalog(released)
      .includes(`art-product ${WAVE_HANDLE}: released without ${FEE_ISSUE}`),
  );
  // Inside the EU only, in EUR with cents.
  assert.deepEqual(puzzleFeeTableIssues({US: '9.90', DE: '7.9'}), [
    'puzzleShipping: US is not an EU-27 country code (puzzles ship inside the EU only)',
    'puzzleShipping: the DE fee must look like "9.90" (EUR, VAT included)',
  ]);
  assert.ok(
    family
      .validateArtProductCatalog(undefined, {fees: {US: '9.90'}})
      .some((p) => p.startsWith('puzzleShipping: US')),
  );
});

test('the page fee line reads the table by country', () => {
  const puzzle = {productType: 'Jigsaw Puzzles'};
  const variant = {availableForSale: true, price: {currencyCode: 'EUR'}};
  assert.deepEqual(puzzleShippingFee(puzzle, variant, 'de', FEES), {
    amount: '7.90',
    currencyCode: 'EUR',
  });
  assert.equal(puzzleShippingFee(puzzle, variant, 'IT', FEES), null);
  assert.equal(puzzleShippingFee(puzzle, variant, 'DE'), null, 'empty table');
  assert.equal(
    puzzleShippingFee({productType: 'Blankets'}, variant, 'DE', FEES),
    null,
  );
  assert.equal(
    puzzleShippingFee(
      puzzle,
      {...variant, availableForSale: false},
      'DE',
      FEES,
    ),
    null,
  );
  assert.equal(
    puzzleShippingFee(
      puzzle,
      {...variant, price: {currencyCode: 'USD'}},
      'DE',
      FEES,
    ),
    null,
  );
});

test('the copy says what it is, where it is printed, and that it is not a toy', () => {
  const spec = family.FAMILY_SPECS.puzzle;
  assert.deepEqual(spec.bullets, [
    '1,000-piece jigsaw puzzle, 68 × 48 cm when finished',
    'Printed on 1.9 mm board and cut into 1,000 pieces',
    'In a printed cardboard box, about 37 × 27 × 6 cm',
  ]);
  assert.deepEqual(
    spec.details.map((detail) => detail.label),
    ['Puzzle', 'Box', 'Printed in', 'Age'],
  );
  assert.equal(
    spec.details[2].text,
    'Germany, to order, and sent tracked inside the EU.',
  );
  // 2009/48/EC, Annex I, point 8: over 500 pieces is not a toy.
  assert.equal(spec.details[3].text, 'For adults; not a toy.');
  const text = JSON.stringify([spec.bullets, spec.details, spec.seoSuffix]);
  assert.doesNotMatch(text, /made in|eco|sustainab|safe|recycl/i);
  // Its own sentence, whatever the file log calls its fit.
  const cover = {
    ...wavePuzzle(),
    assets: {files: {'puzzle-1000': {provenance: {aiFill: {fit: 'cover'}}}}},
  };
  assert.equal(family.familyReproduction(cover), spec.reproduction);
  assert.match(spec.reproduction, /Nothing is redrawn or filled in/);

  // On sale, the page and the meta description lead with the product.
  const released = withWaveReleased();
  assert.equal(
    family.artProductPage(WAVE_HANDLE, released).size,
    '1000 pieces',
  );
  assert.match(
    museumMetaDescription(WAVE_HANDLE, {artProducts: released}),
    /^Jigsaw puzzle, 1000 pieces: The Great Wave off Kanagawa by Katsushika Hokusai/,
  );
  assert.equal(
    familyImageAlt(wavePuzzle(), {collection: FW}),
    'The Great Wave off Kanagawa by Katsushika Hokusai as a jigsaw puzzle',
  );
});

/** The puzzle as the Storefront API would list it in the feeds. */
const feedProduct = (product, {currency = 'EUR'} = {}) => ({
  handle: product.handle,
  title: product.title,
  productType: 'Jigsaw Puzzles',
  tags: ['Museum Reproduction', 'Katsushika Hokusai', 'Puzzles'],
  description:
    'A towering wave. 1,000-piece jigsaw puzzle, 68 × 48 cm when finished',
  descriptionHtml:
    '<p>A towering wave.</p><ul><li>1,000-piece jigsaw puzzle, 68 × 48 cm when finished</li></ul>',
  featuredImage: {url: 'https://cdn.example/puzzle.jpg'},
  variants: {
    nodes: product.variants.map((variant) => ({
      sku: variant.sku,
      availableForSale: true,
      price: {amount: '39.99', currencyCode: currency},
      selectedOptions: [{name: 'Pieces', value: variant.option}],
    })),
  },
});

test('the feeds list a puzzle only once it is on sale, in the quoted-fee feed', () => {
  const live = feedProduct(wavePuzzle());
  // Not released: no row in any feed, whatever Shopify says.
  assert.deepEqual(merchantFeedRows([live], 'fixed'), []);
  assert.deepEqual(merchantFeedRows([live], 'printful'), []);

  const artProducts = withWaveReleased();
  assert.deepEqual(merchantFeedRows([live], 'fixed', 'CY', {artProducts}), []);
  const [row, ...rest] = merchantFeedRows([live], 'printful', 'CY', {
    artProducts,
  });
  assert.equal(rest.length, 0);
  assert.equal(row.id, 'CM-FW-01-PUZZLE1000');
  assert.equal(row.line, 'puzzle');
  assert.equal(
    row.title,
    'Jigsaw Puzzle, The Great Wave off Kanagawa by Katsushika Hokusai, 1000 pieces',
  );
  // Google product taxonomy 2618.
  assert.equal(
    row.google_product_category,
    'Toys & Games > Puzzles > Jigsaw Puzzles',
  );
  assert.equal(row.product_type, 'Puzzles > Katsushika Hokusai');
  assert.equal(row.material, 'Cardboard');
  assert.equal(row.age_group, 'adult');
  assert.equal(row.gender, '');
  assert.equal(row.identifier_exists, 'no');
  assert.equal(row.brand, 'Clara Mendes');
  assert.equal(row.price, '39.99 EUR');
  assert.equal(row.printfulFee, null);
  assert.ok(
    row.description.startsWith(
      'Jigsaw puzzle printed with The Great Wave off Kanagawa by Katsushika Hokusai, 1000 pieces. 1,000-piece jigsaw puzzle, 68 × 48 cm when finished.',
    ),
    row.description,
  );

  // Shipping: one value per country of the table, Cloudprinter's dispatch.
  const shipping = {market: 'CY', includeUs: true, puzzleFees: FEES};
  const cells = merchantFeedTsv([row], shipping)
    .trimEnd()
    .split('\n')[1]
    .split('\t')
    .filter((cell) => /^[A-Z]{2}:/.test(cell));
  assert.deepEqual(cells, [
    'CY:12.90 EUR:4:6:5:10',
    'FR:9.90 EUR:4:6:5:10',
    'DE:7.90 EUR:4:6:5:10',
  ]);
  // The empty table, and the US: no rate, so the row is left out.
  assert.equal(hasFeedShipping(row, {market: 'CY', includeUs: true}), false);
  assert.equal(hasFeedShipping(row, {market: 'US'}), false);
  assert.throws(() => merchantFeedTsv([row]), /No CY delivery rate/);
});

test('the pipeline hands puzzles to Cloudprinter and never maps them itself', () => {
  assert.throws(
    () => parseFamilyMappings(FW, 'puzzle', [`${WAVE.slug}=123`]),
    /made by Cloudprinter/,
  );
  // The mapping the fulfilment work records: the product and the file URL.
  const product = structuredClone(wavePuzzle());
  product.assets = {
    files: {'puzzle-1000': {path: 'x.jpg', sha256: 'a'.repeat(64)}},
    print: {path: 'x.jpg', sha256: 'a'.repeat(64)},
  };
  const [variant] = product.variants;
  variant.mapping = {assetSha256: 'a'.repeat(64), verified: true};
  assert.equal(family.variantMappingCurrent(product, variant), false);
  variant.mapping.cloudprinterProduct = variant.providerSku;
  variant.mapping.printFileUrl = 'https://files.example/wave.pdf';
  assert.equal(family.variantMappingCurrent(product, variant), true);
  variant.mapping.cloudprinterProduct = 'another-product';
  assert.equal(family.variantMappingCurrent(product, variant), false);

  product.shopify = {productId: 'gid://shopify/Product/1', variantIds: {}};
  const [row] = familyHandoffRows([product], {
    artCollection: artCollectionOf('floating-world'),
    collection: FW,
    launchRoot: 'X:/launches',
    route: 'cloudprinter',
    sha256: () => 'a'.repeat(64),
  });
  assert.equal(row.sku, 'CM-FW-01-PUZZLE1000');
  assert.equal(row.providerSku, family.PUZZLE_1000.supplierProduct);
  assert.equal(row.printFileUrl, 'https://files.example/wave.pdf');
  assert.ok(!('prodigiChannelProductId' in row));
});

test('the preview shows the finished puzzle flat, without its bleed', async () => {
  const {height, width} = family.puzzleFilePixels();
  // A red file with a green bleed band: no green may show.
  const bleed = Math.round((width * 5) / 690);
  const file = await sharp({
    create: {background: '#00ff00', channels: 3, height, width},
  })
    .composite([
      {
        input: {
          create: {
            background: '#ff0000',
            channels: 3,
            height: height - 2 * bleed,
            width: width - 2 * bleed,
          },
        },
        left: bleed,
        top: bleed,
      },
    ])
    .jpeg()
    .toBuffer();
  const preview = await renderSuppliedPreview(
    {
      family: 'puzzle',
      files: [{provenance: {rotated90: false}}],
      handle: WAVE_HANDLE,
      preview: {height: 2000, width: 1600},
    },
    file,
  );
  const {data, info} = await sharp(preview)
    .raw()
    .toBuffer({resolveWithObject: true});
  assert.deepEqual([info.width, info.height], [1600, 2000]);
  let red = 0;
  let green = 0;
  for (let index = 0; index < data.length; index += info.channels) {
    const [r, g, b] = [data[index], data[index + 1], data[index + 2]];
    if (r > 200 && g < 60 && b < 60) red += 1;
    if (g > 200 && r < 60 && b < 60) green += 1;
  }
  // 1400 px wide at the finished 68:48 shape.
  assert.ok(red > 1380 * 970, `${red} red pixels`);
  assert.equal(green, 0, 'the bleed is not shown');
});
