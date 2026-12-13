import assert from 'node:assert/strict';
import test from 'node:test';
import {purchaseLabels} from '../app/lib/money.ts';

test('main and mobile add actions show the selected quantity at the current price', () => {
  const print = {amount: '26.99', currencyCode: 'EUR'};
  assert.deepEqual(purchaseLabels(print, 2), {
    main: 'Add to cart - €53.98',
    sticky: 'Add - €53.98',
  });
  assert.equal(purchaseLabels(print, 1).main, 'Add to cart - €26.99');
  assert.equal(purchaseLabels({...print, amount: '35.99'}, 2).sticky, 'Add - €71.98');
});

test('the total respects currency precision and the quantity limit', () => {
  assert.equal(
    purchaseLabels({amount: '19.9', currencyCode: 'USD'}, 99).main,
    'Add to cart - $1,970.10',
  );
  assert.equal(
    purchaseLabels({amount: '1500', currencyCode: 'JPY'}, 2).sticky,
    'Add - ¥3,000',
  );
});
