import {sceneFirstImage} from './sceneFirst.ts';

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

// Only reviewed categories have a search landing page. Other facets and
// newly launched types stay out of the sitemap until they have their own copy.
const CATEGORY_COPY = new Map<string, {title: string; description: string}>([
  [
    'Art Prints',
    {
      title: 'Fine Art Prints & Abstract Wall Art',
      description:
        'Explore Japanese landscapes by Hokusai and Hiroshige alongside original abstract prints, from quiet neutrals to botanical forms.',
    },
  ],
  [
    'Framed Art',
    {
      title: 'Framed Japanese Art Prints',
      description:
        'Find framed prints by Hokusai and Hiroshige, from The Great Wave off Kanagawa to evening rain in Edo. Choose a Japanese landscape for your wall.',
    },
  ],
  [
    'Canvas Art',
    {
      title: 'Stretched Canvas Art Prints',
      description:
        'Discover Japanese woodblock prints on stretched canvas and abstract designs by Clara Mendes. Browse coastal scenes and mountain views.',
    },
  ],
  [
    'Phone Cases',
    {
      title: 'Tough Phone Cases with Japanese Art',
      description:
        'Carry a detail from The Great Wave or a bridge in the rain by Hiroshige. Browse tough phone cases and choose your design and phone model.',
    },
  ],
  [
    'Mugs',
    {
      title: 'Ceramic Art Mugs by Monet, Van Gogh & More',
      description:
        'Find a ceramic mug for coffee or tea, from Monet’s Water Lilies and Van Gogh’s Irises to the birds and berries of William Morris’s Strawberry Thief.',
    },
  ],
  [
    'Cushions',
    {
      title: 'Art Cushions & Decorative Cushion Covers',
      description:
        'Bring a William Morris pattern or a detail from Monet’s Water Lilies to your sofa. Choose a cushion cover on its own or add the insert.',
    },
  ],
  [
    'Blankets',
    {
      title: 'Art Throw Blankets for Sofas & Beds',
      description:
        'Browse throw blankets featuring Van Gogh’s Sunflowers, Japanese landscapes and William Morris patterns. Find a design for your sofa or bed.',
    },
  ],
  [
    'Socks',
    {
      title: 'Art Socks with Famous Paintings & Patterns',
      description:
        'Explore art socks with details from Hokusai’s Great Wave, Mondrian’s geometric compositions, Van Gogh’s Irises and William Morris’s Strawberry Thief.',
    },
  ],
  [
    'Jigsaw Puzzles',
    {
      title: '1,000-Piece Fine Art Jigsaw Puzzles',
      description:
        'Piece together Van Gogh’s Irises, Hokusai’s Great Wave or a William Morris pattern. Explore 1,000-piece art jigsaw puzzles for adults.',
    },
  ],
  [
    'Plant Pots',
    {
      title: 'Ceramic Plant Pots with Botanical Art',
      description:
        'Choose a ceramic pot for a small houseplant. Discover blue ferns by Anna Atkins, wisteria by Kamisaka Sekka and the soft colours of Pastel Forms.',
    },
  ],
]);

/** Use the same query spelling as the shop links, including + for spaces. */
export function categoryPath(type: string | null, released: readonly string[]) {
  if (!type || !released.includes(type) || !CATEGORY_COPY.has(type)) return null;
  return `/collections/all?${new URLSearchParams({type})}`;
}

export function categoryPaths(released: readonly string[]) {
  return released.flatMap((type) => {
    const path = categoryPath(type, released);
    return path ? [path] : [];
  });
}

/**
 * The heading, document title and meta description for a one-type listing.
 * The heading is the type's own label (the one its chip shows); the title
 * gets " | Clara Mendes" from buildSeoMeta.
 */
export function singleTypeListingCopy(productType: string) {
  const copy = CATEGORY_COPY.get(productType);
  if (copy) return {heading: productType, ...copy};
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

/** A category link should show a product from the category being shared. */
export function categoryShareImage(
  type: string | null,
  products: readonly {
    featuredImage?: {url: string} | null;
    images?: {nodes: {url: string}[]} | null;
  }[],
) {
  if (!type) return null;
  for (const product of products) {
    const images = product.images?.nodes ?? [];
    const image =
      sceneFirstImage(type, images) ?? product.featuredImage ?? images[0];
    if (image?.url) return image.url;
  }
  return null;
}
