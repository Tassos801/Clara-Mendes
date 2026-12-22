import type {OptimisticCart} from '@shopify/hydrogen';
import {useEffect, useMemo, useState} from 'react';
import {Link} from 'react-router';
import type {CartApiQueryFragment} from 'storefrontapi.generated';
import {AddToCartButton} from '~/components/AddToCartButton';
import {useAside} from '~/components/Aside';
import type {ClaraCardProduct} from '~/components/ClaraProductCard';
import type {CartLayout} from '~/components/CartMain';
import {
  cardQuickAddMode,
  deriveCardPricing,
  formatCardPriceLabel,
} from '~/lib/productCardPricing';
import {CLASSIC_FRAME_HANDLE} from '~/lib/classicFrame';
import {curatedDisplayTitle, withCuratedImages} from '~/lib/curatedProducts';
import {isClothingProduct} from '~/lib/clothing';
import {fittingCartRecommendations} from '~/lib/cartPresentation';

const VISIBLE_RECOMMENDATIONS = 3;

type CartRecommendationsResponse = {
  products: ClaraCardProduct[];
};

/**
 * "Complete the room" ("Complete the set" for clothing) cross-sell row
 * shown inside the cart. Loads
 * related products for the items currently in the cart and lets the
 * customer add one without leaving the drawer.
 *
 * A plain fetch, not a router fetcher: the closed drawer asks on every page
 * once the cart holds something, and a router request that fails replaces
 * the whole page with the error page.
 */
export function CartRecommendations({
  cart,
  layout,
}: {
  cart: OptimisticCart<CartApiQueryFragment | null>;
  layout: CartLayout;
}) {
  const {close} = useAside();
  const [suggested, setSuggested] = useState<ClaraCardProduct[]>([]);

  const cartProductIds = useMemo(() => {
    const ids = new Set<string>();
    for (const line of cart?.lines?.nodes ?? []) {
      const productId = line.merchandise?.product?.id;
      if (productId) ids.add(productId);
    }
    return [...ids].sort();
  }, [cart?.lines?.nodes]);

  const serializedIds = cartProductIds.join(',');

  useEffect(() => {
    if (!serializedIds) return;
    const controller = new AbortController();
    void fetch(
      `/api/cart-recommendations?productIds=${encodeURIComponent(serializedIds)}`,
      {signal: controller.signal},
    )
      .then(async (response) =>
        response.ok
          ? (response.json() as Promise<CartRecommendationsResponse>)
          : null,
      )
      .then((result) => {
        if (result && !controller.signal.aborted) {
          setSuggested(result.products);
        }
      })
      .catch(() => {
        /* Suggestions are optional; a failed request leaves them out. */
      });
    return () => controller.abort();
  }, [serializedIds]);

  const inCart = new Set(cartProductIds);
  const products = fittingCartRecommendations(
    suggested,
    (cart?.lines?.nodes ?? []).map((line) => line.merchandise?.product),
  )
    .filter((product) => !inCart.has(product.id))
    .slice(0, VISIBLE_RECOMMENDATIONS);

  if (products.length === 0) return null;

  return (
    <section
      className={`cart-recs cart-recs--${layout}`}
      aria-label="Recommended additions"
    >
      <p className="cart-recs-heading">
        {products.every((product) => isClothingProduct(product))
          ? 'Complete the set'
          : 'Complete the room'}
      </p>
      <ul className="cart-recs-list">
        {products.map((product) => (
          <CartRecommendationRow
            key={product.id}
            onNavigate={layout === 'aside' ? close : undefined}
            product={product}
          />
        ))}
      </ul>
      <style suppressHydrationWarning>{recsCss}</style>
    </section>
  );
}

function CartRecommendationRow({
  onNavigate,
  product: storefrontProduct,
}: {
  onNavigate?: () => void;
  product: ClaraCardProduct;
}) {
  const product = withCuratedImages(storefrontProduct);
  const variant = product.cardVariant?.nodes?.[0];
  const isClassicFrame = product.handle === CLASSIC_FRAME_HANDLE;
  const image = isClassicFrame
    ? (product.images?.nodes?.[0] ?? product.featuredImage)
    : (product.featuredImage ?? product.images?.nodes?.[0]);
  // "From <min released price>" — Add is offered only where the first
  // variant is the one to buy (a single variant, or an art print's min-price
  // 8 × 10), so the label stays truthful. A size, colour or phone model the
  // shopper has not picked opens the product page instead, as on the cards.
  const priceLabel = formatCardPriceLabel(deriveCardPricing(product));
  const mode = cardQuickAddMode(product, variant);
  const title = curatedDisplayTitle(product);

  if (!variant || mode === 'unavailable') return null;

  return (
    <li className="cart-recs-row">
      <Link
        className="cart-recs-media"
        onClick={onNavigate}
        prefetch="intent"
        to={`/products/${product.handle}`}
        tabIndex={-1}
        aria-hidden="true"
      >
        {image ? (
          <img src={image.url} alt="" loading="lazy" />
        ) : (
          <span className="cart-recs-media-empty" aria-hidden />
        )}
      </Link>
      <div className="cart-recs-copy">
        <Link
          className="cart-recs-title"
          onClick={onNavigate}
          prefetch="intent"
          to={`/products/${product.handle}`}
        >
          {title}
        </Link>
        {priceLabel ? (
          <span className="cart-recs-price">{priceLabel}</span>
        ) : null}
      </div>
      {mode === 'choose' ? (
        <Link
          aria-label={`Choose options for ${title}`}
          className="cart-recs-add cart-recs-choose"
          onClick={onNavigate}
          prefetch="intent"
          to={`/products/${product.handle}`}
        >
          Choose
        </Link>
      ) : (
        <AddToCartButton
          analytics={{
            products: [
              {
                productGid: product.id,
                variantGid: variant.id,
                name: product.title,
                variantName: variant.title,
                brand: product.vendor || 'Clara Mendes',
                price: variant.price.amount,
                currency: variant.price.currencyCode,
                quantity: 1,
                category: product.productType || undefined,
                sku: variant.sku || undefined,
              },
            ],
          }}
          ariaLabel={`Add ${title} to cart`}
          className="cart-recs-add"
          lines={[
            {
              merchandiseId: variant.id,
              quantity: 1,
              selectedVariant: variant,
            },
          ]}
        >
          Add
        </AddToCartButton>
      )}
    </li>
  );
}

const recsCss = `
.cart-recs {
  border-top: 1px solid rgba(38, 35, 31, 0.14);
  display: grid;
  gap: 14px;
  padding-top: 18px;
}

.cart-recs-heading {
  font-family: var(--sans);
  font-size: var(--text-xs);
  font-weight: 500;
  letter-spacing: 0.22em;
  margin: 0;
  text-transform: uppercase;
  color: rgba(38, 35, 31, 0.7);
}

.cart-recs-list {
  display: grid;
  gap: 12px;
  list-style: none;
  margin: 0;
  padding: 0;
}

.cart-recs-row {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.cart-recs-media {
  background: #efeae0;
  border-radius: 50%;
  display: block;
  flex-shrink: 0;
  height: 56px;
  overflow: hidden;
  width: 56px;
}

.cart-recs-media img {
  display: block;
  height: 100%;
  object-fit: cover;
  width: 100%;
}

.cart-recs-media-empty {
  display: block;
  height: 100%;
  width: 100%;
}

.cart-recs-copy {
  display: grid;
  flex: 1;
  gap: 2px;
  min-width: 0;
}

.cart-recs-title {
  color: var(--color-ink);
  display: -webkit-box;
  font-family: var(--serif);
  font-size: var(--text-base);
  letter-spacing: -0.01em;
  line-height: 1.2;
  overflow: hidden;
  text-decoration: none;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.cart-recs-title:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.cart-recs-price {
  color: rgba(38, 35, 31, 0.66);
  font-family: var(--sans);
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  letter-spacing: 0.04em;
}

.cart-recs-add {
  background: transparent;
  border: 1px solid rgba(38, 35, 31, 0.32);
  border-radius: 999px;
  color: var(--color-ink);
  cursor: pointer;
  flex-shrink: 0;
  font-family: var(--sans);
  font-size: var(--text-xs);
  font-weight: 600;
  letter-spacing: 0.14em;
  min-height: 32px;
  padding: 0 16px;
  text-transform: uppercase;
  transition: background 220ms ease, color 220ms ease;
}

.cart-recs-choose {
  align-items: center;
  display: inline-flex;
  text-decoration: none;
}

.cart-recs-add:hover:not(:disabled):not([aria-disabled='true']) {
  background: var(--color-ink, #26231f);
  color: #fff;
}

.cart-recs-add[aria-busy='true'] {
  background: var(--color-ink, #26231f);
  color: rgba(255, 255, 255, 0.7);
  cursor: progress;
}

/* A refused add (sold out since the suggestions were cached) wraps onto
   its own line under the row instead of squeezing the title. */
.cart-recs-row form {
  display: contents;
}

.cart-recs-row .cart-form-error {
  flex-basis: 100%;
  font-size: var(--text-xs);
  margin: 0;
}
`;
