import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import test from 'node:test';
import {HOME_SET_DISCOUNT} from '../app/lib/homeSetPricing.ts';
import {artworkKey} from '../app/lib/listingLines.ts';
import {
  ARTIST_DETAILS,
  SHELF_SIZE,
  buildShopFront,
  shopPlaceShelves,
  shopSetOffer,
} from '../app/lib/shopFront.server.ts';
import {
  SHOP_PLACES,
  categoryHref,
  categoryLabel,
  placeOfCategory,
  shopCategory,
} from '../app/lib/shopPlaces.ts';
import {shopProductTypes} from '../app/lib/catalogFilters.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

let next = 0;
const product = (handle, productType, amount = '24.99', more = {}) => ({
  id: `gid://shopify/Product/${(next += 1)}`,
  handle,
  title: handle,
  productType,
  availableForSale: true,
  images: {nodes: [
    {url: `https://cdn.shopify.com/${handle}.jpg`, altText: null},
    {url: `https://cdn.shopify.com/${handle}-room.jpg`, altText: `${handle} in a room`},
  ]},
  priceRange: {minVariantPrice: {amount, currencyCode: 'EUR'}},
  variants: {nodes: [{availableForSale: true, price: {amount, currencyCode: 'EUR'}}]},
  sizeVariants: {nodes: [{availableForSale: true, price: {amount, currencyCode: 'EUR'}}]},
  ...more,
});
const offSale = {
  availableForSale: false,
  variants: {nodes: [{availableForSale: false}]},
  sizeVariants: {nodes: [{availableForSale: false}]},
};
const shelf = (shelves, key) => shelves.find((place) => place.key === key);

test('every product type the shop sells has one place', () => {
  const categories = SHOP_PLACES.flatMap((place) => place.categories);
  assert.equal(new Set(categories).size, categories.length);
  const loose = shopProductTypes().filter((type) => !placeOfCategory(shopCategory(type)));
  // Cards are off sale; the type tab "All products" still lists them.
  assert.deepEqual(loose.filter((type) => !/card|calendar|journal/i.test(type)), []);
  assert.equal(shopCategory('Hoodies'), 'Clothing');
  assert.equal(shopCategory(null), '');
  assert.equal(placeOfCategory('Nothing we sell'), null);
  const ids = SHOP_PLACES.map((place) => place.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('a category opens on its own page where it has one', () => {
  assert.equal(categoryHref('Book Nooks'), '/book-nooks');
  assert.equal(categoryHref('Clothing'), '/clothing');
  assert.equal(categoryHref('Personalised Art'), '/your-sky');
  assert.equal(categoryHref('Jigsaw Puzzles'), '/collections/all?type=Jigsaw+Puzzles');
  assert.equal(categoryLabel('Jigsaw Puzzles'), 'Puzzles');
  assert.equal(categoryLabel('Mugs'), 'Mugs');
});

test('a shelf starts with the chosen pieces and is filled from the same place', () => {
  const products = [
    ...Array.from({length: 12}, (_, i) => product(`other-${i}-mug`, 'Mugs')),
    product('trellis-mug', 'Mugs', '19.99'),
    product('irises-jigsaw-puzzle', 'Jigsaw Puzzles', '39.99'),
    product('sunlit-mosaic-i-art-print', 'Art Prints'),
  ];
  const table = shelf(shopPlaceShelves(products, {today: '2026-07-01'}), 'table');
  assert.equal(table.products.length, SHELF_SIZE);
  assert.deepEqual(table.products.slice(0, 2).map(({handle}) => handle), ['trellis-mug', 'irises-jigsaw-puzzle']);
  assert.ok(table.products.every(({productType}) => ['Mugs', 'Jigsaw Puzzles'].includes(productType)));
  assert.equal(new Set(table.products.map(({id}) => id)).size, SHELF_SIZE);
  assert.equal(table.count, 14);
  assert.equal(table.from, '€19.99');
  assert.deepEqual(table.categories, [
    {category: 'Mugs', count: 13, from: '€19.99'},
    {category: 'Jigsaw Puzzles', count: 1, from: '€39.99'},
  ]);
  // A place with nothing in it is not on the page.
  assert.equal(shelf(shopPlaceShelves(products, {today: '2026-07-01'}), 'sofa'), undefined);
});

test('what the buyer cannot buy gives up its place, and its price', () => {
  const products = [
    product('trellis-mug', 'Mugs', '9.99', offSale),
    product('irises-jigsaw-puzzle', 'Jigsaw Puzzles', '39.99'),
  ];
  const table = shelf(shopPlaceShelves(products, {today: '2026-07-01'}), 'table');
  assert.deepEqual(table.products.map(({handle}) => handle), ['irises-jigsaw-puzzle']);
  assert.equal(table.from, '€39.99');

  // Where nothing ships, the shelves stay and the cards say so.
  const none = shelf(
    shopPlaceShelves([product('trellis-mug', 'Mugs', '9.99', offSale)], {today: '2026-07-01'}),
    'table',
  );
  assert.deepEqual(none.products.map(({handle}) => handle), ['trellis-mug']);
});

test('the opening picture follows the season and never goes missing', () => {
  const products = [
    product('the-great-wave-off-kanagawa-blanket', 'Blankets', '51.99'),
    product('wheat-field-with-cypresses-blanket', 'Blankets', '51.99'),
  ];
  const picture = (today, list = products) => shelf(shopPlaceShelves(list, {today}), 'sofa').picture.url;
  assert.match(picture('2026-12-15'), /wheat-field/);
  assert.match(picture('2026-07-01'), /great-wave/);
  assert.match(picture('2026-07-01', [product('strawberry-thief-cushion', 'Cushions')]), /strawberry-thief/);
  for (const file of ['on-you.jpg', 'on-you-480.jpg'])
    assert.ok(existsSync(new URL(`../public/images/shop-front/${file}`, import.meta.url)), file);
});

test('the set on offer is one the buyer can buy whole, at the price of the cart', () => {
  assert.equal(HOME_SET_DISCOUNT.percent, 10);
  const irises = ['blanket', 'cushion', 'mug'].map((kind, index) =>
    product(`irises-${kind}`, ['Blankets', 'Cushions', 'Mugs'][index], ['51.99', '44.99', '24.99'][index]),
  );
  const offer = shopSetOffer(irises);
  assert.equal(offer.full, '€121.97');
  // Each line is rounded the way the cart does it.
  assert.equal(offer.total, '€109.80');
  assert.equal(offer.pieces.length, 3);
  assert.equal(offer.setCount, 1);
  assert.match(offer.path, /^\/products\/irises-blanket#/);
  assert.equal(shopSetOffer(irises.slice(0, 2)), null);
  assert.equal(shopSetOffer([...irises.slice(0, 2), {...irises[2], ...offSale}]), null);
});

test('the front names artists we really sell and where we deliver', () => {
  const front = (country) => buildShopFront([], {country, today: '2026-07-01'});
  assert.equal(front('CY').delivery, 'Delivering to Cyprus');
  assert.equal(front('US').delivery, 'Delivering to the United States');
  assert.equal(front('GB').delivery, 'We don’t deliver to the United Kingdom');
  const {artists, artistCount} = front('CY');
  assert.equal(artists.length, 8);
  assert.ok(artistCount > artists.length);
  assert.ok(artists.every(({path, count}) => path.startsWith('/') && count > 0));
  assert.deepEqual(artists.map(({count}) => count), artists.map(({count}) => count).sort((a, b) => b - a));
});

test('every artist shown has a picture that exists', () => {
  const file = (path) => new URL(`../public${path}`, import.meta.url);
  for (const {fullName, image, name} of buildShopFront([], {country: 'CY', today: '2026-07-01'}).artists) {
    assert.ok(name && fullName.toLowerCase().includes(name.toLowerCase()), fullName);
    assert.match(image, /^\/images\/shop-front\/artists\/[a-z-]+\.jpg$/, `${name} has no detail of its own yet`);
    assert.ok(existsSync(file(image)), image);
  }
  for (const slug of ARTIST_DETAILS)
    assert.ok(existsSync(file(`/images/shop-front/artists/${slug}.jpg`)), slug);
});

test('the large card of a shelf shows its first product in a room', () => {
  const images = (...names) => ({nodes: names.map((name) => ({url: `https://cdn.shopify.com/${name}.jpg`, altText: null}))});
  const print = product('sunlit-mosaic-i-art-print', 'Art Prints', '26.99', {
    images: images('sunlit-sheet', 'sunlit-room-bedroom', 'sunlit-room-sofa-20x24'),
  });
  const [wall] = shopPlaceShelves([print], {today: '2026-07-01'});
  assert.equal(wall.products[0].id, print.id);
  assert.match(wall.lead.url, /room-sofa-20x24/);
});

test('neighbours on a shelf carry different artworks', () => {
  const source = read('app/lib/shopFront.server.ts');
  const picks = source.slice(source.indexOf('const PICKS'), source.indexOf('};', source.indexOf('const PICKS')));
  for (const [, list] of picks.matchAll(/\w+: \[([^\]]+)\]/g)) {
    const keys = [...list.matchAll(/'([^']+)'/g)].map(([, handle]) => artworkKey(handle));
    assert.equal(keys.length, SHELF_SIZE);
    for (let i = 1; i < keys.length; i += 1) assert.notEqual(keys[i], keys[i - 1]);
  }
});

test('the shop opens on its shelves and keeps them while the list loads', () => {
  const route = read('app/routes/collections.all.tsx').replace(/\r\n/g, '\n');
  assert.match(route, /sort === 'featured' &&\s+!capsule/);
  // The page of the list asked for does not decide whether they are there.
  assert.doesNotMatch(route, /front =[^;]*cursor/);
  assert.match(route, /<ShopShelves front=\{front\} total=/);
  // Sorting takes the shelves away: the list must stay where the shopper is.
  assert.match(route, /<HoldPlace anchor=\{toolbarRef\} watch=\{Boolean\(front\)\} \/>/);
  assert.match(route, /id=\{SHOP_LIST_ID\}/);
  // The styles of a card are on the page once, not once per card.
  assert.equal(route.match(/<ProductCardStyles \/>/g)?.length, 1);
  assert.match(route, /embedStyles=\{false\}/);
  // Nothing on the page counts down, runs out or quotes a shopper.
  for (const file of ['app/components/ShopFront.tsx', 'app/lib/shopPlaces.ts'])
    assert.doesNotMatch(read(file), /only \d+ left|hurry|selling fast|best ?seller|trending|people are/i, file);
});
