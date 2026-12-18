import assert from 'node:assert/strict';
import {
  ART_PRODUCT_CATALOG,
  isArtProductOnSale,
} from '../app/lib/artProductCatalog.ts';
import {
  buildCapsuleTagQuery,
  CAPSULES,
  getCapsuleBySlug,
  listShopCapsules,
  museumCapsuleProductTypes,
} from '../app/lib/capsules.ts';

// Five capsules, each mapping to exactly three catalog prints
assert.equal(CAPSULES.length, 5);
assert.deepEqual(
  CAPSULES.map((capsule) => capsule.slug).sort(),
  ['midnight-garden', 'neo-deco', 'patina-blue', 'quiet-form', 'sunlit-mosaic'],
);
for (const capsule of CAPSULES) {
  assert.equal(
    capsule.handles.length,
    3,
    `${capsule.slug} should contain 3 prints, got ${capsule.handles.length}`,
  );
}

// Slug lookup is case/whitespace tolerant and rejects unknown values
const quietForm = getCapsuleBySlug('quiet-form');
assert.ok(quietForm);
assert.deepEqual(quietForm.handles, [
  'quiet-form-i-art-print',
  'quiet-form-ii-art-print',
  'quiet-form-iii-art-print',
]);
assert.equal(getCapsuleBySlug(' Quiet-Form ')?.slug, 'quiet-form');
assert.equal(getCapsuleBySlug('not-a-capsule'), null);
assert.equal(getCapsuleBySlug(null), null);
assert.equal(getCapsuleBySlug(''), null);

// The storefront query filters by the capsule tag — tag is a supported
// product search field (handle is not; Shopify silently ignores it and
// would match the whole catalog).
assert.equal(buildCapsuleTagQuery(quietForm), 'tag:"Quiet Form"');
for (const capsule of CAPSULES) {
  const clause = buildCapsuleTagQuery(capsule);
  assert.ok(clause.startsWith('tag:"'), `unsupported filter field: ${clause}`);
  assert.ok(!clause.includes('handle:'), 'handle: is not a supported field');
}

// A museum collection's type tabs keep the collection only for a type it
// has a work on sale as. Bug of 18 Dec 2026: every released type kept it,
// so Floating World > Plant Pots opened an empty page (no pot in that
// collection; the twelve museum pots are Museum Masterpieces).
{
  const product = (collection, family, released = true) => ({
    collection,
    family,
    released,
  });
  const catalog = {
    collections: [
      {slug: 'floating-world', families: {}},
      {slug: 'museum-masterpieces', families: {}},
    ],
    products: [
      product('floating-world', 'blanket'),
      product('floating-world', 'cushion'),
      product('floating-world', 'plant-pot', false),
      product('museum-masterpieces', 'plant-pot'),
      product('museum-masterpieces', 'printful-mug'),
    ],
  };
  assert.deepEqual(museumCapsuleProductTypes('floating-world', catalog), [
    'Art Prints',
    'Cushions',
    'Blankets',
  ]);
  assert.deepEqual(museumCapsuleProductTypes('museum-masterpieces', catalog), [
    'Art Prints',
    'Mugs',
    'Plant Pots',
  ]);
  assert.deepEqual(museumCapsuleProductTypes('no-such-collection', catalog), [
    'Art Prints',
  ]);
}
// On the real catalogue: each type a museum collection keeps has a work of
// that collection on sale, so no kept tab can open an empty page.
for (const capsule of listShopCapsules().filter(({kind}) => kind === 'museum')) {
  const onSale = ART_PRODUCT_CATALOG.products.filter(
    (item) => item.collection === capsule.slug && isArtProductOnSale(item),
  );
  const types = museumCapsuleProductTypes(capsule.slug);
  assert.equal(types[0], 'Art Prints');
  assert.equal(types.length - 1, new Set(onSale.map(({family}) => family)).size);
}
assert.equal(
  museumCapsuleProductTypes('floating-world').includes('Plant Pots'),
  ART_PRODUCT_CATALOG.products.some(
    (item) =>
      item.collection === 'floating-world' &&
      item.family === 'plant-pot' &&
      isArtProductOnSale(item),
  ),
);
