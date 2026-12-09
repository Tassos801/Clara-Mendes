import assert from 'node:assert/strict';
import {mkdtempSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {PDFDocument} from 'pdf-lib';
import sharp from 'sharp';
import * as family from '../app/lib/artProductCatalog.ts';
import * as registryModule from '../app/lib/artRegistry.ts';
import {artistProducts, productArtworkCredit} from '../app/lib/artistShops.ts';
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
import {boxOrderBlockIssues} from '../app/lib/puzzle/boxOrderFile.ts';
import {
  hasPuzzleShippingFees,
  missingPuzzleFeeCountries,
  PUZZLE_PRODUCT_TYPE,
  PUZZLE_SHIPPING_FEES,
  puzzleFeeProbes,
  puzzleFeeTableIssues,
  puzzleQuoteCheck,
  puzzleShippingFee,
} from '../app/lib/puzzleShipping.ts';
import {
  CLOUDPRINTER_DISPATCH_WINDOW_BUSINESS_DAYS,
  CLOUDPRINTER_PRODUCT_TYPES,
  fulfilmentWindows,
  SHIPPING_COUNTRY_CODES,
} from '../app/lib/storefrontBasics.ts';
import {
  checkCloudprinterBoxPdf,
  checkCloudprinterPrintPdf,
  md5 as md5Of,
  renderSuppliedPreview,
} from './lib/art-product-assets.mjs';
import {createFamilySteps} from './lib/art-product-steps.mjs';
import {
  buildFamilyProductInput,
  cloudprinterMappingPlan,
  cloudprinterQuotePlan,
  familyDescription,
  familyHandoffRows,
  familyImageAlt,
  familyStatus,
  parseFamilyMappings,
  quoteAddress,
  suppliedAssetPlan,
} from './lib/art-product-pipeline.mjs';

/**
 * Museum-art jigsaw puzzles (2026-12): Cloudprinter's 1000-piece puzzle,
 * 68 × 48 cm, printed in the EU and sent inside the EU. The first family a
 * third supplier makes. Six works are in the catalogue, staged in the data
 * only: no Shopify ids, not released. The owner approved EUR 39.99 and the
 * fee table on 2026-12-08 ("Yes, approve both").
 */
import {
  BOX_ORDER_BLOCK,
  BOX_ZONE,
  boxTemplatePdf,
} from './lib/puzzle-box-fixture.mjs';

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
/** Test fees: three countries (feed cells) and all 27 (the release gate). */
const FEES = {DE: '7.90', FR: '9.90', CY: '12.90'};
const ALL_FEES = {
  ...Object.fromEntries(SHIPPING_COUNTRY_CODES.map((code) => [code, '9.90'])),
  ...FEES,
};
const FEE_ISSUE =
  'a shipping fee for every EU-27 country in app/lib/puzzleShipping.ts';
const PROFILE_ISSUE =
  'a recorded check that the puzzles’ Shopify shipping profile holds the fees of app/lib/puzzleShipping.ts (families.puzzle.shippingProfile)';
const FILE_ISSUE = 'the owner’s approval of this jigsaw puzzle file (its crop)';
const MD5 = '0123456789abcdef0123456789abcdef';
const BOX_MD5 = 'fedcba9876543210fedcba9876543210';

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
  // Cloudprinter's product and its two options, box and material
  // (dashboard, product 1575, Options tab, 2026-12-08).
  assert.equal(defs[0].providerSku, 'puzzle_680x480_mm_1000_pieces');
  assert.deepEqual(defs[0].providerAttributes, {
    box: 'puzzle_box_printed_373x273x56_mm',
    material: 'puzzle_cardboard',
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

const SHOPIFY_FILES = 'https://cdn.shopify.com/s/files/1/1027/6533/0766/files/';

test('six works are in the data: priced, prepared, mapped and on sale', () => {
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
  // Prepared 2026-12-08 from the puzzle print files (supplied, checked
  // against their manifest rows); the Night Café file was enlarged to the
  // puzzle size and prepared the same day. The Great Wave file was rebuilt
  // on 2026-12-09 from the Minneapolis scan (the Met scan gave 132.1).
  const PREPARED = {
    [WAVE_HANDLE]: 324.3,
    'irises-jigsaw-puzzle': 332.1,
    'wheatstacks-snow-effect-morning-jigsaw-puzzle': 362.6, // file rebuilt 2026-12-08 (edge on the cut line)
    'strawberry-thief-jigsaw-puzzle': 434.1,
    'the-night-cafe-jigsaw-puzzle': 272.7,
    'roses-in-a-vase-jigsaw-puzzle': 536.6,
  };
  assert.equal(Object.keys(PREPARED).length, puzzles().length);
  for (const product of puzzles()) {
    const prepared = product.handle in PREPARED;
    // Released 2026-12-09: the five Museum Masterpieces puzzles on the
    // owner's "Yes, release five", and the Great Wave, with its file from
    // the Minneapolis scan, on his "Yes, release it".
    const onSale = true;
    assert.equal(product.released, onSale, product.handle);
    assert.equal(product.orientation, 'landscape', product.handle);
    // Staged 2026-12-08 on the owner's "Yes, create drafts". The ids are
    // Shopify's own.
    assert.match(
      product.shopify.productId,
      /^gid:\/\/shopify\/Product\/\d+$/,
      product.handle,
    );
    assert.match(
      product.shopify.variantIds['1000'],
      /^gid:\/\/shopify\/ProductVariant\/\d+$/,
      product.handle,
    );
    if (prepared) {
      assert.equal(product.assets.ppi, PREPARED[product.handle]);
      const file = product.assets.files['puzzle-1000'];
      assert.deepEqual([file.width, file.height, file.dpi], [8150, 5787, 300]);
      assert.equal(file.provenance.aiFill.block_identical, true);
      assert.match(file.provenance.manifestSku, /^Cloudprinter puzzle_680x480_mm_1000_pieces/);
    } else assert.equal(product.assets, undefined, product.handle);
    assert.equal(family.isArtProductOnSale(product), onSale);
    assert.equal(family.isUnreleasedArtProductHandle(product.handle), !onSale);
    // Only a puzzle on sale has a page and its facts.
    assert.equal(
      family.artProductPage(product.handle)?.family ?? null,
      onSale ? 'puzzle' : null,
    );
    assert.equal(
      museumProductFacts(product.handle)?.family ?? null,
      onSale ? 'puzzle' : null,
    );
    const [variant] = product.variants;
    assert.equal(variant.priceEUR, '39.99', 'the owner’s price');
    // Printed to order: release stops the stock count; a Draft keeps it.
    assert.deepEqual(variant.inventory, {
      policy: 'DENY',
      quantity: 0,
      tracked: !onSale,
    });
    // Mapped: all six approved works, each with its print PDF (hosted
    // 2026-12-08) and its box TEMPLATE (hosted and mapped 2026-12-09, after
    // the owner approved the sheets with the address) on Shopify Files:
    // full https addresses, so no files base is needed. The box file
    // carries its order block, which takes each order's barcode. The Great
    // Wave's two files, built from the Minneapolis scan, were hosted and
    // mapped on 2026-12-09 ("Yes, upload and map").
    const isMapped = true;
    if (isMapped) {
      const slug = product.handle.replace(/-jigsaw-puzzle$/, '');
      const {printFile, boxFile, ...rest} = variant.mapping;
      assert.deepEqual(
        rest,
        {
          assetSha256: product.assets.print.sha256,
          cloudprinterProduct: 'puzzle_680x480_mm_1000_pieces',
          verified: true,
          verifiedAt: '2026-12-09',
        },
        product.handle,
      );
      assert.equal(printFile.path, `${SHOPIFY_FILES}${slug}-puzzle-1000.pdf`);
      assert.equal(
        boxFile.path,
        `${SHOPIFY_FILES}${slug}-puzzle-1000-box-template.pdf`,
      );
      for (const file of [printFile, boxFile])
        assert.match(file.md5, /^[0-9a-f]{32}$/, product.handle);
      assert.notEqual(printFile.md5, boxFile.md5, product.handle);
      // The order block: 4096 bytes, the last object of the file, with the
      // barcode zone of 100 × 12 mm on the back side of the box.
      assert.deepEqual(boxOrderBlockIssues(boxFile.orderBlock), [], product.handle);
      assert.equal(boxFile.orderBlock.length, 4096, product.handle);
      assert.deepEqual(boxFile.orderBlock.zone, BOX_ZONE, product.handle);
      assert.ok(boxFile.orderBlock.offset > 5_000_000, product.handle);
    } else assert.deepEqual(variant.mapping, {verified: false});
    const {next, ...status} = familyStatus(product);
    assert.deepEqual(
      status,
      {
        current: prepared,
        mapped: isMapped,
        released: onSale,
        retired: null,
        staged: true,
      },
      product.handle,
    );
    assert.match(next, onSale ? /^verify$/ : /^owner reviews → release --family$/);
  }
  // One Shopify product each: no id is shared.
  assert.equal(
    new Set(puzzles().map((product) => product.shopify.productId)).size,
    puzzles().length,
  );
  // On sale, so the shop's Product tabs and the feeds know the type.
  assert.ok(family.releasedArtProductTypes().includes('Jigsaw Puzzles'));
  assert.ok(shopProductTypes().includes('Jigsaw Puzzles'));
  assert.deepEqual(family.validateArtProductCatalog(), []);
});

test('the owner’s price is recorded: EUR 39.99, and without it nothing is staged', () => {
  // Approved by the owner in chat on 2026-12-08: "Yes, approve both".
  for (const slug of ['floating-world', 'museum-masterpieces']) {
    const config = artCollectionOf(slug).families.puzzle;
    assert.deepEqual(config.prices, {1000: '39.99'});
    assert.equal(config.proposedPrices, undefined);
    assert.equal(config.priceEUR, undefined);
  }
  const input = buildFamilyProductInput(wavePuzzle(), {
    artCollection: artCollectionOf('floating-world'),
    collection: FW,
  });
  assert.deepEqual(
    input.variants.map((variant) => variant.price),
    ['39.99'],
  );
  // The gate still holds where a collection has only a proposal.
  const proposed = structuredClone(family.ART_PRODUCT_CATALOG);
  const fwPuzzle = artCollectionOf('floating-world', proposed).families.puzzle;
  delete fwPuzzle.prices;
  fwPuzzle.proposedPrices = {1000: '39.99'};
  for (const variant of wavePuzzle(proposed).variants) delete variant.priceEUR;
  assert.throws(
    () =>
      buildFamilyProductInput(wavePuzzle(proposed), {
        artCollection: artCollectionOf('floating-world', proposed),
        collection: FW,
      }),
    /no approved puzzle price yet/,
  );
  // Shopify ids without an approved price are refused.
  wavePuzzle(proposed).shopify = {
    productId: 'gid://shopify/Product/1',
    variantIds: {1000: 'gid://shopify/ProductVariant/1'},
  };
  assert.ok(
    family
      .validateArtProductCatalog(proposed)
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

test('the fee table is the owner’s, for all 27 EU countries', () => {
  // Approved by the owner in chat on 2026-12-08: "Yes, approve both".
  const byFee = {};
  for (const [country, fee] of Object.entries(PUZZLE_SHIPPING_FEES))
    (byFee[fee] ??= []).push(country);
  assert.deepEqual(byFee, {
    '7.49': ['AT', 'BE', 'DE', 'LU', 'NL'],
    '9.99': ['ES', 'FR', 'IT'],
    '15.49': ['BG'],
    '12.49': [
      'CY', 'CZ', 'DK', 'EE', 'FI', 'GR', 'HR', 'HU', 'IE', 'LT', 'LV',
      'MT', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK',
    ],
  });
  assert.equal(hasPuzzleShippingFees(), true);
  assert.deepEqual(missingPuzzleFeeCountries(), []);
  assert.deepEqual(puzzleFeeTableIssues(), []);
});

test('no puzzle is released until the fee table holds all 27 EU countries', () => {
  const issues = (fees) =>
    family.familyReleaseIssues({...wavePuzzle(), released: true}, {fees});
  assert.ok(!issues(PUZZLE_SHIPPING_FEES).includes(FEE_ISSUE));
  assert.ok(issues({}).includes(FEE_ISSUE), 'an empty table');
  assert.equal(missingPuzzleFeeCountries({}).length, 27);
  assert.ok(issues(FEES).includes(FEE_ISSUE), 'three countries are not enough');
  assert.equal(missingPuzzleFeeCountries(FEES).length, 24);
  assert.ok(!issues(ALL_FEES).includes(FEE_ISSUE));
  // A released puzzle with no table fails the catalogue check.
  const released = withWaveReleased();
  assert.ok(
    family
      .validateArtProductCatalog(released, {fees: {}})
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

test('no puzzle is released without a recorded read of the Shopify shipping profile', () => {
  // The table is what the page and the feeds state; checkout charges the
  // puzzles' own Shopify profile. A Draft cannot be quoted in a cart or a
  // draft order, so the pre-release proof is the profile as read in Shopify
  // admin, recorded 2026-12-08 in both collections; `verify` quotes carts
  // after release.
  for (const slug of ['floating-world', 'museum-masterpieces']) {
    const record = artCollectionOf(slug).families.puzzle.shippingProfile;
    assert.equal(record.confirmedAt, '2026-12-08', slug);
    assert.equal(record.by, 'Claude (read in Shopify admin)', slug);
    assert.match(record.note, /DeliveryProfile 151571202382/);
    for (const fee of ['7.49', '9.99', '12.49', '15.49'])
      assert.ok(record.note.includes(`EUR ${fee}`), fee);
  }
  // With it, the real six lose that line, and no code gate is left for
  // any of them. The Great Wave's file was rebuilt from the Minneapolis
  // scan on 2026-12-09 (324.3 ppi, above the floor); the owner cleared
  // that scan's two reviews and approved the file the same day, and its
  // two files were hosted and mapped. The other five were approved on
  // 2026-12-08 and mapped with their box templates on 2026-12-09. What a
  // release still needs is the owner's word.
  for (const product of puzzles()) {
    const issues = family.familyReleaseIssues({...product, released: true});
    assert.ok(!issues.includes(PROFILE_ISSUE), product.handle);
    assert.deepEqual(issues, [], product.handle);
  }
  // A catalogue without the record still gets the gate line.
  const unrecorded = structuredClone(family.ART_PRODUCT_CATALOG);
  for (const slug of ['floating-world', 'museum-masterpieces'])
    delete artCollectionOf(slug, unrecorded).families.puzzle.shippingProfile;
  for (const product of puzzles(unrecorded))
    assert.ok(
      family
        .familyReleaseIssues(
          {...product, released: true},
          {catalog: unrecorded},
        )
        .includes(PROFILE_ISSUE),
      product.handle,
    );
  const released = withWaveReleased();
  for (const slug of ['floating-world', 'museum-masterpieces'])
    delete artCollectionOf(slug, released).families.puzzle.shippingProfile;
  assert.ok(
    family
      .validateArtProductCatalog(released)
      .includes(`art-product ${WAVE_HANDLE}: released without ${PROFILE_ISSUE}`),
  );
  // Recorded, the issue goes, for that collection only.
  const confirmed = structuredClone(released);
  artCollectionOf('floating-world', confirmed).families.puzzle.shippingProfile = {
    confirmedAt: '2026-12-09',
    by: 'Checker',
    note: 'Test: the profile as read in Shopify admin matched the table.',
  };
  assert.ok(
    !family
      .familyReleaseIssues(wavePuzzle(confirmed), {catalog: confirmed})
      .includes(PROFILE_ISSUE),
  );
  assert.ok(
    family
      .familyReleaseIssues(
        {...puzzles(confirmed)[1], released: true},
        {catalog: confirmed},
      )
      .includes(PROFILE_ISSUE),
    'another collection',
  );
  // A record needs a date, a name and a note; only the puzzles have one.
  const bad = structuredClone(family.ART_PRODUCT_CATALOG);
  artCollectionOf('floating-world', bad).families.puzzle.shippingProfile = {
    confirmedAt: 'today',
  };
  artCollectionOf('floating-world', bad).families.socks.shippingProfile = {
    confirmedAt: '2026-12-09',
    by: 'Owner',
    note: 'x',
  };
  const problems = family.validateArtProductCatalog(bad);
  assert.ok(
    problems.includes(
      'art-product-catalog collection floating-world: puzzle shippingProfile needs confirmedAt (YYYY-MM-DD), by and note',
    ),
    problems.join('\n'),
  );
  assert.ok(
    problems.includes(
      'art-product-catalog collection floating-world: socks has no shipping profile of its own to confirm',
    ),
    problems.join('\n'),
  );
});

test('each puzzle file needs the owner’s own approval, bound to its sha256', () => {
  // A puzzle page is a new cut of the work, placed per work: the work's
  // crop approval and suppliedApprovals for other families' files do not
  // cover it. The owner approved the five Museum Masterpieces files on
  // 8 Dec 2026 (after their re-encode), and the Great Wave file, rebuilt
  // from the Minneapolis scan, on 9 Dec 2026 ("Yes, approve all").
  assert.equal(family.FAMILY_SPECS.puzzle.fileApproval, true);
  assert.equal(family.FAMILY_SPECS.puzzle.detail, undefined);
  // The Great Wave's approval is keyed by its print's artwork, as every
  // record of the product is; the file it names is the Minneapolis one.
  const waveApprovals =
    artCollectionOf('floating-world').families.puzzle.detailApprovals;
  assert.deepEqual(Object.keys(waveApprovals), ['met-39799']);
  assert.deepEqual(
    [waveApprovals['met-39799'].at, waveApprovals['met-39799'].by],
    ['2026-12-09', 'Tassos'],
  );
  assert.match(waveApprovals['met-39799'].note, /"Yes, approve all"/);
  const approvals = {
    ...waveApprovals,
    ...artCollectionOf('museum-masterpieces').families.puzzle.detailApprovals,
  };
  assert.deepEqual(Object.keys(approvals).sort(), [
    'cma-1937.696',
    'cma-1941.14',
    'getty-90.PA.20',
    'getty-95.PA.63',
    'met-39799',
    'yale-12507',
  ]);
  for (const product of puzzles()) {
    const issues = family.familyReleaseIssues({...product, released: true});
    assert.ok(!issues.includes(FILE_ISSUE), product.handle);
    assert.ok(!issues.includes('crop approval'), product.handle);
    assert.equal(family.detailApproved(product), true, product.handle);
    // Each approval names the file the catalogue holds today.
    assert.equal(
      approvals[product.artworkId].sha256,
      family.variantFile(product, product.variants[0]).sha256,
      product.handle,
    );
  }
  // Without its approval the Great Wave has that line again.
  const unapproved = structuredClone(family.ART_PRODUCT_CATALOG);
  delete artCollectionOf('floating-world', unapproved).families.puzzle
    .detailApprovals;
  assert.ok(
    family
      .familyReleaseIssues(
        {...wavePuzzle(unapproved), released: true},
        {catalog: unapproved},
      )
      .includes(FILE_ISSUE),
  );
  // An approval naming the current file clears that work only.
  const catalog = structuredClone(family.ART_PRODUCT_CATALOG);
  const irises = catalog.products.find(
    (product) => product.handle === 'irises-jigsaw-puzzle',
  );
  const sha256 = family.variantFile(irises, irises.variants[0]).sha256;
  const record = {
    at: '2026-12-09',
    by: 'Owner',
    note: 'Test: approved this puzzle file.',
    sha256,
  };
  artCollectionOf('museum-masterpieces', catalog).families.puzzle.detailApprovals =
    {[irises.artworkId]: record};
  // The other four are on sale: without their approvals the catalogue
  // check names each of them, and only them.
  const OTHERS = [
    'wheatstacks-snow-effect-morning-jigsaw-puzzle',
    'strawberry-thief-jigsaw-puzzle',
    'the-night-cafe-jigsaw-puzzle',
    'roses-in-a-vase-jigsaw-puzzle',
  ];
  assert.deepEqual(
    family.validateArtProductCatalog(catalog),
    OTHERS.map(
      (handle) => `art-product ${handle}: released without ${FILE_ISSUE}`,
    ),
  );
  const issuesOf = (handle, data) =>
    family.familyReleaseIssues(
      {
        ...data.products.find((product) => product.handle === handle),
        released: true,
      },
      {catalog: data},
    );
  assert.ok(!issuesOf('irises-jigsaw-puzzle', catalog).includes(FILE_ISSUE));
  for (const handle of OTHERS)
    assert.ok(issuesOf(handle, catalog).includes(FILE_ISSUE), handle);
  // A rebuilt file (another sha256) needs a new approval.
  const rebuilt = structuredClone(catalog);
  artCollectionOf('museum-masterpieces', rebuilt).families.puzzle.detailApprovals =
    {[irises.artworkId]: {...record, sha256: 'b'.repeat(64)}};
  assert.ok(issuesOf('irises-jigsaw-puzzle', rebuilt).includes(FILE_ISSUE));
});

test('a cart quote sends a province for the countries that need one', () => {
  // Shopify quotes Austria, Bulgaria, Cyprus and France from the country.
  for (const country of ['AT', 'BG', 'CY', 'FR'])
    assert.deepEqual(quoteAddress(country), {countryCode: country});
  // Spain, Ireland, Italy, Portugal and Romania got no delivery option
  // without a province on 2026-12-09, and the profile's rate with one.
  for (const country of ['ES', 'IE', 'IT', 'PT', 'RO']) {
    const {countryCode, ...rest} = quoteAddress(country);
    assert.equal(countryCode, country);
    assert.deepEqual(Object.keys(rest).sort(), ['city', 'provinceCode', 'zip']);
    for (const value of Object.values(rest)) assert.ok(value, country);
  }
  assert.deepEqual(quoteAddress('ES'), {
    city: 'Madrid',
    countryCode: 'ES',
    provinceCode: 'M',
    zip: '28013',
  });
  // Spain is one of today's probes: the 9.99 fee was not quoted without it.
  assert.ok(puzzleFeeProbes().some((probe) => probe.country === 'ES'));
});

test('verify quotes one cart per distinct fee, cheapest first', () => {
  // The alphabetically first country of each fee, sorted by fee.
  assert.deepEqual(puzzleFeeProbes(), [
    {country: 'AT', fee: '7.49'},
    {country: 'ES', fee: '9.99'},
    {country: 'CY', fee: '12.49'},
    {country: 'BG', fee: '15.49'},
  ]);
  assert.deepEqual(puzzleFeeProbes({FR: '9.90', DE: '7.90', BE: '9.90'}), [
    {country: 'DE', fee: '7.90'},
    {country: 'BE', fee: '9.90'},
  ]);
  assert.deepEqual(puzzleFeeProbes({}), []);

  // A quote passes only when every option is EUR and the table's fee.
  const eur = (amount) => ({amount, currencyCode: 'EUR'});
  assert.deepEqual(puzzleQuoteCheck([eur('7.49')], '7.49'), {
    detail: 'quoted EUR 7.49; the table says EUR 7.49',
    ok: true,
  });
  assert.equal(puzzleQuoteCheck([eur('7.5')], '7.50').ok, true, 'two decimals');
  assert.equal(puzzleQuoteCheck([eur('7.49'), eur('7.49')], '7.49').ok, true);
  assert.equal(puzzleQuoteCheck([eur('7.49'), eur('12.49')], '7.49').ok, false);
  assert.equal(puzzleQuoteCheck([eur('9.99')], '7.49').ok, false);
  assert.equal(
    puzzleQuoteCheck([{amount: '7.49', currencyCode: 'USD'}], '7.49').ok,
    false,
  );
  assert.deepEqual(puzzleQuoteCheck([], '7.49'), {
    detail: 'no delivery option',
    ok: false,
  });

  // The plan: every released puzzle in the first probe country, the first
  // one in the others too; none when no puzzle is released.
  assert.deepEqual(cloudprinterQuotePlan([]), []);
  const released = puzzles()
    .slice(0, 3)
    .map((product) => ({...product, released: true}));
  const blanket = family.ART_PRODUCT_CATALOG.products.find(
    (product) => product.family === 'blanket' && product.released,
  );
  assert.deepEqual(cloudprinterQuotePlan([blanket]), []);
  assert.deepEqual(
    cloudprinterQuotePlan([blanket, ...released]).map((quote) => [
      quote.product.handle,
      quote.country,
      quote.fee,
    ]),
    [
      [released[0].handle, 'AT', '7.49'],
      [released[1].handle, 'AT', '7.49'],
      [released[2].handle, 'AT', '7.49'],
      [released[0].handle, 'ES', '9.99'],
      [released[0].handle, 'CY', '12.49'],
      [released[0].handle, 'BG', '15.49'],
    ],
  );
});

test('verify makes no cart for a puzzle that is not released', async (t) => {
  const calls = [];
  const record = (name, value) => (...args) => {
    calls.push(name);
    return value(...args);
  };
  // Every puzzle is on sale since 2026-12-09, so the Draft here is the
  // Great Wave in a copy of the catalogue with its release undone.
  const artCatalog = structuredClone(family.ART_PRODUCT_CATALOG);
  const draft = wavePuzzle(artCatalog);
  draft.released = false;
  for (const variant of draft.variants)
    variant.inventory = {policy: 'DENY', quantity: 0, tracked: true};
  const steps = createFamilySteps({
    apply: false,
    artCatalog,
    collection: collectionOf('floating-world'),
    families: ['puzzle'],
    helpers: {
      addToCart: record('addToCart', async () => ({errors: [], quantity: 1})),
      defaultOrigin: 'https://shop.test',
      // Resolved at once: no timer is left behind.
      delay: record('delay', async () => {}),
      htmlText: (text) => text,
      page: record('page', async () => ({body: '', location: '', status: 404})),
      quoteCart: record('quoteCart', async () => ({
        errors: [],
        options: [],
        warnings: [],
      })),
      sitemapProductUrls: record('sitemap', async () => []),
      stamp: () => 'test',
      storefront: record('storefront', async () => ({product: null})),
      writeJson: record('writeJson', () => {}),
    },
    launchDir: 'X:/launches/floating-world',
    launchRoot: 'X:/launches',
    only: undefined,
    option: () => undefined,
    positional: [],
  });
  // Its table and summary lines are not this test's output.
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'table', () => {});
  const exitCode = process.exitCode;
  await steps.verify();
  const staged = puzzles(artCatalog).filter(
    (product) => product.collection === 'floating-world',
  );
  assert.deepEqual(
    staged.map((product) => [product.handle, product.released]),
    [[WAVE_HANDLE, false]],
  );
  for (const name of ['quoteCart', 'delay', 'addToCart', 'storefront'])
    assert.ok(!calls.includes(name), name);
  // The staged puzzle is checked off the site, as before.
  assert.equal(calls.filter((name) => name === 'page').length, 1);
  assert.equal(process.exitCode, exitCode);
});

test('the page fee line reads the table by country', () => {
  const puzzle = {productType: 'Jigsaw Puzzles'};
  const variant = {availableForSale: true, price: {currencyCode: 'EUR'}};
  assert.deepEqual(puzzleShippingFee(puzzle, variant, 'de', FEES), {
    amount: '7.90',
    currencyCode: 'EUR',
  });
  assert.equal(puzzleShippingFee(puzzle, variant, 'IT', FEES), null);
  assert.equal(puzzleShippingFee(puzzle, variant, 'DE', {}), null, 'empty table');
  // The owner's table: Germany, Cyprus, Bulgaria; no row outside the EU.
  assert.deepEqual(puzzleShippingFee(puzzle, variant, 'DE'), {
    amount: '7.49',
    currencyCode: 'EUR',
  });
  assert.equal(puzzleShippingFee(puzzle, variant, 'CY').amount, '12.49');
  assert.equal(puzzleShippingFee(puzzle, variant, 'BG').amount, '15.49');
  assert.equal(puzzleShippingFee(puzzle, variant, 'US'), null);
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
  // The country is named only once Cloudprinter confirms it in writing.
  assert.equal(
    spec.details[2].text,
    'The EU, to order, and sent tracked to addresses in the EU.',
  );
  assert.doesNotMatch(JSON.stringify(spec), /Germany/);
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
  // Not released (the catalogue with the Great Wave's release undone): no
  // row in any feed, whatever Shopify says.
  const unreleased = structuredClone(family.ART_PRODUCT_CATALOG);
  wavePuzzle(unreleased).released = false;
  for (const feed of ['fixed', 'printful'])
    assert.deepEqual(
      merchantFeedRows([live], feed, 'CY', {artProducts: unreleased}),
      [],
      feed,
    );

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
  // An empty table, and the US: no rate, so the row is left out.
  assert.equal(
    hasFeedShipping(row, {market: 'CY', includeUs: true, puzzleFees: {}}),
    false,
  );
  assert.equal(hasFeedShipping(row, {market: 'US'}), false);
  assert.throws(
    () => merchantFeedTsv([row], {market: 'CY', includeUs: true, puzzleFees: {}}),
    /No CY delivery rate/,
  );
  // The owner's table: one cell per EU country Google lists (not Slovenia,
  // FEED_EU_COUNTRIES).
  const ownCells = merchantFeedTsv([row])
    .trimEnd()
    .split('\n')[1]
    .split('\t')
    .filter((cell) => /^[A-Z]{2}:/.test(cell));
  assert.equal(ownCells.length, 26);
  assert.ok(!ownCells.some((cell) => cell.startsWith('SI:')));
  assert.ok(ownCells.includes('DE:7.49 EUR:4:6:5:10'));
  assert.ok(ownCells.includes('BG:15.49 EUR:4:6:5:10'));
});

test('the pipeline records puzzle mappings from a file, dry and checked', () => {
  assert.throws(
    () => parseFamilyMappings(FW, 'puzzle', [`${WAVE.slug}=123`]),
    /made by Cloudprinter: record its mapping from a file, `mapped floating-world --family puzzle --cloudprinter <file>`/,
  );
  const product = structuredClone(wavePuzzle());
  product.assets = {
    files: {'puzzle-1000': {path: 'x.jpg', sha256: 'a'.repeat(64)}},
    print: {path: 'x.jpg', sha256: 'a'.repeat(64)},
  };
  const [variant] = product.variants;
  const today = '2026-12-08';
  // The step's comparison of the local PDF with the prepared file passed.
  const printChecks = {[WAVE_HANDLE]: {md5: MD5, preparedSha256: 'a'.repeat(64)}};
  // And its check of the local box PDF: a template, with its order block.
  const boxChecks = {[WAVE_HANDLE]: {md5: BOX_MD5, orderBlock: BOX_ORDER_BLOCK}};
  const plan = (input, checks = {}) =>
    cloudprinterMappingPlan([product], input, {boxChecks, printChecks, today, ...checks});

  // The mapping file: per product, the print file and the box file (path + md5).
  const good = plan({
    products: {
      [WAVE_HANDLE]: {
        boxFile: {extra: 'dropped', path: 'puzzle/wave-box.pdf'},
        printFile: {extra: 'dropped', md5: MD5, path: 'puzzle/wave-1000.pdf'},
      },
    },
  });
  assert.deepEqual(good.problems, []);
  assert.deepEqual(good.entries[0].mappings['1000'], {
    assetSha256: 'a'.repeat(64),
    // The order block is the one read from the local file, never typed.
    boxFile: {md5: BOX_MD5, orderBlock: BOX_ORDER_BLOCK, path: 'puzzle/wave-box.pdf'},
    cloudprinterProduct: 'puzzle_680x480_mm_1000_pieces',
    printFile: {md5: MD5, path: 'puzzle/wave-1000.pdf'},
    verified: true,
    verifiedAt: today,
  });
  // An order block typed into the mapping file is dropped, like any extra.
  assert.deepEqual(
    plan({
      products: {
        [WAVE_HANDLE]: {
          boxFile: {orderBlock: {offset: 1}, path: 'puzzle/wave-box.pdf'},
          printFile: {md5: MD5, path: 'puzzle/wave-1000.pdf'},
        },
      },
    }).entries[0].mappings['1000'].boxFile.orderBlock,
    BOX_ORDER_BLOCK,
  );
  // By SKU too.
  assert.deepEqual(
    plan({
      products: {
        'CM-FW-01-PUZZLE1000': {
          boxFile: {md5: BOX_MD5, path: 'https://files.example/wave-box.pdf'},
          printFile: {md5: MD5, path: 'https://files.example/wave.pdf'},
        },
      },
    }).problems,
    [],
  );
  // Refused with the webhook's own reasons; nothing would be recorded.
  assert.deepEqual(
    plan({products: {[WAVE_HANDLE]: {printFile: {md5: 'x', path: 'a.pdf'}}}})
      .problems,
    [
      `${WAVE_HANDLE}: the mapping file's md5 x is not the local PDF's md5 ${MD5}`,
      `${WAVE_HANDLE} (CM-FW-01-PUZZLE1000): no box decision (boxFile)`,
    ],
  );
  // A printed box without its file: Cloudprinter would refuse the order.
  assert.deepEqual(
    plan({
      boxFile: 'none-needed',
      products: {[WAVE_HANDLE]: {printFile: {md5: MD5, path: 'a.pdf'}}},
    }).problems,
    [
      `${WAVE_HANDLE} (CM-FW-01-PUZZLE1000): the printed box (puzzle_box_printed_373x273x56_mm) needs its own box file, Cloudprinter refuses the order without one: boxFile must be {path, md5}`,
    ],
  );
  // A box file is recorded only after the step checked its local copy.
  const boxed = {
    products: {
      [WAVE_HANDLE]: {
        boxFile: {md5: BOX_MD5, path: 'puzzle/wave-box.pdf'},
        printFile: {md5: MD5, path: 'a.pdf'},
      },
    },
  };
  assert.deepEqual(plan(boxed, {boxChecks: {}}).problems, [
    `${WAVE_HANDLE}: the box PDF was not checked (pass --print-dir <dir> holding a local copy of it)`,
  ]);
  assert.deepEqual(
    plan(boxed, {boxChecks: {[WAVE_HANDLE]: {problem: "wave-box.pdf's page is 690.0 × 490.0 mm, the box sheet is 521 × 421 mm"}}}).problems,
    [`${WAVE_HANDLE}: wave-box.pdf's page is 690.0 × 490.0 mm, the box sheet is 521 × 421 mm`],
  );
  // A checked sheet without an order block is never recorded as complete.
  assert.deepEqual(plan(boxed, {boxChecks: {[WAVE_HANDLE]: {md5: BOX_MD5}}}).problems, [
    `${WAVE_HANDLE} (CM-FW-01-PUZZLE1000): the box file has no order block: Cloudprinter prints no barcode on the box, so the box sheet must be a template whose order block takes each order's barcode (rebuild the sheet, then run mapped again)`,
  ]);
  // A wrong md5 in the mapping file: refused; the computed one is recorded.
  assert.deepEqual(
    plan({products: {[WAVE_HANDLE]: {boxFile: {md5: 'f'.repeat(32), path: 'puzzle/wave-box.pdf'}, printFile: {path: 'a.pdf'}}}}).problems,
    [`${WAVE_HANDLE}: the mapping file's box md5 ${'f'.repeat(32)} is not the local box PDF's md5 ${BOX_MD5}`],
  );
  assert.deepEqual(plan({products: {'irises-jigsaw-puzzle': {}}}).problems, [
    'irises-jigsaw-puzzle: not a selected Cloudprinter product',
  ]);
  assert.deepEqual(plan({}).problems, [
    'the mapping file has no "products" object',
  ]);

  // What it records is what the release gate accepts.
  variant.mapping = good.entries[0].mappings['1000'];
  assert.equal(family.variantMappingCurrent(product, variant), true);
  variant.mapping = {...variant.mapping, cloudprinterProduct: 'another'};
  assert.equal(family.variantMappingCurrent(product, variant), false);
  variant.mapping = good.entries[0].mappings['1000'];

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
  assert.equal(row.cloudprinterPrintFile, 'puzzle/wave-1000.pdf');
  assert.equal(row.cloudprinterPrintMd5, MD5);
  assert.equal(row.cloudprinterBoxFile, 'puzzle/wave-box.pdf');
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

test('a puzzle file below the ppi floor: no release without the owner’s exception', () => {
  const PPI_ISSUE = 'native ppi at its floor or an owner ppi exception';
  // The Great Wave's first file was such a file: the Met scan gives under
  // 150 ppi on the 690 × 490 mm page. (Its file today is from the
  // Minneapolis scan, at 324.3 ppi: see the source-scan test below.)
  const product = {
    ...structuredClone(wavePuzzle()),
    assets: {ppi: 143},
    released: true,
  };
  assert.equal(family.FAMILY_SPECS.puzzle.minPpi, 150);
  assert.equal(
    family.familyPpiFloor(product).ppiException,
    null,
    'no exception is recorded',
  );
  assert.ok(family.familyReleaseIssues(product).includes(PPI_ISSUE));
  // Only an owner exception recorded in the catalogue lifts it.
  const catalog = structuredClone(family.ART_PRODUCT_CATALOG);
  artCollectionOf('floating-world', catalog).families.puzzle.ppiExceptions = {
    [product.artworkId]: {
      at: '2026-12-08',
      by: 'test',
      minPpi: 140,
      note: 'test only',
    },
  };
  assert.deepEqual(
    family
      .validateArtProductCatalog(catalog)
      .filter((problem) => /ppi exception/.test(problem)),
    [],
  );
  assert.ok(!family.familyReleaseIssues(product, {catalog}).includes(PPI_ISSUE));
});

test('the Great Wave puzzle is printed from the Minneapolis scan: its file, reviews and credit are that scan’s', () => {
  // The print's Met scan is 3,867 px wide (132 ppi on the page); the
  // Minneapolis Institute of Art's impression is 9,568 px wide. The
  // collection records that scan for the puzzle family only.
  const product = wavePuzzle();
  const SCAN = 'mia-8747';
  assert.deepEqual(artCollectionOf('floating-world').families.puzzle.sourceScans, {
    'met-39799': {
      artworkId: SCAN,
      note: artCollectionOf('floating-world').families.puzzle.sourceScans['met-39799'].note,
    },
  });
  // The product stays its print's: where the shop lists it does not move.
  assert.equal(product.artworkId, WAVE.artworkId);
  assert.equal(product.artworkId, 'met-39799');
  assert.equal(family.productScanId(product), SCAN);
  // Every other product is printed from its print's own scan.
  for (const other of family.ART_PRODUCT_CATALOG.products)
    if (other.handle !== WAVE_HANDLE)
      assert.equal(family.productScanId(other), other.artworkId, other.handle);

  // The file: filed under the scan, cut from the scan's original.
  const scan = registryModule.findArtwork(SCAN);
  const file = product.assets.files['puzzle-1000'];
  assert.equal(file.path, `museum/seven-products/products/${SCAN}/${SCAN}-puzzle-1000.jpg`);
  assert.equal(file.provenance.master, `museum/seven-products/masters/${SCAN}/puzzle.png`);
  assert.doesNotMatch(file.provenance.aiFill.note, /ENLARGED/);
  const signature = JSON.parse(family.familySourceSignature(product));
  assert.equal(signature.scan, SCAN);
  assert.equal(signature.source, scan.original.sha256);
  assert.equal(product.assets.sourceSignature, family.familySourceSignature(product));
  // A file of the print's own scan carries no scan name, as before.
  const irises = puzzles().find((entry) => entry.handle === 'irises-jigsaw-puzzle');
  assert.equal('scan' in JSON.parse(family.familySourceSignature(irises)), false);
  assert.equal(irises.assets.sourceSignature, family.familySourceSignature(irises));

  // The reviews that gate it are the scan's own, not the print's (cleared
  // in October for the Met scan). The owner cleared both for the scan on
  // 9 Dec 2026 ("Yes, approve all"); with the mapping of the same day no
  // code gate is open.
  const REVIEWS = ['a cleared rights review', 'a cleared master review'];
  for (const kind of ['rights', 'master']) {
    assert.equal(scan.reviews[kind].status, 'cleared', kind);
    assert.equal(scan.reviews[kind].by, 'Tassos', kind);
    assert.match(scan.reviews[kind].at, /^2026-12-09T/, kind);
    assert.match(scan.reviews[kind].note, /"Yes, approve all"/, kind);
  }
  assert.deepEqual(family.familyReleaseIssues({...product, released: true}), []);
  // The mapping names the file cut from the scan.
  assert.equal(product.variants[0].mapping.assetSha256, file.sha256);
  // While the scan's reviews are pending, the print's cleared ones do not
  // count for this product.
  const pending = structuredClone(registryModule.ART_REGISTRY);
  pending.artworks.find((artwork) => artwork.id === SCAN).reviews = {
    master: {status: 'pending'},
    rights: {status: 'pending'},
  };
  assert.equal(
    pending.artworks.find((artwork) => artwork.id === 'met-39799').reviews.rights.status,
    'cleared',
  );
  assert.deepEqual(
    family.familyReleaseIssues({...product, released: true}, {registry: pending}),
    REVIEWS,
  );

  // The Shopify text and the page credit name the scan's museum and record.
  const html = familyDescription(product, {
    artCollection: artCollectionOf('floating-world'),
    collection: FW,
  });
  assert.match(
    html,
    /Source: Minneapolis Institute of Art, Bequest of Richard P\. Gale, object 8747 \(<a href="https:\/\/collections\.artsmia\.org\/art\/8747">museum record<\/a>\)\. Public domain: Minneapolis Institute of Art \(Public Domain Mark\)\./,
  );
  assert.match(html, /<em>Under the Wave off Kanagawa<\/em>, 1830–33\./);
  assert.doesNotMatch(html, /Metropolitan/);
  const onSale = structuredClone(family.ART_PRODUCT_CATALOG);
  wavePuzzle(onSale).released = true;
  const credit = productArtworkCredit(WAVE_HANDLE, {artProducts: onSale});
  assert.equal(
    credit.artwork.credit,
    'Source: Minneapolis Institute of Art, Bequest of Richard P. Gale. Public domain: Minneapolis Institute of Art (Public Domain Mark). Object 8747.',
  );
  assert.equal(credit.artwork.objectUrl, 'https://collections.artsmia.org/art/8747');
  assert.equal(credit.artist.name, 'Katsushika Hokusai');
  assert.equal(museumProductFacts(WAVE_HANDLE, {artProducts: onSale}).date, '1830–33');
  // The print and its other products keep the Met's record.
  assert.match(
    productArtworkCredit('the-great-wave-off-kanagawa-canvas').artwork.credit,
    /^Source: The Metropolitan Museum of Art/,
  );
  // The shop still lists the puzzle with the print's other products.
  const listed = artistProducts({artProducts: onSale}).find(
    (entry) => entry.handle === WAVE_HANDLE,
  );
  assert.equal(listed.artworkId, 'met-39799');
  assert.equal(listed.scanArtworkId, SCAN);
});

test('prepare finds a source-scan file under the scan’s id, not the print’s', () => {
  const product = wavePuzzle();
  const row = (work) => ({
    aspect_trim_percent: 0.02,
    dpi: 300,
    file: `products/${work}/${work}-puzzle-1000.jpg`,
    hanger_strip_mm: 0,
    pixels: [8150, 5787],
    product: 'puzzle-1000',
    rotated_90: false,
    sha256: 'b'.repeat(64),
    sku: 'Cloudprinter puzzle_680x480_mm_1000_pieces (box puzzle_box_printed_373x273x56_mm, material puzzle_cardboard)',
    source_master: `masters/${work}/puzzle.png`,
    source_sha256: 'c'.repeat(64),
    work,
  });
  const log = {block_identical: true, canvas: [8809, 6256], fill_sides: {}, status: 'ok'};
  const options = {
    artCollection: artCollectionOf('floating-world'),
    assembly: {'mia-8747/puzzle': log, 'met-39799/puzzle': log},
    collection: FW,
    launchRoot: path.join('X:', 'launches'),
    masterPixels: () => null,
  };
  const plan = suppliedAssetPlan(product, {...options, manifest: [row('mia-8747')]});
  assert.deepEqual(plan.problems, []);
  assert.equal(
    plan.files[0].path,
    'museum/seven-products/products/mia-8747/mia-8747-puzzle-1000.jpg',
  );
  // 8809 master pixels across the 690 mm page.
  assert.equal(plan.ppi, 324.3);
  assert.equal(plan.artworkId, 'met-39799');
  // A file of the print's own scan is not this product's file any more.
  assert.match(
    suppliedAssetPlan(product, {...options, manifest: [row('met-39799')]}).problems[0],
    /0 manifest rows for mia-8747 puzzle-1000/,
  );
});

test('a source scan is another fetched scan of the same artist’s work, for an approved-file family only', () => {
  const problemsOf = (change) => {
    const catalog = structuredClone(family.ART_PRODUCT_CATALOG);
    change(artCollectionOf('floating-world', catalog).families);
    return family
      .validateArtProductCatalog(catalog)
      .filter((problem) => /source ?scan/i.test(problem));
  };
  assert.deepEqual(problemsOf(() => {}), []);
  const AT = 'art-product-catalog collection floating-world: puzzle source scan for';
  assert.deepEqual(
    problemsOf((families) => {
      families.puzzle.sourceScans['met-39799'].artworkId = 'mia-1';
    }),
    [`${AT} met-39799: mia-1 is not a fetched artwork in data/art-registry.json`],
  );
  assert.deepEqual(
    problemsOf((families) => {
      families.puzzle.sourceScans['met-39799'].artworkId = 'met-39799';
    }),
    [`${AT} met-39799: names the print's own scan`],
  );
  // Van Gogh's Irises is not a scan of a Hokusai print.
  assert.deepEqual(
    problemsOf((families) => {
      families.puzzle.sourceScans['met-39799'].artworkId = 'getty-90.PA.20';
    }),
    [`${AT} met-39799: getty-90.PA.20 is by another artist`],
  );
  assert.deepEqual(
    problemsOf((families) => {
      families.puzzle.sourceScans['met-39799'].note = ' ';
    }),
    [`${AT} met-39799: records why this scan`],
  );
  assert.deepEqual(
    problemsOf((families) => {
      families.puzzle.sourceScans['getty-90.PA.20'] = {
        artworkId: 'mia-8747',
        note: 'test',
      };
    }),
    [
      `${AT} getty-90.PA.20: not an artwork of this collection`,
      `${AT} getty-90.PA.20: mia-8747 is by another artist`,
    ],
  );
  // A family printed from the work's approved crop has no other scan.
  const [rendered] = problemsOf((families) => {
    families.postcard.sourceScans = structuredClone(families.puzzle.sourceScans);
  });
  assert.equal(
    rendered,
    'art-product-catalog collection floating-world: postcard sourceScans are for supplied files the owner approves one by one',
  );
});

/* ---------- the mapping step checks each print PDF itself ---------- */

/** A JPEG's bytes without its APP2 (ICC profile) segments; the scan is untouched. */
function withoutIcc(jpeg) {
  const parts = [jpeg.subarray(0, 2)];
  let at = 2;
  while (at < jpeg.length && jpeg[at] === 0xff && jpeg[at + 1] !== 0xda) {
    const length = jpeg.readUInt16BE(at + 2);
    if (jpeg[at + 1] !== 0xe2) parts.push(jpeg.subarray(at, at + 2 + length));
    at += 2 + length;
  }
  parts.push(jpeg.subarray(at));
  return Buffer.concat(parts);
}

/** A small prepared JPEG with an ICC profile, as `prepare` writes them. */
async function preparedJpeg(colour = {r: 200, g: 40, b: 90}) {
  const width = 24;
  const height = 16;
  const pixels = Buffer.alloc(width * height * 3);
  for (let i = 0; i < width * height; i += 1) {
    pixels[i * 3] = (colour.r + i) % 256;
    pixels[i * 3 + 1] = (colour.g + 3 * i) % 256;
    pixels[i * 3 + 2] = colour.b;
  }
  return sharp(pixels, {raw: {channels: 3, height, width}})
    .withIccProfile('srgb')
    .jpeg({quality: 90})
    .toBuffer();
}

/** A one-page PDF holding this JPEG's stream as is (embedJpg keeps it). */
async function printPdf(jpegs) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([200, 140]);
  for (const jpeg of jpegs) {
    // A copy: pdf-lib reads the bytes from offset 0 of the backing buffer.
    const image = await doc.embedJpg(new Uint8Array(jpeg));
    page.drawImage(image, {height: 140, width: 200, x: 0, y: 0});
  }
  return Buffer.from(await doc.save({useObjectStreams: false}));
}

test('a print PDF passes only when its one JPEG holds the prepared file’s pixels', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'cp-print-pdf-'));
  const write = (name, bytes) => {
    const file = path.join(dir, name);
    writeFileSync(file, bytes);
    return file;
  };
  const prepared = await preparedJpeg();
  const preparedPath = write('prepared.jpg', prepared);
  const plain = withoutIcc(prepared);
  assert.ok(plain.length < prepared.length, 'the PDF copy has no ICC marker');

  // Matching: passes, with the PDF's own md5 and the prepared file's sha256.
  const pdf = await printPdf([plain]);
  const good = await checkCloudprinterPrintPdf({
    pdfPath: write('wave-1000.pdf', pdf),
    preparedPath,
  });
  assert.equal(good.problem, undefined, good.problem);
  assert.equal(good.md5, md5Of(pdf));
  assert.match(good.md5, /^[0-9a-f]{32}$/);
  assert.equal(good.preparedSha256.length, 64);

  // Another picture in the PDF: refused.
  const other = await checkCloudprinterPrintPdf({
    pdfPath: write('other.pdf', await printPdf([withoutIcc(await preparedJpeg({r: 10, g: 200, b: 30}))])),
    preparedPath,
  });
  assert.match(other.problem, /other\.pdf's image is not the prepared file prepared\.jpg \(the pixels differ\)/);

  // Another size: refused.
  const small = await sharp(prepared).resize(12, 8).jpeg().toBuffer();
  assert.match(
    (await checkCloudprinterPrintPdf({pdfPath: write('small.pdf', await printPdf([small])), preparedPath})).problem,
    /small\.pdf's image is 12×8×3, the prepared file prepared\.jpg is 24×16×3/,
  );

  // Two images, or two pages: refused.
  assert.match(
    (await checkCloudprinterPrintPdf({pdfPath: write('two.pdf', await printPdf([plain, small])), preparedPath})).problem,
    /holds 2 image\(s\), not exactly one image/,
  );
  const twoPages = await PDFDocument.load(pdf);
  twoPages.addPage();
  assert.match(
    (await checkCloudprinterPrintPdf({pdfPath: write('pages.pdf', Buffer.from(await twoPages.save())), preparedPath})).problem,
    /pages\.pdf has 2 pages, not 1/,
  );

  // A PNG image (not /DCTDecode): refused with the filter named.
  const pngDoc = await PDFDocument.create();
  const png = await pngDoc.embedPng(await sharp(prepared).png().toBuffer());
  pngDoc.addPage([200, 140]).drawImage(png, {height: 140, width: 200, x: 0, y: 0});
  assert.match(
    (await checkCloudprinterPrintPdf({pdfPath: write('png.pdf', Buffer.from(await pngDoc.save())), preparedPath})).problem,
    /png\.pdf's image is not stored as a plain JPEG \(\/DCTDecode\); its filter is \/FlateDecode/,
  );

  // No local PDF, or not a PDF: refused.
  assert.match(
    (await checkCloudprinterPrintPdf({pdfPath: path.join(dir, 'missing.pdf'), preparedPath})).problem,
    /no local print PDF at .*missing\.pdf/,
  );
  assert.match(
    (await checkCloudprinterPrintPdf({pdfPath: write('junk.pdf', 'not a pdf'), preparedPath})).problem,
    /junk\.pdf is not a readable PDF/,
  );
});

test('a box PDF is one page of the box sheet with the order block; anything else is refused', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'cp-box-'));
  const sheetMm = {bleed: 3, height: 421, width: 521};
  const pt = (mm) => (mm / 25.4) * 72;
  const pdf = async (pagesMm) => {
    const doc = await PDFDocument.create();
    for (const [width, height] of pagesMm) doc.addPage([pt(width), pt(height)]);
    return Buffer.from(await doc.save());
  };
  const write = (name, bytes) => {
    const file = path.join(dir, name);
    writeFileSync(file, bytes);
    return file;
  };
  // A box template: the sheet, with the block that takes each order's barcode.
  const good = await checkCloudprinterBoxPdf({pdfPath: write('box.pdf', boxTemplatePdf()), sheetMm});
  assert.equal(good.problem, undefined);
  assert.match(good.md5, /^[0-9a-f]{32}$/);
  // The record the catalogue keeps: read from the file.
  assert.deepEqual(good.orderBlock, BOX_ORDER_BLOCK);
  // A sheet of the right size without the block (the sheets of 8 Dec 2026):
  // Cloudprinter prints no barcode on the box, so it is refused.
  assert.match(
    (await checkCloudprinterBoxPdf({pdfPath: write('plain.pdf', await pdf([[521, 421]])), sheetMm})).problem,
    /^plain\.pdf: no order block in it \(Cloudprinter prints no barcode on the box/,
  );
  // A barcode zone that is not on the sheet.
  const [x, y, width, height] = BOX_ZONE;
  assert.equal(
    (await checkCloudprinterBoxPdf({pdfPath: write('off.pdf', boxTemplatePdf({zone: [x + 1200, y, width, height]})), sheetMm})).problem,
    "off.pdf: its order block's zone lies outside the page",
  );
  // The puzzle's own PDF (690 × 490 mm) is not a box sheet.
  assert.equal(
    (await checkCloudprinterBoxPdf({pdfPath: write('puzzle.pdf', await pdf([[690, 490]])), sheetMm})).problem,
    "puzzle.pdf's page is 690.0 × 490.0 mm, the box sheet is 521 × 421 mm",
  );
  // Nor is the lid alone, or the sheet turned (with the block or without).
  assert.match(
    (await checkCloudprinterBoxPdf({pdfPath: write('lid.pdf', await pdf([[379, 279]])), sheetMm})).problem,
    /lid\.pdf's page is 379\.0 × 279\.0 mm/,
  );
  assert.match(
    (await checkCloudprinterBoxPdf({pdfPath: write('turned.pdf', boxTemplatePdf({heightMm: 521, widthMm: 421})), sheetMm})).problem,
    /the box sheet is 521 × 421 mm/,
  );
  assert.equal(
    (await checkCloudprinterBoxPdf({pdfPath: write('two.pdf', await pdf([[521, 421], [521, 421]])), sheetMm})).problem,
    'two.pdf has 2 pages, not 1',
  );
  assert.match(
    (await checkCloudprinterBoxPdf({pdfPath: path.join(dir, 'missing.pdf'), sheetMm})).problem,
    /no local box PDF at /,
  );
  assert.match(
    (await checkCloudprinterBoxPdf({pdfPath: write('junk.pdf', 'not a pdf'), sheetMm})).problem,
    /junk\.pdf is not a readable PDF/,
  );
});

test('the mapping plan records only a compared PDF, with its computed md5', () => {
  const product = structuredClone(wavePuzzle());
  product.assets = {
    files: {'puzzle-1000': {path: 'x.jpg', sha256: 'a'.repeat(64)}},
    print: {path: 'x.jpg', sha256: 'a'.repeat(64)},
  };
  const input = (printFile) => ({
    products: {[WAVE_HANDLE]: {boxFile: {path: 'puzzle/wave-box.pdf'}, printFile}},
  });
  const plan = (printFile, printChecks) =>
    cloudprinterMappingPlan([product], input(printFile), {
      boxChecks: {[WAVE_HANDLE]: {md5: BOX_MD5, orderBlock: BOX_ORDER_BLOCK}},
      printChecks,
      today: '2026-12-08',
    });
  const checked = {[WAVE_HANDLE]: {md5: MD5, preparedSha256: 'a'.repeat(64)}};

  // No comparison (no --print-dir): refused.
  assert.deepEqual(plan({md5: MD5, path: 'puzzle/wave-1000.pdf'}).problems, [
    `${WAVE_HANDLE}: the print PDF was not compared with the prepared file (pass --print-dir <dir> holding a local copy of it)`,
  ]);
  // The md5 may be left out: the computed one is recorded.
  const computed = plan({path: 'puzzle/wave-1000.pdf'}, checked);
  assert.deepEqual(computed.problems, []);
  assert.deepEqual(computed.entries[0].mappings['1000'].printFile, {md5: MD5, path: 'puzzle/wave-1000.pdf'});
  assert.equal(computed.entries[0].mappings['1000'].verified, true);
  // A wrong md5 in the mapping file: refused.
  assert.deepEqual(plan({md5: 'f'.repeat(32), path: 'puzzle/wave-1000.pdf'}, checked).problems, [
    `${WAVE_HANDLE}: the mapping file's md5 ${'f'.repeat(32)} is not the local PDF's md5 ${MD5}`,
  ]);
  // A failed comparison: its one-line reason.
  assert.deepEqual(
    plan({md5: MD5, path: 'puzzle/wave-1000.pdf'}, {[WAVE_HANDLE]: {problem: "wave-1000.pdf's image is not the prepared file x.jpg (the pixels differ)"}}).problems,
    [`${WAVE_HANDLE}: wave-1000.pdf's image is not the prepared file x.jpg (the pixels differ)`],
  );
  // Compared with some other file than the prepared one: refused.
  assert.match(
    plan({path: 'puzzle/wave-1000.pdf'}, {[WAVE_HANDLE]: {md5: MD5, preparedSha256: 'b'.repeat(64)}}).problems.join('\n'),
    /compared with a file other than the prepared one/,
  );
});

test('mapped --cloudprinter needs --print-dir and checks each PDF before anything is recorded', async (t) => {
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'table', () => {});
  const dir = mkdtempSync(path.join(tmpdir(), 'cp-mapped-'));
  const mappingFile = path.join(dir, 'mapping.json');
  writeFileSync(
    mappingFile,
    JSON.stringify({
      products: {
        [WAVE_HANDLE]: {
          boxFile: {path: 'https://files.example/puzzle/wave-box.pdf?v=1'},
          printFile: {md5: MD5, path: 'puzzle/wave-1000.pdf'},
        },
      },
    }),
  );
  const calls = [];
  const boxCalls = [];
  const steps = (options) =>
    createFamilySteps({
      apply: false,
      collection: FW,
      families: ['puzzle'],
      helpers: {
        checkBoxPdf: async (args) => {
          boxCalls.push(args);
          return {problem: `no local box PDF at ${args.pdfPath}`};
        },
        checkPrintPdf: async (args) => {
          calls.push(args);
          return {problem: `no local print PDF at ${args.pdfPath}`};
        },
        writeJson: () => assert.fail('nothing is written'),
      },
      launchDir: 'X:/launches/floating-world',
      launchRoot: 'X:/launches',
      only: undefined,
      option: (name) => options[name],
      positional: [],
    });

  // No --print-dir: refused before any PDF is read.
  await assert.rejects(
    steps({cloudprinter: mappingFile}).mapped(),
    /Pass --print-dir <dir> holding a local copy of every print PDF/,
  );
  assert.equal(calls.length, 0);

  // With it: the named PDF is checked against the product's prepared file,
  // and its problem refuses the whole run.
  await assert.rejects(
    steps({cloudprinter: mappingFile, 'print-dir': dir}).mapped(),
    (error) => {
      assert.match(error.message, /Cloudprinter mapping file does not pass; nothing recorded/);
      assert.ok(error.message.includes(`${WAVE_HANDLE}: no local print PDF at ${path.join(dir, 'wave-1000.pdf')}`), error.message);
      assert.ok(error.message.includes(`${WAVE_HANDLE}: no local box PDF at ${path.join(dir, 'wave-box.pdf')}`), error.message);
      return true;
    },
  );
  // The box PDF is looked for by the basename of its path, against the sheet
  // of the product's box option.
  assert.deepEqual(boxCalls, [
    {pdfPath: path.join(dir, 'wave-box.pdf'), sheetMm: {bleed: 3, height: 421, width: 521}},
  ]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].pdfPath, path.join(dir, 'wave-1000.pdf'));
  const wave = wavePuzzle();
  assert.equal(
    calls[0].preparedPath,
    path.join('X:/launches', ...family.variantFile(wave, wave.variants[0]).path.split('/')),
  );
});
