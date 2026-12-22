import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';

import {
  cartCreateLines,
  isMissingCartResult,
  recreateMissingCart,
} from '../app/lib/cartRecovery.ts';
import {
  applyMarketSelection,
  MARKET_ERROR_PARAM,
  processMarketSelectionRequest,
} from '../app/lib/markets.server.ts';

const read = (path) =>
  readFile(new URL(`../${path}`, import.meta.url), 'utf8').then((text) =>
    text.replace(/\r\n/g, '\n'),
  );

// The answer the live shop gave on 22 December 2026 for a cookie naming a
// cart that is gone.
const missing = {
  cart: null,
  userErrors: [
    {
      code: 'INVALID',
      field: ['cartId'],
      message: 'The specified cart does not exist.',
    },
  ],
};

test('only an error about the cart itself counts as a missing cart', () => {
  assert.equal(isMissingCartResult(missing), true);
  assert.equal(isMissingCartResult({...missing, cart: {id: 'new'}}), true);
  assert.equal(isMissingCartResult(null), false);
  assert.equal(isMissingCartResult({cart: {id: '1'}, userErrors: []}), false);
  assert.equal(
    isMissingCartResult({
      userErrors: [{field: ['lines', '0', 'merchandiseId']}, {field: null}],
    }),
    false,
  );
});

test('a change to a paid or expired cart starts a new one', async () => {
  let created = 0;
  const fresh = {cart: {id: 'gid://shopify/Cart/new'}, userErrors: []};
  const create = async () => {
    created += 1;
    return fresh;
  };

  assert.equal(await recreateMissingCart(missing, create), fresh);
  assert.equal(created, 1);

  const refused = {cart: {id: '1'}, userErrors: [{field: ['lines']}]};
  assert.equal(await recreateMissingCart(refused, create), refused);
  assert.equal(created, 1, 'a normal refusal never replaces the cart');
});

test('lines for a new cart carry no optimistic data', () => {
  const [line] = cartCreateLines([
    {
      attributes: [{key: '_sky', value: 'x'}],
      merchandiseId: 'gid://shopify/ProductVariant/1',
      quantity: 2,
      selectedVariant: {id: 'gid://shopify/ProductVariant/1'},
    },
  ]);
  assert.deepEqual(JSON.parse(JSON.stringify(line)), {
    attributes: [{key: '_sky', value: 'x'}],
    merchandiseId: 'gid://shopify/ProductVariant/1',
    quantity: 2,
  });
});

test('a delivery country can be chosen after an order was paid', async () => {
  const saved = new Map();
  const selection = await applyMarketSelection({
    cart: {
      create: async ({buyerIdentity}) => ({
        cart: {buyerIdentity, id: 'gid://shopify/Cart/new'},
      }),
      get: async () => assert.fail('the new cart already names its country'),
      updateBuyerIdentity: async () => missing,
    },
    country: 'DE',
    session: {set: (key, value) => saved.set(key, value)},
  });
  assert.equal(selection.ok, true);
  assert.equal(selection.result.cart.id, 'gid://shopify/Cart/new');
  assert.equal(saved.get('marketCountry'), 'DE');
});

function chooseCountry(cart, redirectTo) {
  const body = new FormData();
  body.set('country', 'DE');
  body.set('redirectTo', redirectTo);
  return processMarketSelectionRequest({
    availableCountries: ['DE'],
    cart: {setCartId: () => new Headers(), ...cart},
    request: new Request('https://shopclaramendes.com/locale', {
      body,
      method: 'POST',
    }),
    session: {commit: async () => 'session=1', set: () => {}},
  });
}

test('the failed-choice flag does not outlive the next choice', async () => {
  const flagged = `/products/x?Size=8&${MARKET_ERROR_PARAM}=1`;
  const accepted = await chooseCountry(
    {
      updateBuyerIdentity: async (buyerIdentity) => ({
        cart: {buyerIdentity, id: '1'},
      }),
    },
    flagged,
  );
  assert.equal(accepted.destination, '/products/x?Size=8');

  // Refused again: flagged once, not twice.
  const refused = await chooseCountry(
    {updateBuyerIdentity: async () => ({errors: [{}]})},
    flagged,
  );
  assert.equal(refused.destination, flagged);
});

test('a Shopify outage returns to the page instead of throwing', async (t) => {
  t.mock.method(console, 'error', () => {});
  const outage = await chooseCountry(
    {
      updateBuyerIdentity: async () => {
        throw new Error('Storefront unavailable');
      },
    },
    '/products/x',
  );
  assert.equal(outage.ok, false);
  assert.equal(outage.destination, `/products/x?${MARKET_ERROR_PARAM}=1`);
});

test('a dropped connection never replaces the page', async () => {
  // React Router shows the root error page for a failed fetcher request, so
  // cart changes answer in clientAction and suggestions use a plain fetch.
  const route = await read('app/routes/cart.tsx');
  assert.match(route, /export async function clientAction\(/);
  assert.match(route, /if \(error instanceof Response\) throw error;/);
  assert.match(
    route,
    /\{errors: \[\{message: CART_CONNECTION_MESSAGE\}\]\},\n\s*\{status: 503\}/,
  );
  const suggestions = await read('app/components/CartRecommendations.tsx');
  assert.doesNotMatch(suggestions, /useFetcher/);
  assert.match(suggestions, /\.catch\(/);
});

test('a change with no room for its own message uses the notice', async () => {
  const button = await read('app/components/AddToCartButton.tsx');
  assert.match(button, /else if \(!showErrors\) \{\n\s*showCartNotice\(message\)/);
  const guard = await read('app/components/CartConnectionGuard.tsx');
  assert.match(guard, /addEventListener\(CART_NOTICE_EVENT, onNotice\)/);
});
