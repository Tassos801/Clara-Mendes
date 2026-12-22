/**
 * Room photo first: for the product types below, the product page gallery
 * and every product card lead with the product's scene (the photo of it in
 * a room, on a sofa, in hands, worn, with a plant in it) instead of the flat
 * design, which on a phone reads as an art print rather than a blanket,
 * cushion, mug or sock.
 *
 * One switch per product type: set a type to `false` to put its flat design
 * back in front everywhere. A product with no scene keeps its flat design.
 *
 * Display only. Shopify's image order, the merchant and Meta feeds, the
 * product's JSON-LD and share images, the sticky add bar and the cart keep
 * the flat design (the feeds and the 44 px thumbnails need the artwork).
 */
export const SCENE_FIRST_TYPES: Readonly<Record<string, boolean>> = {
  Blankets: true,
  Cushions: true,
  Mugs: true,
  'Plant Pots': true,
  Socks: true,
};

type ImageLike = {url?: string | null};

/**
 * The pipeline uploads a scene as `cm-<collection>-<handle>-scene.jpg`
 * (scripts/lib/art-product-steps.mjs); older uploads are
 * `<handle>-scene-<template>.jpg`, and Shopify may add `_<id>` to a name
 * it already holds.
 */
const SCENE_FILE = /-scene(?:-\d+)?(?:_[0-9a-f-]+)?\.(?:jpe?g|png|webp)$/i;

export function isSceneImage(image?: ImageLike | null): boolean {
  if (!image?.url) return false;
  let path = image.url;
  try {
    path = new URL(image.url, 'https://placeholder.invalid').pathname;
  } catch {
    // Not a URL: test the string as it is.
  }
  return SCENE_FILE.test(path);
}

/** True when this product type leads with its scene (SCENE_FIRST_TYPES). */
export function sceneFirstEnabled(productType?: string | null): boolean {
  const type = (productType ?? '').trim().toLowerCase();
  if (!type) return false;
  return Object.entries(SCENE_FIRST_TYPES).some(
    ([name, on]) => on && name.toLowerCase() === type,
  );
}

/** The product's first scene image when its type leads with it, else null. */
export function sceneFirstImage<T extends ImageLike>(
  productType: string | null | undefined,
  images: ReadonlyArray<T | null | undefined>,
): T | null {
  if (!sceneFirstEnabled(productType)) return null;
  return images.find((image): image is T => isSceneImage(image)) ?? null;
}

/**
 * The images with the first scene moved to the front, the rest in their
 * order; unchanged when the type is off or there is no scene.
 */
export function sceneFirstOrder<T extends ImageLike>(
  productType: string | null | undefined,
  images: readonly T[],
): T[] {
  const scene = sceneFirstImage(productType, images);
  if (!scene) return [...images];
  return [scene, ...images.filter((image) => image !== scene)];
}
