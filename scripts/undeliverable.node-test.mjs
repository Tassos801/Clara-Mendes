import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

import {matchesCardFacets} from '../app/lib/catalogFacets.ts';
import {
  nothingBuyable,
  nothingShipsHere,
  structuredDataView,
} from '../app/lib/deliveryReach.ts';
import {
  withDeliveryReach,
  withVariantReach,
} from '../app/lib/deliveryReach.server.ts';
import {MARKET_COUNTRIES, deliversTo} from '../app/lib/markets.ts';
import {
  cardQuickAddMode,
  deriveCardPricing,
  formatCardPriceLabel,
} from '../app/lib/productCardPricing.ts';
import {printSizeAvailabilityCopy} from '../app/lib/productSizePresentation.ts';
import {toughCaseOfferAvailable} from '../app/lib/toughCase.ts';
import {
  withdrawOffers,
  withdrawOffersWhereUndeliverable,
} from '../app/lib/undeliverable.ts';

const read = (file) =>
  readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const eur = (amount) => ({amount, currencyCode: 'EUR'});
const print = () => ({
  __typename: 'Product',
  id: 'gid://shopify/Product/1',
  availableForSale: true,
  handle: 'irises-art-print',
  priceRange: {minVariantPrice: eur('29.99')},
  sizeVariants: {
    nodes: [
      {id: 'v1', availableForSale: true, price: eur('29.99')},
      {id: 'v2', availableForSale: true, price: eur('49.99')},
      // Staged: priced in Shopify, on sale nowhere.
      {id: 'v3', availableForSale: false, price: eur('9.99')},
    ],
  },
});

/** Shopify for a country in no market: it answers as for Cyprus. */
function fakeStorefront(country, answer) {
  const calls = [];
  const storefront = {
    calls,
    i18n: {country, language: 'EN'},
    CacheLong: () => 'long',
    async query(document, options = {}) {
      calls.push(options.variables ?? {});
      return answer(options.variables ?? {});
    },
  };
  withdrawOffersWhereUndeliverable(storefront);
  return storefront;
}

test('the UK is the one country the shop names but cannot deliver to', () => {
  assert.deepEqual(
    MARKET_COUNTRIES.map(({code}) => code).filter((code) => !deliversTo(code)),
    ['GB'],
  );
});

test('nothing in an answer stays for sale, and what was is out of reach', () => {
  const source = {product: print(), errors: [new Error('kept')], none: null};
  const answer = withdrawOffers(source);
  assert.equal(answer.product.availableForSale, false);
  assert.deepEqual(
    answer.product.sizeVariants.nodes.map((variant) => [
      variant.availableForSale,
      variant.outOfReach ?? false,
    ]),
    [
      [false, true],
      [false, true],
      [false, false],
    ],
  );
  assert.equal(answer.errors[0], source.errors[0]);
  // The answer may be Shopify's cached one: it is copied, never edited.
  assert.equal(source.product.availableForSale, true);
});

test('only an undeliverable buyer reads it, and only on shop pages', async () => {
  const forSale = async (country, variables) => {
    const storefront = fakeStorefront(country, () => ({product: print()}));
    const data = await storefront.query('query', {variables});
    return data.product.availableForSale;
  };
  for (const country of ['CY', 'DE', 'US', 'CA', 'JP']) {
    assert.equal(await forSale(country), true, country);
  }
  assert.equal(await forSale('GB'), false);
  assert.equal(await forSale('GB', {country: 'GB'}), false);
  // The feeds and the Cyprus re-reads name their own country.
  assert.equal(await forSale('GB', {country: 'CY'}), true);
  assert.equal(await forSale('GB', {country: 'US'}), true);
  // Cart lines can still go to an address abroad at checkout.
  assert.equal(await forSale('GB', {cartId: 'gid://shopify/Cart/1'}), true);
});

test('a UK card says it does not ship and keeps its price', async () => {
  const storefront = fakeStorefront('GB', (variables) =>
    variables.ids ? {nodes: [print()]} : {products: {nodes: [print()]}},
  );
  const data = await storefront.query('query');
  const [card] = await withDeliveryReach(storefront, data.products.nodes);
  assert.equal(card.notShippedTo, 'the United Kingdom');
  assert.equal(nothingBuyable(card), true);
  assert.equal(
    cardQuickAddMode(card, card.sizeVariants.nodes[0]),
    'unavailable',
  );
  // The same label as in Cyprus: the staged 9.99 size never sets the price.
  assert.equal(formatCardPriceLabel(deriveCardPricing(print())), 'From €29.99');
  assert.equal(formatCardPriceLabel(deriveCardPricing(card)), 'From €29.99');
  const range = (priceMin, priceMax) =>
    matchesCardFacets(card, {
      available: false,
      priceMax,
      priceMin,
      productTypes: [],
      vendors: [],
    });
  assert.equal(range(45, 55), true);
  assert.equal(range(5, 15), false);
});

test('a UK product page offers nothing, past the first 100 variants too', async () => {
  const nodes = Array.from({length: 130}, (_, index) => ({
    id: `v${index}`,
    availableForSale: true,
    price: eur('59.99'),
  }));
  const storefront = fakeStorefront('GB', () => ({
    product: {
      handle: 'hoodie',
      selectedOrFirstAvailableVariant: nodes[120],
      variants: {nodes: nodes.slice(0, 100)},
    },
  }));
  const {product} = await storefront.query('query', {variables: {}});
  const reached = await withVariantReach(storefront, product);
  assert.equal(nothingShipsHere(reached.variants.nodes), true);
  assert.equal(reached.selectedOrFirstAvailableVariant.outOfReach, true);
  assert.equal(
    reached.selectedOrFirstAvailableVariant.availableForSale,
    false,
  );
  // Search engines still read what Cyprus can buy, in euros.
  const schema = structuredDataView('GB', reached.variants.nodes);
  assert.equal(schema.market, null);
  assert.ok(schema.variants.every((variant) => variant.availableForSale));
});

test('nothingShipsHere needs every variant out of reach', () => {
  const here = {availableForSale: true};
  const abroad = {availableForSale: false, outOfReach: true};
  const soldOut = {availableForSale: false};
  assert.equal(nothingShipsHere([abroad, soldOut]), true);
  assert.equal(nothingShipsHere([here, abroad]), false);
  assert.equal(nothingShipsHere([soldOut]), false);
  assert.equal(nothingShipsHere([]), false);
});

test('sizes on sale elsewhere are named, staged ones are not', () => {
  const size = (value, flags) => ({
    selectedOptions: [{name: 'Size', value}],
    availableForSale: false,
    ...flags,
  });
  assert.equal(
    printSizeAvailabilityCopy([
      size('8 × 10 in', {outOfReach: true}),
      size('16 × 20 in', {outOfReach: true}),
      size('20 × 24 in'),
    ]),
    'Choose 8 × 10 in, 16 × 20 in.',
  );
  // A buyer who can have one size reads only that one, as before.
  assert.equal(
    printSizeAvailabilityCopy([
      size('8 × 10 in', {availableForSale: true}),
      size('16 × 20 in', {outOfReach: true}),
    ]),
    'Available in 8 × 10 in.',
  );
});

test('the phone case stays in stock for search engines', () => {
  assert.equal(
    toughCaseOfferAvailable({availableForSale: false, outOfReach: true}, false),
    true,
  );
});

test('the client is guarded where it is made, and the pages say why', () => {
  assert.match(
    read('app/lib/context.ts'),
    /withdrawOffersWhereUndeliverable\(hydrogenContext\.storefront\);/,
  );
  for (const file of [
    'app/routes/clothing.tsx',
    'app/routes/book-nooks.tsx',
  ]) {
    assert.match(read(file), /await withDeliveryReach\(context\.storefront,/);
  }
  assert.match(read('app/routes/gifts.tsx'), /We don&rsquo;t deliver to/);
});
