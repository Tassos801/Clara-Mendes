// Relative imports keep this module loadable by the plain-Node test runner.
import {
  ART_PRODUCT_CATALOG,
  FAMILY_SPECS,
  isArtProductOnSale,
  type ArtProductCatalog,
} from './artProductCatalog.ts';

/**
 * Storefront `products(query:)` clause for every plant pot: the four Pastel
 * Forms pots and the museum-art pots share Shopify's "Plant Pots" type.
 * Handle is not a supported search field, so the page selects by type and
 * keeps only the museum handles below.
 */
export const PLANT_POTS_QUERY = `product_type:"${FAMILY_SPECS['plant-pot'].productType}"`;

/** The museum-art pots on sale, as handles in catalogue order. */
export function museumPotHandles(
  catalog: ArtProductCatalog = ART_PRODUCT_CATALOG,
): string[] {
  return catalog.products
    .filter(
      (product) =>
        product.family === 'plant-pot' && isArtProductOnSale(product, catalog),
    )
    .map((product) => product.handle);
}

/**
 * The museum pots among Storefront products, in catalogue order. A pot that
 * Shopify did not return (a Draft, or unpublished from this channel) is
 * left out, and so is anything that is not a released museum pot.
 */
export function museumPotsInOrder<T extends {handle: string}>(
  products: readonly T[],
  handles: readonly string[] = museumPotHandles(),
): T[] {
  const byHandle = new Map(
    products.map((product) => [product.handle, product]),
  );
  return handles.flatMap((handle) => byHandle.get(handle) ?? []);
}
