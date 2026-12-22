// The one room of the shop page: a photograph in which every piece with a
// picture on it is on sale. Positions are shares (%) of the photograph that
// `scripts/build-shop-room.mjs` writes; a new photograph needs new ones.
import {nothingBuyable, type ReachProduct} from './deliveryReach.ts';
import {deriveCardPricing, formatCardPrice} from './productCardPricing.ts';
import type {PlacePicture, ShopRoom} from './shopPlaces.ts';

export const SHOP_ROOM_PICTURE: PlacePicture = {
  url: '/images/shop-front/one-room.jpg',
  altText:
    'A living room with a Great Wave framed print, an Irises throw on the sofa, a Strawberry Thief cushion, a Red Fuji mug and a fern plant pot',
  width: 1536,
  height: 1180,
};

/** Each piece: what it is, and the box it fills in the photograph. */
export const SHOP_ROOM_PIECES = [
  {
    handle: 'the-great-wave-off-kanagawa-framed-print',
    label: 'Framed print',
    tag: 'under',
    box: {left: 32.6, top: 10.3, width: 22.5, height: 23.8},
  },
  {
    handle: 'irises-blanket',
    label: 'Throw',
    tag: 'on',
    box: {left: 4.6, top: 46.5, width: 53.6, height: 42},
  },
  {
    handle: 'strawberry-thief-cushion',
    label: 'Cushion',
    tag: 'under',
    box: {left: 58.4, top: 47, width: 19.9, height: 23.8},
  },
  {
    handle: 'new-zealand-fern-plant-pot',
    label: 'Plant pot',
    tag: 'right',
    box: {left: 83.6, top: 41.4, width: 15.6, height: 22},
  },
  {
    handle: 'south-wind-clear-sky-red-fuji-mug',
    label: 'Mug',
    tag: 'beside',
    box: {left: 59.3, top: 79.4, width: 13.2, height: 15.8},
  },
] as const;

/** With fewer pieces than this on sale to the buyer, the room stays away. */
const ENOUGH = 4;

type RoomProduct = ReachProduct &
  Parameters<typeof deriveCardPricing>[0] & {handle: string; title: string};

export function shopRoom(products: readonly RoomProduct[]): ShopRoom | null {
  const byHandle = new Map(products.map((product) => [product.handle, product]));
  const pieces = SHOP_ROOM_PIECES.flatMap(({handle, label, box, tag}) => {
    const product = byHandle.get(handle);
    if (!product || nothingBuyable(product)) return [];
    const price = formatCardPrice(deriveCardPricing(product).price);
    if (!price) return [];
    return [
      {path: `/products/${handle}`, title: product.title, label, price, box, tag},
    ];
  });
  return pieces.length >= ENOUGH ? {picture: SHOP_ROOM_PICTURE, pieces} : null;
}
