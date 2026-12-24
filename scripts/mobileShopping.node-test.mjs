// Mobile shopping pass (2026-10): the purchase-safety and presentation rules
// behind the phone layout, plus the source contracts that keep the drawer's
// checkout reachable and hidden overlays out of reach.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';

import {
  CART_LINE_MAX_QUANTITY,
  cartItemCountLabel,
  cartLineThumbnail,
  cartQuantitySteps,
  fittingCartRecommendations,
  isCartLineUnavailable,
  sizedImageUrl,
  visibleCartOptions,
} from '../app/lib/cartPresentation.ts';
import {
  CART_OFFLINE_MESSAGE,
  shouldHoldCartSubmission,
} from '../app/lib/cartFormErrors.ts';
import {cardQuickAddMode} from '../app/lib/productCardPricing.ts';
import {
  describeOptionValues,
  findVariantForOption,
  selectedOptionsSummary,
  selectionOnTheWay,
} from '../app/lib/variantOptions.ts';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(ROOT, file), 'utf8');

const eur = (amount) => ({amount, currencyCode: 'EUR'});
const size = (value, amount, availableForSale = true) => ({
  availableForSale,
  price: eur(amount),
  selectedOptions: [
    {name: 'Size', value},
    {name: 'Presentation', value: 'Unframed'},
  ],
});

test('card quick-add never adds a variant the shopper did not choose', () => {
  const released = (n) =>
    Array.from({length: n}, () => ({
      availableForSale: true,
      price: eur('39.99'),
    }));

  // Art prints: sizes of the artwork on the card; the first is the "From".
  assert.equal(
    cardQuickAddMode(
      {productType: 'Art Prints', sizeVariants: {nodes: released(3)}},
      {availableForSale: true},
    ),
    'add',
  );
  // A phone case's variants are phone models: adding the first would ship a
  // case for a phone the customer may not own.
  assert.equal(
    cardQuickAddMode(
      {productType: 'Phone Cases', sizeVariants: {nodes: released(10)}},
      {availableForSale: true},
    ),
    'choose',
  );
  // Canvas and cards vary by artwork.
  assert.equal(
    cardQuickAddMode(
      {productType: 'Canvas Art', sizeVariants: {nodes: released(5)}},
      {availableForSale: true},
    ),
    'choose',
  );
  // One purchasable variant (a book nook, a pot) adds directly.
  assert.equal(
    cardQuickAddMode(
      {productType: 'Book Nooks', sizeVariants: {nodes: released(1)}},
      {availableForSale: true},
    ),
    'add',
  );
  // The first size sold out while others remain: open the page.
  assert.equal(
    cardQuickAddMode(
      {
        productType: 'Art Prints',
        sizeVariants: {
          nodes: [
            {availableForSale: false, price: eur('29.99')},
            {availableForSale: true, price: eur('39.99')},
          ],
        },
      },
      {availableForSale: false},
    ),
    'choose',
  );
  // Nothing purchasable at all.
  assert.equal(
    cardQuickAddMode(
      {sizeVariants: {nodes: [{availableForSale: false, price: eur('9')}]}},
      {availableForSale: false},
    ),
    'unavailable',
  );
  // Snapshot cards without a variant sample fall back to the variant itself.
  assert.equal(cardQuickAddMode({}, {availableForSale: true}), 'add');
});

test('size chips show prices only when the sizes cost different amounts', () => {
  const product = {
    options: [
      {
        name: 'Size',
        optionValues: [
          {name: '8 × 10 in'},
          {name: '16 × 20 in'},
          {name: '20 × 24 in'},
        ],
      },
    ],
    variants: [
      size('8 × 10 in', '29.99'),
      size('16 × 20 in', '39.99'),
      size('20 × 24 in', '49.99', false),
    ],
  };
  const selected = new Map([
    ['Size', '16 × 20 in'],
    ['Presentation', 'Unframed'],
  ]);
  const {showPrices, values} = describeOptionValues({
    option: product.options[0],
    selectedMap: selected,
    variants: product.variants,
  });
  assert.equal(showPrices, true);
  assert.deepEqual(
    values.map((value) => [
      value.name,
      value.price.amount,
      value.available,
      value.selected,
    ]),
    [
      ['8 × 10 in', '29.99', true, false],
      ['16 × 20 in', '39.99', true, true],
      ['20 × 24 in', '49.99', false, false],
    ],
  );
  // Every link carries the full option set of the variant it leads to.
  assert.deepEqual(values[0].targetOptions, [
    {name: 'Size', value: '8 × 10 in'},
    {name: 'Presentation', value: 'Unframed'},
  ]);

  const samePrice = describeOptionValues({
    option: {
      name: 'Artwork',
      optionValues: [{name: 'Quiet Form I'}, {name: 'Patina Blue I'}],
    },
    selectedMap: new Map(),
    variants: [
      {
        availableForSale: true,
        price: eur('89.00'),
        selectedOptions: [{name: 'Artwork', value: 'Quiet Form I'}],
      },
      {
        availableForSale: true,
        price: eur('89.00'),
        selectedOptions: [{name: 'Artwork', value: 'Patina Blue I'}],
      },
    ],
  });
  assert.equal(samePrice.showPrices, false);
});

test('option lookup keeps the other selections, then falls back', () => {
  const variants = [
    {
      availableForSale: true,
      selectedOptions: [
        {name: 'Size', value: 'S'},
        {name: 'Finish', value: 'Black'},
      ],
    },
    {
      availableForSale: true,
      selectedOptions: [
        {name: 'Size', value: 'L'},
        {name: 'Finish', value: 'Natural'},
      ],
    },
  ];
  const keeps = findVariantForOption({
    optionName: 'Size',
    optionValue: 'L',
    selectedMap: new Map([['Finish', 'Natural']]),
    variants,
  });
  assert.equal(keeps, variants[1]);
  const fallback = findVariantForOption({
    optionName: 'Size',
    optionValue: 'S',
    selectedMap: new Map([['Finish', 'Natural']]),
    variants,
  });
  assert.equal(fallback, variants[0]);
});

test('the sticky bar and cart name exactly what will be bought', () => {
  assert.equal(
    selectedOptionsSummary(
      [
        {name: 'Size', value: '16 × 20 in'},
        {name: 'Presentation', value: 'Unframed'},
      ],
      ['Presentation'],
    ),
    '16 × 20 in',
  );
  assert.equal(
    selectedOptionsSummary([{name: 'Title', value: 'Default Title'}]),
    '',
  );
  assert.deepEqual(
    visibleCartOptions([
      {name: 'Title', value: 'Default Title'},
      {name: 'Phone Model', value: 'iPhone 16 Pro'},
    ]),
    [{name: 'Phone Model', value: 'iPhone 16 Pro'}],
  );
  assert.equal(cartItemCountLabel(1), '1 item');
  assert.equal(cartItemCountLabel(3), '3 items');
});

test('cart thumbnails show the artwork, not a speck on a wall', () => {
  const flat = {url: 'https://cdn.shopify.com/flat.jpg'};
  const room = {url: 'https://cdn.shopify.com/room.jpg'};
  const curated = {url: '/images/curated/kit.display.webp'};
  assert.equal(
    cartLineThumbnail({
      featuredImage: flat,
      productType: 'Art Prints',
      variantImage: room,
    }),
    flat,
  );
  // A phone case variant image shows the chosen artwork on the case.
  assert.equal(
    cartLineThumbnail({
      featuredImage: flat,
      productType: 'Phone Cases',
      variantImage: room,
    }),
    room,
  );
  assert.equal(
    cartLineThumbnail({
      curatedImage: curated,
      featuredImage: flat,
      variantImage: room,
    }),
    curated,
  );
  assert.equal(cartLineThumbnail({}), null);
});

test('cart quantity and availability states stay inside what Shopify accepts', () => {
  assert.deepEqual(cartQuantitySteps(1), {
    canDecrease: false,
    canIncrease: true,
    decrease: 1,
    increase: 2,
  });
  assert.equal(cartQuantitySteps(CART_LINE_MAX_QUANTITY).canIncrease, false);
  assert.equal(
    cartQuantitySteps(CART_LINE_MAX_QUANTITY).increase,
    CART_LINE_MAX_QUANTITY,
  );
  assert.equal(
    isCartLineUnavailable({merchandise: {availableForSale: false}}),
    true,
  );
  // An optimistic line has not been confirmed yet and is never flagged.
  assert.equal(
    isCartLineUnavailable({
      isOptimistic: true,
      merchandise: {availableForSale: false},
    }),
    false,
  );
  assert.equal(
    isCartLineUnavailable({merchandise: {availableForSale: true}}),
    false,
  );
});

test('thumbnails ask Shopify for a small file and leave own files alone', () => {
  assert.equal(
    sizedImageUrl('https://cdn.shopify.com/s/files/a.jpg?v=1', 96),
    'https://cdn.shopify.com/s/files/a.jpg?v=1&width=96',
  );
  assert.equal(
    sizedImageUrl('/images/curated/a.webp', 96),
    '/images/curated/a.webp',
  );
});

test('the drawer pins checkout and blocks repeat or premature taps', () => {
  const summary = read('app/components/CartSummary.tsx');
  const main = read('app/components/CartMain.tsx');
  const css = read('app/styles/app.css');
  assert.match(main, /<CartCheckoutBar cart=\{cart\} layout=\{layout\} \/>/);
  assert.match(
    css,
    /\.cart-main--aside \.cart-details \{[^}]*overflow-y: auto/s,
  );
  assert.match(css, /\.cart-checkout-bar \{[^}]*flex: none/s);
  // A second tap, or a tap while a quantity change is still in flight,
  // must not start another navigation.
  assert.match(summary, /if \(busy\) \{\s*event\.preventDefault\(\);/);
  assert.match(summary, /cart\?\.isOptimistic/);
  // Coming back from checkout restores a usable button.
  assert.match(summary, /addEventListener\('pageshow', reset\)/);
  // The shipping line names the cart's country (app/lib/cartDelivery.ts).
  assert.match(summary, /countryCode = cart\?\.buyerIdentity\?\.countryCode/);
  assert.match(summary, /cartShippingNote\(countryCode\)/);
});

test('hidden purchase bars cannot be reached by keyboard or tap', () => {
  for (const file of [
    'app/routes/products.$handle.tsx',
    'app/routes/products.art-tough-phone-case.tsx',
    'app/components/SkyStudio.tsx',
  ]) {
    const source = read(file);
    assert.match(
      source,
      /\{inert: ''\}/,
      `${file} sticky bar must be inert while hidden`,
    );
    assert.match(source, /aria-hidden=\{show\w+ \? undefined : true\}/, file);
  }
});

test('the phone case asks for the phone instead of guessing one', () => {
  const source = read('app/routes/products.art-tough-phone-case.tsx');
  assert.ok(
    !source.includes('htmlFor="tough-case-phone">\n'),
    'label posing as a button',
  );
  assert.match(source, /onClick=\{choosePhone\}/);
  // The picker (and its showPicker focus) is shared with museum cases.
  assert.match(source, /<PhoneModelPicker/);
  assert.match(source, /choosePhone = focusPhoneModelPicker/);
  assert.match(read('app/components/PhoneModelPicker.tsx'), /showPicker/);
});

test('a museum phone case uses the same picker and never guesses a model', () => {
  const source = read('app/routes/products.$handle.tsx');
  assert.match(source, /<PhoneModelPicker/);
  assert.match(source, /requestedPhoneModel\(selectedOptions, optionName/);
  assert.match(source, /selectedOrFirstAvailableVariant: null/);
  assert.match(source, /onClick=\{focusPhoneModelPicker\}/);
  const picker = read('app/components/PhoneModelPicker.tsx');
  assert.match(picker, /<option value="" disabled>\s*Select your phone/);
  assert.match(picker, /value=\{value \?\? ''\}/);
  assert.match(picker, /required/);
});

test('phone shop toolbar scrolls away and the grid keeps two columns', () => {
  const source = read('app/routes/collections.all.tsx');
  const phone = source.slice(source.indexOf('/* ── Mobile: scrolling category chips'));
  assert.match(phone, /\.cv-toolbar \{[^}]*position: relative;/s);
  assert.match(phone, /\.cv-type-tabs \{[^}]*overflow-x: auto;/s);
  assert.ok(
    !/grid-template-columns: 1fr;/.test(phone),
    'single-column grid on small phones',
  );
  assert.match(source, /className=\{`cv-jump/);
});

test('offline cart submissions are held instead of losing the page', () => {
  assert.equal(
    shouldHoldCartSubmission({action: '/cart', online: false}),
    true,
  );
  assert.equal(
    shouldHoldCartSubmission({
      action: 'https://shopclaramendes.com/cart',
      online: false,
    }),
    true,
  );
  // Online, or a form that is not the cart, goes through untouched.
  assert.equal(
    shouldHoldCartSubmission({action: '/cart', online: true}),
    false,
  );
  assert.equal(
    shouldHoldCartSubmission({action: '/search', online: false}),
    false,
  );
  assert.equal(shouldHoldCartSubmission({action: null, online: false}), false);
  assert.match(CART_OFFLINE_MESSAGE, /cart is unchanged/);

  const guard = read('app/components/CartConnectionGuard.tsx');
  // Capture phase, so React never starts the fetcher submission.
  assert.match(guard, /addEventListener\('submit', onSubmit, true\)/);
  assert.match(guard, /'routes\/cart'/);
  assert.match(guard, /link\.rel = 'modulepreload'/);
  assert.match(
    read('app/components/ClaraShell.tsx'),
    /<CartConnectionGuard \/>/,
  );
});

test('cart suggestions offer clothing only beside clothing', () => {
  const hoodie = {id: 'hoodie', productType: 'Hoodies'};
  const tote = {id: 'tote', productType: 'Bags'};
  const print = {id: 'print', productType: 'Art Prints'};
  const suggestions = [hoodie, tote, print];
  // A blanket and a print: no hoodie under "Complete the room".
  assert.deepEqual(
    fittingCartRecommendations(suggestions, [
      {productType: 'Blankets'},
      {productType: 'Art Prints'},
    ]).map((product) => product.id),
    ['tote', 'print'],
  );
  // A tee in the cart: everything stays.
  assert.deepEqual(
    fittingCartRecommendations(suggestions, [
      {productType: 'T-Shirts'},
      null,
    ]).map((product) => product.id),
    ['hoodie', 'tote', 'print'],
  );
  assert.match(
    read('app/components/CartRecommendations.tsx'),
    /fittingCartRecommendations\(/,
  );
});

test('the empty cart links to the Black Friday edit only while the week runs', () => {
  const main = read('app/components/CartMain.tsx');
  assert.match(main, /isBlackFridayWeek\(new Date\(\)\) \?/);
  assert.match(main, /to=\{BLACK_FRIDAY_PATH\}/);
});

test('a second tap keeps a choice that is still loading', () => {
  const variants = ['8 × 10 in', '20 × 24 in'].flatMap((size) =>
    ['Unframed', 'Black frame'].map((finish) => ({
      availableForSale: true,
      price: eur(`${size.length}${finish.length}.00`),
      selectedOptions: [
        {name: 'Size', value: size},
        {name: 'Finish', value: finish},
      ],
    })),
  );
  const options = [
    {name: 'Size', optionValues: [{name: '8 × 10 in'}, {name: '20 × 24 in'}]},
    {name: 'Finish', optionValues: [{name: 'Unframed'}, {name: 'Black frame'}]},
  ];
  const selectedMap = new Map([
    ['Size', '8 × 10 in'],
    ['Finish', 'Unframed'],
  ]);
  const black = (pendingSearch) =>
    describeOptionValues({
      nextMap: selectionOnTheWay(selectedMap, options, pendingSearch),
      option: options[1],
      selectedMap,
      variants,
    }).values;
  const search = new URLSearchParams({Size: '20 × 24 in', Finish: 'Unframed'});
  const during = black(`?${search}`);
  assert.deepEqual(during[1].targetOptions, variants[3].selectedOptions);
  // What is marked and priced is still what is loaded, so it is what the
  // button would add.
  assert.equal(during[0].selected, true);
  assert.equal(during[1].price, variants[1].price);
  assert.deepEqual(black(null)[1].targetOptions, variants[1].selectedOptions);
  assert.deepEqual(
    black('?Size=99')[1].targetOptions,
    variants[1].selectedOptions,
  );
});

test('a phone sees the work itself, and nothing hides the end of a page', () => {
  const productCss = read('app/styles/product-page.css');
  // The buy bar stays to the very end, so the footer's last links end above it.
  assert.match(
    productCss,
    /body:has\(\.sticky-atc-bar\) \.site-footer \{ padding-bottom: calc\(82px \+ env\(safe-area-inset-bottom, 0px\)\); \}/,
  );
  // One step closer for every size of a print, so the sizes still compare.
  assert.match(
    productCss,
    /\.product-gallery-slide img\[src\*='-room-sofa-'\] \{ transform: scale\(1\.5\);/,
  );
  // The set's list wears the shop's own arrow: its own rule sets no background.
  const choice = read('app/components/HomeSetPurchase.tsx').match(
    /\.home-set-choice select \{[^}]*\}/,
  )[0];
  assert.doesNotMatch(choice, /(?:background|border)[a-z-]*:/);
  // Safari broke "from $28.00" in two inside its ring.
  const ink = read('app/styles/ink.css');
  assert.match(
    ink,
    /\.ph \.sf-plane--yellow > span \+ span \{[^}]*white-space: nowrap;/,
  );
  // Which phones put the price under the count depends on both and on the
  // font, so on all of them the ring stays within the gap between the lines.
  const [, gap, ring] = ink.match(
    /max-width: 480px\) \{\s*\.ph \.sf-plane--yellow \{ gap: (\d+)px 15px; \}\s*\.ph \.sf-plane--yellow > span \+ span::after \{ inset: -(\d+)px -10px; \}/,
  );
  assert.ok(Number(ring) < Number(gap), `${ring} < ${gap}`);
  // The pictures cut for phones are there, in both widths.
  for (const file of [
    'your-sky/framed-print-phone',
    'your-sky/closeup-phone',
    'our-story/wall-phone',
  ])
    for (const width of [720, 1080])
      assert.ok(
        readFileSync(path.join(ROOT, `public/images/${file}.w${width}.jpg`))
          .length < 200_000,
        `${file} ${width}`,
      );
});
