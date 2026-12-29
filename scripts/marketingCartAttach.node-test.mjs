import assert from 'node:assert/strict';
import test from 'node:test';

import {marketingAttributionToAttach} from '../app/lib/marketingAttribution.ts';
import {attachMarketingCartAttributes} from '../app/lib/marketingCartAttach.server.ts';

const touch = {
  captured_at: '2027-01-01T00:00:00.000Z',
  landing_page: 'https://shopclaramendes.com/artists?gclid=click-1',
  source: 'google',
  gclid: 'click-1',
  utm_campaign: 'art',
};
const snapshot = {
  version: 1,
  session_id: 'session-1',
  current_page: 'https://shopclaramendes.com/cart',
  first_touch: touch,
  last_touch: touch,
};
const NOTE = {key: 'app.note:v1', value: '  Keep  spacing  '};

function cartClient(attributes, id = 'gid://shopify/Cart/1') {
  const updates = [];
  return {
    updates,
    get: async () => (id ? {id, attributes} : null),
    updateAttributes: async (next) => {
      updates.push(next);
      return {cart: {id, attributes: next}};
    },
  };
}

test('a cart filled before Accept gets the campaign, and keeps its own notes', async () => {
  const cart = cartClient([NOTE]);
  const result = await attachMarketingCartAttributes({
    cart,
    value: JSON.stringify(snapshot),
  });
  assert.equal(result.status, 200);
  assert.deepEqual(cart.updates[0][0], NOTE);
  const written = Object.fromEntries(
    cart.updates[0].map(({key, value}) => [key, value]),
  );
  assert.equal(written.clara_gclid, 'click-1');
  assert.equal(written.utm_campaign, 'art');
  assert.equal(written.clara_session_id, 'session-1');
});

test('nothing is written without a cart, a campaign, or on a second call', async () => {
  const attributed = cartClient([{key: 'clara_gclid', value: 'other'}]);
  const none = cartClient([], '');
  const unreadable = cartClient([]);
  const value = JSON.stringify(snapshot);
  assert.equal(
    (await attachMarketingCartAttributes({cart: attributed, value})).status,
    200,
  );
  assert.equal(
    (await attachMarketingCartAttributes({cart: none, value})).status,
    409,
  );
  assert.equal(
    (await attachMarketingCartAttributes({cart: unreadable, value: '{'}))
      .status,
    400,
  );
  for (const cart of [attributed, none, unreadable]) {
    assert.deepEqual(cart.updates, []);
  }
});

test('the browser asks only with consent, a filled cart and a known source', () => {
  const ask = (change = {}) =>
    marketingAttributionToAttach({
      cart: {id: 'gid://shopify/Cart/1', totalQuantity: 1, attributes: [NOTE]},
      consent: 'granted',
      readSnapshot: () => snapshot,
      ...change,
    });
  assert.equal(JSON.parse(ask()).last_touch.gclid, 'click-1');
  assert.equal(ask({consent: 'denied'}), '');
  assert.equal(ask({consent: 'unknown'}), '');
  assert.equal(ask({cart: null}), '');
  assert.equal(
    ask({cart: {id: 'gid://shopify/Cart/1', totalQuantity: 0, attributes: []}}),
    '',
  );
  assert.equal(
    ask({
      cart: {
        id: 'gid://shopify/Cart/1',
        totalQuantity: 1,
        attributes: [{key: 'clara_session_id', value: 'session-1'}],
      },
    }),
    '',
  );
  const direct = {...touch, source: 'direct'};
  assert.equal(
    ask({readSnapshot: () => ({...snapshot, last_touch: direct})}),
    '',
  );
  assert.equal(ask({readSnapshot: () => null}), '');
});
