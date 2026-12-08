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
//     [--mapping <mapping.json>] [--country DE] [--env-dir <dir>] [--run]
//
// --mapping overlays a mapping file (the format of `npm run product --
// mapped … --cloudprinter <file>`) on the catalogue in memory only, so a
// mapping can be proved before it is recorded. Without it the catalogue's
// own mapping is used; the builder refuses, with its reason, while that is
// incomplete.

import {parseArgs} from 'node:util';
import {readFileSync} from 'node:fs';

import {
  ART_PRODUCT_CATALOG,
  FAMILY_SPECS,
} from '../app/lib/artProductCatalog.ts';
import {
  createCloudprinterClient,
  CLOUDPRINTER_API_BASE,
  addOrderBody,
} from '../app/lib/cloudprinter.server.ts';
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

/** The catalogue, with the mapping file laid over it in memory. */
function catalogWithMapping(file) {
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
        boxFile: value?.boxFile ?? input.boxFile,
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

const build = buildCloudprinterOrderFromShopify(fixture, {
  supportEmail: SUPPORT_EMAIL,
  filesBase: env.CLOUDPRINTER_FILES_BASE,
  fallbackPhone: env.CLOUDPRINTER_FALLBACK_PHONE,
  config: {catalog: catalogWithMapping(args.mapping)},
});
if (build.kind === 'problem') {
  console.error(`The webhook would refuse this order: ${build.reason}`);
  process.exit(2);
}
// Its own reference, so it can never meet a real order's `shopify-<id>`.
const order = {...build.order, reference: `sandbox-${stamp}`};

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
  process.exit(0);
}

// The key file wins over the shell; a different shell key stops here.
const apiKey = sandboxApiKey({fileEnv, shellEnv: process.env});
if (apiKey.error) {
  console.error(apiKey.error);
  process.exit(2);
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
