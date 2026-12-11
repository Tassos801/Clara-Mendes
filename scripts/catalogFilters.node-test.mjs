import assert from 'node:assert/strict';
import extensionCatalog from '../data/art-product-extensions.json' with {type: 'json'};
import {
  computeSellableHandles,
  EXTENSION_COLLECTION_HANDLE,
  EXTENSION_RELEASE_FLAGS,
  featurePagePath,
  filterDemoProducts,
  hasReleasedExtensions,
  isDemoCollection,
  isDemoProduct,
  isFeaturePageHandle,
  isListedProduct,
  isReleasedExtensionHandle,
  isRetiredExtensionHandle,
  isStoreThemeProduct,
  isUnreleasedExtensionHandle,
  PHONE_CASE_HANDLE,
  orderShopProductTypes,
  PRODUCT_RELEASE_FLAGS,
  releasedExtensionProductTypes,
  RETIRED_STUDIO_PRODUCTS,
  shopProductTypes,
  SKY_PRODUCT_HANDLE,
} from '../app/lib/catalogFilters.ts';
import {releasedPrintHandles} from '../app/lib/printCatalog.ts';
import {releasedCuratedProducts} from '../app/lib/curatedProducts.ts';
import {
  releasedArtProductHandles,
  releasedArtProductTypes,
} from '../app/lib/artProductCatalog.ts';
import {stagedArtProducts} from './lib/staged-fixtures.mjs';

/**
 * Runs `fn` with the module's release flags temporarily replaced by
 * `overrides` (every key not in `overrides` is set to false), then restores
 * the exact prior state — so no assertion can leak flag state into another.
 * Note: SELLABLE_PRODUCT_HANDLES is memoised at module load and is NOT
 * affected; only the live-read helpers (hasReleasedExtensions,
 * isDemoCollection, isReleasedExtensionHandle) see the override.
 */
function withFlags(overrides, fn, flags = EXTENSION_RELEASE_FLAGS) {
  const saved = {...flags};
  for (const key of Object.keys(flags)) {
    flags[key] = Boolean(overrides[key]);
  }
  try {
    return fn();
  } finally {
    Object.assign(flags, saved);
  }
}

const greetingCard = {
  handle: 'fine-art-greeting-card',
  productType: 'Cards',
  tags: ['Clara Mendes Original', 'Art for Everyday Living'],
  title: 'Fine Art Greeting Card',
  vendor: 'Clara Mendes',
};

const stretchedCanvas = {
  handle: 'stretched-canvas-art-16x20',
  productType: 'Canvas Art',
  tags: ['Clara Mendes Original', 'Art for Everyday Living'],
  title: 'Stretched Canvas Art — 16 × 20 in',
  vendor: 'Clara Mendes',
};

const BLANKET_HANDLE = 'art-premium-fleece-blanket-30x40';
const FRAME_HANDLE = 'classic-framed-art-print-16x20';

const phoneCase = {
  handle: PHONE_CASE_HANDLE,
  productType: 'Phone Cases',
  tags: ['Clara Mendes Original', 'Art for Everyday Living'],
  title: 'Art Snap Phone Case',
  vendor: 'Clara Mendes',
};
const print = {
  handle: 'quiet-form-i-art-print',
  productType: 'Art Prints',
  tags: ['Clara Mendes Original', 'Quiet Form'],
  title: 'Quiet Form I Art Print',
  vendor: 'Clara Mendes',
};

// Every staged flag must point at a real extension family — a typo would
// make the release flip silently do nothing.
const extensionHandles = new Set(
  extensionCatalog.families.map((family) => family.handle),
);
for (const handle of Object.keys(EXTENSION_RELEASE_FLAGS)) {
  assert.ok(
    extensionHandles.has(handle),
    `${handle} is not an extension family handle`,
  );
}

// While the flag is false the phone case stays hidden everywhere, even
// though it carries on-theme tags and could be published by mistake.
assert.equal(isReleasedExtensionHandle(PHONE_CASE_HANDLE), false);
assert.equal(isStoreThemeProduct(phoneCase), false);
assert.equal(isDemoProduct(phoneCase), true);

// Every extension is gated. The retired complete framed-print product must not
// become sellable while the three-size frame-only replacement is unresolved.
assert.equal(isReleasedExtensionHandle(BLANKET_HANDLE), false);
assert.equal(isReleasedExtensionHandle(FRAME_HANDLE), false);
// Canvas released 2026-09-23. Cards and postcards were released on
// 2026-09-01 and retired on 2026-12-02 (owner: "Archive all 81").
assert.equal(hasReleasedExtensions(), true);
assert.equal(isReleasedExtensionHandle('stretched-canvas-art-16x20'), true);
// A released family is sellable on the storefront (PDP, search, grid)…
assert.equal(isStoreThemeProduct(stretchedCanvas), true);
assert.equal(isDemoProduct(stretchedCanvas), false);
assert.equal(isUnreleasedExtensionHandle('stretched-canvas-art-16x20'), false);
// …a retired one is not, even while Shopify still publishes it…
assert.deepEqual(RETIRED_STUDIO_PRODUCTS, [
  'fine-art-greeting-card',
  'fine-art-postcard',
]);
for (const handle of RETIRED_STUDIO_PRODUCTS) {
  assert.equal(isReleasedExtensionHandle(handle), false, handle);
  assert.equal(isUnreleasedExtensionHandle(handle), true, handle);
  assert.equal(isStoreThemeProduct({...greetingCard, handle}), false, handle);
  assert.equal(isListedProduct({...greetingCard, handle}), false, handle);
}
assert.deepEqual(filterDemoProducts([greetingCard, stretchedCanvas]), [
  stretchedCanvas,
]);
// …and only a released family's product type is offered by the shop's type
// filter: no "Cards" or "Postcards" tab is left behind.
// The Art Tough Phone Case (released 2026-09-30) is a standalone product,
// not an extension family, but the shop's type filter offers it too.
assert.deepEqual(releasedExtensionProductTypes(), [
  'Canvas Art',
  'Phone Cases',
  'Plant Pots',
]);
assert.deepEqual(releasedExtensionProductTypes({}, {}), []);
assert.equal(
  isStoreThemeProduct({
    ...print,
    handle: 'art-tough-phone-case',
    productType: 'Phone Cases',
  }),
  true,
);
assert.equal(isUnreleasedExtensionHandle('art-tough-phone-case'), false);
assert.equal(hasReleasedExtensions({}), false);

// A handle retired by an in-place rename (the calendar's previous edition)
// stays unlisted and stripped from the sitemap until the live record moves.
assert.equal(isRetiredExtensionHandle('clara-mendes-art-calendar-2026'), true);
assert.equal(
  isUnreleasedExtensionHandle('clara-mendes-art-calendar-2026'),
  true,
);
assert.equal(
  isStoreThemeProduct({
    ...greetingCard,
    handle: 'clara-mendes-art-calendar-2026',
  }),
  false,
);
assert.equal(isRetiredExtensionHandle('clara-mendes-art-calendar-2027'), false);
const releasedCount = Object.values(EXTENSION_RELEASE_FLAGS).filter(
  Boolean,
).length;
// Only the stretched canvas since the cards were retired.
assert.equal(releasedCount, 1);

// The launch prints are unaffected by the staging machinery.
assert.equal(isStoreThemeProduct(print), true);
const sellableToday = computeSellableHandles();
// 15 prints + released extensions + the released Your Sky star map + the
// released standalone products + every released print-catalog entry + every
// released museum family product. The counts are read from the catalogs so
// adding a print never needs an edit here; printCatalog.node-test.mjs and
// artProductPipeline.node-test.mjs own the gates.
const releasedCatalogCount =
  releasedPrintHandles().length + releasedArtProductHandles().length;
const releasedCuratedCount = releasedCuratedProducts().length;
const releasedProductCount = Object.values(PRODUCT_RELEASE_FLAGS).filter(
  Boolean,
).length;
assert.equal(
  sellableToday.size,
  15 +
    releasedCount +
    1 +
    releasedProductCount +
    releasedCatalogCount +
    releasedCuratedCount,
);
assert.ok(sellableToday.has('art-tough-phone-case'));
assert.ok(!sellableToday.has(FRAME_HANDLE));
assert.ok(!sellableToday.has(BLANKET_HANDLE));
assert.ok(!sellableToday.has(PHONE_CASE_HANDLE));

// Flipping a flag adds exactly that handle and keeps all 15 prints — the
// one-line storefront release described in docs/phone-case-release.md.
const sellableReleased = computeSellableHandles({[PHONE_CASE_HANDLE]: true});
assert.equal(
  sellableReleased.size,
  17 + releasedProductCount + releasedCatalogCount + releasedCuratedCount,
);
assert.ok(sellableReleased.has(PHONE_CASE_HANDLE));
assert.ok(sellableReleased.has('quiet-form-i-art-print'));
assert.ok(!sellableReleased.has(BLANKET_HANDLE));

// Handle matching is case-insensitive like every other filter here.
assert.equal(isReleasedExtensionHandle('Art-Snap-Phone-Case'), false);

// The Art for Everyday Living collection stays hidden when its sampled
// members are all unreleased.
assert.equal(
  isDemoCollection({
    handle: EXTENSION_COLLECTION_HANDLE,
    products: {nodes: [phoneCase]},
  }),
  true,
);

// The released canvas keeps the handle-only pre-query guard open, but an
// explicit empty Storefront API result must still redirect instead of
// exposing an indexable zero-product collection.
assert.equal(isDemoCollection({handle: EXTENSION_COLLECTION_HANDLE}), false);
assert.equal(
  isDemoCollection({
    handle: EXTENSION_COLLECTION_HANDLE,
    products: {nodes: []},
  }),
  true,
);
// With every release flag off the guard hides the Everyday collection, and
// any single future flag (the blanket here) is enough to open it again.
withFlags({}, () => {
  assert.equal(hasReleasedExtensions(), false);
  assert.equal(isDemoCollection({handle: EXTENSION_COLLECTION_HANDLE}), true);
});
withFlags({[BLANKET_HANDLE]: true}, () => {
  assert.equal(hasReleasedExtensions(), true);
  assert.equal(isDemoCollection({handle: EXTENSION_COLLECTION_HANDLE}), false);
});
// The helper restored the real state.
assert.equal(isReleasedExtensionHandle('stretched-canvas-art-16x20'), true);
assert.equal(isReleasedExtensionHandle('fine-art-greeting-card'), false);
assert.equal(isReleasedExtensionHandle(BLANKET_HANDLE), false);

// Quiet Current is retired (2026-11-06): its collection stays hidden even
// with a published member in the sample, and its products list nowhere.
assert.equal(isDemoCollection({handle: 'quiet-current'}), true);
assert.equal(
  isDemoCollection({
    handle: 'quiet-current',
    products: {
      nodes: [
        {
          handle: 'quiet-current-high-waist-leggings',
          productType: 'Yoga Leggings',
          vendor: 'Clara Mendes',
        },
      ],
    },
  }),
  true,
);
for (const handle of [
  'quiet-current-high-waist-leggings',
  'quiet-current-studio-bra',
  'quiet-current-high-waist-biker-shorts',
  'quiet-current-studio-tank',
]) {
  assert.equal(PRODUCT_RELEASE_FLAGS[handle], false, handle);
}

assert.equal(
  isDemoCollection({
    handle: EXTENSION_COLLECTION_HANDLE,
    products: {nodes: [print]},
  }),
  false,
);

// A Shopify collection sample containing the unreleased blanket is hidden,
// even if the product is accidentally published outside the storefront flag.
assert.equal(
  isDemoCollection({
    handle: EXTENSION_COLLECTION_HANDLE,
    products: {
      nodes: [
        {
          handle: BLANKET_HANDLE,
          productType: 'Blankets',
          tags: ['Clara Mendes Original', 'Art for Everyday Living'],
          title: 'Art Premium Fleece Blanket — 30 × 40 in',
          vendor: 'Clara Mendes',
        },
      ],
    },
  }),
  true,
);

// The personalised star map is staged behind its own flag map and follows
// the same dual gate as extensions: hidden from listings and the sitemap
// until flipped, sellable once flipped.
{
  const {
    hasReleasedPersonalised,
    isStagedPersonalisedHandle,
    isUnreleasedExtensionHandle: isUnreleasedStagedHandle,
    PERSONALISED_RELEASE_FLAGS,
    SKY_PRODUCT_HANDLE,
  } = await import('../app/lib/catalogFilters.ts');
  assert.equal(SKY_PRODUCT_HANDLE, 'your-sky-star-map');
  // Released 2026-09-01 after the sandbox E2E passed (runbook §5).
  assert.equal(PERSONALISED_RELEASE_FLAGS[SKY_PRODUCT_HANDLE], true);
  assert.equal(isStagedPersonalisedHandle(SKY_PRODUCT_HANDLE), true);
  assert.equal(isStagedPersonalisedHandle('quiet-form-i-art-print'), false);
  assert.equal(isUnreleasedStagedHandle(SKY_PRODUCT_HANDLE), false);
  assert.equal(
    computeSellableHandles(EXTENSION_RELEASE_FLAGS, {
      [SKY_PRODUCT_HANDLE]: false,
    }).has(SKY_PRODUCT_HANDLE),
    false,
  );
  assert.equal(
    computeSellableHandles(EXTENSION_RELEASE_FLAGS, {
      [SKY_PRODUCT_HANDLE]: true,
    }).has(SKY_PRODUCT_HANDLE),
    true,
  );
  assert.equal(hasReleasedPersonalised({[SKY_PRODUCT_HANDLE]: true}), true);
  assert.equal(hasReleasedPersonalised({[SKY_PRODUCT_HANDLE]: false}), false);
  assert.equal(
    isDemoProduct({
      handle: SKY_PRODUCT_HANDLE,
      productType: 'Personalised Art',
      tags: ['Clara Mendes Original'],
      title: 'Your Sky',
      vendor: 'Clara Mendes',
    }),
    false,
    'the released star map is sellable',
  );

  // The First Light birth poster stages beside the sky, independently
  // flagged and independently releasable.
  const {NATAL_PRODUCT_HANDLE} = await import('../app/lib/catalogFilters.ts');
  const {NATAL_PRODUCT_HANDLE: codecHandle} =
    await import('../app/lib/natal/products.ts');
  assert.equal(NATAL_PRODUCT_HANDLE, 'first-light-birth-poster');
  assert.equal(
    NATAL_PRODUCT_HANDLE,
    codecHandle,
    'flag map and natal codec must agree on the handle',
  );
  assert.equal(PERSONALISED_RELEASE_FLAGS[NATAL_PRODUCT_HANDLE], false);
  assert.equal(isStagedPersonalisedHandle(NATAL_PRODUCT_HANDLE), true);
  assert.equal(isUnreleasedStagedHandle(NATAL_PRODUCT_HANDLE), true);
  assert.equal(
    computeSellableHandles(EXTENSION_RELEASE_FLAGS, {
      [SKY_PRODUCT_HANDLE]: false,
      [NATAL_PRODUCT_HANDLE]: true,
    }).has(NATAL_PRODUCT_HANDLE),
    true,
    'the natal flag releases independently of the sky flag',
  );
  assert.equal(
    isDemoProduct({
      handle: NATAL_PRODUCT_HANDLE,
      productType: 'Personalised Art',
      tags: ['Clara Mendes Original'],
      title: 'First Light',
      vendor: 'Clara Mendes',
    }),
    true,
    'staged birth poster is not sellable while its flag is false',
  );
}

// A feature-page product is purchasable (PDP loader, cart) but never listed:
// grid, search, recommendations, recently viewed, products sitemap.
{
  const sky = {
    handle: SKY_PRODUCT_HANDLE,
    productType: 'Personalised Art',
    tags: ['Clara Mendes Original', 'personalised', 'gift'],
    title: 'Your Sky — a personalised star map',
    vendor: 'Clara Mendes',
  };
  assert.equal(isFeaturePageHandle(SKY_PRODUCT_HANDLE), true);
  assert.equal(isFeaturePageHandle('Your-Sky-Star-Map'), true);
  assert.equal(isFeaturePageHandle('quiet-form-i-art-print'), false);
  assert.equal(featurePagePath(SKY_PRODUCT_HANDLE), '/your-sky');
  assert.equal(featurePagePath('quiet-form-i-art-print'), null);
  assert.equal(isStoreThemeProduct(sky), true);
  assert.equal(isDemoProduct(sky), false);
  assert.equal(isListedProduct(sky), false);
  assert.equal(isListedProduct(print), true);
  assert.deepEqual(
    filterDemoProducts([print, sky, phoneCase]).map((p) => p.handle),
    [print.handle],
  );
}

// The shop's Product tabs: wall art first, then paper, then objects; a
// released museum family (Framed Art) gets its own tab, and a type the
// order does not know keeps its release order at the end.
{
  assert.deepEqual(
    orderShopProductTypes([
      'Cards',
      'Book Nooks',
      'Yoga Leggings',
      'Art Prints',
      'Framed Art',
      'Cards',
    ]),
    ['Art Prints', 'Framed Art', 'Cards', 'Book Nooks', 'Yoga Leggings'],
  );
  const staged = shopProductTypes({artProducts: stagedArtProducts()});
  assert.equal(staged.includes('Framed Art'), false);
  assert.deepEqual(releasedArtProductTypes(stagedArtProducts()), []);
  const live = shopProductTypes();
  // Hanger, acrylic and metal prints, cards and postcards were retired on
  // 2026-12-02: no family, extension or tab offers their types.
  assert.deepEqual(releasedArtProductTypes(), [
    'Framed Art',
    'Canvas Art',
    'Phone Cases',
    'Mugs',
    'Cushions',
    'Blankets',
    'Socks',
    // Five Museum Masterpieces puzzles, on sale since 2026-12-09.
    'Jigsaw Puzzles',
    // Twelve Museum Masterpieces plant pots, on sale since 2026-12-11.
    'Plant Pots',
  ]);
  assert.deepEqual(live, [
    'Art Prints',
    'Framed Art',
    'Canvas Art',
    'Phone Cases',
    'Mugs',
    'Cushions',
    'Blankets',
    'Socks',
    'Jigsaw Puzzles',
    'Plant Pots',
    'Book Nooks',
  ]);
  for (const type of [
    'Hanger Prints',
    'Acrylic Prints',
    'Metal Prints',
    'Cards',
    'Postcards',
  ])
    assert.ok(!live.includes(type), `${type} has no tab`);
  // Every family released again (no retired record) brings its tab back.
  const released = stagedArtProducts();
  for (const product of released.products) product.released = true;
  assert.deepEqual(
    shopProductTypes({artProducts: released}).slice(0, 12),
    [
      'Art Prints',
      'Framed Art',
      'Canvas Art',
      'Hanger Prints',
      'Acrylic Prints',
      'Metal Prints',
      'Cards',
      'Postcards',
      'Phone Cases',
      'Mugs',
      'Cushions',
      'Blankets',
    ],
  );
  assert.equal(new Set(live).size, live.length);
  for (const type of releasedExtensionProductTypes())
    assert.ok(live.includes(type), `${type} has a tab`);
}
