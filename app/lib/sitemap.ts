// Relative imports keep this module loadable by the plain-Node test runner,
// which cannot resolve the Vite "~" alias.
import {
  EXTENSION_COLLECTION_HANDLE,
  EXTENSION_COLLECTION_POPULATED,
  FEATURE_PAGE_PATHS,
  hasReleasedExtensions,
  isFeaturePageHandle,
  isDemoCollection,
  isListedProduct,
  isOffThemeProductHandle,
  isOffThemeCollectionHandle,
  isUnreleasedExtensionHandle,
  ORIGINAL_ART_COLLECTIONS,
  shopProductTypes,
  type CatalogProductLike,
  type CatalogCollectionLike,
} from './catalogFilters.ts';
import {artistPath, publicArtists} from './artistShops.ts';
import {BLACK_FRIDAY_PATH, isBlackFridayWeek} from './blackFriday.ts';
import {BOOK_NOOKS_PATH, releasedBookNooks} from './bookNooks.ts';
import {shopCapsulePath} from './capsules.ts';
import {editionPagePath, listEditionPages} from './editionPages.ts';
import {listGalleryPages} from './galleryPages.ts';
import {GIFTS_PATH} from './giftPage.ts';
import {HOME_SETS_PATH} from './homeSetPricing.ts';
import {releasedPrintCollections} from './printCatalog.ts';
import {categoryPaths} from './singleTypeListing.ts';
import {STOREFRONT_ORIGIN} from './storefrontBasics.ts';

/**
 * Storefront routes that Shopify's generated sitemaps cannot know about.
 * Served as the `custom` sitemap type referenced from the sitemap index.
 * The five capsule landing pages are storefront-rendered from capsule tags
 * (no Shopify collection required), so they are listed here rather than in
 * Shopify's collections sitemap.
 */
export const CUSTOM_SITEMAP_PATHS: readonly string[] = [
  '/',
  '/collections/all',
  ...categoryPaths(shopProductTypes()),
  '/clothing',
  GIFTS_PATH,
  HOME_SETS_PATH,
  '/pastel-forms',
  ...(releasedBookNooks().length ? [BOOK_NOOKS_PATH] : []),
  // Artist shops exist only for approved artists with a released product.
  ...(publicArtists().length
    ? ['/artists', ...publicArtists().map(({artist}) => artistPath(artist))]
    : []),
  ...ORIGINAL_ART_COLLECTIONS.map(
    (collection) => `/collections/${collection.handle}`,
  ),
  // Released print-catalog collections have no landing page; their shop
  // filter URL is the canonical, indexable page.
  ...releasedPrintCollections().map((collection) =>
    shopCapsulePath(collection.slug),
  ),
  // Curated gallery edits — storefront-rendered like the capsule pages.
  ...listGalleryPages().map((page) => `/collections/${page.slug}`),
  // Edition lines (Art & Words) while they have a released product.
  ...listEditionPages().map((page) => editionPagePath(page.slug)),
  // Feature pages (e.g. /your-sky) replace their product URL.
  ...Object.values(FEATURE_PAGE_PATHS),
  '/our-story',
  '/contact',
  '/policies',
  '/policies/refund-policy',
  '/policies/privacy-policy',
  '/policies/shipping-policy',
  '/policies/terms-of-service',
];

/**
 * Shopify resources excluded from the sitemap: `/pages/contact` permanently
 * redirects to the custom `/contact` route, the US opt-out page to its
 * working copy on the checkout domain, and the `news` blog is empty until
 * the journal launches (its route is noindexed for the same reason).
 */
const EXCLUDED_RESOURCE_PATHS = new Set([
  'pages/contact',
  'pages/data-sharing-opt-out',
  'blogs/news',
]);

export function removeExcludedSitemapEntries(
  xml: string,
  products?: ReadonlyMap<string, CatalogProductLike>,
  collections?: ReadonlyMap<string, CatalogCollectionLike>,
) {
  return xml.replace(/<url>[\s\S]*?<\/url>/g, (entry) => {
    const loc = entry.match(/<loc>(.*?)<\/loc>/)?.[1] ?? '';
    const match = loc.match(/\/(products|collections|pages|blogs)\/([^/<]+)$/);
    if (!match) return entry;

    const [, type, handle] = match;
    if (EXCLUDED_RESOURCE_PATHS.has(`${type}/${handle}`)) return '';
    if (type === 'products' && isOffThemeProductHandle(handle)) return '';
    if (type === 'products' && isUnreleasedExtensionHandle(handle)) return '';
    if (type === 'products' && isFeaturePageHandle(handle)) return '';
    // With resolved metadata, missing/unpublished products fail closed. The
    // standalone helper's fallback admits only existing released handles.
    if (
      type === 'products' &&
      !isListedProduct(products ? (products.get(handle) ?? {}) : {handle})
    )
      return '';
    // The Everyday collection URL is only worth indexing once a family is
    // released AND the collection actually holds products (it is a manual
    // collection; an empty one redirects, and a redirecting sitemap entry
    // is worse than none).
    if (
      type === 'collections' &&
      handle === EXTENSION_COLLECTION_HANDLE &&
      !(hasReleasedExtensions() && EXTENSION_COLLECTION_POPULATED)
    ) {
      return '';
    }
    // Every other collection must pass the guard the collection route
    // applies before it queries Shopify: anything the route would send to
    // /collections/all (empty manual collections included) stays out.
    if (
      type === 'collections' &&
      isDemoCollection(collections ? (collections.get(handle) ?? {handle, products: {nodes: []}}) : {handle})
    ) return '';

    return entry;
  });
}

/** Actual published members admit future merchant collections without a code list. */
export async function filterSitemapCollectionEntries(
  xml: string,
  loadCollection: (handle: string) => Promise<CatalogCollectionLike | null>,
) {
  const handles = [...new Set(
    [...xml.matchAll(/<loc>[^<]*\/collections\/([^/<]+)<\/loc>/g)].map((match) => match[1]),
  )];
  const collections = new Map<string, CatalogCollectionLike>();
  for (const handle of handles) {
    if (isOffThemeCollectionHandle(handle)) continue;
    // The original art landing pages are intentionally code-backed previews.
    if (ORIGINAL_ART_COLLECTIONS.some((collection) => collection.handle === handle)) {
      collections.set(handle, {handle});
      continue;
    }
    const collection = await loadCollection(handle);
    if (collection) collections.set(handle, collection);
  }
  return removeExcludedSitemapEntries(xml, undefined, collections);
}

export const SITEMAP_COLLECTION_ELIGIBILITY_QUERY = `#graphql
  query SitemapCollectionEligibility($handle: String!, $after: String) {
    collection(handle: $handle) {
      handle
      products(first: 100, after: $after) {
        nodes {
          handle productType tags vendor
          storefrontApproved: metafield(namespace: "custom", key: "storefront_approved") { type value }
          fulfillmentVerified: metafield(namespace: "custom", key: "fulfillment_verified") { type value }
        }
        pageInfo { hasNextPage endCursor }
      }
    }
  }
` as const;

/** Resolve actual channel-visible metadata before emitting product URLs. */
export async function filterSitemapProductEntries(
  xml: string,
  loadProducts: (
    handles: string[],
  ) => Promise<Array<CatalogProductLike | null>>,
) {
  const handles = [
    ...new Set(
      [...xml.matchAll(/<loc>[^<]*\/products\/([^/<]+)<\/loc>/g)].map(
        (match) => match[1],
      ),
    ),
  ];
  if (!handles.length) return removeExcludedSitemapEntries(xml);
  const products = new Map<string, CatalogProductLike>();
  // Bounded aliases keep request cost predictable even for a large sitemap.
  for (let offset = 0; offset < handles.length; offset += 40) {
    const batch = await loadProducts(handles.slice(offset, offset + 40));
    for (const product of batch) {
      if (product?.handle) products.set(product.handle, product);
    }
  }
  return removeExcludedSitemapEntries(xml, products);
}

/** Handles travel only as GraphQL variables; aliases are generated integers. */
export function sitemapProductEligibilityQuery(handles: string[]) {
  const variables = Object.fromEntries(
    handles.map((handle, index) => [`handle${index}`, handle]),
  );
  const definitions = handles
    .map((_, index) => `$handle${index}: String!`)
    .join(', ');
  const selections = handles
    .map(
      (_, index) => `product${index}: product(handle: $handle${index}) {
    handle productType tags vendor
    storefrontApproved: metafield(namespace: "custom", key: "storefront_approved") { type value }
    fulfillmentVerified: metafield(namespace: "custom", key: "fulfillment_verified") { type value }
  }`,
    )
    .join('\n');
  return {
    query: `query SitemapProductEligibility(${definitions}) { ${selections} }`,
    variables,
  };
}

/** How long a crawler may keep the custom sitemap. */
export const CUSTOM_SITEMAP_MAX_AGE_SECONDS = 60 * 60 * 24;

/**
 * Pages listed for a period only. /black-friday is indexable while the sale
 * is open and noindex before and after it, so it is listed only while the
 * sale is open now and will still be open when a copy fetched now goes stale.
 */
export function seasonalSitemapPaths(now: Date): string[] {
  const staleAt = new Date(
    now.getTime() + CUSTOM_SITEMAP_MAX_AGE_SECONDS * 1000,
  );
  return isBlackFridayWeek(now) && isBlackFridayWeek(staleAt)
    ? [BLACK_FRIDAY_PATH]
    : [];
}

export function buildCustomRoutesSitemapXml(now: Date = new Date()) {
  const urls = [...CUSTOM_SITEMAP_PATHS, ...seasonalSitemapPaths(now)].map(
    (path) =>
      `  <url><loc>${STOREFRONT_ORIGIN}${path === '/' ? '' : path}</loc><changefreq>weekly</changefreq></url>`,
  ).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>`;
}

/**
 * Leaves a page or blog section out of the index while the exclusions above
 * empty it: Shopify counts its own entries, so it lists a section whose only
 * page we remove. A section that cannot be read stays listed.
 */
export async function removeEmptySitemapSections(
  indexXml: string,
  loadSection: (type: string, page: string) => Promise<string>,
) {
  const sections = [
    ...indexXml.matchAll(
      /[ \t]*<sitemap><loc>[^<]*\/sitemap\/(pages|blogs)\/(\d+)\.xml<\/loc><\/sitemap>\n?/g,
    ),
  ];
  const empty = await Promise.all(
    sections.map(async ([, type, page]) => {
      try {
        const xml = await loadSection(type, page);
        return !removeExcludedSitemapEntries(xml).includes('<loc>');
      } catch (error) {
        console.error(`Sitemap section ${type}/${page} could not be read`, error);
        return false;
      }
    }),
  );
  return sections.reduce(
    (xml, [entry], index) => (empty[index] ? xml.replace(entry, '') : xml),
    indexXml,
  );
}

/**
 * Appends the custom-routes child sitemap to Shopify's generated sitemap
 * index so bespoke storefront and policy routes are discoverable by crawlers.
 */
export function injectCustomSitemapEntry(indexXml: string, origin: string) {
  const entry = `<sitemap><loc>${origin}/sitemap/custom/1.xml</loc></sitemap>`;
  if (indexXml.includes(entry)) return indexXml;

  return indexXml.replace(/<\/sitemapindex>/, `${entry}\n</sitemapindex>`);
}

/** The one journal today; its articles live under it, not under `/articles`. */
export const JOURNAL_BLOG_HANDLE = 'karina-of-time';

/**
 * The Shopify child sitemaps the index lists and the `sitemap.$type.$page`
 * route serves. Hydrogen's default index also lists `metaObjects`, which
 * this storefront has no pages for, so the index passes these explicitly.
 */
export const SITEMAP_INDEX_TYPES = [
  'products',
  'pages',
  'collections',
  'articles',
  'blogs',
] as const;

/** The child sitemap types Hydrogen's `getSitemap` knows how to build. */
export const SITEMAP_TYPES: ReadonlySet<string> = new Set(SITEMAP_INDEX_TYPES);

/**
 * Storefront URL for a Shopify sitemap resource. Hydrogen hands over the
 * bare article handle with type `articles`; the storefront serves articles
 * at `/blogs/<blog>/<article>`, so that type needs the journal's handle.
 */
export function sitemapLink({
  type,
  baseUrl,
  handle,
}: {
  type: string;
  baseUrl: string;
  handle?: string | null;
  locale?: string;
}) {
  if (type === 'articles') {
    return `${baseUrl}/blogs/${JOURNAL_BLOG_HANDLE}/${handle ?? ''}`;
  }
  return `${baseUrl}/${type}/${handle ?? ''}`;
}

/**
 * Hydrogen looks the type up in a plain object and parses the page with
 * `parseInt`, so `constructor` or `abc` would reach the Storefront API and
 * fail; both are refused up front.
 */
export function isValidSitemapRequest(
  type: string | undefined,
  page: string | undefined,
) {
  return (
    Boolean(type) &&
    SITEMAP_TYPES.has(type as string) &&
    /^[1-9][0-9]*$/.test(page ?? '')
  );
}
