// The phone first screen: room photo first for home products, the product
// page's heading and price above the gallery, the one-type shop listing,
// the arrival line by the dispatch window and the hidden empty reviews.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  SCENE_FIRST_TYPES,
  isSceneImage,
  sceneFirstEnabled,
  sceneFirstImage,
  sceneFirstOrder,
} from '../app/lib/sceneFirst.ts';
import {
  categoryShareImage,
  productCountLine,
  singleTypeFilter,
  singleTypeListingCopy,
} from '../app/lib/singleTypeListing.ts';
import {arrivalWindowForBuyer} from '../app/lib/arrivalWindow.ts';
import {merchantFeedRows, merchantFeedTsv} from '../app/lib/merchantFeed.ts';
import {buildSeoMeta} from '../app/lib/seo.ts';
import {
  DELIVERY_EU_BUSINESS_DAYS,
  DELIVERY_INTERNATIONAL_BUSINESS_DAYS,
  DELIVERY_US_BUSINESS_DAYS,
} from '../app/lib/storefrontBasics.ts';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(ROOT, file), 'utf8');

const CDN = 'https://cdn.shopify.com/s/files/1/1027/6533/0766/files';
const flat = {url: `${CDN}/cm-museum-masterpieces-the-milkmaid-blanket.webp?v=1`, altText: 'The Milkmaid as a throw blanket'};
const scene = {url: `${CDN}/cm-museum-masterpieces-the-milkmaid-blanket-scene.jpg?v=2`, altText: 'The Milkmaid as a throw blanket, in a room'};
const other = {url: `${CDN}/cm-museum-masterpieces-the-milkmaid-mug.webp?v=3`, altText: 'The Milkmaid as a mug'};

test('a scene is told by its file name, in every name the uploads use', () => {
  for (const url of [
    scene.url,
    `${CDN}/the-great-wave-off-kanagawa-cushion-scene-15208.jpg?v=1`,
    `${CDN}/sudden-shower-mug-scene-10463.jpg`,
    `${CDN}/cm-x-mug-scene_0a1b2c3d-4e5f-6789-abcd-ef0123456789.jpg?v=1`,
    '/files/cm-x-cushion-scene.png',
  ])
    assert.equal(isSceneImage({url}), true, url);
  for (const url of [
    flat.url,
    other.url,
    `${CDN}/quiet-form-01-room-sofa-8x10.jpg`,
    `${CDN}/scene-of-the-crime-blanket.webp`,
    '',
  ])
    assert.equal(isSceneImage({url}), false, url);
  assert.equal(isSceneImage(null), false);
});

test('blankets, cushions, mugs, pots and socks lead with their scene; nothing else moves', () => {
  for (const type of ['Blankets', 'Cushions', 'Mugs', 'mugs', 'Plant Pots', 'Socks'])
    assert.equal(sceneFirstEnabled(type), true, type);
  for (const type of ['Art Prints', 'Jigsaw Puzzles', 'Phone Cases', 'Hoodies', '', null])
    assert.equal(sceneFirstEnabled(type), false, String(type));

  assert.deepEqual(sceneFirstOrder('Blankets', [flat, scene, other]), [scene, flat, other]);
  assert.equal(sceneFirstImage('Blankets', [flat, scene, other]), scene);
  // No scene: the flat design stays first.
  assert.deepEqual(sceneFirstOrder('Mugs', [flat, other]), [flat, other]);
  assert.equal(sceneFirstImage('Mugs', [flat, other]), null);
  // Socks lead with their worn photo, the first image named like a scene.
  assert.deepEqual(sceneFirstOrder('Socks', [flat, scene, other]), [scene, flat, other]);
  // A type that is not switched on keeps its order.
  assert.deepEqual(sceneFirstOrder('Hoodies', [flat, scene]), [flat, scene]);
  // The input list is never reordered in place.
  const images = [flat, scene];
  sceneFirstOrder('Cushions', images);
  assert.deepEqual(images, [flat, scene]);
});

test('each type has its own switch', () => {
  assert.deepEqual(Object.keys(SCENE_FIRST_TYPES).sort(), ['Blankets', 'Cushions', 'Mugs', 'Plant Pots', 'Socks']);
  const saved = SCENE_FIRST_TYPES.Mugs;
  try {
    SCENE_FIRST_TYPES.Mugs = false;
    assert.equal(sceneFirstImage('Mugs', [flat, scene]), null);
    assert.deepEqual(sceneFirstOrder('Mugs', [flat, scene]), [flat, scene]);
    // The other two are unaffected.
    assert.equal(sceneFirstImage('Blankets', [flat, scene]), scene);
    assert.equal(sceneFirstImage('Cushions', [flat, scene]), scene);
  } finally {
    SCENE_FIRST_TYPES.Mugs = saved;
  }
});

test('every card and the product gallery use the scene-first helper', () => {
  const card = read('app/components/ClaraProductCard.tsx');
  assert.match(card, /sceneFirstImage\(product\.productType, images\)/);
  const search = read('app/components/SearchResults.tsx');
  assert.match(search, /sceneFirstImage\(\s*product\.productType,/);
  assert.match(read('app/routes/search.tsx'), /images\(first: 4\)/);
  const pdp = read('app/routes/products.$handle.tsx');
  assert.match(pdp, /return sceneFirstOrder\(\s*product\.productType,/);
});

test('JSON-LD, the share image, the sticky bar and the cart keep the flat design', () => {
  const pdp = read('app/routes/products.$handle.tsx');
  // Structured data and the sticky bar read the product's own first image.
  assert.match(pdp, /image: absoluteImageUrl\(primaryImage\?\.url\)/);
  assert.match(pdp, /const stickyThumb =[\s\S]{0,200}: primaryImage;/);
  const meta = pdp.slice(pdp.indexOf('export const meta'), pdp.indexOf('export async function loader'));
  assert.doesNotMatch(meta, /scene/i);
  for (const file of [
    'app/components/CartLineItem.tsx',
    'app/lib/merchantFeed.ts',
    'app/lib/merchantFeed.server.ts',
    'app/lib/seo.ts',
  ])
    assert.doesNotMatch(read(file), /sceneFirst/, file);
});

test('the feeds still lead with the flat design when a scene exists', () => {
  const variant = (sku) => ({
    id: `gid://shopify/ProductVariant/${sku}`,
    sku,
    availableForSale: true,
    price: {amount: '24.99', currencyCode: 'EUR'},
    selectedOptions: [{name: 'Size', value: '11 oz'}],
    image: null,
  });
  const mug = (images) => ({
    handle: 'the-milkmaid-mug',
    title: 'The Milkmaid Mug',
    productType: 'Mugs',
    tags: ['Museum Reproduction', 'Johannes Vermeer'],
    description: 'A mug.',
    storefrontApproved: {type: 'boolean', value: 'true'},
    fulfillmentVerified: {type: 'boolean', value: 'true'},
    featuredImage: {url: flat.url},
    images: {nodes: images},
    variants: {nodes: [variant('CM-MM-MILKMAID-MUG11-PF')]},
  });
  const rows = merchantFeedRows([mug([flat, scene])], 'printful');
  assert.equal(rows.length, 1);
  assert.match(rows[0].image_link, /the-milkmaid-blanket\.webp/);
  assert.match(rows[0].additional_image_link, /-scene\.jpg/);
  // The same output as before the storefront change: the feed code never
  // reads the scene-first helper (the test above), so a product's feed row
  // is a function of Shopify's image order alone.
  assert.equal(
    merchantFeedTsv(rows),
    merchantFeedTsv(merchantFeedRows([mug([flat, scene])], 'printful')),
  );
});

test('a listing filtered to one type only, and nothing else, is a one-type page', () => {
  const none = {available: false, priceMin: null, priceMax: null, productTypes: [], vendors: []};
  assert.equal(singleTypeFilter({...none, productTypes: ['Blankets']}), 'Blankets');
  assert.equal(singleTypeFilter(none), null);
  assert.equal(singleTypeFilter({...none, productTypes: ['Blankets', 'Mugs']}), null);
  assert.equal(singleTypeFilter({...none, productTypes: ['Blankets'], available: true}), null);
  assert.equal(singleTypeFilter({...none, productTypes: ['Blankets'], priceMax: 50}), null);
  assert.equal(singleTypeFilter({...none, productTypes: ['Blankets'], vendors: ['Clara Mendes']}), null);
  assert.equal(singleTypeFilter({...none, productTypes: ['Art Prints']}, {capsule: 'quiet-form'}), null);
});

test('category social previews use the listing photo, keeping the general shop fallback', () => {
  const mug = {
    featuredImage: {url: 'https://cdn.shopify.com/mug.jpg'},
    images: {nodes: [{url: 'https://cdn.shopify.com/mug-scene.jpg'}]},
  };
  assert.equal(categoryShareImage('Mugs', [{}, mug]), mug.images.nodes[0].url);
  assert.equal(categoryShareImage('Art Prints', [mug]), mug.featuredImage.url);
  assert.equal(categoryShareImage(null, [mug]), null);
  assert.equal(categoryShareImage('Mugs', []), null);
});

test('a category keeps the compact heading and has a descriptive search title', () => {
  const copy = singleTypeListingCopy('Blankets');
  assert.equal(copy.heading, 'Blankets');
  const seo = buildSeoMeta({
    description: copy.description,
    title: copy.title,
    url: 'https://shopclaramendes.com/collections/all?type=Blankets',
  });
  assert.equal(seo.find((tag) => 'title' in tag).title, 'Art Throw Blankets for Sofas & Beds | Clara Mendes');
  assert.equal(seo.find((tag) => tag.rel === 'canonical').href, 'https://shopclaramendes.com/collections/all?type=Blankets');
  const description = seo.find((tag) => tag.name === 'description').content;
  assert.match(description, /^Browse throw blankets/);
  assert.ok(description.length <= 155);
  assert.equal(productCountLine(41), '41 products');
  assert.equal(productCountLine(1), '1 product');

  const listing = read('app/routes/collections.all.tsx');
  // Capsules retain their canonical URL ahead of reviewed category paths.
  assert.match(listing, /const singleType = singleTypeFilter\(facetSelection/);
  assert.match(listing, /singleTypeListingCopy\(singleType\)\.title/);
  assert.match(listing, /seoUrl: getCanonicalUrl\(\s*request,\s*capsule\s*\? shopCapsulePath\(capsule\.slug\)/);
  assert.match(listing, /categoryPath\(singleType, SHOP_PRODUCT_TYPES\) \?\? '\/collections\/all'/);
  // The shop's heading has no picture behind it, on a phone or a desktop.
  assert.doesNotMatch(listing, /heroBackdropMeta/);
  assert.match(listing, /\.cv-shop \.cv-hero \{[^}]*background: none;/);
  assert.match(listing, /\.cv-root--single-type \.cv-hero \{\s*background: none;/);
  // Still one h1: the shop's opening carries it where there is one.
  assert.equal(listing.match(/<h1\b/g)?.length, 1);
  assert.equal(read('app/components/ShopFront.tsx').match(/<h1\b/g)?.length, 1);
  assert.match(listing, /if \(!front\) return <CollectionView data=\{data\} \/>;/);
});

test('the arrival line picks a window the Shipping text already states', () => {
  const base = {
    curatedShipping: null,
    deliveryWindow: DELIVERY_EU_BUSINESS_DAYS,
    internationalDeliveryWindow: DELIVERY_INTERNATIONAL_BUSINESS_DAYS,
    isPlantPot: false,
    reach: 'worldwide',
    usDeliveryWindow: null,
  };
  assert.equal(arrivalWindowForBuyer({...base, buyerInEu: true}), DELIVERY_EU_BUSINESS_DAYS);
  assert.equal(arrivalWindowForBuyer({...base, buyerInEu: false}), DELIVERY_INTERNATIONAL_BUSINESS_DAYS);
  assert.equal(
    arrivalWindowForBuyer({...base, buyerInEu: false, usDeliveryWindow: DELIVERY_US_BUSINESS_DAYS}),
    DELIVERY_US_BUSINESS_DAYS,
  );
  // EU-only lines state no window outside the EU; curated kits have their own copy.
  assert.equal(arrivalWindowForBuyer({...base, buyerInEu: false, reach: 'eu'}), null);
  assert.equal(arrivalWindowForBuyer({...base, buyerInEu: true, curatedShipping: 'Ships in 7 days.'}), null);

  const pdp = read('app/routes/products.$handle.tsx');
  assert.match(pdp, /<span>Delivered \{arrivalWindow\} business days later<\/span>/);
  // The windows come from the constants the Shipping text uses, nowhere else.
  const call = pdp.slice(pdp.indexOf('arrivalWindowForBuyer({'), pdp.indexOf('const productLede'));
  assert.match(call, /deliveryWindow: DELIVERY_EU_BUSINESS_DAYS/);
  assert.match(call, /internationalDeliveryWindow: DELIVERY_INTERNATIONAL_BUSINESS_DAYS/);
  // The US window is the page's own, given only to a visitor in the US.
  assert.match(
    call,
    /usDeliveryWindow:\s*visitorCountryCode === deliveryCountry\.code\s*\? usDeliveryWindow\s*: null,/,
  );
  assert.doesNotMatch(call, /\d/);
});

test('the product page has one h1, the price above the gallery on phones and the add bar from load', () => {
  const pdp = read('app/routes/products.$handle.tsx');
  assert.equal(pdp.match(/<h1\b/g)?.length, 1);
  assert.match(pdp, /<div className="product-heading-price">\s*\{productPrice\}\s*\{filling \? <span className="textile-filling">\{filling\}<\/span> : null\}\s*<\/div>/);
  assert.match(pdp, /<div className="product-intro-price">\{productPrice\}<\/div>/);
  // Shown from load, hidden while the main button is on screen; Your Sky
  // keeps its own rule.
  assert.match(pdp, /useState\(!isSkyMap\)/);
  assert.match(pdp, /: !entry\.isIntersecting,/);
  // The first gallery picture: eager, high priority, sized for a phone.
  assert.match(pdp, /index === 0 \? \{fetchpriority: 'high'\} : \{\}/);
  assert.match(pdp, /\(max-width: 720px\) calc\(100vw - 64px\)/);

  const css = read('app/styles/app.css');
  assert.match(css, /\.product-heading-price \{\s*display: none;/);
  assert.match(css, /> \.product-purchase-panel \{\s*display: contents;/);
  // The phone rules open the panel only where the page has the heading and
  // body boxes. Bug of 18 Dec 2026: they held for every page but Your Sky,
  // so the Art Tough Phone Case page (same layout classes, no boxes) lost
  // its panel card on phones, and First Light would have lost its price.
  assert.match(
    css,
    /\.product-detail-layout--heading-first\s*> \.product-purchase-panel \{\s*display: contents;/,
  );
  assert.doesNotMatch(css, /:not\(\.product-detail-layout--sky\)/);
  assert.match(
    pdp,
    /\$\{headingAboveGallery \? ' product-detail-layout--heading-first' : ''\}/,
  );
  assert.doesNotMatch(
    read('app/routes/products.art-tough-phone-case.tsx'),
    /product-detail-layout--heading-first|product-purchase-body/,
  );
  // The delivery window follows the visitor, not a feed link's market.
  assert.match(
    pdp,
    /buyerInEu: \(SHIPPING_COUNTRY_CODES as readonly string\[\]\)\.includes\(\s*visitorCountryCode,\s*\)/,
  );
  assert.match(pdp, /visitorCountryCode: visitorCountry,/);
});

test('a product with no reviews shows no reviews block; the form keeps its link', () => {
  const reviews = read('app/components/reviews/ReviewsSection.tsx');
  assert.match(reviews, /export const REVIEW_FORM_HASH = 'write-review';/);
  assert.match(reviews, /if \(isEmpty\) \{\s*if \(!formLinked\) return null;/);
  assert.match(reviews, /window\.location\.hash === `#\$\{REVIEW_FORM_HASH\}`/);
  assert.doesNotMatch(reviews, /className="rv-empty/);
  assert.doesNotMatch(reviews, /Write the first review/);
  // With reviews, the block is the one it was.
  assert.match(reviews, /<p className="rv-eyebrow">From real homes<\/p>/);
  assert.match(reviews, /\{formOpen \? 'Close' : 'Write a review'\}/);
});
