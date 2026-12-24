import {Link, useLoaderData} from 'react-router';
import {Analytics} from '@shopify/hydrogen';
import type {Route} from './+types/gifts';
import {
  ClaraProductCard,
  type ClaraCardProduct,
} from '~/components/ClaraProductCard';
import {DeliveryCountryForm} from '~/components/DeliveryCountryForm';
import {JumpLink} from '~/components/JumpLink';
import {PageHead} from '~/components/PageHead';
import {StructuredData} from '~/components/StructuredData';
import {buildCollectionAnalyticsProducts} from './collections.all';
import {artProductByHandle, FAMILY_SPECS} from '~/lib/artProductCatalog';
import {
  filterDemoProducts,
  isStoreThemeProduct,
  SKY_PRODUCT_HANDLE,
} from '~/lib/catalogFilters';
import {
  christmasLineFor,
  christmasNotices,
  christmasRegionFor,
  christmasSeason,
  christmasLineLabel,
  formatOrderByDate,
  requestToday,
  type ChristmasLine,
} from '~/lib/christmasDelivery';
import {countryPhrase, nothingBuyable} from '~/lib/deliveryReach';
import {YOUR_SKY_PAGE} from '~/lib/featurePages';
import {
  GIFT_HANDLES,
  GIFT_PAGE_COPY,
  GIFTS_PATH,
  groupGifts,
} from '~/lib/giftPage';
import {HOME_SETS_PATH} from '~/lib/homeSetPricing';
import {
  DEFAULT_MARKET_COUNTRY,
  DELIVERY_COUNTRIES,
  deliversTo,
} from '~/lib/markets';
import {formatMoney, type MoneyAmount} from '~/lib/money';
import {PRODUCT_CARD_FRAGMENT} from '~/lib/productCardFragment';
import {deriveCardPricing} from '~/lib/productCardPricing';
import {
  breadcrumbSchema,
  buildSeoMeta,
  collectionSchema,
  getCanonicalUrl,
} from '~/lib/seo';
import {STOREFRONT_ORIGIN} from '~/lib/storefrontBasics';
import styles from '~/styles/sets-gifts.css?url';

export const links: Route.LinksFunction = () => [
  {rel: 'stylesheet', href: styles},
];

// The Great Wave blanket's own product photo (Shopify CDN, sized per use).
const HERO_IMAGE =
  'https://cdn.shopify.com/s/files/1/1027/6533/0766/files/cm-floating-world-the-great-wave-off-kanagawa-blanket-6fada8a6.webp?v=1794470239';

// On a phone the top is a wide, low crop that cut the flat photo's edges off:
// there it is the same blanket over an armchair.
const PHONE_SCENE =
  'https://cdn.shopify.com/s/files/1/1027/6533/0766/files/cm-floating-world-the-great-wave-off-kanagawa-blanket-scene_122544e2-38e8-49f9-a7ae-a5f7dd2a8c96.jpg?v=1796901032';
const PHONE_IMAGE = [640, 960, 1280]
  .map(
    (width) =>
      `${PHONE_SCENE}&width=${width}&height=${Math.round((width * 2) / 3)}&crop=center ${width}w`,
  )
  .join(', ');

export const meta: Route.MetaFunction = ({data}) =>
  buildSeoMeta({
    description: GIFT_PAGE_COPY.metaDescription,
    image: `${HERO_IMAGE}&width=1200`,
    title: GIFT_PAGE_COPY.seoTitle,
    url: data?.seoUrl ?? `${STOREFRONT_ORIGIN}${GIFTS_PATH}`,
  });

type SkyTile = {price: MoneyAmount};

function printfulTechniqueFor(handle: string) {
  const art = artProductByHandle(handle);
  return art ? (FAMILY_SPECS[art.family].printfulTechnique ?? null) : null;
}

export async function loader({context, request}: Route.LoaderArgs) {
  const {storefront} = context;
  const buyerCountry = storefront.i18n.country;
  const today = requestToday(request);
  const region = christmasRegionFor(buyerCountry);

  // Each curated handle is read directly, so none drops out however large
  // the catalogue grows: euro prices from the default market, and the cards
  // (currency and availability) in the buyer's market, both at once.
  const [index, cards] = await Promise.all([
    storefront.query<GiftHandlesResult<GiftIndexProduct>>(GIFT_INDEX_QUERY, {
      variables: {country: DEFAULT_MARKET_COUNTRY},
    }),
    storefront.query<GiftHandlesResult<ClaraCardProduct>>(GIFT_CARDS_QUERY),
  ]);
  const eurPrices = new Map(
    giftHandleNodes(index).map((node) => [
      node.handle,
      node.priceRange.minVariantPrice,
    ]),
  );
  const products = giftHandleNodes(cards);

  // Your Sky lives on its own page; it joins the bands as a link tile.
  const skyProduct = products.find(
    (product) => product.handle === SKY_PRODUCT_HANDLE,
  );
  const sky: SkyTile | null =
    skyProduct && isStoreThemeProduct(skyProduct) && !nothingBuyable(skyProduct)
      ? {price: deriveCardPricing(skyProduct).price!}
      : null;

  // Only what the buyer can buy now: listed, released, and shipping to them.
  const buyable = filterDemoProducts(products).filter(
    (product) => !nothingBuyable(product),
  );
  const entries = [
    ...buyable.map((product) => ({
      kind: 'product' as const,
      handle: product.handle,
      product,
      price: deriveCardPricing(product).price,
      eurPrice: eurPrices.get(product.handle) ?? null,
    })),
    ...(sky && sky.price
      ? [
          {
            kind: 'sky' as const,
            handle: SKY_PRODUCT_HANDLE,
            sky,
            price: sky.price,
            eurPrice: eurPrices.get(SKY_PRODUCT_HANDLE) ?? null,
          },
        ]
      : []),
  ];
  const bands = groupGifts(entries);

  // Christmas order-by dates for the lines on this page, for this buyer.
  const lines = new Set<ChristmasLine>();
  for (const entry of entries) {
    const line =
      entry.kind === 'sky'
        ? 'prodigi-art'
        : christmasLineFor({
            ...entry.product,
            printfulTechnique: printfulTechniqueFor(entry.handle),
          });
    if (line) lines.add(line);
  }
  const undeliverable = !deliversTo(buyerCountry);
  const season = christmasSeason(today);
  const christmas =
    season === 'open' && !undeliverable
      ? {
          region,
          notices: christmasNotices(region, today)
            .filter((notice) => lines.has(notice.line))
            .map((notice) => ({
              line: notice.line,
              label: christmasLineLabel(notice.line, notice.region),
              date: formatOrderByDate(notice.date),
            })),
        }
      : null;

  return {
    bands,
    christmas,
    listed: buyable,
    seoUrl: getCanonicalUrl(request, GIFTS_PATH),
    // The country we can't deliver to: the page says so and asks for another.
    undeliverable: undeliverable
      ? {code: buyerCountry, phrase: countryPhrase(buyerCountry)}
      : null,
  };
}

export default function Gifts() {
  const {bands, christmas, listed, seoUrl, undeliverable} =
    useLoaderData<typeof loader>();
  const shopUrl = new URL('/collections/all', seoUrl).toString();
  const gifts = bands.flatMap((band) => band.products);
  const cheapest = gifts.reduce<MoneyAmount | null>(
    (lowest, {price}) =>
      price && (!lowest || Number(price.amount) < Number(lowest.amount))
        ? price
        : lowest,
    null,
  );
  let eager = true;

  return (
    <div className="collection-page gifts-page">
      <Analytics.CollectionView
        data={{collection: {handle: 'gifts', id: 'gallery:gifts'}}}
        customData={{products: buildCollectionAnalyticsProducts(listed)}}
      />
      <StructuredData
        data={[
          collectionSchema({
            description: GIFT_PAGE_COPY.metaDescription,
            products: listed,
            title: GIFT_PAGE_COPY.title,
            url: seoUrl,
          }),
          breadcrumbSchema({
            items: [
              {name: 'Shop', url: shopUrl},
              {name: GIFT_PAGE_COPY.title, url: seoUrl},
            ],
          }),
        ]}
      />

      <PageHead
        line={GIFT_PAGE_COPY.subtitle}
        name={
          <>
            Art <i>gifts</i>
          </>
        }
        picture={{
          alt: GIFT_PAGE_COPY.heroAlt,
          height: 1000,
          phone: PHONE_IMAGE,
          sizes: '(max-width: 980px) 100vw, 56vw',
          src: `${HERO_IMAGE}&width=1000`,
          srcSet: `${HERO_IMAGE}&width=640 640w, ${HERO_IMAGE}&width=1000 1000w, ${HERO_IMAGE}&width=1400 1400w`,
          width: 800,
        }}
        pieces={{
          count: gifts.length
            ? `${gifts.length} ${gifts.length === 1 ? 'gift' : 'gifts'}`
            : 'Made to order',
          from: cheapest ? formatMoney(cheapest) : null,
        }}
        story={{label: 'Matching sets', to: HOME_SETS_PATH}}
        trail={[
          {label: 'Shop', to: '/collections/all'},
          {label: GIFT_PAGE_COPY.eyebrow},
        ]}
      >
        <p>{GIFT_PAGE_COPY.lead}</p>
      </PageHead>

      {bands.length > 1 ? (
        <nav className="gifts-jump" aria-label="Price bands">
          <ul className="sp-chips">
            {bands.map((band) => (
              <li key={band.key}>
                <JumpLink section={`gifts-${band.key}`}>
                  {band.heading}
                </JumpLink>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      {christmas ? (
        <section className="gifts-christmas" aria-labelledby="gifts-christmas">
          <h2 id="gifts-christmas">
            {christmas.notices.length
              ? GIFT_PAGE_COPY.christmasHeading
              : GIFT_PAGE_COPY.christmasHeadingNoDates}
          </h2>
          <div className="gifts-christmas__dates">
            {christmas.region === null ? (
              <p>
                We list Christmas order-by dates for EU and US addresses. For
                other countries, each product page shows its delivery time.
              </p>
            ) : christmas.notices.length ? (
              <>
                <dl>
                  {christmas.notices.map((notice) => (
                    <div key={notice.line}>
                      <dt>{notice.label}</dt>
                      <dd>Order by {notice.date}</dd>
                    </div>
                  ))}
                </dl>
                <p>
                  For delivery in{' '}
                  {christmas.region === 'eu' ? 'the EU' : 'the US'}.{' '}
                  {GIFT_PAGE_COPY.christmasNote}
                </p>
              </>
            ) : (
              <p>{GIFT_PAGE_COPY.christmasPassed}</p>
            )}
          </div>
        </section>
      ) : null}

      {bands.map((band) => (
        <section
          className="gifts-band sp-line"
          id={`gifts-${band.key}`}
          key={band.key}
          aria-labelledby={`gifts-${band.key}-heading`}
        >
          <div className="sp-line-head">
            <h2 id={`gifts-${band.key}-heading`}>{band.heading}</h2>
          </div>
          <div className="product-grid compact-grid">
            {band.products.map((entry) => {
              const loading = eager ? 'eager' : 'lazy';
              eager = false;
              return entry.kind === 'sky' ? (
                <SkyCard key={entry.handle} tile={entry.sky} />
              ) : (
                <ClaraProductCard
                  key={entry.handle}
                  product={entry.product}
                  loading={loading}
                />
              );
            })}
          </div>
        </section>
      ))}

      {undeliverable ? (
        <div className="gifts-empty delivery-country-note">
          <p>
            We don&rsquo;t deliver to {undeliverable.phrase}. Sending a gift to
            another country? Choose where:
          </p>
          <DeliveryCountryForm
            choices={DELIVERY_COUNTRIES}
            countryCode={undeliverable.code}
            origin="switch"
            redirectTo={GIFTS_PATH}
          />
        </div>
      ) : bands.length === 0 ? (
        <p className="gifts-empty">
          These pieces are briefly unavailable.{' '}
          <Link className="text-link" to="/collections/all">
            Browse the shop
          </Link>
        </p>
      ) : null}
    </div>
  );
}

const SKY_PICTURE = YOUR_SKY_PAGE.occasions[0].image;

function SkyCard({tile}: {tile: SkyTile}) {
  return (
    <Link
      className="cm-card gifts-sky-card"
      to={YOUR_SKY_PAGE.path}
      prefetch="intent"
    >
      <img
        {...SKY_PICTURE}
        alt="A Your Sky print: two people by the water under a painted night sky"
        loading="lazy"
        sizes="(max-width: 720px) 46vw, 23vw"
      />
      <span className="cm-card-copy">
        <span className="cm-card-eyebrow">Personalised</span>
        <span className="cm-card-title">
          <i>Your</i> Sky star map
        </span>
        <span className="cm-card-meta">
          <strong className="cm-card-price">
            From {formatMoney(tile.price)}
          </strong>
        </span>
      </span>
    </Link>
  );
}

type GiftIndexProduct = {
  handle: string;
  priceRange: {minVariantPrice: MoneyAmount};
};

/** One aliased field per curated handle: `g0`, `g1`, … in GIFT_HANDLES order. */
type GiftHandlesResult<T> = {[alias: `g${number}`]: T | null};

function giftHandleNodes<T>(result: GiftHandlesResult<T>): T[] {
  return GIFT_HANDLES.flatMap((_, index) => {
    const node = result[`g${index}`];
    return node ? [node] : [];
  });
}

/**
 * Aliased `product(handle:)` fields for every curated handle. Built from
 * GIFT_HANDLES, so it is not a codegen document; the loader types it.
 */
function giftHandlesQuery(name: string, selection: string) {
  const fields = GIFT_HANDLES.map(
    (handle, index) =>
      `g${index}: product(handle: ${JSON.stringify(handle)}) { ${selection} }`,
  ).join('\n    ');
  return `
  query ${name}(
    $country: CountryCode
    $language: LanguageCode
  ) @inContext(country: $country, language: $language) {
    ${fields}
  }`;
}

const GIFT_INDEX_QUERY = giftHandlesQuery(
  'GiftIndex',
  'handle priceRange { minVariantPrice { amount currencyCode } }',
);

const GIFT_CARDS_QUERY = `${giftHandlesQuery(
  'GiftCards',
  '...ClaraProductCard',
)}
  ${PRODUCT_CARD_FRAGMENT}`;
