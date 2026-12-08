/**
 * Finds the catalogue variant of a paid jigsaw puzzle line. The catalogue
 * (data/art-product-catalog.json, family `puzzle`) is the single source of
 * everything a Cloudprinter order line needs: the product reference
 * (`providerSku`), the box and material options (`providerAttributes`) and
 * the mapping (print file path + md5, box decision), which
 * `npm run product -- mapped <collection> --family puzzle --cloudprinter
 * <file>` writes. Nothing is kept here.
 *
 * A puzzle line is recognised by its SKU ending, `-PUZZLE<pieces>`, so a
 * puzzle SKU the catalogue does not know is refused loudly instead of being
 * left to no one.
 *
 * The print PDFs (PDF/X-4, tens of MB) are NOT in this repo and NOT in
 * `public/`: the repo is public, and Oxygen ships `public/` with every
 * deploy. They live in file storage the owner controls (see
 * docs/llm-wiki/modules/fulfillment.md, "Puzzle print files").
 */
import {
  ART_PRODUCT_CATALOG,
  FAMILY_SPECS,
  type ArtFamilyProduct,
  type ArtProductCatalog,
  type ArtProductVariant,
} from '../artProductCatalog.ts';

export const PUZZLE_SKU = /-PUZZLE(\d+)$/;

/** `{artworkId, pieces}` for a puzzle SKU, otherwise null. */
export function parsePuzzleSku(
  sku?: string | null,
): {artworkId: string; pieces: number} | null {
  const key = sku?.trim().toUpperCase();
  if (!key) return null;
  const match = PUZZLE_SKU.exec(key);
  if (!match) return null;
  const artworkId = key.slice(0, match.index);
  if (!artworkId) return null;
  return {artworkId, pieces: Number(match[1])};
}

export type PuzzleCatalog = Pick<ArtProductCatalog, 'products'>;

/**
 * The Cloudprinter-made catalogue product and variant with exactly this SKU
 * (case and surrounding spaces ignored), or null.
 */
export function puzzleVariantForSku(
  sku: string | null | undefined,
  catalog: PuzzleCatalog = ART_PRODUCT_CATALOG,
): {product: ArtFamilyProduct; variant: ArtProductVariant} | null {
  const key = sku?.trim().toUpperCase();
  if (!key) return null;
  for (const product of catalog.products) {
    if (FAMILY_SPECS[product.family]?.route !== 'cloudprinter') continue;
    const variant = product.variants.find(
      (entry) => entry.sku.trim().toUpperCase() === key,
    );
    if (variant) return {product, variant};
  }
  return null;
}
