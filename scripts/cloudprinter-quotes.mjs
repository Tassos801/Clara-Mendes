#!/usr/bin/env node
/* eslint-disable no-console */

// Read-only Cloudprinter price check for one jigsaw puzzle to each EU-27
// country: product price, VAT and every shipping option Cloudprinter offers
// (POST prices/lookup, or orders/quote with --endpoint quote). It never
// places an order.
//
// Dry by default: prints the requests it would make (key redacted) and
// exits. With --run it sends them, and only if CLOUDPRINTER_API_KEY is set
// (in .env.cloudprinter.local in --env-dir or the cwd, or the environment).
//
//   node scripts/cloudprinter-quotes.mjs [--product <ref>] [--pieces 1000]
//     [--country DE,NL] [--currency EUR] [--endpoint lookup|quote]
//     [--run] [--env-dir <dir>] [--json <file>]
//
// The product reference and options default to the catalogue's puzzle
// variant (PUZZLE_1000 in app/lib/artProductCatalog.ts). Prices
// are the owner's account prices: keep the output out of the public repo.

import {writeFileSync} from 'node:fs';
import {parseArgs} from 'node:util';

import {
  createCloudprinterClient,
  CLOUDPRINTER_API_BASE,
  quoteBody,
} from '../app/lib/cloudprinter.server.ts';
import {PUZZLE_1000} from '../app/lib/artProductCatalog.ts';
import {loadLocalEnv} from './lib/env.mjs';

export const EU_27 = [
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE',
  'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
];

const {values: args} = parseArgs({
  options: {
    product: {type: 'string'},
    pieces: {type: 'string', default: '1000'},
    country: {type: 'string'},
    currency: {type: 'string', default: 'EUR'},
    endpoint: {type: 'string', default: 'lookup'},
    run: {type: 'boolean', default: false},
    'env-dir': {type: 'string'},
    json: {type: 'string'},
  },
});

const pieces = Number(args.pieces);
const configured = pieces === PUZZLE_1000.pieces;
const product =
  args.product ?? (configured ? PUZZLE_1000.supplierProduct : null);
const options = configured
  ? [PUZZLE_1000.boxOption, PUZZLE_1000.materialOption].map((type) => ({
      type,
      count: '1',
    }))
  : [];
const countries = (args.country ? args.country.split(',') : EU_27)
  .map((code) => code.trim().toUpperCase())
  .filter(Boolean);
const endpoint = args.endpoint === 'quote' ? '/orders/quote' : '/prices/lookup';

function request(country) {
  return {
    country,
    currency: args.currency,
    items: [
      {
        reference: `puzzle-${pieces}`,
        product: product ?? '<product reference>',
        count: '1',
        ...(options.length ? {options} : {}),
      },
    ],
  };
}

if (!args.run) {
  console.log(
    `DRY RUN: ${countries.length} POST ${CLOUDPRINTER_API_BASE}${endpoint} requests (nothing sent; add --run to send):`,
  );
  for (const country of countries) {
    console.log(JSON.stringify(quoteBody('<CLOUDPRINTER_API_KEY>', request(country))));
  }
  if (!product) {
    console.log(
      `\nNo product reference for ${pieces} pieces in the catalogue (PUZZLE_1000); pass --product <ref>.`,
    );
  }
  process.exit(0);
}

const env = {
  ...loadLocalEnv('.env.cloudprinter.local', args['env-dir'] ?? process.cwd()),
  ...process.env,
};
if (!env.CLOUDPRINTER_API_KEY) {
  console.error(
    'CLOUDPRINTER_API_KEY is not set. Put it in .env.cloudprinter.local (git-ignored) or the environment, or drop --run for a dry run.',
  );
  process.exit(2);
}
if (!product) {
  console.error(`No product reference for ${pieces} pieces; pass --product <ref>.`);
  process.exit(2);
}

const client = createCloudprinterClient(env, {timeoutMs: 20_000});
const ask = endpoint === '/orders/quote' ? client.quote : client.priceLookup;
console.log(`Cloudprinter ${endpoint} · ${product} · ${args.currency} · read-only`);

const results = [];
for (const country of countries) {
  const row = {country};
  try {
    const answer = await ask(request(country));
    const quotes = (answer?.shipments ?? []).flatMap((shipment) => shipment.quotes ?? []);
    Object.assign(row, {
      product: answer?.price ?? null,
      productVat: answer?.vat ?? null,
      fee: answer?.subtotals?.fee ?? null,
      currency: answer?.currency ?? null,
      shipping: quotes.map((q) => ({
        level: q.shipping_level,
        option: q.shipping_option,
        price: q.price,
        vat: q.vat,
      })),
    });
    const ship = row.shipping
      .map((q) => `${q.level} ${q.price} (+VAT ${q.vat}) ${q.option}`)
      .join(' | ');
    console.log(
      `✔ ${country}: product ${row.product} (+VAT ${row.productVat}) ${row.currency} · ${ship || 'no shipping options'}`,
    );
  } catch (error) {
    row.error = error.message;
    console.log(`✖ ${country}: ${error.message}`);
  }
  results.push(row);
}

if (args.json) {
  writeFileSync(
    args.json,
    `${JSON.stringify({checkedAt: new Date().toISOString(), endpoint, product, results}, null, 2)}\n`,
  );
  console.log(`Saved ${args.json}`);
}
/* eslint-enable no-console */
