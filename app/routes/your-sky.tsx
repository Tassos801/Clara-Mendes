import {Analytics, getSelectedProductOptions} from '@shopify/hydrogen';
import {Link, useLoaderData} from 'react-router';
import type {Route} from './+types/your-sky';
import {
  SkyStudio,
  type StudioProduct,
  type StudioVariant,
} from '~/components/SkyStudio';
import {ChristmasOrderBy} from '~/components/ChristmasOrderBy';
import {JumpLink} from '~/components/JumpLink';
import {StructuredData} from '~/components/StructuredData';
import {
  christmasLineFor,
  christmasRegionFor,
  requestToday,
} from '~/lib/christmasDelivery';
import {loadFeaturePage} from '~/lib/featurePageLoader';
import {YOUR_SKY_PAGE} from '~/lib/featurePages';
import {SKY_PRESET_EVENT} from '~/lib/sky/configuratorState';
import {cheapestPrice, formatMoney, type MoneyAmount} from '~/lib/money';
import {PRODUCT_CARD_FRAGMENT} from '~/lib/productCardFragment';
import {PRODUCT_VARIANT_FRAGMENT} from '~/lib/productVariantFragment';
import {breadcrumbSchema, buildSeoMeta, productSchema} from '~/lib/seo';
import {countryPhrase, structuredDataView} from '~/lib/deliveryReach';
import {withVariantReach} from '~/lib/deliveryReach.server';
import {readsUsDelivery, STOREFRONT_ORIGIN} from '~/lib/storefrontBasics';

const page = YOUR_SKY_PAGE;

type FeatureProduct = StudioProduct & {
  description: string;
  selectedOrFirstAvailableVariant?: StudioVariant | null;
  priceRange?: {
    minVariantPrice?: MoneyAmount;
    maxVariantPrice?: MoneyAmount;
  };
};

export const meta: Route.MetaFunction = ({data}) =>
  buildSeoMeta({
    description: page.description,
    image: `${STOREFRONT_ORIGIN}${page.hero.image.src}`,
    title: page.title,
    type: 'product',
    url: data?.seoUrl ?? `${STOREFRONT_ORIGIN}${page.path}`,
  });

export async function loader({context, request}: Route.LoaderArgs) {
  // Release gate, storefront lookup and 404s live in loadFeaturePage so the
  // plain-Node tests can drive them with a product fixture.
  const feature = await loadFeaturePage<FeatureProduct>({
    page,
    env: context.env,
    selectedOptions: getSelectedProductOptions(request),
    fetchProduct: async (variables) => {
      const data = await context.storefront.query(FEATURE_PRODUCT_QUERY, {
        variables,
      });
      const product = data.product as FeatureProduct | null;
      // Framed prints don't ship everywhere the unframed ones do.
      return {
        product: product
          ? await withVariantReach(context.storefront, product)
          : null,
      };
    },
  });
  return {
    ...feature,
    buyerCountry: context.storefront.i18n.country,
    // "Today" for the Christmas order-by line (components/ChristmasOrderBy).
    christmasToday: requestToday(request),
    deliveryCountry: countryPhrase(context.storefront.i18n.country),
    // Unframed maps ship to the US (Storefront readback, 2026-10-18).
    usDelivery: readsUsDelivery({buyerCountry: context.storefront.i18n.country}),
  };
}

export default function YourSkyPage() {
  const {
    buyerCountry,
    christmasToday,
    deliveryCountry,
    product,
    seoUrl,
    skyTheme,
    usDelivery,
  } = useLoaderData<typeof loader>();
  // Your Sky ships to the buyer when any map does (framed maps reach fewer
  // countries than unframed ones).
  const shipsToBuyer = product.variants.nodes.some(
    (variant) => variant.availableForSale,
  );
  // Structured data follows a US buyer's market when the map ships there,
  // else the default market (see products.$handle).
  const schema = structuredDataView<StudioVariant>(
    buyerCountry,
    product.variants.nodes,
  );
  const schemaVariants = schema.variants;
  // US buyers read the live USD price of the cheapest map they can buy.
  const usFrom = usDelivery
    ? cheapestPrice(product.variants.nodes)
    : null;
  const heroPriceLine =
    usFrom && page.hero.usPriceLine
      ? page.hero.usPriceLine.replace('{price}', formatMoney(usFrom))
      : page.hero.priceLine;
  const selectedVariant =
    product.selectedOrFirstAvailableVariant ??
    product.variants.nodes[0] ??
    null;

  return (
    <div className="your-sky-page">
      {selectedVariant ? (
        <Analytics.ProductView
          data={{
            products: [
              {
                id: product.id,
                price: selectedVariant.price.amount,
                productType: product.productType || undefined,
                quantity: 1,
                sku: selectedVariant.sku || undefined,
                title: product.title,
                variantId: selectedVariant.id,
                variantTitle: selectedVariant.title,
                vendor: product.vendor || 'Clara Mendes',
              },
            ],
          }}
        />
      ) : null}
      <StructuredData
        data={[
          productSchema({
            availableForSale: schemaVariants.some(
              (variant) => variant.availableForSale,
            ),
            market: schema.market,
            description: page.description,
            image: `${STOREFRONT_ORIGIN}${page.hero.image.src}`,
            priceRange: product.priceRange,
            productId: product.id,
            productType: product.productType,
            sku: selectedVariant?.sku,
            title: product.title,
            url: seoUrl,
            vendor: product.vendor,
            variants: schemaVariants,
          }),
          breadcrumbSchema({
            items: [
              {name: 'Home', url: `${STOREFRONT_ORIGIN}/`},
              {name: page.navLabel, url: seoUrl},
            ],
          }),
        ]}
      />

      <section className="your-sky-hero" aria-labelledby="your-sky-headline">
        <div className="your-sky-hero-copy">
          <p className="eyebrow">{page.hero.eyebrow}</p>
          <h1 id="your-sky-headline">{page.hero.headline}</h1>
          <p className="your-sky-hero-sub">{page.hero.sub}</p>
          <p className="your-sky-hero-price">{heroPriceLine}</p>
          <ChristmasOrderBy
            line={shipsToBuyer ? christmasLineFor(product) : null}
            region={christmasRegionFor(buyerCountry)}
            today={christmasToday}
          />
          <JumpLink
            className="primary-button your-sky-hero-cta"
            section="design"
          >
            {page.hero.cta}
          </JumpLink>
        </div>
        <figure className="your-sky-hero-figure">
          <img
            src={page.hero.image.src}
            alt={page.hero.image.alt}
            width={page.hero.image.width}
            height={page.hero.image.height}
            decoding="async"
            // React 18 only knows the lowercase DOM attribute.
            {...{fetchpriority: 'high'}}
          />
        </figure>
      </section>

      <SkyStudio
        basePath={page.path}
        countryCode={buyerCountry}
        deliveryCountry={deliveryCountry}
        eyebrow={page.studio.eyebrow}
        heading={page.studio.heading}
        note={page.studio.note}
        product={product}
        selectedVariant={selectedVariant}
        theme={skyTheme}
      />

      <section className="your-sky-occasions" aria-label="Occasions">
        <p className="eyebrow">For the nights worth keeping</p>
        <ul>
          {page.occasions.map((occasion) => (
            <li key={occasion.title}>
              <a
                href="#sky-place"
                onClick={(event) => {
                  window.dispatchEvent(
                    new CustomEvent(SKY_PRESET_EVENT, {
                      detail: occasion.preset,
                    }),
                  );
                  // Scroll explicitly: the hash may already be #sky-place.
                  const field = document.getElementById('sky-place');
                  if (field) {
                    event.preventDefault();
                    field.scrollIntoView({block: 'start'});
                  }
                }}
              >
                <img
                  src={occasion.image}
                  alt=""
                  width={800}
                  height={1000}
                  loading="lazy"
                  decoding="async"
                />
                <h3>{occasion.title}</h3>
                <p>{occasion.line}</p>
                <span className="text-link your-sky-occasion-cta">
                  Start with this sky
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section className="your-sky-how" aria-label="How it is made">
        <p className="eyebrow">How it is made</p>
        <dl>
          {page.how.map((item) => (
            <div key={item.title}>
              <dt>{item.title}</dt>
              <dd>{usDelivery && item.usBody ? item.usBody : item.body}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="your-sky-faq" aria-label="Questions">
        <p className="eyebrow">Good to know</p>
        {page.faq.map((item) => (
          <details key={item.q}>
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
      </section>

      <section className="your-sky-closing">
        <h2>{page.closing}</h2>
        <JumpLink className="primary-button" section="design">
          {page.hero.cta}
        </JumpLink>
        <p>
          Prefer the prints?{' '}
          <Link to="/collections/all">Browse the collection</Link>.
        </p>
      </section>
    </div>
  );
}

const FEATURE_PRODUCT_QUERY = `#graphql
  query FeaturePageProduct(
    $country: CountryCode
    $handle: String!
    $language: LanguageCode
    $selectedOptions: [SelectedOptionInput!]!
  ) @inContext(country: $country, language: $language) {
    product(handle: $handle) {
      ...ClaraProductCard
      description
      options {
        id
        name
        optionValues {
          id
          name
        }
      }
      selectedOrFirstAvailableVariant(
        selectedOptions: $selectedOptions
        ignoreUnknownOptions: true
        caseInsensitiveMatch: true
      ) {
        ...ClaraProductVariant
      }
      variants(first: 20) {
        nodes {
          ...ClaraProductVariant
        }
      }
    }
  }
  ${PRODUCT_CARD_FRAGMENT}
  ${PRODUCT_VARIANT_FRAGMENT}
` as const;
