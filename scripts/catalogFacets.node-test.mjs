import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {
  buildCollectionProductFilters,
  buildProductsSearchQuery,
  hasCardFacets,
  listingCurrency,
  matchesCardFacets,
  normalizeSingleProductTypeSearch,
  parseFacetSelection,
} from '../app/lib/catalogFacets.ts';

const supported = ['Art Prints'];

test('keeps a single supported product category', () => {
  assert.equal(
    normalizeSingleProductTypeSearch(
      new URLSearchParams('type=Art+Prints&capsule=quiet-form'),
      supported,
    ),
    null,
  );
});

test('clears legacy multi-category state and pagination', () => {
  const normalized = normalizeSingleProductTypeSearch(
    new URLSearchParams(
      'type=Art+Prints&type=Framed+Art&capsule=quiet-form&cursor=abc',
    ),
    supported,
  );

  assert.equal(normalized?.toString(), 'capsule=quiet-form');
});

test('clears unsupported product categories', () => {
  const normalized = normalizeSingleProductTypeSearch(
    new URLSearchParams('type=Framed+Art&sort=price-asc'),
    supported,
  );

  assert.equal(normalized?.toString(), 'sort=price-asc');
});

test('price fields accept cents and reject a maximum below the minimum', () => {
  const source = readFileSync(
    new URL('../app/components/CatalogFilterPanel.tsx', import.meta.url), 'utf8',
  );
  assert.equal(source.match(/step="any"/g)?.length, 2);
  assert.ok(source.includes("min={minInput || '0'}"));
  const selection = parseFacetSelection(new URLSearchParams('min=24.99&max=26.99'));
  assert.equal(selection.priceMin, 24.99);
  assert.equal(selection.priceMax, 26.99);
});

const select = (query) => parseFacetSelection(new URLSearchParams(query));
const card = (currencyCode, ...variants) => ({
  id: 'gid://shopify/Product/1',
  priceRange: {minVariantPrice: {amount: '26.99', currencyCode}},
  sizeVariants: {
    nodes: variants.map(([amount, availableForSale = true]) => ({
      availableForSale,
      price: {amount, currencyCode},
    })),
  },
});

test('Shopify never filters on price or stock: it reads euros and hidden sizes', () => {
  const selection = select('min=25&max=30&available=1&type=Mugs');
  assert.equal(buildProductsSearchQuery(selection), '(product_type:"Mugs")');
  assert.deepEqual(buildCollectionProductFilters(selection), [{productType: 'Mugs'}]);
  assert.equal(buildProductsSearchQuery(select('min=25')), undefined);
  assert.equal(hasCardFacets(selection), true);
  assert.equal(hasCardFacets(select('max=0')), true);
  assert.equal(hasCardFacets(select('type=Mugs')), false);
});

test('the price filter reads the prices on the card, in its own currency', () => {
  const mug = card('USD', ['28.00']);
  assert.equal(matchesCardFacets(mug, select('min=27&max=29')), true);
  assert.equal(matchesCardFacets(mug, select('max=25')), false);
  // One size has to fall inside the range; the gap between two sizes is empty.
  const print = card('EUR', ['26.99'], ['35.99'], ['44.99'], ['145.79', false]);
  assert.equal(matchesCardFacets(print, select('min=40')), true);
  assert.equal(matchesCardFacets(print, select('min=28&max=34')), false);
  // The size that is not on sale never matches.
  assert.equal(matchesCardFacets(print, select('min=90')), false);
  // Nothing to buy: the price on the card is the product's lowest.
  const gone = card('EUR', ['26.99', false]);
  assert.equal(matchesCardFacets(gone, select('max=30')), true);
  assert.equal(matchesCardFacets(gone, select('min=30')), false);
  assert.equal(matchesCardFacets({id: '1'}, select('min=1')), false);
});

test('"In stock only" leaves out what the buyer cannot be sent', () => {
  const pot = card('USD', ['30.00', false]);
  assert.equal(matchesCardFacets(pot, select('available=1')), false);
  assert.equal(matchesCardFacets(pot, select('')), true);
  assert.equal(matchesCardFacets(card('USD', ['30.00']), select('available=1')), true);
});

test('the price fields name the currency of the listed prices', () => {
  assert.equal(listingCurrency([card('USD', ['28.00'])]), 'USD');
  assert.equal(listingCurrency([]), null);
});
