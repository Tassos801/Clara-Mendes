// Relative imports keep this module loadable by the plain-Node test runner,
// which cannot resolve the Vite "~" alias.
import {deliversTo} from './markets.ts';

/**
 * A country we can name but not send to (the UK) is in no Shopify market,
 * and Shopify then answers its buyers as it answers Cyprus: on 2026-12-22
 * it called all 255 products available for sale in the UK. So every page
 * offered "Add to cart" for an order checkout refuses. Turning the flags off
 * where the answers arrive lets each page treat the item like any other that
 * doesn't ship to its buyer (deliveryReach.ts), new pages included.
 */

type Variables = Record<string, unknown>;
type Query = (
  document: string,
  options?: {variables?: Variables},
) => Promise<unknown>;

/**
 * A copy of a Storefront answer in which nothing is for sale. What was on
 * sale carries `outOfReach`, as an item outside the buyer's shipping profile
 * does, so it reads "Doesn't ship to …" and not "Sold out".
 */
export function withdrawOffers<T>(answer: T): T {
  if (Array.isArray(answer)) return answer.map(withdrawOffers) as T;
  if (!isPlainObject(answer)) return answer;
  const copy = Object.fromEntries(
    Object.entries(answer).map(([key, value]) => [key, withdrawOffers(value)]),
  );
  return (
    answer.availableForSale === true
      ? {...copy, availableForSale: false, outOfReach: true}
      : copy
  ) as T;
}

/**
 * Applied once per request, where the Storefront client is made
 * (context.ts). Two kinds of read keep Shopify's own answer: one that asks
 * for a country we do deliver to (the product feeds, the Cyprus re-reads),
 * and the cart, whose items can still go to an address abroad at checkout
 * and which says itself that we don't deliver to the buyer's country.
 */
export function withdrawOffersWhereUndeliverable(storefront: {
  i18n: {country: string};
  query: unknown;
}): void {
  if (deliversTo(storefront.i18n.country)) return;
  const query = storefront.query as Query;
  const guarded: Query = async (document, options) => {
    const answer = await query(document, options);
    const variables = options?.variables ?? {};
    return 'cartId' in variables || deliversTo(variables.country)
      ? answer
      : withdrawOffers(answer);
  };
  storefront.query = guarded;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}
