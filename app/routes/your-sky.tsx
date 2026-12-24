import {Analytics, getSelectedProductOptions} from '@shopify/hydrogen';
import {Link, useLoaderData} from 'react-router';
import type {Route} from './+types/your-sky';
import {InkArrow} from '~/components/InkMark';
import {
  SkyStudio,
  type StudioProduct,
  type StudioVariant,
} from '~/components/SkyStudio';
import {ChristmasOrderBy} from '~/components/ChristmasOrderBy';
import {JumpLink} from '~/components/JumpLink';
import {ItalicEnd, PageHead} from '~/components/PageHead';
import {StructuredData} from '~/components/StructuredData';
import {
  christmasLineFor,
  christmasRegionFor,
  requestToday,
} from '~/lib/christmasDelivery';
import {loadFeaturePage} from '~/lib/featurePageLoader';
import {type FeaturePicture, YOUR_SKY_PAGE} from '~/lib/featurePages';
import {SKY_PRESET_EVENT} from '~/lib/sky/configuratorState';
import {cheapestPrice, formatMoney, type MoneyAmount} from '~/lib/money';
import {PRODUCT_CARD_FRAGMENT} from '~/lib/productCardFragment';
import {PRODUCT_VARIANT_FRAGMENT} from '~/lib/productVariantFragment';
import {breadcrumbSchema, buildSeoMeta, productSchema} from '~/lib/seo';
import {countryPhrase, structuredDataView} from '~/lib/deliveryReach';
import {withVariantReach} from '~/lib/deliveryReach.server';
import {readsUsDelivery, STOREFRONT_ORIGIN} from '~/lib/storefrontBasics';
import productStyles from '~/styles/product-page.css?url';
import styles from '~/styles/your-sky.css?url';

const page = YOUR_SKY_PAGE;

type FeatureProduct = StudioProduct & {
  description: string;
  selectedOrFirstAvailableVariant?: StudioVariant | null;
  priceRange?: {
    minVariantPrice?: MoneyAmount;
    maxVariantPrice?: MoneyAmount;
  };
};

export const links: Route.LinksFunction = () => [
  {rel: 'stylesheet', href: productStyles},
  {rel: 'stylesheet', href: styles},
];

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
    // Unframed prints ship to the US (Storefront readback, 2026-10-18).
    usDelivery: readsUsDelivery({
      buyerCountry: context.storefront.i18n.country,
    }),
  };
}

export default function YourSkyPage() {
  const {
    buyerCountry,
    christmasToday,
    deliveryCountry,
    product,
    seoUrl,
    usDelivery,
  } = useLoaderData<typeof loader>();
  // Your Sky ships to the buyer when any print does (framed ones reach fewer
  // countries than unframed ones).
  const shipsToBuyer = product.variants.nodes.some(
    (variant) => variant.availableForSale,
  );
  // Structured data follows a US buyer's market when a print ships there,
  // else the default market (see products.$handle).
  const schema = structuredDataView<StudioVariant>(
    buyerCountry,
    product.variants.nodes,
  );
  const schemaVariants = schema.variants;
  // US buyers read the live USD price of the cheapest print they can buy.
  const usFrom = usDelivery ? cheapestPrice(product.variants.nodes) : null;
  const heroPriceLine =
    usFrom && page.hero.usPriceLine
      ? page.hero.usPriceLine.replace('{price}', formatMoney(usFrom))
      : page.hero.priceLine;
  // The price stands in the yellow plane, what it buys beside the words.
  const [fromPrice, ...facts] = heroPriceLine.split(' · ');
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

      <PageHead
        line={page.hero.eyebrow}
        name={<ItalicEnd>{page.hero.headline}</ItalicEnd>}
        picture={{
          ...page.hero.image,
          focus: '78% 50%',
          phoneUpTo: 720,
        }}
        pieces={{count: fromPrice}}
        story={{label: page.hero.cta, section: 'design'}}
        trail={[
          {label: 'Shop', to: '/collections/all'},
          {label: page.navLabel},
        ]}
      >
        <div className="your-sky-words">
          <p>{page.hero.sub}</p>
          {facts.length ? (
            <p className="your-sky-facts">{facts.join(', ')}</p>
          ) : null}
          <ChristmasOrderBy
            line={shipsToBuyer ? christmasLineFor(product) : null}
            region={christmasRegionFor(buyerCountry)}
            today={christmasToday}
          />
        </div>
      </PageHead>

      <SkyStudio
        basePath={page.path}
        countryCode={buyerCountry}
        deliveryCountry={deliveryCountry}
        eyebrow={page.studio.eyebrow}
        heading={page.studio.heading}
        note={page.studio.note}
        product={product}
        selectedVariant={selectedVariant}
      />

      <section
        aria-labelledby="your-sky-occasions"
        className="sp-line your-sky-occasions"
      >
        <h2 id="your-sky-occasions">
          For the nights <i>worth keeping</i>
        </h2>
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
                <Picture
                  image={occasion.image}
                  sizes="(max-width: 720px) 76vw, 31vw"
                />
                <h3>{occasion.title}</h3>
                <p>{occasion.line}</p>
                <span className="your-sky-occasion-cta">
                  Start with this sky
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-labelledby="your-sky-closer"
        className="your-sky-closer"
      >
        <Picture
          image={page.closer.image}
          sizes="(max-width: 900px) 100vw, 66vw"
        />
        <div>
          <h2 id="your-sky-closer">
            <ItalicEnd>{page.closer.heading}</ItalicEnd>
          </h2>
          <p>{page.closer.body}</p>
        </div>
      </section>

      <section
        aria-labelledby="your-sky-hours"
        className="sp-line your-sky-hours"
      >
        <h2 id="your-sky-hours">
          <ItalicEnd>{page.hours.heading}</ItalicEnd>
        </h2>
        <p>{page.hours.line}</p>
        <ul>
          {page.hours.skies.map((sky) => (
            <li key={sky.time}>
              <Picture
                image={sky.image}
                sizes="(max-width: 720px) 48vw, 24vw"
              />
              <p>
                <strong>{sky.time}</strong> {sky.name}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="your-sky-how" className="sp-line your-sky-how">
        <h2 id="your-sky-how">
          How it is <i>made</i>
        </h2>
        <dl className="sp-facts">
          {page.how.map((item) => (
            <div key={item.title}>
              <dt>{item.title}</dt>
              <dd>{usDelivery && item.usBody ? item.usBody : item.body}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="your-sky-faq" className="sp-line your-sky-faq">
        <h2 id="your-sky-faq">
          Good to <i>know</i>
        </h2>
        {page.faq.map((item) => (
          <details key={item.q}>
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
      </section>

      <nav aria-label="What next" className="your-sky-close">
        <JumpLink className="sf-plane sf-plane--yellow" section="design">
          <span>{page.closing}</span>
          <span aria-hidden="true">↑</span>
        </JumpLink>
        <Link className="sf-plane sf-plane--blue" to="/collections/all">
          <span>Prefer the prints? Browse the collection</span>
          <InkArrow />
        </Link>
      </nav>
    </div>
  );
}

function Picture({
  image: {alt, phone, ...image},
  sizes,
}: {
  image: FeaturePicture;
  sizes: string;
}) {
  const picture = (
    <img {...image} alt={alt} decoding="async" loading="lazy" sizes={sizes} />
  );
  return phone ? (
    <picture>
      <source media="(max-width: 720px)" sizes="100vw" srcSet={phone} />
      {picture}
    </picture>
  ) : (
    picture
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
