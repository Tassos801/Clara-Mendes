import assert from 'node:assert/strict';
import test from 'node:test';

import {YOUR_SKY_PAGE} from '../app/lib/featurePages.ts';
import {
  DELIVERY_EU_BUSINESS_DAYS,
  DELIVERY_INTERNATIONAL_BUSINESS_DAYS,
  DELIVERY_US_BUSINESS_DAYS,
  readsUsDelivery,
  shipsWithinUs,
  US_DOMESTIC_PRODUCT_TYPES,
} from '../app/lib/storefrontBasics.ts';

// docs/us-market/status.md, step A2: US buyers read Prodigi's US window;
// every other buyer keeps the EU + elsewhere wording unchanged.
test('the US window is Prodigi’s US estimate and the others are unchanged', () => {
  assert.equal(DELIVERY_US_BUSINESS_DAYS, '7–15');
  assert.equal(DELIVERY_EU_BUSINESS_DAYS, '5–10');
  assert.equal(DELIVERY_INTERNATIONAL_BUSINESS_DAYS, '7–20');
});

test('only US buyers of items that reach them read the US window', () => {
  assert.equal(readsUsDelivery({buyerCountry: 'US'}), true);
  assert.equal(readsUsDelivery({buyerCountry: ' us '}), true);
  for (const country of ['CY', 'DE', 'CA', 'JP', 'GB', '', null, undefined]) {
    assert.equal(readsUsDelivery({buyerCountry: country}), false, String(country));
  }
  // Out of reach (framed, cards, pots): keep the generic wording.
  assert.equal(readsUsDelivery({buyerCountry: 'US', shipsToBuyer: false}), false);
  // Printful activewear: US transit not verified yet.
  assert.equal(readsUsDelivery({buyerCountry: 'US', isApparel: true}), false);
  // Printful museum mugs, cushions and blankets: not verified either.
  assert.equal(readsUsDelivery({buyerCountry: 'US', printful: true}), false);
});

test('Your Sky keeps its EU wording and adds a US one', () => {
  const shipping = YOUR_SKY_PAGE.how.find((item) => item.usBody);
  assert.ok(shipping, 'Your Sky shipping item has a US body');
  assert.equal(
    shipping.body,
    'Each sky is printed for you after checkout, dispatched in 2–4 business days and delivered across the EU in 5–10, elsewhere in 7–20. Framed prints ship outside the EU to selected countries; checkout confirms yours.',
  );
  assert.match(shipping.usBody, /within the US in 7–15\./);
  assert.match(shipping.usBody, /dispatched in 2–4 business days/);
});

// A2b: only types a live quote showed leaving a US lab drop the duty note.
test('only quoted US-lab product types ship within the US', () => {
  assert.deepEqual([...US_DOMESTIC_PRODUCT_TYPES], [
    'Art Prints',
    'Canvas Art',
    'Personalised Art',
    'Phone Cases',
    // Counter-Diagonal clothing: Printful ships it from the US (2026-11-05).
    'Hoodies',
    'Sweatshirts',
    'T-Shirts',
    'Long Sleeve Shirts',
    'Hats',
    'Tote Bags',
    // Quiet Current: Printful ships US orders from the US (2026-11-05).
    'Yoga Leggings',
    'Sports Bra',
    'Biker Shorts',
    'Studio Top',
  ]);
  for (const type of US_DOMESTIC_PRODUCT_TYPES) {
    assert.equal(shipsWithinUs(type), true, type);
    assert.equal(shipsWithinUs(` ${type.toLowerCase()} `), true, type);
  }
  for (const type of ['Framed Art', 'Book Nooks', 'Plant Pots', 'Cards', 'Postcards', 'Mugs', '', null, undefined]) {
    assert.equal(shipsWithinUs(type), false, String(type));
  }
});
