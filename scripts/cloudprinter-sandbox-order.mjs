#!/usr/bin/env node
/* eslint-disable no-console */

// The first end-to-end check of the jigsaw puzzle order path, run by hand.
// The orders/paid webhook never sends a Shopify test order to Cloudprinter,
// so this script is how the path is proved before the first paid order:
// it builds ONE fixture order (a made-up recipient) with the very function
// the webhook uses (buildCloudprinterOrderFromShopify) and, with --run,
// posts it to orders/add and reads it back with orders/info.
//
// BEFORE --run: in the Cloudprinter dashboard, set the key's
// "CloudCore API Interface" to SANDBOX. Sandbox or live is a property of
// the key, not of the URL: a LIVE key prints, ships and charges this order.
//
// Dry by default: prints the order it would send (key and any access key in
// file URLs redacted) and exits. --run needs CLOUDPRINTER_API_KEY in
// .env.cloudprinter.local (in --env-dir or the cwd); CLOUDPRINTER_FILES_BASE
// is read from there too when the mapping's file paths are relative.
// For the key the file always wins: a CLOUDPRINTER_API_KEY in the shell is
// never used, and one that differs from the file's stops --run before any
// request (the message names the two sources, never the values).
//
// After --run the order is read back every 10 seconds, for up to 3 minutes,
// until it is in state 501 (Cloudprinter's sandbox state; a new sandbox
// order starts in state 5 and was 501 about 40 seconds later on 8 Dec 2026).
// If it never gets there, or no state can be read, a loud warning says that
// this was NOT a sandbox order, that it will be printed and charged, and
// that it must be cancelled in the dashboard now; the script then exits
// with code 3. A refused add prints Cloudprinter's own error text: the
// order is a fixture, so it holds no buyer's data.
//
//   node scripts/cloudprinter-sandbox-order.mjs [--sku CM-MM-01-PUZZLE1000]
//     [--mapping <mapping.json> --print-dir <dir>] [--box-origin <https origin>]
//     [--country DE] [--env-dir <dir>] [--run]
//
// --mapping overlays a mapping file (the format of `npm run product --
// mapped … --cloudprinter <file>`) on the catalogue in memory only, so a
// mapping can be proved before it is recorded. Without it the catalogue's
// own mapping is used; the builder refuses, with its reason, while that is
// incomplete. A printed box's file is a template (it takes the order's
// barcode): with --mapping, --print-dir names the folder that holds its
// local copy, `<dir>/<basename of boxFile.path>`, and the order block is
// read from it, as `mapped` does.
//
// THE BOX FILE of the order is served by the storefront
// (/api/puzzle-box/<SKU>/<reference>.pdf) from the mapping DEPLOYED there,
// not from this checkout. So --run first fetches that URL and compares its
// md5 with the order line's; if they differ (the mapping is not deployed
// yet, or the hosted template is another file) nothing is sent.
// --box-origin names another deployment of the storefront to serve it.

import {createHash} from 'node:crypto';
import {existsSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';

import {
  ART_PRODUCT_CATALOG,
  FAMILY_SPECS,
} from '../app/lib/artProductCatalog.ts';
import {
  createCloudprinterClient,
  CLOUDPRINTER_API_BASE,
  addOrderBody,
} from '../app/lib/cloudprinter.server.ts';
import {
  BOX_ORDER_FILE_ROUTE,
  readBoxOrderTemplate,
} from '../app/lib/puzzle/boxOrderFile.ts';
import {buildCloudprinterOrderFromShopify} from '../app/lib/puzzle/fulfilment.ts';
import {SUPPORT_EMAIL} from '../app/lib/storefrontBasics.ts';
import {
  SANDBOX_KEY_FILE,
  SANDBOX_POLL_MS,
  sandboxApiKey,
  sandboxKeepWaiting,
  sandboxOrderVerdict,
  sandboxRefusalText,
} from './lib/cloudprinter-sandbox.mjs';
import {loadLocalEnv} from './lib/env.mjs';

const {values: args} = parseArgs({
  options: {
    sku: {type: 'string', default: 'CM-MM-01-PUZZLE1000'},
    mapping: {type: 'string'},
    'print-dir': {type: 'string'},
    'box-origin': {type: 'string'},
    country: {type: 'string', default: 'DE'},
    'env-dir': {type: 'string'},
    run: {type: 'boolean', default: false},
  },
});

const BANNER = [
  '',
  '################################################################',
  '#  CLOUDPRINTER SANDBOX ORDER                                  #',
  '#  The API key\'s "CloudCore API Interface" MUST be set to      #',
  '#  SANDBOX in the Cloudprinter dashboard before --run.         #',
  '#  With a LIVE key this order is printed, shipped and charged. #',
  '################################################################',
  '',
].join('\n');
console.log(BANNER);

const fileEnv = loadLocalEnv(
  SANDBOX_KEY_FILE,
  args['env-dir'] ?? process.cwd(),
);
const env = {...fileEnv, ...process.env};

/**
 * A mapping file's box decision, with the order block read from the local
 * copy of the box template (the mapping file itself never carries it).
 */
function boxDecision(box, printDir) {
  if (!box || typeof box !== 'object' || box.orderBlock || !printDir)
    return box;
  const name = path.basename(String(box.path ?? '').split(/[?#]/)[0]);
  const local = path.join(printDir, name);
  if (!(name && existsSync(local)))
    throw new Error(`no local copy of the box file at ${local}`);
  const template = readBoxOrderTemplate(new Uint8Array(readFileSync(local)));
  if (template.problem) throw new Error(`${name}: ${template.problem}`);
  return {...box, orderBlock: template.orderBlock};
}

/** The catalogue, with the mapping file laid over it in memory. */
function catalogWithMapping(file, printDir) {
  const catalog = structuredClone(ART_PRODUCT_CATALOG);
  if (!file) return catalog;
  const input = JSON.parse(readFileSync(file, 'utf8'));
  for (const [key, value] of Object.entries(input.products ?? {})) {
    const wanted = key.trim().toUpperCase();
    const product = catalog.products.find(
      (entry) =>
        FAMILY_SPECS[entry.family]?.route === 'cloudprinter' &&
        (entry.handle.toUpperCase() === wanted ||
          entry.variants.some(
            (variant) => variant.sku.toUpperCase() === wanted,
          )),
    );
    if (!product)
      throw new Error(`${key}: no Cloudprinter product in the catalogue`);
    for (const variant of product.variants)
      variant.mapping = {
        boxFile: boxDecision(value?.boxFile ?? input.boxFile, printDir),
        cloudprinterProduct: variant.providerSku,
        printFile: value?.printFile,
        verified: true,
      };
  }
  return catalog;
}

// A Shopify orders/paid payload with a made-up recipient. Not a real order.
const stamp = Date.now();
const fixture = {
  id: stamp,
  name: `#SANDBOX-${stamp}`,
  test: false,
  email: SUPPORT_EMAIL,
  phone: null,
  shipping_address: {
    first_name: 'Sandbox',
    last_name: 'Test',
    address1: 'Teststrasse 1',
    city: 'Berlin',
    zip: '10115',
    country_code: args.country.trim().toUpperCase(),
    phone: '+49 30 0000000',
  },
  line_items: [{id: 1, sku: args.sku, quantity: 1, properties: []}],
};

let catalog;
try {
  catalog = catalogWithMapping(args.mapping, args['print-dir']);
} catch (error) {
  console.error(`The mapping file cannot be used: ${error.message}`);
  process.exit(2);
}
const build = buildCloudprinterOrderFromShopify(fixture, {
  supportEmail: SUPPORT_EMAIL,
  filesBase: env.CLOUDPRINTER_FILES_BASE,
  fallbackPhone: env.CLOUDPRINTER_FALLBACK_PHONE,
  // Its own reference, so it can never meet a real order's `shopify-<id>`.
  // The builder gets it, because the box file carries it as a barcode.
  reference: `sandbox-${stamp}`,
  config: {
    catalog,
    ...(args['box-origin']
      ? {boxOrigin: args['box-origin'].trim().replace(/\/+$/, '')}
      : {}),
  },
});
if (build.kind === 'problem') {
  console.error(`The webhook would refuse this order: ${build.reason}`);
  process.exit(2);
}
const {order} = build;
/** The order's own box files: served by the storefront, per order. */
const orderBoxFiles = order.items.flatMap((item) =>
  item.files.filter((file) => file.url.includes(`${BOX_ORDER_FILE_ROUTE}/`)),
);

const redacted = JSON.stringify(
  addOrderBody('<CLOUDPRINTER_API_KEY>', order),
  null,
  2,
).replace(/(https:\/\/[^"?]+)\?[^"]*/g, '$1?<redacted>');

if (!args.run) {
  console.log(
    `DRY RUN: POST ${CLOUDPRINTER_API_BASE}/orders/add (nothing sent; add --run):`,
  );
  console.log(redacted);
  for (const file of orderBoxFiles)
    console.log(
      `The box file is served by the storefront from the mapping deployed there: --run fetches ${file.url} first and sends nothing unless its md5 is ${file.md5sum}.`,
    );
  process.exit(0);
}

// The key file wins over the shell; a different shell key stops here.
const apiKey = sandboxApiKey({fileEnv, shellEnv: process.env});
if (apiKey.error) {
  console.error(apiKey.error);
  process.exit(2);
}

// The order's box file must be what Cloudprinter will fetch: the deployed
// storefront makes it from the deployed mapping and the hosted template.
for (const file of orderBoxFiles) {
  let found;
  try {
    const response = await fetch(file.url, {
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    found = createHash('md5')
      .update(new Uint8Array(await response.arrayBuffer()))
      .digest('hex');
  } catch (error) {
    console.error(
      `Nothing was sent: the order's box file ${file.url} cannot be fetched (${error.message}). The storefront serves it from the mapping deployed there: deploy the recorded mapping first, or name another deployment with --box-origin.`,
    );
    process.exit(2);
  }
  if (found !== file.md5sum) {
    console.error(
      `Nothing was sent: the order's box file ${file.url} has md5 ${found}, the order line says ${file.md5sum}. The deployed mapping or the hosted template is not the one used here.`,
    );
    process.exit(2);
  }
  console.log(`Box file checked: ${file.url} (md5 ${found}).`);
}

const client = createCloudprinterClient(
  {CLOUDPRINTER_API_KEY: apiKey.key},
  {timeoutMs: 20_000},
);
console.log(
  `Sending ${order.reference} to ${CLOUDPRINTER_API_BASE}/orders/add (key from ${apiKey.source}) …`,
);
let placed;
try {
  placed = await client.addOrder(order);
} catch (error) {
  console.error(
    `Failed: ${error.message}${error.status ? ` (status ${error.status})` : ''}`,
  );
  // The fixture order holds no buyer's data, so Cloudprinter's own words
  // can be shown (the webhook never logs an error body).
  const said = sandboxRefusalText(error.body);
  if (said) console.error(`Cloudprinter answered: ${said}`);
  process.exit(1);
}
console.log(`orders/add answered: ${JSON.stringify(placed)}`);
// A new sandbox order is not 501 at once: read it until it is, or time is up.
let info = null;
const started = Date.now();
for (;;) {
  try {
    info = await client.orderInfo(order.reference);
    console.log(
      info
        ? `orders/info: state ${info.state} (${info.state_code}), ${info.items?.length ?? 0} item(s)`
        : 'orders/info: not found yet',
    );
  } catch (error) {
    console.error(
      `orders/info failed: ${error.message}${error.status ? ` (status ${error.status})` : ''}`,
    );
  }
  if (!sandboxKeepWaiting(info, {elapsedMs: Date.now() - started})) break;
  await new Promise((resolve) => setTimeout(resolve, SANDBOX_POLL_MS));
}
const verdict = sandboxOrderVerdict(info, order.reference);
if (!verdict.sandbox) {
  console.error(verdict.warning);
  process.exit(verdict.exitCode);
}
console.log(
  'Sandbox order confirmed (state 501). Check it in the dashboard too, and record the statuses seen in docs/llm-wiki/modules/fulfillment.md.',
);
/* eslint-enable no-console */
