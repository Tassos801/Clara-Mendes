import {isStoreThemeProduct} from './catalogFilters.ts';
import {sceneFirstImage} from './sceneFirst.ts';
import type {MoneyAmount} from './money.ts';

export const HOME_HANDLES = {
  throwHandle: 'the-milkmaid-blanket',
  mugHandle: 'irises-mug',
  puzzleHandle: 'the-great-wave-off-kanagawa-jigsaw-puzzle',
  alternateHandle: 'the-great-wave-off-kanagawa-mug',
} as const;

type Photo = {
  url: string;
  altText?: string | null;
  width?: number | null;
  height?: number | null;
};

type HomeProduct = {
  handle: string;
  title: string;
  productType: string;
  vendor: string;
  tags: string[];
  images: {nodes: Photo[]};
  variants: {nodes: {availableForSale: boolean; price: MoneyAmount}[]};
};

// A single-variant card must never advertise an unavailable option.
function homePick(product: HomeProduct | null | undefined, handle: string) {
  if (
    !product ||
    product.handle !== handle ||
    !isStoreThemeProduct(product) ||
    product.variants.nodes.length !== 1
  )
    return null;
  const [variant] = product.variants.nodes;
  if (
    !variant.availableForSale ||
    !(Number(variant.price.amount) > 0) ||
    !Number.isFinite(Number(variant.price.amount))
  )
    return null;

  const photos = product.images.nodes;
  const scene = sceneFirstImage(product.productType, photos);
  const image =
    handle === HOME_HANDLES.puzzleHandle
      ? (photos.find((photo) => photo.url.includes('-assembled.')) ?? photos[0])
      : scene;
  if (!image?.url) return null;
  return {handle, title: product.title, image, price: variant.price};
}

export function homeSelection(
  data?: {
    throwProduct?: HomeProduct | null;
    mug?: HomeProduct | null;
    puzzle?: HomeProduct | null;
    alternate?: HomeProduct | null;
  } | null,
) {
  const featured = homePick(data?.throwProduct, HOME_HANDLES.throwHandle);
  const gifts = [
    homePick(data?.mug, HOME_HANDLES.mugHandle),
    // Puzzles are EU only. Keep the same artwork on a mug where possible.
    homePick(data?.puzzle, HOME_HANDLES.puzzleHandle) ??
      homePick(data?.alternate, HOME_HANDLES.alternateHandle),
  ].filter((pick) => pick !== null);
  const underForty =
    gifts.length > 0 &&
    gifts.every(
      ({price}) => price.currencyCode === 'EUR' && Number(price.amount) < 40,
    );
  return {featured, gifts, underForty};
}
