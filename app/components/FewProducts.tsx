import {
  ClaraProductCard,
  type ClaraCardProduct,
} from '~/components/ClaraProductCard';
import {LEAD_SIZES} from '~/components/ShopFront';
import type {PlacePicture} from '~/lib/shopPlaces';

/**
 * A dozen products or fewer, all in view: the first one large, as in a row of
 * the shop. The page renders <ProductCardStyles /> once.
 */
export function FewProducts({
  lead,
  products,
  showStory = false,
}: {
  /** The first product as it is used at home. */
  lead: PlacePicture | null;
  products: ClaraCardProduct[];
  showStory?: boolean;
}) {
  return (
    <ul className={`sp-few sp-few--${Math.min(products.length, 5)}`}>
      {products.map((product, index) => (
        <li className={index === 0 ? 'sf-lead' : undefined} key={product.id}>
          <ClaraProductCard
            embedStyles={false}
            loading={index < 3 ? 'eager' : 'lazy'}
            picture={index === 0 ? (lead ?? undefined) : undefined}
            product={product}
            showStory={showStory}
            sizes={index === 0 ? FIRST_SIZES : undefined}
          />
        </li>
      ))}
    </ul>
  );
}

/** Across a phone, and as wide as a row's first card elsewhere. */
const FIRST_SIZES = LEAD_SIZES.replace('64vw', '92vw');
