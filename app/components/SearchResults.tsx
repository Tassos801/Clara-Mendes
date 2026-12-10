import {Link} from 'react-router';
import {Image, Pagination} from '@shopify/hydrogen';
import {
  deriveCardPricing,
  formatCardPriceLabel,
} from '~/lib/productCardPricing';
import {urlWithTrackingParams, type RegularSearchReturn} from '~/lib/search';
import {curatedDisplayTitle, curatedImages} from '~/lib/curatedProducts';
import {sceneFirstImage} from '~/lib/sceneFirst';
import {storefrontImageLoader} from '~/lib/imageLoader';

type SearchItems = RegularSearchReturn['result']['items'];
type PartialSearchResult<ItemType extends keyof SearchItems> = Pick<
  SearchItems,
  ItemType
> &
  Pick<RegularSearchReturn, 'term'>;

type SearchResultsProps = RegularSearchReturn & {
  children: (args: SearchItems & {term: string}) => React.ReactNode;
};

export function SearchResults({
  term,
  result,
  children,
}: Omit<SearchResultsProps, 'error' | 'type'>) {
  if (!result?.total) {
    return null;
  }

  return children({...result.items, term});
}

SearchResults.Articles = SearchResultsArticles;
SearchResults.Pages = SearchResultsPages;
SearchResults.Products = SearchResultsProducts;
SearchResults.Empty = SearchResultsEmpty;

function SearchResultsArticles({
  term,
  articles,
}: PartialSearchResult<'articles'>) {
  if (!articles?.nodes.length) {
    return null;
  }

  return (
    <section className="search-result" aria-labelledby="search-articles">
      <div className="section-heading-row">
        <div>
          <p className="eyebrow">Journal</p>
          <h2 id="search-articles">Articles</h2>
        </div>
      </div>
      <div className="search-link-rows">
        {articles?.nodes?.map((article) => {
          const articleUrl = urlWithTrackingParams({
            baseUrl: article.blog?.handle
              ? `/blogs/${article.blog.handle}/${article.handle}`
              : `/blogs/${article.handle}`,
            trackingParams: article.trackingParameters,
            term,
          });

          return (
            <Link
              className="search-link-row"
              key={article.id}
              prefetch="intent"
              to={articleUrl}
            >
              <span>{article.title}</span>
              <span aria-hidden="true">→</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function SearchResultsPages({term, pages}: PartialSearchResult<'pages'>) {
  if (!pages?.nodes.length) {
    return null;
  }

  return (
    <section className="search-result" aria-labelledby="search-pages">
      <div className="section-heading-row">
        <div>
          <p className="eyebrow">Information</p>
          <h2 id="search-pages">Pages</h2>
        </div>
      </div>
      <div className="search-link-rows">
        {pages?.nodes?.map((page) => {
          const pageUrl = urlWithTrackingParams({
            baseUrl: `/pages/${page.handle}`,
            trackingParams: page.trackingParameters,
            term,
          });

          return (
            <Link
              className="search-link-row"
              key={page.id}
              prefetch="intent"
              to={pageUrl}
            >
              <span>{page.title}</span>
              <span aria-hidden="true">→</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function SearchResultsProducts({
  term,
  products,
}: PartialSearchResult<'products'>) {
  if (!products?.nodes.length) {
    return null;
  }

  return (
    <section className="search-result" aria-labelledby="search-products">
      <div className="section-heading-row">
        <div>
          <p className="eyebrow">Results for &ldquo;{term}&rdquo;</p>
          <h2 id="search-products">Pieces</h2>
        </div>
      </div>
      <Pagination connection={products}>
        {({nodes, isLoading, NextLink, PreviousLink}) => (
          <>
            <div className="search-pagination search-pagination--top">
              <PreviousLink className="secondary-button">
                {isLoading ? 'Loading…' : 'Load previous'}
              </PreviousLink>
            </div>
            <div className="search-product-grid">
              {nodes.map((product) => {
                const productUrl = urlWithTrackingParams({
                  baseUrl: `/products/${product.handle}`,
                  trackingParams: product.trackingParameters,
                  term,
                });

                const priceLabel = formatCardPriceLabel(
                  deriveCardPricing(product),
                );
                // The featured image is the artwork itself; a print
                // variant's image is a room scene where it is a speck.
                // Blankets, cushions and mugs lead with their room photo
                // (lib/sceneFirst.ts).
                const image =
                  curatedImages(product.handle)[0] ??
                  sceneFirstImage(
                    product.productType,
                    product.images?.nodes ?? [],
                  ) ??
                  product?.featuredImage ??
                  product?.selectedOrFirstAvailableVariant?.image;
                const title = curatedDisplayTitle(product);

                return (
                  <Link
                    className="search-product-card"
                    key={product.id}
                    prefetch="intent"
                    to={productUrl}
                  >
                    <span className="search-product-media">
                      {image ? (
                        <Image
                          data={image}
                          alt={title}
                          aspectRatio="1/1"
                          loader={storefrontImageLoader}
                          sizes="(min-width: 720px) 240px, 44vw"
                        />
                      ) : null}
                    </span>
                    <span className="search-product-title">{title}</span>
                    {priceLabel ? (
                      <span className="search-product-price">{priceLabel}</span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
            <div className="search-pagination">
              <NextLink className="secondary-button">
                {isLoading ? 'Loading…' : 'Load more'}
              </NextLink>
            </div>
          </>
        )}
      </Pagination>
    </section>
  );
}

function SearchResultsEmpty({term}: {term?: string}) {
  return (
    <section className="empty-state compact search-empty">
      <p className="eyebrow">Search</p>
      <h2>
        {term
          ? `Nothing in the shop for “${term}” yet.`
          : 'What are you looking for?'}
      </h2>
      <p>Try an artwork, an artist or a kind of piece:</p>
      <ul className="search-empty-links">
        {SEARCH_SUGGESTIONS.map((suggestion) => (
          <li key={suggestion.to}>
            <Link prefetch="intent" to={suggestion.to}>
              {suggestion.label}
            </Link>
          </li>
        ))}
      </ul>
      <Link className="primary-button" to="/collections/all">
        Browse the shop
      </Link>
    </section>
  );
}

/** Each opens a page with pieces on it, so an empty search never dead-ends. */
const SEARCH_SUGGESTIONS = [
  {label: 'The Great Wave', to: '/search?q=Great+Wave'},
  {label: 'Artists', to: '/artists'},
  {label: 'Blankets', to: '/collections/all?type=Blankets'},
  {label: 'Phone cases', to: '/collections/all?type=Phone+Cases'},
  {label: 'Plant pots', to: '/collections/all?type=Plant+Pots'},
  {label: 'Book nooks', to: '/search?q=book+nook'},
  {label: 'Gifts', to: '/gifts'},
] as const;
