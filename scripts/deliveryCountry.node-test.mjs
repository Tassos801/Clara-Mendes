import assert from 'node:assert/strict';
import test from 'node:test';
import {readdirSync, readFileSync, statSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {cartShippingNote} from '../app/lib/cartDelivery.ts';
import {shouldHoldCartSubmission} from '../app/lib/cartFormErrors.ts';
import {
  countryChangeNotice,
  countryReturnPath,
  deliveringTo,
} from '../app/lib/deliveryCountry.ts';
import {
  DELIVERY_COUNTRIES,
  deliversTo,
  MARKET_COUNTRIES,
  savedMarketCountry,
  visitorMarketCountry,
} from '../app/lib/markets.ts';
import {processMarketSelectionRequest} from '../app/lib/markets.server.ts';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) =>
  readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');

const request = ({cookie, here} = {}) =>
  new Request('https://shopclaramendes.com/', {
    headers: {
      ...(cookie ? {Cookie: cookie} : {}),
      ...(here ? {'oxygen-buyer-country': here} : {}),
    },
  });
const session = (country) => ({
  get: (key) => (key === 'marketCountry' ? country : undefined),
});

test('the picker offers every market country except the UK, by name', () => {
  assert.equal(DELIVERY_COUNTRIES.length, MARKET_COUNTRIES.length - 1);
  assert.equal(
    new Set(DELIVERY_COUNTRIES.map(({code}) => code)).size,
    DELIVERY_COUNTRIES.length,
  );
  assert.equal(deliversTo('GB'), false);
  assert.equal(deliversTo('cy'), true);
  assert.equal(deliversTo(''), false);
  const names = DELIVERY_COUNTRIES.map(({name}) => name);
  assert.deepEqual(
    names,
    [...names].sort((a, b) => a.localeCompare(b, 'en')),
  );
});

test('a chosen country outlives the browser session', () => {
  const later = request({cookie: 'cart=abc; delivery_country=DE', here: 'CY'});
  assert.equal(savedMarketCountry(later, session()), 'DE');
  assert.equal(
    visitorMarketCountry(later, savedMarketCountry(later, session())),
    'DE',
  );
  // This visit's choice comes first.
  assert.equal(savedMarketCountry(later, session('FR')), 'FR');
  for (const cookie of [
    undefined,
    'delivery_country=',
    'delivery_country=XX',
    'my_delivery_country=DE',
  ]) {
    assert.equal(savedMarketCountry(request({cookie}), session()), null);
  }
});

async function choose({country = 'DE', userErrors} = {}) {
  return processMarketSelectionRequest({
    availableCountries: ['CY', 'DE'],
    cart: {
      updateBuyerIdentity: async ({countryCode}) => ({
        cart: {buyerIdentity: {countryCode}, id: 'gid://shopify/Cart/1'},
        userErrors,
      }),
      setCartId: () => new Headers({'Set-Cookie': 'cart=1; Path=/'}),
    },
    request: new Request('https://shopclaramendes.com/locale', {
      body: new URLSearchParams({country, redirectTo: '/cart'}),
      method: 'POST',
    }),
    session: {commit: async () => 'session=1; Path=/', set() {}},
  });
}

test('the choice is kept as long as the cart, and only when it worked', async () => {
  const chosen = await choose();
  assert.equal(chosen.destination, '/cart');
  const cookies = chosen.headers.getSetCookie();
  assert.equal(cookies.length, 3);
  const days = Number(
    cookies
      .find((cookie) => cookie.startsWith('delivery_country=DE;'))
      ?.match(/Max-Age=(\d+)/)?.[1],
  );
  assert.match(
    read('app/lib/context.ts'),
    /CART_COOKIE_SECONDS = 60 \* 60 \* 24 \* 30;/,
  );
  assert.equal(days, 60 * 60 * 24 * 30);

  const refused = await choose({userErrors: [{field: ['country']}]});
  assert.equal(refused.ok, false);
  assert.equal(refused.headers, undefined);
});

test('every reader of the choice uses the remembered one', () => {
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const file = path.join(dir, name);
      if (statSync(file).isDirectory()) walk(file);
      else if (/\.tsx?$/.test(name)) files.push(file);
    }
  };
  walk(path.join(ROOT, 'app'));
  const direct = files
    .filter((file) =>
      /\.get\(\s*MARKET_SESSION_KEY/.test(readFileSync(file, 'utf8')),
    )
    .map((file) => path.basename(file));
  assert.deepEqual(direct, ['markets.ts']);
});

test('the footer and the cart name the country, and are honest about the UK', () => {
  assert.equal(deliveringTo('CY'), 'Delivering to Cyprus');
  assert.equal(deliveringTo('US'), 'Delivering to the United States');
  assert.equal(deliveringTo('GB'), 'We don’t deliver to the United Kingdom');
  assert.equal(
    cartShippingNote('GB'),
    'We don’t deliver to the United Kingdom.',
  );
});

test('the page says once how the change went', () => {
  const notice = (origin, failed = false) =>
    countryChangeNotice({code: 'DE', failed, origin});
  assert.equal(notice('switch'), 'Now delivering to Germany.');
  assert.equal(notice('note'), 'Now delivering to Germany.');
  assert.match(notice('switch', true), /couldn’t change/);
  // The product page's note shows its own error.
  assert.equal(notice('note', true), null);
  assert.equal(notice(null), null);
  assert.equal(notice(null, true), null);
});

test('the change comes back to the start of a product list', () => {
  assert.equal(
    countryReturnPath(
      '/collections/all',
      '?type=Blankets&direction=next&cursor=i.23',
    ),
    '/collections/all?type=Blankets',
  );
  assert.equal(countryReturnPath('/cart', ''), '/cart');
});

test('a change without a connection is held on the page', () => {
  assert.equal(
    shouldHoldCartSubmission({action: '/locale', online: false}),
    true,
  );
  assert.equal(
    shouldHoldCartSubmission({action: '/locale', online: true}),
    false,
  );
});

test('the switch is in the footer and the cart, not in the header', () => {
  const shell = read('app/components/ClaraShell.tsx');
  const part = (name) => {
    const start = shell.indexOf(`function ${name}(`);
    return shell.slice(start, shell.indexOf('\nfunction ', start + 1));
  };
  assert.match(part('ClaraFooter'), /<DeliveryCountrySwitch/);
  assert.doesNotMatch(part('ClaraHeader'), /DeliveryCountry/);
  assert.match(
    read('app/components/CartSummary.tsx'),
    /<DeliveryCountrySwitch[^>]*redirectTo="\/cart"/,
  );
});
