import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {robotsTxtData} from '../app/lib/robots.ts';
import {categoryPath, singleTypeFilter, singleTypeListingCopy} from '../app/lib/singleTypeListing.ts';
import {parseFacetSelection} from '../app/lib/catalogFacets.ts';
import {releasedPrintCollections} from '../app/lib/printCatalog.ts';
import {releasedBookNooks} from '../app/lib/bookNooks.ts';
import {
  buildCustomRoutesSitemapXml,
  CUSTOM_SITEMAP_PATHS,
  injectCustomSitemapEntry,
  removeEmptySitemapSections,
  removeExcludedSitemapEntries,
} from '../app/lib/sitemap.ts';
import {
  CUSTOM_SITEMAP_MAX_AGE_SECONDS,
  seasonalSitemapPaths,
} from '../app/lib/sitemap.ts';
import {
  BLACK_FRIDAY_END,
  BLACK_FRIDAY_PATH,
  BLACK_FRIDAY_START,
} from '../app/lib/blackFriday.ts';

const entry = (loc) =>
  `<url>\n  <loc>${loc}</loc>\n  <lastmod>2026-07-01</lastmod>\n</url>`;

// Obsolete duplicate page and empty blog are removed; real resources stay
const xml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset>',
  entry('https://shopclaramendes.com/pages/contact'),
  entry('https://shopclaramendes.com/pages/data-sharing-opt-out'),
  entry('https://shopclaramendes.com/blogs/news'),
  entry('https://shopclaramendes.com/products/quiet-form-i-art-print'),
  entry('https://shopclaramendes.com/products/acne-cream'),
  entry('https://shopclaramendes.com/collections/snowboards'),
  entry('https://shopclaramendes.com/products/your-sky-star-map'),
  entry('https://shopclaramendes.com/products/first-light-birth-poster'),
  entry('https://shopclaramendes.com/products/fine-art-greeting-card'),
  entry('https://shopclaramendes.com/products/fine-art-postcard'),
  entry('https://shopclaramendes.com/products/large-fine-art-print-16x20'),
  entry('https://shopclaramendes.com/products/stretched-canvas-art-16x20'),
  entry(
    'https://shopclaramendes.com/products/art-premium-fleece-blanket-30x40',
  ),
  entry('https://shopclaramendes.com/products/clara-mendes-art-calendar-2027'),
  entry('https://shopclaramendes.com/products/clara-mendes-art-calendar-2026'),
  entry(
    'https://shopclaramendes.com/products/the-great-wave-off-kanagawa-canvas',
  ),
  entry(
    'https://shopclaramendes.com/products/the-great-wave-off-kanagawa-metal-print',
  ),
  entry(
    'https://shopclaramendes.com/products/the-great-wave-off-kanagawa-greeting-card',
  ),
  entry(
    'https://shopclaramendes.com/products/lozenge-composition-acrylic-print',
  ),
  entry('https://shopclaramendes.com/products/lozenge-composition-cushion'),
  entry('https://shopclaramendes.com/collections/clara-mendes-art-living'),
  '</urlset>',
].join('\n');

const filtered = removeExcludedSitemapEntries(xml);
assert.ok(!filtered.includes('/pages/contact'), 'obsolete contact page kept');
assert.ok(!filtered.includes('/blogs/news'), 'empty blog kept');
assert.ok(!filtered.includes('/products/acne-cream'), 'off-theme product kept');
assert.ok(
  !filtered.includes('/collections/snowboards'),
  'legacy collection kept',
);
assert.ok(
  !filtered.includes('/products/your-sky-star-map'),
  'the star map is sold on its feature page, not as a product URL',
);
assert.ok(
  !filtered.includes('/products/first-light-birth-poster'),
  'staged birth poster leaked into the sitemap',
);
// Released extension families are kept; every dark family is stripped —
// including the calendar's retired previous handle, which may still be the
// live Shopify handle until the in-place rename runs.
// The studio cards and postcards were retired on 2026-12-02: they leave
// the sitemap with the deploy, while Shopify may still publish them.
assert.ok(
  !filtered.includes('/products/fine-art-greeting-card'),
  'retired greeting card leaked into the sitemap',
);
assert.ok(
  !filtered.includes('/products/fine-art-postcard'),
  'retired postcard leaked into the sitemap',
);
// So do the museum products of a retired family; the families still on
// sale stay.
for (const retired of [
  'the-great-wave-off-kanagawa-metal-print',
  'the-great-wave-off-kanagawa-greeting-card',
  'lozenge-composition-acrylic-print',
])
  assert.ok(
    !filtered.includes(`/products/${retired}`),
    `${retired} leaked into the sitemap`,
  );
assert.ok(filtered.includes('/products/the-great-wave-off-kanagawa-canvas'));
assert.ok(filtered.includes('/products/lozenge-composition-cushion'));
assert.ok(!filtered.includes('/products/large-fine-art-print-16x20'));
assert.ok(filtered.includes('/products/stretched-canvas-art-16x20'));
assert.ok(
  !filtered.includes('/products/art-premium-fleece-blanket-30x40'),
  'dark blanket leaked into the sitemap',
);
assert.ok(
  !filtered.includes('/products/clara-mendes-art-calendar-2027'),
  'dark calendar leaked into the sitemap',
);
assert.ok(
  !filtered.includes('/products/clara-mendes-art-calendar-2026'),
  'retired calendar handle leaked into the sitemap',
);
// The Everyday collection still holds a released family (the canvas).
assert.ok(
  filtered.includes('/collections/clara-mendes-art-living'),
  'populated Everyday collection missing from the sitemap',
);
// It redirects to the checkout domain, where its form works.
assert.ok(!filtered.includes('/pages/data-sharing-opt-out'));
assert.ok(filtered.includes('/products/quiet-form-i-art-print'));

const categories = [
  '/collections/all?type=Art+Prints',
  '/collections/all?type=Framed+Art',
  '/collections/all?type=Canvas+Art',
  '/collections/all?type=Phone+Cases',
  '/collections/all?type=Mugs',
  '/collections/all?type=Cushions',
  '/collections/all?type=Blankets',
  '/collections/all?type=Socks',
  '/collections/all?type=Jigsaw+Puzzles',
  '/collections/all?type=Plant+Pots',
];
const googlebot = robotsTxtData({}).split('User-agent: Googlebot\n')[1].split('User-agent:')[0];
assert.ok(googlebot.includes('Disallow: /collections/*?type='));
assert.ok(googlebot.includes('Disallow: /collections/*+*'));
assert.deepEqual(
  googlebot.split('\n').filter((rule) => rule.startsWith('Allow: /collections/')),
  categories.map((path) => `Allow: ${path}$`),
);
const titles = new Set();
const descriptions = new Set();
for (const path of categories) {
  const params = new URLSearchParams(path.split('?')[1]);
  const type = params.get('type');
  params.set('sort', 'price-asc');
  const selected = singleTypeFilter(parseFacetSelection(params));
  assert.equal(categoryPath(selected, [type]), path);
  assert.equal(categoryPath(selected, []), null);
  const copy = singleTypeListingCopy(type);
  assert.equal(copy.heading, type);
  assert.ok(copy.description.length <= 155);
  assert.ok(`${copy.title} | Clara Mendes`.length <= 62);
  titles.add(copy.title);
  descriptions.add(copy.description);
  params.set('min', '12');
  assert.equal(singleTypeFilter(parseFacetSelection(params)), null);
}
assert.equal(titles.size, categories.length);
assert.equal(descriptions.size, categories.length);
assert.equal(categoryPath('Book Nooks', ['Book Nooks']), null);
assert.equal(categoryPath('Unknown', ['Unknown']), null);

// Custom child sitemap covers the important storefront routes, including
// the five tag-backed capsule landing pages and the twelve curated gallery
// edits Shopify cannot know about
assert.deepEqual(
  [...CUSTOM_SITEMAP_PATHS],
  [
    '/',
    '/collections/all',
    ...categories,
    '/clothing',
    '/gifts',
    // Home sets: the throw, cushion and mug of one artwork.
    '/sets',
    '/pastel-forms',
    // The book nook page exists only while a nook is released.
    ...(releasedBookNooks().length ? ['/book-nooks'] : []),
    // Public artist shops (approved, with a released product), by sortName.
    '/artists',
    '/artists/anna-atkins',
    '/artists/henri-edmond-cross',
    '/artists/degas',
    '/artists/kate-faulkner',
    '/artists/paul-gauguin',
    '/artists/van-gogh',
    '/artists/armand-guillaumin',
    '/artists/jan-davidsz-de-heem',
    '/artists/hiroshige',
    '/artists/hokusai',
    '/artists/theo-van-hoytema',
    '/artists/jan-van-huysum',
    '/artists/kamisaka-sekka',
    '/artists/kandinsky',
    '/artists/klimt',
    '/artists/abraham-mignon',
    '/artists/mondrian',
    '/artists/monet',
    '/artists/william-morris',
    '/artists/alphonse-mucha',
    '/artists/ohara-koson',
    '/artists/dagobert-peche',
    '/artists/odilon-redon',
    '/artists/pierre-joseph-redoute',
    '/artists/renoir',
    '/artists/henri-rousseau',
    '/artists/sakai-hoitsu',
    '/artists/arthur-silver',
    '/artists/suzuki-kiitsu',
    '/artists/vermeer',
    '/artists/yoshida-hiroshi',
    '/collections/quiet-form',
    '/collections/patina-blue',
    '/collections/neo-deco',
    '/collections/midnight-garden',
    '/collections/sunlit-mosaic',
    // Released print-catalog collections: their shop filter is the page.
    ...releasedPrintCollections().map(
      (collection) => `/collections/all?capsule=${collection.slug}`,
    ),
    '/collections/terracotta-wall-art',
    '/collections/blue-abstract-wall-art',
    '/collections/geometric-wall-art',
    '/collections/art-deco-prints',
    '/collections/dark-botanical-wall-art',
    '/collections/abstract-wall-art',
    '/collections/living-room-wall-art',
    '/collections/bedroom-wall-art',
    '/collections/wall-art-sets-of-3',
    '/collections/warm-minimalist-wall-art',
    '/collections/terracotta-gallery-wall',
    '/collections/ink-and-cream-gallery-wall',
    '/collections/art-and-words',
    '/your-sky',
    '/our-story',
    '/contact',
    '/policies',
    '/policies/refund-policy',
    '/policies/privacy-policy',
    '/policies/shipping-policy',
    '/policies/terms-of-service',
  ],
);
const customXml = buildCustomRoutesSitemapXml();
assert.ok(customXml.startsWith('<?xml'));
for (const path of categories) {
  assert.ok(customXml.includes(`<loc>https://shopclaramendes.com${path}</loc>`));
}
assert.ok(customXml.includes('<loc>https://shopclaramendes.com</loc>'));
assert.ok(
  customXml.includes('<loc>https://shopclaramendes.com/collections/all</loc>'),
);
assert.ok(
  customXml.includes(
    '<loc>https://shopclaramendes.com/collections/quiet-form</loc>',
  ),
);
assert.ok(
  customXml.includes(
    '<loc>https://shopclaramendes.com/collections/midnight-garden</loc>',
  ),
);
assert.ok(
  customXml.includes('<loc>https://shopclaramendes.com/our-story</loc>'),
);
assert.ok(customXml.includes('<loc>https://shopclaramendes.com/contact</loc>'));
assert.ok(
  customXml.includes('<loc>https://shopclaramendes.com/policies</loc>'),
);
assert.ok(
  customXml.includes(
    '<loc>https://shopclaramendes.com/policies/refund-policy</loc>',
  ),
);
assert.ok(
  customXml.includes(
    '<loc>https://shopclaramendes.com/policies/privacy-policy</loc>',
  ),
);
assert.ok(
  customXml.includes(
    '<loc>https://shopclaramendes.com/policies/shipping-policy</loc>',
  ),
);
assert.ok(
  customXml.includes(
    '<loc>https://shopclaramendes.com/policies/terms-of-service</loc>',
  ),
);
assert.ok(!customXml.includes('/cart'));
assert.ok(!customXml.includes('/account'));
assert.ok(!customXml.includes('/search'));

// The custom child is appended to the index exactly once
const index = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<sitemapindex>',
  '<sitemap><loc>https://shopclaramendes.com/sitemap/products/1.xml</loc></sitemap>',
  '</sitemapindex>',
].join('\n');

const injected = injectCustomSitemapEntry(index, 'https://shopclaramendes.com');
assert.ok(
  injected.includes(
    '<sitemap><loc>https://shopclaramendes.com/sitemap/custom/1.xml</loc></sitemap>',
  ),
);
assert.ok(injected.trimEnd().endsWith('</sitemapindex>'));
assert.equal(
  injectCustomSitemapEntry(injected, 'https://shopclaramendes.com'),
  injected,
  'injection must be idempotent',
);

// A section whose only entries are excluded is not listed; one that keeps an
// entry, or cannot be read, is. The other sections are never read here.
{
  const child = (path) =>
    `  <sitemap><loc>https://shopclaramendes.com/sitemap/${path}.xml</loc></sitemap>`;
  const paths = ['products/1', 'pages/1', 'pages/2', 'collections/1', 'blogs/1'];
  const full = ['<sitemapindex>', ...paths.map(child), '</sitemapindex>'].join('\n');
  const optOut = `<urlset>${entry('https://shopclaramendes.com/pages/data-sharing-opt-out')}</urlset>`;
  const run = async (sections) => {
    const read = [];
    const xml = await removeEmptySitemapSections(full, async (type, page) => {
      read.push(`${type}/${page}`);
      const section = sections[`${type}/${page}`];
      if (!section) throw new Error('Shopify did not answer');
      return section;
    });
    return {read, left: paths.filter((path) => xml.includes(child(path))), xml};
  };

  const {read, left, xml: trimmed} = await run({
    'pages/1': optOut,
    'pages/2': `<urlset>${entry('https://shopclaramendes.com/pages/size-guide')}</urlset>`,
    'blogs/1': `<urlset>${entry('https://shopclaramendes.com/blogs/karina-of-time')}</urlset>`,
  });
  assert.deepEqual(read, ['pages/1', 'pages/2', 'blogs/1']);
  assert.deepEqual(left, ['products/1', 'pages/2', 'collections/1', 'blogs/1']);
  assert.ok(trimmed.endsWith('</sitemapindex>'));

  const logged = [];
  const error = console.error;
  console.error = (message) => logged.push(message);
  try {
    assert.deepEqual((await run({'pages/1': optOut})).left, [
      'products/1',
      'pages/2',
      'collections/1',
      'blogs/1',
    ]);
  } finally {
    console.error = error;
  }
  assert.equal(logged.length, 2);
}

// Collections the collection route would redirect to /collections/all (empty
// manual collections, legacy handles) must not be advertised either — the
// live Shopify sitemap listed two empty "everyday living" collections.
{
  const {isValidSitemapRequest, SITEMAP_INDEX_TYPES, sitemapLink} =
    await import('../app/lib/sitemap.ts');
  const collectionsXml = [
    '<urlset>',
    entry('https://shopclaramendes.com/collections/art-for-everyday-living'),
    entry('https://shopclaramendes.com/collections/art-for-everyday-living-1'),
    entry('https://shopclaramendes.com/collections/quiet-form'),
    '</urlset>',
  ].join('\n');
  const kept = removeExcludedSitemapEntries(collectionsXml);
  assert.ok(
    !kept.includes('art-for-everyday-living'),
    'empty collection advertised',
  );
  assert.ok(
    kept.includes('/collections/quiet-form'),
    'capsule collection dropped',
  );

  // Articles are served under their blog, never under /articles.
  assert.equal(
    sitemapLink({
      type: 'articles',
      baseUrl: 'https://shopclaramendes.com',
      handle: 'why-karina-of-time',
    }),
    'https://shopclaramendes.com/blogs/karina-of-time/why-karina-of-time',
  );
  assert.equal(
    sitemapLink({
      type: 'products',
      baseUrl: 'https://shopclaramendes.com',
      handle: 'quiet-form-i-art-print',
    }),
    'https://shopclaramendes.com/products/quiet-form-i-art-print',
  );

  assert.equal(isValidSitemapRequest('products', '1'), true);
  assert.equal(isValidSitemapRequest('articles', '12'), true);
  assert.equal(isValidSitemapRequest('constructor', '1'), false);
  assert.equal(isValidSitemapRequest('toString', '1'), false);
  assert.equal(isValidSitemapRequest('products', 'abc'), false);
  assert.equal(isValidSitemapRequest('products', '0'), false);
  assert.equal(isValidSitemapRequest(undefined, '1'), false);

  // Every child sitemap the index lists must be served: no metaobjects
  // (Hydrogen's default index adds them; the storefront has no such pages).
  for (const type of SITEMAP_INDEX_TYPES) {
    assert.equal(isValidSitemapRequest(type, '1'), true, type);
  }
  assert.ok(!SITEMAP_INDEX_TYPES.some((type) => /metaobject/i.test(type)));
  assert.equal(isValidSitemapRequest('metaobjects', '1'), false);
  assert.match(
    readFileSync(
      new URL('../app/routes/[sitemap.xml].tsx', import.meta.url),
      'utf8',
    ),
    /types: \[\.\.\.SITEMAP_INDEX_TYPES\]/,
  );
}

// /black-friday is indexable only while the sale is open (the route sets
// noindex before and after), so the sitemap lists it only then, and stops
// one cache lifetime before the end: a copy fetched now is never stale
// enough to list a noindex page.
{
  const at = (ms) => new Date(ms);
  const start = BLACK_FRIDAY_START.getTime();
  const end = BLACK_FRIDAY_END.getTime();
  const cache = CUSTOM_SITEMAP_MAX_AGE_SECONDS * 1000;
  const loc = `<loc>https://shopclaramendes.com${BLACK_FRIDAY_PATH}</loc>`;

  assert.deepEqual(seasonalSitemapPaths(at(start - 1)), []);
  assert.deepEqual(seasonalSitemapPaths(at(start)), [BLACK_FRIDAY_PATH]);
  assert.deepEqual(seasonalSitemapPaths(at(end - cache - 1)), [
    BLACK_FRIDAY_PATH,
  ]);
  assert.deepEqual(seasonalSitemapPaths(at(end - cache)), []);
  assert.deepEqual(seasonalSitemapPaths(at(end)), []);

  assert.ok(buildCustomRoutesSitemapXml(at(start)).includes(loc));
  assert.ok(!buildCustomRoutesSitemapXml(at(start - 1)).includes(loc));
  assert.ok(!buildCustomRoutesSitemapXml(at(end)).includes(loc));
  // The permanent list never names it: it would outlive the sale.
  assert.ok(!CUSTOM_SITEMAP_PATHS.includes(BLACK_FRIDAY_PATH));
  // The route serves the same lifetime the rule above counts with.
  assert.match(
    readFileSync(
      new URL('../app/routes/sitemap.$type.$page[.xml].tsx', import.meta.url),
      'utf8',
    ),
    /max-age=\$\{CUSTOM_SITEMAP_MAX_AGE_SECONDS\}/,
  );
}
