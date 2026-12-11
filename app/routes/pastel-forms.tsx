import {useState} from 'react';
import {Link, useLoaderData} from 'react-router';
import {Money} from '@shopify/hydrogen';
import type {Route} from './+types/pastel-forms';
import catalog from '../../data/pastel-plant-pots.json';
import {buildSeoMeta} from '~/lib/seo';
import {STOREFRONT_ORIGIN} from '~/lib/storefrontBasics';
import {isReleasedProductHandle} from '~/lib/catalogFilters';
import {withDeliveryReach} from '~/lib/deliveryReach.server';
import {
  ClaraProductCard,
  type ClaraCardProduct,
} from '~/components/ClaraProductCard';
import {productArtistFullName} from '~/lib/artistShops';
import {PLANT_POTS_QUERY, museumPotsInOrder} from '~/lib/plantPots';
import {PRODUCT_CARD_FRAGMENT} from '~/lib/productCardFragment';
import styles from '~/styles/pastel-forms.css?url';

export const links: Route.LinksFunction = () => [
  {rel: 'stylesheet', href: styles},
];
export const meta: Route.MetaFunction = () =>
  buildSeoMeta({
    title: 'Ceramic Plant Pots with Museum Art | Clara Mendes',
    description:
      'Small glossy ceramic plant pots printed to order, wrapped in museum masterpieces, and the four Pastel Forms designs in blush, sage, blue and butter.',
    url: `${STOREFRONT_ORIGIN}/pastel-forms`,
  });

export async function loader({context}: Route.LoaderArgs) {
  // Shopify returns null for Drafts and products unpublished from this channel.
  const [data, pots] = await Promise.all([
    context.storefront.query(PASTEL_PRODUCTS_QUERY),
    context.storefront.query(MUSEUM_POTS_QUERY, {
      variables: {query: PLANT_POTS_QUERY},
    }),
  ]);
  const released = [data.blush, data.sage, data.blue, data.butter].filter(
    (product): product is NonNullable<typeof product> =>
      Boolean(product && isReleasedProductHandle(product.handle)),
  );
  // Only the museum pots on sale, in catalogue order (lib/plantPots.ts).
  const museum = museumPotsInOrder(pots.products.nodes as ClaraCardProduct[]);
  // The pots don't ship to every country (not the US): say so, not "Sold out".
  const [products, museumPots] = await Promise.all([
    withDeliveryReach(context.storefront, released),
    withDeliveryReach(context.storefront, museum),
  ]);
  return {
    museumPots: museumPots.map((product) => ({
      byline: productArtistFullName(product.handle, product.tags),
      product,
    })),
    products,
  };
}

const POT_DELIVERY =
  'Pot-only orders: €6.99 shipping across the EU and €11.99 to most other countries (not the US). Sent from the UK by untracked post. Import taxes, duties and carrier fees may be payable on delivery and are not included. Checkout may use the local-currency equivalent.';

export default function PastelForms() {
  const {museumPots, products} = useLoaderData<typeof loader>();
  const [selected, setSelected] = useState(catalog.designs[0]);
  const product = products.find((item) => item?.handle === selected.handle);
  // The museum pots lead; the Pastel Forms mockups follow below them.
  const museumFirst = museumPots.length > 0;
  return (
    <div className="pastel-forms">
      <header className="pastel-forms__heading">
        <p className="eyebrow">Clara Mendes / Ceramic plant pots</p>
        <h1>Plant pots</h1>
        <p>
          {museumFirst
            ? 'Museum masterpieces wrapped around a small glossy pot, printed to order.'
            : 'Small pots. Soft colour. A little room to grow.'}
        </p>
      </header>
      {museumFirst ? (
        <section
          className="pastel-forms__museum"
          id="museum-pots"
          aria-labelledby="museum-pots-title"
        >
          <div className="section-heading-row">
            <h2 id="museum-pots-title">Museum pots</h2>
            <p>
              Glossy ceramic, 9 cm × 10.2 cm, with a drainage hole. Plant and
              saucer not included.
            </p>
          </div>
          <div className="product-grid compact-grid">
            {museumPots.map(({byline, product: pot}, index) => (
              <ClaraProductCard
                byline={byline}
                key={pot.id}
                loading={index < 3 ? 'eager' : 'lazy'}
                priority={index < 3}
                product={pot}
              />
            ))}
          </div>
          <p className="pastel-forms__delivery">{POT_DELIVERY}</p>
        </section>
      ) : null}
      <section
        className="pastel-forms__pastel"
        id="pastel-forms"
        aria-labelledby="pastel-forms-title"
      >
        <div className="section-heading-row">
          <h2 id="pastel-forms-title">Pastel Forms</h2>
          <p>Four of our own designs in soft colour.</p>
        </div>
        <div className="pastel-forms__product">
          <figure className="pastel-forms__image">
            <img
              src={`/images/pastel-plant-pots/${selected.id}.w1200.jpg`}
              alt={`${selected.title} pastel ceramic plant pot design mockup`}
              width={1200}
              height={1200}
              loading={museumFirst ? 'lazy' : 'eager'}
              fetchPriority={museumFirst ? undefined : 'high'}
            />
            <figcaption>
              Design mockup. Final printed colours may vary.
            </figcaption>
          </figure>
          <div className="pastel-forms__details">
            <p className="pastel-forms__availability">
              {product
                ? product.availableForSale
                  ? 'Made to order'
                  : product.notShippedTo
                    ? `Doesn't ship to ${product.notShippedTo}`
                    : 'Sold out'
                : 'Coming soon'}
            </p>
            <div aria-live="polite" aria-atomic="true">
              <h3 id="pastel-design-title">{selected.title}</h3>
              <p className="pastel-forms__story">{selected.story}</p>
            </div>
            <div
              className="pastel-forms__swatches"
              role="group"
              aria-label="Artwork"
            >
              {catalog.designs.map((design) => (
                <button
                  key={design.id}
                  type="button"
                  title={design.title}
                  aria-label={design.title}
                  aria-pressed={selected.id === design.id}
                  onClick={() => setSelected(design)}
                  style={{
                    backgroundColor: design.background,
                    color: design.accent,
                  }}
                >
                  <span aria-hidden="true" />
                </button>
              ))}
            </div>
            <dl className="pastel-forms__specs">
              <div>
                <dt>Material</dt>
                <dd>Glossy ceramic</dd>
              </div>
              <div>
                <dt>Size</dt>
                <dd>9 cm diameter × 10.2 cm high</dd>
              </div>
              <div>
                <dt>Details</dt>
                <dd>Drainage hole, white rim and interior</dd>
              </div>
            </dl>
            <p className="pastel-forms__note">
              One pot. Plant and saucer not included.
            </p>
            {product ? (
              <>
                <p className="pastel-forms__price">
                  <Money as="span" data={product.priceRange.minVariantPrice} />
                </p>
                <Link
                  className="primary-button"
                  to={`/products/${product.handle}`}
                >
                  View {selected.title}
                </Link>
                {museumFirst ? null : (
                  <p className="pastel-forms__delivery">{POT_DELIVERY}</p>
                )}
              </>
            ) : (
              <Link className="text-link" to="/contact">
                Ask about availability
              </Link>
            )}
          </div>
        </div>
        <div className="pastel-forms__series">
          <div className="section-heading-row">
            <h3 id="pastel-series-title">Four quiet characters</h3>
            <p>Blush, sage, blue and butter.</p>
          </div>
          <img
            src="/images/pastel-plant-pots/series.w1536.jpg"
            srcSet="/images/pastel-plant-pots/series.w960.jpg 960w, /images/pastel-plant-pots/series.w1536.jpg 1536w"
            sizes="(max-width: 700px) calc(100vw - 72px), 1160px"
            alt="Design mockups of the four Pastel Forms ceramic plant pots"
            width={1536}
            height={1024}
            loading="lazy"
          />
          <p className="pastel-forms__caption">Pastel Forms / The series</p>
        </div>
      </section>
    </div>
  );
}

const PASTEL_PRODUCTS_QUERY = `#graphql
  fragment PastelProduct on Product {
    id
    handle
    availableForSale
    priceRange { minVariantPrice { amount currencyCode } }
  }
  query PastelProducts($country: CountryCode, $language: LanguageCode)
    @inContext(country: $country, language: $language) {
    blush: product(handle: "blush-arc-pastel-plant-pot") { ...PastelProduct }
    sage: product(handle: "sage-stem-pastel-plant-pot") { ...PastelProduct }
    blue: product(handle: "blue-drift-pastel-plant-pot") { ...PastelProduct }
    butter: product(handle: "butter-sun-pastel-plant-pot") { ...PastelProduct }
  }
` as const;

// Every plant pot (one Shopify type); the loader keeps the museum ones.
const MUSEUM_POTS_QUERY = `#graphql
  query MuseumPlantPots(
    $country: CountryCode
    $language: LanguageCode
    $query: String!
  ) @inContext(country: $country, language: $language) {
    products(first: 100, query: $query) {
      nodes {
        ...ClaraProductCard
      }
    }
  }
  ${PRODUCT_CARD_FRAGMENT}
` as const;
