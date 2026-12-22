/**
 * Faceted catalog filtering shared by /collections/all and
 * /collections/$handle. Selections live in the URL so filtered views are
 * shareable and pagination-safe:
 *
 *   ?available=1&min=10&max=120&type=Ceramics&type=Lighting&vendor=Studio+X
 */
import {nothingBuyable, type ReachProduct} from './deliveryReach.ts';

export type CatalogFacetSelection = {
  available: boolean;
  priceMin: number | null;
  priceMax: number | null;
  productTypes: string[];
  vendors: string[];
};

export type FacetOption = {
  count?: number;
  label: string;
};

export type CatalogFacetOptions = {
  productTypes: FacetOption[];
  vendors: FacetOption[];
};

export const EMPTY_FACET_OPTIONS: CatalogFacetOptions = {
  productTypes: [],
  vendors: [],
};

function parsePrice(value: string | null): number | null {
  if (value == null || value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export function parseFacetSelection(
  searchParams: URLSearchParams,
): CatalogFacetSelection {
  return {
    available: searchParams.get('available') === '1',
    priceMin: parsePrice(searchParams.get('min')),
    priceMax: parsePrice(searchParams.get('max')),
    productTypes: searchParams.getAll('type').filter(Boolean),
    vendors: searchParams.getAll('vendor').filter(Boolean),
  };
}

export function normalizeSingleProductTypeSearch(
  searchParams: URLSearchParams,
  supportedProductTypes: readonly string[],
): URLSearchParams | null {
  const selected = searchParams.getAll('type').filter(Boolean);
  const isSupported = selected.every((productType) =>
    supportedProductTypes.includes(productType),
  );

  if (selected.length <= 1 && isSupported) return null;

  const next = new URLSearchParams(searchParams);
  next.delete('cursor');
  next.delete('direction');
  next.delete('type');
  return next;
}

export function countActiveFacets(selection: CatalogFacetSelection): number {
  return (
    (selection.available ? 1 : 0) +
    (selection.priceMin != null || selection.priceMax != null ? 1 : 0) +
    selection.productTypes.length +
    selection.vendors.length
  );
}

type PricedNodes = {
  nodes?: ReadonlyArray<{
    availableForSale?: boolean | null;
    outOfReach?: boolean;
    price?: {amount: string} | null;
  } | null> | null;
} | null;

export type FacetProduct = Omit<ReachProduct, 'sizeVariants'> & {
  priceRange?: {minVariantPrice?: {amount: string} | null} | null;
  sizeVariants?: PricedNodes;
};

/** The buyer's currency, as the first card's price names it. */
export function listingCurrency(
  products: ReadonlyArray<{
    priceRange?: {minVariantPrice?: {currencyCode: string} | null} | null;
  }>,
): string | null {
  return products[0]?.priceRange?.minVariantPrice?.currencyCode ?? null;
}

/** Price or availability is chosen, so listing cards are judged here. */
export function hasCardFacets(selection: CatalogFacetSelection): boolean {
  return (
    selection.available ||
    selection.priceMin != null ||
    selection.priceMax != null
  );
}

/**
 * Whether a card belongs in the chosen price range and availability, read
 * from the prices the card itself shows. Shopify's own filters cannot do
 * this: they compare dollars with the euro price, do nothing at all on a US
 * buyer's collection, match sizes that are not on sale yet, and count a
 * product that doesn't ship to the buyer as in stock.
 */
export function matchesCardFacets(
  product: FacetProduct,
  selection: CatalogFacetSelection,
): boolean {
  if (selection.available && nothingBuyable(product)) return false;
  if (selection.priceMin == null && selection.priceMax == null) return true;

  const sizes = product.sizeVariants?.nodes ?? [];
  const pricesOf = (flag: 'availableForSale' | 'outOfReach') =>
    sizes.flatMap((variant) =>
      variant?.[flag] === true && variant.price ? [variant.price] : [],
    );
  const onSale = pricesOf('availableForSale');
  const buyable = onSale.length ? onSale : pricesOf('outOfReach');
  // With nothing to buy the card falls back to the product's lowest price.
  const shown = buyable.length
    ? buyable
    : [product.priceRange?.minVariantPrice];
  return shown.some((price) => {
    const amount = Number(price?.amount ?? NaN);
    return (
      amount >= (selection.priceMin ?? 0) &&
      amount <= (selection.priceMax ?? Infinity)
    );
  });
}

/**
 * Maps the selection to `collection.products(filters:)` inputs. Filters with
 * the same key are OR'd by Shopify; different keys are AND'd. Price and
 * availability are applied to the loaded cards (`matchesCardFacets`).
 */
export function buildCollectionProductFilters(
  selection: CatalogFacetSelection,
): Array<Record<string, unknown>> {
  const filters: Array<Record<string, unknown>> = [];

  for (const productType of selection.productTypes) {
    filters.push({productType});
  }

  for (const vendor of selection.vendors) {
    filters.push({productVendor: vendor});
  }

  return filters;
}

function quoteSearchValue(value: string): string {
  return `"${value.replace(/[\\"]/g, (char) => `\\${char}`)}"`;
}

/**
 * Maps the selection to the `products(query:)` search syntax used on
 * /collections/all, where the root connection has no `filters` argument.
 * Price and availability are applied to the loaded cards
 * (`matchesCardFacets`).
 */
export function buildProductsSearchQuery(
  selection: CatalogFacetSelection,
): string | undefined {
  const parts: string[] = [];

  if (selection.productTypes.length > 0) {
    parts.push(
      `(${selection.productTypes
        .map((type) => `product_type:${quoteSearchValue(type)}`)
        .join(' OR ')})`,
    );
  }
  if (selection.vendors.length > 0) {
    parts.push(
      `(${selection.vendors
        .map((vendor) => `vendor:${quoteSearchValue(vendor)}`)
        .join(' OR ')})`,
    );
  }

  return parts.length > 0 ? parts.join(' ') : undefined;
}

export type StorefrontFilterFacet = {
  id: string;
  label: string;
  values: Array<{count: number; label: string}>;
};

/**
 * Extracts product-type and vendor facet options from the `filters` field
 * returned on a collection's products connection. Facets appear only when
 * the corresponding filter is enabled in the Search & Discovery app.
 */
export function extractFacetOptions(
  facets: StorefrontFilterFacet[] | null | undefined,
): CatalogFacetOptions {
  const toOptions = (facet?: StorefrontFilterFacet): FacetOption[] =>
    (facet?.values ?? [])
      .filter((value) => Boolean(value.label))
      .map((value) => ({count: value.count, label: value.label}));

  return {
    productTypes: toOptions(
      facets?.find((facet) => facet.id.endsWith('product_type')),
    ),
    vendors: toOptions(facets?.find((facet) => facet.id.endsWith('vendor'))),
  };
}
