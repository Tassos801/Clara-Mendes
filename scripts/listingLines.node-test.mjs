import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LINE_ORDER,
  artworkKey,
  productLine,
  rotateByLine,
  wideCards,
} from '../app/lib/listingLines.ts';

const p = (handle, productType) => ({handle, productType});
const handles = (list) => list.map(({handle}) => handle);

test('product types map to the lines the shop rotates through', () => {
  assert.deepEqual(LINE_ORDER, [
    'throws',
    'prints',
    'mugs',
    'nooks',
    'cushions',
    'clothing',
    'pots',
    'puzzles',
    'cases',
    'framed',
    'socks',
    'canvas',
    'sky',
    'cards',
    'other',
  ]);
  for (const [type, line] of [
    ['Blankets', 'throws'],
    ['Art Prints', 'prints'],
    ['Mugs', 'mugs'],
    ['Book Nooks', 'nooks'],
    ['Cushions', 'cushions'],
    ['Studio Top', 'clothing'],
    ['Yoga Leggings', 'clothing'],
    ['Plant Pots', 'pots'],
    ['Jigsaw Puzzles', 'puzzles'],
    ['Phone Cases', 'cases'],
    ['Framed Art', 'framed'],
    ['Socks', 'socks'],
    ['Canvas Art', 'canvas'],
    ['Personalised Art', 'sky'],
    ['Cards', 'cards'],
    ['Postcards', 'cards'],
    ['Something new', 'other'],
    ['constructor', 'other'],
    [null, 'other'],
  ])
    assert.equal(productLine(p('x', type)), line, String(type));
  assert.equal(productLine({handle: 'x'}), 'other');
});

test('rotation alternates lines and keeps each line in its given order', () => {
  const input = [
    p('tank', 'Studio Top'),
    p('bra', 'Sports Bra'),
    p('nook-one', 'Book Nooks'),
    p('nook-two', 'Book Nooks'),
    p('pot-one', 'Plant Pots'),
    p('case', 'Phone Cases'),
    p('print-one', 'Art Prints'),
    p('print-two', 'Art Prints'),
    p('throw', 'Blankets'),
  ];
  const out = handles(rotateByLine(input));
  assert.deepEqual(out, [
    'throw',
    'print-one',
    'nook-one',
    'tank',
    'pot-one',
    'case',
    'print-two',
    'nook-two',
    'bra',
  ]);
  // Nothing lost, nothing duplicated, input untouched.
  assert.equal(new Set(out).size, input.length);
  assert.equal(input[0].handle, 'tank');
});

test('one artwork on many things does not fill the first screen', () => {
  assert.equal(artworkKey('the-great-wave-off-kanagawa-blanket'), 'the-great-wave-off-kanagawa');
  assert.equal(artworkKey('the-great-wave-off-kanagawa-framed-print'), 'the-great-wave-off-kanagawa');
  assert.equal(artworkKey('to-thine-own-self-quote-blanket'), 'to-thine-own-self');
  assert.equal(artworkKey('sunlit-mosaic-i-art-print'), 'sunlit-mosaic-i');

  const lines = [
    ['blanket', 'Blankets'],
    ['mug', 'Mugs'],
    ['cushion', 'Cushions'],
    ['socks', 'Socks'],
  ];
  const input = lines.flatMap(([suffix, type]) =>
    ['wave', 'irises', 'trellis', 'milkmaid'].map((art) => p(`${art}-${suffix}`, type)),
  );
  const out = handles(rotateByLine(input));
  assert.deepEqual(out.slice(0, 4), ['wave-blanket', 'irises-mug', 'trellis-cushion', 'milkmaid-socks']);
  assert.equal(new Set(out).size, input.length);
});

test('a list of one line, or of nothing, is a copy of the input', () => {
  assert.deepEqual(rotateByLine([]), []);
  // Same artwork twice in a row: the order of a single line is its own.
  const mugs = [p('wave-mug', 'Mugs'), p('wave-mug', 'Mugs'), p('irises-mug', 'Mugs')];
  const out = rotateByLine(mugs);
  assert.deepEqual(out, mugs);
  assert.notEqual(out, mugs);
});

test('a throw goes wide on a phone at most once in ten cards', () => {
  const room = {nodes: [{url: 'https://cdn.shopify.com/flat.jpg'}, {url: 'https://cdn.shopify.com/cm-x-throw-scene.jpg'}]};
  const list = Array.from({length: 60}, (_, i) => ({
    id: `p${i}`,
    productType: i % 3 === 0 ? 'Blankets' : 'Mugs',
    images: room,
  }));
  const at = [...wideCards(list)].map((id) => Number(id.slice(1)));
  assert.ok(at.length > 3);
  assert.ok(at[0] >= 10);
  for (let i = 1; i < at.length; i += 1) assert.ok(at[i] - at[i - 1] >= 10);
  assert.ok(at.every((i) => list[i].productType === 'Blankets'));
  // A longer list keeps the wide cards it had: nothing jumps on loading more.
  assert.deepEqual([...wideCards(list.slice(0, 30))], [...wideCards(list)].filter((id) => Number(id.slice(1)) < 30));
  assert.equal(wideCards(list.map((card) => ({...card, images: null}))).size, 0);
});
