/**
 * What Shopify answers when the `cart` cookie names a cart that no longer
 * exists: the order was paid, or the cart expired. The checkout runs on its
 * own subdomain and cannot clear our cookie, so this is every buyer's first
 * change after an order. Measured on the live shop: `cartLinesAdd` reports
 * "The specified cart does not exist." on `cartId`, sometimes with a new cart
 * that does hold the line, sometimes with none.
 *
 * Framework-free (relative imports only) so the Node test runner can cover it.
 */
import type {CartLineInput} from '@shopify/hydrogen/storefront-api-types';

type CartUserErrorLike = {field?: string[] | null};

type CartResultLike = {
  userErrors?: CartUserErrorLike[] | null;
};

export function isMissingCartResult(
  result: CartResultLike | null | undefined,
): boolean {
  return (result?.userErrors ?? []).some((error) =>
    error?.field?.includes('cartId'),
  );
}

/**
 * The result of a cart change, or of `create` when the cart was gone. A cart
 * Shopify may have opened by itself is ignored: `create` goes through the
 * Hydrogen handler, which adds the buyer's identity.
 */
export async function recreateMissingCart<Result extends CartResultLike>(
  result: Result,
  create: () => Promise<Result>,
): Promise<Result> {
  return isMissingCartResult(result) ? create() : result;
}

/**
 * Only the fields `cartCreate` accepts. Hydrogen's `addLines` drops the
 * optimistic `selectedVariant` itself; its `create` sends lines as given, and
 * Shopify refuses the unknown field.
 */
export function cartCreateLines(lines: CartLineInput[]): CartLineInput[] {
  return lines.map(
    ({attributes, merchandiseId, parent, quantity, sellingPlanId}) => ({
      attributes,
      merchandiseId,
      parent,
      quantity,
      sellingPlanId,
    }),
  );
}
