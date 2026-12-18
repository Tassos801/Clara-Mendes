import assert from 'node:assert/strict';
import test from 'node:test';

import {lineChanges, recipientChanges} from '../app/lib/sentOrderChanges.ts';

const line = (id, count = 1, sep = ':') => ({reference: `line${sep}${id}`, count});

test('the same lines with the same counts are no change', () => {
  assert.deepEqual(lineChanges([line(1), line(2, 3)], [line(2, 3), line(1)]), []);
  // Cloudprinter's references use a dash.
  assert.deepEqual(lineChanges([line(11, 1, '-')], [line(11, 1, '-')]), []);
});

test('a line added, removed or recounted since the order was sent is named by its id', () => {
  assert.deepEqual(lineChanges([line(1), line(2)], [line(1)]), [
    "line 2 is not in the lab's order",
  ]);
  assert.deepEqual(lineChanges([line(1), line(2), line(3)], [line(1)]), [
    "lines 2, 3 are not in the lab's order",
  ]);
  assert.deepEqual(lineChanges([line(1)], [line(1), line(2)]), [
    "line 2 is in the lab's order but no longer in the Shopify order",
  ]);
  assert.deepEqual(lineChanges([line(1, 2)], [line(1, 1)]), [
    "line 1 has another quantity in the lab's order",
  ]);
  assert.deepEqual(lineChanges([line(1, 2), line(3)], [line(1), line(2)]), [
    "line 3 is not in the lab's order",
    "line 2 is in the lab's order but no longer in the Shopify order",
    "line 1 has another quantity in the lab's order",
  ]);
});

test('what the lab does not say is not compared', () => {
  // No line of ours in the lab's copy: nothing to compare with.
  assert.deepEqual(lineChanges([line(1)], []), []);
  assert.deepEqual(lineChanges([line(1)], [{reference: '', count: 1}]), []);
  assert.deepEqual(
    lineChanges([line(1)], [{reference: 'their own item', count: 1}]),
    [],
  );
  // A reference of theirs beside ours is ignored, not called "removed".
  assert.deepEqual(
    lineChanges([line(1)], [line(1), {reference: 'packing insert', count: 1}]),
    [],
  );
  // A count the lab does not give is not a different count.
  assert.deepEqual(lineChanges([line(1, 2)], [line(1, null)]), []);
  // One line the lab split in two still adds up.
  assert.deepEqual(lineChanges([line(1, 3)], [line(1, 1), line(1, 2)]), []);
});

const NOW = {
  name: 'Eva Papadopoulou',
  address: {
    line1: 'Ermou 10',
    townOrCity: 'Athens',
    stateOrCounty: null,
    postalOrZipCode: '105 63',
    countryCode: 'GR',
  },
};
const held = (address = {}, rest = {}) => ({
  name: 'Eva Papadopoulou',
  email: null,
  phoneNumber: null,
  address: {
    line1: 'Ermou 10',
    line2: null,
    postalOrZipCode: '10563',
    countryCode: 'GR',
    townOrCity: 'Athens',
    stateOrCounty: null,
    ...address,
  },
  ...rest,
});

test('the same recipient is no change, whatever the case, the spacing or the blanks', () => {
  assert.deepEqual(recipientChanges(NOW, held()), []);
  assert.deepEqual(
    recipientChanges(
      NOW,
      held(
        {line1: ' ermou  10 ', line2: '', countryCode: 'gr', stateOrCounty: ''},
        {name: 'EVA PAPADOPOULOU'},
      ),
    ),
    [],
  );
});

test('a changed recipient is named by field, never by value', () => {
  const changed = recipientChanges(
    NOW,
    held({line1: 'Stadiou 5', postalOrZipCode: '10564'}),
  );
  assert.deepEqual(changed, [
    "the recipient differs from the lab's order (street, postal code)",
  ]);
  assert.doesNotMatch(changed[0], /Ermou|Stadiou|1056|Eva|Athens/);
  assert.deepEqual(recipientChanges(NOW, held({}, {name: 'Nikos P.'})), [
    "the recipient differs from the lab's order (name)",
  ]);
  assert.deepEqual(
    recipientChanges(
      {...NOW, address: {...NOW.address, line2: 'Flat 3'}},
      held({townOrCity: 'Piraeus', countryCode: 'CY', stateOrCounty: 'Attica'}),
    ),
    [
      "the recipient differs from the lab's order (second address line, city, state or county, country)",
    ],
  );
});

test('a lab answer without a recipient or an address says nothing', () => {
  for (const nothing of [undefined, null, 'text', [], {}]) {
    assert.deepEqual(recipientChanges(NOW, nothing), []);
  }
  assert.deepEqual(recipientChanges(NOW, {address: null}), []);
  // Only the fields the answer carries are compared.
  assert.deepEqual(recipientChanges(NOW, {address: {line1: 'Ermou 10'}}), []);
  assert.deepEqual(recipientChanges(NOW, {address: {line1: 'Other'}}), [
    "the recipient differs from the lab's order (street)",
  ]);
});
