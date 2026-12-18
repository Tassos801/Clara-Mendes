import {Image} from '@shopify/hydrogen';
import {Link, useLoaderData} from 'react-router';
import type {Route} from './+types/sets';
import {StructuredData} from '~/components/StructuredData';
import {countryPhrase} from '~/lib/deliveryReach';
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

      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/collections/all">Shop</Link>
        <span aria-hidden="true">›</span>
        <span>{SETS_PAGE_COPY.title}</span>
      </nav>

      <header className="sets-header">
        <p className="eyebrow">{SETS_PAGE_COPY.eyebrow}</p>
        <h1>{SETS_PAGE_COPY.title}</h1>
        <p className="sets-lead">{SETS_PAGE_COPY.lead}</p>
        <p className="sets-rule">{HOME_SET_RULE_LINE}</p>
      </header>

      {sets.length > 0 ? (
        <ul className="sets-grid">
          {sets.map((set, index) => (
            <li key={set.path}>
              <Link className="set-card" to={set.path} prefetch="intent">
                <span className="set-card-pictures">
                  {set.members.map((member) =>
                    member.image ? (
                      <Image
                        key={member.handle}
                        data={member.image}
                        alt={member.image.altText || member.title}
                        aspectRatio="1/1"
                        loading={index < 2 ? 'eager' : 'lazy'}
                        sizes="(max-width: 720px) 30vw, 190px"
                      />
                    ) : null,
                  )}
                </span>
                <span className="set-card-name">{set.name}</span>
                {set.artistName ? (
                  <span className="set-card-artist">{set.artistName}</span>
                ) : null}
                <span className="set-card-pieces">
                  {set.members.map((member) => member.piece).join(' · ')}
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

      <style suppressHydrationWarning>{setsCss}</style>
    </div>
  );
}

const setsCss = `
.sets-header {
  max-width: 62ch;
  margin: clamp(14px, 3vw, 30px) 0 clamp(22px, 4vw, 40px);
}

.sets-header h1 {
  margin: 0 0 12px;
}

.sets-lead {
  margin: 0 0 8px;
  font-size: var(--text-lg, 1.1rem);
}

.sets-rule {
  margin: 0;
  font-size: var(--text-sm);
  opacity: 0.8;
}

.sets-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
  gap: clamp(22px, 3vw, 38px) clamp(16px, 2.4vw, 28px);
  list-style: none;
  margin: 0;
  padding: 0;
}

.set-card {
  display: grid;
  gap: 4px;
  color: inherit;
  text-decoration: none;
}

.set-card-pictures {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  margin-bottom: 8px;
}

.set-card-pictures img {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 1 / 1;
  object-fit: cover;
  border-radius: 10px;
}

.set-card-name {
  font: 400 clamp(1.15rem, 1.8vw, 1.4rem)/1.2 var(--serif);
  letter-spacing: -0.02em;
}

.set-card:hover .set-card-name {
  text-decoration: underline;
  text-underline-offset: 0.15em;
}

.set-card-artist,
.set-card-pieces {
  font-size: var(--text-sm);
  opacity: 0.75;
}

.set-card-price {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 10px;
  margin-top: 4px;
  font-variant-numeric: tabular-nums;
}

.set-card-price strong {
  font-weight: 600;
}

.set-card-price s {
  opacity: 0.65;
  font-size: var(--text-sm);
}

.set-card-saving {
  padding: 2px 9px;
  border-radius: 999px;
  background: rgba(63, 98, 18, 0.12);
  color: #2f4a0e;
  font-size: var(--text-xs);
  font-weight: 600;
}

.sets-empty {
  margin: 0 0 40px;
}

.sets-empty p {
  margin: 0;
}

.sets-empty .sets-empty-links {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 26px;
  margin-top: 14px;
}
`;
