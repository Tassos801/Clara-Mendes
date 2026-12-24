import {Link, redirect, useLoaderData} from 'react-router';
import type {Route} from './+types/search';
import {artistPath, searchArtists} from '~/lib/artistShops';
import {lifeDatesLabel} from '~/lib/artRegistry';
import {getPaginationVariables, Analytics} from '@shopify/hydrogen';
import {InkArrow} from '~/components/InkMark';
import {WordsHead} from '~/components/PageHead';
import {SearchForm} from '~/components/SearchForm';
import {SearchResults} from '~/components/SearchResults';
import {
  type RegularSearchReturn,
  type PredictiveSearchReturn,
  getEmptyPredictiveSearchResult,
  getEmptyRegularSearchResult,
  getSearchTerm,
  runSearch,
  SEARCH_PARTIAL_MESSAGE,
} from '~/lib/search';
import type {
  RegularSearchQuery,
  PredictiveSearchQuery,
} from 'storefrontapi.generated';
import {filterDemoCollections, isListedProduct} from '~/lib/catalogFilters';
import {searchFeaturePages} from '~/lib/searchFeatures';
import {buildSeoMeta, getCanonicalUrl} from '~/lib/seo';
import {STOREFRONT_ORIGIN} from '~/lib/storefrontBasics';
import plainPagesStyles from '~/styles/plain-pages.css?url';

export const links: Route.LinksFunction = () => [
  {rel: 'stylesheet', href: plainPagesStyles},
];

export const meta: Route.MetaFunction = ({data}) => {
  return buildSeoMeta({
    description:
      'Search Clara Mendes art and museum prints, canvas, clothing, phone cases, plant pots and book nooks.',
    noIndex: true,
    title: 'Search | Clara Mendes',
    url: data?.seoUrl ?? `${STOREFRONT_ORIGIN}/search`,
  });
};

export async function loader({request, context}: Route.LoaderArgs) {
  const url = new URL(request.url);
  const term = getSearchTerm(url);
  const seoUrl = getCanonicalUrl(request, '/search');

  // A Storefront API failure must not throw here: that would swap the whole
  // page for the route error boundary. `runSearch` logs it and returns an
  // empty result carrying a short customer-facing message instead.
  const search: PredictiveSearchReturn | RegularSearchReturn =
    url.searchParams.has('predictive')
      ? await runSearch({
          type: 'predictive',
          term,
          search: () => predictiveSearch({request, context}),
        })
      : await runSearch({
          type: 'regular',
          term,
          search: () => regularSearch({request, context}),
        });

  // Artist names and aliases come from the registry, so "Hokusai" leads to
  // his shop even before Shopify search has indexed a product.
  const artists = searchArtists(term).map((artist) => ({
    dates: lifeDatesLabel(artist),
    name: artist.name,
    path: artistPath(artist),
  }));

  return {...search, artists, features: searchFeaturePages(term), seoUrl};
}

/**
 * Renders the /search route
 */
export default function SearchPage() {
  const {artists, features, type, term, result, error} =
    useLoaderData<typeof loader>();
  if (type === 'predictive') return null;

  return (
    <div className={`search-page${term ? ' search-page--results' : ''}`}>
      <WordsHead
        blue={{label: 'Everything we make', to: '/collections/all'}}
        drawing="hokusai"
        name={
          <>
            Find your <i>piece</i>.
          </>
        }
        trail={[{label: 'Home', to: '/'}, {label: 'Search'}]}
      >
        {term ? null : (
          <p>
            Search every print and product in the shop — capsules and museum
            works, clothing, phone cases, plant pots and book nooks.
          </p>
        )}
        <SearchForm className="search-page-form">
          {({inputRef}) => (
            <>
              <label className="sr-only" htmlFor="search-page-input">
                Search the shop
              </label>
              <input
                className="search-page-input"
                defaultValue={term}
                id="search-page-input"
                // Uncontrolled: remount on a new term so Back/Forward shows it.
                key={term}
                name="q"
                placeholder="Try “Quiet Form”, “print”, “blue”…"
                ref={inputRef}
                type="search"
              />
              <button className="primary-button" type="submit">
                Search
              </button>
            </>
          )}
        </SearchForm>
      </WordsHead>
      {error && (
        <p className="search-page-error" role="alert">
          {error}
        </p>
      )}
      {features.length > 0 ? (
        <section
          className="sp-line search-artists"
          aria-labelledby="search-made-for-you"
        >
          <h2 id="search-made-for-you">Made for you</h2>
          <ul>
            {features.map((feature) => (
              <li key={feature.path}>
                <Link prefetch="intent" to={feature.path}>
                  <strong>{feature.name}</strong>
                  <span>{feature.line}</span>
                  <span aria-hidden="true">
                    <InkArrow />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {artists.length > 0 ? (
        <section
          className="sp-line search-artists"
          aria-labelledby="search-artists"
        >
          <h2 id="search-artists">Artists</h2>
          <ul>
            {artists.map((artist) => (
              <li key={artist.path}>
                <Link prefetch="intent" to={artist.path}>
                  <strong>{artist.name}</strong>
                  {artist.dates ? <span>{artist.dates}</span> : null}
                  <span aria-hidden="true">
                    <InkArrow />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {result.total > 0 ? (
        <SearchResults result={result} term={term}>
          {({articles, pages, products, term}) => (
            <div className="search-page-results">
              <SearchResults.Products products={products} term={term} />
              <SearchResults.Pages pages={pages} term={term} />
              <SearchResults.Articles articles={articles} term={term} />
            </div>
          )}
        </SearchResults>
      ) : error || artists.length > 0 || features.length > 0 ? null : (
        <SearchResults.Empty term={term} />
      )}
      <Analytics.SearchView data={{searchTerm: term, searchResults: result}} />
    </div>
  );
}

/**
 * Regular search query and fragments
 * (adjust as needed)
 */
const SEARCH_PRODUCT_FRAGMENT = `#graphql
  fragment SearchProduct on Product {
    __typename
    handle
    id
    publishedAt
    title
    trackingParameters
    vendor
    productType
    tags
    storefrontApproved: metafield(namespace: "custom", key: "storefront_approved") { type value }
    fulfillmentVerified: metafield(namespace: "custom", key: "fulfillment_verified") { type value }
    featuredImage {
      url
      altText
      width
      height
    }
    # A blanket, cushion or mug card shows its room photo (lib/sceneFirst.ts),
    # the product's second image.
    images(first: 4) {
      nodes {
        url
        altText
        width
        height
      }
    }
    priceRange {
      minVariantPrice {
        amount
        currencyCode
      }
    }
    # Released-price sample for guard-safe "From" pricing — mirrors the
    # ClaraProductCard fragment: staged size variants exist in Shopify at
    # full price with availableForSale=false and must never set the floor.
    sizeVariants: variants(first: 10) {
      nodes {
        availableForSale
        price {
          amount
          currencyCode
        }
      }
    }
    selectedOrFirstAvailableVariant(
      selectedOptions: []
      ignoreUnknownOptions: true
      caseInsensitiveMatch: true
    ) {
      id
      image {
        url
        altText
        width
        height
      }
      price {
        amount
        currencyCode
      }
      compareAtPrice {
        amount
        currencyCode
      }
      selectedOptions {
        name
        value
      }
      product {
        handle
        title
      }
    }
  }
` as const;

const SEARCH_PAGE_FRAGMENT = `#graphql
  fragment SearchPage on Page {
     __typename
     handle
    id
    title
    trackingParameters
  }
` as const;

const SEARCH_ARTICLE_FRAGMENT = `#graphql
  fragment SearchArticle on Article {
    __typename
    handle
    id
    title
    trackingParameters
    blog {
      handle
    }
  }
` as const;

const PAGE_INFO_FRAGMENT = `#graphql
  fragment PageInfoFragment on PageInfo {
    hasNextPage
    hasPreviousPage
    startCursor
    endCursor
  }
` as const;

/** Listed products per results page; the Load more step. */
const SEARCH_PAGE_SIZE = 8;
/** Extra whole pages one short page may read on into. */
const SEARCH_FILL_REQUESTS = 4;

// NOTE: https://shopify.dev/docs/api/storefront/latest/queries/search
export const SEARCH_QUERY = `#graphql
  query RegularSearch(
    $country: CountryCode
    $endCursor: String
    $first: Int
    $language: LanguageCode
    $last: Int
    $term: String!
    $startCursor: String
  ) @inContext(country: $country, language: $language) {
    # Articles and pages are not paginated: a fixed page size keeps these
    # valid when the products connection is walked backwards ($last only).
    articles: search(
      query: $term,
      types: [ARTICLE],
      first: 8,
    ) {
      nodes {
        ...on Article {
          ...SearchArticle
        }
      }
    }
    pages: search(
      query: $term,
      types: [PAGE],
      first: 8,
    ) {
      nodes {
        ...on Page {
          ...SearchPage
        }
      }
    }
    products: search(
      after: $endCursor,
      before: $startCursor,
      first: $first,
      last: $last,
      query: $term,
      sortKey: RELEVANCE,
      types: [PRODUCT],
      unavailableProducts: HIDE,
    ) {
      nodes {
        ...on Product {
          ...SearchProduct
        }
      }
      pageInfo {
        ...PageInfoFragment
      }
    }
  }
  ${SEARCH_PRODUCT_FRAGMENT}
  ${SEARCH_PAGE_FRAGMENT}
  ${SEARCH_ARTICLE_FRAGMENT}
  ${PAGE_INFO_FRAGMENT}
` as const;

/** The products connection alone, for filling a short results page. */
const SEARCH_PRODUCTS_QUERY = `#graphql
  query RegularSearchProducts(
    $country: CountryCode
    $endCursor: String
    $first: Int
    $language: LanguageCode
    $last: Int
    $term: String!
    $startCursor: String
  ) @inContext(country: $country, language: $language) {
    products: search(
      after: $endCursor,
      before: $startCursor,
      first: $first,
      last: $last,
      query: $term,
      sortKey: RELEVANCE,
      types: [PRODUCT],
      unavailableProducts: HIDE,
    ) {
      nodes {
        ...on Product {
          ...SearchProduct
        }
      }
      pageInfo {
        ...PageInfoFragment
      }
    }
  }
  ${SEARCH_PRODUCT_FRAGMENT}
  ${PAGE_INFO_FRAGMENT}
` as const;

/**
 * Regular search fetcher
 */
async function regularSearch({
  request,
  context,
}: Pick<
  Route.LoaderArgs,
  'request' | 'context'
>): Promise<RegularSearchReturn> {
  const {storefront} = context;
  const url = new URL(request.url);
  const variables = getPaginationVariables(request, {
    pageBy: SEARCH_PAGE_SIZE,
  });
  const term = getSearchTerm(url);
  const type = 'regular';

  if (!term) return {type, term, result: getEmptyRegularSearchResult()};

  // Search articles, pages, and products for the `q` term
  const {
    errors,
    ...items
  }: {errors?: Array<{message: string}>} & RegularSearchQuery =
    await storefront.query(SEARCH_QUERY, {
      variables: {...variables, term},
    });

  // GraphQL errors arrive beside the data rather than throwing. With no data
  // there is nothing to render, so fail into the loader's fallback; with
  // partial data, render what arrived and say so.
  if (!items.articles?.nodes || !items.pages?.nodes || !items.products?.nodes) {
    // An old or cut-off "Load more" link: its cursor is refused every time,
    // so start from the first page.
    if (url.searchParams.has('cursor') || url.searchParams.has('direction')) {
      url.searchParams.delete('cursor');
      url.searchParams.delete('direction');
      throw redirect(`${url.pathname}${url.search}`);
    }
    throw new Error(
      errors?.length
        ? `Shopify API errors: ${errors.map(({message}) => message).join(', ')}`
        : 'No search data returned from Shopify API',
    );
  }

  if (errors?.length) {
    console.error('Search returned partial results.', errors);
  }

  // Unlisted products are dropped after Shopify pages the results, so a
  // short page reads on into the next whole page (same direction) until it
  // holds a page of listed products or the results end. Whole pages keep
  // the cursors honest: nothing is skipped or shown twice, and Load more
  // only appears while Shopify has more.
  const backward = 'last' in variables;
  let products = items.products.nodes.filter((product) =>
    isListedProduct(product),
  );
  let pageInfo = items.products.pageInfo;
  for (
    let fill = 0;
    products.length < SEARCH_PAGE_SIZE && fill < SEARCH_FILL_REQUESTS;
    fill += 1
  ) {
    const more = backward ? pageInfo.hasPreviousPage : pageInfo.hasNextPage;
    if (!more) break;
    const next = await storefront.query(SEARCH_PRODUCTS_QUERY, {
      variables: backward
        ? {last: SEARCH_PAGE_SIZE, startCursor: pageInfo.startCursor, term}
        : {first: SEARCH_PAGE_SIZE, endCursor: pageInfo.endCursor, term},
    });
    if (!next.products?.nodes) break;
    const listed = next.products.nodes.filter((product) =>
      isListedProduct(product),
    );
    const nextInfo = next.products.pageInfo;
    if (backward) {
      products = [...listed, ...products];
      pageInfo = {
        ...pageInfo,
        hasPreviousPage: nextInfo.hasPreviousPage,
        startCursor: nextInfo.startCursor,
      };
    } else {
      products = [...products, ...listed];
      pageInfo = {
        ...pageInfo,
        endCursor: nextInfo.endCursor,
        hasNextPage: nextInfo.hasNextPage,
      };
    }
  }

  const filteredItems = {
    ...items,
    products: {...items.products, nodes: products, pageInfo},
  };

  const total = Object.values(filteredItems).reduce(
    (acc: number, {nodes}: {nodes: Array<unknown>}) => acc + nodes.length,
    0,
  );

  return {
    type,
    term,
    error: errors?.length ? SEARCH_PARTIAL_MESSAGE : undefined,
    result: {total, items: filteredItems},
  };
}

/**
 * Predictive search query and fragments
 * (adjust as needed)
 */
const PREDICTIVE_SEARCH_ARTICLE_FRAGMENT = `#graphql
  fragment PredictiveArticle on Article {
    __typename
    id
    title
    handle
    blog {
      handle
    }
    image {
      url
      altText
      width
      height
    }
    trackingParameters
  }
` as const;

const PREDICTIVE_SEARCH_COLLECTION_FRAGMENT = `#graphql
  fragment PredictiveCollection on Collection {
    __typename
    id
    title
    handle
    image {
      url
      altText
      width
      height
    }
    trackingParameters
  }
` as const;

const PREDICTIVE_SEARCH_PAGE_FRAGMENT = `#graphql
  fragment PredictivePage on Page {
    __typename
    id
    title
    handle
    trackingParameters
  }
` as const;

const PREDICTIVE_SEARCH_PRODUCT_FRAGMENT = `#graphql
  fragment PredictiveProduct on Product {
    __typename
    id
    title
    handle
    productType
    tags
    storefrontApproved: metafield(namespace: "custom", key: "storefront_approved") { type value }
    fulfillmentVerified: metafield(namespace: "custom", key: "fulfillment_verified") { type value }
    vendor
    trackingParameters
    selectedOrFirstAvailableVariant(
      selectedOptions: []
      ignoreUnknownOptions: true
      caseInsensitiveMatch: true
    ) {
      id
      image {
        url
        altText
        width
        height
      }
      price {
        amount
        currencyCode
      }
    }
  }
` as const;

const PREDICTIVE_SEARCH_QUERY_FRAGMENT = `#graphql
  fragment PredictiveQuery on SearchQuerySuggestion {
    __typename
    text
    styledText
    trackingParameters
  }
` as const;

// NOTE: https://shopify.dev/docs/api/storefront/latest/queries/predictiveSearch
const PREDICTIVE_SEARCH_QUERY = `#graphql
  query PredictiveSearch(
    $country: CountryCode
    $language: LanguageCode
    $limit: Int!
    $limitScope: PredictiveSearchLimitScope!
    $term: String!
    $types: [PredictiveSearchType!]
  ) @inContext(country: $country, language: $language) {
    predictiveSearch(
      limit: $limit,
      limitScope: $limitScope,
      query: $term,
      types: $types,
    ) {
      articles {
        ...PredictiveArticle
      }
      collections {
        ...PredictiveCollection
      }
      pages {
        ...PredictivePage
      }
      products {
        ...PredictiveProduct
      }
      queries {
        ...PredictiveQuery
      }
    }
  }
  ${PREDICTIVE_SEARCH_ARTICLE_FRAGMENT}
  ${PREDICTIVE_SEARCH_COLLECTION_FRAGMENT}
  ${PREDICTIVE_SEARCH_PAGE_FRAGMENT}
  ${PREDICTIVE_SEARCH_PRODUCT_FRAGMENT}
  ${PREDICTIVE_SEARCH_QUERY_FRAGMENT}
` as const;

/**
 * Predictive search fetcher
 */
async function predictiveSearch({
  request,
  context,
}: Pick<
  Route.ActionArgs,
  'request' | 'context'
>): Promise<PredictiveSearchReturn> {
  const {storefront} = context;
  const url = new URL(request.url);
  const term = getSearchTerm(url);
  const limit = Math.min(
    Math.max(Number(url.searchParams.get('limit')) || 10, 1),
    20,
  );
  const type = 'predictive';

  if (!term) return {type, term, result: getEmptyPredictiveSearchResult()};

  // Predictively search articles, collections, pages, products, and queries (suggestions)
  const {
    predictiveSearch: items,
    errors,
  }: PredictiveSearchQuery & {errors?: Array<{message: string}>} =
    await storefront.query(PREDICTIVE_SEARCH_QUERY, {
      variables: {
        // customize search options as needed
        limit,
        limitScope: 'EACH',
        term,
      },
    });

  if (errors) {
    throw new Error(
      `Shopify API errors: ${errors.map(({message}: {message: string}) => message).join(', ')}`,
    );
  }

  if (!items) {
    throw new Error('No predictive search data returned from Shopify API');
  }

  const filteredItems = {
    ...items,
    collections: filterDemoCollections(items.collections),
    products: items.products.filter((product) => isListedProduct(product)),
  };

  const total = Object.values(filteredItems).reduce(
    (acc: number, item: Array<unknown>) => acc + item.length,
    0,
  );

  return {type, term, result: {items: filteredItems, total}};
}
