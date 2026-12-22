import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import test from 'node:test';

import sharp from 'sharp';

import {
  SHOP_ROOM_PICTURE,
  SHOP_ROOM_PIECES,
  shopRoom,
} from '../app/lib/shopRoom.ts';

const onSale = (handle, extra = {}) => ({
  availableForSale: true,
  handle,
  id: `gid://shopify/Product/${handle}`,
  priceRange: {minVariantPrice: {amount: '51.99', currencyCode: 'EUR'}},
  sizeVariants: {
    nodes: [{availableForSale: true, price: {amount: '51.99', currencyCode: 'EUR'}}],
  },
  title: handle,
  ...extra,
});
const all = SHOP_ROOM_PIECES.map(({handle}) => onSale(handle));

test('every piece in the room is a product that has been released', () => {
  const {products} = JSON.parse(
    readFileSync(resolve('data/art-product-catalog.json'), 'utf8'),
  );
  for (const {handle} of SHOP_ROOM_PIECES)
    assert.equal(products.find((product) => product.handle === handle)?.released, true, handle);
});

test('each piece opens its own page and shows its price', () => {
  const room = shopRoom(all);
  assert.equal(room.pieces.length, 5);
  for (const [index, piece] of room.pieces.entries()) {
    assert.equal(piece.path, `/products/${SHOP_ROOM_PIECES[index].handle}`);
    assert.match(piece.price, /51\.99/);
  }
});

test('a piece off sale loses its tag; with fewer than four there is no room', () => {
  assert.equal(shopRoom(all.slice(1)).pieces.length, 4);
  assert.equal(shopRoom(all.slice(2)), null);
  assert.equal(shopRoom([]), null);
});

test('the pieces lie inside the photograph, which has its small copy', async () => {
  for (const {box, handle} of SHOP_ROOM_PIECES) {
    assert.ok(box.left >= 0 && box.left + box.width <= 100, handle);
    assert.ok(box.top >= 0 && box.top + box.height <= 100, handle);
  }
  const file = resolve(`public${SHOP_ROOM_PICTURE.url}`);
  const {height, width} = await sharp(file).metadata();
  assert.deepEqual(
    [width, height],
    [SHOP_ROOM_PICTURE.width, SHOP_ROOM_PICTURE.height],
  );
  assert.ok(existsSync(file.replace(/\.jpg$/, '-800.jpg')));
});
