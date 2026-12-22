import assert from 'node:assert/strict';
import {existsSync, readFileSync, statSync} from 'node:fs';
import test from 'node:test';
import {publicArtists} from '../app/lib/artistShops.ts';
import {listCapsulePages} from '../app/lib/capsulePages.ts';
import {
  PAGE_HEADS,
  PAGE_HEAD_WIDTHS,
  pageHeadPicture,
  pageHeadTile,
} from '../app/lib/pageHeads.ts';
import {leadPicture} from '../app/lib/shopFront.server.ts';
import {
  artistShelves,
  otherArtists,
  otherCollections,
} from '../app/lib/shopPages.server.ts';
import {categoryOrder, SHOP_PLACES} from '../app/lib/shopPlaces.ts';

const publicFile = (path) => new URL(`../public${path}`, import.meta.url);
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const artists = publicArtists().map(({artist}) => artist.slug);
const collections = listCapsulePages().map((page) => page.slug);

const euro = (amount) => ({amount, currencyCode: 'EUR'});
const product = (handle, productType, images = [`${handle}.jpg`]) => ({
  id: `gid://shopify/Product/${handle}`,
  handle,
  title: handle,
  productType,
  availableForSale: true,
  images: {nodes: images.map((name) => ({url: `https://cdn.shopify.com/${name}`, altText: null}))},
  priceRange: {minVariantPrice: euro('24.99')},
  variants: {nodes: [{availableForSale: true, price: euro('24.99')}]},
  sizeVariants: {nodes: [{availableForSale: true, price: euro('24.99')}]},
});
const type = (label, count) => ({
  label,
  path: `/artists/someone?type=${label}`,
  products: Array.from({length: count}, (_, i) => product(`${label}-${i}`, label)),
});

test('every artist and every collection of ours opens on its own picture', () => {
  assert.ok(artists.length > 15);
  assert.deepEqual([...PAGE_HEADS].sort(), [...artists, ...collections].sort());
  for (const slug of PAGE_HEADS) {
    const picture = pageHeadPicture(slug);
    const files = [
      picture.src,
      pageHeadTile(slug),
      ...picture.srcSet.split(', ').map((entry) => entry.split(' ')[0]),
    ];
    // JPEG: the host re-encodes WebP on every request.
    for (const file of files) {
      assert.match(file, /\.jpg$/);
      assert.ok(existsSync(publicFile(file)), file);
    }
    assert.equal(new Set(files).size, PAGE_HEAD_WIDTHS.length + 1);
    // A phone's copy stays light: it is the first picture of the page.
    const [phone] = picture.srcSet.split(', ');
    assert.ok(statSync(publicFile(phone.split(' ')[0])).size < 110_000, slug);
  }
  assert.equal(pageHeadPicture('nobody'), null);
  assert.equal(pageHeadTile('nobody'), null);
});

test('an artist’s things stand in the order of the shop, and none is lost', () => {
  const types = [
    type('Phone Cases', 6),
    type('Art Prints', 6),
    type('Mugs', 7),
    type('Blankets', 8),
    type('Canvas Art', 6),
    type('Cushions', 7),
  ];
  const rows = artistShelves(types);
  assert.deepEqual(rows.map((row) => row.key), ['sofa', 'table', 'wall', 'you']);
  assert.deepEqual(
    rows.flatMap((row) => row.products.map(({handle}) => handle)).sort(),
    types.flatMap((row) => row.products.map(({handle}) => handle)).sort(),
  );
  const [sofa] = rows;
  assert.equal(sofa.count, 15);
  assert.deepEqual(
    sofa.categories.map(({category, count}) => [category, count]),
    [['Blankets', 8], ['Cushions', 7]],
  );
  // The types take turns, and the second starts at another work.
  assert.equal(sofa.products[0].handle, 'Blankets-0');
  assert.equal(sofa.products[1].productType, 'Cushions');
  assert.notEqual(sofa.products[1].handle, 'Cushions-0');
});

test('a place with one or two things joins the row before it', () => {
  const rows = artistShelves([type('Blankets', 5), type('Mugs', 3), type('Socks', 1)]);
  assert.deepEqual(rows.map(({key, also}) => [key, also]), [
    ['sofa', []],
    ['table', ['you']],
  ]);
  assert.equal(rows[1].count, 4);
  // The first row has none before it.
  assert.deepEqual(artistShelves([type('Socks', 1)]).map(({key}) => key), ['you']);
  assert.deepEqual(artistShelves([type('Socks', 0)]), []);
  // A type without a place is a print of some kind.
  assert.deepEqual(artistShelves([type('Something New', 4)]).map(({key}) => key), ['wall']);
});

test('the types are listed as the shop lists them', () => {
  const sorted = ['Phone Cases', 'Art Prints', 'Something New', 'Blankets'].sort(
    (a, b) => categoryOrder(a) - categoryOrder(b),
  );
  assert.deepEqual(sorted, ['Blankets', 'Art Prints', 'Phone Cases', 'Something New']);
  assert.equal(categoryOrder(SHOP_PLACES[0].categories[0]), 0);
});

test('a museum print shows the room it hangs in', () => {
  const print = product('wave', 'Art Prints', ['wave.jpg', 'wave-study.jpg', 'wave-living-room.jpg?v=1']);
  assert.match(leadPicture(print).url, /wave-living-room/);
  assert.match(leadPicture(product('plain', 'Art Prints')).url, /plain\.jpg/);
});

test('the last pictures lead to other artists and collections, never back here', () => {
  for (const slug of artists) {
    const others = otherArtists(slug);
    assert.equal(others.length, 8);
    assert.equal(new Set(others.map(({path}) => path)).size, 8);
    assert.ok(!others.some(({path}) => path === `/artists/${slug}`), slug);
    for (const {image, path} of others) {
      assert.ok(image, path);
      if (image.startsWith('/')) assert.ok(existsSync(publicFile(image)), image);
    }
  }
  // Hokusai's neighbour first: the same movement.
  assert.equal(otherArtists('hokusai')[0].path, '/artists/hiroshige');
  for (const slug of collections) {
    const others = otherCollections(slug);
    assert.ok(others.length >= 6);
    assert.ok(!others.some(({path}) => path.endsWith(`/${slug}`)), slug);
    for (const {image} of others) assert.ok(existsSync(publicFile(image)), image);
  }
});

test('both kinds of page take the shop’s styles, and the arch tile is gone', () => {
  for (const route of ['artists.$slug', 'collections.$handle']) {
    const source = read(`app/routes/${route}.tsx`);
    assert.match(source, /shop-front\.css\?url/);
    assert.match(source, /shop-pages\.css\?url/);
    assert.match(source, /cv-shop shop-page/);
  }
  assert.match(read('app/routes/collections.all.tsx'), /<EverythingPicture /);
});
