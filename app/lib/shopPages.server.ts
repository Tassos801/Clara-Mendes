// Relative imports keep this module loadable by the plain-Node test runner.
import {artistFeature, artistPath, publicArtists} from './artistShops.ts';
import {listShopCapsules, shopCapsulePath} from './capsules.ts';
import {
  artistTile,
  buyableOrAll,
  COLLECTION_TILES,
  leadPicture,
  lowestPrice,
  type ShopFrontProduct,
} from './shopFront.server.ts';
import {
  placeOfCategory,
  SHOP_PLACES,
  type PlaceShelf,
  type ShopArtist,
  type ShopCollection,
  type ShopPlace,
} from './shopPlaces.ts';

/**
 * The pages behind the pictures of /collections/all: an artist's shop and a
 * print collection. They sort and show things as the shop page does.
 */

/**
 * An artist with this many products or fewer shows them all at once. With
 * more, each place of the shop gets its row.
 */
export const FEW_PRODUCTS = 12;

/** A place with fewer than this joins the row before it. */
const SMALL_PLACE = 3;

/** One product type of an artist, as artistShopView lists them. */
export type TypeRow<T> = {
  /** "Art Prints", as the shop names the type. */
  label: string;
  /** The list of this type alone. */
  path: string;
  products: readonly T[];
};

/**
 * One of each type in turn, so a row is not five throws and then five
 * cushions. Every type starts at another work: the lists run in the same
 * order, and a throw would stand beside the cushion of the same picture.
 */
function mixed<T>(lists: ReadonlyArray<readonly T[]>): T[] {
  const turned = lists.map((list, index) => {
    const start = Math.round((index * list.length) / lists.length);
    return [...list.slice(start), ...list.slice(0, start)];
  });
  const longest = Math.max(0, ...turned.map((list) => list.length));
  return Array.from({length: longest}, (_, turn) =>
    turned.flatMap((list) => (turn < list.length ? [list[turn]] : [])),
  ).flat();
}

/**
 * An artist's products by place, in the shop's order: on the sofa, on the
 * table, on the wall. Every product keeps its card; nothing is left out.
 */
export function artistShelves<T extends ShopFrontProduct>(
  types: ReadonlyArray<TypeRow<T>>,
): Array<PlaceShelf<T>> {
  const wall = SHOP_PLACES.find(({key}) => key === 'wall')!;
  // A type with no place of its own is a print of some kind.
  const placeOf = (type: TypeRow<T>) => placeOfCategory(type.label) ?? wall;
  const rows: Array<{places: ShopPlace[]; types: Array<TypeRow<T>>}> = [];
  for (const place of SHOP_PLACES) {
    const own = types
      .filter((type) => type.products.length && placeOf(type) === place)
      .sort(
        (a, b) =>
          place.categories.indexOf(a.label) - place.categories.indexOf(b.label),
      );
    if (!own.length) continue;
    const count = own.reduce((sum, type) => sum + type.products.length, 0);
    const before = rows.at(-1);
    if (before && count < SMALL_PLACE) {
      before.places.push(place);
      before.types.push(...own);
    } else rows.push({places: [place], types: [...own]});
  }

  return rows.map(({places: [place, ...also], types: own}) => {
    const products = mixed(own.map((type) => type.products));
    return {
      key: place.key,
      also: also.map(({key}) => key),
      count: products.length,
      from: lowestPrice(buyableOrAll(products)),
      categories: own.map((type) => ({
        category: type.label,
        count: type.products.length,
        from: lowestPrice(buyableOrAll(type.products)),
        path: type.path,
      })),
      picture: null,
      lead: leadPicture(products[0]),
      products,
    };
  });
}

/** Pictures in the last section of an artist's page. */
const OTHER_ARTISTS = 8;

/**
 * The artists to go on to: first those of the same movement (Hiroshige for
 * Hokusai), then those with the most in the shop.
 */
export function otherArtists(slug: string): ShopArtist[] {
  const movements = new Map(
    publicArtists().map(({artist}) => [
      artistPath(artist),
      artist.tags?.movement ?? null,
    ]),
  );
  const own = artistPath({slug});
  const movement = movements.get(own);
  const near = (path: string) =>
    movement && movements.get(path) === movement ? 1 : 0;
  return artistFeature()
    .artists.filter(({path}) => path !== own)
    .sort(
      (a, b) => near(b.path) - near(a.path) || b.products - a.products,
    )
    .slice(0, OTHER_ARTISTS)
    .map(artistTile);
}

/** The other print collections, in the order of the shop page. */
export function otherCollections(slug: string): ShopCollection[] {
  return listShopCapsules()
    .filter(
      (capsule) =>
        capsule.slug !== slug && COLLECTION_TILES.includes(capsule.slug),
    )
    .sort(
      (a, b) =>
        COLLECTION_TILES.indexOf(a.slug) - COLLECTION_TILES.indexOf(b.slug),
    )
    .map((capsule) => ({
      title: capsule.title,
      path: shopCapsulePath(capsule.slug),
      image: `/images/shop-front/collections/${capsule.slug}.jpg`,
    }));
}
