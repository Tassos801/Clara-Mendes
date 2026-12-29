import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

import {
  ART_PRODUCT_CATALOG,
  artProductPage,
  familyRetirement,
  isArtProductOnSale,
  releasedArtProductHandles,
  retiredArtProducts,
  validateArtProductCatalog,
} from '../app/lib/artProductCatalog.ts';
import {artProductCatalogForBrowser} from '../app/lib/artProductCatalogForBrowser.ts';
import {ART_REGISTRY, findArtwork} from '../app/lib/artRegistry.ts';
import * as shops from '../app/lib/artistShops.ts';
import {
  computeSellableHandles,
  EXTENSION_RELEASE_FLAGS,
  isListedProduct,
  isUnreleasedExtensionHandle,
  RETIRED_STUDIO_PRODUCTS,
} from '../app/lib/catalogFilters.ts';
import {
  PRINT_CATALOG,
  printHandle,
  releasedPrintHandles,
} from '../app/lib/printCatalog.ts';
import {
  isRetiredProductHandle,
  retiredProductLocation,
  retiredProductRedirect,
  retiredProductRedirects,
  SHOP_PATH,
} from '../app/lib/retiredProducts.ts';
import {
  familiesForStep,
  familyStatus,
  retiredFamilyNotice,
} from './lib/art-product-pipeline.mjs';

/**
 * The owner took five formats off sale on 2026-12-02 ("Archive all 81"):
 * in Floating World the greeting cards, postcards, hanger, acrylic and
 * metal prints; in Line and Colour the hanger, acrylic and metal prints;
 * and the studio's Fine Art Greeting Card and Fine Art Postcard.
 */
const RETIRED = {
  'floating-world': [
    'greeting-card',
    'postcard',
    'hanger-print',
    'acrylic-print',
    'metal-print',
  ],
  'line-and-colour': ['hanger-print', 'acrylic-print', 'metal-print'],
};
const DRAFT = 'chrysanthemum-hanger-print';
const artCollection = (slug, catalog = ART_PRODUCT_CATALOG) =>
  catalog.collections.find((entry) => entry.slug === slug);
/** The shipped catalog with the retired records removed where `pick` says. */
function broughtBack(pick = () => true) {
  const catalog = structuredClone(ART_PRODUCT_CATALOG);
  for (const collection of catalog.collections)
    for (const [family, config] of Object.entries(collection.families))
      if (config.retired && pick(collection.slug, family))
        delete config.retired;
  return catalog;
}

test('the catalog records who retired which family, when and in what words', () => {
  const recorded = Object.fromEntries(
    ART_PRODUCT_CATALOG.collections.flatMap((collection) => {
      const families = Object.entries(collection.families)
        .filter(([, config]) => config.retired)
        .map(([family]) => family);
      return families.length ? [[collection.slug, families]] : [];
    }),
  );
  assert.deepEqual(recorded, RETIRED);
  for (const [slug, families] of Object.entries(RETIRED))
    for (const family of families) {
      const record = artCollection(slug).families[family].retired;
      assert.deepEqual(Object.keys(record).sort(), ['at', 'by', 'note']);
      assert.equal(record.at, '2026-12-02');
      assert.equal(record.by, 'Tassos');
      assert.match(record.note, /"Archive all 81"/);
    }
  assert.deepEqual(validateArtProductCatalog(), []);
});

test('79 museum products and two studio products were on sale and are retired', () => {
  const retired = retiredArtProducts();
  const count = (slug, family) =>
    retired.filter(
      (product) => product.collection === slug && product.family === family,
    ).length;
  assert.deepEqual(
    Object.entries(RETIRED).flatMap(([slug, families]) =>
      families.map((family) => [slug, family, count(slug, family)]),
    ),
    [
      ['floating-world', 'greeting-card', 10],
      ['floating-world', 'postcard', 10],
      ['floating-world', 'hanger-print', 10],
      ['floating-world', 'acrylic-print', 10],
      ['floating-world', 'metal-print', 10],
      // Chrysanthemum's hanger print was never released (a Draft).
      ['line-and-colour', 'hanger-print', 9],
      ['line-and-colour', 'acrylic-print', 10],
      ['line-and-colour', 'metal-print', 10],
    ],
  );
  assert.equal(retired.length, 79);
  // Each keeps its own record: released, Shopify ids, verified mappings.
  for (const product of retired) {
    assert.equal(product.released, true, product.handle);
    assert.ok(product.shopify?.productId, product.handle);
    assert.ok(
      product.variants.every((variant) => variant.mapping.verified),
      product.handle,
    );
  }
  assert.deepEqual(RETIRED_STUDIO_PRODUCTS, [
    'fine-art-greeting-card',
    'fine-art-postcard',
  ]);
  for (const handle of RETIRED_STUDIO_PRODUCTS)
    assert.equal(EXTENSION_RELEASE_FLAGS[handle], false, handle);
  assert.equal(retiredProductRedirects().size, 81);
});

test('a retired product is not sold, listed, described or paired anywhere', () => {
  const sellable = computeSellableHandles();
  const released = new Set(releasedArtProductHandles());
  const artists = shops.publicArtists();
  const listedByArtists = new Set(
    artists.flatMap((entry) => entry.products.map((product) => product.handle)),
  );
  for (const handle of retiredProductRedirects().keys()) {
    assert.ok(!sellable.has(handle), handle);
    assert.ok(!released.has(handle), handle);
    assert.equal(isUnreleasedExtensionHandle(handle), true, handle);
    // Even as Shopify returns it while it is still published.
    assert.equal(
      isListedProduct({
        handle,
        productType: 'Metal Prints',
        tags: ['Museum Reproduction', 'Floating World'],
        vendor: 'Clara Mendes',
      }),
      false,
      handle,
    );
    assert.equal(artProductPage(handle), null, handle);
    assert.equal(shops.productArtworkCredit(handle), null, handle);
    assert.ok(!listedByArtists.has(handle), handle);
  }
  // "Pair with" of a product on sale never suggests a retired one.
  for (const handle of [
    'the-great-wave-off-kanagawa-art-print',
    'the-great-wave-off-kanagawa-canvas',
    'composition-with-red-yellow-and-blue-cushion',
  ]) {
    const pairing = shops.museumPairings(handle);
    assert.ok(pairing.products.length > 0, handle);
    for (const product of pairing.products)
      assert.equal(isRetiredProductHandle(product.handle), false, handle);
  }
  // The artists stay public with what is left.
  assert.deepEqual(
    Object.fromEntries(
      artists
        .filter(({artist}) =>
          ['hokusai', 'hiroshige', 'kandinsky', 'mondrian'].includes(
            artist.slug,
          ),
        )
        .map(({artist, products}) => [
          artist.slug,
          shops.artistFamilies(products),
        ]),
    ),
    {
      hiroshige: [
        'Prints',
        'Framed prints',
        'Canvas',
        'Phone cases',
        'Mugs',
        'Cushions',
        'Blankets',
      ],
      hokusai: [
        'Prints',
        'Framed prints',
        'Canvas',
        'Phone cases',
        'Mugs',
        'Cushions',
        'Blankets',
        'Socks',
        'Puzzles',
      ],
      kandinsky: ['Cushions', 'Blankets', 'Socks'],
      mondrian: ['Cushions', 'Blankets', 'Socks'],
    },
  );
});

test('every product of a family that is not retired stays on sale', () => {
  const onSale = ART_PRODUCT_CATALOG.products.filter((product) =>
    isArtProductOnSale(product),
  );
  // 294 released family products (the six socks of 2026-12-04, the six
  // jigsaw puzzles of 2026-12-09, the twelve plant pots of 2026-12-11 and
  // the fifty blankets, cushions and mugs of 2026-12-29 among them) less
  // the 79 retired ones.
  assert.equal(
    ART_PRODUCT_CATALOG.products.filter((product) => product.released).length,
    294,
  );
  assert.equal(onSale.length, 215);
  const sellable = computeSellableHandles();
  for (const product of onSale) {
    assert.equal(familyRetirement(product), null, product.handle);
    assert.ok(sellable.has(product.handle), product.handle);
    assert.equal(isUnreleasedExtensionHandle(product.handle), false);
    assert.ok(artProductPage(product.handle), product.handle);
    assert.equal(retiredProductRedirect(product.handle), null, product.handle);
  }
  for (const handle of releasedPrintHandles())
    assert.equal(retiredProductRedirect(handle), null, handle);
});

test('an old page redirects to the same artwork’s art print, else to the artist', () => {
  const redirects = retiredProductRedirects();
  const prints = new Set(releasedPrintHandles());
  const artistPaths = new Set(
    shops.publicArtists().map(({artist}) => shops.artistPath(artist)),
  );
  const targets = {print: 0, artist: 0, shop: 0};
  for (const product of retiredArtProducts()) {
    const target = redirects.get(product.handle);
    const collection = PRINT_CATALOG.collections.find(
      (entry) => entry.slug === product.collection,
    );
    const print = collection.prints.find(
      (entry) => entry.slug === product.print,
    );
    if (print.released) {
      // The art print of the very same artwork.
      assert.equal(print.artworkId, product.artworkId, product.handle);
      assert.equal(target, `/products/${printHandle(print)}`, product.handle);
      assert.ok(prints.has(printHandle(print)), product.handle);
      targets.print += 1;
    } else {
      const artist = ART_REGISTRY.artists.find(
        (entry) => entry.id === findArtwork(product.artworkId).artistId,
      );
      assert.equal(target, `/artists/${artist.slug}`, product.handle);
      assert.ok(artistPaths.has(target), product.handle);
      targets.artist += 1;
    }
  }
  for (const handle of RETIRED_STUDIO_PRODUCTS) {
    assert.equal(redirects.get(handle), SHOP_PATH, handle);
    targets.shop += 1;
  }
  // Floating World's ten art prints are released; Line and Colour's are
  // Drafts, so its 29 products go to Kandinsky's and Mondrian's shops.
  assert.deepEqual(targets, {print: 50, artist: 29, shop: 2});
  assert.equal(
    retiredProductRedirect('the-great-wave-off-kanagawa-metal-print'),
    '/products/the-great-wave-off-kanagawa-art-print',
  );
  assert.equal(
    retiredProductRedirect('improvisation-no-30-cannons-acrylic-print'),
    '/artists/kandinsky',
  );
  assert.equal(
    retiredProductRedirect('lozenge-composition-hanger-print'),
    '/artists/mondrian',
  );
  assert.equal(retiredProductRedirect('fine-art-postcard'), '/collections/all');
});

test('one redirect ends the trip: no chain, no loop, and 404s stay 404s', () => {
  const redirects = retiredProductRedirects();
  for (const [handle, target] of redirects) {
    // The target is not a retired product's page (nor the page itself).
    const next = /^\/products\/([^/?#]+)$/.exec(target)?.[1];
    assert.notEqual(next, handle);
    assert.equal(retiredProductRedirect(next), null, `${handle} → ${target}`);
    // A local path with nothing to normalise.
    assert.match(target, /^\/[a-z0-9/-]+$/, target);
  }
  // Shopify resolves handles in any case; so does the redirect, at once.
  assert.equal(
    retiredProductRedirect('The-Great-Wave-Off-Kanagawa-Metal-Print'),
    '/products/the-great-wave-off-kanagawa-art-print',
  );
  assert.equal(retiredProductRedirect('Fine-Art-Greeting-Card'), SHOP_PATH);
  // A handle that was never a product, a product on sale, and the Draft of
  // a retired family (never public) are not redirected: the route answers
  // as before (404 for the first and the last).
  for (const handle of [
    'no-such-product',
    'the-great-wave-off-kanagawa-metal-print-2',
    'metal-print',
    'the-great-wave-off-kanagawa-canvas',
    'the-great-wave-off-kanagawa-art-print',
    'stretched-canvas-art-16x20',
    DRAFT,
    '',
    null,
    undefined,
  ]) {
    assert.equal(retiredProductRedirect(handle), null, String(handle));
    assert.equal(isRetiredProductHandle(handle), false, String(handle));
    assert.equal(retiredProductLocation(handle, '?a=1'), null, String(handle));
  }
});

test('the redirect keeps the query string', () => {
  assert.equal(
    retiredProductLocation('the-great-wave-off-kanagawa-metal-print', ''),
    '/products/the-great-wave-off-kanagawa-art-print',
  );
  // A feed link: the pinned market and the click id survive.
  assert.equal(
    retiredProductLocation(
      'the-great-wave-off-kanagawa-hanger-print',
      '?country=CY&Size=A3+%2842+%C3%97+29.7+cm%29&Hanger=Black&gclid=abc',
    ),
    '/products/the-great-wave-off-kanagawa-art-print?country=CY&Size=A3+%2842+%C3%97+29.7+cm%29&Hanger=Black&gclid=abc',
  );
  assert.equal(
    retiredProductLocation(
      'painting-with-troika-metal-print',
      '?utm_source=newsletter',
    ),
    '/artists/kandinsky?utm_source=newsletter',
  );
  assert.equal(
    retiredProductLocation('fine-art-greeting-card', '?Artwork=Quiet+Form'),
    '/collections/all?Artwork=Quiet+Form',
  );
});

test('the target follows what is on sale: print, then artist, then the shop', () => {
  const handle = 'the-great-wave-off-kanagawa-metal-print';
  // The art print withdrawn: the artist's shop.
  const catalog = structuredClone(PRINT_CATALOG);
  const wave = catalog.collections
    .find((entry) => entry.slug === 'floating-world')
    .prints.find((print) => print.slug === 'the-great-wave-off-kanagawa');
  wave.released = false;
  assert.equal(retiredProductRedirect(handle, {catalog}), '/artists/hokusai');
  // The artist no longer public either: the shop page.
  const registry = structuredClone(ART_REGISTRY);
  registry.artists.find(
    (artist) => artist.id === 'katsushika-hokusai',
  ).approval = {approved: false};
  assert.equal(retiredProductRedirect(handle, {catalog, registry}), SHOP_PATH);
  // The other works are untouched by either change.
  assert.equal(
    retiredProductRedirect('hodogaya-on-the-tokaido-metal-print', {
      catalog,
      registry,
    }),
    '/products/hodogaya-on-the-tokaido-art-print',
  );
});

test('the product route answers a retired handle before it asks Shopify', () => {
  const route = readFileSync(
    new URL('../app/routes/products.$handle.tsx', import.meta.url),
    'utf8',
  );
  const redirect = route.indexOf('throw redirect(retiredLocation, 301)');
  const query = route.indexOf('context.storefront.query(PRODUCT_QUERY');
  assert.ok(redirect > 0, 'the loader redirects permanently');
  assert.ok(query > redirect, 'before the Storefront query');
  assert.match(
    route,
    /retiredProductLocation\(\s*handle,\s*new URL\(request\.url\)\.search,\s*\)/,
  );
  // An archived product makes Shopify answer null, which is a 404: the
  // redirect must not depend on that answer.
  assert.ok(
    route.indexOf("throw new Response('Product not found', {status: 404})") >
      redirect,
  );
});

test('bringing a family back is one data change: its retired record removed', () => {
  const catalog = broughtBack(
    (slug, family) => slug === 'floating-world' && family === 'metal-print',
  );
  assert.deepEqual(validateArtProductCatalog(catalog), []);
  const handle = 'the-great-wave-off-kanagawa-metal-print';
  const back = catalog.products.find((product) => product.handle === handle);
  assert.equal(isArtProductOnSale(back, catalog), true);
  assert.ok(releasedArtProductHandles(catalog).includes(handle));
  assert.ok(artProductPage(handle, catalog));
  assert.equal(retiredProductRedirect(handle, {artProducts: catalog}), null);
  assert.ok(
    shops
      .publicArtists({artProducts: catalog})
      .find(({artist}) => artist.slug === 'hokusai')
      .products.some((product) => product.handle === handle),
  );
  // Nothing else came back with it.
  assert.equal(retiredProductRedirects({artProducts: catalog}).size, 71);
  assert.equal(
    retiredProductRedirect('lozenge-composition-metal-print', {
      artProducts: catalog,
    }),
    '/artists/mondrian',
  );
  // With every record removed the shop sells what it sold before.
  const all = broughtBack();
  assert.equal(releasedArtProductHandles(all).length, 294);
  assert.deepEqual(
    [...retiredProductRedirects({artProducts: all}).keys()],
    RETIRED_STUDIO_PRODUCTS,
  );
});

test('a retired record says who, when and why, or the catalog is invalid', () => {
  for (const [record, label] of [
    [{at: '2026-12-02', by: 'Tassos'}, 'no note'],
    [{at: '2026-12-02', by: ' ', note: 'x'}, 'no name'],
    [{at: '2 December 2026', by: 'Tassos', note: 'x'}, 'not a date'],
    [{}, 'empty'],
    [null, 'null'],
    [true, 'a flag'],
  ]) {
    const catalog = structuredClone(ART_PRODUCT_CATALOG);
    artCollection('floating-world', catalog).families.canvas.retired = record;
    assert.deepEqual(
      validateArtProductCatalog(catalog),
      [
        'art-product-catalog collection floating-world: canvas retired records who retired it, when (YYYY-MM-DD) and why',
      ],
      label,
    );
  }
});

test('release checks guard what is on sale, and return with the family', () => {
  // A retired family's file goes stale (a later renderer or crop change).
  const stale = structuredClone(ART_PRODUCT_CATALOG);
  const handle = 'the-great-wave-off-kanagawa-greeting-card';
  stale.products.find((product) => product.handle === handle).assets
    .sourceSignature = 'stale';
  assert.deepEqual(validateArtProductCatalog(stale), []);
  // Brought back, the same product must pass every release check again.
  delete artCollection('floating-world', stale).families['greeting-card']
    .retired;
  assert.deepEqual(validateArtProductCatalog(stale), [
    `art-product ${handle}: released without current assets`,
  ]);
  // A product on sale is checked as before.
  const broken = structuredClone(ART_PRODUCT_CATALOG);
  broken.products.find(
    (product) => product.handle === 'the-great-wave-off-kanagawa-canvas',
  ).assets.sourceSignature = 'stale';
  assert.deepEqual(validateArtProductCatalog(broken), [
    'art-product the-great-wave-off-kanagawa-canvas: released without current assets',
  ]);
});

test('status shows a retired family as retired, never as waiting for release', () => {
  for (const product of ART_PRODUCT_CATALOG.products) {
    const state = familyStatus(product);
    const record = familyRetirement(product);
    assert.deepEqual(state.retired, record, product.handle);
    if (record) {
      assert.equal(state.next, 'none: family retired 2026-12-02');
      // Its own record is still reported as it stands.
      assert.equal(state.released, product.released === true);
    } else assert.doesNotMatch(state.next, /retired/, product.handle);
  }
  // The one Draft of a retired family is not listed as releasable.
  const draft = ART_PRODUCT_CATALOG.products.find(
    (product) => product.handle === DRAFT,
  );
  assert.equal(draft.released, false);
  assert.equal(familyStatus(draft).next, 'none: family retired 2026-12-02');
  assert.equal(isArtProductOnSale(draft), false);
  // Offered again, the pipeline would ask for its next step (its mapping,
  // then the owner's review and release): the work the record takes away.
  assert.equal(
    familyStatus(draft, {catalog: broughtBack()}).next,
    'handoff → map in Prodigi → mapped --family',
  );
});

test('release refuses a retired family; --families leaves it alone', () => {
  const lineAndColour = artCollection('line-and-colour');
  const offered = Object.keys(lineAndColour.families);
  const active = offered.filter(
    (family) => !RETIRED['line-and-colour'].includes(family),
  );
  for (const step of [
    'release',
    'prepare',
    'stage',
    'handoff',
    'mapped',
    'media',
    'printful',
  ]) {
    // Named: refused, with the record and the way back.
    assert.throws(
      () =>
        familiesForStep(step, lineAndColour, ['hanger-print'], {all: false}),
      (error) => {
        assert.match(
          error.message,
          /^hanger-print is retired in line-and-colour \(Tassos, 2026-12-02: .*"Archive all 81"\.\)/,
        );
        assert.match(error.message, /remove its "retired" record/);
        assert.match(error.message, /add-products-runbook\.md/);
        return true;
      },
      step,
    );
    // Named beside a family on sale: still refused, nothing half-done.
    assert.throws(
      () =>
        familiesForStep(step, lineAndColour, ['hanger-print', 'cushion'], {
          all: false,
        }),
      /hanger-print is retired/,
      step,
    );
    // --families: the retired ones are skipped and reported.
    assert.deepEqual(
      familiesForStep(step, lineAndColour, offered, {all: true}),
      {families: active, skipped: RETIRED['line-and-colour']},
      step,
    );
    // A family on sale is untouched.
    assert.deepEqual(
      familiesForStep(step, lineAndColour, ['cushion'], {all: false}),
      {families: ['cushion'], skipped: []},
      step,
    );
  }
  // status and verify only read: they keep every family.
  for (const step of ['status', 'verify']) {
    assert.deepEqual(
      familiesForStep(step, lineAndColour, offered, {all: true}),
      {families: offered, skipped: []},
    );
    assert.deepEqual(
      familiesForStep(step, lineAndColour, ['metal-print'], {all: false}),
      {families: ['metal-print'], skipped: []},
    );
  }
  assert.equal(retiredFamilyNotice(lineAndColour, 'cushion'), null);
});

test('the browser copy of the catalog agrees on what is retired', () => {
  const slim = artProductCatalogForBrowser(ART_PRODUCT_CATALOG);
  for (const product of ART_PRODUCT_CATALOG.products) {
    const copy = slim.products.find((entry) => entry.handle === product.handle);
    assert.equal(
      isArtProductOnSale(copy, slim),
      isArtProductOnSale(product),
      product.handle,
    );
  }
  assert.deepEqual(
    [...retiredProductRedirects({artProducts: slim})],
    [...retiredProductRedirects()],
  );
});
