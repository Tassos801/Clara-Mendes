import assert from 'node:assert/strict';
import test from 'node:test';

import {
  addOrderBody,
  CLOUDPRINTER_API_BASE,
  createCloudprinterClient,
  quoteBody,
  summarizeCloudprinterError,
} from '../app/lib/cloudprinter.server.ts';
import {PRODIGI_LIVE_BASE} from '../app/lib/prodigi.server.ts';
import {
  buildCloudprinterOrderFromShopify,
  cloudprinterReference,
  orderHasPuzzleLines,
  printFileUrl,
} from '../app/lib/puzzle/fulfilment.ts';
import {handlePuzzleLines} from '../app/lib/puzzle/paidOrder.server.ts';
import {
  parsePuzzleSku,
  PUZZLE_PRINT_FILES,
  PUZZLE_PRODUCTS,
} from '../app/lib/puzzle/printFiles.ts';
import {handlePaidOrder} from '../app/lib/sky/paidOrder.server.ts';

const MD5_A = '0123456789abcdef0123456789abcdef';
const MD5_B = 'fedcba9876543210fedcba9876543210';
const CONFIG = {
  products: {
    1000: {
      product: 'puzzle_test_1000',
      options: [],
      shippingLevel: 'cp_ground',
      title: 'Jigsaw puzzle 1000 pieces',
    },
  },
  files: {
    'CM-IRISES': [{type: 'product', file: 'puzzle/irises-1000.pdf', md5: MD5_A}],
    'CM-WAVE': [
      {type: 'product', file: 'https://files.example.net/wave.pdf', md5: MD5_A},
      {type: 'cover', file: 'puzzle/wave-box.pdf', md5: MD5_B},
    ],
  },
};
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

const puzzleLine = (id = 11, sku = 'CM-IRISES-PUZZLE1000', quantity = 1) => ({
  id,
  sku,
  quantity,
  properties: [],
});
const caseLine = {id: 12, sku: 'CM-MG-02-TC-IPHONE-16-PRO', quantity: 1, properties: []};
const printLine = {id: 13, sku: 'CM-PRINT-8X10', quantity: 1, properties: []};

const json = (status, body) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: {'Content-Type': 'application/json'},
  });

/** Default fake: no existing order, order placed. */
function cloudprinterFake({info = () => json(410, null), add = () => json(201, {order: 'shopify-9001'})} = {}) {
  return (url) => {
    if (url.endsWith('/orders/info')) return info();
    if (url.endsWith('/orders/add')) return add();
    if (url.startsWith(PRODIGI_LIVE_BASE)) return json(200, {outcome: 'Created', order: {id: 'ord_1'}});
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

const hasCustomerData = (line) =>
  /Lena|Vogel|Haupt|Berlin|10115|example\.com|1234567|cp-key/.test(line);

/* ---------- SKU routing ---------- */

test('puzzle SKUs are recognised by their -PUZZLE<pieces> ending only', () => {
  assert.deepEqual(parsePuzzleSku('CM-IRISES-PUZZLE1000'), {artworkId: 'CM-IRISES', pieces: 1000});
  assert.deepEqual(parsePuzzleSku(' cm-wave-puzzle500 '), {artworkId: 'CM-WAVE', pieces: 500});
  for (const sku of ['CM-IRISES-PUZZLE', 'PUZZLE1000', '-PUZZLE1000', 'CM-PUZZLE1000-BOX', 'CM-PRINT-8X10', '', null, undefined]) {
    assert.equal(parsePuzzleSku(sku), null, String(sku));
  }
  assert.equal(orderHasPuzzleLines(order([puzzleLine()])), true);
  assert.equal(orderHasPuzzleLines(order([caseLine, printLine])), false);
});

test('the shipped data module is empty, so nothing can be sent before it is filled in', () => {
  assert.equal(PUZZLE_PRODUCTS[1000].product, null);
  assert.deepEqual(Object.keys(PUZZLE_PRINT_FILES), []);
});

/* ---------- request payloads ---------- */

test('order payload: reference, support email, delivery address and file URLs', () => {
  const build = buildCloudprinterOrderFromShopify(
    order([puzzleLine(11), puzzleLine(14, 'CM-WAVE-PUZZLE1000', 2), caseLine]),
    {supportEmail: 'hello@shop.test', filesBase: FILES_BASE, config: CONFIG},
  );
  assert.equal(build.kind, 'order');
  assert.deepEqual(build.order, {
    reference: 'shopify-9001',
    email: 'hello@shop.test',
    addresses: [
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
    ],
    items: [
      {
        reference: 'line-11',
        product: 'puzzle_test_1000',
        count: '1',
        shipping_level: 'cp_ground',
        title: 'Jigsaw puzzle 1000 pieces',
        files: [
          {type: 'product', url: 'https://files.example.net/print/puzzle/irises-1000.pdf?key=abc', md5sum: MD5_A},
        ],
      },
      {
        reference: 'line-14',
        product: 'puzzle_test_1000',
        count: '2',
        shipping_level: 'cp_ground',
        title: 'Jigsaw puzzle 1000 pieces',
        files: [
          {type: 'product', url: 'https://files.example.net/wave.pdf', md5sum: MD5_A},
          {type: 'cover', url: 'https://files.example.net/print/puzzle/wave-box.pdf?key=abc', md5sum: MD5_B},
        ],
      },
    ],
  });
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
  // State is only for the US and Canada.
  assert.equal('state' in build({}).order.addresses[0], false);
  const us = build({shipping_address: {...order([]).shipping_address, country_code: 'us', province_code: 'NY'}});
  assert.equal(us.order.addresses[0].state, 'NY');
  assert.equal(us.order.addresses[0].country, 'US');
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

test('client: posts JSON with the key in the body to the documented endpoints', async () => {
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
  assert.deepEqual(requests.map((r) => r.url.replace(CLOUDPRINTER_API_BASE, '')), ['/orders/info', '/orders/add']);
  assert.equal(requests[1].body.reference, cloudprinterReference({id: 9001}));
  assert.equal(requests[1].body.apikey, 'cp-key');
  assert.deepEqual(lines, ['orders/paid: #3001 → Cloudprinter placed shopify-9001 (1 item(s))']);
});

test('idempotency: a second delivery finds the order and does not place it again', async () => {
  const {answer, requests, lines} = await deliverPuzzle(
    order([puzzleLine()]),
    ENV,
    cloudprinterFake({info: () => json(200, {reference: 'shopify-9001', state: '1', state_code: 'order_state_new'})}),
  );
  assert.deepEqual(answer, {status: 200, body: 'Cloudprinter: already placed'});
  assert.equal(requests.length, 1);
  assert.match(lines[0], /already has shopify-9001 \(state order_state_new\); not sent again/);
  // 204 is also "not found" for this API.
  const fresh = await deliverPuzzle(order([puzzleLine()]), ENV, cloudprinterFake({info: () => json(204)}));
  assert.equal(fresh.requests.length, 2);
});

test('a missing file entry or product refuses the order with a clear line', async () => {
  const missingFile = await deliverPuzzle(order([puzzleLine(11, 'CM-NIGHT-CAFE-PUZZLE1000')]), ENV);
  assert.deepEqual(missingFile.answer, {status: 200, body: 'Needs attention'});
  assert.equal(missingFile.requests.length, 0);
  assert.deepEqual(missingFile.lines, [
    `${NEEDS}not sent, Line 11: no print file entry for artwork CM-NIGHT-CAFE (app/lib/puzzle/printFiles.ts).`,
  ]);

  const missingProduct = await deliverPuzzle(order([puzzleLine(11, 'CM-IRISES-PUZZLE500')]), ENV);
  assert.equal(missingProduct.requests.length, 0);
  assert.match(missingProduct.lines[0], /no Cloudprinter product for 500-piece puzzles/);

  const noBase = await deliverPuzzle(order([puzzleLine()]), {CLOUDPRINTER_API_KEY: 'cp-key'});
  assert.equal(noBase.requests.length, 0);
  assert.match(noBase.lines[0], /CLOUDPRINTER_FILES_BASE/);

  const badMd5 = await deliverPuzzle(order([puzzleLine()]), ENV, undefined, {
    ...CONFIG,
    files: {'CM-IRISES': [{type: 'product', file: 'x.pdf', md5: 'nope'}]},
  });
  assert.match(badMd5.lines[0], /has no valid md5/);
  // The shipped (empty) data module refuses too.
  const shipped = await deliverPuzzle(order([puzzleLine()]), ENV, undefined, {
    products: PUZZLE_PRODUCTS,
    files: PUZZLE_PRINT_FILES,
  });
  assert.equal(shipped.requests.length, 0);
  assert.match(shipped.lines[0], /no Cloudprinter product for 1000-piece puzzles/);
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

test('Shopify test orders reach a sandbox key only', async () => {
  const live = await deliverPuzzle(order([puzzleLine()], {test: true}), ENV);
  assert.deepEqual(live.answer, {status: 200, body: 'Test order: puzzle not sent'});
  assert.equal(live.requests.length, 0);
  assert.doesNotMatch(live.lines[0], /NEEDS ATTENTION/);

  const sandbox = await deliverPuzzle(order([puzzleLine()], {test: true}), {...ENV, CLOUDPRINTER_SANDBOX: 'true'});
  assert.equal(sandbox.answer.status, 200);
  assert.equal(sandbox.requests.length, 2);
  assert.match(sandbox.lines[0], /→ Cloudprinter sandbox placed/);
});

test('failures: rejected orders are acknowledged, retryable ones answer 502, logs carry no customer data', async () => {
  const rejected = await deliverPuzzle(
    order([puzzleLine()]),
    ENV,
    cloudprinterFake({add: () => json(400, {error: 'Invalid zip 10115', info: 'Lena Vogel'})}),
  );
  assert.deepEqual(rejected.answer, {status: 200, body: 'Needs attention'});
  assert.deepEqual(rejected.lines, [
    `${NEEDS}Cloudprinter rejected order shopify-9001: status 400, fields error, info`,
  ]);

  const outage = await deliverPuzzle(order([puzzleLine()]), ENV, cloudprinterFake({add: () => json(503)}));
  assert.deepEqual(outage.answer, {status: 502, body: 'Cloudprinter error'});
  assert.equal(outage.lines[0], `${NEEDS}not sent, Shopify will retry (attempt 3 min after the event): status 503`);

  const badKey = await deliverPuzzle(order([puzzleLine()]), ENV, cloudprinterFake({info: () => json(401, {status: []})}));
  assert.equal(badKey.answer.status, 502);
  assert.equal(badKey.requests.length, 1);

  const network = await deliverPuzzle(order([puzzleLine()]), ENV, () => {
    throw new TypeError('fetch failed');
  });
  assert.equal(network.answer.status, 502);
  assert.match(network.lines[0], /TypeError: fetch failed/);

  for (const line of [...rejected.lines, ...outage.lines, ...badKey.lines, ...network.lines]) {
    assert.equal(hasCustomerData(line), false, line);
  }
});

test('a request that outlives the deadline answers 502 so Shopify retries', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (url, init) =>
    new Promise((_, reject) => {
      init.signal.addEventListener('abort', () => reject(init.signal.reason));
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

test('mixed cart: either part failing in a retryable way makes Shopify retry', async () => {
  const cpDown = await deliverOrder(
    order([caseLine, puzzleLine()]),
    {...LIVE_PRODIGI, ...ENV},
    cloudprinterFake({add: () => json(500)}),
  );
  assert.deepEqual(cpDown.answer, {status: 502, body: 'Created; Cloudprinter error'});

  // Prodigi unconfigured (500) while the puzzle was placed: the retry finds
  // the Cloudprinter order and does not place it twice.
  const prodigiOff = await deliverOrder(order([caseLine, puzzleLine()]), {
    SKY_SIGNING_SECRET: LIVE_PRODIGI.SKY_SIGNING_SECRET,
    PRODIGI_API_BASE: PRODIGI_LIVE_BASE,
    ...ENV,
  });
  assert.deepEqual(prodigiOff.answer, {status: 500, body: 'Not configured; Cloudprinter: placed'});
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

/* ---------- quotes helper script ---------- */

test('cloudprinter-quotes.mjs is dry by default: 27 EU requests printed, key redacted, nothing sent', async () => {
  const {execFileSync} = await import('node:child_process');
  const out = execFileSync(
    process.execPath,
    [new URL('./cloudprinter-quotes.mjs', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), '--product', 'puzzle_test_1000'],
    {encoding: 'utf8', env: {...process.env, CLOUDPRINTER_API_KEY: 'cp-secret-key'}},
  );
  const bodies = out
    .split(/\r?\n/)
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line));
  assert.equal(bodies.length, 27);
  assert.equal(new Set(bodies.map((b) => b.country)).size, 27);
  assert.ok(bodies.every((b) => b.apikey === '<CLOUDPRINTER_API_KEY>' && b.items[0].product === 'puzzle_test_1000'));
  assert.match(out, /^DRY RUN: 27 POST https:\/\/api\.cloudprinter\.com\/cloudcore\/1\.0\/prices\/lookup/);
  assert.doesNotMatch(out, /cp-secret-key/);
});
