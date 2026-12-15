import type {Storefront} from '@shopify/hydrogen';
import {filterDemoProducts} from './catalogFilters.ts';
import {
  HOME_SET_DISCOUNT,
  homeSetPurchase,
  type HomeSetData,
  type HomeSetImage,
  type HomeSetVariant,
} from './homeSetPricing.ts';
import {
  HOME_SET_FAMILIES,
  HOME_SET_PIECE_LABELS,
  homeSetPath,
  listHomeSets,
  type HomeSet,
} from './homeSets.ts';
import {sceneFirstImage} from './sceneFirst.ts';

type QueryProduct = {
  id: string;
  handle: string;
  title: string;
  vendor: string;
  productType: string;
  tags: string[];
  images: {nodes: HomeSetImage[]};
  variants: {nodes: HomeSetVariant[]};
};

function toSetData(
  set: HomeSet,
  byHandle: ReadonlyMap<string, QueryProduct>,
): HomeSetData | null {
  const products = set.handles.map((handle) => byHandle.get(handle));
  if (products.some((product) => !product)) return null;
  // The catalog allowlist: a piece Shopify still publishes but the shop no
  // longer sells keeps the whole set off the page.
  const listed = filterDemoProducts(products as QueryProduct[]);
  if (listed.length !== set.handles.length) return null;
  const data: HomeSetData = {
    name: set.name,
    artistName: set.artistName,
    path: homeSetPath(set),
    members: (products as QueryProduct[]).map((product, index) => ({
      id: product.id,
      handle: product.handle,
      title: product.title,
      vendor: product.vendor,
      productType: product.productType,
      image:
        sceneFirstImage(product.productType, product.images.nodes) ??
        product.images.nodes[0] ??
        null,
      variants: product.variants.nodes,
      piece: HOME_SET_PIECE_LABELS[HOME_SET_FAMILIES[index]],
    })),
  };
  // Every piece must be buyable by this buyer, in one currency.
  return homeSetPurchase(data.members) ? data : null;
}

/**
 * The set a product page offers, read in the buyer's market. Null when the
 * product is in no set, when a piece is missing, unlisted or not buyable
 * here, or when the read fails: the page never depends on the block.
 */
export async function loadHomeSet(
  storefront: Storefront,
  set: HomeSet | null,
): Promise<HomeSetData | null> {
  if (!set) return null;
  try {
    const data = await storefront.query(HOME_SET_QUERY, {
      variables: {h1: set.handles[0], h2: set.handles[1], h3: set.handles[2]},
      cache: storefront.CacheShort(),
    });
    const nodes = [data.p1, data.p2, data.p3].filter(
      Boolean,
    ) as QueryProduct[];
    return toSetData(set, new Map(nodes.map((node) => [node.handle, node])));
  } catch {
    return null;
  }
}

/**
 * Every set the buyer can buy, in catalog order, for the Sets page: one
 * read per product type of the discount (each type has fewer than 60
 * products on sale; a test pins that).
 */
export async function loadHomeSets(
  storefront: Storefront,
): Promise<HomeSetData[]> {
  const pages = await Promise.all(
    HOME_SET_DISCOUNT.productTypes.map((productType) =>
      storefront.query(HOME_SET_TYPE_QUERY, {
        variables: {query: `product_type:${productType}`},
        cache: storefront.CacheShort(),
      }),
    ),
  );
  const byHandle = new Map<string, QueryProduct>();
  for (const page of pages) {
    for (const node of page.products.nodes as QueryProduct[]) {
      byHandle.set(node.handle, node);
    }
  }
  return listHomeSets().flatMap((set) => toSetData(set, byHandle) ?? []);
}

/** The most products of one type a Sets page read returns. */
export const HOME_SET_TYPE_PAGE = 60;

const HOME_SET_PRODUCT_FRAGMENT = `#graphql
  fragment HomeSetProduct on Product {
    id
    handle
    title
    vendor
    productType
    tags
    images(first: 4) {
      nodes {
        url
        altText
        width
        height
      }
    }
    variants(first: 10) {
      nodes {
        id
        title
        availableForSale
        price {
          amount
          currencyCode
        }
        selectedOptions {
          name
          value
        }
      }
    }
  }
` as const;

const HOME_SET_QUERY = `#graphql
  query HomeSetProducts(
    $country: CountryCode
    $h1: String!
    $h2: String!
    $h3: String!
    $language: LanguageCode
  ) @inContext(country: $country, language: $language) {
    p1: product(handle: $h1) {
      ...HomeSetProduct
    }
    p2: product(handle: $h2) {
      ...HomeSetProduct
    }
    p3: product(handle: $h3) {
      ...HomeSetProduct
    }
  }
  ${HOME_SET_PRODUCT_FRAGMENT}
` as const;

const HOME_SET_TYPE_QUERY = `#graphql
  query HomeSetTypeProducts(
    $country: CountryCode
    $language: LanguageCode
    $query: String!
  ) @inContext(country: $country, language: $language) {
    products(first: 60, query: $query) {
      nodes {
        ...HomeSetProduct
      }
    }
  }
  ${HOME_SET_PRODUCT_FRAGMENT}
` as const;
