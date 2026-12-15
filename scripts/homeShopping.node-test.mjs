import assert from 'node:assert/strict';
import test from 'node:test';
import {HOME_HANDLES, homeSelection} from '../app/lib/homeSelection.ts';
import {singleItemEstimate} from '../app/lib/money.ts';
import {printfulShippingFee} from '../app/lib/printfulShipping.ts';

const money = (amount, currencyCode = 'EUR') => ({amount, currencyCode});
function item(handle, productType, price) {
  return {
    handle,
    productType,
    title: handle,
    tags: [],
    vendor: 'Clara Mendes',
    images: {
      nodes: [
        {url: 'https://cdn.shopify.com/art.webp'},
        {url: 'https://cdn.shopify.com/art-scene.jpg?v=2'},
        {url: 'https://cdn.shopify.com/01-assembled.jpg?v=2'},
      ],
    },
    variants: {nodes: [{availableForSale: true, price}]},
  };
}

test('the featured room photo and gift images follow the sellable selection', () => {
  const throwProduct = item(
    HOME_HANDLES.throwHandle,
    'Blankets',
    money('51.99'),
  );
  const mug = item(HOME_HANDLES.mugHandle, 'Mugs', money('24.99'));
  const puzzle = item(
    HOME_HANDLES.puzzleHandle,
    'Jigsaw Puzzles',
    money('39.99'),
  );
  const picks = homeSelection({throwProduct, mug, puzzle});
  assert.equal(picks.featured.image, throwProduct.images.nodes[1]);
  assert.equal(picks.featured.price.amount, '51.99');
  assert.equal(picks.underForty, true);
  assert.deepEqual(
    picks.gifts.map((g) => g.image),
    [mug.images.nodes[1], puzzle.images.nodes[2]],
  );
  puzzle.variants.nodes[0].price = money('40.00');
  assert.equal(homeSelection({mug, puzzle}).underForty, false);
  mug.variants.nodes[0].price = money('28.00', 'USD');
  assert.equal(homeSelection({mug, puzzle: null}).underForty, false);
  puzzle.variants.nodes[0].availableForSale = false;
  assert.deepEqual(
    homeSelection({mug, puzzle}).gifts.map((g) => g.handle),
    [mug.handle],
  );
  const alternate = item(
    HOME_HANDLES.alternateHandle,
    'Mugs',
    money('28.00', 'USD'),
  );
  const us = homeSelection({mug, puzzle, alternate});
  assert.deepEqual(
    us.gifts.map((g) => g.handle),
    [mug.handle, alternate.handle],
  );
  assert.equal(us.underForty, false);
});

test('missing, wrong, sold out or newly multi-variant heroes keep the seasonal fallback', () => {
  assert.deepEqual(homeSelection(null), {
    featured: null,
    gifts: [],
    underForty: false,
  });
  const base = item(HOME_HANDLES.throwHandle, 'Blankets', money('51.99'));
  const [v] = base.variants.nodes;
  for (const delta of [
    {handle: 'another-blanket'},
    {images: {nodes: []}},
    {variants: {nodes: []}},
    {variants: {nodes: [v, v]}},
    {variants: {nodes: [{...v, availableForSale: false}]}},
    {variants: {nodes: [{...v, price: money('NaN')}]}},
  ])
    assert.equal(
      homeSelection({throwProduct: {...base, ...delta}}).featured,
      null,
    );
});

test('the cushion quote follows the buyer and the selected filling', () => {
  const cushion = {
    handle: 'landscape-with-two-poplars-cushion',
    productType: 'Cushions',
  };
  for (const [value, amount] of [
    ['Cover only', '44.99'],
    ['With insert', '64.99'],
  ]) {
    const price = money(amount);
    const variant = {price, selectedOptions: [{name: 'Filling', value}]};
    const fee = printfulShippingFee(cushion, variant, 'CY');
    const estimate = singleItemEstimate(price, fee, 1);
    assert.ok(estimate);
    assert.equal(
      estimate.total,
      '€' + (Number(amount) + Number(fee.amount)).toFixed(2),
    );
    assert.equal(
      singleItemEstimate(price, printfulShippingFee(cushion, variant, 'US'), 1),
      null,
    );
  }
});

test('show a single-piece estimate only for a valid price and matching currency', () => {
  const price = money('51.99');
  assert.deepEqual(singleItemEstimate(price, money('6.70'), 1), {
    shipping: '€6.70',
    total: '€58.69',
  });
  assert.deepEqual(
    singleItemEstimate(money('57', 'USD'), money('8.29', 'USD'), 1),
    {shipping: '$8.29', total: '$65.29'},
  );
  assert.equal(singleItemEstimate(price, money('6.70'), 2), null);
  for (const fee of [
    null,
    money('8.29', 'USD'),
    money('-1'),
    money(''),
    money('NaN'),
  ]) {
    assert.equal(singleItemEstimate(price, fee, 1), null);
  }
});
