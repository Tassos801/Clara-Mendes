import {Link, useLoaderData} from 'react-router';
import type {Route} from './+types/book-nooks';
import {
  BookNookCard,
  type BookNookStorefrontProduct,
} from '~/components/BookNookCard';
import {PageHead} from '~/components/PageHead';
import {
  BOOK_NOOK_PRODUCT_TYPE,
  BOOK_NOOKS_PATH,
  bookNookDeliveryPhrase,
  bookNookThemePath,
  bookNookThemesInUse,
  buildBookNookShelf,
  getBookNookTheme,
  releasedBookNooks,
} from '~/lib/bookNooks';
import {curatedImages, curatedImageSrcSet} from '~/lib/curatedProducts';
import {withDeliveryReach} from '~/lib/deliveryReach.server';
import {formatMoney} from '~/lib/money';
import {buildSeoMeta} from '~/lib/seo';
import {STOREFRONT_ORIGIN} from '~/lib/storefrontBasics';
import styles from '~/styles/book-nooks.css?url';

export const links: Route.LinksFunction = () => [
  {rel: 'stylesheet', href: styles},
];

export const meta: Route.MetaFunction = ({data}) => {
  const theme = data?.theme;
  return buildSeoMeta({
    description: theme
      ? `${theme.title} book nooks: ${theme.note} DIY miniature worlds for your bookshelf, curated by Clara Mendes.`
      : 'Book nooks are miniature worlds you build by hand and slide between your books. DIY kits curated by Clara Mendes, filed by theme.',
    image: data?.shareImage
      ? `${STOREFRONT_ORIGIN}${data.shareImage}`
      : undefined,
    title: theme
      ? `${theme.title} Book Nooks | Clara Mendes`
      : 'Book Nooks — Small Worlds for Your Shelf | Clara Mendes',
    // Theme views are filters of one page, not separate pages.
    url: `${STOREFRONT_ORIGIN}${BOOK_NOOKS_PATH}`,
  });
};

export async function loader({context, request}: Route.LoaderArgs) {
  const nooks = releasedBookNooks();
  if (!nooks.length) throw new Response('Not found', {status: 404});

  const data = await context.storefront.query(BOOK_NOOKS_QUERY, {
    variables: {query: `product_type:"${BOOK_NOOK_PRODUCT_TYPE}"`},
  });
  // Shopify returns only products published to this channel; the registry
  // decides which of those are released, and in what order they shelve.
  // A kit that doesn't ship to the buyer says so instead of "Sold out".
  const shelf = buildBookNookShelf<BookNookStorefrontProduct>(
    await withDeliveryReach(context.storefront, data.products.nodes),
  );
  if (!shelf.length) throw new Response('Not found', {status: 404});

  const theme = getBookNookTheme(
    new URL(request.url).searchParams.get('theme'),
  );
  const prices = shelf.map(({product}) => product.priceRange.minVariantPrice);
  const lowest = prices.reduce((min, price) =>
    Number(price.amount) < Number(min.amount) ? price : min,
  );
  const lead = shelf[0];
  const leadImages = curatedImages(lead.nook.handle);

  return {
    delivery: bookNookDeliveryPhrase(),
    fromPrice: formatMoney(lowest),
    hasPriceRange: prices.some((price) => price.amount !== lowest.amount),
    hero: {
      handle: lead.product.handle,
      image: leadImages[1] ?? leadImages[0] ?? null,
      name: lead.nook.name ?? lead.product.title,
    },
    shareImage: leadImages[1]?.url ?? leadImages[0]?.url ?? null,
    shelf: theme ? shelf.filter(({nook}) => nook.theme === theme.slug) : shelf,
    theme,
    themes: bookNookThemesInUse(),
    total: shelf.length,
  };
}

const RITUAL = [
  {
    title: 'Choose a world',
    copy: 'Libraries, streets, gardens and stranger places. Each kit is one small room, filed here by theme.',
  },
  {
    title: 'Build it slowly',
    copy: 'Wooden pieces assembled by hand over an evening or two. Every kit lists its pieces, size and the supplier’s build-time estimate.',
  },
  {
    title: 'Shelve it',
    copy: 'Slide the finished scene between your books. Kits with lighting glow softly in the gap; each listing says how it is lit.',
  },
];

export default function BookNooks() {
  const {
    delivery,
    fromPrice,
    hasPriceRange,
    hero,
    shelf,
    theme,
    themes,
    total,
  } = useLoaderData<typeof loader>();

  return (
    <div className="nook-page">
      <PageHead
        name={
          <>
            Small worlds <i>for your shelf</i>
          </>
        }
        picture={
          hero.image
            ? {
                alt: hero.image.altText ?? hero.name,
                focus: '50% 62%',
                height: hero.image.height ?? 1500,
                sizes: '(max-width: 980px) 100vw, 56vw',
                src: hero.image.url,
                srcSet: curatedImageSrcSet(hero.image.url),
                width: hero.image.width ?? 1200,
              }
            : null
        }
        pieces={{
          count: `${total} ${total === 1 ? 'world' : 'worlds'}${hasPriceRange ? '' : `, ${fromPrice} each`}`,
          from: hasPriceRange ? fromPrice : null,
        }}
        story={{label: 'How one comes together', section: 'nook-ritual'}}
        trail={
          theme
            ? [
                {label: 'Shop', to: '/collections/all'},
                {label: 'Book Nooks', to: BOOK_NOOKS_PATH},
                {label: theme.title},
              ]
            : [{label: 'Shop', to: '/collections/all'}, {label: 'Book Nooks'}]
        }
      >
        <div className="nook-words">
          <p>
            Miniature rooms you build by hand and slide between your books — a
            quiet project for slow evenings, and a small light that stays.
          </p>
          {delivery ? (
            <p className="nook-words__delivery">
              Delivery included {delivery}.
            </p>
          ) : null}
        </div>
      </PageHead>

      <nav className="nook-themes" aria-label="Book nook themes">
        <ul className="sp-chips">
          <li>
            <Link
              aria-current={theme ? undefined : 'page'}
              preventScrollReset
              to={BOOK_NOOKS_PATH}
            >
              All <span>{total}</span>
            </Link>
          </li>
          {themes.map((entry) => (
            <li key={entry.slug}>
              <Link
                aria-current={theme?.slug === entry.slug ? 'page' : undefined}
                preventScrollReset
                to={bookNookThemePath(entry.slug)}
              >
                {entry.title} <span>{entry.count}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <section
        className="nook-collection"
        aria-label={theme ? `${theme.title} book nooks` : 'All book nooks'}
      >
        <h2 className="sr-only">
          {theme ? `${theme.title} book nooks` : 'All book nooks'}
        </h2>
        {theme ? <p className="nook-collection__note">{theme.note}</p> : null}
        {shelf.length ? (
          <div className="nook-grid">
            {shelf.map(({nook, number, product}, index) => (
              <BookNookCard
                key={nook.handle}
                loading={index < 4 ? 'eager' : 'lazy'}
                nook={nook}
                number={number}
                product={product}
              />
            ))}
            {!theme && total < 4 ? (
              <div className="nook-slot">
                <strong>More worlds are on their way.</strong>
                <p>
                  Each kit joins the shelf once its supplier, delivery and price
                  have been checked.
                </p>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="nook-collection__empty">
            No kits in this theme yet.{' '}
            <Link className="text-link" to={BOOK_NOOKS_PATH}>
              See every book nook
            </Link>
          </p>
        )}
      </section>

      <section
        className="sp-line nook-ritual"
        id="nook-ritual"
        aria-labelledby="nook-ritual-title"
      >
        <div className="sp-line-head">
          <h2 id="nook-ritual-title">
            How a book nook <i>comes together</i>
          </h2>
        </div>
        <ol>
          {RITUAL.map((step) => (
            <li key={step.title}>
              <h3>{step.title}</h3>
              <p>{step.copy}</p>
            </li>
          ))}
        </ol>
      </section>

      <aside className="sp-line nook-delivery" aria-label="Book nook delivery">
        <div className="sp-line-head">
          <h2>
            How it <i>arrives</i>
          </h2>
          <Link className="text-link" to="/policies/shipping-policy">
            Shipping policy
          </Link>
        </div>
        <p>
          Kits ship from our fulfilment partner, separately from anything else
          in your order.
          {delivery ? ` Delivery is included ${delivery}.` : ''} Each listing
          shows its own processing and delivery estimates.
        </p>
      </aside>
    </div>
  );
}

const BOOK_NOOKS_QUERY = `#graphql
  query BookNooks(
    $country: CountryCode
    $language: LanguageCode
    $query: String!
  ) @inContext(country: $country, language: $language) {
    products(first: 50, query: $query) {
      nodes {
        id
        handle
        title
        availableForSale
        priceRange {
          minVariantPrice {
            amount
            currencyCode
          }
        }
      }
    }
  }
` as const;
