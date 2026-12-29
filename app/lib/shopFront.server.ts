// Relative imports keep this module loadable by the plain-Node test runner.
import {artistFeature} from './artistShops.ts';
import {listShopCapsules, shopCapsulePath} from './capsules.ts';
import {PERSONALISED_RELEASE_FLAGS, SKY_PRODUCT_HANDLE} from './catalogFilters.ts';
import {christmasPicturesSeason} from './christmasDelivery.ts';
import {deliveringTo} from './deliveryCountry.ts';
import {nothingBuyable, type ReachProduct} from './deliveryReach.ts';
import {HOME_SET_ANCHOR, homeSetPrice} from './homeSetPricing.ts';
import {HOME_SET_FAMILIES, HOME_SET_PIECE_LABELS, listHomeSets} from './homeSets.ts';
import {rotateByLine} from './listingLines.ts';
import {pageHeadTile} from './pageHeads.ts';
import {deriveCardPricing, formatCardPrice} from './productCardPricing.ts';
import {sceneFirstImage} from './sceneFirst.ts';
import {
  SHOP_PLACES,
  shopCategory,
  type PlacePicture,
  type ShopArtist,
  type PlaceShelf,
  type ShopCollection,
  type ShopFront,
  type ShopPlaceKey,
  type ShopSetOffer,
} from './shopPlaces.ts';
import {shopRoom} from './shopRoom.ts';

type Money = {amount: string; currencyCode: string};
type Picture = {
  url: string;
  altText?: string | null;
  width?: number | null;
  height?: number | null;
};

export type ShopFrontProduct = Omit<ReachProduct, 'sizeVariants' | 'variants'> & {
  handle: string;
  title: string;
  productType?: string | null;
  tags?: string[] | null;
  featuredImage?: Picture | null;
  images?: {nodes: Picture[]} | null;
  priceRange?: {minVariantPrice?: Money | null} | null;
  sizeVariants?: {
    nodes: Array<{availableForSale?: boolean; price?: Money | null}>;
  } | null;
};

/** Cards on one shelf. The link to the rest stands after the last. */
export const SHELF_SIZE = 8;

/**
 * What each shelf shows, the first one large: chosen by eye for the
 * photographs, so that
 * neighbours differ in artwork, colour and kind. A handle that is off sale
 * or doesn't ship to the buyer gives its place to the next product of the
 * same place, so this list can go stale without leaving a gap.
 */
const PICKS: Record<ShopPlaceKey, readonly string[]> = {
  sofa: [
    'the-great-wave-off-kanagawa-blanket',
    'strawberry-thief-cushion',
    'the-milkmaid-blanket',
    'composition-with-red-yellow-and-blue-cushion',
    'trellis-blanket',
    'the-night-cafe-cushion',
    'wheat-field-with-cypresses-blanket',
    'painting-with-troika-cushion',
  ],
  table: [
    'trellis-mug',
    'irises-jigsaw-puzzle',
    'south-wind-clear-sky-red-fuji-mug',
    'the-night-cafe-jigsaw-puzzle',
    'the-milkmaid-mug',
    'wheatstacks-snow-effect-morning-jigsaw-puzzle',
    'the-great-wave-off-kanagawa-mug',
    'strawberry-thief-jigsaw-puzzle',
  ],
  wall: [
    'sudden-shower-over-shin-ohashi-bridge-and-atake-art-print',
    'sunlit-mosaic-i-art-print',
    'the-great-wave-off-kanagawa-canvas',
    'neo-deco-i-art-print',
    'kinryusan-temple-at-asakusa-framed-print',
    'midnight-garden-ii-art-print',
    'the-fold-art-print',
    'patina-blue-ii-art-print',
  ],
  shelf: [
    'new-zealand-fern-plant-pot',
    'twilight-library-diy-book-nook-kit',
    'vase-of-flowers-plant-pot',
    'sorcerer-s-shop-diy-book-nook-kit',
    'peony-plant-pot',
    'underwater-world-diy-book-nook-kit',
    'hydrangea-plant-pot',
    'sea-breeze-diy-book-nook-kit',
  ],
  you: [
    'composition-with-red-yellow-and-blue-socks',
    'counter-diagonal-heavyweight-hoodie',
    'the-great-wave-off-kanagawa-phone-case',
    'counter-diagonal-cap',
    'irises-socks',
    'circle-rhythm-oversized-tee',
    'art-tough-phone-case',
    'free-abyss-tote',
  ],
};

/** A product's own photo by handle, or a file of ours. */
type Lead = {handle: string; image?: number} | PlacePicture;

/**
 * The picture that stands for each place in the opening: a photo of
 * something on sale there, in a room. From 1 November to 6 January the
 * throw and the mug are the ones photographed by candle and fairy lights.
 */
const LEADS: Record<ShopPlaceKey, {year: Lead; christmas: Lead}> = {
  sofa: {
    year: {handle: 'the-great-wave-off-kanagawa-blanket'},
    christmas: {handle: 'wheat-field-with-cypresses-blanket'},
  },
  table: {
    year: {handle: 'sunflowers-mug'},
    christmas: {handle: 'the-night-cafe-mug'},
  },
  wall: same({handle: 'the-fold-art-print', image: 1}),
  shelf: same({handle: 'new-zealand-fern-plant-pot'}),
  // The Counter-Diagonal hoodie in a room, as in the homepage's Clothing
  // circle, from the same original.
  you: same({
    url: '/images/shop-front/on-you.jpg',
    altText: 'Counter-Diagonal hoodie, worn, seen from behind',
    width: 900,
    height: 711,
  }),
};

function same(lead: Lead) {
  return {year: lead, christmas: lead};
}

export function leadPicture(product: ShopFrontProduct): PlacePicture | null {
  const images = product.images?.nodes ?? [];
  return asPicture(
    sceneFirstImage(product.productType, images) ??
      images.find((image) => /-scene/.test(image.url)) ??
      // A print above a sofa, at its largest size.
      images.find((image) => /-room-sofa-20x24/.test(image.url)) ??
      // A museum print, over a cabinet or a sofa.
      images.find((image) => /-living-room\b/.test(image.url)) ??
      product.featuredImage ??
      images[0],
    product.title,
  );
}

function asPicture(
  image: Picture | null | undefined,
  title: string,
): PlacePicture | null {
  return image ? {...image, altText: image.altText || title} : null;
}

function placePicture(
  lead: Lead,
  byHandle: ReadonlyMap<string, ShopFrontProduct>,
  shelf: readonly ShopFrontProduct[],
): PlacePicture | null {
  if ('url' in lead) return lead;
  const product = byHandle.get(lead.handle);
  if (!product) return shelf[0] ? leadPicture(shelf[0]) : null;
  const chosen =
    lead.image === undefined ? null : product.images?.nodes[lead.image];
  return asPicture(chosen, product.title) ?? leadPicture(product);
}

export function lowestPrice(products: readonly ShopFrontProduct[]): string | null {
  let lowest: Money | null = null;
  for (const product of products) {
    const {price} = deriveCardPricing(product);
    if (price && (!lowest || Number(price.amount) < Number(lowest.amount)))
      lowest = price;
  }
  return formatCardPrice(lowest);
}

const YOUR_SKY_ON_SALE = Boolean(PERSONALISED_RELEASE_FLAGS[SKY_PRODUCT_HANDLE]);

/** What the buyer can buy, or everything where nothing ships to them. */
export function buyableOrAll<T extends ShopFrontProduct>(products: readonly T[]): T[] {
  const buyable = products.filter((product) => !nothingBuyable(product));
  return buyable.length ? buyable : [...products];
}

/** The five places with their shelves, from the products of the listing. */
export function shopPlaceShelves<T extends ShopFrontProduct>(
  products: readonly T[],
  {today, size = SHELF_SIZE}: {today: string; size?: number},
): Array<PlaceShelf<T>> {
  const byHandle = new Map(products.map((product) => [product.handle, product]));
  const season =
    christmasPicturesSeason(today) === 'open' ? 'christmas' : 'year';

  return SHOP_PLACES.flatMap((place) => {
    const here = products.filter((product) =>
      place.categories.includes(shopCategory(product.productType)),
    );
    if (!here.length) return [];
    const pool = buyableOrAll(here);
    const picks = PICKS[place.key].flatMap(
      (handle) => pool.find((product) => product.handle === handle) ?? [],
    );
    const rest = rotateByLine(pool.filter((product) => !picks.includes(product)));
    const shelf = [...picks, ...rest].slice(0, size);

    return [
      {
        key: place.key,
        count: here.length,
        from: lowestPrice(pool),
        categories: place.categories.flatMap((category) => {
          const listed = here.filter(
            (product) => shopCategory(product.productType) === category,
          );
          // The star map has a page of its own instead of a card.
          if (category === 'Personalised Art' && YOUR_SKY_ON_SALE)
            return [{category, count: listed.length, from: null}];
          return listed.length
            ? [
                {
                  category,
                  count: listed.length,
                  from: lowestPrice(buyableOrAll(listed)),
                },
              ]
            : [];
        }),
        picture: placePicture(LEADS[place.key][season], byHandle, shelf),
        lead: leadPicture(shelf[0]),
        products: shelf,
      },
    ];
  });
}

/** The first set offered; the next complete one stands in for it. */
const FIRST_SET = 'irises';

/**
 * One home set the buyer can buy whole, priced from its three cards. The
 * cushion counts at its "From" price, the cover alone, so the page says
 * "From" too.
 */
export function shopSetOffer(
  products: readonly ShopFrontProduct[],
): ShopSetOffer | null {
  const byHandle = new Map(products.map((product) => [product.handle, product]));
  const sets = listHomeSets().filter((set) =>
    set.handles.every((handle) => {
      const product = byHandle.get(handle);
      return product && !nothingBuyable(product);
    }),
  );
  const set = sets.find(({slug}) => slug === FIRST_SET) ?? sets[0];
  if (!set) return null;
  const members = set.handles.map((handle) => byHandle.get(handle)!);
  const price = homeSetPrice(
    members.map((member) => deriveCardPricing(member).price),
  );
  const full = formatCardPrice(price?.full);
  const total = formatCardPrice(price?.total);
  if (!full || !total) return null;
  return {
    name: set.name,
    artworkTitle: set.artworkTitle,
    artistName: set.artistName,
    path: `/products/${set.handles[0]}#${HOME_SET_ANCHOR}`,
    setCount: sets.length,
    pieces: members.map((member, index) => ({
      piece: HOME_SET_PIECE_LABELS[HOME_SET_FAMILIES[index]],
      picture: leadPicture(member),
    })),
    full,
    total,
  };
}

/** Artists shown in the shop: those with the most in it. */
const NAMED_ARTISTS = 8;

/**
 * A detail of one work by each, cut to fill a tile
 * (public/images/shop-front/artists). An artist who enters the first eight
 * without one shows the picture of their own page (pageHeads.ts), or the
 * print's, until it is made.
 */
export const ARTIST_DETAILS: readonly string[] = [
  'hiroshige',
  'hokusai',
  'kandinsky',
  'mondrian',
  'monet',
  'ohara-koson',
  'renoir',
  'van-gogh',
  'william-morris',
];

/**
 * The collections with a picture (public/images/shop-front/collections, cut
 * by scripts/build-shop-collection-tiles.mjs), in the order the page shows
 * them: neighbours differ in colour, and a clothing line stands between
 * prints. The tiles' widths follow this order (shop-front.css).
 */
export const COLLECTION_TILES: readonly string[] = [
  'floating-world',
  'sunlit-mosaic',
  'counter-diagonal',
  'midnight-garden',
  'neo-deco',
  'circle-rhythm',
  'light-and-silence',
  'patina-blue',
  'scifi-cinema',
  'free-abyss',
  'quiet-form',
];

/** A clothing line as the clothing loader finds it (a Shopify collection). */
export type ClothingLine = {
  handle: string;
  title: string;
  count: number;
  /** A photo of one of its pieces, until the line has a tile of its own. */
  image?: string | null;
};

/**
 * Every collection with something on sale. One that is new and has no
 * picture yet comes last, with the picture it already has.
 */
export function shopCollections(
  products: readonly ShopFrontProduct[],
  lines: readonly ClothingLine[],
): ShopCollection[] {
  const prints = listShopCapsules().map((capsule) => {
    // The sync tags each member with the collection's title.
    const members = products.filter(({tags}) => tags?.includes(capsule.title));
    const kind = members.every(({productType}) => productType === 'Art Prints')
      ? 'print'
      : 'piece';
    return {
      slug: capsule.slug,
      title: capsule.title,
      path: shopCapsulePath(capsule.slug),
      count: members.length,
      kind,
      image: capsule.image as string | null | undefined,
    };
  });
  const clothing = lines.map(({count, handle, image, title}) => ({
    slug: handle,
    title,
    path: `/collections/${handle}`,
    count,
    kind: 'piece',
    image,
  }));
  const place = (slug: string) => {
    const index = COLLECTION_TILES.indexOf(slug);
    return index < 0 ? COLLECTION_TILES.length : index;
  };
  return [...prints, ...clothing]
    .sort((a, b) => place(a.slug) - place(b.slug))
    .flatMap(({count, image, kind, path, slug, title}) => {
      const picture = COLLECTION_TILES.includes(slug)
        ? `/images/shop-front/collections/${slug}.jpg`
        : image;
      if (!count || !picture) return [];
      return [
        {
          title,
          path,
          size: `${count} ${kind}${count === 1 ? '' : 's'}`,
          image: picture,
        },
      ];
    });
}

/** An artist as a picture: a detail of one work with the name on it. */
export function artistTile({
  image,
  name,
  path,
  products,
  shortName,
}: ReturnType<typeof artistFeature>['artists'][number]): ShopArtist {
  const slug = path.split('/').pop() ?? '';
  return {
    name: shortName,
    fullName: name,
    path,
    count: products,
    image: ARTIST_DETAILS.includes(slug)
      ? `/images/shop-front/artists/${slug}.jpg`
      : (pageHeadTile(slug) ?? image),
  };
}

/** Everything `/collections/all` shows while nothing is chosen. */
export function buildShopFront<T extends ShopFrontProduct>(
  products: readonly T[],
  {
    country,
    lines = [],
    today,
  }: {country: string; lines?: readonly ClothingLine[]; today: string},
): ShopFront<T> {
  const {artists} = artistFeature();
  return {
    places: shopPlaceShelves(products, {today}),
    set: shopSetOffer(products),
    room: shopRoom(products),
    artists: [...artists]
      .sort((a, b) => b.products - a.products)
      .slice(0, NAMED_ARTISTS)
      .map(artistTile),
    artistCount: artists.length,
    collections: shopCollections(products, lines),
    delivery: deliveringTo(country),
  };
}
