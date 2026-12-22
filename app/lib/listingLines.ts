// Relative imports keep this module loadable by the plain-Node test runner.
import {isClothingProductType} from './clothing.ts';
import {sceneFirstImage} from './sceneFirst.ts';
import {isPersonalisedProductType} from './storefrontBasics.ts';

/**
 * Product lines, in the order the shop's "Featured" listing rotates through
 * them: one throw, one print, one mug, one book nook, and so on, then round
 * again. The mix is the brand, so any stretch of the list shows it. Lines
 * photographed in a room come early (sceneFirst.ts): on a phone those
 * pictures say what the thing is.
 */
export const LINE_ORDER = [
  'throws',
  'prints',
  'mugs',
  'nooks',
  'cushions',
  'clothing',
  'pots',
  'puzzles',
  'cases',
  'framed',
  'socks',
  'canvas',
  'sky',
  'cards',
  'other',
] as const;

export type Line = (typeof LINE_ORDER)[number];

const TYPE_LINES: Record<string, Line> = {
  Blankets: 'throws',
  'Art Prints': 'prints',
  Mugs: 'mugs',
  'Book Nooks': 'nooks',
  Cushions: 'cushions',
  'Plant Pots': 'pots',
  'Jigsaw Puzzles': 'puzzles',
  'Phone Cases': 'cases',
  'Framed Art': 'framed',
  Socks: 'socks',
  'Canvas Art': 'canvas',
  Cards: 'cards',
  Postcards: 'cards',
};

export function productLine(product: {productType?: string | null}): Line {
  const type = product.productType?.trim();
  if (!type) return 'other';
  if (Object.hasOwn(TYPE_LINES, type)) return TYPE_LINES[type];
  if (isClothingProductType(type)) return 'clothing';
  if (isPersonalisedProductType(type)) return 'sky';
  return 'other';
}

const PRODUCT_SUFFIX =
  /-(?:art-print|framed-print|canvas|phone-case|plant-pot|jigsaw-puzzle|socks|cushion|mug|(?:quote-)?blanket)$/;

/** The artwork a product carries: one picture is sold on up to eight things. */
export function artworkKey(handle: string): string {
  return handle.replace(PRODUCT_SUFFIX, '');
}

/** An artwork returns only after this many cards, where the line allows. */
const ARTWORK_GAP = 9;

/**
 * Round-robin over the lines: the first product of each line in
 * LINE_ORDER, then the second of each, and so on. Within a line the input
 * order is kept, except that a line skips ahead when its next product
 * carries an artwork just shown: every museum line starts with The Great
 * Wave, and a first screen of nine waves is not a mix. A list of one line
 * comes back as it was. Returns a new array; the input is not changed.
 */
export function rotateByLine<
  T extends {handle?: string | null; productType?: string | null},
>(products: readonly T[]): T[] {
  const buckets = new Map<Line, T[]>(LINE_ORDER.map((line) => [line, []]));
  for (const product of products)
    buckets.get(productLine(product))!.push(product);
  const filled = [...buckets.values()].filter((bucket) => bucket.length > 0);
  if (filled.length < 2) return [...products];

  const out: T[] = [];
  const recent: string[] = [];
  while (out.length < products.length) {
    for (const bucket of filled) {
      if (!bucket.length) continue;
      const fresh = bucket.findIndex(
        ({handle}) => !handle || !recent.includes(artworkKey(handle)),
      );
      const [next] = bucket.splice(Math.max(fresh, 0), 1);
      out.push(next);
      recent.push(next.handle ? artworkKey(next.handle) : '');
      if (recent.length > ARTWORK_GAP) recent.shift();
    }
  }
  return out;
}

/**
 * The cards that take the width of two on a phone: throws photographed in a
 * room, at least ten cards apart, to break the even rows of a long mixed
 * list. The first ten cards stay as they are; the shelves above the list
 * open with a throw already.
 */
export function wideCards(
  products: ReadonlyArray<{
    id: string;
    productType?: string | null;
    images?: {nodes: Array<{altText?: string | null; url: string}>} | null;
  }>,
): Set<string> {
  const wide = new Set<string>();
  let last = 0;
  products.forEach(({id, images, productType}, index) => {
    if (
      index - last >= 10 &&
      productType === 'Blankets' &&
      sceneFirstImage(productType, images?.nodes ?? [])
    ) {
      wide.add(id);
      last = index;
    }
  });
  return wide;
}
