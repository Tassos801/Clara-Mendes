import assert from 'node:assert/strict';
import test from 'node:test';

import {
  countryPhrase,
  defaultMarketVariants,
  markNotShippedTo,
  markOutOfReachVariants,
  needsVariantReach,
  nothingBuyable,
  reachCheckIds,
  shippableFirst,
  structuredDataView,
} from '../app/lib/deliveryReach.ts';
import {
  deliveryCountryChoices,
  withDeliveryReach,
  withVariantReach,
} from '../app/lib/deliveryReach.server.ts';
import {marketCountryName} from '../app/lib/markets.ts';
import {productSchema} from '../app/lib/seo.ts';
import {describeOptionValues} from '../app/lib/variantOptions.ts';

const product = (id, ...flags) => ({
  id: `gid://shopify/Product/${id}`,
  sizeVariants: {nodes: flags.map((availableForSale) => ({availableForSale}))},
});
const variant = (id, availableForSale) => ({
  availableForSale,
  id: `gid://shopify/ProductVariant/${id}`,
  price: {amount: '7.20', currencyCode: 'EUR'},
  selectedOptions: [{name: 'Artwork', value: `Artwork ${id}`}],
  title: `Artwork ${id}`,
});

/** A Storefront stand-in that records each query and answers per query. */
function fakeStorefront(country, answer) {
  const calls = [];
  return {
    calls,
    i18n: {country, language: 'EN'},
    CacheLong: () => 'long',
    async query(document, options = {}) {
      calls.push({document, ...options});
      return answer(document, options);
    },
  };
}

test('country names read as sentence objects', () => {
  assert.equal(marketCountryName('us'), 'United States');
  assert.equal(marketCountryName('ZZ'), null);
  assert.equal(countryPhrase('US'), 'the United States');
  assert.equal(countryPhrase('NL'), 'the Netherlands');
  assert.equal(countryPhrase('JP'), 'Japan');
  assert.equal(countryPhrase('CA'), 'Canada');
});

test('a listing entry is unbuyable only when no sampled variant is', () => {
  assert.equal(nothingBuyable(product(1, false, false)), true);
  assert.equal(nothingBuyable(product(2, false, true)), false);
  // No variant data says nothing about reach.
  assert.equal(nothingBuyable(product(3)), false);
  // A product-level flag wins over the sample (Pastel Forms, book nooks).
  assert.equal(
    nothingBuyable({...product(4, true), availableForSale: false}),
    true,
  );
});

test('only a buyer outside the default market triggers a reach check', () => {
  const listing = [product(1, false), product(2, true), product(1, false)];
  assert.deepEqual(reachCheckIds('CY', listing), []);
  assert.deepEqual(reachCheckIds('US', listing), ['gid://shopify/Product/1']);
});

test('only unbuyable products the default market sells are labelled', () => {
  const card = product(1, false);
  const soldOut = product(2, false);
  const buyable = product(3, true);
  const marked = markNotShippedTo(
    [card, soldOut, buyable],
    new Set([card.id, buyable.id]),
    'US',
  );
  assert.equal(marked[0].notShippedTo, 'the United States');
  assert.equal(marked[1].notShippedTo, undefined);
  assert.equal(marked[2].notShippedTo, undefined);
});

test('variants: out of reach means sellable in the default market only', () => {
  const variants = [variant(1, false), variant(2, false), variant(3, true)];
  assert.equal(needsVariantReach('CY', variants), false);
  assert.equal(needsVariantReach('US', [variant(3, true)]), false);
  assert.equal(needsVariantReach('US', variants), true);

  const marked = markOutOfReachVariants(
    variants,
    new Set([variants[0].id, variants[2].id]),
  );
  assert.equal(marked[0].outOfReach, true);
  // Unavailable in the default market too: genuinely sold out or staged.
  assert.equal(marked[1].outOfReach, undefined);
  assert.equal(marked[2].outOfReach, undefined);

  const asDefault = defaultMarketVariants(marked);
  assert.deepEqual(
    asDefault.map((entry) => entry.availableForSale),
    [true, false, true],
  );
});

test('an out-of-reach option value is not a sold-out one', () => {
  const variants = markOutOfReachVariants(
    [variant(1, false), variant(2, false)],
    new Set([variant(1, false).id]),
  );
  const {values} = describeOptionValues({
    option: {
      name: 'Artwork',
      optionValues: [{name: 'Artwork 1'}, {name: 'Artwork 2'}],
    },
    selectedMap: new Map(),
    variants,
  });
  assert.deepEqual(
    values.map((value) => [value.name, value.available, value.outOfReach]),
    [
      ['Artwork 1', false, true],
      ['Artwork 2', false, false],
    ],
  );
});

test('structured data reads an out-of-reach card as in stock', () => {
  const variants = markOutOfReachVariants(
    [variant(1, false)],
    new Set([variant(1, false).id]),
  );
  const schema = productSchema({
    availableForSale: true,
    description: 'A folded fine-art card.',
    title: 'Nissaka Greeting Card',
    url: 'https://shopclaramendes.com/products/nissaka-greeting-card',
    variants: defaultMarketVariants(variants),
  });
  assert.equal(schema.offers.availability, 'https://schema.org/InStock');

  const soldOut = productSchema({
    availableForSale: false,
    description: 'A folded fine-art card.',
    priceRange: {minVariantPrice: {amount: '7.20', currencyCode: 'EUR'}},
    title: 'Nissaka Greeting Card',
    url: 'https://shopclaramendes.com/products/nissaka-greeting-card',
    variants: defaultMarketVariants([variant(1, false)]),
  });
  assert.equal(soldOut.offers.availability, 'https://schema.org/OutOfStock');
});

test('withDeliveryReach makes one default-market read per listing', async () => {
  const card = product(1, false);
  const soldOut = product(2, false);
  const buyable = product(3, true);
  const storefront = fakeStorefront('US', () => ({
    nodes: [
      {__typename: 'Product', availableForSale: true, id: card.id},
      {__typename: 'Product', availableForSale: false, id: soldOut.id},
    ],
  }));
  const marked = await withDeliveryReach(storefront, [card, soldOut, buyable]);

  assert.equal(storefront.calls.length, 1);
  assert.match(storefront.calls[0].document, /@inContext\(country: \$country/);
  assert.deepEqual(storefront.calls[0].variables, {
    country: 'CY',
    ids: [card.id, soldOut.id],
  });
  assert.deepEqual(
    marked.map((entry) => entry.notShippedTo),
    ['the United States', undefined, undefined],
  );
});

test('a short row leads with what ships to the buyer', () => {
  const [a, b, c, d] = [1, 2, 3, 4].map((id) => product(id, true));
  const far = {notShippedTo: 'the United States'};
  const row = shippableFirst([{...a, ...far}, b, {...c, ...far}, d]);
  assert.deepEqual(
    row.map((entry) => entry.id),
    [b.id, d.id, a.id, c.id],
  );
});

test('withDeliveryReach skips the read when nothing needs it', async () => {
  const listing = [product(1, false)];
  const cyprus = fakeStorefront('CY', () => assert.fail('no query'));
  assert.equal(await withDeliveryReach(cyprus, listing), listing);

  const allBuyable = [product(2, true)];
  const us = fakeStorefront('US', () => assert.fail('no query'));
  assert.equal(await withDeliveryReach(us, allBuyable), allBuyable);
});

test('a failed default-market read keeps the sold-out state', async () => {
  const listing = [product(1, false)];
  const storefront = fakeStorefront('US', () => {
    throw new Error('offline');
  });
  const warn = console.warn;
  console.warn = () => {};
  try {
    assert.equal(await withDeliveryReach(storefront, listing), listing);
  } finally {
    console.warn = warn;
  }
});

test('withVariantReach flags the selected and listed variants', async () => {
  const variants = [variant(1, false), variant(2, false)];
  const page = {
    handle: 'fine-art-greeting-card',
    selectedOrFirstAvailableVariant: variants[0],
    variants: {nodes: variants},
  };
  const storefront = fakeStorefront('US', () => ({
    product: {
      variants: {
        nodes: [
          {availableForSale: true, id: variants[0].id},
          {availableForSale: false, id: variants[1].id},
        ],
      },
    },
  }));
  const reached = await withVariantReach(storefront, page);

  assert.deepEqual(storefront.calls[0].variables, {
    country: 'CY',
    handle: 'fine-art-greeting-card',
  });
  assert.equal(reached.selectedOrFirstAvailableVariant.outOfReach, true);
  assert.deepEqual(
    reached.variants.nodes.map((entry) => entry.outOfReach),
    [true, undefined],
  );

  const cyprus = fakeStorefront('CY', () => assert.fail('no query'));
  assert.equal(await withVariantReach(cyprus, page), page);
});

test('delivery choices are the checkout countries, sorted by name', async () => {
  const storefront = fakeStorefront('US', () => ({
    localization: {
      availableCountries: [
        {isoCode: 'US'},
        {isoCode: 'CY'},
        {isoCode: 'AT'},
        {isoCode: 'ZZ'},
      ],
    },
  }));
  assert.deepEqual(await deliveryCountryChoices(storefront), [
    {code: 'AT', name: 'Austria'},
    {code: 'CY', name: 'Cyprus'},
    {code: 'US', name: 'United States'},
  ]);
  assert.equal(storefront.calls[0].cache, 'long');
});

// Decision D6 (docs/us-market/status.md): structured data follows a US
// buyer's market when the item ships there, else the default market.
const usd = (id, availableForSale, amount = '41.00') => ({
  ...variant(id, availableForSale),
  price: {amount, currencyCode: 'USD'},
});
const offerOf = (schema) => schema.offers ?? schema.hasVariant[0].offers;

test('a US buyer who can buy the item gets USD offers and US returns', () => {
  // Your Sky: the unframed map ships to the US, the framed one doesn't.
  const framed = usd(2, false, '103.00');
  const variants = markOutOfReachVariants(
    [usd(1, true), framed],
    new Set([framed.id]),
    new Map([[framed.id, {amount: '89.99', currencyCode: 'EUR'}]]),
  );
  const view = structuredDataView('US', variants);
  assert.equal(view.market, 'US');
  // The framed map is not offered to the US.
  assert.deepEqual(
    view.variants.map((entry) => entry.availableForSale),
    [true, false],
  );
  const offer = offerOf(
    productSchema({
      availableForSale: true,
      market: view.market,
      description: 'A star map.',
      productType: 'Art Prints',
      title: 'Your Sky',
      url: 'https://shopclaramendes.com/your-sky',
      variants: view.variants,
    }),
  );
  assert.equal(offer.priceCurrency, 'USD');
  assert.equal(offer.price, '41.00');
  // No static US rate, so no shipping block (Google requires a rate in
  // one); the USD feed states the US fee and window.
  assert.equal(offer.shippingDetails, undefined);
  assert.deepEqual(offer.hasMerchantReturnPolicy.applicableCountry, ['US']);
});

test('a US buyer of a Printful museum blanket gets no rate-less shipping block', () => {
  const offer = offerOf(
    productSchema({
      availableForSale: true,
      market: 'US',
      description: 'A throw blanket.',
      productType: 'Blankets',
      productHandle: 'irises-blanket',
      printfulTechnique: 'sublimation',
      title: 'Irises Throw Blanket',
      url: 'https://shopclaramendes.com/products/irises-blanket',
      variants: [usd(1, true, '64.99')],
    }),
  );
  // Its 7–20 day US window is in the USD Printful feed (merchantFeed tests).
  assert.equal(offer.shippingDetails, undefined);
  assert.equal(offer.priceCurrency, 'USD');
});

test('a US buyer of an item that does not ship there reads the Cyprus offer', () => {
  const card = usd(1, false, '9.00');
  const reached = markOutOfReachVariants(
    [card],
    new Set([card.id]),
    new Map([[card.id, {amount: '7.20', currencyCode: 'EUR'}]]),
  );
  const view = structuredDataView('US', reached);
  assert.equal(view.market, null);
  const offer = offerOf(
    productSchema({
      availableForSale: view.variants.some((v) => v.availableForSale),
      market: view.market,
      description: 'A folded fine-art card.',
      productType: 'Art Prints',
      title: 'Nissaka Greeting Card',
      url: 'https://shopclaramendes.com/products/nissaka-greeting-card',
      variants: view.variants,
    }),
  );
  assert.equal(offer.priceCurrency, 'EUR');
  assert.equal(offer.price, '7.20');
  assert.equal(offer.availability, 'https://schema.org/InStock');
  // The Cyprus offer never names the US as a destination or return country.
  for (const block of [offer.shippingDetails ?? []].flat()) {
    const countries = block.shippingDestination.map((d) => d.addressCountry);
    assert.ok(countries.includes('CY') && !countries.includes('US'));
  }
  assert.ok(!offer.hasMerchantReturnPolicy.applicableCountry.includes('US'));
});

test('every other buyer keeps the default-market structured data exactly', () => {
  const card = variant(1, false);
  const reached = markOutOfReachVariants(
    [card, variant(2, true)],
    new Set([card.id]),
    new Map([[card.id, {amount: '7.20', currencyCode: 'EUR'}]]),
  );
  for (const country of ['CY', 'DE', 'PL', 'JP', null]) {
    const view = structuredDataView(country, reached);
    assert.equal(view.market, null, String(country));
    assert.deepEqual(view.variants, defaultMarketVariants(reached));
  }
});

test('withVariantReach keeps the Cyprus price of an out-of-reach variant', async () => {
  const variants = [usd(1, false, '9.00')];
  const storefront = fakeStorefront('US', () => ({
    product: {
      variants: {
        nodes: [
          {
            availableForSale: true,
            id: variants[0].id,
            price: {amount: '7.20', currencyCode: 'EUR'},
          },
        ],
      },
    },
  }));
  const reached = await withVariantReach(storefront, {
    handle: 'fine-art-greeting-card',
    selectedOrFirstAvailableVariant: variants[0],
    variants: {nodes: variants},
  });
  assert.deepEqual(reached.variants.nodes[0].defaultMarketPrice, {
    amount: '7.20',
    currencyCode: 'EUR',
  });
  assert.equal(reached.selectedOrFirstAvailableVariant.outOfReach, true);
});
