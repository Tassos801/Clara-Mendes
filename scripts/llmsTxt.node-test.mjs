import assert from 'node:assert/strict';
import test from 'node:test';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

import {
  ART_PRODUCT_CATALOG,
  FAMILY_SPECS,
  editionFileOf,
  isArtProductOnSale,
} from '../app/lib/artProductCatalog.ts';
import {publicArtists} from '../app/lib/artistShops.ts';
import {CLOTHING_ARTISTS} from '../app/lib/clothingArtists.ts';
import {BLACK_FRIDAY_COPY, BLACK_FRIDAY_PATH} from '../app/lib/blackFriday.ts';
import {
  christmasNotices,
  formatOrderByDate,
} from '../app/lib/christmasDelivery.ts';
import {
  buildLlmsTxt,
  clothingSummary,
  numberWord,
  seasonalLines,
} from '../app/lib/llmsTxt.ts';
import {
  lowestPriceEUR,
  releasedMuseumFamilies,
} from '../app/lib/museumProductFacts.ts';
import {PRINT_CATALOG} from '../app/lib/printCatalog.ts';
import {
  APPAREL_DISPATCH_WINDOW_BUSINESS_DAYS,
  DELIVERY_EU_BUSINESS_DAYS,
  DELIVERY_US_BUSINESS_DAYS,
  DISPATCH_WINDOW_BUSINESS_DAYS,
  PRINTFUL_SUBLIMATION_DISPATCH_WINDOW_BUSINESS_DAYS,
} from '../app/lib/storefrontBasics.ts';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const text = buildLlmsTxt();

/** The museum-product-types bullet of a family label. */
function familyBullet(output, label) {
  const start = output.indexOf(
    `- ${label.charAt(0).toUpperCase()}${label.slice(1)} (`,
  );
  assert.ok(start >= 0, `no "${label}" bullet`);
  const end = output.indexOf('\n- ', start + 1);
  return output.slice(start, end < 0 ? undefined : end);
}

test('llms.txt is a route, not a static file that goes stale', () => {
  assert.equal(existsSync(path.join(ROOT, 'public/llms.txt')), false);
  assert.ok(existsSync(path.join(ROOT, 'app/routes/[llms.txt].tsx')));
});

test('every museum product family on sale is listed with an example product', () => {
  const released = new Set(
    ART_PRODUCT_CATALOG.products
      .filter((product) => isArtProductOnSale(product))
      .map((product) => product.family),
  );
  // Framed prints, canvas, phone cases, mugs, cushions, blankets, socks,
  // since 2026-12-09 jigsaw puzzles and since 2026-12-11 plant pots.
  assert.deepEqual(
    [...released].sort(),
    ['blanket', 'canvas', 'cushion', 'framed-print', 'phone-case', 'plant-pot', 'printful-mug', 'puzzle', 'socks'],
  );
  const families = releasedMuseumFamilies();
  for (const family of released) {
    const facts = families.find((entry) => entry.family === family);
    assert.ok(facts, `${family} missing from releasedMuseumFamilies`);
    const bullet = familyBullet(text, facts.label);
    // The first plain product on sale; an edition only when there is none.
    const examples = ART_PRODUCT_CATALOG.products.filter(
      (product) => product.family === family && isArtProductOnSale(product),
    );
    const example =
      examples.find((product) => !editionFileOf(product)) ?? examples[0];
    assert.ok(
      bullet.includes(`/products/${example.handle})`),
      `${family} has no example link`,
    );
  }
  // The released museum art prints too.
  const prints = PRINT_CATALOG.collections.filter(
    (collection) =>
      collection.kind === 'museum' &&
      collection.prints.some((print) => print.released === true),
  );
  if (prints.length) assert.match(text, /^- Art prints \(/m);
});

test('the formats retired on 2026-12-02 are not offered anywhere in llms.txt', () => {
  // Hanger, acrylic and metal prints, greeting cards and postcards: no
  // product type, collection line, artist line or hand-written sentence
  // names them, and no retired product is linked.
  assert.doesNotMatch(text, /hanger|acrylic|metal|greeting|postcards?|\bcards\b/i);
  const retired = ART_PRODUCT_CATALOG.products.filter(
    (product) => product.released === true && !isArtProductOnSale(product),
  );
  assert.equal(retired.length, 79);
  for (const product of retired)
    assert.ok(
      !text.includes(`/products/${product.handle})`),
      `${product.handle} is linked`,
    );
  assert.ok(!text.includes('/products/fine-art-greeting-card'));
  assert.ok(!text.includes('/products/fine-art-postcard'));
  // The collection and artist lines list only what is left (and, since
  // 2026-12-04, the socks). A type made for some of the works says for how
  // many, so no line reads as if every work came as socks.
  assert.match(
    text,
    /Early twentieth-century paintings by Kandinsky and Mondrian; ten works as\n {2}cushions, throw blankets \(eight of them\) and socks \(two of them\)\./,
  );
  assert.match(
    text,
    /\[Vasily Kandinsky\]\([^)]+\) \([^)]+\): five works as\n {2}cushions, throw blankets \(four of them\) and socks \(one of them\)\./,
  );
  // A family comes back with one data change: its retired record removed.
  const artProducts = structuredClone(ART_PRODUCT_CATALOG);
  delete artProducts.collections.find(
    (collection) => collection.slug === 'floating-world',
  ).families['metal-print'].retired;
  const back = buildLlmsTxt({artProducts});
  assert.match(familyBullet(back, 'metal prints'), /\(Floating World\)/);
  assert.match(back, /\[Utagawa Hiroshige\][^\n]+\n[^\n]*metal prints/);
});

test('the throw blanket, the first real sale, is named with its size', () => {
  const bullet = familyBullet(text, 'throw blankets');
  assert.match(bullet, /50 × 60 in/);
  assert.match(bullet, /\/products\/the-great-wave-off-kanagawa-blanket\)/);
});

test('each museum product type shows its lowest released price from the catalog', () => {
  for (const family of releasedMuseumFamilies()) {
    const bullet = familyBullet(text, family.label);
    const prices =
      family.family === 'print'
        ? PRINT_CATALOG.collections
            .filter((collection) => collection.kind === 'museum')
            .flatMap((collection) => {
              const sizes = new Set(
                collection.prints.flatMap((print) =>
                  print.released ? (print.releasedSizes ?? []) : [],
                ),
              );
              return collection.variants
                .filter((variant) => sizes.has(variant.size))
                .map((variant) => variant.priceEUR);
            })
        : ART_PRODUCT_CATALOG.products
            .filter(
              (product) =>
                product.family === family.family && isArtProductOnSale(product),
            )
            .flatMap((product) =>
              product.variants.map((variant) => variant.priceEUR),
            );
    const amounts = prices.filter(Boolean).map(Number);
    if (!amounts.length) {
      assert.doesNotMatch(bullet, /From €/, `${family.label} has no price`);
      continue;
    }
    const lowest = Math.min(...amounts);
    assert.equal(Number(family.fromPriceEUR), lowest, family.label);
    assert.ok(
      bullet.includes(` From €${family.fromPriceEUR}.`),
      `${family.label} bullet lacks "From €${family.fromPriceEUR}."`,
    );
  }
  // The first sale's product type, at its approved price.
  assert.match(familyBullet(text, 'throw blankets'), / From €64\.99\./);
});

test('a price the shop changed is the one in the text', () => {
  const blankets = ART_PRODUCT_CATALOG.products.filter(
    (product) => product.family === 'blanket' && isArtProductOnSale(product),
  );
  const livePrices = new Map(blankets.map(({handle}) => [handle, '55.99']));
  livePrices.set(blankets.at(-1).handle, '51.99');
  const output = buildLlmsTxt({livePrices});
  assert.match(familyBullet(output, 'throw blankets'), / From €51\.99\./);
  // A product type the read did not return keeps its catalog price.
  assert.equal(familyBullet(output, 'socks'), familyBullet(text, 'socks'));
});

test('the seasonal section follows the sale window and the order-by dates', () => {
  // No request time: no seasonal section (the other tests read this text).
  assert.doesNotMatch(text, /## This season/);

  const during = buildLlmsTxt({now: new Date('2026-11-18T12:00:00+02:00')});
  const section = during.slice(
    during.indexOf('## This season'),
    during.indexOf('## Our own capsules'),
  );
  assert.ok(section.startsWith('## This season'), 'section before capsules');
  assert.ok(
    section.includes(`(https://shopclaramendes.com${BLACK_FRIDAY_PATH})`),
  );
  assert.ok(section.includes(BLACK_FRIDAY_COPY.excluded));
  // The same dates the gift page shows, for both regions.
  for (const region of ['eu', 'us']) {
    for (const notice of christmasNotices(region, '2026-11-18'))
      assert.ok(
        section.includes(` by ${formatOrderByDate(notice.date)}`),
        `${region} ${notice.line} date missing`,
      );
  }
  assert.match(section, /blankets and mugs by Monday 30 November/);

  // The sale has ended at midnight; a later order-by date can remain.
  const afterSale = seasonalLines(new Date('2026-12-01T00:30:00+02:00')).join(
    '\n',
  );
  assert.doesNotMatch(afterSale, /Black Friday/);
  assert.match(afterSale, /phone cases by Wednesday 2 December/);

  // Every date passed, and outside the season: nothing at all.
  assert.deepEqual(seasonalLines(new Date('2026-12-10T12:00:00+02:00')), []);
  assert.deepEqual(seasonalLines(new Date('2027-01-05T12:00:00+02:00')), []);
});

test('lowestPriceEUR keeps the catalog spelling and skips pending prices', () => {
  assert.equal(lowestPriceEUR(['35.99', undefined, '26.99', '44.99']), '26.99');
  assert.equal(lowestPriceEUR([undefined, '']), undefined);
  assert.equal(lowestPriceEUR(['64.99']), '64.99');
});

test('an edition is the type example only when no plain product is released', () => {
  // Catalog order puts the Art & Words blankets before the plain ones.
  const blankets = ART_PRODUCT_CATALOG.products.filter(
    (product) => product.family === 'blanket' && isArtProductOnSale(product),
  );
  assert.ok(editionFileOf(blankets[0]), 'an edition leads the catalog');
  assert.ok(blankets.some((product) => !editionFileOf(product)));
  // Withdraw every plain blanket: the edition is the example that is left.
  const artProducts = {
    ...ART_PRODUCT_CATALOG,
    products: ART_PRODUCT_CATALOG.products.map((product) =>
      product.family === 'blanket' && !editionFileOf(product)
        ? {...product, released: false}
        : product,
    ),
  };
  const bullet = familyBullet(buildLlmsTxt({artProducts}), 'throw blankets');
  assert.ok(bullet.includes(`/products/${blankets[0].handle})`));
  assert.doesNotMatch(bullet, /the-great-wave-off-kanagawa-blanket\)/);
});

test('every artist with released products is listed with an artist-shop link', () => {
  const artists = publicArtists();
  assert.ok(artists.length >= 4);
  for (const {artist} of artists)
    assert.ok(
      text.includes(
        `[${artist.name}](https://shopclaramendes.com/artists/${artist.slug})`,
      ),
      `${artist.name} missing`,
    );
});

test('a newly released family and artist appear without editing llms.txt', () => {
  // Release every Line and Colour framed print in a copy of the catalog.
  const artProducts = {
    ...ART_PRODUCT_CATALOG,
    products: ART_PRODUCT_CATALOG.products.map((product) =>
      product.collection === 'line-and-colour' &&
      product.family === 'framed-print'
        ? {...product, released: true}
        : product,
    ),
  };
  const before = familyBullet(text, 'framed prints');
  const after = familyBullet(buildLlmsTxt({artProducts}), 'framed prints');
  assert.doesNotMatch(before, /Line and Colour/);
  assert.match(after, /Floating World and Line and Colour/);
});

test('dispatch windows and reach come from the code, per family', () => {
  for (const family of releasedMuseumFamilies()) {
    const bullet = familyBullet(text, family.label);
    assert.ok(
      bullet.includes(`dispatched within ${family.dispatch} business days`),
      family.family,
    );
    const reach =
      family.family === 'print'
        ? 'worldwide'
        : FAMILY_SPECS[family.family].shippingReach;
    if (reach === 'eu') assert.match(bullet, /within the EU only/);
    if (reach === 'selected') assert.match(bullet, /selected countries/);
  }
  assert.match(
    familyBullet(text, 'throw blankets'),
    new RegExp(
      `within ${PRINTFUL_SUBLIMATION_DISPATCH_WINDOW_BUSINESS_DAYS} business`,
    ),
  );
  assert.match(
    familyBullet(text, 'cushions'),
    new RegExp(`within ${APPAREL_DISPATCH_WINDOW_BUSINESS_DAYS} business`),
  );
  assert.match(
    familyBullet(text, 'framed prints'),
    new RegExp(`within ${DISPATCH_WINDOW_BUSINESS_DAYS} business`),
  );
  assert.ok(
    text.includes(
      `${DELIVERY_EU_BUSINESS_DAYS} business days after dispatch across the EU`,
    ),
  );
  assert.ok(text.includes(`estimated at ${DELIVERY_US_BUSINESS_DAYS}`));
  assert.ok(text.includes('buyers in the United States see USD'));
});

test('clothing lines and their artists follow the listed products', () => {
  const capsule = (handle, title) => ({
    handle,
    title,
    clothingKind: {type: 'single_line_text_field', value: 'capsule'},
  });
  const products = [
    {
      productType: 'T-Shirts',
      tags: [],
      collections: {nodes: [capsule('free-abyss', 'Free Abyss')]},
    },
    {
      productType: 'Hoodies',
      tags: [],
      collections: {nodes: [capsule('counter-diagonal', 'Counter-Diagonal')]},
    },
    {
      productType: 'Sports Bra',
      tags: [],
      collections: {nodes: [capsule('counter-diagonal', 'Counter-Diagonal')]},
    },
  ];
  const clothing = clothingSummary(products);
  assert.deepEqual(clothing.types, ['hoodies', 't-shirts', 'sports bras']);
  assert.deepEqual(
    clothing.lines.map((line) => line.handle),
    ['counter-diagonal', 'free-abyss'],
  );
  const output = buildLlmsTxt({clothing});
  assert.match(output, /hoodies, t-shirts and sports bras/);
  assert.match(output, /Counter-Diagonal \(inspired by Theo van Doesburg\)/);
  for (const entry of CLOTHING_ARTISTS) {
    const listed = clothing.lines.some((line) => line.handle === entry.capsule);
    assert.equal(output.includes(`- ${entry.name} (`), listed, entry.name);
  }
  // A failed clothing read keeps a generic, true line.
  assert.match(
    buildLlmsTxt({clothing: null}),
    /made-to-order clothing in\n {2}our own designs/,
  );
});

test('the gift page is listed, and no hand-typed counts', () => {
  assert.match(text, /\[Art gifts\]\(https:\/\/shopclaramendes\.com\/gifts\)/);
  assert.equal(numberWord(24), 'twenty-four');
  assert.match(text, /^> Twenty-four works of our own across seven capsules/m);
});
