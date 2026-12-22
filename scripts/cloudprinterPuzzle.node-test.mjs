import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {mkdtempSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  ART_PRODUCT_CATALOG,
  PUZZLE_1000,
  familyReleaseIssues,
  validateArtProductCatalog,
  variantMappingCurrent,
} from '../app/lib/artProductCatalog.ts';
import {
  addOrderBody,
  CLOUDPRINTER_API_BASE,
  cloudprinterOrderInfoRecognised,
  createCloudprinterClient,
  quoteBody,
  summarizeCloudprinterError,
} from '../app/lib/cloudprinter.server.ts';
import {PRODIGI_LIVE_BASE} from '../app/lib/prodigi.server.ts';
import {boxOrderFileMd5} from '../app/lib/puzzle/boxOrderFile.ts';
import {
  CLOUDPRINTER_BOX_FILE_TYPE,
  cloudprinterBoxNeedsFile,
  cloudprinterBoxSheetMm,
  cloudprinterMappingIssues,
} from '../app/lib/puzzle/cloudprinterMapping.ts';
import {
  buildCloudprinterOrderFromShopify,
  cloudprinterReference,
  orderHasPuzzleLines,
  printFileUrl,
} from '../app/lib/puzzle/fulfilment.ts';
import {handlePuzzleLines} from '../app/lib/puzzle/paidOrder.server.ts';
import {parsePuzzleSku, puzzleVariantForSku} from '../app/lib/puzzle/printFiles.ts';
import {BOX_ORDER_BLOCK, BOX_TEMPLATE} from './lib/puzzle-box-fixture.mjs';
import {PUZZLE_SHIPPING_FEES} from '../app/lib/puzzleShipping.ts';
import {SHIPPING_COUNTRY_CODES} from '../app/lib/storefrontBasics.ts';
import {handlePaidOrder} from '../app/lib/sky/paidOrder.server.ts';
import {
  SANDBOX_POLL_MS,
  SANDBOX_WAIT_MS,
  sandboxApiKey,
  sandboxKeepWaiting,
  sandboxOrderVerdict,
  sandboxRefusalText,
} from './lib/cloudprinter-sandbox.mjs';

/**
 * Jigsaw puzzles → Cloudprinter from the orders/paid webhook. The order
 * builder reads everything from the catalogue (data/art-product-catalog.json)
 * by the line's SKU, and refuses with the release gate's own check, so a
 * released puzzle always builds a complete order. No sample order is made:
 * the first paid order is the first print, so everything fails closed.
 */

const SKUS = [
  'CM-FW-01-PUZZLE1000',
  'CM-MM-01-PUZZLE1000',
  'CM-MM-03-PUZZLE1000',
  'CM-MM-06-PUZZLE1000',
  'CM-MM-07-PUZZLE1000',
  'CM-MM-09-PUZZLE1000',
];
/** The one puzzle without a recorded mapping (file and ppi exception not approved). */
const WAVE_SKU = 'CM-FW-01-PUZZLE1000';
/** Where the six mapped puzzles' print PDFs and box sheets are hosted. */
const SHOPIFY_FILES = 'https://cdn.shopify.com/s/files/1/1027/6533/0766/files/';
const MD5_A = '0123456789abcdef0123456789abcdef';
const MD5_B = 'fedcba9876543210fedcba9876543210';
const BOX = 'puzzle_box_printed_373x273x56_mm';
const MATERIAL = 'puzzle_cardboard';
const OPTIONS = [
  {type: BOX, count: '1'},
  {type: MATERIAL, count: '1'},
];
/** A printed box's file: a template whose order block takes the order's barcode. */
const boxTemplate = (path, md5 = MD5_B) => ({path, md5, orderBlock: BOX_ORDER_BLOCK});
/** The box file of order #3001 (id 9001), as the order line names it. */
const orderBoxFile = (sku, reference = 'shopify-9001') => ({
  type: 'box',
  url: `https://shopclaramendes.com/api/puzzle-box/${sku}/${reference}.pdf`,
  md5sum: boxOrderFileMd5(BOX_ORDER_BLOCK, reference).md5,
});

/** A copy of the catalogue with every puzzle mapped (as `mapped --cloudprinter` writes it). */
function mappedCatalog(opts = {}) {
  // `{boxFile: undefined}` means "no box decision recorded". By default every
  // puzzle has its own box file: a printed box needs one.
  const {edit} = opts;
  const catalog = structuredClone(ART_PRODUCT_CATALOG);
  for (const product of catalog.products) {
    if (product.family !== 'puzzle') continue;
    for (const variant of product.variants) {
      variant.mapping = {
        verified: true,
        cloudprinterProduct: variant.providerSku,
        printFile: {path: `puzzle/${product.handle}.pdf`, md5: MD5_A},
        ...('boxFile' in opts
          ? opts.boxFile === undefined
            ? {}
            : {boxFile: opts.boxFile}
          : {boxFile: boxTemplate(`puzzle/${product.handle}-box.pdf`)}),
      };
      edit?.(variant, product);
    }
  }
  return catalog;
}
const CONFIG = {catalog: mappedCatalog()};
const FILES_BASE = 'https://files.example.net/print?key=abc';
const ENV = {
  CLOUDPRINTER_API_KEY: 'cp-key',
  CLOUDPRINTER_FILES_BASE: FILES_BASE,
};
const TRIGGERED_AT = '2026-12-08T10:00:00.000Z';
const NOW = Date.parse('2026-12-08T10:03:00.000Z');
const NEEDS = 'orders/paid NEEDS ATTENTION order 9001 (#3001): Cloudprinter puzzle: ';

function order(lineItems, overrides = {}) {
  return {
    id: 9001,
    name: '#3001',
    email: 'lena@example.com',
    phone: null,
    shipping_address: {
      name: 'Lena Maria Vogel',
      first_name: 'Lena Maria',
      last_name: 'Vogel',
      address1: 'Hauptstraße 5',
      address2: '',
      city: 'Berlin',
      province: 'Berlin',
      province_code: 'BE',
      zip: '10115',
      country_code: 'DE',
      phone: '+49 30 1234567',
    },
    line_items: lineItems,
    ...overrides,
  };
}

const puzzleLine = (id = 11, sku = 'CM-MM-01-PUZZLE1000', quantity = 1, extra = {}) => ({
  id,
  sku,
  quantity,
  properties: [],
  ...extra,
});
const caseLine = {id: 12, sku: 'CM-MG-02-TC-IPHONE-16-PRO', quantity: 1, properties: []};
const printLine = {id: 13, sku: 'CM-PRINT-8X10', quantity: 1, properties: []};

const json = (status, body) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: {'Content-Type': 'application/json'},
  });

/** Default fake: no existing order, order placed, Prodigi creates. */
function cloudprinterFake({
  info = () => json(410, null),
  add = () => json(201, {order: 'shopify-9001'}),
  prodigi = () => json(200, {outcome: 'Created', order: {id: 'ord_1'}}),
} = {}) {
  return (url) => {
    if (url.endsWith('/orders/info')) return info();
    if (url.endsWith('/orders/add')) return add();
    if (url.startsWith(PRODIGI_LIVE_BASE)) return prodigi();
    throw new Error(`unexpected ${url}`);
  };
}

async function withFetch(answer, run) {
  const requests = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    requests.push({url: String(url), body: JSON.parse(init.body)});
    return answer(String(url));
  };
  try {
    return {result: await run(), requests};
  } finally {
    globalThis.fetch = realFetch;
  }
}

async function deliverPuzzle(paidOrder, env, answer = cloudprinterFake(), config = CONFIG) {
  const lines = [];
  const log = {error: (l) => lines.push(l), warn: (l) => lines.push(l)};
  const {result, requests} = await withFetch(answer, () =>
    handlePuzzleLines(paidOrder, {env, attempt: 'attempt 3 min after the event', log, config}),
  );
  return {answer: result, requests, lines};
}

const cpPaths = (requests) =>
  requests
    .filter((r) => r.url.startsWith(CLOUDPRINTER_API_BASE))
    .map((r) => r.url.replace(CLOUDPRINTER_API_BASE, ''));

const hasCustomerData = (line) =>
  /Lena|Vogel|Haupt|Berlin|10115|example\.com|1234567|cp-key|key=abc/.test(line);

/* ---------- SKU routing and the catalogue as the one source ---------- */

test('puzzle SKUs are recognised by their -PUZZLE<pieces> ending only', () => {
  assert.deepEqual(parsePuzzleSku('CM-MM-01-PUZZLE1000'), {artworkId: 'CM-MM-01', pieces: 1000});
  assert.deepEqual(parsePuzzleSku(' cm-fw-01-puzzle500 '), {artworkId: 'CM-FW-01', pieces: 500});
  for (const sku of ['CM-IRISES-PUZZLE', 'PUZZLE1000', '-PUZZLE1000', 'CM-PUZZLE1000-BOX', 'CM-PRINT-8X10', '', null, undefined]) {
    assert.equal(parsePuzzleSku(sku), null, String(sku));
  }
  assert.equal(orderHasPuzzleLines(order([puzzleLine()])), true);
  assert.equal(orderHasPuzzleLines(order([caseLine, printLine])), false);
  // Every catalogue puzzle SKU is found, and only puzzles are.
  for (const sku of SKUS) {
    const found = puzzleVariantForSku(sku.toLowerCase());
    assert.equal(found?.variant.sku, sku);
    assert.equal(found.product.family, 'puzzle');
  }
  assert.equal(puzzleVariantForSku('CM-MM-01-PUZZLE500'), null);
  assert.equal(puzzleVariantForSku(caseLine.sku), null);
});

test('the shipped catalogue: the six mapped SKUs build an order with their hosted print file and the order\'s own box file; a puzzle without a mapping is refused with a clear reason', () => {
  // What orders/add itself asked for and accepted on 8 Dec 2026 (sandbox).
  assert.equal(CLOUDPRINTER_BOX_FILE_TYPE, 'box');
  const boxFiles = new Set();
  for (const sku of SKUS) {
    const {product, variant} = puzzleVariantForSku(sku);
    assert.deepEqual(variant.providerAttributes, {box: BOX, material: MATERIAL});
    // Print PDF (hosted 2026-12-08) and box template (hosted and mapped
    // 2026-12-09; the Great Wave's two files, from the Minneapolis scan,
    // hosted and mapped 2026-12-09) are on Shopify Files, recorded as full https addresses.
    // So the order needs no files base, and a files base (which may carry
    // an access key) is never joined to them. The box file of the order
    // line is the order's own: the storefront serves the template with the
    // barcode of the reference, and the md5 is worked out from the record.
    const slug = product.handle.replace(/-jigsaw-puzzle$/, '');
    assert.equal(variant.mapping.boxFile.path, `${SHOPIFY_FILES}${slug}-puzzle-1000-box-template.pdf`);
    const box = {
      type: 'box',
      url: `https://shopclaramendes.com/api/puzzle-box/${sku}/shopify-9001.pdf`,
      md5sum: boxOrderFileMd5(variant.mapping.boxFile.orderBlock, 'shopify-9001').md5,
    };
    assert.match(box.md5sum, /^[0-9a-f]{32}$/);
    // Never the template's own md5: the template is not what is printed.
    assert.notEqual(box.md5sum, variant.mapping.boxFile.md5);
    boxFiles.add(box.md5sum);
    const files = [
      {
        type: 'product',
        url: `${SHOPIFY_FILES}${slug}-puzzle-1000.pdf`,
        md5sum: variant.mapping.printFile.md5,
      },
      box,
    ];
    for (const filesBase of [undefined, FILES_BASE]) {
      const build = buildCloudprinterOrderFromShopify(order([puzzleLine(11, sku)]), {
        supportEmail: 'hello@shop.test',
        filesBase,
      });
      assert.equal(build.kind, 'order', `${sku}: ${build.reason}`);
      assert.equal(build.order.reference, 'shopify-9001');
      assert.equal(build.order.items.length, 1);
      assert.equal(build.order.items[0].product, 'puzzle_680x480_mm_1000_pieces');
      assert.deepEqual(build.order.items[0].options, OPTIONS);
      assert.deepEqual(build.order.items[0].files, files, sku);
    }
  }
  assert.equal(boxFiles.size, 6);
  // A puzzle without a mapping (the Great Wave until 9 Dec 2026) is refused
  // with a clear reason.
  const unmapped = structuredClone(ART_PRODUCT_CATALOG);
  const wave = puzzleVariantForSku(WAVE_SKU, unmapped);
  wave.variant.mapping = {verified: false};
  const refused = buildCloudprinterOrderFromShopify(order([puzzleLine(11, WAVE_SKU)]), {
    supportEmail: 'hello@shop.test',
    filesBase: FILES_BASE,
    config: {catalog: unmapped},
  });
  assert.equal(refused.kind, 'problem');
  assert.equal(
    refused.reason,
    `Line 11 (${WAVE_SKU}): mapping incomplete: mapping not verified; mapping product (none) is not puzzle_680x480_mm_1000_pieces; no print file; no box decision (boxFile) (npm run product -- mapped ${wave.product.collection} --family puzzle --cloudprinter <file>).`,
  );
});

test('each of the six SKUs builds a complete order once its mapping is filled', () => {
  for (const sku of SKUS) {
    const {product} = puzzleVariantForSku(sku);
    const build = buildCloudprinterOrderFromShopify(order([puzzleLine(11, sku)]), {
      supportEmail: 'hello@shop.test',
      filesBase: FILES_BASE,
      config: CONFIG,
    });
    assert.equal(build.kind, 'order', sku);
    assert.deepEqual(build.order.items, [
      {
        reference: 'line-11',
        product: 'puzzle_680x480_mm_1000_pieces',
        count: '1',
        shipping_level: 'cp_ground',
        title: `${product.title}, 1000 pieces`,
        files: [
          {
            type: 'product',
            url: `https://files.example.net/print/puzzle/${product.handle}.pdf?key=abc`,
            md5sum: MD5_A,
          },
          // The order's own box file: served by the storefront, never the
          // hosted template itself.
          orderBoxFile(sku),
        ],
        options: OPTIONS,
      },
    ]);
    // The title names the work.
    assert.match(build.order.items[0].title, /Jigsaw Puzzle, 1000 pieces$/);
  }
});

test('the box decision fails closed: absent refuses, a printed box needs its own file of type box', () => {
  const build = (catalog, config = {}) =>
    buildCloudprinterOrderFromShopify(order([puzzleLine()]), {
      supportEmail: 'hello@shop.test',
      filesBase: FILES_BASE,
      config: {catalog, ...config},
    });
  const undecided = build(mappedCatalog({boxFile: undefined}));
  assert.equal(undecided.kind, 'problem');
  assert.match(undecided.reason, /no box decision \(boxFile\)/);

  // Cloudprinter refuses the puzzle with a printed box and no box file
  // ("Required: product and box", 8 Dec 2026), so the gate does too.
  const noBoxFile = build(mappedCatalog({boxFile: 'none-needed'}));
  assert.equal(noBoxFile.kind, 'problem');
  assert.match(
    noBoxFile.reason,
    /the printed box \(puzzle_box_printed_373x273x56_mm\) needs its own box file, Cloudprinter refuses the order without one: boxFile must be \{path, md5\}/,
  );

  // A printed box's file that is not a template is refused: Cloudprinter
  // prints no barcode on the box (its answer of 8 Dec 2026).
  const plainSheet = build(mappedCatalog({boxFile: {path: 'puzzle/irises-box.pdf', md5: MD5_B}}));
  assert.equal(plainSheet.kind, 'problem');
  assert.match(plainSheet.reason, /the box file has no order block: Cloudprinter prints no barcode on the box/);

  // The box goes as a second file, of type `box`: the order's own file.
  const boxed = mappedCatalog({boxFile: boxTemplate('puzzle/irises-box.pdf')});
  const sent = build(boxed);
  assert.equal(sent.kind, 'order');
  assert.deepEqual(
    sent.order.items[0].files.map((file) => file.type),
    ['product', 'box'],
  );
  assert.deepEqual(sent.order.items[0].files.at(-1), orderBoxFile('CM-MM-01-PUZZLE1000'));

  // The template must be reachable by the route that serves the order's file.
  const noBase = buildCloudprinterOrderFromShopify(order([puzzleLine()]), {
    supportEmail: 'hello@shop.test',
    config: {
      catalog: mappedCatalog({
        edit: (variant) => {
          variant.mapping.printFile = {path: 'https://files.example.net/a.pdf', md5: MD5_A};
        },
      }),
    },
  });
  assert.equal(noBase.kind, 'problem');
  assert.match(noBase.reason, /the box file puzzle\/irises-jigsaw-puzzle-box\.pdf has no https URL/);
  // It is served from an https origin only.
  const badOrigin = build(boxed, {boxOrigin: 'http://localhost:3000'});
  assert.equal(badOrigin.kind, 'problem');
  assert.match(badOrigin.reason, /needs an https origin to be served from/);

  // Without a confirmed type a box file is refused (the guard stays).
  const unconfirmed = build(boxed, {boxFileType: null});
  assert.equal(unconfirmed.kind, 'problem');
  assert.match(unconfirmed.reason, /box file's API file type is unconfirmed \(CLOUDPRINTER_BOX_FILE_TYPE is not set\)/);

  const badBox = build(mappedCatalog({boxFile: 'maybe'}));
  assert.match(badBox.reason, /boxFile must be \{path, md5\} or "none-needed"/);
});

test('which box options take a box file, and the sheet it must have', () => {
  const variant = (box) => ({providerAttributes: {box, material: MATERIAL}});
  assert.equal(cloudprinterBoxNeedsFile(variant(BOX)), true);
  assert.deepEqual(cloudprinterBoxSheetMm(variant(BOX)), {bleed: 3, height: 421, width: 521});
  // The sheet is the lid, two sides, two folded edges and the bleed, each way.
  const {width, height, depth} = PUZZLE_1000.boxMm;
  assert.equal(width + 2 * depth + 2 * 15 + 2 * 3, 521);
  assert.equal(height + 2 * depth + 2 * 15 + 2 * 3, 421);
  assert.equal(PUZZLE_1000.boxOption, BOX);
  // An unknown printed option still needs a file; its sheet is not known.
  assert.equal(cloudprinterBoxNeedsFile(variant('puzzle_box_printed_500x400x60_mm')), true);
  assert.equal(cloudprinterBoxSheetMm(variant('puzzle_box_printed_500x400x60_mm')), null);
  // A box that is not printed takes none.
  assert.equal(cloudprinterBoxNeedsFile(variant('puzzle_box_plain_373x273x56_mm')), false);
  assert.equal(cloudprinterBoxNeedsFile({}), false);
});

test('mapping check: product, options, file path and md5', () => {
  const variant = (mapping, attrs = {box: BOX, material: MATERIAL}) => ({
    sku: 'CM-X-PUZZLE1000',
    providerSku: 'puzzle_680x480_mm_1000_pieces',
    providerAttributes: attrs,
    mapping: {
      verified: true,
      cloudprinterProduct: 'puzzle_680x480_mm_1000_pieces',
      printFile: {path: 'a.pdf', md5: MD5_A},
      boxFile: boxTemplate('a-box.pdf'),
      ...mapping,
    },
  });
  assert.deepEqual(cloudprinterMappingIssues(variant({})), []);
  // A printed box's file must be a template with a sound order block.
  assert.deepEqual(cloudprinterMappingIssues(variant({boxFile: {path: 'a-box.pdf', md5: MD5_B}})), [
    "the box file has no order block: Cloudprinter prints no barcode on the box, so the box sheet must be a template whose order block takes each order's barcode (rebuild the sheet, then run mapped again)",
  ]);
  assert.deepEqual(
    cloudprinterMappingIssues(
      variant({boxFile: {path: 'a-box.pdf', md5: MD5_B, orderBlock: {...BOX_ORDER_BLOCK, offset: BOX_ORDER_BLOCK.offset + 1}}}),
    ),
    ['order block md5Pending must be the bytes after the last 64-byte boundary before the offset, as hex'],
  );
  assert.deepEqual(
    cloudprinterMappingIssues(
      variant({boxFile: {path: 'a-box.pdf', md5: MD5_B, orderBlock: {...BOX_ORDER_BLOCK, length: 100, md5State: 'x', tail: '', zone: [1, 2, 3]}}}),
    ),
    [
      'order block length must be 1024 to 16384 bytes',
      'order block zone must be [x, y, width, height] in points',
      'order block md5State must be 32 lower-case hex characters',
      'order block tail must be base64 of 1 to 8192 bytes',
    ],
  );
  // A box that is not printed may have a plain file.
  assert.deepEqual(
    cloudprinterMappingIssues(
      variant({boxFile: {path: 'a-box.pdf', md5: MD5_B}}, {box: 'puzzle_box_plain', material: MATERIAL}),
    ),
    [],
  );
  // "none-needed" passes only for a box that is not printed.
  assert.deepEqual(cloudprinterMappingIssues(variant({boxFile: 'none-needed'})), [
    'the printed box (puzzle_box_printed_373x273x56_mm) needs its own box file, Cloudprinter refuses the order without one: boxFile must be {path, md5}',
  ]);
  assert.deepEqual(
    cloudprinterMappingIssues(variant({boxFile: 'none-needed'}, {box: 'puzzle_box_plain', material: MATERIAL})),
    [],
  );
  assert.deepEqual(cloudprinterMappingIssues(variant({boxFile: boxTemplate('a-box.pdf', 'short')})), [
    'box file md5 must be 32 lower-case hex characters',
  ]);
  assert.deepEqual(cloudprinterMappingIssues(variant({printFile: {path: 'https://x.example/a.pdf', md5: MD5_A}})), []);
  assert.deepEqual(cloudprinterMappingIssues(variant({cloudprinterProduct: 'other'})), [
    'mapping product other is not puzzle_680x480_mm_1000_pieces',
  ]);
  assert.deepEqual(cloudprinterMappingIssues(variant({}, {box: BOX})), [
    'no material option (providerAttributes.material)',
  ]);
  assert.deepEqual(cloudprinterMappingIssues(variant({printFile: {path: ' ', md5: MD5_A.toUpperCase()}})), [
    'no print file path',
    'print file md5 must be 32 lower-case hex characters',
  ]);
  assert.deepEqual(cloudprinterMappingIssues(variant({printFile: {path: 'http://x.example/a.pdf', md5: MD5_A}})), [
    'print file path must be an https URL or a path under CLOUDPRINTER_FILES_BASE',
  ]);
  assert.deepEqual(cloudprinterMappingIssues(variant({verified: false})), ['mapping not verified']);
});

test('the release gate checks exactly what the webhook needs', () => {
  const catalog = structuredClone(ART_PRODUCT_CATALOG);
  const product = catalog.products.find((p) => p.variants[0].sku === 'CM-MM-01-PUZZLE1000');
  product.assets = {
    files: {'puzzle-1000': {path: 'x.jpg', sha256: 'a'.repeat(64)}},
    print: {path: 'x.jpg', sha256: 'a'.repeat(64)},
  };
  const [variant] = product.variants;
  const set = (mapping) => {
    variant.mapping = {assetSha256: 'a'.repeat(64), ...mapping};
    return variantMappingCurrent(product, variant, {catalog});
  };
  const full = {
    verified: true,
    cloudprinterProduct: variant.providerSku,
    printFile: {path: 'puzzle/irises.pdf', md5: MD5_A},
    boxFile: boxTemplate('puzzle/irises-box.pdf'),
  };
  assert.equal(set(full), true);
  assert.equal(
    set({...full, boxFile: {path: 'puzzle/irises-box.pdf', md5: MD5_B}}),
    false,
    'a printed box whose file is not a template',
  );
  assert.equal(set({...full, boxFile: undefined}), false, 'no box decision');
  assert.equal(set({...full, boxFile: 'none-needed'}), false, 'a printed box without its file');
  assert.equal(set({...full, boxFile: boxTemplate('b.pdf', 'abc')}), false, 'short box md5');
  assert.equal(set({...full, printFile: {path: 'puzzle/irises.pdf', md5: 'abc'}}), false, 'short md5');
  assert.equal(set({...full, printFile: {path: '', md5: MD5_A}}), false, 'no path');
  assert.equal(set({...full, cloudprinterProduct: 'other'}), false, 'wrong product');
  assert.equal(set({...full, assetSha256: 'b'.repeat(64)}), false, 'stale file');

  // A released flag with an incomplete mapping fails validation.
  set({...full, boxFile: undefined});
  product.released = true;
  assert.ok(
    validateArtProductCatalog(catalog).includes(
      `art-product ${product.handle}: released without a verified fulfilment mapping of the current file`,
    ),
  );
  // Whatever the gate passes, the webhook builds.
  set(full);
  const build = buildCloudprinterOrderFromShopify(order([puzzleLine()]), {
    supportEmail: 'hello@shop.test',
    filesBase: FILES_BASE,
    config: {catalog},
  });
  assert.equal(build.kind, 'order');
});

test('the fee gate needs every one of the 27 EU countries', () => {
  const product = {...puzzleVariantForSku('CM-MM-01-PUZZLE1000').product, released: true};
  const ISSUE = 'a shipping fee for every EU-27 country in app/lib/puzzleShipping.ts';
  const all = Object.fromEntries(SHIPPING_COUNTRY_CODES.map((c) => [c, '9.90']));
  assert.equal(SHIPPING_COUNTRY_CODES.length, 27);
  assert.ok(!familyReleaseIssues(product, {fees: all}).includes(ISSUE));
  assert.ok(familyReleaseIssues(product, {fees: {DE: '7.90'}}).includes(ISSUE));
  const withoutCyprus = {...all};
  delete withoutCyprus.CY;
  assert.ok(familyReleaseIssues(product, {fees: withoutCyprus}).includes(ISSUE));
  assert.ok(familyReleaseIssues(product, {fees: {}}).includes(ISSUE));
});

/* ---------- request payloads ---------- */

test('order payload: reference, support email, delivery address, counts and file URLs', () => {
  const build = buildCloudprinterOrderFromShopify(
    order([
      puzzleLine(11),
      puzzleLine(14, 'CM-FW-01-PUZZLE1000', 3, {current_quantity: 2}),
      puzzleLine(15, 'CM-MM-03-PUZZLE1000', 1, {current_quantity: 0}),
      caseLine,
    ]),
    {supportEmail: 'hello@shop.test', filesBase: FILES_BASE, config: CONFIG},
  );
  assert.equal(build.kind, 'order');
  assert.equal(build.order.reference, 'shopify-9001');
  assert.equal(build.order.email, 'hello@shop.test');
  assert.deepEqual(build.order.addresses, [
    {
      type: 'delivery',
      firstname: 'Lena Maria',
      lastname: 'Vogel',
      street1: 'Hauptstraße 5',
      zip: '10115',
      city: 'Berlin',
      country: 'DE',
      email: 'lena@example.com',
      phone: '+49 30 1234567',
    },
  ]);
  // The current quantity wins; a removed line is not printed.
  assert.deepEqual(
    build.order.items.map((i) => [i.reference, i.count, i.title]),
    [
      ['line-11', '1', 'Irises Jigsaw Puzzle, 1000 pieces'],
      ['line-14', '2', 'The Great Wave off Kanagawa Jigsaw Puzzle, 1000 pieces'],
    ],
  );
  assert.ok(build.order.items.every((i) => JSON.stringify(i.options) === JSON.stringify(OPTIONS)));
  // The key is added only by the client's body builders.
  assert.deepEqual(addOrderBody('k', build.order).apikey, 'k');
  assert.deepEqual(quoteBody('k', {country: 'NL', items: []}), {apikey: 'k', country: 'NL', items: []});
});

test('names, phones and states follow Cloudprinter rules', () => {
  const build = (overrides, opts = {}) =>
    buildCloudprinterOrderFromShopify(order([puzzleLine()], overrides), {
      supportEmail: 'hello@shop.test',
      filesBase: FILES_BASE,
      config: CONFIG,
      ...opts,
    });
  const named = build({shipping_address: {...order([]).shipping_address, first_name: null, last_name: null, name: 'Ana de la Cruz'}});
  assert.equal(named.order.addresses[0].firstname, 'Ana de la');
  assert.equal(named.order.addresses[0].lastname, 'Cruz');

  const noPhone = {...order([]).shipping_address, phone: ''};
  const refused = build({shipping_address: noPhone});
  assert.equal(refused.kind, 'problem');
  assert.match(refused.reason, /CLOUDPRINTER_FALLBACK_PHONE/);
  assert.equal(build({shipping_address: noPhone, phone: '+49 1'}).order.addresses[0].phone, '+49 1');
  assert.equal(build({shipping_address: noPhone}, {fallbackPhone: '+357 1'}).order.addresses[0].phone, '+357 1');

  // No customer email: the shop's own address so Cloudprinter can still reach someone.
  assert.equal(build({email: ''}).order.addresses[0].email, 'hello@shop.test');
  // State is only for the US and Canada, and neither is a puzzle country:
  // no EU address carries one.
  assert.equal('state' in build({}).order.addresses[0], false);
  // A lower-case EU code is upper-cased and accepted.
  assert.equal(build({shipping_address: {...order([]).shipping_address, country_code: 'at'}}).order.addresses[0].country, 'AT');
});

test('a destination outside the 27 EU puzzle countries is refused, naming the code only', () => {
  const build = (country_code) =>
    buildCloudprinterOrderFromShopify(
      order([puzzleLine()], {shipping_address: {...order([]).shipping_address, country_code, province_code: 'NY'}}),
      {supportEmail: 'hello@shop.test', filesBase: FILES_BASE, config: CONFIG},
    );
  // Formerly a US fixture tested the state field; the US is now refused on purpose.
  for (const code of ['us', 'US', 'GB', 'CH', 'NO', 'CA']) {
    const refused = build(code);
    assert.equal(refused.kind, 'problem', code);
    assert.equal(refused.reason, `Destination ${code.toUpperCase()} is not a country the puzzle is sold to.`);
    assert.equal(hasCustomerData(refused.reason), false);
  }
  for (const code of Object.keys(PUZZLE_SHIPPING_FEES)) assert.equal(build(code).kind, 'order', code);
  assert.equal(Object.keys(PUZZLE_SHIPPING_FEES).length, 27);
});

test('webhook: a non-EU destination is never sent and needs attention', async () => {
  const us = order([puzzleLine()], {shipping_address: {...order([]).shipping_address, country_code: 'US'}});
  const got = await deliverPuzzle(us, ENV);
  assert.deepEqual(got.answer, {status: 200, body: 'Needs attention'});
  assert.equal(got.requests.length, 0);
  assert.deepEqual(got.lines, [`${NEEDS}not sent, Destination US is not a country the puzzle is sold to.`]);
});

test('print file URLs: https only, base may carry a query', () => {
  assert.equal(printFileUrl('https://a.example/x.pdf'), 'https://a.example/x.pdf');
  assert.equal(printFileUrl('x.pdf', 'https://a.example/dir/'), 'https://a.example/dir/x.pdf');
  assert.equal(printFileUrl('/x.pdf', 'https://a.example/dir?k=1'), 'https://a.example/dir/x.pdf?k=1');
  assert.equal(printFileUrl('x.pdf?v=2', 'https://a.example?k=1'), 'https://a.example/x.pdf?v=2&k=1');
  assert.equal(printFileUrl('x.pdf'), null);
  assert.equal(printFileUrl('x.pdf', 'http://a.example'), null);
  assert.equal(printFileUrl('http://a.example/x.pdf', 'https://a.example'), null);
});

test('client: posts JSON with the key in the body; 204, 404 and 410 mean "no such order"', async () => {
  for (const status of [204, 404, 410]) {
    const {result} = await withFetch(
      () => json(status, status === 204 ? undefined : {error: 'not found'}),
      () => createCloudprinterClient({CLOUDPRINTER_API_KEY: 'cp-key'}).orderInfo('shopify-1'),
    );
    assert.equal(result, null, String(status));
  }
  // An empty 200 is not "no such order": placing it again would print twice.
  await assert.rejects(
    withFetch(
      () => new Response('', {status: 200}),
      () => createCloudprinterClient({CLOUDPRINTER_API_KEY: 'cp-key'}).orderInfo('shopify-1'),
    ),
    /without an answer/,
  );
  const {requests, result} = await withFetch(
    (url) => (url.endsWith('/orders/info') ? json(410, null) : json(200, {price: '1.00', vat: '0', currency: 'EUR'})),
    async () => {
      const client = createCloudprinterClient({CLOUDPRINTER_API_KEY: 'cp-key'});
      return {
        info: await client.orderInfo('shopify-1'),
        quote: await client.quote({country: 'DE', items: []}),
        lookup: await client.priceLookup({country: 'DE', items: []}),
      };
    },
  );
  assert.equal(result.info, null);
  assert.equal(result.quote.price, '1.00');
  assert.deepEqual(
    requests.map((r) => r.url),
    [`${CLOUDPRINTER_API_BASE}/orders/info`, `${CLOUDPRINTER_API_BASE}/orders/quote`, `${CLOUDPRINTER_API_BASE}/prices/lookup`],
  );
  assert.deepEqual(requests[0].body, {apikey: 'cp-key', reference: 'shopify-1'});
  assert.equal(CLOUDPRINTER_API_BASE, 'https://api.cloudprinter.com/cloudcore/1.0');
  assert.throws(() => createCloudprinterClient({}), /CLOUDPRINTER_API_KEY/);
  assert.equal(
    summarizeCloudprinterError(400, {error: 'Invalid zip 10115', info: 'Lena'}),
    'status 400, fields error, info',
  );
});

/* ---------- webhook behaviour ---------- */

test('a puzzle order is placed once, with the reference from the Shopify order id', async () => {
  const {answer, requests, lines} = await deliverPuzzle(order([puzzleLine()]), ENV);
  assert.deepEqual(answer, {status: 200, body: 'Cloudprinter: placed'});
  assert.deepEqual(cpPaths(requests), ['/orders/info', '/orders/add']);
  assert.equal(requests[1].body.reference, cloudprinterReference({id: 9001}));
  assert.equal(requests[1].body.apikey, 'cp-key');
  assert.deepEqual(requests[1].body.items[0].options, OPTIONS);
  assert.deepEqual(lines, ['orders/paid: #3001 → Cloudprinter placed shopify-9001 (1 item(s))']);
});

test('a cut-off lookup answer places nothing; Shopify delivers the order again', async () => {
  const {answer, requests, lines} = await deliverPuzzle(
    order([puzzleLine()]),
    ENV,
    cloudprinterFake({info: () => new Response('', {status: 200})}),
  );
  assert.ok(answer.status >= 500, JSON.stringify(answer));
  assert.deepEqual(cpPaths(requests), ['/orders/info']);
  assert.equal(lines.some(hasCustomerData), false);
});

test('idempotency: an existing live order is not placed again; a dead one needs attention', async () => {
  const existing = (state, state_code) =>
    cloudprinterFake({info: () => json(200, {reference: 'shopify-9001', state, state_code})});
  const live = await deliverPuzzle(order([puzzleLine()]), ENV, existing('1', 'order_state_new'));
  assert.deepEqual(live.answer, {status: 200, body: 'Cloudprinter: already placed'});
  assert.equal(live.requests.length, 1);
  assert.match(live.lines[0], /already has shopify-9001 \(state order_state_new\); not sent again/);

  for (const [state, code] of [
    ['500', 'order_state_cancelled'],
    ['20', 'order_state_canceled'],
    ['30', 'order_state_failed'],
    ['501', 'order_state_sandbox_complete'],
  ]) {
    const dead = await deliverPuzzle(order([puzzleLine()]), ENV, existing(state, code));
    assert.deepEqual(dead.answer, {status: 200, body: 'Needs attention'}, code);
    assert.equal(dead.requests.length, 1, code);
    assert.ok(dead.lines[0].startsWith(NEEDS), code);
    assert.match(dead.lines[0], /will not be printed; not sent again, place it by hand/);
  }
});

test('a puzzle order edited after it went to Cloudprinter leaves the line: nothing is placed again', async () => {
  const holds = (items) =>
    cloudprinterFake({
      info: () =>
        json(200, {
          reference: 'shopify-9001',
          state: '1',
          state_code: 'order_state_new',
          items,
        }),
    });
  const CHANGED = `${NEEDS}the order changed in Shopify after it went to Cloudprinter as shopify-9001 (state order_state_new), and Cloudprinter keeps its first version: `;
  const BY_HAND =
    '. Nothing was sent again: change it in the Cloudprinter dashboard, or place a new line by hand';

  // A plain retry: the same line with the same count.
  const same = await deliverPuzzle(
    order([puzzleLine()]),
    ENV,
    holds([{reference: 'line-11', count: '1'}]),
  );
  assert.deepEqual(same.answer, {status: 200, body: 'Cloudprinter: already placed'});
  assert.match(same.lines[0], /already has shopify-9001 \(state order_state_new\); not sent again/);

  // A second puzzle added and paid for later.
  const added = await deliverPuzzle(
    order([puzzleLine(), puzzleLine(14, 'CM-FW-01-PUZZLE1000')]),
    ENV,
    holds([{reference: 'line-11', count: '1'}]),
  );
  assert.deepEqual(added.answer, {status: 200, body: 'Needs attention'});
  assert.deepEqual(cpPaths(added.requests), ['/orders/info']);
  assert.deepEqual(added.lines, [`${CHANGED}line 14 is not in the lab's order${BY_HAND}`]);
  assert.ok(!added.lines.some(hasCustomerData));

  // One removed (current_quantity 0), one with another count.
  const fewer = await deliverPuzzle(
    order([puzzleLine(11, 'CM-MM-01-PUZZLE1000', 2), puzzleLine(14, 'CM-FW-01-PUZZLE1000', 1, {current_quantity: 0})]),
    ENV,
    holds([
      {reference: 'line-11', count: '1'},
      {reference: 'line-14', count: '1'},
    ]),
  );
  assert.deepEqual(fewer.lines, [
    `${CHANGED}line 14 is in the lab's order but no longer in the Shopify order; line 11 has another quantity in the lab's order${BY_HAND}`,
  ]);

  // A dead order is still the dead-order line, whatever its items.
  const dead = await deliverPuzzle(
    order([puzzleLine(), puzzleLine(14, 'CM-FW-01-PUZZLE1000')]),
    ENV,
    cloudprinterFake({
      info: () =>
        json(200, {
          reference: 'shopify-9001',
          state: '500',
          state_code: 'order_state_cancelled',
          items: [{reference: 'line-11', count: '1'}],
        }),
    }),
  );
  assert.match(dead.lines[0], /will not be printed; not sent again, place it by hand/);
});

test('orders/info: only a plain object with the asked reference and a state is recognised', () => {
  const ok = {reference: 'shopify-9001', state: '1', state_code: 'order_state_new'};
  assert.equal(cloudprinterOrderInfoRecognised(ok, 'shopify-9001'), true);
  assert.equal(cloudprinterOrderInfoRecognised({reference: ' shopify-9001 ', state_code: 'x'}, 'shopify-9001'), true);
  assert.equal(cloudprinterOrderInfoRecognised({reference: 'shopify-9001', state: '0'}, ' shopify-9001'), true);
  for (const body of [
    null,
    {},
    [],
    [ok],
    'shopify-9001',
    {error: 'Invalid reference'},
    {reference: 'shopify-9002', state: '1'},
    {reference: 'shopify-9001'},
    {reference: 'shopify-9001', state: '', state_code: '  '},
    {reference: {}, state: '1'},
  ]) {
    assert.equal(cloudprinterOrderInfoRecognised(body, 'shopify-9001'), false, JSON.stringify(body));
  }
});

test('an unrecognised 200 lookup body is never taken for "already placed"', async () => {
  for (const body of [{}, {error: 'Invalid zip 10115', info: 'Lena'}, [{reference: 'shopify-9001'}], {reference: 'shopify-1', state: '1'}]) {
    const got = await deliverPuzzle(order([puzzleLine()]), ENV, cloudprinterFake({info: () => json(200, body)}));
    const label = JSON.stringify(body);
    assert.deepEqual(got.answer, {status: 200, body: 'Needs attention'}, label);
    assert.deepEqual(cpPaths(got.requests), ['/orders/info'], label);
    assert.equal(got.lines.length, 1, label);
    assert.ok(got.lines[0].startsWith(NEEDS), label);
    assert.match(got.lines[0], /the order lookup of shopify-9001 answered a body this code does not recognise \(status 200.*\); check the dashboard, then place it by hand/);
    assert.equal(hasCustomerData(got.lines[0]), false, got.lines[0]);
  }
  const fields = await deliverPuzzle(order([puzzleLine()]), ENV, cloudprinterFake({info: () => json(200, {error: 'x', info: 'Lena'})}));
  assert.match(fields.lines[0], /\(status 200, fields error, info\)/);
});

test('a rejected add is looked up again before anyone places it by hand', async () => {
  const body = {error: 'Duplicate reference', info: 'Lena Vogel'};
  const lookups = (...answers) => {
    let n = 0;
    return () => {
      const answer = answers[Math.min(n++, answers.length - 1)];
      if (answer instanceof Error) throw answer;
      return answer;
    };
  };
  // Two deliveries raced: the second add is refused, the second lookup finds the order.
  const raced = await deliverPuzzle(
    order([puzzleLine()]),
    ENV,
    cloudprinterFake({
      info: lookups(json(410, null), json(200, {reference: 'shopify-9001', state: '1', state_code: 'order_state_new'})),
      add: () => json(409, body),
    }),
  );
  assert.deepEqual(raced.answer, {status: 200, body: 'Cloudprinter: already placed'});
  assert.deepEqual(cpPaths(raced.requests), ['/orders/info', '/orders/add', '/orders/info']);
  assert.deepEqual(raced.lines, [
    'orders/paid: #3001 → Cloudprinter already has shopify-9001 (found after a rejected add) (state order_state_new); not sent again',
  ]);

  // Found but dead: the dead-state wording.
  const dead = await deliverPuzzle(
    order([puzzleLine()]),
    ENV,
    cloudprinterFake({
      info: lookups(json(410, null), json(200, {reference: 'shopify-9001', state: '500', state_code: 'order_state_cancelled'})),
      add: () => json(400, body),
    }),
  );
  assert.deepEqual(dead.answer, {status: 200, body: 'Needs attention'});
  assert.ok(dead.lines[0].startsWith(NEEDS));
  assert.match(dead.lines[0], /already has shopify-9001 \(found after a rejected add\) but in state order_state_cancelled .*will not be printed; not sent again, place it by hand/);

  // Not found, unrecognised, or the second lookup failed: check the dashboard first.
  for (const [label, second] of [
    ['not found', json(410, null)],
    ['unrecognised', json(200, {})],
    ['other reference', json(200, {reference: 'shopify-1', state: '1'})],
    ['server error', json(500, null)],
    ['network', new TypeError('fetch failed')],
  ]) {
    const got = await deliverPuzzle(
      order([puzzleLine()]),
      ENV,
      cloudprinterFake({info: lookups(json(410, null), second), add: () => json(422, body)}),
    );
    assert.deepEqual(got.answer, {status: 200, body: 'Needs attention'}, label);
    assert.deepEqual(cpPaths(got.requests), ['/orders/info', '/orders/add', '/orders/info'], label);
    assert.deepEqual(got.lines, [
      `${NEEDS}Cloudprinter rejected order shopify-9001: status 422, fields error, info; check the dashboard for shopify-9001 before placing it by hand`,
    ], label);
  }

  // A refused key or a retryable add error is not looked up again.
  for (const status of [401, 403, 429, 500]) {
    const got = await deliverPuzzle(order([puzzleLine()]), ENV, cloudprinterFake({add: () => json(status, body)}));
    assert.deepEqual(cpPaths(got.requests), ['/orders/info', '/orders/add'], String(status));
  }
});

test('a puzzle SKU with no complete catalogue mapping is refused with a clear line', async () => {
  const unknown = await deliverPuzzle(order([puzzleLine(11, 'CM-MM-01-PUZZLE500')]), ENV);
  assert.deepEqual(unknown.answer, {status: 200, body: 'Needs attention'});
  assert.equal(unknown.requests.length, 0);
  assert.deepEqual(unknown.lines, [
    `${NEEDS}not sent, Line 11: no puzzle variant with SKU CM-MM-01-PUZZLE500 in data/art-product-catalog.json.`,
  ]);

  const noBase = await deliverPuzzle(order([puzzleLine()]), {CLOUDPRINTER_API_KEY: 'cp-key'});
  assert.equal(noBase.requests.length, 0);
  assert.match(noBase.lines[0], /CLOUDPRINTER_FILES_BASE/);

  // A catalogue with one puzzle not mapped (as the shipped one was for the
  // Great Wave until 9 Dec 2026) refuses that puzzle.
  const unmapped = structuredClone(ART_PRODUCT_CATALOG);
  puzzleVariantForSku(WAVE_SKU, unmapped).variant.mapping = {verified: false};
  const shipped = await deliverPuzzle(order([puzzleLine(11, WAVE_SKU)]), ENV, undefined, {
    catalog: unmapped,
  });
  assert.equal(shipped.requests.length, 0);
  assert.match(shipped.lines[0], /mapping incomplete: mapping not verified/);

  // One unmapped line holds back a whole order: nothing is sent for the
  // mapped line beside it either.
  const mixed = await deliverPuzzle(
    order([puzzleLine(11, 'CM-MM-01-PUZZLE1000'), puzzleLine(12, WAVE_SKU)]),
    ENV,
    undefined,
    {
      catalog: mappedCatalog({
        edit: (variant) => {
          if (variant.sku === WAVE_SKU) variant.mapping = {verified: false};
        },
      }),
    },
  );
  assert.equal(mixed.requests.length, 0);
  assert.match(mixed.lines[0], /Line 12 \(CM-FW-01-PUZZLE1000\): mapping incomplete/);
});

test('no key: the puzzle path logs and does nothing, and other orders are untouched', async () => {
  const {answer, requests, lines} = await deliverPuzzle(order([puzzleLine()]), {});
  assert.deepEqual(answer, {status: 200, body: 'Cloudprinter not configured'});
  assert.equal(requests.length, 0);
  assert.deepEqual(lines, [
    `${NEEDS}1 line(s) not sent, CLOUDPRINTER_API_KEY is not set in the Oxygen environment; place the order by hand (attempt 3 min after the event)`,
  ]);
  assert.equal(await handlePuzzleLines(order([caseLine, printLine]), {env: {}, attempt: '', log: {}}), null);
});

test('a Shopify test order is never sent to Cloudprinter, whatever the key', async () => {
  const testOrder = order([puzzleLine()], {test: true});
  const part = await deliverPuzzle(testOrder, ENV);
  assert.equal(part.answer, null, 'answered as if there were no puzzle part');
  assert.equal(part.requests.length, 0);
  assert.deepEqual(part.lines, [
    'orders/paid: order 9001 (#3001) is a Shopify test order, puzzle line not sent',
  ]);
  // The old sandbox switch is gone: setting it changes nothing.
  const withOldSwitch = await deliverPuzzle(testOrder, {...ENV, CLOUDPRINTER_SANDBOX: 'true'});
  assert.equal(withOldSwitch.requests.length, 0);
  // Through the whole webhook: the answer of an order with no puzzle part.
  const whole = await deliverOrder(testOrder, {...LIVE_PRODIGI, ...ENV});
  assert.deepEqual(whole.answer, {status: 200, body: 'No lines for the Prodigi API'});
  assert.equal(whole.requests.length, 0);
});

/**
 * Every Cloudprinter answer, at the lookup and at the add, and what the
 * webhook answers Shopify. 200 = acknowledged (with a NEEDS ATTENTION line
 * unless placed); 502 = Shopify retries.
 */
const STATUS_TABLE = [
  // step, status, answer, line
  ['lookup', 204, 200, /→ Cloudprinter placed/],
  ['lookup', 404, 200, /→ Cloudprinter placed/],
  ['lookup', 410, 200, /→ Cloudprinter placed/],
  ['lookup', 401, 200, /refused the API key \(status 401/],
  ['lookup', 403, 200, /refused the API key \(status 403/],
  ['lookup', 400, 200, /the order lookup of shopify-9001 failed \(status 400/],
  ['lookup', 405, 200, /the order lookup of shopify-9001 failed \(status 405/],
  ['lookup', 422, 200, /the order lookup of shopify-9001 failed \(status 422/],
  ['lookup', 429, 502, /Shopify will retry .*status 429/],
  ['lookup', 500, 502, /Shopify will retry .*status 500/],
  ['lookup', 503, 502, /Shopify will retry .*status 503/],
  ['add', 401, 200, /refused the API key \(status 401/],
  ['add', 403, 200, /refused the API key \(status 403/],
  ['add', 400, 200, /rejected order shopify-9001: status 400, fields error, info; check the dashboard for shopify-9001 before placing it by hand/],
  ['add', 404, 200, /rejected order shopify-9001: status 404/],
  ['add', 409, 200, /rejected order shopify-9001: status 409/],
  ['add', 422, 200, /rejected order shopify-9001: status 422/],
  ['add', 429, 502, /Shopify will retry .*status 429/],
  ['add', 500, 502, /Shopify will retry .*status 500/],
  ['add', 503, 502, /Shopify will retry .*status 503/],
];

test('status table: only what a retry can cure answers 502', async () => {
  const body = {error: 'Invalid zip 10115', info: 'Lena Vogel'};
  for (const [step, status, want, line] of STATUS_TABLE) {
    const fake =
      step === 'lookup'
        ? cloudprinterFake({info: () => json(status, status === 204 ? undefined : body)})
        : cloudprinterFake({add: () => json(status, body)});
    const got = await deliverPuzzle(order([puzzleLine()]), ENV, fake);
    const label = `${step} ${status}`;
    assert.equal(got.answer.status, want, label);
    assert.match(got.lines.at(-1), line, label);
    if (!/placed/.test(String(line))) assert.ok(got.lines.at(-1).startsWith(NEEDS), label);
    for (const l of got.lines) assert.equal(hasCustomerData(l), false, l);
  }
  // A network error and a timeout are retryable too.
  const network = await deliverPuzzle(order([puzzleLine()]), ENV, () => {
    throw new TypeError('fetch failed');
  });
  assert.equal(network.answer.status, 502);
  assert.match(network.lines[0], /TypeError: fetch failed/);
});

test('a request that outlives the deadline answers 502 so Shopify retries', async () => {
  const realFetch = globalThis.fetch;
  // AbortSignal.timeout's timer does not keep Node's event loop alive, and a
  // real request's socket would; hold the loop open the same way, or Node can
  // end the test before the deadline fires (it did on CI, as in
  // prodigiClient.node-test.mjs).
  globalThis.fetch = (url, init) =>
    new Promise((_, reject) => {
      const socket = setTimeout(() => {}, 10_000);
      init.signal.addEventListener('abort', () => {
        clearTimeout(socket);
        reject(init.signal.reason);
      });
    });
  const lines = [];
  try {
    const answer = await handlePuzzleLines(order([puzzleLine()]), {
      env: ENV,
      attempt: 'attempt 3 min after the event',
      log: {error: (l) => lines.push(l), warn: (l) => lines.push(l)},
      config: CONFIG,
      deadlineMs: 20,
    });
    assert.deepEqual(answer, {status: 502, body: 'Cloudprinter error'});
    assert.match(lines[0], /status 504/);
  } finally {
    globalThis.fetch = realFetch;
  }
});

/* ---------- mixed carts through the whole webhook handler ---------- */

const LIVE_PRODIGI = {
  SKY_SIGNING_SECRET: 'test-secret-at-least-32-characters-long!!',
  PRODIGI_API_KEY: 'key',
  PRODIGI_API_BASE: PRODIGI_LIVE_BASE,
};

async function deliverOrder(paidOrder, env, answer = cloudprinterFake(), puzzleConfig = CONFIG) {
  const lines = [];
  const {result, requests} = await withFetch(answer, () =>
    handlePaidOrder(paidOrder, {
      env,
      triggeredAt: TRIGGERED_AT,
      now: NOW,
      log: {error: (l) => lines.push(l), warn: (l) => lines.push(l)},
      puzzleConfig,
    }),
  );
  return {answer: result, requests, lines};
}

test('mixed cart: the phone case goes to Prodigi and the puzzle to Cloudprinter', async () => {
  const {answer, requests, lines} = await deliverOrder(
    order([caseLine, puzzleLine(), printLine]),
    {...LIVE_PRODIGI, ...ENV},
  );
  assert.deepEqual(answer, {status: 200, body: 'Created; Cloudprinter: placed'});
  const prodigi = requests.find((r) => r.url.startsWith(PRODIGI_LIVE_BASE));
  assert.deepEqual(prodigi.body.items.map((i) => i.merchantReference), ['line:12']);
  const add = requests.find((r) => r.url.endsWith('/orders/add'));
  assert.deepEqual(add.body.items.map((i) => i.reference), ['line-11']);
  assert.equal(lines.length, 2);
});

test('mixed cart: Prodigi placed, puzzle retried; the retry places only the puzzle', async () => {
  // First delivery: Cloudprinter is down, so Shopify must retry.
  const first = await deliverOrder(
    order([caseLine, puzzleLine()]),
    {...LIVE_PRODIGI, ...ENV},
    cloudprinterFake({add: () => json(500)}),
  );
  assert.deepEqual(first.answer, {status: 502, body: 'Created; Cloudprinter error'});
  // The retry: Prodigi already has it (its idempotency key), Cloudprinter places.
  const retry = await deliverOrder(
    order([caseLine, puzzleLine()]),
    {...LIVE_PRODIGI, ...ENV},
    cloudprinterFake({prodigi: () => json(200, {outcome: 'AlreadyExists', order: {id: 'ord_1'}})}),
  );
  assert.deepEqual(retry.answer, {status: 200, body: 'AlreadyExists; Cloudprinter: placed'});
  assert.deepEqual(cpPaths(retry.requests), ['/orders/info', '/orders/add']);

  // A refused Cloudprinter key never makes the Prodigi order fail for good.
  const deadKey = await deliverOrder(
    order([caseLine, puzzleLine()]),
    {...LIVE_PRODIGI, ...ENV},
    cloudprinterFake({info: () => json(401, {status: []})}),
  );
  assert.deepEqual(deadKey.answer, {status: 200, body: 'Created; Needs attention'});
  assert.ok(deadKey.lines.some((l) => l.startsWith(NEEDS) && /refused the API key/.test(l)));

  // Prodigi unconfigured (500) while the puzzle was placed: the retry finds
  // the Cloudprinter order and does not place it twice.
  const prodigiOff = await deliverOrder(order([caseLine, puzzleLine()]), {
    SKY_SIGNING_SECRET: LIVE_PRODIGI.SKY_SIGNING_SECRET,
    PRODIGI_API_BASE: PRODIGI_LIVE_BASE,
    ...ENV,
  });
  assert.deepEqual(prodigiOff.answer, {status: 500, body: 'Not configured; Cloudprinter: placed'});
});

test('an unexpected error in the puzzle part degrades to a NEEDS ATTENTION line', async () => {
  const broken = {
    get products() {
      throw new Error('catalogue exploded');
    },
  };
  const {answer, requests, lines} = await deliverOrder(
    order([caseLine, puzzleLine()]),
    {...LIVE_PRODIGI, ...ENV},
    cloudprinterFake(),
    {catalog: broken},
  );
  assert.deepEqual(answer, {status: 200, body: 'Created; Needs attention'});
  assert.ok(requests.some((r) => r.url.startsWith(PRODIGI_LIVE_BASE)), 'Prodigi still placed');
  assert.deepEqual(cpPaths(requests), []);
  assert.ok(
    lines.includes(`${NEEDS}not sent, the order could not be built: Error: catalogue exploded`),
    lines.join('\n'),
  );
});

test('without a Cloudprinter key every non-puzzle order gets the same answer as before', async () => {
  for (const env of [LIVE_PRODIGI, {}]) {
    const plain = await deliverOrder(order([printLine]), env);
    assert.deepEqual(plain.answer, {status: 200, body: 'No lines for the Prodigi API'});
    assert.deepEqual(plain.lines, []);
  }
  const caseOnly = await deliverOrder(order([caseLine]), LIVE_PRODIGI);
  assert.deepEqual(caseOnly.answer, {status: 200, body: 'Created'});
  assert.deepEqual(caseOnly.lines, ['orders/paid: #3001 → Prodigi Created ord_1']);

  // A puzzle-only order with no key: logged, acknowledged, nothing sent.
  const puzzleOnly = await deliverOrder(order([puzzleLine()]), LIVE_PRODIGI);
  assert.deepEqual(puzzleOnly.answer, {status: 200, body: 'Cloudprinter not configured'});
  assert.equal(puzzleOnly.requests.length, 0);
  assert.ok(puzzleOnly.lines[0].startsWith(NEEDS));
});

/* ---------- operator scripts ---------- */

const script = (name) =>
  new URL(`./${name}`, import.meta.url).pathname.replace(/^\/(\w:)/, '$1');

test('cloudprinter-quotes.mjs is dry by default: 27 EU requests printed, key redacted, nothing sent', () => {
  const out = execFileSync(
    process.execPath,
    [script('cloudprinter-quotes.mjs'), '--product', 'puzzle_test_1000'],
    {encoding: 'utf8', env: {...process.env, CLOUDPRINTER_API_KEY: 'cp-secret-key'}},
  );
  const bodies = out
    .split(/\r?\n/)
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line));
  assert.equal(bodies.length, 27);
  assert.equal(new Set(bodies.map((b) => b.country)).size, 27);
  assert.ok(bodies.every((b) => b.apikey === '<CLOUDPRINTER_API_KEY>' && b.items[0].product === 'puzzle_test_1000'));
  assert.ok(bodies.every((b) => JSON.stringify(b.items[0].options) === JSON.stringify(OPTIONS)));
  assert.match(out, /^DRY RUN: 27 POST https:\/\/api\.cloudprinter\.com\/cloudcore\/1\.0\/prices\/lookup/);
  assert.doesNotMatch(out, /cp-secret-key/);
});

test('cloudprinter-sandbox-order.mjs: loud, dry by default, the webhook\'s own builder', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'cp-sandbox-'));
  const mapping = path.join(dir, 'mapping.json');
  writeFileSync(
    mapping,
    JSON.stringify({
      products: {
        'irises-jigsaw-puzzle': {
          boxFile: {path: 'puzzle/irises-box.pdf', md5: MD5_B},
          printFile: {path: 'puzzle/irises.pdf', md5: MD5_A},
        },
      },
    }),
  );
  const run = (args, env = {}) =>
    spawnSync(process.execPath, [script('cloudprinter-sandbox-order.mjs'), '--env-dir', dir, ...args], {
      encoding: 'utf8',
      env: {...process.env, CLOUDPRINTER_API_KEY: '', CLOUDPRINTER_FILES_BASE: '', ...env},
    });

  // A SKU the shipped catalogue cannot serve (no such puzzle): refused
  // with the webhook's reason. Every puzzle in it is mapped since the
  // Great Wave's mapping of 2026-12-09.
  const refused = run(['--sku', 'CM-MM-01-PUZZLE500']);
  assert.equal(refused.status, 2);
  assert.match(refused.stdout, /MUST be set to\s+#\s+#\s+SANDBOX/);
  assert.match(
    refused.stderr,
    /The webhook would refuse this order: .*no puzzle variant with SKU CM-MM-01-PUZZLE500/,
  );
  // The Great Wave, mapped: its dry run prints the order with its hosted
  // print file and the order's own box file.
  const wave = run(['--sku', WAVE_SKU]);
  assert.equal(wave.status, 0, wave.stderr);
  const waveBody = JSON.parse(
    wave.stdout.slice(wave.stdout.indexOf('{'), wave.stdout.lastIndexOf('}') + 1),
  );
  assert.deepEqual(
    waveBody.items[0].files.map((file) => [file.type, file.url]),
    [
      ['product', `${SHOPIFY_FILES}the-great-wave-off-kanagawa-puzzle-1000.pdf`],
      ['box', `https://shopclaramendes.com/api/puzzle-box/${WAVE_SKU}/${waveBody.reference}.pdf`],
    ],
  );

  // The catalogue as shipped, the default SKU (Irises, mapped with its box
  // template on 2026-12-09): the dry run prints the order with its hosted
  // print file and the order's own box file, no files base needed.
  const shipped = run([]);
  assert.equal(shipped.status, 0, shipped.stderr);
  assert.match(shipped.stdout, /DRY RUN: POST https:\/\/api\.cloudprinter\.com\/cloudcore\/1\.0\/orders\/add/);
  const shippedBody = JSON.parse(
    shipped.stdout.slice(shipped.stdout.indexOf('{'), shipped.stdout.lastIndexOf('}') + 1),
  );
  assert.match(shippedBody.reference, /^sandbox-\d+$/);
  assert.deepEqual(
    shippedBody.items[0].files.map((file) => [file.type, file.url]),
    [
      ['product', `${SHOPIFY_FILES}irises-puzzle-1000.pdf`],
      ['box', `https://shopclaramendes.com/api/puzzle-box/CM-MM-01-PUZZLE1000/${shippedBody.reference}.pdf`],
    ],
  );
  assert.equal(
    shippedBody.items[0].files[1].md5sum,
    boxOrderFileMd5(
      puzzleVariantForSku('CM-MM-01-PUZZLE1000').variant.mapping.boxFile.orderBlock,
      shippedBody.reference,
    ).md5,
  );

  // A mapping file without the local copy of its box template: refused the same way.
  const noDir = run(['--mapping', mapping], {CLOUDPRINTER_FILES_BASE: 'https://files.example.net/print'});
  assert.equal(noDir.status, 2);
  assert.match(noDir.stderr, /the box file has no order block/);
  const emptyDir = run(['--mapping', mapping, '--print-dir', dir], {CLOUDPRINTER_FILES_BASE: 'https://files.example.net/print'});
  assert.equal(emptyDir.status, 2);
  assert.match(emptyDir.stderr, /The mapping file cannot be used: no local copy of the box file at .*irises-box\.pdf/);

  // With a mapping and the local box template: the order is printed, the
  // access key redacted, nothing sent. The box file is the order's own,
  // with the sandbox reference in its address and in its md5.
  writeFileSync(path.join(dir, 'irises-box.pdf'), BOX_TEMPLATE);
  const withDir = ['--mapping', mapping, '--print-dir', dir];
  const dry = run(withDir, {
    CLOUDPRINTER_API_KEY: 'cp-secret-key',
    CLOUDPRINTER_FILES_BASE: 'https://files.example.net/print?key=secret',
  });
  assert.equal(dry.status, 0, dry.stderr);
  assert.match(dry.stdout, /DRY RUN: POST https:\/\/api\.cloudprinter\.com\/cloudcore\/1\.0\/orders\/add/);
  const json = dry.stdout.slice(dry.stdout.indexOf('{'), dry.stdout.lastIndexOf('}') + 1);
  const body = JSON.parse(json);
  assert.match(body.reference, /^sandbox-\d+$/);
  assert.equal(body.apikey, '<CLOUDPRINTER_API_KEY>');
  assert.deepEqual(body.items[0].options, OPTIONS);
  assert.equal(body.items[0].product, 'puzzle_680x480_mm_1000_pieces');
  assert.equal(body.items[0].files[0].url, 'https://files.example.net/print/puzzle/irises.pdf?<redacted>');
  assert.deepEqual(body.items[0].files[1], orderBoxFile('CM-MM-01-PUZZLE1000', body.reference));
  assert.match(dry.stdout, /--run fetches https:\/\/shopclaramendes\.com\/api\/puzzle-box\/CM-MM-01-PUZZLE1000\/sandbox-\d+\.pdf first and sends nothing unless its md5 is [0-9a-f]{32}\./);
  assert.doesNotMatch(dry.stdout, /cp-secret-key|key=secret/);
  // Another deployment of the storefront can serve the box file.
  const preview = run([...withDir, '--box-origin', 'https://preview.example.dev/'], {
    CLOUDPRINTER_FILES_BASE: 'https://files.example.net/print',
  });
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stdout, /"url": "https:\/\/preview\.example\.dev\/api\/puzzle-box\/CM-MM-01-PUZZLE1000\/sandbox-\d+\.pdf"/);

  // A mapping without the box file: refused before anything is printed or sent.
  const noBox = path.join(dir, 'no-box.json');
  writeFileSync(
    noBox,
    JSON.stringify({
      boxFile: 'none-needed',
      products: {'irises-jigsaw-puzzle': {printFile: {path: 'puzzle/irises.pdf', md5: MD5_A}}},
    }),
  );
  const refusedBox = run(['--mapping', noBox], {CLOUDPRINTER_FILES_BASE: 'https://files.example.net/print'});
  assert.equal(refusedBox.status, 2);
  assert.match(refusedBox.stderr, /needs its own box file/);

  // --run without a key: refused before anything is sent.
  const noKey = run([...withDir, '--run'], {
    CLOUDPRINTER_FILES_BASE: 'https://files.example.net/print',
  });
  assert.equal(noKey.status, 2);
  assert.match(noKey.stderr, /CLOUDPRINTER_API_KEY is not set/);

  // --run with a shell key that differs from the key file: stopped before any
  // request, the two sources named, neither value printed.
  writeFileSync(path.join(dir, '.env.cloudprinter.local'), 'CLOUDPRINTER_API_KEY=file-sandbox-key\n');
  const clash = run([...withDir, '--run'], {
    CLOUDPRINTER_API_KEY: 'shell-live-key',
    CLOUDPRINTER_FILES_BASE: 'https://files.example.net/print',
  });
  assert.equal(clash.status, 2);
  assert.match(clash.stderr, /\.env\.cloudprinter\.local and CLOUDPRINTER_API_KEY in the shell environment differ\. Nothing was sent/);
  assert.doesNotMatch(clash.stdout + clash.stderr, /file-sandbox-key|shell-live-key|Sending/);
});

test('sandbox script: the key file wins; a different shell key stops the run', () => {
  const file = {CLOUDPRINTER_API_KEY: 'sandbox-key'};
  assert.deepEqual(sandboxApiKey({fileEnv: file, shellEnv: {}}), {key: 'sandbox-key', source: '.env.cloudprinter.local'});
  assert.deepEqual(sandboxApiKey({fileEnv: file, shellEnv: {CLOUDPRINTER_API_KEY: ' sandbox-key '}}), {
    key: 'sandbox-key',
    source: '.env.cloudprinter.local',
  });
  const clash = sandboxApiKey({fileEnv: file, shellEnv: {CLOUDPRINTER_API_KEY: 'live-key'}});
  assert.match(clash.error, /in \.env\.cloudprinter\.local and CLOUDPRINTER_API_KEY in the shell environment differ/);
  assert.doesNotMatch(clash.error, /sandbox-key|live-key/);
  assert.equal(clash.key, undefined);
  const shellOnly = sandboxApiKey({fileEnv: {}, shellEnv: {CLOUDPRINTER_API_KEY: 'live-key'}});
  assert.match(shellOnly.error, /only in the shell environment/);
  assert.equal(shellOnly.key, undefined);
  assert.match(sandboxApiKey({}).error, /CLOUDPRINTER_API_KEY is not set/);
});

test('sandbox script: a new order is read again until it is 501 or time is up', () => {
  // Seen 8 Dec 2026: state 5 at once, 501 about 40 seconds after the add.
  const fresh = {reference: 'sandbox-1', state: 5, state_code: 'order_state_verify'};
  assert.equal(sandboxKeepWaiting(fresh, {elapsedMs: 0}), true);
  assert.equal(sandboxKeepWaiting(null, {elapsedMs: 0}), true, 'not found yet');
  assert.equal(sandboxKeepWaiting({state: 32, state_code: 'order_state_rendered'}, {elapsedMs: 40_000}), true);
  // Done: no more reads.
  assert.equal(sandboxKeepWaiting({state: 501, state_code: 'order_state_sandbox_done'}, {elapsedMs: 40_000}), false);
  // Time is up: the verdict (the loud warning) follows.
  assert.equal(sandboxKeepWaiting(fresh, {elapsedMs: SANDBOX_WAIT_MS}), false);
  assert.equal(sandboxKeepWaiting(fresh, {elapsedMs: SANDBOX_WAIT_MS - SANDBOX_POLL_MS + 1}), false);
  assert.equal(sandboxKeepWaiting(fresh, {elapsedMs: SANDBOX_WAIT_MS - SANDBOX_POLL_MS}), true);
  assert.ok(SANDBOX_WAIT_MS >= 120_000, 'longer than the 40 seconds seen');
  assert.match(sandboxOrderVerdict(fresh, 'sandbox-1').warning, /the script waited for it/);
});

test('sandbox script: a refused add shows what Cloudprinter said', () => {
  // The answer of 8 Dec 2026 to an order without the box file.
  const body = {
    error: {
      type: 'item_files_missing',
      info: "The files for item 'line-1' are incorrect. Required: product and box. Provided: product.",
      errors: ['Cannot register item, reference: line-1'],
    },
  };
  assert.match(sandboxRefusalText(body), /Required: product and box\. Provided: product\./);
  assert.equal(sandboxRefusalText('plain text'), 'plain text');
  assert.equal(sandboxRefusalText(null), '');
  assert.equal(sandboxRefusalText(undefined), '');
  assert.ok(sandboxRefusalText('x'.repeat(5000)).length <= 1501);
});

test('sandbox script: only state 501 is a sandbox order; anything else is a loud failure', () => {
  assert.deepEqual(sandboxOrderVerdict({reference: 'sandbox-1', state: '501', state_code: 'x'}, 'sandbox-1'), {
    sandbox: true,
    exitCode: 0,
    warning: null,
  });
  assert.equal(sandboxOrderVerdict({state: 501}, 'sandbox-1').sandbox, true);
  for (const info of [
    {state: '1', state_code: 'order_state_new'},
    {state: '500'},
    {state_code: 'order_state_sandbox'},
    {},
    null,
    [],
  ]) {
    const verdict = sandboxOrderVerdict(info, 'sandbox-1');
    const label = JSON.stringify(info);
    assert.equal(verdict.sandbox, false, label);
    assert.notEqual(verdict.exitCode, 0, label);
    assert.match(verdict.warning, /NOT A SANDBOX ORDER/, label);
    assert.match(verdict.warning, /PRINTED, SHIPPED AND CHARGED/, label);
    assert.match(verdict.warning, /CANCEL sandbox-1 in the Cloudprinter dashboard NOW/, label);
    assert.ok(verdict.warning.split('\n').length > 3, label);
  }
  assert.match(sandboxOrderVerdict({state: '1', state_code: 'order_state_new'}, 'sandbox-1').warning, /state 1 \(order_state_new\)/);
});
