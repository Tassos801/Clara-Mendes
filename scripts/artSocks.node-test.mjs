import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import * as family from '../app/lib/artProductCatalog.ts';
import {merchantFeedRows, merchantFeedTsv} from '../app/lib/merchantFeed.ts';
import {feedAmount} from '../app/lib/merchantFeedShipping.ts';
import {
  museumMetaDescription,
  museumProductFacts,
} from '../app/lib/museumProductFacts.ts';
import {PRINT_CATALOG} from '../app/lib/printCatalog.ts';
import {PRINTFUL_SHIPPING_FEES} from '../app/lib/printfulShippingFees.ts';
import {
  fulfilmentWindows,
  PRINTFUL_SUBLIMATION_DISPATCH_WINDOW_BUSINESS_DAYS,
} from '../app/lib/storefrontBasics.ts';
import {renderSuppliedPreview} from './lib/art-product-assets.mjs';
import {
  buildFamilyProductInput,
  familyDescription,
  familySceneAlt,
} from './lib/art-product-pipeline.mjs';

/**
 * Art socks (owner decision 2026-12-04, "socks at 35 a pair"): Printful's
 * Black Foot Sublimated Socks with a detail of a museum work on the leg.
 * One file a work, three sizes at one price, and the owner's own approval
 * of every detail before release.
 */
const collectionOf = (slug) =>
  PRINT_CATALOG.collections.find((entry) => entry.slug === slug);
const artCollectionOf = (slug, catalog = family.ART_PRODUCT_CATALOG) =>
  catalog.collections.find((entry) => entry.slug === slug);
const FW = collectionOf('floating-world');
const WAVE = FW.prints.find(
  (print) => print.slug === 'the-great-wave-off-kanagawa',
);
const socks = (catalog = family.ART_PRODUCT_CATALOG) =>
  catalog.products.filter((product) => product.family === 'socks');
const waveSocks = (catalog = family.ART_PRODUCT_CATALOG) =>
  catalog.products.find(
    (product) => product.handle === 'the-great-wave-off-kanagawa-socks',
  );
const DETAIL = 'the owner’s approval of this detail of the work';

test('socks come in M, L and XL on Printful 186, all from one file', () => {
  const defs = family.familyVariantDefs('socks', 'landscape');
  assert.deepEqual(
    defs.map((def) => [def.key, def.values, def.providerSku, def.file]),
    [
      ['m', ['M (EU 38–41)'], '7290', 'socks'],
      ['l', ['L (EU 42–45)'], '7291', 'socks'],
      ['xl', ['XL (EU 46–49)'], '7292', 'socks'],
    ],
  );
  // A wide work and an upright one print the same upright file.
  assert.deepEqual(family.familyVariantDefs('socks', 'portrait'), defs);
  const spec = family.FAMILY_SPECS.socks;
  assert.deepEqual(spec.suppliedFiles.socks, {
    dpi: 150,
    landscape: {height: 1200, width: 700},
    portrait: {height: 1200, width: 700},
  });
  assert.deepEqual(spec.printfulPlacements, ['default']);
  assert.equal(spec.productType, 'Socks');
  assert.deepEqual(family.familyOptionNames('socks'), ['Size']);
  assert.equal(family.familyHandle(WAVE, 'socks'), `${WAVE.slug}-socks`);
  assert.equal(
    family.familyTitle(WAVE, 'socks'),
    'The Great Wave off Kanagawa Socks',
  );
  assert.equal(family.familySku(FW, WAVE, 'socks', 'xl'), 'CM-FW-01-SOCK-XL');
  // Sublimation, like the mug and the blanket: Printful's 3–6 day dispatch.
  assert.equal(
    fulfilmentWindows('Socks', null, null, spec.printfulTechnique).dispatch,
    PRINTFUL_SUBLIMATION_DISPATCH_WINDOW_BUSINESS_DAYS,
  );
});

test('three collections sell the pair at one price; six works, on sale since 2026-12-04', () => {
  for (const slug of [
    'floating-world',
    'line-and-colour',
    'museum-masterpieces',
  ])
    assert.deepEqual(artCollectionOf(slug).families.socks.prices, {
      pair: '35.00',
    });
  assert.deepEqual(
    socks().map((product) => product.handle),
    [
      'the-great-wave-off-kanagawa-socks',
      'improvisation-no-30-cannons-socks',
      'composition-with-red-yellow-and-blue-socks',
      'irises-socks',
      'strawberry-thief-socks',
      'water-lilies-agapanthus-socks',
    ],
  );
  for (const product of socks()) {
    assert.equal(product.released, true, product.handle);
    assert.equal(family.isArtProductOnSale(product), true, product.handle);
    assert.deepEqual(
      product.variants.map((variant) => [variant.key, variant.priceEUR]),
      [
        ['m', '35.00'],
        ['l', '35.00'],
        ['xl', '35.00'],
      ],
      product.handle,
    );
    // One 700 × 1200 file, cut from the original and logged as unchanged.
    const file = product.assets.files.socks;
    assert.deepEqual([file.width, file.height, file.dpi], [700, 1200, 150]);
    const log = file.provenance.aiFill;
    assert.equal(log.block_identical, true, product.handle);
    assert.equal(log.fit, 'cover');
    const [left, top, right, bottom] = log.crop_box;
    assert.ok(
      Math.abs((right - left) / (bottom - top) - 700 / 1200) < 0.001,
      `${product.handle}: the box is 7:12`,
    );
    assert.ok(file.ppi >= family.FAMILY_SPECS.socks.minPpi, product.handle);
  }
  assert.deepEqual(family.validateArtProductCatalog(), []);
});

test('a sock is released only on the owner’s approval of that very file', () => {
  const wave = waveSocks();
  // The Great Wave's crops were approved for its phone case, cards and
  // canvas: that approval does not reach a detail chosen for a sock.
  const unapproved = structuredClone(family.ART_PRODUCT_CATALOG);
  for (const collection of unapproved.collections)
    delete collection.families.socks?.detailApprovals;
  const issues = family.familyReleaseIssues(wave, {catalog: unapproved});
  assert.ok(!issues.includes('crop approval'));
  assert.ok(issues.includes(DETAIL));
  for (const product of socks()) {
    assert.equal(
      family.detailApproved(product, unapproved),
      false,
      product.handle,
    );
    assert.ok(
      family
        .familyReleaseIssues(product, {catalog: unapproved})
        .includes(DETAIL),
      product.handle,
    );
    // The owner approved the six details on 2026-12-04, each by its file.
    assert.equal(family.detailApproved(product), true, product.handle);
    assert.ok(
      !family.familyReleaseIssues(product).includes(DETAIL),
      product.handle,
    );
  }
  const approve = (sha256) => {
    const catalog = structuredClone(family.ART_PRODUCT_CATALOG);
    artCollectionOf('floating-world', catalog).families.socks.detailApprovals =
      {
        [wave.artworkId]: {
          at: '2026-12-04',
          by: 'Tassos',
          note: 'test',
          sha256,
        },
      };
    return catalog;
  };
  const approved = approve(wave.assets.files.socks.sha256);
  assert.equal(family.detailApproved(wave, approved), true);
  assert.ok(
    !family.familyReleaseIssues(wave, {catalog: approved}).includes(DETAIL),
  );
  assert.deepEqual(family.validateArtProductCatalog(approved), []);
  // Another file of the same work (a new box) is not the file approved.
  const other = approve('a'.repeat(64));
  assert.equal(family.detailApproved(wave, other), false);
  assert.ok(
    family.familyReleaseIssues(wave, {catalog: other}).includes(DETAIL),
  );
  // A family that shows the whole work never asks for it.
  const blanket = family.ART_PRODUCT_CATALOG.products.find(
    (product) => product.handle === 'the-great-wave-off-kanagawa-blanket',
  );
  assert.equal(family.detailApproved(blanket), true);
  assert.ok(!family.familyReleaseIssues(blanket).includes(DETAIL));
});

test('validation guards the detail approvals', () => {
  const wave = waveSocks();
  const problems = (change) => {
    const catalog = structuredClone(family.ART_PRODUCT_CATALOG);
    change(artCollectionOf('floating-world', catalog).families);
    return family.validateArtProductCatalog(catalog);
  };
  const record = {
    at: '2026-12-04',
    by: 'Tassos',
    note: 'test',
    sha256: 'b'.repeat(64),
  };
  assert.match(
    problems((families) => {
      families.socks.detailApprovals = {
        [wave.artworkId]: {...record, sha256: undefined},
      };
    }).join('\n'),
    /socks detail approval for met-39799: names the sha256 of the file approved/,
  );
  assert.match(
    problems((families) => {
      families.socks.detailApprovals = {
        [wave.artworkId]: {...record, by: ' '},
      };
    }).join('\n'),
    /socks detail approval for met-39799: records who approved, when and why/,
  );
  assert.match(
    problems((families) => {
      families.socks.detailApprovals = {'aic-8991': record};
    }).join('\n'),
    /socks detail approval for aic-8991: not an artwork of this collection/,
  );
  assert.match(
    problems((families) => {
      families.blanket.detailApprovals = {[wave.artworkId]: record};
    }).join('\n'),
    /blanket shows the whole work or its approved crop: detailApprovals are for detail families/,
  );
  assert.match(
    problems((families) => {
      families.socks.priceEUR = '35.00';
    }).join('\n'),
    /socks sells at a price per size: use prices \{pair\}, not priceEUR/,
  );
});

test('the copy says a detail of the work, and never the whole work or a margin', () => {
  const wave = waveSocks();
  const reproduction = family.familyReproduction(wave);
  assert.match(reproduction, /shows a detail of the work/);
  assert.match(reproduction, /not redrawn or filled in/);
  // The file's log says `fit: cover`, but the pattern wording is not for it.
  assert.equal(family.isCoverProduct(wave), true);
  assert.doesNotMatch(reproduction, /pattern|cloth|wallpaper|margin/);
  for (const text of [
    ...family.familyBullets(wave),
    ...family.familyDetails(wave).map((detail) => detail.text),
  ])
    assert.doesNotMatch(text, /whole work|margin|filled in digitally/, text);
  assert.match(family.familyBullets(wave)[0], /a detail of the work/);
  assert.deepEqual(
    family.familyDetails(wave).map((detail) => detail.label),
    ['Socks', 'Size'],
  );
  const html = familyDescription(wave, {
    artCollection: artCollectionOf('floating-world'),
    collection: FW,
  });
  assert.match(html, /60% nylon, 22% cotton, 18% spandex/);
  assert.match(html, /shows a detail of the work/);
  assert.doesNotMatch(html, /The work itself is unchanged|original art/i);
});

test('the Draft input has one Size option and three variants at the pair price', () => {
  const input = buildFamilyProductInput(waveSocks(), {
    artCollection: artCollectionOf('floating-world'),
    collection: FW,
  });
  assert.equal(input.status, 'DRAFT');
  assert.equal(input.productType, 'Socks');
  assert.equal(input.title, 'The Great Wave off Kanagawa Socks');
  assert.deepEqual(input.productOptions, [
    {
      name: 'Size',
      position: 1,
      values: [
        {name: 'M (EU 38–41)'},
        {name: 'L (EU 42–45)'},
        {name: 'XL (EU 46–49)'},
      ],
    },
  ]);
  assert.deepEqual(
    input.variants.map((variant) => [variant.sku, variant.price]),
    [
      ['CM-FW-01-SOCK-M', '35.00'],
      ['CM-FW-01-SOCK-L', '35.00'],
      ['CM-FW-01-SOCK-XL', '35.00'],
    ],
  );
  assert.ok(input.tags.includes('Socks'));
});

test('on sale, the page describes itself as crew socks in three sizes', () => {
  // A staged sock has no page facts: only a released one describes itself.
  const staged = structuredClone(family.ART_PRODUCT_CATALOG);
  waveSocks(staged).released = false;
  assert.equal(
    museumProductFacts('the-great-wave-off-kanagawa-socks', {
      artProducts: staged,
    }),
    null,
  );
  const description = museumMetaDescription(
    'the-great-wave-off-kanagawa-socks',
  );
  assert.match(
    description,
    /^Crew socks, M, L or XL: The Great Wave off Kanagawa by Katsushika Hokusai/,
  );
  assert.ok(description.length <= 155, description);
});

test('the second image is described as worn, a blanket’s as in a room', () => {
  assert.equal(
    familySceneAlt(waveSocks(), {collection: FW}),
    'The Great Wave off Kanagawa by Katsushika Hokusai as a pair of socks, worn',
  );
  const blanket = family.ART_PRODUCT_CATALOG.products.find(
    (product) => product.handle === 'the-great-wave-off-kanagawa-blanket',
  );
  assert.match(familySceneAlt(blanket, {collection: FW}), /, in a room$/);
});

test('the preview lays the pair flat: the file on both legs, the feet black', async () => {
  const RED = {b: 30, g: 30, r: 220};
  const GREEN = {b: 40, g: 200, r: 30};
  // Red, with a green band over the lowest 8% of the file: the part of the
  // print that Printful's flat mockup does not show above the black foot.
  const file = await sharp({
    create: {background: RED, channels: 3, height: 1200, width: 700},
  })
    .composite([
      {
        input: await sharp({
          create: {background: GREEN, channels: 3, height: 96, width: 700},
        })
          .png()
          .toBuffer(),
        left: 0,
        top: 1104,
      },
    ])
    .jpeg({quality: 95})
    .toBuffer();
  const preview = await renderSuppliedPreview(
    {
      family: 'socks',
      files: [],
      handle: 'test-socks',
      preview: {height: 2000, width: 1600},
    },
    file,
  );
  const {data, info} = await sharp(preview)
    .removeAlpha()
    .raw()
    .toBuffer({resolveWithObject: true});
  assert.deepEqual([info.width, info.height], [1600, 2000]);
  let red = 0;
  let green = 0;
  let black = 0;
  const columns = new Set();
  for (let y = 0; y < info.height; y += 1)
    for (let x = 0; x < info.width; x += 1) {
      const i = (y * info.width + x) * 3;
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      if (r > 150 && g < 90 && b < 90) {
        red += 1;
        columns.add(x);
      } else if (g > 150 && r < 90) green += 1;
      else if (r < 45 && g < 45 && b < 45) black += 1;
    }
  // Two legs, 350 px wide each, with linen between them.
  const xs = [...columns].sort((a, b) => a - b);
  const gap = xs.findIndex((x, index) => index > 0 && x - xs[index - 1] > 20);
  assert.ok(gap > 0, 'two separate legs');
  assert.ok(Math.abs(gap - 350) <= 6, `left leg is ${gap} px wide`);
  assert.ok(Math.abs(xs.length - gap - 350) <= 6, 'right leg is as wide');
  assert.ok(red > 2 * 350 * 500, 'the file fills both legs');
  assert.equal(green, 0, 'the lowest 8% of the file is not shown');
  assert.ok(black > 2 * 350 * 350, 'both feet are black');
});

/**
 * The Google and Meta feeds (merchantFeed.ts). Google treats a sock as
 * clothing: it lists none without a colour, a size, a gender and an age
 * group. A sock has no colour option, so the catalogue records each work's
 * colours (`feedColours`).
 */
const feedProduct = (product, {currency = 'EUR', amount} = {}) => ({
  handle: product.handle,
  title: product.title,
  productType: 'Socks',
  tags: ['Museum Reproduction', 'Katsushika Hokusai', 'Socks'],
  description:
    'A towering wave. Crew socks with a detail of the work printed along the leg; the foot is black',
  descriptionHtml:
    '<p>A towering wave.</p><ul><li>Crew socks with a detail of the work printed along the leg; the foot is black</li></ul>',
  featuredImage: {url: 'https://cdn.example/socks.jpg'},
  variants: {
    nodes: product.variants.map((variant) => ({
      sku: variant.sku,
      availableForSale: true,
      price: {amount: amount ?? variant.priceEUR, currencyCode: currency},
      selectedOptions: [{name: 'Size', value: variant.option}],
    })),
  },
});
const feedCells = (tsv) =>
  tsv
    .trimEnd()
    .split('\n')
    .map((line) => line.split('\t'));

test('the feeds list a sock as clothing: colour, size, gender and age group', () => {
  const wave = feedProduct(waveSocks());
  assert.deepEqual(merchantFeedRows([wave], 'fixed'), []);
  const rows = merchantFeedRows([wave], 'printful');
  assert.deepEqual(
    rows.map((row) => row.id),
    ['CM-FW-01-SOCK-M', 'CM-FW-01-SOCK-L', 'CM-FW-01-SOCK-XL'],
  );
  const [m] = rows;
  assert.equal(m.line, 'socks');
  // The product first, as on the other Printful lines; the size as the
  // product page names it.
  assert.equal(
    m.title,
    'Art Socks, The Great Wave off Kanagawa by Katsushika Hokusai — M (EU 38–41)',
  );
  assert.equal(m.size, 'M (EU 38–41)');
  assert.equal(m.color, 'Black/Beige/Blue');
  assert.equal(m.gender, 'unisex');
  assert.equal(m.age_group, 'adult');
  assert.equal(m.material, 'Nylon/Cotton/Spandex');
  assert.equal(
    m.google_product_category,
    'Apparel & Accessories > Clothing > Underwear & Socks > Socks',
  );
  assert.equal(m.product_type, 'Accessories > Socks > Katsushika Hokusai');
  assert.equal(m.price, '35.00 EUR');
  assert.equal(m.item_group_id, 'the-great-wave-off-kanagawa-socks');
  assert.equal(
    m.link,
    'https://shopclaramendes.com/products/the-great-wave-off-kanagawa-socks?country=CY&Size=M+%28EU+38%E2%80%9341%29',
  );
  // The leg shows a part of the work, and the description says so before
  // the page's own facts.
  assert.ok(
    m.description.startsWith(
      'Art socks printed with a detail of The Great Wave off Kanagawa by Katsushika Hokusai, M (EU 38–41). Crew socks with a detail of the work printed along the leg; the foot is black.',
    ),
    m.description,
  );

  // A light piece at checkout, made by sublimation like a mug: the EU only
  // in the EUR feed, the US in the USD feed.
  const eu = feedCells(merchantFeedTsv(rows, {market: 'CY', includeUs: false}));
  const euFee = feedAmount({...PRINTFUL_SHIPPING_FEES.light.EU, about: true});
  assert.ok(eu[1].includes(`CY:${euFee} EUR:3:6:5:10`), eu[1].join(' | '));
  assert.ok(eu[1].includes(`DE:${euFee} EUR:3:6:5:10`));
  assert.ok(!eu[1].some((cell) => cell.startsWith('US:')));
  const usRows = merchantFeedRows(
    [feedProduct(waveSocks(), {currency: 'USD', amount: '39.00'})],
    'printful',
    'US',
  );
  const us = feedCells(merchantFeedTsv(usRows, {market: 'US'}));
  assert.equal(usRows[0].price, '39.00 USD');
  assert.equal(
    us[1].at(-1),
    `US:${PRINTFUL_SHIPPING_FEES.light.US.amount} USD:3:6:7:20`,
  );
});

test('every sock on sale has its feed colours; a work without them stays out', () => {
  const onSale = socks().filter((product) => product.released);
  assert.equal(onSale.length, 6);
  for (const product of onSale) {
    // The foot is black on every pair; then the leg's two main colours.
    assert.match(
      family.artProductFeedColours(product.handle),
      /^Black\/[A-Z][a-z]+\/[A-Z][a-z]+$/,
      product.handle,
    );
    assert.equal(
      merchantFeedRows([feedProduct(product)], 'printful').length,
      3,
      product.handle,
    );
  }

  const bare = structuredClone(family.ART_PRODUCT_CATALOG);
  for (const entry of bare.collections)
    delete entry.families.socks?.feedColours;
  assert.equal(family.artProductFeedColours(waveSocks().handle, bare), '');
  assert.equal(family.artProductFeedColours('no-such-product'), '');
  // A Printful product with no colours on record, sold as socks: no row.
  const blanket = family.ART_PRODUCT_CATALOG.products.find(
    (product) => product.handle === 'the-great-wave-off-kanagawa-blanket',
  );
  assert.equal(family.artProductFeedColours(blanket.handle), '');
  assert.deepEqual(merchantFeedRows([feedProduct(blanket)], 'printful'), []);

  // Google refuses "multicolor": the catalogue takes colour names only.
  const wrong = structuredClone(family.ART_PRODUCT_CATALOG);
  artCollectionOf('floating-world', wrong).families.socks.feedColours = {
    'met-39799': 'multicolor',
    'not-a-work': 'Black',
  };
  const problems = family.validateArtProductCatalog(wrong);
  assert.ok(
    problems.some((problem) =>
      /socks feed colours for met-39799: one to three colour names/.test(
        problem,
      ),
    ),
    problems.join('\n'),
  );
  assert.ok(
    problems.some((problem) =>
      /socks feed colours for not-a-work: not an artwork of this collection/.test(
        problem,
      ),
    ),
  );
});
