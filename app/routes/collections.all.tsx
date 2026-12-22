import {useEffect, useRef, useState} from 'react';
import {
  Link,
  redirect,
  useLoaderData,
  useNavigate,
  useSearchParams,
} from 'react-router';
import {Analytics, getPaginationVariables, Pagination} from '@shopify/hydrogen';
import {ensurePaginatedData} from '~/lib/pagination';
import type {Route} from './+types/collections.all';
import type {ShopListingProductsQuery} from 'storefrontapi.generated';
import {
  ClaraProductCard,
  type ClaraCardProduct,
} from '~/components/ClaraProductCard';
import {GalleryPortrait} from '~/components/GalleryPortrait';
import {catalogPictures} from '~/lib/lineRail';
import {requestToday} from '~/lib/christmasDelivery';
import {OriginalArtPreview} from '~/components/OriginalArtPreview';
import {StructuredData} from '~/components/StructuredData';
import {
  buildCapsuleTagQuery,
  getShopCapsuleBySlug,
  listShopCapsules,
  museumCapsuleProductTypes,
  shopCapsuleDescription,
  shopCapsulePath,
} from '~/lib/capsules';
import {
  filterDemoCollections,
  filterDemoProducts,
  isOffThemeCollectionHandle,
  shopProductTypes,
} from '~/lib/catalogFilters';
import {artistPath, publicArtists} from '~/lib/artistShops';
import {
  buildProductsSearchQuery,
  countActiveFacets,
  hasCardFacets,
  listingCurrency,
  matchesCardFacets,
  normalizeSingleProductTypeSearch,
  parseFacetSelection,
  type CatalogFacetOptions,
  type CatalogFacetSelection,
} from '~/lib/catalogFacets';
import {CatalogFilterPanel} from '~/components/CatalogFilterPanel';
import {
  COLLECTION_SORT_OPTIONS,
  getCollectionSortValue,
  getProductsSortInput,
  type CollectionSortValue,
} from '~/lib/collectionSort';
import {PRODUCT_CARD_FRAGMENT} from '~/lib/productCardFragment';
import {withDeliveryReach} from '~/lib/deliveryReach.server';
import {buildSeoMeta, collectionSchema, getCanonicalUrl} from '~/lib/seo';
import {STOREFRONT_ORIGIN} from '~/lib/storefrontBasics';
import type {CollectionHero} from '~/lib/collectionHeroes';
import {
  HERO_BACKDROP,
  HERO_BACKDROP_MEDIA,
  heroBackdropMeta,
} from '~/lib/heroBackdrop';
import {
  ListingCursorError,
  featuredMuseumClause,
  museumSearchQuery,
  sortMuseumProducts,
  studioSearchQuery,
  type ListingConnection,
  type ListingPaginationVariables,
} from '~/lib/museumListingOrder';
import {rotateByLine} from '~/lib/listingLines';
import {
  categoryPath,
  categoryShareImage,
  productCountLine,
  singleTypeFilter,
  singleTypeListingCopy,
} from '~/lib/singleTypeListing';
import {pageByIndex} from '~/lib/listingPage';
import {BRAND} from '~/content/brand';
import {releasedCuratedProductTypes} from '~/lib/curatedProducts';
import {BOOK_NOOKS_PATH, bookNookDeliveryPhrase} from '~/lib/bookNooks';
import {loadClothingProducts} from '~/lib/clothing.server';
import {
  clothingCategories,
  clothingCapsules,
  isClothingProductType,
  isClothingCategoryCollection,
  type ClothingCategoryCount,
  type ClothingCapsule,
} from '~/lib/clothing';
import {clothingFilterUrl} from '~/lib/clothingPresentation';

export type CollectionLink = {
  id: string;
  handle: string;
  products?: {
    nodes?: Array<{
      handle?: string | null;
      productType?: string | null;
      tags?: string[] | null;
      title?: string | null;
      vendor?: string | null;
    }>;
  };
  title: string;
};

/**
 * The prints plus the product type of every released catalog family, so
 * a family becomes filterable (and its `?type=` deep links valid) the day
 * its flag flips. Wall art leads the tabs (app/lib/catalogFilters.ts).
 */
export const SHOP_PRODUCT_TYPES: readonly string[] = shopProductTypes();

/** Artist shops offered from the Collection picker. */
const SHOP_ARTISTS = publicArtists().map(({artist}) => ({
  name: artist.name,
  path: artistPath(artist),
}));

export type CollectionProductConnection = {
  nodes: ClaraCardProduct[];
  pageInfo: {
    endCursor?: string | null;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
    startCursor?: string | null;
  };
};

export type CollectionViewData = {
  clothingNavigation?: {
    categories: ClothingCategoryCount[];
    capsules: ClothingCapsule[];
  };
  clothingOnly?: boolean;
  pictures?: ReturnType<typeof catalogPictures>;
  activeCapsule?: string | null;
  activeHandle: string;
  activeId: string;
  collections: CollectionLink[];
  /** The currency of the listed prices, named beside the price filter. */
  currencyCode?: string | null;
  description?: string | null;
  facets: CatalogFacetOptions;
  heading: string;
  /** Collection-specific hero replacing the shared interior backdrop. */
  hero?: CollectionHero | null;
  products: CollectionProductConnection;
  seoUrl?: string;
  shareImage?: string | null;
  /** Size of the whole listing when it is known (the in-memory Featured order). */
  totalCount?: number;
  /** The one product type the shop listing is filtered to (singleTypeListing.ts). */
  singleType?: string | null;
};

export const meta: Route.MetaFunction = ({data, matches}) => {
  const heading = data?.heading;
  const isCapsule = Boolean(data?.activeCapsule) && heading;

  const singleType = data?.singleType ?? null;

  const seo = buildSeoMeta({
    description:
      data?.description ?? BRAND.shopAll.description,
    image: new URL(
      data?.shareImage ||
        categoryShareImage(singleType, data?.products.nodes ?? []) ||
        '/images/product-art/quiet-form/quiet-form-01.webp',
      STOREFRONT_ORIGIN,
    ).href,
    title: isCapsule
      ? `${heading} Capsule`
      : singleType
        ? singleTypeListingCopy(singleType).title
        : BRAND.shopAll.heading,
    // The loader gives reviewed categories and capsules a stable URL.
    url: data?.seoUrl ?? `${STOREFRONT_ORIGIN}/collections/all`,
  });
  // The shop hero paints the shared interior; preload the file it uses.
  // A one-type listing has no hero on a phone, so its phone file is not
  // preloaded (the media queries keep the other two off phones).
  const preloads = heroBackdropMeta(matches).filter(
    (link) => !singleType || link.media !== HERO_BACKDROP_MEDIA.mobile,
  );
  return data ? [...seo, ...preloads] : seo;
};

export async function loader({context, request}: Route.LoaderArgs) {
  const paginationVariables = getPaginationVariables(request, {
    pageBy: 24,
  });
  const searchParams = new URL(request.url).searchParams;
  const sort = getCollectionSortValue(searchParams);
  const facetSelection = parseFacetSelection(searchParams);
  const capsule = getShopCapsuleBySlug(searchParams.get('capsule'));
  const singleType = singleTypeFilter(facetSelection, {
    capsule: capsule?.slug ?? null,
  });
  // Clothing only adds tabs: a failed read leaves the shop listing up.
  const clothingLoad = loadClothingProducts(context.storefront).catch(
    () => [],
  );
  const isBookNooks =
    facetSelection.productTypes.length === 1 &&
    facetSelection.productTypes[0] === 'Book Nooks' &&
    SHOP_PRODUCT_TYPES.includes('Book Nooks');
  const searchQuery = [
    buildProductsSearchQuery(facetSelection),
    capsule ? buildCapsuleTagQuery(capsule) : null,
  ]
    .filter(Boolean)
    .join(' ');

  // "Featured" lists the studio's products first, rotated by product line
  // (app/lib/listingLines.ts), and museum reproductions after them, prints
  // first (app/lib/museumListingOrder.ts); explicit sorts keep Shopify's
  // order across the whole shop. A price or stock filter is applied to the
  // loaded cards, whichever the sort. It loads alongside the clothing read;
  // the type redirect below still wins, so its outcome is only awaited after.
  const museumClause = featuredMuseumClause(sort);
  const listingLoad = museumClause || hasCardFacets(facetSelection)
    ? loadWholeListing({
        facetSelection,
        museumClause,
        paginationVariables,
        request,
        searchQuery: searchQuery || null,
        sort,
        storefront: context.storefront,
      })
    : context.storefront.query(ALL_COLLECTION_QUERY, {
        variables: {
          ...paginationVariables,
          ...getProductsSortInput(sort),
          query: searchQuery || null,
        },
      });
  // Settled here so a redirect thrown first leaves no unhandled rejection.
  (listingLoad as Promise<unknown>).catch(() => {});

  const clothing = await clothingLoad;
  const productTypes = [
    ...new Set([
      ...SHOP_PRODUCT_TYPES,
      ...clothing
        .map((product) => product.productType)
        .filter((type): type is string => Boolean(type)),
    ]),
  ];
  const normalizedProductTypes = normalizeSingleProductTypeSearch(
    searchParams,
    productTypes,
  );

  if (normalizedProductTypes) {
    const queryString = normalizedProductTypes.toString();
    throw redirect(`/collections/all${queryString ? `?${queryString}` : ''}`);
  }

  const data = await listingLoad;
  ensurePaginatedData(request, data);

  return {
    clothingNavigation: {
      categories: clothingCategories(clothing),
      capsules: clothingCapsules(clothing).filter(
        (capsule) => !isOffThemeCollectionHandle(capsule.handle),
      ),
    },
    activeCapsule: capsule?.slug ?? null,
    activeHandle: 'all',
    pictures: catalogPictures(requestToday(request)),
    activeId: capsule ? `capsule:${capsule.slug}` : 'all',
    collections: filterDemoCollections(
      data.collections.nodes as CollectionLink[],
    ),
    currencyCode:
      'currencyCode' in data
        ? data.currencyCode
        : listingCurrency(data.products.nodes as ClaraCardProduct[]),
    description: capsule
      ? shopCapsuleDescription(capsule)
      : isBookNooks
        ? `Miniature worlds for your bookshelf. Explore DIY book nook kits curated by Clara Mendes, with delivery included ${bookNookDeliveryPhrase()}.`
        : singleType
          ? singleTypeListingCopy(singleType).description
          : releasedCuratedProductTypes().length > 0
          ? BRAND.shopAll.description
          : BRAND.shopAll.printsOnlyDescription,
    facets: {
      productTypes: productTypes.map((label) => ({label})),
      vendors: [] as Array<{label: string}>,
    },
    heading: capsule
      ? capsule.title
      : isBookNooks
        ? 'Book Nooks'
        : singleType
          ? singleTypeListingCopy(singleType).heading
          : BRAND.shopAll.heading,
    shareImage: capsule?.image ?? null,
    products: await filterProductConnection(
      context.storefront,
      data.products as CollectionProductConnection,
    ),
    seoUrl: getCanonicalUrl(
      request,
      capsule
        ? shopCapsulePath(capsule.slug)
        : isBookNooks && singleType
          ? BOOK_NOOKS_PATH
          : (categoryPath(singleType, SHOP_PRODUCT_TYPES) ?? '/collections/all'),
    ),
    totalCount: 'totalCount' in data ? data.totalCount : undefined,
    singleType,
  } satisfies CollectionViewData;
}

export default function AllCollection() {
  const data = useLoaderData<typeof loader>();
  return <CollectionView data={data} />;
}

export function CollectionView({data}: {data: CollectionViewData}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const sort = getCollectionSortValue(searchParams);
  const facetSelection = parseFacetSelection(searchParams);
  const activeProductType =
    facetSelection.productTypes.length === 1
      ? facetSelection.productTypes[0]
      : '';
  const activeFacetCount = countActiveFacets({
    ...facetSelection,
    productTypes: [],
  });
  const [filtersOpen, setFiltersOpen] = useState(activeFacetCount > 0);
  const {ref: loadMoreRef, inView} = useInView();
  const activeCapsule = data.activeCapsule ?? null;
  const activeCapsuleKind = getShopCapsuleBySlug(activeCapsule)?.kind;
  const toolbarRef = useRef<HTMLDivElement>(null);
  const typeTabsRef = useRef<HTMLElement>(null);
  const filterToggleRef = useRef<HTMLButtonElement>(null);
  const [toolbarOutOfView, setToolbarOutOfView] = useState(false);

  const [edges, setEdges] = useState({before: false, after: false});
  useEffect(() => {
    const tabs = typeTabsRef.current;
    if (!tabs) return;
    const measure = () => {
      const before = tabs.scrollLeft > 2;
      const after = tabs.scrollLeft + tabs.clientWidth < tabs.scrollWidth - 2;
      setEdges((old) =>
        old.before === before && old.after === after ? old : {before, after},
      );
    };
    const center = () => {
      const active = tabs.querySelector<HTMLElement>('[aria-current="page"]');
      if (active && tabs.scrollWidth > tabs.clientWidth) {
        tabs.scrollLeft = active.offsetLeft - (tabs.clientWidth - active.offsetWidth) / 2;
      }
      measure();
    };
    center();
    tabs.addEventListener('scroll', measure, {passive: true});
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(center);
    observer?.observe(tabs);
    return () => {
      tabs.removeEventListener('scroll', measure);
      observer?.disconnect();
    };
  }, [activeProductType, data.activeHandle]);

  const stepGallery = (direction: number) => {
    const tabs = typeTabsRef.current;
    if (tabs) tabs.scrollBy({
      left: direction * tabs.clientWidth * 0.8,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth',
    });
  };

  // Once the toolbar has scrolled away, a thumb-height "Filter & sort"
  // control brings it back without pinning a full toolbar above the grid.
  useEffect(() => {
    const toolbar = toolbarRef.current;
    if (!toolbar || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) =>
        setToolbarOutOfView(
          !entry.isIntersecting && entry.boundingClientRect.top < 0,
        ),
      {threshold: 0},
    );
    observer.observe(toolbar);
    return () => observer.disconnect();
  }, []);

  const returnToFilters = () => {
    const toolbar = toolbarRef.current;
    if (!toolbar) return;
    setFiltersOpen(true);
    const reduceMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    const top =
      toolbar.getBoundingClientRect().top +
      window.scrollY -
      (parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue(
          '--header-height',
        ),
      ) || 68);
    window.scrollTo({behavior: reduceMotion ? 'auto' : 'smooth', top});
    filterToggleRef.current?.focus({preventScroll: true});
  };

  // Capsule filtering lives in the URL (?capsule=slug) so selections are
  // shareable and survive sort, facet, and back/forward navigation. A real
  // Shopify collection with the same handle takes precedence when it exists.
  const namedCollections = data.collections.filter(
    (collection) => !isClothingCategoryCollection(collection),
  );
  const shadowedSlugs = new Set(namedCollections.map((c) => c.handle));
  const shadowedTitles = new Set(
    namedCollections.map((c) => c.title.trim().toLowerCase()),
  );
  const capsuleLinks = listShopCapsules().filter(
    (capsule) =>
      !shadowedSlugs.has(capsule.slug) &&
      !shadowedTitles.has(capsule.title.trim().toLowerCase()),
  );

  // Clara Mendes' own capsules and the museum collections are different
  // things to a shopper, so the picker lists them apart.
  const capsuleGroups = [
    {
      capsules: capsuleLinks.filter((capsule) => capsule.kind !== 'museum'),
      label: 'Clara Mendes capsules',
    },
    {
      capsules: capsuleLinks.filter((capsule) => capsule.kind === 'museum'),
      label: 'Museum collections',
    },
  ].filter((group) => group.capsules.length > 0);

  const capsuleSearch = (slug: string | null) => {
    const next = new URLSearchParams(searchParams);
    next.delete('cursor');
    next.delete('direction');
    if (slug) {
      next.set('capsule', slug);
      const museum = getShopCapsuleBySlug(slug)?.kind === 'museum';
      if (activeProductType && activeProductType !== 'Art Prints' &&
          !(museum && museumCapsuleProductTypes(slug).includes(activeProductType))) {
        next.delete('type');
      }
    } else {
      next.delete('capsule');
    }
    const queryString = next.toString();
    return queryString ? `?${queryString}` : '';
  };

  const categorySearch = (productType: string | null) => {
    const next = new URLSearchParams(searchParams);
    next.delete('cursor');
    next.delete('direction');
    next.delete('type');
    if (productType) {
      next.set('type', productType);
      const keepsCapsule =
        productType === 'Art Prints' ||
        (activeCapsule !== null &&
          activeCapsuleKind === 'museum' &&
          museumCapsuleProductTypes(activeCapsule).includes(productType));
      if (!keepsCapsule) next.delete('capsule');
    }
    const queryString = next.toString();
    return queryString ? `?${queryString}` : '';
  };

  const collectionPath = (handle: string) => {
    const next = new URLSearchParams(searchParams);
    next.delete('capsule');
    next.delete('cursor');
    next.delete('direction');
    next.delete('type');
    const queryString = next.toString();
    return `/collections/${handle}${queryString ? `?${queryString}` : ''}`;
  };

  const activeCollectionPath =
    data.activeHandle === 'all'
      ? `/collections/all${capsuleSearch(activeCapsule)}`
      : collectionPath(data.activeHandle);
  // Type tabs stay on the collection they were opened from.
  const listingPath = `/collections/${data.activeHandle}`;
  // A clothing line's tabs open /clothing filtered to that line, which is
  // where the garment categories live (?capsule=…&category=…).
  const lineParams = new URLSearchParams(
    data.clothingOnly &&
      data.clothingNavigation?.capsules.some(
        (capsule) => capsule.handle === data.activeHandle,
      )
      ? {capsule: data.activeHandle}
      : {},
  );
  const productCategories = [
    {
      active: !activeProductType,
      label: data.clothingOnly ? 'All clothing' : 'All products',
      path: data.clothingOnly
        ? lineParams.size
          ? clothingFilterUrl(lineParams, 'category', '')
          : '/clothing'
        : `${listingPath}${categorySearch(null)}`,
    },
    ...(data.clothingOnly
      ? (data.clothingNavigation?.categories ?? []).map((category) => ({
          active: false,
          label: category.label,
          path: clothingFilterUrl(lineParams, 'category', category.slug),
        }))
      : data.facets.productTypes
          .filter(
            (option) =>
              !isClothingProductType(option.label) ||
              activeProductType === option.label,
          )
          .map((option) => ({
            active: activeProductType === option.label,
            label: option.label,
            path: `${listingPath}${categorySearch(option.label)}`,
          }))),
    ...(!data.clothingOnly && data.clothingNavigation?.categories.length
      ? [{active: false, label: 'Clothing', path: '/clothing'}]
      : []),
  ];

  const onSortChange = (value: string) => {
    void setSearchParams(
      (params) => {
        const next = new URLSearchParams(params);
        // Reset pagination cursors so the new sort starts from page one
        next.delete('cursor');
        next.delete('direction');
        if (value === 'featured') {
          next.delete('sort');
        } else {
          next.set('sort', value);
        }
        return next;
      },
      {preventScrollReset: true},
    );
  };

  // One product type and nothing else: on a phone the photo hero gives way
  // to the type's name and count, so the products start on the first screen.
  const singleType = data.singleType ??
    (data.pictures && !activeCapsule && activeProductType ? activeProductType : null);
  const displayHeading = singleType || data.heading;
  const singleTypeCount =
    singleType && typeof data.totalCount === 'number'
      ? productCountLine(data.totalCount)
      : null;

  return (
    <div
      className={`collection-page cv-root${data.pictures ? ' cv-shop' : ''}${
        singleType ? ' cv-root--single-type' : ''
      }${singleTypeCount ? ' cv-root--counted' : ''}`}
    >
      <Analytics.CollectionView
        data={{
          collection: {
            handle: activeCapsule ?? data.activeHandle,
            id: data.activeId,
          },
        }}
        customData={{
          products: buildCollectionAnalyticsProducts(data.products.nodes),
        }}
      />
      <style suppressHydrationWarning>{collectionCss}</style>
      {data.seoUrl ? (
        <StructuredData
          data={[
            collectionSchema({
              description: data.description ?? data.heading,
              products: data.products.nodes,
              title: data.heading,
              url: data.seoUrl,
            }),
          ]}
        />
      ) : null}

      <section
        className={`cv-hero${data.hero ? ' cv-hero--custom' : ''}`}
        aria-labelledby="cv-hero-title"
        style={
          data.hero
            ? ({
                '--cv-hero-color': data.hero.color,
                '--cv-hero-image': `url(${data.hero.image})`,
                '--cv-hero-image-mobile': `url(${data.hero.imageMobile})`,
              } as React.CSSProperties)
            : undefined
        }
      >
        {data.hero ? (
          <span role="img" aria-label={data.hero.alt} className="sr-only" />
        ) : null}
        <div className="cv-hero-noise" />
        <div className="cv-hero-vignette" />

        {data.clothingOnly ? (
          <nav className="cv-trail" aria-label="Breadcrumb">
            <Link to="/">Home</Link>
            <span aria-hidden="true">/</span>
            <Link to="/clothing">Clothing</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{data.heading}</span>
          </nav>
        ) : null}
        <div className="cv-hero-inner">
          <p className="cv-eyebrow">
            {data.hero
              ? data.hero.eyebrow
              : data.clothingOnly
                ? 'Clara Mendes Clothing'
                : BRAND.shopAll.eyebrow}
          </p>
          <h1 id="cv-hero-title" className="cv-title">
            <i>{splitTitle(displayHeading).italic}</i>
            {splitTitle(displayHeading).rest
              ? ' ' + splitTitle(displayHeading).rest
              : ''}
          </h1>
          {data.hero?.subtitle ? (
            <p className="cv-hero-subtitle">{data.hero.subtitle}</p>
          ) : null}
          {singleTypeCount ? (
            <p className="cv-type-count">{singleTypeCount}</p>
          ) : null}
        </div>
        <div className="cv-hero-rule" aria-hidden />
      </section>

      <div
        className="cv-toolbar"
        aria-label="Collection toolbar"
        ref={toolbarRef}
        role="region"
      >
        <div className="cv-browse-group cv-browse-group--category">
          <span className="cv-browse-label" id="cv-category-label">
            Product
          </span>
          {data.pictures && edges.before ? (
            <button type="button" className="cv-step cv-prev" aria-label="Previous categories" onClick={() => stepGallery(-1)}>
              <span aria-hidden="true">←</span>
            </button>
          ) : null}
          <nav
            aria-labelledby="cv-category-label"
            className="cv-type-tabs"
            ref={typeTabsRef}
          >
            {productCategories.map((category, index) => (
              <Link
                aria-current={category.active ? 'page' : undefined}
                className={`cv-type-link${
                  category.active ? ' is-active' : ''
                }`}
                key={category.label}
                prefetch="intent"
                to={category.path}
              >
                {data.pictures ? (
                  <GalleryPortrait picture={data.pictures[category.label]} index={index} />
                ) : null}
                <span>
                  {data.pictures && category.label === 'Jigsaw Puzzles'
                    ? <><span className="sr-only">Jigsaw </span>Puzzles</>
                    : category.label}
                </span>
              </Link>
            ))}
          </nav>
          {data.pictures && edges.after ? (
            <button type="button" className="cv-step cv-next" aria-label="More categories" onClick={() => stepGallery(1)}>
              <span aria-hidden="true">→</span>
            </button>
          ) : null}
          <select
            aria-labelledby="cv-category-label"
            className="cv-category-select"
            value={
              productCategories.find((category) => category.active)?.path ??
              productCategories[0].path
            }
            onChange={(event) =>
              void navigate(event.target.value, {preventScrollReset: true})
            }
          >
            {productCategories.map((category) => (
              <option key={category.label} value={category.path}>
                {category.label}
              </option>
            ))}
          </select>
        </div>

        <div className="cv-browse-controls">
          <div className="cv-browse-group cv-browse-group--collection">
            <label className="cv-browse-label" htmlFor="cv-collection-select">
              Collection
            </label>
            <select
              className="cv-collection-select"
              id="cv-collection-select"
              value={activeCollectionPath}
              onChange={(event) =>
                void navigate(event.target.value, {
                  preventScrollReset: event.target.value.startsWith(listingPath + '?') ||
                    event.target.value === listingPath,
                })
              }
            >
              <option value={`/collections/all${capsuleSearch(null)}`}>
                All collections
              </option>
              {namedCollections.length > 0 ? (
                <optgroup label="Collections">
                  {namedCollections
                    .filter(
                      (collection) =>
                        !data.clothingOnly ||
                        data.clothingNavigation?.capsules.some(
                          (capsule) => capsule.handle === collection.handle,
                        ),
                    )
                    .map((collection) => (
                      <option
                        key={collection.id}
                        value={collectionPath(collection.handle)}
                      >
                        {collection.title}
                      </option>
                    ))}
                </optgroup>
              ) : null}
              {data.clothingOnly
                ? null
                : capsuleGroups.map((group) => (
                    <optgroup key={group.label} label={group.label}>
                      {group.capsules.map((capsule) => (
                        <option
                          key={capsule.slug}
                          value={`/collections/all${capsuleSearch(capsule.slug)}`}
                        >
                          {capsule.title}
                        </option>
                      ))}
                    </optgroup>
                  ))}
              {!data.clothingOnly && SHOP_ARTISTS.length > 0 ? (
                <optgroup label="Visit an artist’s shop">
                  {SHOP_ARTISTS.map((artist) => (
                    <option key={artist.path} value={artist.path}>
                      {artist.name} ↗
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </select>
          </div>
        </div>
        <div className="cv-toolbar-actions">
          <button
            className={`cv-filter-toggle${
              filtersOpen || activeFacetCount > 0 ? ' is-active' : ''
            }`}
            type="button"
            aria-controls="cv-filter-panel"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((open) => !open)}
            ref={filterToggleRef}
          >
            Filters{activeFacetCount > 0 ? ` · ${activeFacetCount}` : ''}
          </button>
          <div className="cv-sort">
            <label className="cv-sort-label" htmlFor="cv-sort-select">
              Sort
            </label>
            <select
              id="cv-sort-select"
              className="cv-sort-select"
              value={sort}
              onChange={(e) => onSortChange(e.target.value)}
            >
              {COLLECTION_SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <CatalogFilterPanel
        currencyCode={data.currencyCode}
        facets={data.facets}
        id="cv-filter-panel"
        open={filtersOpen}
        showProductTypes={false}
      />

      <button
        aria-hidden={toolbarOutOfView ? undefined : true}
        className={`cv-jump${toolbarOutOfView ? ' is-visible' : ''}`}
        onClick={returnToFilters}
        tabIndex={toolbarOutOfView ? 0 : -1}
        type="button"
      >
        <svg
          aria-hidden="true"
          fill="none"
          height="16"
          viewBox="0 0 16 16"
          width="16"
        >
          <path
            d="M2 4h12M4.5 8h7M7 12h2"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="1.4"
          />
        </svg>
        Filter &amp; sort
        {activeFacetCount > 0 ? (
          <span className="cv-jump-count">{activeFacetCount}</span>
        ) : null}
      </button>

      <Pagination connection={data.products}>
        {({
          nodes,
          isLoading,
          hasNextPage,
          nextPageUrl,
          state,
          PreviousLink,
          NextLink,
        }) => (
          <>
            <p className="cv-count" role="status">
              {listingCountLabel(nodes.length, hasNextPage, data.totalCount)}
            </p>

            {nodes.length > 0 ? (
              <section className="cv-products" aria-label="Products">
                <PreviousLink className="cv-load cv-load--prev">
                  {isLoading ? 'Loading…' : 'Load previous'}
                </PreviousLink>
                <AutoLoadGrid
                  products={nodes}
                  inView={inView}
                  hasNextPage={hasNextPage}
                  nextPageUrl={nextPageUrl}
                  state={state}
                />
                <NextLink className="cv-load" ref={loadMoreRef}>
                  {isLoading ? 'Loading…' : 'Load more'}
                </NextLink>
              </section>
            ) : activeFacetCount > 0 || activeProductType ? (
              <section className="empty-state collection-empty">
                <p className="eyebrow">No matches</p>
                <h2>Nothing fits those filters yet.</h2>
                <p>
                  Try widening the price range or removing a filter to see more
                  of the edit.
                </p>
                <button
                  className="primary-button"
                  type="button"
                  onClick={() =>
                    setSearchParams(
                      (params) => {
                        const next = new URLSearchParams(params);
                        for (const key of [
                          'available',
                          'min',
                          'max',
                          'type',
                          'vendor',
                          'cursor',
                          'direction',
                        ]) {
                          next.delete(key);
                        }
                        return next;
                      },
                      {preventScrollReset: true},
                    )
                  }
                >
                  Clear filters
                </button>
              </section>
            ) : data.clothingOnly ? (
              <section className="empty-state collection-empty">
                <h2>No pieces available in this collection.</h2>
                <Link to="/clothing">Explore all clothing</Link>
              </section>
            ) : (
              <OriginalArtPreview />
            )}
          </>
        )}
      </Pagination>
    </div>
  );
}

export function buildCollectionAnalyticsProducts(products: ClaraCardProduct[]) {
  return products
    .map((product) => {
      const variant =
        product.cardVariant?.nodes?.[0] ?? product.variants?.nodes?.[0];
      const price =
        variant?.price?.amount ?? product.priceRange?.minVariantPrice?.amount;

      if (!variant?.id || !price) return null;

      return {
        id: product.id,
        price,
        productType: product.productType ?? undefined,
        quantity: 1,
        sku: variant.sku ?? undefined,
        title: product.title,
        variantId: variant.id,
        variantTitle: variant.title,
        vendor: product.vendor ?? 'Clara Mendes',
      };
    })
    .filter((product): product is NonNullable<typeof product> =>
      Boolean(product),
    );
}

/**
 * Renders the product grid and auto-loads the next page when the
 * "Load more" link scrolls into view (Hydrogen infinite-scroll recipe).
 */
function AutoLoadGrid({
  products,
  inView,
  hasNextPage,
  nextPageUrl,
  state,
}: {
  products: ClaraCardProduct[];
  inView: boolean;
  hasNextPage: boolean;
  nextPageUrl: string;
  state: unknown;
}) {
  const navigate = useNavigate();

  useEffect(() => {
    if (inView && hasNextPage) {
      void navigate(nextPageUrl, {
        replace: true,
        preventScrollReset: true,
        state,
      });
    }
  }, [inView, hasNextPage, navigate, nextPageUrl, state]);

  return (
    <div className="cv-grid">
      {products.map((product, index) => (
        <div
          key={product.id}
          className="cv-card-wrap"
          style={{animationDelay: `${Math.min(index % 24, 3) * 40}ms`}}
        >
          {/* The first two cards are a phone's first row: their pictures
              come first. Cards 3-4 finish a desktop's first row. */}
          <ClaraProductCard
            product={product}
            loading={index < 4 ? 'eager' : 'lazy'}
            priority={index < 2}
            showStory
          />
        </div>
      ))}
    </div>
  );
}

/**
 * Minimal IntersectionObserver hook (callback-ref based) so we don't
 * need the react-intersection-observer dependency.
 */
function useInView() {
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => setInView(entries[0]?.isIntersecting ?? false),
      {rootMargin: '600px 0px'},
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);

  return {ref: setNode, inView};
}

/**
 * "Showing 24 of 278 products" when the total is known (the in-memory
 * Featured order). Explicit sorts page through Shopify without a total, so
 * while more remain the label counts only what is shown, never "24+".
 */
function listingCountLabel(
  shown: number,
  hasNextPage: boolean,
  totalCount?: number,
) {
  const noun = (count: number) => (count === 1 ? 'product' : 'products');
  if (totalCount === 0) return 'No products';
  if (typeof totalCount === 'number')
    return `Showing ${shown} of ${totalCount} ${noun(totalCount)}`;
  if (hasNextPage) return `Showing ${shown} ${noun(shown)}, more as you scroll`;
  return `${shown} ${noun(shown)}`;
}

function splitTitle(str: string): {italic: string; rest: string} {
  const parts = str.split(' ');
  if (parts.length === 1) return {italic: parts[0], rest: ''};
  return {italic: parts[0], rest: parts.slice(1).join(' ')};
}

type ListingStorefront = Route.LoaderArgs['context']['storefront'];

/**
 * The whole listing, in memory, paged by index (app/lib/listingPage.ts).
 * Featured order is the studio's own products rotated by product line
 * (app/lib/listingLines.ts), then museum products in listing order
 * (app/lib/museumListingOrder.ts); an explicit sort keeps Shopify's order.
 * The set is small enough to hold (a few hundred cards); a page is one
 * slice, and the count is exact after the price and stock filters.
 */
async function loadWholeListing({
  facetSelection,
  museumClause,
  paginationVariables,
  request,
  searchQuery,
  sort,
  storefront,
}: {
  facetSelection: CatalogFacetSelection;
  museumClause: string | null;
  paginationVariables: ListingPaginationVariables;
  request: Request;
  searchQuery: string | null;
  sort: CollectionSortValue;
  storefront: ListingStorefront;
}) {
  const sortInput = getProductsSortInput(sort);
  const loadAll = async (query: string | null) => {
    const products: ClaraCardProduct[] = [];
    let after: string | null = null;
    // A safety cap: 20 pages of 100 is far beyond any release.
    for (let page = 0; page < 20; page += 1) {
      const result: ShopListingProductsQuery = await storefront.query(
        SHOP_LISTING_PRODUCTS_QUERY,
        {variables: {...sortInput, endCursor: after, first: 100, query}},
      );
      ensurePaginatedData(request, result);
      products.push(...(result.products.nodes as ClaraCardProduct[]));
      if (!result.products.pageInfo.hasNextPage) break;
      after = result.products.pageInfo.endCursor ?? null;
    }
    return filterDemoProducts(products);
  };

  const loadOrdered = async () => {
    if (!museumClause) return loadAll(searchQuery);
    const [studio, museum] = await Promise.all([
      loadAll(studioSearchQuery(searchQuery, museumClause)),
      loadAll(museumSearchQuery(searchQuery, museumClause)),
    ]);
    return [...rotateByLine(studio), ...sortMuseumProducts(museum)];
  };

  const [links, listed] = await Promise.all([
    storefront.query(SHOP_COLLECTION_LINKS_QUERY),
    loadOrdered(),
  ]);
  const items = listed.filter((product) =>
    matchesCardFacets(product, facetSelection),
  );

  let products: ListingConnection<ClaraCardProduct>;
  try {
    products = pageByIndex(paginationVariables, items);
  } catch (error) {
    if (!(error instanceof ListingCursorError)) throw error;
    // A cursor this listing did not issue: start from the first page.
    const url = new URL(request.url);
    url.searchParams.delete('cursor');
    url.searchParams.delete('direction');
    throw redirect(`${url.pathname}${url.search}`);
  }
  return {
    collections: links.collections,
    currencyCode: listingCurrency(listed),
    products,
    totalCount: items.length,
  };
}

/** Released products only, labelled where they don't ship to the buyer. */
async function filterProductConnection(
  storefront: ListingStorefront,
  connection: CollectionProductConnection,
): Promise<CollectionProductConnection> {
  return {
    ...connection,
    nodes: await withDeliveryReach(
      storefront,
      filterDemoProducts(connection.nodes),
    ),
  };
}

const ALL_COLLECTION_QUERY = `#graphql
  query AllCollection(
    $country: CountryCode
    $endCursor: String
    $first: Int
    $language: LanguageCode
    $last: Int
    $query: String
    $reverse: Boolean
    $sortKey: ProductSortKeys
    $startCursor: String
  ) @inContext(country: $country, language: $language) {
    products(
      after: $endCursor
      before: $startCursor
      first: $first
      last: $last
      query: $query
      reverse: $reverse
      sortKey: $sortKey
    ) {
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

const SHOP_LISTING_PRODUCTS_QUERY = `#graphql
  query ShopListingProducts(
    $country: CountryCode
    $endCursor: String
    $first: Int
    $language: LanguageCode
    $last: Int
    $query: String
    $reverse: Boolean
    $sortKey: ProductSortKeys
    $startCursor: String
  ) @inContext(country: $country, language: $language) {
    products(
      after: $endCursor
      before: $startCursor
      first: $first
      last: $last
      query: $query
      reverse: $reverse
      sortKey: $sortKey
    ) {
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
  ${PRODUCT_CARD_FRAGMENT}
` as const;

const SHOP_COLLECTION_LINKS_QUERY = `#graphql
  query ShopCollectionLinks(
    $country: CountryCode
    $language: LanguageCode
  ) @inContext(country: $country, language: $language) {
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

const collectionCss = `
.cv-root {
  --cv-bg-base: #6B655B;
  --cv-ink: #26231f;
  --cv-muted: var(--color-muted);
  /* Translucent over the solid paper body background */
  --cv-paper: color-mix(in srgb, var(--color-page) 92%, transparent);
  --cv-ease: cubic-bezier(0.25, 1, 0.5, 1);
  /* The page gutter, widened on large screens so the grid, toolbar and
     hero text share one --page-max column with the clothing page. */
  --cv-gutter: max(
    var(--page-gutter),
    calc((100% - var(--page-max)) / 2 + var(--page-gutter))
  );
  padding-left: 0 !important;
  padding-right: 0 !important;
}

/* ── Hero (compact on mobile) ── */
.cv-hero {
  position: relative;
  overflow: hidden;
  background-color: var(--cv-bg-base);
  background-image:
    linear-gradient(180deg, rgba(30,28,24,0.35) 0%, rgba(107,101,91,0.05) 45%, rgba(107,101,91,0) 100%),
    ${HERO_BACKDROP.desktop};
  background-size: cover;
  background-position: center 40%;
  color: #fff;
  padding: calc(var(--header-height) + clamp(88px, 10vw, 150px))
           var(--cv-gutter)
           clamp(70px, 9vw, 130px);
  min-height: 62vh;
  isolation: isolate;
}

.cv-hero::before {
  content: '';
  position: absolute; inset: 0;
  background: rgba(107, 101, 91, 0.58);
  z-index: 0;
  mix-blend-mode: multiply;
}

.cv-hero-noise {
  position: absolute; inset: 0;
  z-index: 1;
  opacity: 0.09;
  pointer-events: none;
  mix-blend-mode: overlay;
  background-image: url(data:image/svg+xml,%3Csvg%20viewBox=%220%200%20200%20200%22%20xmlns=%22http://www.w3.org/2000/svg%22%3E%3Cfilter%20id=%22nf%22%3E%3CfeTurbulence%20type=%22fractalNoise%22%20baseFrequency=%220.8%22%20numOctaves=%223%22%20stitchTiles=%22stitch%22/%3E%3C/filter%3E%3Crect%20width=%22100%25%22%20height=%22100%25%22%20filter=%22url(%23nf)%22/%3E%3C/svg%3E);
}

.cv-hero-vignette {
  position: absolute; inset: 0;
  z-index: 1;
  pointer-events: none;
  background: radial-gradient(ellipse 120% 100% at 50% 40%, transparent 45%, rgba(20,18,14,0.55) 100%);
}

.cv-hero-inner {
  position: relative;
  z-index: 2;
  max-width: 940px;
}

.cv-eyebrow {
  text-shadow: 0 1px 10px rgba(10,9,7,0.55);
  font-family: var(--sans);
  font-size: var(--text-xs);
  font-weight: 500;
  letter-spacing: 0.3em;
  text-transform: uppercase;
  color: rgba(255,255,255,0.72);
  margin: 0 0 28px;
  opacity: 0;
  animation: cvFade 1.8s var(--cv-ease) forwards 0.2s;
}

.cv-title {
  font-family: var(--serif);
  font-size: clamp(3rem, 7.5vw, 6.2rem);
  font-weight: 400;
  letter-spacing: -0.03em;
  line-height: 1.02;
  margin: 0;
  color: #fff;
  text-wrap: balance;
  opacity: 0;
  animation: cvFade 2.4s var(--cv-ease) forwards 0.5s;
}

.cv-title i {
  font-style: italic;
  font-weight: 400;
}

.cv-hero-rule {
  position: absolute;
  bottom: 0;
  left: var(--cv-gutter);
  right: var(--cv-gutter);
  z-index: 2;
  height: 1px;
  background: rgba(255,255,255,0.18);
  transform-origin: left;
  transform: scaleX(0);
  animation: cvScaleX 1.8s var(--cv-ease) forwards 1.8s;
}

/* ── Sticky toolbar (categories + sort) ── */
.cv-toolbar {
  position: sticky;
  top: var(--header-height);
  z-index: 20;
  backdrop-filter: blur(22px) saturate(1.22);
  -webkit-backdrop-filter: blur(22px) saturate(1.22);
  background:
    linear-gradient(135deg, rgba(255,255,255,0.48), transparent 48%),
    rgba(251, 250, 246, 0.82);
  border-bottom: 1px solid rgba(255,255,255,0.7);
  box-shadow:
    0 12px 32px rgba(55,48,39,0.08),
    inset 0 1px 0 rgba(255,255,255,0.82);
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: end;
  gap: 12px clamp(18px, 3vw, 46px);
  padding: 14px var(--cv-gutter);
}

/* The Product tabs have the first row to themselves, so every type stays
   visible; the collection picker, filters and sort share the second. */
.cv-browse-group--category {
  grid-column: 1 / -1;
}

.cv-browse-controls {
  display: flex;
  align-items: end;
  gap: clamp(18px, 2.6vw, 38px);
  min-width: 0;
}

.cv-browse-group {
  display: grid;
  gap: 7px;
  min-width: 0;
}

.cv-browse-label {
  font-family: var(--sans);
  font-size: var(--text-xs);
  font-weight: 600;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--cv-muted);
}

.cv-type-tabs {
  align-items: center;
  background: rgba(255,255,255,0.4);
  border: 1px solid rgba(38,35,31,0.1);
  border-radius: 8px;
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.78);
  display: inline-flex;
  max-width: 100%;
  min-height: 44px;
  overflow-x: auto;
  padding: 3px;
  scrollbar-width: none;
}

.cv-type-tabs::-webkit-scrollbar {
  display: none;
}

/* Desktop: labels sit beside their controls, like Sort, to keep the
   pinned toolbar low. */
@media (min-width: 981px) {
  .cv-browse-group--category,
  .cv-browse-group--collection {
    align-items: center;
    display: flex;
    gap: 14px;
  }

  /* One label width, so the tabs and the picker start in line. */
  .cv-browse-group--category .cv-browse-label,
  .cv-browse-group--collection .cv-browse-label {
    flex: none;
    min-width: 9em;
  }

  /* Every product type stays visible: the sixteen tabs need about
     1,420 px and the row has about 1,170 inside the page column, so they
     wrap to a second line instead of hiding past the right edge. */
  .cv-type-tabs {
    flex-wrap: wrap;
    min-width: 0;
    overflow-x: visible;
  }
}

.cv-type-link {
  align-items: center;
  border-radius: 6px;
  color: var(--cv-muted);
  display: inline-flex;
  font-family: var(--sans);
  font-size: var(--text-xs);
  font-weight: 600;
  justify-content: center;
  min-height: 36px;
  padding: 0 14px;
  transition:
    background 300ms var(--cv-ease),
    color 300ms var(--cv-ease),
    box-shadow 300ms var(--cv-ease);
  white-space: nowrap;
}

.cv-type-link:hover {
  color: var(--cv-ink);
}

.cv-type-link:focus-visible,
.cv-category-select:focus-visible,
.cv-collection-select:focus-visible {
  outline: 1.5px solid var(--cv-ink);
  outline-offset: 2px;
}

.cv-type-link.is-active {
  background: var(--cv-ink);
  box-shadow: 0 4px 12px rgba(38,35,31,0.16);
  color: #fbfaf6;
}

.cv-category-select,
.cv-collection-select {
  background: rgba(255,255,255,0.46);
  border: 1px solid rgba(38,35,31,0.12);
  border-radius: 6px;
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.8);
  color: var(--cv-ink);
  cursor: pointer;
  font-family: var(--sans);
  font-size: var(--text-xs);
  min-height: 44px;
  padding: 0 34px 0 12px;
}

.cv-category-select {
  display: none;
}

.cv-collection-select {
  min-width: 210px;
}

/* Toolbar actions (filter toggle + sort) */
.cv-toolbar-actions {
  display: flex;
  align-items: center;
  gap: clamp(12px, 1.6vw, 22px);
  flex-shrink: 0;
}

.cv-filter-toggle {
  font-family: var(--sans);
  font-size: var(--text-xs);
  font-weight: 600;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--cv-muted);
  backdrop-filter: blur(12px) saturate(1.16);
  -webkit-backdrop-filter: blur(12px) saturate(1.16);
  background:
    linear-gradient(135deg, rgba(255,255,255,0.46), transparent 58%),
    rgba(251,250,246,0.58);
  border: 1px solid rgba(255,255,255,0.72);
  border-radius: 6px;
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.82);
  min-height: 44px;
  padding: 0 14px;
  cursor: pointer;
  white-space: nowrap;
  transition: color 400ms var(--cv-ease), border-color 400ms var(--cv-ease);
}

.cv-filter-toggle:hover,
.cv-filter-toggle.is-active {
  color: var(--cv-ink);
  border-color: rgba(38,35,31,0.42);
}

/* Facet panel */
.cv-facets {
  backdrop-filter: blur(22px) saturate(1.18);
  -webkit-backdrop-filter: blur(22px) saturate(1.18);
  display: flex;
  flex-wrap: wrap;
  gap: clamp(20px, 3vw, 48px);
  align-items: flex-start;
  padding: clamp(18px, 2.4vw, 30px) var(--cv-gutter);
  background:
    linear-gradient(135deg, rgba(255,255,255,0.48), transparent 46%),
    rgba(251,250,246,0.84);
  border-bottom: 1px solid rgba(255,255,255,0.72);
  box-shadow:
    0 18px 38px rgba(55,48,39,0.1),
    inset 0 1px 0 rgba(255,255,255,0.82);
}

.cv-facet-group {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.cv-facet-group--clear {
  margin-left: auto;
  align-self: center;
}

.cv-facet-title {
  font-family: var(--sans);
  font-size: var(--text-xs);
  font-weight: 600;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: var(--cv-muted);
  margin: 0;
}

.cv-facet-check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: var(--sans);
  font-size: var(--text-xs);
  color: var(--cv-ink);
  cursor: pointer;
}

.cv-facet-check input {
  accent-color: var(--cv-ink);
}

.cv-facet-price {
  display: flex;
  align-items: center;
  gap: 8px;
}

.cv-facet-input {
  font-family: var(--sans);
  font-size: var(--text-xs);
  color: var(--cv-ink);
  background: rgba(255,255,255,0.48);
  border: 1px solid rgba(38,35,31,0.13);
  border-radius: 999px;
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.82);
  padding: 6px 10px;
  width: 84px;
  appearance: textfield;
  -moz-appearance: textfield;
}

.cv-facet-input::-webkit-outer-spin-button,
.cv-facet-input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

.cv-facet-dash {
  color: var(--cv-muted);
}

.cv-facet-apply {
  font-family: var(--sans);
  font-size: var(--text-xs);
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--cv-ink);
  background: rgba(255,255,255,0.42);
  border: 1px solid rgba(38,35,31,0.3);
  border-radius: 999px;
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.78);
  padding: 6px 12px;
  cursor: pointer;
  transition: background 400ms var(--cv-ease), color 400ms var(--cv-ease);
}

.cv-facet-apply:hover {
  background: var(--cv-ink);
  color: #fbfaf6;
}

.cv-facet-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  max-width: min(560px, 100%);
}

.cv-facet-chip {
  font-family: var(--sans);
  font-size: var(--text-xs);
  color: var(--cv-muted);
  backdrop-filter: blur(10px) saturate(1.14);
  -webkit-backdrop-filter: blur(10px) saturate(1.14);
  background: rgba(255,255,255,0.4);
  border: 1px solid rgba(255,255,255,0.72);
  border-radius: 999px;
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.78);
  padding: 5px 14px;
  cursor: pointer;
  white-space: nowrap;
  transition: color 300ms var(--cv-ease), border-color 300ms var(--cv-ease),
    background 300ms var(--cv-ease);
}

.cv-facet-chip:hover {
  color: var(--cv-ink);
  border-color: rgba(38,35,31,0.42);
}

.cv-facet-chip.is-active {
  color: #fbfaf6;
  background: var(--cv-ink);
  border-color: var(--cv-ink);
}

.cv-facet-chip-count {
  opacity: 0.65;
  font-size: var(--text-xs);
}

.cv-facet-clear {
  font-family: var(--sans);
  font-size: var(--text-xs);
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--cv-muted);
  background: transparent;
  border: none;
  border-bottom: 1px solid currentColor;
  padding: 2px 0;
  cursor: pointer;
}

.cv-facet-clear:hover {
  color: var(--cv-ink);
}

/* Sort dropdown */
.cv-sort {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.cv-sort-label {
  font-family: var(--sans);
  font-size: var(--text-xs);
  font-weight: 600;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--cv-muted);
}

.cv-sort-select {
  font-family: var(--sans);
  font-size: var(--text-xs);
  color: var(--cv-ink);
  backdrop-filter: blur(12px) saturate(1.16);
  -webkit-backdrop-filter: blur(12px) saturate(1.16);
  background-color: rgba(251,250,246,0.62);
  border: 1px solid rgba(255,255,255,0.72);
  border-radius: 6px;
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.82);
  min-height: 44px;
  padding: 0 30px 0 12px;
  appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg width='10' height='6' viewBox='0 0 10 6' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%2326231f' stroke-width='1.2'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 10px center;
  cursor: pointer;
}

/* Product count */
.cv-count {
  font-family: var(--sans);
  font-size: var(--text-xs);
  font-weight: 500;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--cv-muted);
  padding: 18px var(--cv-gutter) 0;
  margin: 0;
  background: var(--cv-paper);
}

.cv-grid {
  display: grid;
  gap: clamp(28px, 3vw, 52px) clamp(18px, 2.4vw, 36px);
  grid-template-columns: repeat(4, minmax(0, 1fr));
  padding: clamp(24px, 3vw, 48px) var(--cv-gutter)
           clamp(36px, 5vw, 72px);
  background: var(--cv-paper);
}

.cv-products {
  background: var(--cv-paper);
  padding-bottom: clamp(56px, 7vw, 110px);
}

.cv-load {
  display: flex;
  width: fit-content;
  margin: 0 auto;
  align-items: center;
  justify-content: center;
  color: var(--cv-ink);
  font-family: var(--sans);
  font-size: var(--text-xs);
  font-weight: 600;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  padding: clamp(8px, 1.5vw, 18px) 16px clamp(20px, 2.5vw, 32px);
}

.cv-load--prev {
  padding-top: clamp(28px, 4vw, 48px);
  padding-bottom: clamp(10px, 2vw, 22px);
}

.cv-card-wrap {
  opacity: 0;
  transform: translateY(18px);
  animation: cvRise 420ms var(--cv-ease) forwards;
}

.collection-empty {
  margin-left: var(--cv-gutter);
  margin-right: var(--cv-gutter);
  max-width: min(680px, calc(100vw - 36px));
}

.collection-empty p {
  max-width: min(58ch, calc(100vw - 70px));
}

@keyframes cvFade {
  from { opacity: 0; transform: translateY(12px); }
  to   { opacity: 1; transform: translateY(0); }
}

@keyframes cvRise {
  from { opacity: 0; transform: translateY(18px); }
  to   { opacity: 1; transform: translateY(0); }
}

@keyframes cvScaleX {
  from { transform: scaleX(0); }
  to   { transform: scaleX(1); }
}

@media (max-width: 1100px) {
  .cv-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}

@media (max-width: 980px) {
  .cv-toolbar {
    align-items: end;
  }

  .cv-toolbar-actions {
    justify-content: flex-end;
  }

  /* Tablets: the category tabs and the collection picker no longer fit on
     one row (the page scrolled sideways at 768 px); wrap them, and let the
     tabs scroll on their own. */
  .cv-browse-controls {
    flex-wrap: wrap;
  }

  .cv-browse-group--category {
    max-width: 100%;
  }

  .cv-type-tabs {
    max-width: 100%;
    overflow-x: auto;
    scrollbar-width: none;
  }
}

@media (max-width: 780px) {
  .cv-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .cv-hero { min-height: 50vh; }
}

@media ${HERO_BACKDROP_MEDIA.large} {
  .cv-hero {
    background-image:
      linear-gradient(180deg, rgba(30,28,24,0.35) 0%, rgba(107,101,91,0.05) 45%, rgba(107,101,91,0) 100%),
      ${HERO_BACKDROP.large};
  }
}

/* Shortcut back to the toolbar once it has scrolled away (below). */
.cv-jump {
  display: none;
}

/* ── Mobile: compact hero, scrolling category chips, toolbar that scrolls
   away (a sticky one covered a third of a phone screen), 2-col grid ── */
@media (max-width: 720px) {
  /* A darker shade behind the words: on a phone the eyebrow otherwise
     sits on the Christmas tree lights. */
  .cv-hero {
    background-image:
      linear-gradient(180deg, rgba(20,18,14,0.62) 0%, rgba(20,18,14,0.4) 55%, rgba(20,18,14,0.18) 100%),
      ${HERO_BACKDROP.mobile};
    min-height: auto;
    padding: calc(var(--header-height) + 28px) 18px 26px;
  }

  .cv-eyebrow {
    color: rgba(255,255,255,0.92);
    letter-spacing: 0.2em;
    margin-bottom: 12px;
  }
  .cv-title { font-size: clamp(2rem, 9vw, 3rem); margin: 0; }

  .cv-toolbar {
    position: relative;
    top: auto;
    align-items: stretch;
    gap: 10px;
    grid-template-columns: minmax(0, 1fr);
    padding: 12px 0 12px;
  }

  .cv-browse-controls {
    display: grid;
    gap: 10px;
    grid-template-columns: minmax(0, 1fr);
  }

  .cv-browse-group--category .cv-browse-label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
  }

  /* Categories: one tap each, swiped sideways with the thumb. */
  .cv-type-tabs {
    background: none;
    border: 0;
    border-radius: 0;
    box-shadow: none;
    display: flex;
    gap: 8px;
    margin: 0;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    padding: 2px 16px 4px;
    scroll-padding-inline: 16px;
    scrollbar-width: none;
    -webkit-overflow-scrolling: touch;
  }

  .cv-type-tabs::-webkit-scrollbar {
    display: none;
  }

  .cv-type-link {
    background: rgba(255,255,255,0.5);
    border: 1px solid rgba(38,35,31,0.14);
    border-radius: 999px;
    flex: none;
    font-size: var(--text-xs);
    min-height: 44px;
    padding: 0 16px;
  }

  .cv-type-link.is-active {
    border-color: var(--cv-ink);
  }

  .cv-category-select {
    display: none;
  }

  .cv-browse-group--collection {
    padding: 0 16px;
  }

  .cv-browse-group--collection .cv-browse-label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
  }

  .cv-category-select,
  .cv-collection-select,
  .cv-sort-select {
    font-size: var(--text-base);
    min-width: 0;
    width: 100%;
  }

  .cv-toolbar-actions {
    display: grid;
    gap: 10px;
    grid-template-columns: auto minmax(0, 1fr);
    padding: 0 16px;
  }

  .cv-filter-toggle {
    font-size: var(--text-xs);
    letter-spacing: 0.14em;
  }

  .cv-sort {
    display: grid;
    gap: 8px;
    grid-template-columns: auto minmax(0, 1fr);
  }

  .cv-facets {
    padding: 14px 16px 18px;
    gap: 18px;
  }

  .cv-facet-check {
    font-size: var(--text-sm);
    min-height: 44px;
  }

  .cv-facet-check input {
    height: 20px;
    width: 20px;
  }

  .cv-facet-input {
    font-size: var(--text-base);
    min-height: 44px;
    width: 96px;
  }

  .cv-facet-apply,
  .cv-facet-chip,
  .cv-facet-clear {
    min-height: 44px;
  }

  .cv-count {
    padding: 12px 16px 0;
    font-size: var(--text-xs);
  }

  .cv-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 22px 12px;
    padding: 14px 14px 36px;
  }

  /* Cards appear at once on phones: a staggered fade made the grid blink
     empty when a shopper came back from a product. */
  .cv-card-wrap {
    animation: none;
    opacity: 1;
    transform: none;
  }

  .cv-load {
    min-height: 48px;
  }
}

/* Every width: the two-row toolbar covered a quarter of the screen while
   pinned (a third on phones), so it scrolls away with the page and the
   floating "Filter & sort" shortcut brings it back. */
@media all {
  .cv-toolbar {
    position: relative;
    top: auto;
  }

  .cv-jump {
    align-items: center;
    background: var(--cv-ink);
    border: 0;
    border-radius: 999px;
    bottom: max(16px, env(safe-area-inset-bottom, 0px));
    box-shadow: 0 12px 28px rgba(38,35,31,0.28);
    color: #fbfaf6;
    display: inline-flex;
    font-family: var(--sans);
    font-size: var(--text-xs);
    font-weight: 600;
    gap: 8px;
    left: 50%;
    letter-spacing: 0.12em;
    min-height: 48px;
    opacity: 0;
    padding: 0 20px;
    pointer-events: none;
    position: fixed;
    text-transform: uppercase;
    transform: translate(-50%, 16px);
    transition: opacity 220ms ease, transform 220ms ease, visibility 0s linear 220ms;
    visibility: hidden;
    z-index: 25;
  }

  .cv-jump.is-visible {
    opacity: 1;
    pointer-events: auto;
    transform: translate(-50%, 0);
    transition-delay: 0s;
    visibility: visible;
  }

  .cv-jump-count {
    align-items: center;
    background: #fbfaf6;
    border-radius: 999px;
    color: var(--cv-ink);
    display: inline-flex;
    font-size: var(--text-xs);
    height: 20px;
    justify-content: center;
    letter-spacing: 0;
    min-width: 20px;
  }
}

@media (max-width: 520px) {
  .collection-empty p {
    max-width: none;
    width: calc(100vw - 70px);
  }

  .cv-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 20px 10px;
    padding: 14px 12px 32px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cv-jump {
    transition: none;
  }
}

/* Collection-specific hero (app/lib/collectionHeroes.ts): its own image, a
   left-side shade for the title instead of the interior's multiply wash. */
.cv-hero.cv-hero--custom {
  /* Below the header, which would otherwise cover the hood of the hoodie. */
  margin-top: calc(var(--header-height) - 15px);
  background-image:
    linear-gradient(90deg, rgba(24,22,19,0.42) 0%, rgba(24,22,19,0.24) 38%, rgba(24,22,19,0) 56%),
    var(--cv-hero-image);
  background-position: center;
}

.cv-hero.cv-hero--custom::before {
  display: none;
}

/* The garments start just past the middle of the picture: the words stop
   before them. */
.cv-hero.cv-hero--custom .cv-title {
  font-size: clamp(2.2rem, 5.8vw, 5.4rem);
}

@media (max-width: 1100px) {
  .cv-hero.cv-hero--custom .cv-eyebrow { letter-spacing: 0.18em; }
}

.cv-hero.cv-hero--custom .cv-hero-subtitle {
  max-width: min(34em, 42vw);
}

/* Home / Clothing / this page. Before the banner it sat behind the header. */
.cv-trail {
  align-items: center;
  color: rgba(255,255,255,0.86);
  display: flex;
  flex-wrap: wrap;
  font-size: var(--text-xs);
  gap: 0 10px;
  left: var(--cv-gutter);
  position: absolute;
  right: var(--cv-gutter);
  text-shadow: 0 1px 10px rgba(10,9,7,0.55);
  top: calc(var(--header-height) + 8px);
  z-index: 3;
}

.cv-hero--custom .cv-trail {
  top: 14px;
}

.cv-trail a {
  align-items: center;
  color: inherit;
  display: inline-flex;
  min-height: 44px;
}

.cv-trail a:hover {
  text-decoration: underline;
  text-underline-offset: 6px;
}

.cv-hero.cv-hero--custom .cv-hero-vignette {
  opacity: 0.45;
}

.cv-hero-subtitle {
  animation: cvFade 2.4s var(--cv-ease) forwards 0.8s;
  color: rgba(255,255,255,0.88);
  font-size: clamp(0.98rem, 1.25vw, 1.12rem);
  line-height: 1.6;
  margin: 24px 0 0;
  max-width: 34em;
  opacity: 0;
  text-wrap: pretty;
}

@media (max-width: 720px) {
  /* The words stand on the picture's own flat colour, the garments below
     them: over the hoodie the white text could not be read. */
  .cv-hero.cv-hero--custom {
    background-color: var(--cv-hero-color);
    background-image: var(--cv-hero-image-mobile);
    background-position: center bottom -66px;
    background-repeat: no-repeat;
    background-size: 100% auto;
    margin-top: 0;
    padding-bottom: 35vw;
    padding-top: calc(var(--header-height) - 4px);
  }

  .cv-hero.cv-hero--custom .cv-hero-vignette {
    display: none;
  }

  .cv-hero.cv-hero--custom .cv-eyebrow {
    letter-spacing: 0.08em;
    margin-bottom: 8px;
  }

  .cv-hero.cv-hero--custom .cv-title {
    font-size: clamp(2rem, 9vw, 3rem);
  }

  .cv-hero.cv-hero--custom .cv-hero-subtitle {
    max-width: none;
  }

  .cv-trail,
  .cv-hero--custom .cv-trail {
    left: auto;
    position: relative;
    right: auto;
    top: auto;
  }

  .cv-hero-subtitle {
    font-size: var(--text-sm);
    margin-top: 10px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cv-eyebrow, .cv-title, .cv-tagline, .cv-coords, .cv-hero-subtitle,
  .cv-hero-rule, .cv-browse-controls, .cv-card-wrap {
    animation: none !important;
    opacity: 1 !important;
    transform: none !important;
  }
}

@media (hover: none) and (pointer: coarse) {
  .cv-toolbar,
  .cv-facets {
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    background: rgba(251,250,246,0.97);
  }
}
/* ── One product type (singleTypeListing.ts) ──
   Wider screens keep the photo hero; only the heading names the type. On a
   phone the hero becomes a plain heading with the count, its picture is
   never fetched, and the collection, filter and sort controls share one
   row, so the first products show on the first screen. */
.cv-type-count {
  display: none;
}

@media (max-width: 720px) {
  .cv-root--single-type .cv-hero {
    background: none;
    color: var(--cv-ink);
    min-height: 0;
    padding: calc(var(--header-height) + 12px) 16px 2px;
  }

  .cv-root--single-type .cv-hero::before,
  .cv-root--single-type .cv-hero-noise,
  .cv-root--single-type .cv-hero-vignette,
  .cv-root--single-type .cv-hero-rule,
  .cv-root--single-type .cv-eyebrow {
    display: none;
  }

  .cv-root--single-type .cv-title {
    animation: none;
    color: var(--cv-ink);
    font-size: clamp(2rem, 9vw, 2.6rem);
    opacity: 1;
  }

  .cv-root--single-type .cv-type-count {
    color: var(--cv-muted);
    display: block;
    font-family: var(--sans);
    font-size: var(--text-xs);
    font-weight: 500;
    letter-spacing: 0.12em;
    margin: 4px 0 0;
    text-transform: uppercase;
  }

  .cv-root--single-type.cv-root--counted .cv-count {
    display: none;
  }

  /* Keep the collection name and the sort direction readable even at 320px. */
  .cv-sort-label {
    position: absolute;
    clip: rect(0, 0, 0, 0);
    width: 1px;
    height: 1px;
    overflow: hidden;
  }

  .cv-sort {
    grid-template-columns: minmax(0, 1fr);
    min-width: 0;
  }

  .cv-sort-select {
    padding: 0 22px 0 8px;
    background-position: right 6px center;
  }

  .cv-filter-toggle {
    padding: 0 8px;
    letter-spacing: 0.06em;
  }

  .cv-facet-group {
    max-width: 100%;
  }

  .cv-facet-input {
    min-width: 0;
  }

  .cv-root--single-type .cv-grid {
    padding-top: 10px;
  }
}
/* Shop all: a compact masthead above a row of framed product lines. */
.cv-shop .cv-hero {
  min-height: 0;
  padding: calc(var(--header-height) + 32px) var(--cv-gutter) 32px;
  background-position: center 46%;
}

.cv-shop .cv-title {
  max-width: 24ch;
  font-size: clamp(2.4rem, 4vw, 4rem);
  opacity: 1;
  animation: none;
  text-shadow: 0 2px 12px rgb(25 21 18 / 25%);
}

.cv-shop .cv-eyebrow {
  opacity: 1;
  animation: none;
  color: #fff;
  letter-spacing: 0.18em;
  margin-bottom: 12px;
}

.cv-shop .cv-toolbar {
  background: #f7f4ed;
  gap: 12px;
}

.cv-shop .cv-browse-group--category {
  position: relative;
  display: block;
  min-width: 0;
  border-bottom: 1px solid #dcd5c9;
}

.cv-shop #cv-category-label {
  position: absolute;
  clip: rect(0,0,0,0);
  width: 1px;
  min-width: 0;
  height: 1px;
  overflow: hidden;
}

.cv-shop .cv-type-tabs {
  position: relative;
  display: flex;
  flex-wrap: nowrap;
  align-items: flex-start;
  width: 100%;
  gap: 8px;
  overflow-x: auto;
  scroll-snap-type: x proximity;
  padding: 5px 4px 12px;
  background: none;
  border: none;
  box-shadow: none;
  border-radius: 0;
}

.cv-shop .cv-type-link {
  --mount: clamp(64px, 5.4vw, 86px);
  flex: 1 0 78px;
  min-width: 0;
  padding: 0;
  flex-direction: column;
  gap: 8px;
  background: transparent;
  color: var(--cv-ink);
  border: 0;
  border-radius: 2px;
  box-shadow: none;
  font: 400 clamp(14px, 1.1vw, 17px)/1.16 var(--serif);
  white-space: normal;
  text-align: center;
  text-wrap: balance;
  text-decoration: none;
  scroll-snap-align: center;
}

.cv-shop .cv-type-link.is-active .gallery-portrait {
  border-color: #292720;
  box-shadow: 0 0 0 1.5px #292720;
}

.cv-shop .cv-type-link.is-active > span:last-child {
  text-decoration: underline;
  text-underline-offset: 4px;
  text-decoration-thickness: 1.5px;
}

.cv-step {
  position: absolute;
  top: 26%;
  z-index: 1;
  width: 42px;
  height: 42px;
  border-radius: 50%;
  border: 1px solid #d8cfc0;
  color: #25221e;
  background: #fffcf6;
  box-shadow: 0 3px 12px rgb(42 32 22 / 15%);
  font-size: 19px;
  cursor: pointer;
}

.cv-prev { left: -12px; }
.cv-next { right: -12px; }
.cv-step:hover { color: #fff; background: var(--cv-ink); }

.cv-shop .cv-count {
  padding-top: 12px;
}

.cv-shop .cv-grid {
  padding-top: 16px;
}

@media (max-width: 720px) {
  .cv-shop .cv-hero {
    padding: calc(var(--header-height) + 18px) 16px 18px;
  }

  .cv-shop .cv-title {
    font-size: clamp(1.8rem, 8vw, 2.45rem);
    line-height: 1.05;
  }

  .cv-shop .cv-eyebrow { display: none; }
  .cv-shop.cv-root--single-type .cv-hero { padding-bottom: 8px; }
  .cv-shop .cv-toolbar { gap: 8px; padding-top: 6px; }
  .cv-shop .cv-type-tabs { padding-inline: 12px; scroll-padding-inline: 12px; }
  .cv-shop .cv-type-link { flex: 0 0 84px; --mount: 66px; }
  .cv-shop .cv-grid { padding-top: 10px; }
  .cv-prev { left: 2px; }
  .cv-next { right: 2px; }
}

/* Keep the sort direction visible even with an active filter count. */
@media (max-width: 360px) {
  .cv-toolbar-actions,
  .cv-browse-group--collection {
    padding-inline: 8px;
  }

  .cv-toolbar-actions { gap: 6px; }
  .cv-filter-toggle {
    padding-inline: 6px;
    letter-spacing: 0.02em;
  }
}

@media (pointer: coarse) {
  .cv-step { display: none; }
}
`;
