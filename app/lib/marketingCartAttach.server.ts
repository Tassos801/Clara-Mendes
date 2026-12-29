import {
  hasMarketingCartAttributes,
  marketingAttributionToCartAttributes,
  type CartAttributeInput,
} from './marketingAttribution.ts';

type CartAttribute = {key?: string | null; value?: string | null};

type CartAttachClient = {
  get: () => Promise<{attributes?: CartAttribute[]; id?: string} | null>;
  updateAttributes: (
    attributes: CartAttributeInput[],
  ) => Promise<{errors?: unknown; userErrors?: unknown[]}>;
};

/**
 * Writes the campaign on a cart that was filled before the visitor accepted.
 * The cart's other attributes go back exactly as they were, and a cart that
 * already carries a campaign is left alone.
 */
export async function attachMarketingCartAttributes({
  cart,
  value,
}: {
  cart: CartAttachClient;
  value: FormDataEntryValue | null;
}) {
  const attribution = marketingAttributionToCartAttributes(value);
  if (attribution.length === 0) return {ok: false, status: 400};

  const current = await cart.get();
  if (!current?.id) return {ok: false, status: 409};
  if (hasMarketingCartAttributes(current.attributes)) {
    return {ok: true, status: 200};
  }

  const kept = (current.attributes ?? []).filter(
    (attribute): attribute is CartAttributeInput =>
      typeof attribute.key === 'string' && typeof attribute.value === 'string',
  );
  const result = await cart.updateAttributes([
    ...kept.map(({key, value: own}) => ({key, value: own})),
    ...attribution,
  ]);
  const errors = result?.errors;
  const failed =
    Boolean(result?.userErrors?.length) ||
    (Array.isArray(errors) ? errors.length > 0 : Boolean(errors));
  return failed ? {ok: false, status: 422} : {ok: true, status: 200};
}
