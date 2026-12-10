/**
 * The shop listing opened on exactly one product type and nothing else
 * (`/collections/all?type=Blankets`, with any sort): the page names that
 * type, and on a phone it drops the photo hero so the first row of products
 * shows on the first screen. Any other filter, a capsule, or no type at all
 * keeps the full shop page as it was.
 */
type FacetSelectionLike = {
  available: boolean;
  priceMin: number | null | undefined;
  priceMax: number | null | undefined;
  productTypes: readonly string[];
  vendors: readonly string[];
};

/** The one product type the listing is filtered to, or null. */
export function singleTypeFilter(
  selection: FacetSelectionLike,
  {capsule = null}: {capsule?: string | null} = {},
): string | null {
  if (capsule) return null;
  if (selection.productTypes.length !== 1) return null;
  if (selection.available || selection.vendors.length > 0) return null;
  if (selection.priceMin != null || selection.priceMax != null) return null;
  return selection.productTypes[0] || null;
}

/**
 * The heading, document title and meta description for a one-type listing.
 * The heading is the type's own label (the one its chip shows); the title
 * gets " | Clara Mendes" from buildSeoMeta.
 */
export function singleTypeListingCopy(productType: string) {
  return {
    heading: productType,
    title: productType,
    description: `Shop ${productType.toLowerCase()} at Clara Mendes: art on things worth living with, every design in one place.`,
  };
}

/** "41 products", for the small line under a one-type heading. */
export function productCountLine(count: number) {
  return `${count} ${count === 1 ? 'product' : 'products'}`;
}
