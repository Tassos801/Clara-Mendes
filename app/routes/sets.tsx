import {Image} from '@shopify/hydrogen';
import {Link, useLoaderData} from 'react-router';
import type {Route} from './+types/sets';
import {PageHead} from '~/components/PageHead';
import {StructuredData} from '~/components/StructuredData';
import {countryPhrase} from '~/lib/deliveryReach';
import {GIFTS_PATH} from '~/lib/giftPage';
import {
  HOME_SET_RULE_LINE,
  HOME_SETS_PATH,
  homeSetPurchase,
  SETS_PAGE_COPY,
} from '~/lib/homeSetPricing';
import {loadHomeSets} from '~/lib/homeSets.server';
import {formatMoney} from '~/lib/money';
import {breadcrumbSchema, buildSeoMeta, getCanonicalUrl} from '~/lib/seo';
import {STOREFRONT_ORIGIN} from '~/lib/storefrontBasics';
import styles from '~/styles/sets-gifts.css?url';

export const links: Route.LinksFunction = () => [
  {rel: 'stylesheet', href: styles},
];

/** Our own photograph of the pieces together, also on /collections/all. */
const ROOM_PICTURE = {
  alt: 'A living room with a throw, a cushion and a mug printed with museum works',
  height: 1180,
  src: '/images/shop-front/one-room.jpg',
  srcSet:
    '/images/shop-front/one-room-800.jpg 800w, /images/shop-front/one-room.jpg 1536w',
  width: 1536,
};

export const meta: Route.MetaFunction = ({data}) =>
  buildSeoMeta({
    description: SETS_PAGE_COPY.metaDescription,
    image: data?.shareImage ?? undefined,
    title: SETS_PAGE_COPY.seoTitle,
    url: data?.seoUrl ?? `${STOREFRONT_ORIGIN}${HOME_SETS_PATH}`,
  });

export async function loader({context, request}: Route.LoaderArgs) {
  const {storefront} = context;
  // A failed read still renders the page, with its own message and a way
  // back to the shop: it must not tell the buyer that no set ships to them.
  let readFailed = false;
  const sets = await loadHomeSets(storefront).catch((error: unknown) => {
    readFailed = true;
    console.error(
      'sets: the product read failed; the page shows its retry message.',
      error,
    );
    return [];
  });
  return {
    countryPhrase: countryPhrase(storefront.i18n.country),
    readFailed,
    seoUrl: getCanonicalUrl(request, HOME_SETS_PATH),
    shareImage: sets[0]?.members[0]?.image?.url ?? null,
    sets: sets.flatMap((set) => {
      const built = homeSetPurchase(set.members);
      return built ? [{...set, price: built.price}] : [];
    }),
  };
}

export default function Sets() {
  const {
    countryPhrase: country,
    readFailed,
    seoUrl,
    sets,
  } = useLoaderData<typeof loader>();
  const shopUrl = new URL('/collections/all', seoUrl).toString();

  return (
    <div className="collection-page sets-page">
      <StructuredData
        data={[
          breadcrumbSchema({
            items: [
              {name: 'Shop', url: shopUrl},
              {name: SETS_PAGE_COPY.title, url: seoUrl},
            ],
          }),
          {
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            name: SETS_PAGE_COPY.title,
            itemListElement: sets.map((set, index) => ({
              '@type': 'ListItem',
              position: index + 1,
              name: set.name,
              url: new URL(set.path, seoUrl).toString(),
            })),
          },
        ]}
      />

      <PageHead
        name={
          <>
            Art sets for the <i>sofa</i>
          </>
        }
        picture={ROOM_PICTURE}
        pieces={{
          count: sets.length
            ? `${sets.length} ${sets.length === 1 ? 'set' : 'sets'}`
            : SETS_PAGE_COPY.navLabel,
          from: sets.length
            ? formatMoney(
                sets.reduce(
                  (lowest, {price}) =>
                    Number(price.total.amount) < Number(lowest.amount)
                      ? price.total
                      : lowest,
                  sets[0].price.total,
                ),
              )
            : null,
        }}
        story={{label: 'Gifts by price', to: GIFTS_PATH}}
        trail={[
          {label: 'Shop', to: '/collections/all'},
          {label: SETS_PAGE_COPY.navLabel},
        ]}
      >
        <div className="sets-words">
          <p>{SETS_PAGE_COPY.lead}</p>
          <p className="sets-rule">{HOME_SET_RULE_LINE}</p>
        </div>
      </PageHead>

      {sets.length > 0 ? (
        <ul className="sets-grid">
          {sets.map((set, index) => (
            <li key={set.path}>
              <Link className="set-card" to={set.path} prefetch="intent">
                <span className="set-card-pictures">
                  {set.members.map((member, piece) =>
                    member.image ? (
                      <Image
                        key={member.handle}
                        data={member.image}
                        alt={member.image.altText || member.title}
                        aspectRatio="1/1"
                        loading={index < 2 ? 'eager' : 'lazy'}
                        sizes={
                          piece === 0
                            ? '(max-width: 720px) 62vw, (max-width: 1100px) 32vw, 300px'
                            : '(max-width: 720px) 31vw, (max-width: 1100px) 16vw, 150px'
                        }
                      />
                    ) : null,
                  )}
                </span>
                <span className="set-card-name">{set.name}</span>
                <span className="set-card-words">
                  {set.artistName ? (
                    <span className="set-card-artist">{set.artistName}</span>
                  ) : null}
                  <span className="set-card-pieces">
                    {set.members.map((member) => member.piece).join(' · ')}
                  </span>
                </span>
                <span className="set-card-price">
                  <strong>{formatMoney(set.price.total)}</strong>
                  <s>
                    <span className="sr-only">Separately </span>
                    {formatMoney(set.price.full)}
                  </s>
                  <span className="set-card-saving">
                    Save {formatMoney(set.price.saving)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : readFailed ? (
        <div className="sets-empty" role="status">
          <p>The sets did not load. Please try again in a moment.</p>
          <p className="sets-empty-links">
            <a className="text-link" href={HOME_SETS_PATH}>
              Try again
            </a>
            <Link className="text-link" to="/collections/all">
              Shop everything
            </Link>
          </p>
        </div>
      ) : (
        <p className="sets-empty">
          No complete set ships to {country} at the moment.{' '}
          <Link className="text-link" to="/collections/all">
            Shop everything
          </Link>
        </p>
      )}
    </div>
  );
}
