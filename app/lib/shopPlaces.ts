// Relative imports keep this module loadable by the plain-Node test runner.
import {BOOK_NOOKS_PATH} from './bookNooks.ts';
import {isClothingProductType} from './clothing.ts';
import {YOUR_SKY_PAGE} from './featurePages.ts';

/**
 * The shop, sorted by where things go in a home. `/collections/all` opens on
 * these five places, each with its own shelf; the type tabs of a list are
 * grouped the same way. The lists of products are in
 * shopFront.server.ts; this file is small enough for the browser.
 */
export type ShopPlaceKey = 'sofa' | 'table' | 'wall' | 'shelf' | 'you';

export type ShopPlace = {
  key: ShopPlaceKey;
  /** The section's id, so links can open the shop at one place. */
  id: string;
  /** "On the" + "sofa": the second part is set in italics. */
  name: readonly [string, string];
  /** One line under the name. */
  line: string;
  /** Product types as the shop names them, in the order they are listed. */
  categories: readonly string[];
};

export const SHOP_PLACES: readonly ShopPlace[] = [
  {
    key: 'sofa',
    id: 'on-the-sofa',
    name: ['On the', 'sofa'],
    line: 'Paintings you can fall asleep under.',
    categories: ['Blankets', 'Cushions'],
  },
  {
    key: 'table',
    id: 'on-the-table',
    name: ['On the', 'table'],
    line: 'Coffee with Van Gogh, Monet in a thousand pieces.',
    categories: ['Mugs', 'Jigsaw Puzzles'],
  },
  {
    key: 'wall',
    id: 'on-the-wall',
    name: ['On the', 'wall'],
    line: 'Our own prints, next to Hokusai’s.',
    categories: ['Art Prints', 'Framed Art', 'Canvas Art', 'Personalised Art'],
  },
  {
    key: 'shelf',
    id: 'on-the-shelf',
    name: ['On the', 'shelf'],
    line: 'Small plants, and tiny rooms between your books.',
    categories: ['Plant Pots', 'Book Nooks'],
  },
  {
    key: 'you',
    id: 'on-you',
    name: ['On', 'you'],
    line: 'Mondrian on your ankles, Hokusai in your pocket.',
    categories: ['Clothing', 'Socks', 'Phone Cases'],
  },
];

/** Every garment type is one category, with a page of its own. */
export function shopCategory(productType?: string | null): string {
  const type = productType?.trim() ?? '';
  return isClothingProductType(type) ? 'Clothing' : type;
}

export function placeOfCategory(category: string): ShopPlace | null {
  return (
    SHOP_PLACES.find((place) => place.categories.includes(category)) ?? null
  );
}

/** Where the shop lists a category: by place, then as the place names them. */
export function categoryOrder(category: string): number {
  const order = SHOP_PLACES.flatMap((place) => place.categories);
  const index = order.indexOf(category);
  return index < 0 ? order.length : index;
}

/** What a shopper calls the category where the type's own name is longer. */
const SHORT_LABELS: Record<string, string> = {
  'Jigsaw Puzzles': 'Puzzles',
  'Personalised Art': 'Star maps',
};

export function categoryLabel(category: string): string {
  return SHORT_LABELS[category] ?? category;
}

const OWN_PAGES: Record<string, string> = {
  'Book Nooks': BOOK_NOOKS_PATH,
  Clothing: '/clothing',
  'Personalised Art': YOUR_SKY_PAGE.path,
};

/** A category's page: its own one, or the shop filtered to its type. */
export function categoryHref(category: string): string {
  return (
    OWN_PAGES[category] ??
    `/collections/all?${new URLSearchParams({type: category})}`
  );
}

export type PlaceCategory = {
  category: string;
  count: number;
  /** "€24.99", the lowest price a shopper can pay in the category. */
  from: string | null;
  /** Its list, where that is not the shop's own (categoryHref). */
  path?: string;
};

export type PlacePicture = {
  url: string;
  altText: string;
  width?: number | null;
  height?: number | null;
};

/** One place as the page gets it from the loader. */
export type PlaceShelf<T> = {
  key: ShopPlaceKey;
  /** Places with too little for a row of their own, on this one. */
  also?: ShopPlaceKey[];
  count: number;
  from: string | null;
  categories: PlaceCategory[];
  picture: PlacePicture | null;
  /** The first product as it is used at home, for the shelf's large card. */
  lead: PlacePicture | null;
  products: T[];
};

export type ShopSetOffer = {
  name: string;
  artworkTitle: string;
  artistName: string | null;
  path: string;
  setCount: number;
  pieces: Array<{piece: string; picture: PlacePicture | null}>;
  full: string;
  total: string;
};

/** One photograph in which every piece with a picture on it is on sale. */
export type ShopRoom = {
  picture: PlacePicture;
  pieces: Array<{
    path: string;
    title: string;
    /** "Throw", "Mug": what the tag on the photograph says. */
    label: string;
    price: string;
    /** Shares (%) of the photograph. */
    box: {left: number; top: number; width: number; height: number};
    /** Where the tag stands: under the piece (from its left or right edge), on it, beside it. */
    tag: 'under' | 'right' | 'on' | 'beside';
  }>;
};

/** A collection as a tile: a look of its own, with a page of its own. */
export type ShopCollection = {
  title: string;
  path: string;
  /** "3 prints", "13 pieces", where the page has counted them. */
  size?: string;
  /** Ours, with a copy at 560 px beside it, or a picture of one product. */
  image: string;
};

/** An artist as a tile, with a detail of one work. */
export type ShopArtist = {
  /** "Van Gogh": the name that fits on a picture. */
  name: string;
  fullName: string;
  path: string;
  count: number;
  image: string;
};

export type ShopFront<T> = {
  places: Array<PlaceShelf<T>>;
  set: ShopSetOffer | null;
  room: ShopRoom | null;
  artists: ShopArtist[];
  artistCount: number;
  collections: ShopCollection[];
  /** "Delivering to Cyprus", or that we don't deliver to the buyer's country. */
  delivery: string;
};
