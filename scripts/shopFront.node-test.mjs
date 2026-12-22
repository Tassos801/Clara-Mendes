import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import test from 'node:test';
import {HOME_SET_DISCOUNT} from '../app/lib/homeSetPricing.ts';
import {artworkKey} from '../app/lib/listingLines.ts';
import {listShopCapsules} from '../app/lib/capsules.ts';
import {keepInList, opensShopFront, SHOP_LIST_PATH} from '../app/lib/shopListView.ts';
import {
  ARTIST_DETAILS,
  COLLECTION_TILES,
  SHELF_SIZE,
  buildShopFront,
  shopCollections,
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

const LINES = ['Counter-Diagonal', 'Circle Rhythm', 'Free Abyss'].map((title) => ({
  handle: title.toLowerCase().replace(' ', '-'),
  title,
  count: 13,
}));

test('every collection on sale has a tile, with its size and its own page', () => {
  const products = listShopCapsules().map(({title}, index) =>
    product(`print-${index}`, 'Art Prints', '26.99', {tags: [title]}));
  products.push(product('a-wave-mug', 'Mugs', '24.99', {tags: ['Floating World']}));
  const tiles = shopCollections(products, LINES);
  assert.equal(tiles.length, listShopCapsules().length + LINES.length);
  const tile = (title) => tiles.find((entry) => entry.title === title);
  assert.deepEqual(tile('Patina Blue'), {
    title: 'Patina Blue',
    path: '/collections/patina-blue',
    size: '1 print',
    image: '/images/shop-front/collections/patina-blue.jpg',
  });
  assert.equal(tile('Floating World').path, '/collections/all?capsule=floating-world');
  assert.equal(tile('Floating World').size, '2 pieces');
  assert.equal(tile('Counter-Diagonal').path, '/collections/counter-diagonal');
  assert.equal(tile('Counter-Diagonal').size, '13 pieces');
  // In the order of the pictures, whichever source a collection comes from.
  const slug = ({image}) => image.split('/').pop().replace('.jpg', '');
  assert.deepEqual(tiles.map(slug), COLLECTION_TILES);
  // Nothing on sale, no tile. No picture of its own yet: last, with another.
  assert.deepEqual(shopCollections([], []), []);
  const fresh = {handle: 'new-line', title: 'New Line', count: 2, image: 'https://cdn.shopify.com/new.jpg'};
  assert.equal(shopCollections(products, [fresh, ...LINES]).at(-1).image, fresh.image);
  assert.equal(shopCollections([], [{...fresh, image: null}]).length, 0);
});

test('every collection has a picture that exists, in both sizes', () => {
  for (const {slug} of listShopCapsules())
    assert.ok(COLLECTION_TILES.includes(slug), `${slug} has no tile: scripts/build-shop-collection-tiles.mjs`);
  for (const slug of COLLECTION_TILES)
    for (const file of [`${slug}.jpg`, `${slug}-560.jpg`])
      assert.ok(existsSync(new URL(`../public/images/shop-front/collections/${file}`, import.meta.url)), file);
});

test('the shop shows its front while nothing is chosen, and a list otherwise', () => {
  const front = (search) => opensShopFront(new URLSearchParams(search));
  for (const search of [
    '',
    'utm_source=instagram',
    // An old link to a page of the list that stood under the shelves.
    'direction=next&cursor=i.47',
    'sort=featured',
    'capsule=long-gone',
  ])
    assert.equal(front(search), true, search);
  for (const search of ['view=list', 'type=Blankets', 'sort=price-asc', 'capsule=neo-deco', 'available=1', 'max=30'])
    assert.equal(front(search), false, search);
  assert.equal(front(SHOP_LIST_PATH.split('?')[1]), false);
});

test('taking the last choice off a list leaves the shopper in the list', () => {
  const kept = (search) => keepInList(new URLSearchParams(search)).toString();
  assert.equal(kept(''), 'view=list');
  assert.equal(kept('utm_source=x'), 'utm_source=x&view=list');
  // A chosen type or order has an address of its own, the one search engines know.
  assert.equal(kept('view=list&type=Blankets'), 'type=Blankets');
  assert.equal(kept('view=list&sort=price-asc'), 'sort=price-asc');
  const given = new URLSearchParams('view=list&type=Mugs');
  keepInList(given);
  assert.equal(given.get('view'), 'list');
});

test('the front ends on the collections: no list, filters or paging under it', () => {
  const route = read('app/routes/collections.all.tsx').replace(/\r\n/g, '\n');
  const page = route.slice(route.indexOf('export default function'), route.indexOf('function ListingHead'));
  assert.match(page, /<ShopShelves front=\{front\} total=\{total\} \/>\n\s*<\/div>/);
  assert.doesNotMatch(page, /Pagination|cv-toolbar|AutoLoadGrid/);
  // Every control of a list goes through the one rule for its address.
  assert.match(route, /searchFor=\{searchFor\}/);
  assert.equal(route.match(/return searchFor\(next\);/g)?.length, 2);
  assert.match(route, /keepInList\(next\)\.toString\(\)/);
  const front = read('app/components/ShopFront.tsx');
  assert.equal(front.match(/to=\{SHOP_LIST_PATH\}/g)?.length, 1);
  // The styles of a card are on the page once, not once per card.
  assert.equal(route.match(/<ProductCardStyles \/>/g)?.length, 1);
  assert.match(route, /embedStyles=\{false\}/);
  // Nothing on the page counts down, runs out or quotes a shopper.
  for (const file of ['app/components/ShopFront.tsx', 'app/lib/shopPlaces.ts'])
    assert.doesNotMatch(read(file), /only \d+ left|hurry|selling fast|best ?seller|trending|people are/i, file);
});
