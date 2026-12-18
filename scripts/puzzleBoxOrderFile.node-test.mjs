import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';

import {ART_PRODUCT_CATALOG} from '../app/lib/artProductCatalog.ts';
import {
  BARCODE_MODULE_MM,
  BARCODE_QUIET_MODULES,
  BOX_ORDER_FILE_ROUTE,
  boxOrderBlock,
  boxOrderBlockIssues,
  boxOrderFileBytes,
  boxOrderFileLength,
  boxOrderFileMd5,
  boxOrderFileReference,
  boxOrderFileUrl,
  code128Bars,
  code128Values,
  md5Hex,
  readBoxOrderTemplate,
} from '../app/lib/puzzle/boxOrderFile.ts';
import {puzzleBoxFileResponse} from '../app/lib/puzzle/boxOrderRoute.server.ts';
import {
  BOX_ORDER_BLOCK,
  BOX_TEMPLATE,
  BOX_ZONE,
  boxTemplatePdf,
} from './lib/puzzle-box-fixture.mjs';

/**
 * The box file of one puzzle order. Cloudprinter prints nothing of its own
 * on the box (its written answer of 8 Dec 2026): the marketer's address and
 * a barcode of the order reference must be in our file. The address is
 * drawn on every sheet; the barcode is put in the sheet's order block for
 * each order, without moving a byte of the rest. The sheets themselves are
 * also proved outside this repo when they are built: an order file is
 * rendered and its barcode read back by a barcode reader.
 */

const MM = 72 / 25.4;
const nodeMd5 = (...parts) => {
  const hash = createHash('md5');
  for (const part of parts) hash.update(part);
  return hash.digest('hex');
};
const bytes = (buffer) => new Uint8Array(buffer);
const text = (array) => Buffer.from(array).toString('latin1');

test('Code 128 set B: the start symbol, the values and the check symbol', () => {
  // Start B is 104; a character's value is its ASCII code less 32; the
  // check symbol is the weighted sum modulo 103.
  assert.deepEqual(code128Values('PJJ123C'), [104, 48, 42, 42, 17, 18, 19, 35, 55]);
  assert.deepEqual(code128Values('A'), [104, 33, (104 + 33) % 103]);
  assert.deepEqual(code128Values('shopify-1').slice(0, 2), [104, 's'.charCodeAt(0) - 32]);
  // Outside the set: no barcode.
  assert.equal(code128Values('caf\u00e9'), null);
  assert.equal(code128Values('a\nb'), null);
  assert.equal(code128Bars(''), null);
});

test('the bars: 11 modules a symbol and 13 for the stop, every character its own pattern', () => {
  const seen = new Set();
  for (let code = 32; code <= 126; code++) {
    const {bars, modules} = code128Bars(String.fromCharCode(code));
    // Start, the character, the check symbol: three bars each; the stop: four.
    assert.equal(modules, 3 * 11 + 13);
    assert.equal(bars.length, 3 * 3 + 4);
    // Start B is 2 1 1 2 1 4: bars at 0, 3 and 6.
    assert.deepEqual(bars.slice(0, 3), [[0, 2], [3, 1], [6, 1]]);
    // The stop is 2 3 3 1 1 1 2: its last bar ends the symbol.
    assert.deepEqual(bars.at(-1), [modules - 2, 2]);
    for (const [start, width] of bars) {
      assert.ok(width >= 1 && width <= 4);
      assert.ok(start + width <= modules);
    }
    seen.add(JSON.stringify(bars.slice(3, 6)));
  }
  assert.equal(seen.size, 95);
  const reference = 'shopify-6812345678901';
  assert.equal(code128Bars(reference).modules, (reference.length + 2) * 11 + 13);
});

test('md5 is the standard md5, whole or in parts', () => {
  assert.equal(md5Hex(new Uint8Array()), 'd41d8cd98f00b204e9800998ecf8427e');
  assert.equal(md5Hex(bytes(Buffer.from('abc'))), '900150983cd24fb0d6963f7d28e17f72');
  const data = Buffer.alloc(5000);
  for (let i = 0; i < data.length; i++) data[i] = (i * 7919 + 13) & 0xff;
  for (const size of [1, 55, 56, 57, 63, 64, 65, 119, 120, 128, 1000, 5000])
    assert.equal(md5Hex(bytes(data.subarray(0, size))), nodeMd5(data.subarray(0, size)), String(size));
  for (const cut of [0, 1, 63, 64, 65, 2500, 4999, 5000])
    assert.equal(
      md5Hex(bytes(data.subarray(0, cut)), bytes(data.subarray(cut))),
      nodeMd5(data),
      String(cut),
    );
});

test('a box template is read into its record; a sheet that is not a template is named', () => {
  const read = readBoxOrderTemplate(bytes(BOX_TEMPLATE));
  assert.equal(read.problem, undefined);
  const block = read.orderBlock;
  assert.deepEqual(block, BOX_ORDER_BLOCK);
  assert.equal(block.length, 4096);
  assert.deepEqual(block.zone, [336.85, 1028.976, 283.465, 34.016]);
  assert.equal(text(BOX_TEMPLATE.subarray(block.offset, block.offset + 18)), '% CM-ORDER-BLOCK 1');
  assert.equal(text(BOX_TEMPLATE.subarray(block.offset - 7, block.offset)), 'stream\n');
  assert.equal(block.md5Pending.length / 2, block.offset % 64);
  assert.match(Buffer.from(block.tail, 'base64').toString('latin1'), /^endstream\nendobj\nxref\n[\s\S]*%%EOF\n$/);
  assert.equal(boxOrderFileLength(block), BOX_TEMPLATE.length);
  assert.deepEqual(boxOrderBlockIssues(block), []);
  // It is plain data: the catalogue keeps it as JSON.
  assert.deepEqual(JSON.parse(JSON.stringify(block)), block);

  const problem = (pdf) => readBoxOrderTemplate(bytes(pdf)).problem;
  // The sheets approved on 8 Dec 2026 have no block.
  assert.match(
    problem(boxTemplatePdf({block: 'q Q\n'})),
    /^no order block in it \(Cloudprinter prints no barcode on the box/,
  );
  // More than the marker and spaces in the block: something would be lost.
  const marker = `% CM-ORDER-BLOCK 1 zone=${BOX_ZONE.map((v) => v.toFixed(3)).join(',')} length=4096`;
  assert.equal(
    problem(boxTemplatePdf({block: `${marker}\nq Q${' '.repeat(4096 - marker.length - 5)}\n`})),
    'its order block holds more than the marker and spaces',
  );
  // The stated length is not the stream's.
  assert.equal(
    problem(boxTemplatePdf({block: `${marker}\n${' '.repeat(2000)}\n`})),
    'its order block is not 4096 bytes long (no endstream after it)',
  );
  assert.equal(
    problem(Buffer.concat([BOX_TEMPLATE, BOX_TEMPLATE])),
    'more than one order block in it',
  );
  assert.match(
    problem(boxTemplatePdf({block: `% CM-ORDER-BLOCK 1 zone=1,2 length=4096\n${' '.repeat(4050)}\n`})),
    /^its order block marker cannot be read/,
  );
  // Too small a block, or too narrow a zone, for the longest reference made here.
  assert.equal(problem(boxTemplatePdf({length: 512})), 'order block length must be 1024 to 16384 bytes');
  assert.match(
    problem(boxTemplatePdf({zone: [10, 10, 60 * MM, 34]})),
    /^the barcode of shopify-8{20} needs 9\d\.\d mm, the box sheet leaves 60\.0 mm$/,
  );
  // The block must be the last object: the record keeps what follows it.
  const long = Buffer.concat([BOX_TEMPLATE, Buffer.alloc(9000, 0x20)]);
  assert.match(problem(long), /^its order block is not the last object \(\d+ bytes follow it, at most 8192\)$/);
});

test('the order file: same length, changed only in the block, md5 from the record alone', () => {
  for (const padBytes of [0, 2, 3, 40, 63, 64, 65, 127]) {
    const template = boxTemplatePdf({padBytes});
    const {orderBlock: block} = readBoxOrderTemplate(bytes(template));
    for (const reference of ['shopify-9001', 'shopify-6812345678901', 'sandbox-1765272000000']) {
      const file = boxOrderFileBytes(bytes(template), block, reference);
      assert.ok(file instanceof Uint8Array, JSON.stringify(file));
      assert.equal(file.length, template.length);
      // Nothing outside the block has changed: no offset in the PDF moves.
      assert.deepEqual(Buffer.from(file.subarray(0, block.offset)), template.subarray(0, block.offset));
      assert.deepEqual(
        Buffer.from(file.subarray(block.offset + block.length)),
        template.subarray(block.offset + block.length),
      );
      // The md5 the order line carries is the md5 of the file served,
      // worked out without the file.
      assert.deepEqual(boxOrderFileMd5(block, reference), {md5: nodeMd5(file)}, `${padBytes} ${reference}`);
      assert.notEqual(nodeMd5(file), nodeMd5(template));
    }
  }
  // Two orders never share a box file.
  assert.notEqual(
    boxOrderFileMd5(BOX_ORDER_BLOCK, 'shopify-9001').md5,
    boxOrderFileMd5(BOX_ORDER_BLOCK, 'shopify-9002').md5,
  );
});

test('the barcode: black bars inside the zone, quiet zones kept, module 0.25 to 0.33 mm', () => {
  const [x, y, width, height] = BOX_ZONE;
  for (const reference of ['shopify-9001', 'shopify-6812345678901', `shopify-${'8'.repeat(20)}`, 'a'.repeat(31)]) {
    const block = boxOrderBlock(reference, BOX_ORDER_BLOCK);
    assert.ok(block instanceof Uint8Array);
    assert.equal(block.length, 4096);
    const lines = text(block).trimEnd().split('\n');
    assert.equal(block.at(-1), 0x0a);
    assert.deepEqual(lines.slice(0, 3), [`% order ${reference}`, 'q', '0 0 0 1 k']);
    assert.deepEqual(lines.slice(-2), ['f', 'Q']);
    const rects = lines.slice(3, -2).map((line) => {
      const match = /^(\d+\.\d{3}) (\d+\.\d{3}) (\d+\.\d{3}) (\d+\.\d{3}) re$/.exec(line);
      assert.ok(match, line);
      return match.slice(1).map(Number);
    });
    const code = code128Bars(reference);
    assert.equal(rects.length, code.bars.length);
    const module = (rects.at(-1)[0] + rects.at(-1)[2] - rects[0][0]) / code.modules;
    assert.ok(module <= BARCODE_MODULE_MM.max * MM + 0.001, `${reference}: ${module / MM} mm`);
    assert.ok(module >= BARCODE_MODULE_MM.min * MM - 0.001, `${reference}: ${module / MM} mm`);
    const quiet = BARCODE_QUIET_MODULES * module - 0.01;
    assert.ok(rects[0][0] - x >= quiet, 'left quiet zone');
    assert.ok(x + width - (rects.at(-1)[0] + rects.at(-1)[2]) >= quiet, 'right quiet zone');
    rects.forEach(([left, bottom, w, h], index) => {
      assert.equal(bottom, y);
      assert.equal(h, height);
      assert.ok(Math.abs(w - code.bars[index][1] * module) < 0.002);
      assert.ok(Math.abs(left - rects[0][0] - code.bars[index][0] * module) < 0.002);
    });
  }
});

test('a reference or a sheet that cannot be vouched for is refused, never guessed', () => {
  const bad = (reference) => boxOrderFileMd5(BOX_ORDER_BLOCK, reference).problem;
  for (const reference of ['', 'shopify 9001', 'shopify_9001', '-9001', 'caf\u00e9', 'a'.repeat(41), '../x'])
    assert.match(bad(reference), /cannot be put on a box \(letters, digits and hyphens only, at most 40\)/, reference);
  // 31 characters is the most the 100 mm zone holds at a 0.25 mm module.
  assert.equal(bad('a'.repeat(31)), undefined);
  assert.match(bad('a'.repeat(32)), /^the barcode of a{32} needs 101\.[78] mm, the box sheet leaves 100\.0 mm$/);
  assert.deepEqual(boxOrderFileBytes(bytes(BOX_TEMPLATE), BOX_ORDER_BLOCK, 'a'.repeat(32)), {
    problem: bad('a'.repeat(32)),
  });

  // The hosted file is not the recorded one.
  const other = (template, block = BOX_ORDER_BLOCK) => boxOrderFileBytes(bytes(template), block, 'shopify-9001').problem;
  assert.match(other(boxTemplatePdf({padBytes: 10})), /^the hosted box sheet has \d+ bytes, the recorded one \d+$/);
  const moved = Buffer.from(BOX_TEMPLATE);
  moved.copyWithin(BOX_ORDER_BLOCK.offset - 7, BOX_ORDER_BLOCK.offset - 6, BOX_ORDER_BLOCK.offset + 60);
  assert.equal(other(moved), 'the hosted box sheet has no order block at the recorded offset');
  const ending = Buffer.from(BOX_TEMPLATE);
  ending[ending.length - 20] ^= 1;
  assert.equal(other(ending), 'the hosted box sheet does not end as the recorded one');
  // A record that was edited by hand.
  assert.match(other(BOX_TEMPLATE, {...BOX_ORDER_BLOCK, md5State: 'zz'}), /md5State must be 32 lower-case hex/);
  assert.match(boxOrderFileMd5({...BOX_ORDER_BLOCK, tail: '***'}, 'shopify-9001').problem, /tail must be base64/);
  assert.match(boxOrderBlockIssues(undefined)[0], /^the box file has no order block: Cloudprinter prints no barcode on the box/);
});

test('where the order file is served: one address per SKU and reference', () => {
  assert.equal(BOX_ORDER_FILE_ROUTE, '/api/puzzle-box');
  assert.equal(
    boxOrderFileUrl('https://shopclaramendes.com/', ' cm-mm-01-puzzle1000 ', 'shopify-9001'),
    'https://shopclaramendes.com/api/puzzle-box/CM-MM-01-PUZZLE1000/shopify-9001.pdf',
  );
  assert.equal(boxOrderFileReference('shopify-9001.pdf'), 'shopify-9001');
  for (const file of [undefined, '', 'shopify-9001', 'shopify-9001.PDF', '.pdf', 'a b.pdf', `${'a'.repeat(41)}.pdf`, '-x.pdf'])
    assert.equal(boxOrderFileReference(file), null, String(file));
});

/* ---------- the route ---------- */

const SKU = 'CM-MM-01-PUZZLE1000';
const TEMPLATE_URL = 'https://files.example.net/print/puzzle/irises-box.pdf?key=abc';
const ENV = {CLOUDPRINTER_FILES_BASE: 'https://files.example.net/print?key=abc'};

/** The catalogue with the Irises puzzle mapped to the fixture template. */
function catalogWith(boxFile) {
  const catalog = structuredClone(ART_PRODUCT_CATALOG);
  for (const product of catalog.products)
    for (const variant of product.variants)
      if (variant.sku === SKU)
        variant.mapping = {
          verified: true,
          cloudprinterProduct: variant.providerSku,
          printFile: {path: 'puzzle/irises.pdf', md5: '0123456789abcdef0123456789abcdef'},
          boxFile,
        };
  return catalog;
}
const MAPPED = catalogWith({
  path: 'puzzle/irises-box.pdf',
  md5: nodeMd5(BOX_TEMPLATE),
  orderBlock: BOX_ORDER_BLOCK,
});

async function serve(params, {catalog = MAPPED, env = ENV, hosted = BOX_TEMPLATE} = {}) {
  const fetched = [];
  const lines = [];
  const response = await puzzleBoxFileResponse(params, {
    catalog,
    env,
    fetchImpl: async (url) => {
      fetched.push(String(url));
      if (hosted instanceof Error) throw hosted;
      if (typeof hosted === 'number') return new Response('no', {status: hosted});
      return new Response(hosted);
    },
    log: {error: (line) => lines.push(line)},
  });
  return {response, fetched, lines};
}

test('route: the order file is the template with the order barcode, and its md5 is the order line\'s', async () => {
  const {response, fetched, lines} = await serve({sku: SKU.toLowerCase(), file: 'shopify-9001.pdf'});
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'application/pdf');
  assert.equal(response.headers.get('content-length'), String(BOX_TEMPLATE.length));
  assert.equal(response.headers.get('x-robots-tag'), 'noindex');
  assert.deepEqual(fetched, [TEMPLATE_URL]);
  assert.deepEqual(lines, []);
  const body = Buffer.from(await response.arrayBuffer());
  assert.equal(nodeMd5(body), boxOrderFileMd5(BOX_ORDER_BLOCK, 'shopify-9001').md5);
  assert.match(text(body.subarray(BOX_ORDER_BLOCK.offset, BOX_ORDER_BLOCK.offset + 30)), /^% order shopify-9001\nq\n/);
  // The same address answers the same file.
  const again = await serve({sku: SKU, file: 'shopify-9001.pdf'});
  assert.deepEqual(Buffer.from(await again.response.arrayBuffer()), body);
});

test('route: nothing is fetched or answered for an address it does not know', async () => {
  const unmapped = catalogWith({path: 'puzzle/irises-box.pdf', md5: nodeMd5(BOX_TEMPLATE)});
  // A puzzle without a mapping (the Great Wave until 9 Dec 2026).
  const noWaveMapping = structuredClone(ART_PRODUCT_CATALOG);
  for (const product of noWaveMapping.products)
    for (const variant of product.variants)
      if (variant.sku === 'CM-FW-01-PUZZLE1000') variant.mapping = {verified: false};
  for (const [params, options] of [
    [{sku: 'CM-MM-01-PUZZLE500', file: 'shopify-9001.pdf'}],
    [{sku: 'CM-MG-02-TC-IPHONE-16-PRO', file: 'shopify-9001.pdf'}],
    [{sku: undefined, file: 'shopify-9001.pdf'}],
    [{sku: SKU, file: 'shopify-9001'}],
    [{sku: SKU, file: 'shopify 9001.pdf'}],
    [{sku: SKU, file: `${'a'.repeat(32)}.pdf`}], // too long for the barcode zone
    [{sku: SKU, file: undefined}],
    // A box sheet that is not a template (the mapping of 8 Dec 2026).
    [{sku: SKU, file: 'shopify-9001.pdf'}, {catalog: unmapped}],
    [{sku: 'CM-FW-01-PUZZLE1000', file: 'shopify-9001.pdf'}, {catalog: noWaveMapping}],
  ]) {
    const {response, fetched} = await serve(params, options);
    assert.equal(response.status, 404, JSON.stringify(params));
    assert.deepEqual(fetched, []);
  }
  // A relative path and no files base: not configured.
  const {response} = await serve({sku: SKU, file: 'shopify-9001.pdf'}, {env: {}});
  assert.equal(response.status, 500);
});

test('route: the catalogue as shipped serves the six mapped puzzles from their hosted templates', async () => {
  for (const sku of ['CM-FW-01', 'CM-MM-01', 'CM-MM-03', 'CM-MM-06', 'CM-MM-07', 'CM-MM-09'].map((id) => `${id}-PUZZLE1000`)) {
    // The hosted template is not here: any other bytes are refused, which
    // shows the route went for the mapped address and checked what came.
    const {response, fetched, lines} = await serve(
      {sku, file: 'shopify-9001.pdf'},
      {catalog: ART_PRODUCT_CATALOG, env: {}},
    );
    assert.equal(fetched.length, 1, sku);
    assert.match(
      fetched[0],
      /^https:\/\/cdn\.shopify\.com\/s\/files\/1\/1027\/6533\/0766\/files\/[a-z-]+-puzzle-1000-box-template\.pdf$/,
    );
    assert.equal(response.status, 502, sku);
    assert.match(lines[0], new RegExp(`^puzzle-box NEEDS ATTENTION ${sku} shopify-9001: the hosted box sheet has \\d+ bytes, the recorded one \\d+;`));
  }
});

test('route: a template that cannot be fetched is retried; a wrong one is never served', async () => {
  for (const hosted of [new Error('socket hang up'), 404, 500]) {
    const {response, lines} = await serve({sku: SKU, file: 'shopify-9001.pdf'}, {hosted});
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('retry-after'), '60');
    assert.equal(lines.length, 1);
    // A file the host says is not there waits for an upload, so its line
    // names the order in the words the owner searches for; the rest may
    // pass on the next attempt.
    assert.match(
      lines[0],
      hosted === 404
        ? /^puzzle-box NEEDS ATTENTION CM-MM-01-PUZZLE1000 shopify-9001: the hosted box template answered HTTP 404; upload the mapped template again or run mapped again$/
        : /^puzzle-box: box template of CM-MM-01-PUZZLE1000 unavailable for shopify-9001 \((socket hang up|HTTP 500)\)$/,
    );
    // The files base may carry an access key: it is never logged.
    assert.doesNotMatch(lines[0], /key=abc|files\.example/);
  }
  // Another file of the same length (one byte of the artwork differs): the
  // md5 the order line carries would not match, so it is refused here.
  const changed = Buffer.from(BOX_TEMPLATE);
  changed[20] ^= 1;
  const wrong = await serve({sku: SKU, file: 'shopify-9001.pdf'}, {hosted: changed});
  assert.equal(wrong.response.status, 502);
  assert.deepEqual(wrong.lines, [
    'puzzle-box NEEDS ATTENTION CM-MM-01-PUZZLE1000 shopify-9001: the hosted box template is not the mapped file (md5 differs); upload the mapped template again or run mapped again',
  ]);
  // Another length.
  const longer = await serve({sku: SKU, file: 'shopify-9001.pdf'}, {hosted: boxTemplatePdf({padBytes: 9})});
  assert.equal(longer.response.status, 502);
  assert.match(longer.lines[0], /NEEDS ATTENTION CM-MM-01-PUZZLE1000 shopify-9001: the hosted box sheet has \d+ bytes, the recorded one \d+;/);
});
