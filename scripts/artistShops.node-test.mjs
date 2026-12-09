import assert from 'node:assert/strict';
import test from 'node:test';
import * as registryModule from '../app/lib/artRegistry.ts';
import * as shops from '../app/lib/artistShops.ts';
import {shopCapsuleDescription} from '../app/lib/capsules.ts';
import {catalogCounts} from '../app/lib/catalogSummary.ts';
import {computeSellableHandles} from '../app/lib/catalogFilters.ts';
import * as prints from '../app/lib/printCatalog.ts';
import {CUSTOM_SITEMAP_PATHS} from '../app/lib/sitemap.ts';
import {DANGLING_END} from '../app/lib/textCut.ts';
import sharp from 'sharp';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {
  buildProductSetInput,
  MUSEUM_TAG,
  PENDING_TAGS,
  REPO_ROOT,
} from './lib/product-pipeline.mjs';
import {
  roomArtworkRelativePath,
  roomMediaPlan,
} from './lib/print-room-scenes.mjs';
import {stagedArtProducts, stagedPrintCatalog} from './lib/staged-fixtures.mjs';

const WAVE_HANDLE = 'the-great-wave-off-kanagawa-art-print';
/** The Great Wave impression the catalog sells (the owner's pick). */
const WAVE_ID = prints.PRINT_CATALOG.collections
  .find((c) => c.slug === 'floating-world')
  .prints.find((p) => p.slug === 'the-great-wave-off-kanagawa').artworkId;
const WAVE = registryModule.findArtwork(WAVE_ID);
const REVIEWED = {
  at: '2026-10-09T12:00:00.000Z',
  by: 'Owner',
  status: 'cleared',
};

/**
 * The shipped data with every museum print and family product staged, then
 * Hokusai approved, the Great Wave's reviews cleared and its print released —
 * the state a real release would reach. Each part can be turned off whatever
 * the shipped data currently records.
 */
function releasedFixture({approve = true, clear = true, release = true} = {}) {
  const registry = structuredClone(registryModule.ART_REGISTRY);
  const catalog = stagedPrintCatalog();
  const artProducts = stagedArtProducts();
  const hokusai = registry.artists.find((a) => a.id === 'katsushika-hokusai');
  hokusai.approval = approve
    ? {approved: true, at: REVIEWED.at, by: 'Owner'}
    : {approved: false};
  const wave = registry.artworks.find((a) => a.id === WAVE_ID);
  wave.reviews = clear
    ? {master: {...REVIEWED}, rights: {...REVIEWED}}
    : {master: {status: 'pending'}, rights: {status: 'pending'}};
  const print = floatingWorld(catalog).prints[0];
  if (release) {
    print.released = true;
    print.releasedSizes = ['8x10'];
    print.shopify = {productId: 'gid://p', variantIds: {'8x10': 'gid://v'}};
    print.prodigi = {'8x10': {channelProductId: '1', verified: true}};
  }
  return {artProducts, catalog, registry};
}

function floatingWorld(catalog) {
  return catalog.collections.find((c) => c.slug === 'floating-world');
}

test('the shipped catalog and registry link up cleanly', () => {
  assert.deepEqual(shops.validateArtistLinks(), []);
  assert.deepEqual(prints.validatePrintCatalog(), []);
});

test('nothing is public until an approved artist has a released product', () => {
  // Everything staged, with the shipped artist approvals.
  const staged = {
    artProducts: stagedArtProducts(),
    catalog: stagedPrintCatalog(),
  };
  assert.deepEqual(shops.publicArtists(staged), []);
  assert.equal(shops.productArtworkCredit(WAVE_HANDLE, staged), null);
  assert.ok(
    !computeSellableHandles(
      undefined,
      undefined,
      staged.catalog,
      undefined,
      undefined,
      staged.artProducts,
    ).has(WAVE_HANDLE),
  );
  // The sitemap lists exactly the public artists, and nothing while none is.
  const publicPaths = shops
    .publicArtists()
    .map(({artist}) => shops.artistPath(artist));
  assert.deepEqual(
    CUSTOM_SITEMAP_PATHS.filter((path) => path.startsWith('/artists')),
    publicPaths.length ? ['/artists', ...publicPaths] : [],
  );

  // Approved but unreleased, or released but unapproved: still not public.
  assert.deepEqual(shops.publicArtists(releasedFixture({release: false})), []);
  assert.deepEqual(shops.publicArtists(releasedFixture({approve: false})), []);
});

test('a released print appears on its approved artist shop automatically', () => {
  const sources = releasedFixture();
  assert.deepEqual(shops.validateArtistLinks(sources), []);
  const [entry] = shops.publicArtists(sources);
  assert.equal(entry.artist.id, 'katsushika-hokusai');
  assert.deepEqual(
    entry.products.map((product) => product.handle),
    [WAVE_HANDLE],
  );
  assert.equal(entry.products[0].artworkId, WAVE_ID);
  assert.equal(
    shops.publicArtistBySlug('HOKUSAI', sources)?.artist.slug,
    'hokusai',
  );
  assert.equal(shops.publicArtistBySlug('hiroshige', sources), null);
  assert.equal(
    shops.artistProductsQuery(entry.products),
    'tag:"Floating World"',
  );
  assert.deepEqual(shops.artistFamilies(entry.products), ['Prints']);
  assert.deepEqual(
    shops.artistArtworks(entry.products, sources.registry).map((a) => a.id),
    [WAVE_ID],
  );
  assert.ok(
    computeSellableHandles(undefined, undefined, sources.catalog).has(
      WAVE_HANDLE,
    ),
  );
});

test('artist search matches names, aliases and word prefixes of public artists', () => {
  const sources = releasedFixture();
  for (const term of [
    'Hokusai',
    'hoku',
    'katsushika hokusai',
    '葛飾北斎',
    'HOKUSAI ',
  ]) {
    assert.deepEqual(
      shops.searchArtists(term, sources).map((artist) => artist.id),
      ['katsushika-hokusai'],
      term,
    );
  }
  for (const term of ['wave', 'hiroshige', '', 'sai']) {
    assert.deepEqual(shops.searchArtists(term, sources), [], term);
  }
  assert.deepEqual(
    shops.searchArtists('hokusai', releasedFixture({release: false})),
    [],
  );
});

test('a product page credits the museum work and links a public artist', () => {
  const credit = shops.productArtworkCredit(WAVE_HANDLE, releasedFixture());
  assert.equal(credit.artist.name, 'Katsushika Hokusai');
  assert.equal(credit.artist.dates, '1760–1849');
  assert.equal(credit.artist.path, '/artists/hokusai');
  assert.equal(credit.artwork.date, 'ca. 1830–32');
  assert.equal(
    credit.artwork.credit,
    `Source: The Metropolitan Museum of Art, ${WAVE.source.creditLine}. Public domain: The Met Open Access (CC0). Object ${WAVE.source.objectId}.`,
  );
  assert.equal(
    credit.artwork.objectUrl,
    `https://www.metmuseum.org/art/collection/search/${WAVE.source.objectId}`,
  );

  // A museum print keeps its credit before its artist is approved.
  const unapproved = shops.productArtworkCredit(
    WAVE_HANDLE,
    releasedFixture({approve: false}),
  );
  assert.equal(unapproved.artist.path, null);
  assert.ok(unapproved.artwork);
});

test('releasing a museum print needs both owner reviews', () => {
  const problems = shops
    .validateArtistLinks(releasedFixture({clear: false}))
    .join('\n');
  assert.match(problems, /released without a cleared rights review/);
  assert.match(problems, /released without a cleared master review/);
});

test('museum prints keep the artwork whole, once per artwork', () => {
  const sources = releasedFixture({release: false});
  const collection = floatingWorld(sources.catalog);
  collection.prints[0].orientation = 'portrait';
  assert.match(
    shops.validateArtistLinks(sources).join('\n'),
    new RegExp(`orientation must be landscape to keep ${WAVE_ID} whole`),
  );

  const twice = releasedFixture({release: false});
  const copy = structuredClone(floatingWorld(twice.catalog).prints[0]);
  floatingWorld(twice.catalog).prints.push({
    ...copy,
    sequence: 2,
    slug: 'wave-again',
  });
  assert.match(
    shops.validateArtistLinks(twice).join('\n'),
    new RegExp(
      `${WAVE_ID} is already sold as floating-world/the-great-wave-off-kanagawa`,
    ),
  );

  const unknown = releasedFixture({release: false});
  floatingWorld(unknown.catalog).prints[0].artworkId = 'met-1';
  assert.match(
    shops.validateArtistLinks(unknown).join('\n'),
    /unknown artwork met-1/,
  );
});

test('studio collections name a studio artist; museum collections never do', () => {
  const sources = releasedFixture({release: false});
  const studio = sources.catalog.collections.find(
    (c) => c.slug === 'light-and-silence',
  );
  studio.artistId = 'clara-mendes-studio';
  sources.registry.artists.find(
    (a) => a.id === 'clara-mendes-studio',
  ).approval = {
    approved: true,
    at: REVIEWED.at,
    by: 'Owner',
  };
  const [entry] = shops.publicArtists(sources);
  assert.equal(entry.artist.id, 'clara-mendes-studio');
  assert.equal(entry.products.length, studio.prints.length);
  assert.equal(
    shops.productArtworkCredit(entry.products[0].handle, sources).artwork,
    null,
  );

  studio.artistId = 'katsushika-hokusai';
  assert.match(
    shops.validateArtistLinks(sources).join('\n'),
    /artistId is for studio artists/,
  );
  floatingWorld(sources.catalog).artistId = 'katsushika-hokusai';
  assert.match(
    prints.validatePrintCatalog(sources.catalog).join('\n'),
    /museum collections take each artist from the print's artwork/,
  );
});

test('the print catalog enforces museum fields and paper-shaped room boxes', () => {
  const catalog = structuredClone(prints.PRINT_CATALOG);
  const museum = floatingWorld(catalog);
  delete museum.prints[0].artworkId;
  catalog.collections[0].prints[0].artworkId = WAVE_ID;
  museum.prints[0].rooms[0].placement = {
    height: 300,
    left: 1,
    top: 1,
    width: 240,
  };
  const problems = prints.validatePrintCatalog(catalog).join('\n');
  assert.match(
    problems,
    /floating-world\/the-great-wave-off-kanagawa: museum prints need an artworkId/,
  );
  assert.match(
    problems,
    /scifi-cinema\/orbital-silence: only museum collections reproduce registry artworks/,
  );
  assert.match(problems, /living-room: placement must be 5:4 landscape/);
});

test('museum rooms frame the bordered paper sheet in its own orientation', async () => {
  const collection = floatingWorld(prints.PRINT_CATALOG);
  const [wave] = collection.prints;
  assert.equal(roomMediaPlan(collection, wave).length, 4);
  const sheet = roomArtworkRelativePath(collection, wave);
  assert.equal(
    sheet,
    'images/product-art/floating-world/the-great-wave-off-kanagawa.sheet.webp',
  );
  const {height, width} = await sharp(
    path.join(REPO_ROOT, 'public', sheet),
  ).metadata();
  assert.equal(width / height, 1.25);
  for (const room of wave.rooms)
    assert.ok(
      Math.abs(room.placement.width / room.placement.height - 1.25) < 0.016,
    );

  const studio = prints.PRINT_CATALOG.collections[0];
  assert.equal(
    roomArtworkRelativePath(studio, studio.prints[0]),
    `images/product-art/${studio.slug}/${studio.prints[0].slug}.webp`,
  );
  const portraitRooms = structuredClone(wave);
  portraitRooms.orientation = 'portrait';
  assert.throws(
    () => roomMediaPlan(collection, portraitRooms),
    /placement must be 4:5 portrait/,
  );
});

test('museum collections are never described or counted as Clara Mendes originals', () => {
  const description = shopCapsuleDescription({
    handles: ['a', 'b'],
    image: '',
    kind: 'museum',
    note: 'Edo-period landscapes',
    sizeLabels: ['8 × 10 in'],
    slug: 'floating-world',
    title: 'Floating World',
  });
  assert.doesNotMatch(description, /original/i);
  assert.match(description, /public-domain works from museum collections/);

  const {catalog} = releasedFixture();
  assert.deepEqual(catalogCounts(catalog), catalogCounts(prints.PRINT_CATALOG));
});

test('a museum Draft carries museum copy, credit and tags, never "original"', () => {
  const {catalog, registry} = releasedFixture({release: false});
  const collection = floatingWorld(catalog);
  const input = buildProductSetInput(collection, collection.prints[0], {
    registry,
  });
  assert.equal(input.handle, WAVE_HANDLE);
  assert.equal(input.status, 'DRAFT');
  assert.deepEqual(input.tags, [
    MUSEUM_TAG,
    'Wall Art',
    'Art Print',
    'Floating World',
    'Katsushika Hokusai',
    ...PENDING_TAGS,
  ]);
  assert.equal(
    input.seo.title,
    'The Great Wave off Kanagawa Art Print by Katsushika Hokusai | Clara Mendes',
  );
  assert.match(
    input.descriptionHtml,
    /Katsushika Hokusai \(1760–1849\), <em>Under the Wave off Kanagawa/,
  );
  assert.match(
    input.descriptionHtml,
    /Unframed landscape print in 8 × 10, 16 × 20, and 20 × 24 inch sizes, the full composition on a white border/,
  );
  assert.ok(
    input.descriptionHtml.includes(
      `href="https://www.metmuseum.org/art/collection/search/${WAVE.source.objectId}"`,
    ),
  );
  assert.match(
    input.descriptionHtml,
    /not affiliated with or endorsed by the museum/,
  );
  assert.doesNotMatch(
    input.descriptionHtml,
    /Clara Mendes composition|original/i,
  );
  assert.ok(!input.tags.includes('Clara Mendes Original'));
  assert.ok(!input.tags.includes('4:5 Ratio'));
});

/** Every Floating World print, as the artist shops would list them. */
function floatingWorldProducts(artistId) {
  return shops
    .artistProducts()
    .filter((product) => product.collectionTag === 'Floating World')
    .filter((product) => product.family === 'Prints')
    .filter((product) => !artistId || product.artistId === artistId);
}

/**
 * An artist's released Floating World range: prints and every released
 * family (staged Drafts never reach the shop, which lists what the
 * Storefront API returns).
 */
function floatingWorldRange(artistId) {
  return shops
    .artistProducts()
    .filter((product) => product.collectionTag === 'Floating World')
    .filter((product) => product.artistId === artistId)
    .filter((product) => product.released);
}

test('artist shop Refine groups come from data, with counts per choice', () => {
  const hiroshige = floatingWorldProducts('utagawa-hiroshige');
  assert.equal(hiroshige.length, 4);
  const view = shops.artistShopView(hiroshige, new URLSearchParams());
  // One product type and one collection, on every print, narrow nothing.
  assert.deepEqual(
    view.groups.map((group) => group.key),
    ['series', 'orientation'],
  );
  const series = view.groups.find((group) => group.key === 'series');
  // Quotes and the romanised original are trimmed; Nissaka has no series.
  assert.deepEqual(series.options, [
    {
      count: 3,
      label: 'One Hundred Famous Views of Edo',
      selected: false,
      value: 'one-hundred-famous-views-of-edo',
    },
  ]);
  const orientation = view.groups.find((group) => group.key === 'orientation');
  assert.deepEqual(
    orientation.options.map(({count, value}) => [value, count]),
    [
      ['landscape', 1],
      ['portrait', 3],
    ],
  );
  assert.equal(view.activeCount, 0);
  assert.equal(view.sort, 'featured');
  assert.deepEqual(view.products, hiroshige);
  assert.equal(view.sections, null);
});

test('artist shop types are named as on the cards and the Shop All tabs', () => {
  const view = shops.artistShopView(
    floatingWorldRange('utagawa-hiroshige'),
    new URLSearchParams(),
  );
  assert.deepEqual(
    view.groups
      .find((group) => group.key === 'type')
      .options.map(({count, label, value}) => [value, label, count]),
    [
      ['prints', 'Art Prints', 4],
      ['framed-prints', 'Framed Art', 4],
      ['canvas', 'Canvas Art', 4],
      ['phone-cases', 'Phone Cases', 4],
      ['mugs', 'Mugs', 4],
      ['cushions', 'Cushions', 4],
      ['blankets', 'Blankets', 4],
    ],
  );
  // The five formats retired on 2026-12-02 are not offered, even at zero.
  const offered = shops.artistFamilies(
    floatingWorldRange('utagawa-hiroshige'),
  );
  for (const retired of [
    'Cards',
    'Postcards',
    'Hanger prints',
    'Acrylic prints',
    'Metal prints',
  ])
    assert.ok(!offered.includes(retired), retired);
});

test('artist shop Featured lists one section per type, in family order', () => {
  const range = floatingWorldRange('utagawa-hiroshige');
  const view = shops.artistShopView(range, new URLSearchParams());
  assert.deepEqual(
    view.sections.map((section) => [section.value, section.products.length]),
    [
      ['prints', 4],
      ['framed-prints', 4],
      ['canvas', 4],
      ['phone-cases', 4],
      ['mugs', 4],
      ['cushions', 4],
      ['blankets', 4],
    ],
  );
  // One type per section, in the order of ARTIST_PRODUCT_FAMILIES.
  const sectionFamilies = view.sections.map((section) => {
    const families = [...new Set(section.products.map((p) => p.family))];
    assert.equal(families.length, 1, section.value);
    return shops.ARTIST_PRODUCT_FAMILIES.indexOf(families[0]);
  });
  assert.deepEqual(
    sectionFamilies,
    [...sectionFamilies].sort((a, b) => a - b),
  );
  // The flat list is the sections in order, for counts and the cards.
  assert.deepEqual(
    view.products,
    view.sections.flatMap((section) => section.products),
  );
  // Other filters keep the sections; their counts follow.
  const portrait = shops.artistShopView(
    range,
    new URLSearchParams('orientation=portrait'),
  );
  assert.deepEqual(
    portrait.sections.map((section) => section.products.length),
    [3, 3, 3, 3, 3, 3, 3],
  );
  // A chosen type, or another sort, lists one grid.
  for (const query of ['type=canvas', 'type=canvas&type=mugs', 'sort=title'])
    assert.equal(
      shops.artistShopView(range, new URLSearchParams(query)).sections,
      null,
      query,
    );
  // An old link to a retired type is a stale value: it shows everything.
  const stale = shops.artistShopView(range, new URLSearchParams('type=cards'));
  assert.equal(stale.activeCount, 0);
  assert.deepEqual(stale.products, view.products);
});

test('artist shop drops groups that cannot narrow it, and their URL values', () => {
  const range = floatingWorldRange('katsushika-hokusai');
  // Six works × seven product types (twelve before the five formats were
  // retired on 2026-12-02), the Great Wave socks (2026-12-04) and the Great
  // Wave jigsaw puzzle (2026-12-09).
  assert.equal(range.length, 44);
  // Every Hokusai is a landscape Fuji view of Floating World.
  const view = shops.artistShopView(
    range,
    new URLSearchParams(
      'orientation=portrait&collection=floating-world&series=thirty-six-views-of-mount-fuji',
    ),
  );
  assert.deepEqual(
    view.groups.map((group) => group.key),
    ['type'],
  );
  assert.equal(view.activeCount, 0);
  assert.equal(view.products.length, 44);
});

test('artist shop filters AND across groups, OR within one, and drop stale values', () => {
  const hiroshige = floatingWorldProducts('utagawa-hiroshige');
  const portrait = shops.artistShopView(
    hiroshige,
    new URLSearchParams('orientation=Portrait&series=no-such-series'),
  );
  assert.equal(portrait.activeCount, 1);
  assert.ok(
    portrait.products.every((product) => product.orientation === 'portrait'),
  );
  assert.equal(portrait.products.length, 3);
  // Counts in other groups follow the orientation choice.
  const series = portrait.groups.find((group) => group.key === 'series');
  assert.deepEqual(series.options, [
    {
      count: 3,
      label: 'One Hundred Famous Views of Edo',
      selected: false,
      value: 'one-hundred-famous-views-of-edo',
    },
  ]);
  const orientation = portrait.groups.find(
    (group) => group.key === 'orientation',
  );
  assert.deepEqual(
    orientation.options.map(({count, selected}) => [count, selected]),
    [
      [1, false],
      [3, true],
    ],
  );

  const range = floatingWorldRange('utagawa-hiroshige');
  const both = shops.artistShopView(
    range,
    new URLSearchParams(
      'orientation=portrait&orientation=landscape&type=Prints',
    ),
  );
  assert.deepEqual(both.products, hiroshige);
  assert.equal(both.activeCount, 3);
  // The filter was labelled "Art prints"; links written from that label
  // still select the prints.
  for (const old of ['Art+prints', 'art-prints', 'ART%20PRINTS', 'prints']) {
    const view = shops.artistShopView(
      range,
      new URLSearchParams(`type=${old}`),
    );
    assert.equal(view.activeCount, 1, old);
    assert.deepEqual(view.products, hiroshige, old);
    assert.equal(
      view.groups
        .find((group) => group.key === 'type')
        .options.find((option) => option.value === 'prints').selected,
      true,
      old,
    );
  }
  // The page's checkboxes compare URL values the same way.
  assert.equal(shops.artistFacetValue('type', ' Art prints '), 'prints');
  assert.equal(shops.artistFacetValue('type', 'Phone-Cases'), 'phone-cases');
  assert.equal(shops.artistFacetValue('series', 'art-prints'), 'art-prints');

  const none = shops.artistShopView(
    hiroshige,
    new URLSearchParams(
      'orientation=landscape&series=one-hundred-famous-views-of-edo',
    ),
  );
  assert.deepEqual(none.products, []);
});

test('artist shop sorts by title or by the artwork date, keeping ties in order', () => {
  const all = floatingWorldProducts();
  const titles = shops
    .artistShopView(all, new URLSearchParams('sort=title'))
    .products.map((product) => product.title);
  assert.deepEqual(
    titles,
    [...titles].sort((a, b) => a.localeCompare(b)),
  );

  const year = (product) =>
    Number(
      registryModule.findArtwork(product.artworkId).date.match(/\d{4}/)[0],
    );
  const oldest = shops.artistShopView(
    all,
    new URLSearchParams('sort=oldest'),
  ).products;
  assert.deepEqual(
    oldest.map(year),
    [...oldest.map(year)].sort((a, b) => a - b),
  );
  // The six Fuji views share a date, so they keep the catalog order.
  assert.deepEqual(
    oldest.slice(0, 6).map((product) => product.handle),
    all
      .filter((product) => year(product) === 1830)
      .map((product) => product.handle),
  );
  const newest = shops.artistShopView(
    all,
    new URLSearchParams('sort=NEWEST'),
  ).products;
  assert.equal(year(newest[0]), 1858);

  assert.equal(
    shops.artistShopView(all, new URLSearchParams('sort=price')).sort,
    'featured',
  );
});

test('artist shops point to the museums that hold the work', () => {
  const hokusai = registryModule.findArtist('katsushika-hokusai');
  const artworks = shops.artistArtworks(floatingWorldProducts(hokusai.id));
  assert.deepEqual(shops.artistElsewhere(hokusai, artworks), [
    {
      label: 'The Metropolitan Museum of Art',
      url: 'https://www.metmuseum.org/art/collection/search?q=Katsushika%20Hokusai',
    },
  ]);
  assert.deepEqual(shops.artistElsewhere(hokusai, []), []);
  assert.equal(
    shops.seriesLabel('"One Hundred Famous Views of Edo"'),
    'One Hundred Famous Views of Edo',
  );
  assert.equal(shops.seriesLabel(undefined), null);
});

test('the homepage artist feature lists public artists only, from data', () => {
  // Nothing public: the homepage section renders nothing.
  const staged = {
    artProducts: stagedArtProducts(),
    catalog: stagedPrintCatalog(),
  };
  assert.deepEqual(shops.artistFeature(staged), {artists: [], families: []});

  // One released print: Hokusai's card leads with it and links his shop.
  const sources = releasedFixture();
  const feature = shops.artistFeature(sources);
  assert.deepEqual(feature.families, ['Prints']);
  assert.equal(feature.artists.length, 1);
  const [hokusai] = feature.artists;
  assert.equal(hokusai.name, 'Katsushika Hokusai');
  assert.equal(hokusai.shortName, 'Hokusai');
  // A name particle stays with the surname.
  assert.equal(
    shops.artistShortName({
      name: 'Vincent van Gogh',
      sortName: 'Gogh, Vincent van',
    }),
    'Van Gogh',
  );
  assert.equal(
    shops.artistShortName({
      name: 'Pierre-Auguste Renoir',
      sortName: 'Renoir, Pierre-Auguste',
    }),
    'Renoir',
  );
  assert.equal(hokusai.path, '/artists/hokusai');
  assert.equal(hokusai.products, 1);
  assert.equal(hokusai.works, 1);
  assert.match(hokusai.image, /\/the-great-wave-off-kanagawa\.webp$/);
  assert.equal(
    hokusai.imageAlt,
    'The Great Wave off Kanagawa by Katsushika Hokusai',
  );
  assert.equal(
    hokusai.meta[0],
    registryModule.lifeDatesLabel(
      sources.registry.artists.find((a) => a.id === 'katsushika-hokusai'),
    ),
  );

  // The shipped data: one card per public artist, in the shop's order, and
  // the product types sold across them in display order.
  const live = shops.artistFeature();
  assert.deepEqual(
    live.artists.map((artist) => artist.path),
    shops.publicArtists().map(({artist}) => shops.artistPath(artist)),
  );
  assert.deepEqual(
    live.families,
    shops.artistFamilies(shops.publicArtists().flatMap((e) => e.products)),
  );
  for (const artist of live.artists) {
    assert.ok(artist.works > 0 && artist.products >= artist.works);
    assert.ok(artist.image.startsWith('/images/'));
  }
});

test('artist queries read every page, not only the first 100 products', async () => {
  const pages = {
    null: {nodes: [1, 2], pageInfo: {endCursor: 'a', hasNextPage: true}},
    a: {nodes: [3], pageInfo: {endCursor: 'b', hasNextPage: true}},
    b: {nodes: [4], pageInfo: {endCursor: null, hasNextPage: false}},
  };
  const asked = [];
  const load = async (after) => {
    asked.push(after);
    return pages[after];
  };
  assert.deepEqual(await shops.collectPages(load), [1, 2, 3, 4]);
  assert.deepEqual(asked, [null, 'a', 'b']);

  // A runaway query stops at the page limit.
  const endless = async () => ({
    nodes: [0],
    pageInfo: {endCursor: 'x', hasNextPage: true},
  });
  assert.equal((await shops.collectPages(endless, 3)).length, 3);
});

test('the artists index row shows the works as printed, one per artwork', () => {
  const sources = releasedFixture();
  const [{artist, products}] = shops.publicArtists(sources);
  const entry = shops.artistIndexEntry(artist, products, sources.registry);
  assert.equal(entry.name, 'Katsushika Hokusai');
  assert.equal(entry.shortName, 'Hokusai');
  assert.equal(entry.path, '/artists/hokusai');
  assert.deepEqual(entry.families, ['Prints']);
  assert.equal(entry.note, shops.firstSentence(artist.curatorNote));
  assert.match(entry.note, /^We start with Hokusai's landscapes .*\.$/);
  assert.deepEqual(entry.works, [
    {
      height: 448,
      src: '/images/product-art/floating-world/the-great-wave-off-kanagawa.sheet-small.w560.jpg',
      title: WAVE.shortTitle,
      width: 560,
    },
  ]);

  // The shipped data: never two pictures of one artwork in a row.
  for (const {artist: shipped, products: listed} of shops.publicArtists()) {
    const works = shops.artistIndexEntry(shipped, listed).works;
    assert.equal(works.length, shops.artistArtworks(listed).length);
    assert.equal(new Set(works.map((work) => work.src)).size, works.length);
  }
});

test('a long first sentence stops at a whole word, never mid-word', () => {
  assert.equal(shops.firstSentence('Short. And more.'), 'Short.');
  assert.equal(shops.firstSentence('No full stop'), 'No full stop');

  // The Milkmaid note used to end "left almost b…".
  const long =
    'The Milkmaid is one of Vermeer’s few scenes of work: a kitchen maid pouring milk by the window, with bread on the table and the wall behind her left almost bare of ornament.';
  const cut = shops.firstSentence(long);
  assert.ok(cut.length <= 160, `${cut.length} characters`);
  assert.match(cut, /…$/);
  const words = cut.slice(0, -1);
  assert.ok(long.startsWith(words), 'the cut is a prefix of the sentence');
  assert.match(long.slice(words.length), /^\s/, 'the cut ends a whole word');
  assert.doesNotMatch(words, /[\s,;:–—-]$/, 'no stray punctuation');

  // A cut that lands on a space keeps the whole word before it.
  const even = `${'word '.repeat(31)}wo and the rest of a very long sentence.`;
  assert.equal(even[157], ' ');
  assert.equal(shops.firstSentence(even), `${even.slice(0, 157)}…`);
  // A comma before the cut does not stay in front of the ellipsis.
  const comma = `${'word '.repeat(30)}words, alphabetically and more of this long sentence.`;
  assert.match(shops.firstSentence(comma), /words…$/);
  // Nor does a word left hanging: "… the end of…" stops at "end".
  const hanging = `${'word '.repeat(30)}end of alphabetically long sentence that goes on.`;
  assert.match(shops.firstSentence(hanging), /word end…$/);

  // The shipped data: every row's note, and every artist shop's description
  // (the biography's first sentence), ends a sentence or a whole word, and
  // not on a hanging "of" or "and".
  for (const {artist, products: listed} of shops.publicArtists()) {
    const {note} = shops.artistIndexEntry(artist, listed);
    const noteSource = artist.curatorNote.trim() || artist.bio;
    for (const [cut, source] of [
      [note, noteSource],
      [shops.firstSentence(artist.bio), artist.bio],
    ]) {
      assert.ok(cut.length <= 160, `${artist.name}: ${cut.length} characters`);
      if (!cut.endsWith('…')) continue;
      const words = cut.slice(0, -1);
      assert.match(
        source.slice(words.length),
        /^[\s,;:–—-]/,
        `${artist.name}: "${cut.slice(-24)}" stops mid-word`,
      );
      assert.doesNotMatch(
        words,
        DANGLING_END,
        `${artist.name}: "${cut.slice(-24)}" ends on a hanging word`,
      );
    }
  }
});

test('every museum sheet has the small copy the artists index shows', async () => {
  for (const collection of prints.PRINT_CATALOG.collections) {
    if (prints.collectionKind(collection) !== 'museum') continue;
    for (const print of collection.prints) {
      const sheet = path.join(
        REPO_ROOT,
        'public',
        roomArtworkRelativePath(collection, print),
      );
      if (!existsSync(sheet)) continue;
      const small = prints.printSheetImage(collection, print);
      const file = path.join(REPO_ROOT, 'public', small.src);
      assert.ok(
        existsSync(file),
        `${small.src} is missing: run npm run product -- prepare ${collection.slug}`,
      );
      const {height, width} = await sharp(file).metadata();
      assert.deepEqual(
        {height, width},
        {height: small.height, width: small.width},
      );
    }
  }
});

test('an artist page title leads with the first type the shop lists', () => {
  const artist = {name: 'Vasily Kandinsky'};
  assert.equal(
    shops.artistPageTitle(artist, ['Prints', 'Canvas']),
    'Vasily Kandinsky: art prints and more | Clara Mendes',
  );
  assert.equal(
    shops.artistPageTitle(artist, ['Cushions', 'Blankets']),
    'Vasily Kandinsky: cushions and more | Clara Mendes',
  );
  assert.equal(
    shops.artistPageTitle(artist, ['Mugs']),
    'Vasily Kandinsky: mugs | Clara Mendes',
  );
  // The shipped data: Line and Colour has no paper prints on sale yet, and
  // its hanger, acrylic and metal prints were retired on 2026-12-02.
  const titles = Object.fromEntries(
    shops
      .publicArtists()
      .map(({artist: shipped, products}) => [
        shipped.slug,
        shops.artistPageTitle(shipped, shops.artistFamilies(products)),
      ]),
  );
  assert.match(titles.hokusai, /: art prints and more \|/);
  assert.match(titles.kandinsky, /: cushions and more \|/);
  assert.match(titles.mondrian, /: cushions and more \|/);
});

// A note names products by their running-copy words; each must be on sale.
const NOTE_WORDS = [
  [/(^|\. )Prints\b/, 'Prints'],
  [/framed prints/i, 'Framed prints'],
  [/\bcanvas\b/i, 'Canvas'],
  [/(?<!post)cards\b/i, 'Cards'],
  [/postcards/i, 'Postcards'],
  [/phone cases/i, 'Phone cases'],
  [/\bhanger\b/i, 'Hanger prints'],
  [/\bacrylic\b/i, 'Acrylic prints'],
  [/\bmetal\b/i, 'Metal prints'],
  [/\bmugs\b/i, 'Mugs'],
  [/\bcushions\b/i, 'Cushions'],
  [/\bblankets\b/i, 'Blankets'],
];

test("a curator's note names only product types the artist's shop lists", () => {
  const checked = [];
  for (const {artist, products} of shops.publicArtists()) {
    if (!artist.curatorNote) continue;
    const families = shops.artistFamilies(products);
    for (const [pattern, family] of NOTE_WORDS) {
      if (pattern.test(artist.curatorNote))
        assert.ok(families.includes(family), `${artist.slug} names ${family}`);
    }
    checked.push(artist.slug);
  }
  assert.ok(checked.includes('kandinsky') && checked.includes('mondrian'));
});

test('an edition blanket belongs to its work’s artist and adds no second work', () => {
  const all = shops.artistProducts();
  const expected = {
    'composition-with-red-yellow-and-blue-quote-blanket': 'piet-mondrian',
    'painting-with-troika-quote-blanket': 'vasily-kandinsky',
    'the-great-wave-off-kanagawa-quote-blanket': 'katsushika-hokusai',
  };
  for (const [handle, artistId] of Object.entries(expected)) {
    const product = all.find((entry) => entry.handle === handle);
    assert.ok(product, handle);
    assert.equal(product.artistId, artistId, handle);
    assert.equal(product.family, 'Blankets');
    assert.equal(product.collectionTag, 'Art & Words');
    // Shown with its work's plain print, which exists on disk.
    assert.ok(existsSync(path.join(REPO_ROOT, 'public', product.image)), product.image);
    assert.ok(
      existsSync(path.join(REPO_ROOT, 'public', product.sheet.src)),
      product.sheet.src,
    );
    assert.doesNotMatch(product.image, /art-and-words/);
    // The plain blanket of the same work is the same artist's too.
    const plain = all.find(
      (entry) =>
        entry.handle !== handle &&
        entry.family === 'Blankets' &&
        entry.artworkId === product.artworkId,
    );
    assert.equal(plain.artistId, artistId);
    // One work, however many editions: the artist page counts it once.
    const mine = all.filter((entry) => entry.artistId === artistId);
    assert.equal(
      shops.artistArtworks(mine).filter((art) => art.id === product.artworkId)
        .length,
      1,
    );
  }
  // An edition's prints are not art prints of anyone's shop.
  assert.equal(
    all.some((entry) => /-quote-art-print$/.test(entry.handle)),
    false,
  );
  // Grouped by data: an edition pointing at another artist's work fails
  // validation instead of landing in the wrong shop.
  const catalog = structuredClone(prints.PRINT_CATALOG);
  catalog.collections
    .find((entry) => entry.slug === 'art-and-words')
    .prints.find((print) => print.slug === 'painting-with-troika-quote').artworkId =
    'cma-1967.215';
  assert.match(
    shops.validateArtistLinks({catalog}).join('\n'),
    /art-and-words\/painting-with-troika-quote: artwork cma-1967.215 is already sold as art-and-words\/composition-with-red-yellow-and-blue-quote/,
  );
});
