import type {LlmsPricesQuery} from 'storefrontapi.generated';
import type {Route} from './+types/[llms.txt]';
import {blackFridayNow} from '~/lib/blackFriday';
import {isOffThemeCollectionHandle} from '~/lib/catalogFilters';
import {loadClothingProducts} from '~/lib/clothing.server';
import {buildLlmsTxt, clothingSummary} from '~/lib/llmsTxt';

/**
 * /llms.txt, built per request from the released catalogs (app/lib/llmsTxt.ts)
 * so it cannot go stale. Clothing comes from the listed Shopify products; a
 * failed read falls back to a generic clothing line rather than an error,
 * and a failed price read to the catalog's prices.
 * The seasonal section follows the request time (or a `?today=` preview).
 */
export async function loader({context, request}: Route.LoaderArgs) {
  const [clothing, livePrices] = await Promise.all([
    loadClothingProducts(context.storefront)
      .then((products) => clothingSummary(products, isOffThemeCollectionHandle))
      .catch(() => null),
    loadLivePrices(context.storefront).catch(() => undefined),
  ]);

  const now = blackFridayNow(request);
  return new Response(buildLlmsTxt({clothing, livePrices, now}), {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': `public, max-age=${60 * 60}`,
    },
  });
}

/** Today's lowest EUR price of every product, by handle. */
async function loadLivePrices(
  storefront: Route.LoaderArgs['context']['storefront'],
) {
  const prices = new Map<string, string>();
  let after: string | null = null;
  // Four pages hold 1,000 products; the shop has about 250.
  for (let page = 0; page < 4; page += 1) {
    const {products}: LlmsPricesQuery = await storefront.query(PRICES_QUERY, {
      cache: storefront.CacheLong(),
      variables: {after, country: 'CY', language: 'EN'},
    });
    for (const {handle, priceRange} of products.nodes) {
      const {amount, currencyCode} = priceRange.minVariantPrice;
      if (currencyCode === 'EUR') {
        prices.set(handle, Number(amount).toFixed(2));
      }
    }
    if (!products.pageInfo.hasNextPage) break;
    after = products.pageInfo.endCursor ?? null;
  }
  return prices;
}

const PRICES_QUERY = `#graphql
  query LlmsPrices($after: String, $country: CountryCode, $language: LanguageCode)
  @inContext(country: $country, language: $language) {
    products(first: 250, after: $after) {
      nodes {
        handle
        priceRange {
          minVariantPrice {
            amount
            currencyCode
          }
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
` as const;
