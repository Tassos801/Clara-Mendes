import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {normalizeSingleProductTypeSearch, parseFacetSelection, buildProductsSearchQuery} from '../app/lib/catalogFacets.ts';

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
  assert.equal(buildProductsSearchQuery(selection), 'variants.price:>=24.99 variants.price:<=26.99');
});
