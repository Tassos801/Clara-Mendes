import {Link, redirect, useLoaderData} from 'react-router';
import {Analytics, getPaginationVariables} from '@shopify/hydrogen';
import {ensurePaginatedData} from '~/lib/pagination';
import type {Route} from './+types/collections.$handle';
import {
  buildCollectionAnalyticsProducts,
  CollectionView,
  SHOP_PRODUCT_TYPES,
} from './collections.all';
import {heroBackdropMeta} from '~/lib/heroBackdrop';
import type {
  CollectionLink,
  CollectionProductConnection,
  CollectionViewData,
} from './collections.all';
import {
  ClaraProductCard,
  ProductCardStyles,
  type ClaraCardProduct,
} from '~/components/ClaraProductCard';
import {FewProducts} from '~/components/FewProducts';
import {PageHead} from '~/components/PageHead';
import {CollectionTile} from '~/components/ShopFront';
import {StructuredData} from '~/components/StructuredData';
import {
  WallSetPurchase,
  type WallSetPurchaseProduct,
} from '~/components/WallSetPurchase';
import {BRAND} from '~/content/brand';
import {buildCapsuleTagQuery} from '~/lib/capsules';
import {
  capsulePagePath,
  getCapsulePage,
  listCapsulePages,
  type CapsulePage,
} from '~/lib/capsulePages';
import {
  editionPagePath,
  editionTagQuery,
  getEditionPage,
  type EditionPage,
} from '~/lib/editionPages';
import {
  buildGalleryTagQuery,
  galleryPagePath,
  getGalleryPage,
  listGalleryPages,
  type GalleryPage,
} from '~/lib/galleryPages';
import {
  filterDemoCollections,
  filterDemoProducts,
  isDemoCollection,
  isOffThemeCollectionHandle,
} from '~/lib/catalogFilters';
import {withDeliveryReach} from '~/lib/deliveryReach.server';
import {
  clothingCategories,
  clothingCapsules,
  isClothingProduct,
  isClothingProductType,
  isRetiredClothingHandle,
} from '~/lib/clothing';
import {loadClothingProducts} from '~/lib/clothing.server';
import {
  collectionHero,
  heroNamesShipping,
  usCollectionHero,
} from '~/lib/collectionHeroes';
import {
  buildCollectionProductFilters,
  hasCardFacets,
  listingCurrency,
  matchesCardFacets,
  extractFacetOptions,
  normalizeSingleProductTypeSearch,
  parseFacetSelection,
  type StorefrontFilterFacet,
} from '~/lib/catalogFacets';
import {
  getCollectionProductsSortInput,
  getCollectionSortValue,
} from '~/lib/collectionSort';
import {pageHeadPicture} from '~/lib/pageHeads';
import {PRODUCT_CARD_FRAGMENT} from '~/lib/productCardFragment';
import {
  buyableOrAll,
  leadPicture,
  lowestPrice,
} from '~/lib/shopFront.server';
import {otherCollections} from '~/lib/shopPages.server';
import type {PlacePicture, ShopCollection} from '~/lib/shopPlaces';
import {getWallSet, type WallSet} from '~/lib/wallSets';
import {
  breadcrumbSchema,
  buildSeoMeta,
  collectionSchema,
  getCanonicalUrl,
} from '~/lib/seo';
import {
  DELIVERY_EU_BUSINESS_DAYS,
  DELIVERY_INTERNATIONAL_BUSINESS_DAYS,
  DELIVERY_US_BUSINESS_DAYS,
  DISPATCH_WINDOW_BUSINESS_DAYS,
  readsUsDelivery,
  RETURN_WINDOW_DAYS,
  STOREFRONT_ORIGIN,
} from '~/lib/storefrontBasics';
import shopStyles from '~/styles/shop-front.css?url';
import pageStyles from '~/styles/shop-pages.css?url';

type WallSetData = {
  set: WallSet;
  products: WallSetPurchaseProduct[];
} | null;

type CapsuleLoaderData = {
  kind: 'capsule';
  page: CapsulePage;
  products: ClaraCardProduct[];
  /** The lowest price of the prints, "€29.99". */
  from: string | null;
  /** The first print in a room. */
  lead: PlacePicture | null;
  others: ShopCollection[];
  seoUrl: string;
  wallSet: WallSetData;
};

type GalleryLoaderData = {
  kind: 'gallery';
  page: GalleryPage;
  products: ClaraCardProduct[];
  relatedEdits: Array<{slug: string; title: string; subtitle: string}>;
  capsuleCards: Array<{slug: string; title: string; subtitle: string}>;
  seoUrl: string;
  /** US buyer: the Delivery fact shows the US window (prints reach the US). */
  usDelivery: boolean;
  wallSet: WallSetData;
};

type EditionLoaderData = {
  kind: 'edition';
  page: EditionPage;
  products: ClaraCardProduct[];
  seoUrl: string;
};

type ShopifyCollectionLoaderData = CollectionViewData & {
  kind?: undefined;
};

/* Only the pages of our own collections use these; a list keeps its styles in
   collections.all.tsx, and every rule here asks for a class of theirs. */
export const links: Route.LinksFunction = () => [
  {rel: 'stylesheet', href: shopStyles},
  {rel: 'stylesheet', href: pageStyles},
];

export const meta: Route.MetaFunction = ({data, matches}) => {
  if (
    data &&
    'kind' in data &&
    (data.kind === 'capsule' ||
      data.kind === 'gallery' ||
      data.kind === 'edition')
  ) {
    return buildSeoMeta({
      description: data.page.metaDescription,
      image: data.products[0]?.featuredImage?.url,
      title: data.page.seoTitle,
      url: data.seoUrl,
    });
  }

  const collection = data as ShopifyCollectionLoaderData | undefined;
  const seo = buildSeoMeta({
    description:
      collection?.description ?? BRAND.shopAll.collectionFallback,
    title: collection?.heading ?? 'Collection',
    url: collection?.seoUrl ?? `${STOREFRONT_ORIGIN}/collections/all`,
  });
  // Collections without their own hero paint the shared interior.
  return collection && !collection.hero ? [...seo, ...heroBackdropMeta(matches)] : seo;
};

/**
 * The collection's hero. A hero that names a shipping fee in EUR shows a US
 * (USD) buyer its US wording without a figure, so no euro amount reaches a
 * dollar page (docs/us-market, A3). No cart is quoted for it: Shopify counts
 * each cart as a visit that added to cart.
 */
function collectionHeroFor(
  context: Route.LoaderArgs['context'],
  handle: string,
) {
  if (context.storefront.i18n.country !== 'US' || !heroNamesShipping(handle))
    return collectionHero(handle);
  return usCollectionHero(handle, null);
}

export async function loader({context, params, request}: Route.LoaderArgs) {
  const handle = params.handle;

  // A retired clothing line's collection (Quiet Current) opens /clothing.
  if (isRetiredClothingHandle('collection', handle)) {
    throw redirect('/clothing', 301);
  }

  // Gallery slugs are storefront-only routes, so the stale-Shopify-collection
  // guard must not swallow them; they never reach the Shopify query below.
  if (
    !handle ||
    handle === 'all' ||
    (isOffThemeCollectionHandle(handle) && !getGalleryPage(handle))
  ) {
    throw redirect('/collections/all');
  }

  // The five capsule pages render from the sync-guaranteed capsule tags, so
  // they exist (and stay indexable) independently of any Shopify collection.
  const page = getCapsulePage(handle);
  if (page) {
    const [data, wallSet] = await Promise.all([
      context.storefront.query(CAPSULE_PAGE_QUERY, {
        variables: {
          first: 6,
          query: buildCapsuleTagQuery(page.capsule),
        },
      }),
      loadWallSet(context, getWallSet(handle)),
    ]);

    const catalogOrder = page.capsule.handles;
    const products = await withDeliveryReach(
      context.storefront,
      filterDemoProducts(
        (data.products?.nodes ?? []) as ClaraCardProduct[],
      ).sort(
        (a, b) =>
          catalogOrder.indexOf(a.handle) - catalogOrder.indexOf(b.handle),
      ),
    );

    return {
      kind: 'capsule',
      from: lowestPrice(buyableOrAll(products)),
      lead: products[0] ? leadPicture(products[0]) : null,
      others: otherCollections(page.slug),
      page,
      products,
      seoUrl: getCanonicalUrl(request, capsulePagePath(page.slug)),
      wallSet,
    } satisfies CapsuleLoaderData;
  }

  // The curated gallery edits render from the same capsule tags, filtered to
  // each page's hand-picked handle list — indexable "shop by" pages that need
  // no Shopify collection.
  const galleryPage = getGalleryPage(handle);
  if (galleryPage) {
    const [data, wallSet] = await Promise.all([
      context.storefront.query(CAPSULE_PAGE_QUERY, {
        variables: {
          first: 15,
          query: buildGalleryTagQuery(galleryPage),
        },
      }),
      loadWallSet(context, getWallSet(handle)),
    ]);

    const curated = galleryPage.handles;
    const products = await withDeliveryReach(
      context.storefront,
      filterDemoProducts((data.products?.nodes ?? []) as ClaraCardProduct[])
        .filter((product) => curated.includes(product.handle))
        .sort((a, b) => curated.indexOf(a.handle) - curated.indexOf(b.handle)),
    );

    return {
      kind: 'gallery',
      capsuleCards: listCapsulePages()
        .filter((capsule) => galleryPage.capsules.includes(capsule.slug))
        .map((capsule) => ({
          slug: capsule.slug,
          subtitle: capsule.subtitle,
          title: capsule.capsule.title,
        })),
      page: galleryPage,
      products,
      relatedEdits: listGalleryPages()
        .filter((other) => galleryPage.related.includes(other.slug))
        .map((other) => ({
          slug: other.slug,
          subtitle: other.subtitle,
          title: other.title,
        })),
      seoUrl: getCanonicalUrl(request, galleryPagePath(galleryPage.slug)),
      usDelivery: readsUsDelivery({
        buyerCountry: context.storefront.i18n.country,
      }),
      wallSet,
    } satisfies GalleryLoaderData;
  }

  // Edition lines (Art & Words) list their released catalog products by the
  // collection's title tag; no Shopify collection is needed.
  const editionPage = getEditionPage(handle);
  if (editionPage) {
    const data = await context.storefront.query(CAPSULE_PAGE_QUERY, {
      variables: {first: 50, query: editionTagQuery(editionPage)},
    });
    const released = editionPage.handles;
    const products = await withDeliveryReach(
      context.storefront,
      filterDemoProducts((data.products?.nodes ?? []) as ClaraCardProduct[])
        .filter((product) => released.includes(product.handle))
        .sort((a, b) => released.indexOf(a.handle) - released.indexOf(b.handle)),
    );
    return {
      kind: 'edition',
      page: editionPage,
      products,
      seoUrl: getCanonicalUrl(request, editionPagePath(editionPage.slug)),
    } satisfies EditionLoaderData;
  }

  const searchParams = new URL(request.url).searchParams;
  const sort = getCollectionSortValue(searchParams);
  const facetSelection = parseFacetSelection(searchParams);
  // Price and stock are filtered on the loaded cards, so read a whole
  // collection at once: ours hold far fewer than this.
  const paginationVariables = getPaginationVariables(request, {
    pageBy: hasCardFacets(facetSelection) ? 100 : 24,
  });
  const productFilters = buildCollectionProductFilters(facetSelection);
  // Clothing only adds tabs: a failed read leaves the collection up. The
  // listing loads alongside it; the type redirect below still wins, so the
  // listing's outcome is only awaited after it.
  const clothingLoad = loadClothingProducts(context.storefront).catch(
    () => [],
  );
  const listingLoad = context.storefront.query(COLLECTION_QUERY, {
    variables: {
      ...paginationVariables,
      ...getCollectionProductsSortInput(sort),
      filters: productFilters.length > 0 ? productFilters : null,
      handle,
    },
  });
  // Settled here so a redirect thrown first leaves no unhandled rejection.
  listingLoad.catch(() => {});
  const clothing = await clothingLoad;
  const supportedTypes = [
    ...new Set([
      ...SHOP_PRODUCT_TYPES,
      ...clothing
        .map((product) => product.productType)
        .filter((type): type is string => Boolean(type)),
    ]),
  ];
  const normalizedProductTypes = normalizeSingleProductTypeSearch(
    searchParams,
    supportedTypes,
  );

  if (normalizedProductTypes) {
    const queryString = normalizedProductTypes.toString();
    throw redirect(
      `/collections/${handle}${queryString ? `?${queryString}` : ''}`,
    );
  }

  const data = await listingLoad;
  ensurePaginatedData(request, data);

  if (!data.collection) {
    throw new Response(`Collection ${handle} not found`, {status: 404});
  }

  // Judged on the unfiltered sample: `products` holds only what the
  // shopper's filter matched, so a filter that matches nothing left it empty
  // and a real collection was sent to the whole shop, filter gone.
  if (
    isDemoCollection({
      ...data.collection,
      products: data.collection.classification,
    })
  ) {
    throw redirect('/collections/all');
  }

  const products = data.collection.products as CollectionProductConnection & {
    filters?: StorefrontFilterFacet[];
  };
  const facets = extractFacetOptions(products.filters);
  facets.productTypes = facets.productTypes.filter((option) =>
    supportedTypes.some((productType) => productType === option.label),
  );
  const classification = filterDemoProducts(
    data.collection.classification.nodes,
  );
  const clothingOnly =
    classification.length > 0 &&
    classification.every(isClothingProduct) &&
    (!data.collection.classification.pageInfo.hasNextPage ||
      (facets.productTypes.length > 0 &&
        facets.productTypes.every((option) =>
          isClothingProductType(option.label),
        )));

  const activeHandle = data.collection.handle;
  return {
    clothingOnly,
    clothingNavigation: {
      // A clothing line's tabs name only the categories it has pieces in.
      categories: clothingCategories(
        clothingOnly
          ? clothing.filter((product) =>
              product.collections.nodes.some(
                (collection) => collection.handle === activeHandle,
              ),
            )
          : clothing,
      ),
      capsules: clothingCapsules(clothing).filter(
        (capsule) => !isOffThemeCollectionHandle(capsule.handle),
      ),
    },
    activeHandle: data.collection.handle,
    activeId: data.collection.id,
    collections: filterDemoCollections(
      data.collections.nodes as CollectionLink[],
    ),
    currencyCode: listingCurrency(products.nodes),
    description:
      data.collection.description || BRAND.shopAll.collectionFallback,
    facets,
    heading: data.collection.title,
    hero: collectionHeroFor(context, data.collection.handle),
    products: {
      ...products,
      // Labelled where they don't ship to the buyer, not "Sold out".
      nodes: await withDeliveryReach(
        context.storefront,
        filterDemoProducts(products.nodes).filter((product) =>
          matchesCardFacets(product, facetSelection),
        ),
      ),
    },
    seoUrl: getCanonicalUrl(request, `/collections/${data.collection.handle}`),
  } satisfies CollectionViewData;
}

/**
 * The three wall-set member products with their released size variants —
 * fetched only on the seven pages a set mounts on. Returns null unless all
 * three members exist and pass the catalog allowlist, so the page renders
 * exactly as before whenever the set cannot be sold complete.
 */
async function loadWallSet(
  context: Route.LoaderArgs['context'],
  set: WallSet | null,
): Promise<WallSetData> {
  if (!set) return null;
  const data = await context.storefront.query(WALL_SET_QUERY, {
    variables: {h1: set.handles[0], h2: set.handles[1], h3: set.handles[2]},
  });
  type WallSetQueryProduct = Omit<WallSetPurchaseProduct, 'variants'> & {
    tags: string[];
    variants: {nodes: WallSetPurchaseProduct['variants']};
  };
  const nodes = [data.p1, data.p2, data.p3].filter(
    Boolean,
  ) as WallSetQueryProduct[];
  const products = filterDemoProducts(nodes);
  if (products.length !== 3) return null;
  const ordered = [...products].sort(
    (a, b) => set.handles.indexOf(a.handle) - set.handles.indexOf(b.handle),
  );
  return {
    set,
    products: ordered.map((product) => ({
      ...product,
      variants: product.variants.nodes,
    })),
  };
}

export default function Collection() {
  const data = useLoaderData<typeof loader>();
  if ('kind' in data && data.kind === 'capsule') {
    return <CapsuleLandingView data={data} />;
  }
  if ('kind' in data && data.kind === 'gallery') {
    return <GalleryLandingView data={data} />;
  }
  if ('kind' in data && data.kind === 'edition') {
    return <EditionLandingView data={data} />;
  }
  return <CollectionView data={data as ShopifyCollectionLoaderData} />;
}

/** Where the story starts, for the link at the top of the page. */
const STORY_ID = 'about';

function CapsuleLandingView({data}: {data: CapsuleLoaderData}) {
  const {from, lead, others, page, products, seoUrl} = data;
  const {title} = page.capsule;
  const [first, ...rest] = title.split(' ');
  const picture = pageHeadPicture(page.slug);
  const shopUrl = new URL('/collections/all', seoUrl).toString();

  return (
    <div className="cv-shop shop-page">
      <Analytics.CollectionView
        data={{
          collection: {
            handle: page.slug,
            id: `capsule:${page.slug}`,
          },
        }}
        customData={{products: buildCollectionAnalyticsProducts(products)}}
      />
      <StructuredData
        data={[
          collectionSchema({
            description: page.metaDescription,
            products,
            title: `${page.capsule.title} Art Prints`,
            url: seoUrl,
          }),
          breadcrumbSchema({
            items: [
              {name: 'Shop', url: shopUrl},
              {name: page.capsule.title, url: seoUrl},
            ],
          }),
        ]}
      />

      <ProductCardStyles />
      <PageHead
        line={page.subtitle}
        name={
          <>
            <i>{first}</i> {rest.join(' ')}
          </>
        }
        picture={
          picture ? {...picture, alt: `Detail of a ${title} print`} : null
        }
        pieces={{
          count: `${products.length} ${products.length === 1 ? 'print' : 'prints'}`,
          from,
        }}
        story={{label: 'The story', section: STORY_ID}}
        trail={[{label: 'Shop', to: '/collections/all'}, {label: title}]}
      />

      <section aria-label={`${title} prints`} className="sp-products">
        {products.length ? (
          <FewProducts lead={lead} products={products} showStory />
        ) : (
          <p className="sp-empty">
            The {title} prints are briefly unavailable.{' '}
            <Link to="/collections/all">Browse all available prints</Link>
          </p>
        )}
      </section>

      {data.wallSet ? (
        <WallSetPurchase
          set={data.wallSet.set}
          products={data.wallSet.products}
        />
      ) : null}

      <section
        aria-labelledby="collection-story"
        className="sp-line"
        id={STORY_ID}
      >
        <h2 id="collection-story">
          About <i>{title}</i>
        </h2>
        <div className="sp-columns">
          {page.editorial.map((paragraph) => (
            <p key={paragraph.slice(0, 24)}>{paragraph}</p>
          ))}
        </div>
      </section>

      <section
        aria-labelledby="other-collections"
        className="sf-artists sf-collections"
      >
        <h2 id="other-collections">
          Another <i>collection</i>
        </h2>
        <ul>
          {others.map((other) => (
            <li key={other.path}>
              <CollectionTile collection={other} />
            </li>
          ))}
          <li className="sf-picture-links">
            <Link prefetch="intent" to="/collections/all">
              <span>The whole shop</span>
              <span aria-hidden="true">→</span>
            </Link>
          </li>
        </ul>
      </section>
    </div>
  );
}

function GalleryLandingView({data}: {data: GalleryLoaderData}) {
  const {page, products, relatedEdits, capsuleCards, seoUrl} = data;
  const shopUrl = new URL('/collections/all', seoUrl).toString();

  return (
    <div className="collection-page capsule-page" data-chapter={page.chapter}>
      <Analytics.CollectionView
        data={{
          collection: {
            handle: page.slug,
            id: `gallery:${page.slug}`,
          },
        }}
        customData={{products: buildCollectionAnalyticsProducts(products)}}
      />
      <StructuredData
        data={[
          collectionSchema({
            description: page.metaDescription,
            products,
            title: page.title,
            url: seoUrl,
          }),
          breadcrumbSchema({
            items: [
              {name: 'Shop', url: shopUrl},
              {name: page.title, url: seoUrl},
            ],
          }),
        ]}
      />

      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/collections/all">Shop</Link>
        <span aria-hidden="true">›</span>
        <span>{page.title}</span>
      </nav>

      <header className="gallery-hero">
        <div className="gallery-hero-copy">
          <p className="eyebrow">{page.eyebrow}</p>
          <h1>{page.title}</h1>
          <p className="capsule-subtitle">{page.subtitle}</p>
          <p className="gallery-lead">{page.editorial[0]}</p>
        </div>
        <figure className="gallery-hero-media">
          <img
            alt={page.hero.alt}
            fetchPriority="high"
            height="1200"
            sizes={
              page.hero.srcSet
                ? '(max-width: 880px) calc(100vw - 64px), 670px'
                : undefined
            }
            src={page.hero.src}
            srcSet={page.hero.srcSet}
            width="1600"
          />
        </figure>
      </header>

      <div className="gallery-editorial">
        <div className="gallery-editorial-copy">
          <p>{page.editorial[1]}</p>
          <p>{page.editorial[2]}</p>
        </div>
        <aside className="gallery-facts" aria-label="Print essentials">
          <p className="eyebrow">Every print</p>
          <dl>
            <div>
              <dt>Paper</dt>
              <dd>200gsm archival matte</dd>
            </div>
            <div>
              <dt>Inks</dt>
              <dd>Giclée pigment</dd>
            </div>
            <div>
              <dt>Sizes</dt>
              <dd>8 × 10 · 16 × 20 · 20 × 24 in</dd>
            </div>
            <div>
              <dt>Dispatch</dt>
              <dd>{DISPATCH_WINDOW_BUSINESS_DAYS} business days</dd>
            </div>
            <div>
              <dt>Delivery</dt>
              <dd>
                {data.usDelivery ? (
                  <>US {DELIVERY_US_BUSINESS_DAYS} days after dispatch</>
                ) : (
                  <>
                EU {DELIVERY_EU_BUSINESS_DAYS} · worldwide{' '}
                {DELIVERY_INTERNATIONAL_BUSINESS_DAYS} days after dispatch
                  </>
                )}
              </dd>
            </div>
            <div>
              <dt>Returns</dt>
              <dd>{RETURN_WINDOW_DAYS} days</dd>
            </div>
          </dl>
        </aside>
      </div>

      <section className="capsule-products" aria-label={`${page.title} prints`}>
        <div className="product-grid compact-grid">
          {products.map((product, index) => (
            <ClaraProductCard
              key={product.id}
              product={product}
              loading={index === 0 ? 'eager' : 'lazy'}
              showStory
            />
          ))}
        </div>
        {products.length === 0 ? (
          <p className="capsule-empty">
            These prints are briefly unavailable.{' '}
            <Link className="text-link" to="/collections/all">
              Browse all available prints
            </Link>
          </p>
        ) : null}
      </section>

      {data.wallSet ? (
        <WallSetPurchase
          set={data.wallSet.set}
          products={data.wallSet.products}
        />
      ) : null}

      {capsuleCards.length > 0 ? (
        <section className="capsule-others" aria-label="Capsules in this edit">
          <div className="section-heading-row">
            <div>
              <p className="eyebrow">The capsules behind this edit</p>
              <h2>Explore the full trios</h2>
            </div>
            <Link className="text-link" to="/collections/all">
              Browse all prints
            </Link>
          </div>
          <div className="capsule-others-grid">
            {capsuleCards.map((capsule) => (
              <Link
                className="capsule-other-card"
                key={capsule.slug}
                to={capsulePagePath(capsule.slug)}
                prefetch="intent"
              >
                <p className="eyebrow">Art capsule</p>
                <h3>{capsule.title}</h3>
                <p>{capsule.subtitle}</p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {relatedEdits.length > 0 ? (
        <section className="capsule-others" aria-label="Related edits">
          <div className="section-heading-row">
            <div>
              <p className="eyebrow">Keep browsing</p>
              <h2>Related edits</h2>
            </div>
          </div>
          <div className="capsule-others-grid">
            {relatedEdits.map((edit) => (
              <Link
                className="capsule-other-card"
                key={edit.slug}
                to={galleryPagePath(edit.slug)}
                prefetch="intent"
              >
                <p className="eyebrow">Curated edit</p>
                <h3>{edit.title}</h3>
                <p>{edit.subtitle}</p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <style suppressHydrationWarning>{capsulePageCss + galleryPageCss}</style>
    </div>
  );
}

function EditionLandingView({data}: {data: EditionLoaderData}) {
  const {page, products, seoUrl} = data;
  const shopUrl = new URL('/collections/all', seoUrl).toString();

  return (
    <div className="collection-page capsule-page" data-chapter="linen">
      <Analytics.CollectionView
        data={{collection: {handle: page.slug, id: `edition:${page.slug}`}}}
        customData={{products: buildCollectionAnalyticsProducts(products)}}
      />
      <StructuredData
        data={[
          collectionSchema({
            description: page.metaDescription,
            products,
            title: page.title,
            url: seoUrl,
          }),
          breadcrumbSchema({
            items: [
              {name: 'Shop', url: shopUrl},
              {name: page.title, url: seoUrl},
            ],
          }),
        ]}
      />

      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/collections/all">Shop</Link>
        <span aria-hidden="true">›</span>
        <span>{page.title}</span>
      </nav>

      <header className="capsule-hero">
        <p className="eyebrow">{page.eyebrow}</p>
        <h1>{page.title}</h1>
        <p className="capsule-subtitle">{page.subtitle}</p>
      </header>

      <div className="capsule-editorial">
        {page.editorial.map((paragraph) => (
          <p key={paragraph.slice(0, 24)}>{paragraph}</p>
        ))}
      </div>

      <section className="capsule-products" aria-label={page.title}>
        <div className="product-grid compact-grid">
          {products.map((product, index) => (
            <ClaraProductCard
              key={product.id}
              product={product}
              loading={index === 0 ? 'eager' : 'lazy'}
            />
          ))}
        </div>
        {products.length === 0 ? (
          <p className="capsule-empty">
            These pieces are briefly unavailable.{' '}
            <Link className="text-link" to="/collections/all">
              Browse the shop
            </Link>
          </p>
        ) : null}
      </section>

      <style suppressHydrationWarning>{capsulePageCss}</style>
    </div>
  );
}

const capsulePageCss = `
.capsule-page {
  padding-top: calc(var(--header-height) + 22px);
}

.capsule-hero {
  max-width: 760px;
  padding: clamp(26px, 4vw, 48px) 0 0;
}

.capsule-hero h1 {
  font-family: var(--serif);
  font-size: clamp(2.6rem, 6vw, 4.4rem);
  font-weight: 400;
  letter-spacing: -0.04em;
  line-height: 1;
  margin: 0 0 14px;
}

.capsule-subtitle {
  color: var(--color-muted);
  font-size: var(--text-base);
  line-height: 1.6;
  margin: 0;
}

.capsule-editorial {
  display: grid;
  gap: 16px;
  margin: clamp(24px, 3.5vw, 40px) 0 clamp(34px, 5vw, 58px);
  max-width: 640px;
}

.capsule-editorial p {
  color: var(--color-ink);
  font-size: var(--text-base);
  line-height: 1.75;
  margin: 0;
}

.capsule-empty {
  color: var(--color-muted);
  margin: 18px 0 0;
}

.capsule-others {
  margin: clamp(48px, 7vw, 90px) 0 clamp(52px, 7vw, 96px);
}

.capsule-others-grid {
  display: grid;
  gap: 14px;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  margin-top: 22px;
}

.capsule-other-card {
  border: 1px solid rgba(38, 35, 31, 0.14);
  display: grid;
  gap: 8px;
  padding: 20px;
  transition: border-color 180ms ease, transform 180ms ease;
}

.capsule-other-card:hover {
  border-color: var(--color-ink);
  transform: translateY(-2px);
}

.capsule-other-card h3 {
  font-family: var(--serif);
  font-size: 1.45rem;
  font-weight: 400;
  letter-spacing: -0.02em;
  margin: 0;
}

.capsule-other-card p:not(.eyebrow) {
  color: var(--color-muted);
  font-size: var(--text-sm);
  line-height: 1.55;
  margin: 0;
}
`;

const galleryPageCss = `
.gallery-hero {
  align-items: center;
  display: grid;
  gap: clamp(28px, 4.5vw, 64px);
  grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
  padding: clamp(26px, 4vw, 52px) 0 clamp(10px, 2vw, 22px);
}

.gallery-hero-copy h1 {
  font-family: var(--serif);
  font-size: clamp(2.6rem, 5.4vw, 4.2rem);
  font-weight: 400;
  letter-spacing: -0.04em;
  line-height: 1.02;
  margin: 10px 0 0;
}

.gallery-hero-copy .capsule-subtitle {
  color: var(--color-muted);
  font-size: var(--text-base);
  margin: 14px 0 0;
}

.gallery-lead {
  border-top: 1px solid rgba(38, 35, 31, 0.14);
  font-size: var(--text-base);
  line-height: 1.7;
  margin: 22px 0 0;
  padding-top: 22px;
}

.gallery-hero-media {
  margin: 0;
}

.gallery-hero-media img {
  aspect-ratio: 4 / 3;
  border: 1px solid rgba(38, 35, 31, 0.14);
  border-radius: 10px;
  display: block;
  height: auto;
  object-fit: cover;
  width: 100%;
}

.gallery-editorial {
  border-top: 1px solid rgba(38, 35, 31, 0.12);
  display: grid;
  gap: clamp(26px, 4vw, 58px);
  grid-template-columns: minmax(0, 7fr) minmax(0, 4fr);
  margin-top: clamp(22px, 3vw, 40px);
  padding-top: clamp(22px, 3vw, 40px);
}

.gallery-editorial-copy {
  max-width: 640px;
}

.gallery-editorial-copy p {
  line-height: 1.75;
  margin: 0 0 1.1em;
}

.gallery-editorial-copy p:last-child {
  margin-bottom: 0;
}

.gallery-facts {
  align-self: start;
  border: 1px solid rgba(38, 35, 31, 0.14);
  padding: 22px 24px;
}

.gallery-facts dl {
  display: grid;
  gap: 12px;
  margin: 14px 0 0;
}

.gallery-facts dl div {
  display: grid;
  gap: 2px;
}

.gallery-facts dt {
  color: var(--color-muted);
  font-size: var(--text-xs);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.gallery-facts dd {
  font-size: var(--text-sm);
  margin: 0;
}

@media (max-width: 880px) {
  .gallery-hero,
  .gallery-editorial {
    grid-template-columns: 1fr;
  }

  .gallery-hero {
    gap: 24px;
  }

  .gallery-hero-media {
    order: -1;
  }
}
`;

const CAPSULE_PAGE_QUERY = `#graphql
  query CapsulePage(
    $country: CountryCode
    $first: Int!
    $language: LanguageCode
    $query: String!
  ) @inContext(country: $country, language: $language) {
    products(first: $first, query: $query) {
      nodes {
        ...ClaraProductCard
      }
    }
  }
  ${PRODUCT_CARD_FRAGMENT}
` as const;

const WALL_SET_QUERY = `#graphql
  query WallSetProducts(
    $country: CountryCode
    $h1: String!
    $h2: String!
    $h3: String!
    $language: LanguageCode
  ) @inContext(country: $country, language: $language) {
    p1: product(handle: $h1) {
      ...WallSetProduct
    }
    p2: product(handle: $h2) {
      ...WallSetProduct
    }
    p3: product(handle: $h3) {
      ...WallSetProduct
    }
  }
  fragment WallSetProduct on Product {
    id
    handle
    title
    vendor
    productType
    tags
    featuredImage {
      url
      altText
    }
    variants(first: 20) {
      nodes {
        id
        availableForSale
        price {
          amount
          currencyCode
        }
        selectedOptions {
          name
          value
        }
      }
    }
  }
` as const;

const COLLECTION_QUERY = `#graphql
  query Collection(
    $country: CountryCode
    $endCursor: String
    $filters: [ProductFilter!]
    $first: Int
    $handle: String!
    $language: LanguageCode
    $last: Int
    $reverse: Boolean
    $sortKey: ProductCollectionSortKeys
    $startCursor: String
  ) @inContext(country: $country, language: $language) {
    collection(handle: $handle) {
      id
      handle
      title
      description
      classification: products(first: 50) {
        nodes { ...ClaraProductCard }
        pageInfo { hasNextPage }
      }
      products(
        after: $endCursor
        before: $startCursor
        filters: $filters
        first: $first
        last: $last
        reverse: $reverse
        sortKey: $sortKey
      ) {
        filters {
          id
          label
          values {
            count
            label
          }
        }
        nodes {
          ...ClaraProductCard
        }
        pageInfo {
          hasNextPage
          hasPreviousPage
          startCursor
          endCursor
        }
      }
    }
    collections(first: 24) {
      nodes {
        id
        handle
        title
        products(first: 4) {
          nodes {
            ...ClaraProductCard
          }
        }
      }
    }
  }
  ${PRODUCT_CARD_FRAGMENT}
` as const;
