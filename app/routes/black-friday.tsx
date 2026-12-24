import {Fragment} from 'react';
import {Link, useLoaderData} from 'react-router';
import {Analytics} from '@shopify/hydrogen';
import type {Route} from './+types/black-friday';
import {
  ClaraProductCard,
  type ClaraCardProduct,
} from '~/components/ClaraProductCard';
import {JumpLink} from '~/components/JumpLink';
import {WordsHead} from '~/components/PageHead';
import {buildCollectionAnalyticsProducts} from './collections.all';
import {
  BLACK_FRIDAY_COPY,
  BLACK_FRIDAY_GROUPS,
  isBlackFridayExcludedHandle,
  BLACK_FRIDAY_PATH,
  blackFridayGroupLinks,
  blackFridayNow,
  blackFridayStatus,
  interleave,
  productTypeQuery,
} from '~/lib/blackFriday';
import {filterDemoProducts} from '~/lib/catalogFilters';
import {
  christmasLineLabel,
  christmasNotices,
  christmasRegionFor,
  christmasRegionName,
  formatOrderByDate,
  requestToday,
} from '~/lib/christmasDelivery';
import {nothingBuyable} from '~/lib/deliveryReach';
import {PRODUCT_CARD_FRAGMENT} from '~/lib/productCardFragment';
import {buildSeoMeta, getCanonicalUrl} from '~/lib/seo';
import {SHOP_PATH} from '~/lib/navLinks';
import {STOREFRONT_ORIGIN} from '~/lib/storefrontBasics';
import plainPagesStyles from '~/styles/plain-pages.css?url';

/** Cards per group; "See all" opens the shop filtered to the group's types. */
const GROUP_LIMIT = 8;
/** Per type in a group of several types, which are then taken in turn. */
const MIXED_TYPE_LIMIT = 4;

export const links: Route.LinksFunction = () => [
  {rel: 'stylesheet', href: plainPagesStyles},
];

export const meta: Route.MetaFunction = ({data}) =>
  buildSeoMeta({
    description: BLACK_FRIDAY_COPY.metaDescription,
    // Outside the window the page only says the offer is not on.
    noIndex: data?.status !== 'open',
    title: BLACK_FRIDAY_COPY.seoTitle,
    url: data?.seoUrl ?? `${STOREFRONT_ORIGIN}${BLACK_FRIDAY_PATH}`,
  });

const TRAIL = [
  {label: 'Home', to: '/'},
  {label: 'Shop', to: SHOP_PATH},
  {label: BLACK_FRIDAY_COPY.title},
];

type GroupsResult = {
  [alias: `g${number}_${number}`]: {nodes: ClaraCardProduct[]} | null;
};

export async function loader({context, request}: Route.LoaderArgs) {
  const status = blackFridayStatus(blackFridayNow(request));
  const seoUrl = getCanonicalUrl(request, BLACK_FRIDAY_PATH);
  if (status !== 'open') {
    return {
      status,
      seoUrl,
      groups: [],
      listed: [],
      christmas: [],
      christmasRegion: null,
    };
  }

  const data = await context.storefront.query<GroupsResult>(
    BLACK_FRIDAY_GROUPS_QUERY,
    {cache: context.storefront.CacheShort()},
  );
  const groups = BLACK_FRIDAY_GROUPS.map((group, index) => {
    const byType = group.productTypes.map((_, typeIndex) =>
      filterDemoProducts(data[`g${index}_${typeIndex}`]?.nodes ?? []).filter(
        (product) =>
          !nothingBuyable(product) &&
          !isBlackFridayExcludedHandle(product.handle),
      ),
    );
    return {
      key: group.key,
      heading: group.heading,
      percent: group.percent,
      note: group.note ?? null,
      products: interleave(byType, GROUP_LIMIT),
      // One product type per link: the shop clears a request for several.
      allLinks: blackFridayGroupLinks(
        group,
        SHOP_PATH,
        group.productTypes.filter((_, typeIndex) => byType[typeIndex].length),
      ),
    };
  }).filter((group) => group.products.length > 0);

  // The buyer's region's order-by dates (EU or US, as on /gifts and the
  // product pages; none elsewhere) for the lines on sale (no book nooks: not
  // in the offer), while each date is still ahead.
  const region = christmasRegionFor(context.storefront.i18n.country);
  const christmas = christmasNotices(region, requestToday(request))
    .filter((notice) => notice.line !== 'book-nooks')
    .map((notice) => ({
      line: notice.line,
      label: christmasLineLabel(notice.line, notice.region),
      date: formatOrderByDate(notice.date),
    }));

  return {
    status,
    seoUrl,
    groups,
    listed: groups.flatMap((group) => group.products),
    christmas,
    christmasRegion: region ? christmasRegionName(region) : null,
  };
}

export default function BlackFriday() {
  const {christmas, christmasRegion, groups, listed, status} =
    useLoaderData<typeof loader>();
  let eager = true;

  if (status !== 'open') {
    return (
      <div className="black-friday-page">
        <WordsHead
          blue={{label: 'Browse the shop', to: SHOP_PATH}}
          drawing="hokusai"
          name={BLACK_FRIDAY_COPY.title}
          trail={TRAIL}
        >
          <p>
            {status === 'before'
              ? BLACK_FRIDAY_COPY.before
              : BLACK_FRIDAY_COPY.ended}
          </p>
        </WordsHead>
      </div>
    );
  }

  const christmasBox =
    christmas.length && christmasRegion ? (
      <section className="black-friday-christmas" aria-labelledby="bf-xmas">
        <h2 id="bf-xmas">Order by, for Christmas in {christmasRegion}</h2>
        <dl>
          {christmas.map((notice) => (
            <div key={notice.line}>
              <dt>{notice.label}</dt>
              <dd>Order by {notice.date}</dd>
            </div>
          ))}
        </dl>
        <p>
          Estimates for delivery by 24 December, not guarantees. Each product
          page shows its own delivery time.
        </p>
      </section>
    ) : null;

  return (
    <div className="black-friday-page">
      <Analytics.CollectionView
        data={{
          collection: {handle: 'black-friday', id: 'gallery:black-friday'},
        }}
        customData={{products: buildCollectionAnalyticsProducts(listed)}}
      />

      <WordsHead
        blue={{label: 'Browse the shop', to: SHOP_PATH}}
        drawing="hokusai"
        name={BLACK_FRIDAY_COPY.title}
        trail={TRAIL}
        yellow={BLACK_FRIDAY_COPY.dates}
      >
        <dl className="black-friday-offer">
          <div>
            <dt>20% off</dt>
            <dd>{BLACK_FRIDAY_COPY.twenty}</dd>
          </div>
          <div>
            <dt>10% off</dt>
            <dd>{BLACK_FRIDAY_COPY.ten}</dd>
          </div>
        </dl>
      </WordsHead>
      {groups.length > 1 ? (
        <nav className="black-friday-jump" aria-label="Offer groups">
          <ul className="sp-chips">
            {groups.map((group) => (
              <li key={group.key}>
                <JumpLink section={`bf-${group.key}`}>{group.heading}</JumpLink>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      <p className="black-friday-small">
        {BLACK_FRIDAY_COPY.cart} {BLACK_FRIDAY_COPY.excluded}
      </p>

      {groups.map((group, index) => (
        <Fragment key={group.key}>
          <section
            className="sp-line black-friday-group"
            id={`bf-${group.key}`}
            aria-labelledby={`bf-${group.key}-heading`}
          >
            <div className="sp-line-head">
              <h2 id={`bf-${group.key}-heading`}>{group.heading}</h2>
              <p>
                {group.percent}% off{group.note ? `. ${group.note}` : ''}
              </p>
              <div className="sp-line-links">
                {group.allLinks.map((link) => (
                  <Link
                    className="text-link"
                    key={link.url}
                    to={link.url}
                    prefetch="intent"
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
            </div>
            <div className="product-grid compact-grid">
              {group.products.map((product) => {
                const loading = eager ? 'eager' : 'lazy';
                eager = false;
                return (
                  <ClaraProductCard
                    key={product.handle}
                    product={product}
                    loading={loading}
                  />
                );
              })}
            </div>
          </section>
          {/* Pieces first: the order-by dates follow the first group, so a
              visitor from an ad sees products on the first screen. */}
          {index === 0 ? christmasBox : null}
        </Fragment>
      ))}

      {groups.length === 0 ? (
        <p className="black-friday-lead">
          These pieces are briefly unavailable.{' '}
          <Link className="text-link" to={SHOP_PATH}>
            Browse the shop
          </Link>
        </p>
      ) : null}
      {groups.length === 0 ? christmasBox : null}
    </div>
  );
}

/**
 * One aliased `products(query:)` field per product type of each offer group
 * (`g<group>_<type>` in BLACK_FRIDAY_GROUPS order), best sellers first.
 * Built from the groups, so it is not a codegen document; the loader types
 * it.
 */
const BLACK_FRIDAY_GROUPS_QUERY = `
  query BlackFridayGroups(
    $country: CountryCode
    $language: LanguageCode
  ) @inContext(country: $country, language: $language) {
    ${BLACK_FRIDAY_GROUPS.flatMap((group, index) =>
      group.productTypes.map(
        (type, typeIndex) =>
          `g${index}_${typeIndex}: products(first: ${
            group.productTypes.length > 1 ? MIXED_TYPE_LIMIT : GROUP_LIMIT
          }, sortKey: BEST_SELLING, query: ${JSON.stringify(
            productTypeQuery(type),
          )}) { nodes { ...ClaraProductCard } }`,
      ),
    ).join('\n    ')}
  }
  ${PRODUCT_CARD_FRAGMENT}`;
