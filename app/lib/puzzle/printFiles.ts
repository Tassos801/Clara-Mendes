/**
 * Everything the orders/paid webhook needs to send a jigsaw puzzle line to
 * Cloudprinter that is not in the Shopify order: the Cloudprinter product
 * per piece count, and the print files per artwork. Fill it in here; the
 * webhook refuses (and logs) any puzzle line whose entry is missing.
 *
 * A puzzle variant's SKU ends in `-PUZZLE<pieces>` (contract with the
 * catalogue). The artwork id is the SKU without that ending, upper case:
 * `CM-IRISES-PUZZLE1000` → artwork `CM-IRISES`, 1000 pieces.
 *
 * The print PDFs (PDF/X-4, tens of MB) are NOT in this repo and NOT in
 * `public/`: the repo is public, and Oxygen ships `public/` with every
 * deploy. They live in file storage the owner controls (see
 * docs/llm-wiki/modules/fulfillment.md, "Puzzle print files"). An entry's
 * `file` is either a full https URL or a path joined to the
 * CLOUDPRINTER_FILES_BASE environment variable, so a storage access key can
 * stay out of the repo. `md5` is the file's MD5 (32 hex): Cloudprinter
 * checks the download against it, so re-uploading a changed file means a new
 * `md5` here.
 */
import type {
  CloudprinterItemFileType,
  CloudprinterOption,
  CloudprinterShippingLevel,
} from '../cloudprinter.server.ts';

export type PuzzleProduct = {
  /**
   * Cloudprinter product reference (a string like the API's
   * `products` list returns, NOT the dashboard's numeric price-check id).
   * null until read from the owner's account.
   */
  product: string | null;
  /** Item options, e.g. a box option, if the product needs any. */
  options: CloudprinterOption[];
  /** What each line ships with; a missing level is served by the next higher one. */
  shippingLevel: CloudprinterShippingLevel;
  /** Shown to Cloudprinter's production as the item title. */
  title: string;
};

export type PuzzlePrintFile = {
  /** `product` for the puzzle sheet; the box file's type is unconfirmed (see docs). */
  type: CloudprinterItemFileType;
  /** Full https URL, or a path under CLOUDPRINTER_FILES_BASE. */
  file: string;
  /** MD5 of the file, 32 lower-case hex characters. */
  md5: string;
};

/**
 * Cloudprinter product per piece count. The owner's 20 Nov price check used
 * product id 1575 (1000 pieces, 68 × 48 cm, cardboard box); its API
 * reference string still has to be read from the account (`products` call
 * or the dashboard) and entered here.
 */
export const PUZZLE_PRODUCTS: Readonly<Record<number, PuzzleProduct>> = {
  1000: {
    product: null,
    options: [],
    // Tracked; the owner's quote showed DHL tracked delivery.
    shippingLevel: 'cp_ground',
    title: 'Jigsaw puzzle 1000 pieces',
  },
};

/**
 * Print files per artwork id. Empty until the files are built and uploaded.
 * Example entry (not real):
 *
 *   'CM-IRISES': [
 *     {type: 'product', file: 'puzzle/irises-1000.pdf', md5: '0123…'},
 *   ],
 */
export const PUZZLE_PRINT_FILES: Readonly<Record<string, readonly PuzzlePrintFile[]>> = {};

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
