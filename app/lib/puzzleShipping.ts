import type {ShippingFee} from './printfulShipping.ts';
import {SHIPPING_COUNTRY_CODES} from './storefrontBasics.ts';

/**
 * The shipping fee for one jigsaw puzzle (Cloudprinter, the `puzzle` family
 * of app/lib/artProductCatalog.ts), by destination country. Cloudprinter
 * prices delivery per country, so unlike Printful (one EU fee) and the
 * Prodigi lines (Cyprus and the rest of the EU) every country has its own
 * amount here.
 *
 * Each amount is what checkout charges a buyer in that country for one
 * puzzle, in EUR with VAT included: the rate of the puzzles' own Shopify
 * shipping profile for that country, set from Cloudprinter's quotes. Change
 * the profile and this table in the same step. A country with no row shows
 * no fee line on the product page and is left out of the feed rows' shipping
 * (so Google does not list the puzzle there).
 *
 * This one table is read by the product page's fee line (products.$handle),
 * the Merchant Center feeds (merchantFeed.ts) and the tests. While it is
 * missing any EU-27 country, no puzzle can be released (familyReleaseIssues).
 */
export const PUZZLE_SHIPPING_FEES: Readonly<Record<string, string>> = {};

/** The Shopify product type of the puzzles. */
export const PUZZLE_PRODUCT_TYPE = 'Jigsaw Puzzles';

const AMOUNT = /^\d+\.\d{2}$/;
const EU: readonly string[] = SHIPPING_COUNTRY_CODES;

/**
 * Whether the table has a fee for every one of the EU-27 countries, the
 * puzzles' whole delivery area: the release gate (familyReleaseIssues).
 */
export function hasPuzzleShippingFees(
  fees: Readonly<Record<string, string>> = PUZZLE_SHIPPING_FEES,
) {
  return missingPuzzleFeeCountries(fees).length === 0;
}

/** The EU-27 countries the table has no fee for. */
export function missingPuzzleFeeCountries(
  fees: Readonly<Record<string, string>> = PUZZLE_SHIPPING_FEES,
): string[] {
  return EU.filter((country) => !fees[country]);
}

/**
 * What is wrong with the table: a country outside the EU-27 (Cloudprinter
 * sends puzzles inside the EU only) or an amount not like "9.90".
 */
export function puzzleFeeTableIssues(
  fees: Readonly<Record<string, string>> = PUZZLE_SHIPPING_FEES,
): string[] {
  const problems: string[] = [];
  for (const [country, amount] of Object.entries(fees)) {
    if (!EU.includes(country))
      problems.push(
        `puzzleShipping: ${country} is not an EU-27 country code (puzzles ship inside the EU only)`,
      );
    if (!AMOUNT.test(amount ?? ''))
      problems.push(
        `puzzleShipping: the ${country} fee must look like "9.90" (EUR, VAT included)`,
      );
  }
  return problems;
}

/**
 * Checkout's fee for one puzzle to the buyer's country, or null: not a
 * puzzle, not for sale, no row for the country, or a price in another
 * currency than the table's EUR.
 */
export function puzzleShippingFee(
  product: {productType?: string | null},
  variant:
    | {availableForSale?: boolean | null; price?: {currencyCode: string} | null}
    | null
    | undefined,
  country: string | null | undefined,
  fees: Readonly<Record<string, string>> = PUZZLE_SHIPPING_FEES,
): ShippingFee | null {
  if (product.productType?.trim() !== PUZZLE_PRODUCT_TYPE) return null;
  if (!variant?.availableForSale) return null;
  const amount = fees[country?.trim().toUpperCase() ?? ''];
  if (!amount) return null;
  if (variant.price && variant.price.currencyCode !== 'EUR') return null;
  return {amount, currencyCode: 'EUR'};
}

/** The table as feed rates: [country, EUR amount] in the table's order. */
export function puzzleFeeEntries(
  fees: Readonly<Record<string, string>> = PUZZLE_SHIPPING_FEES,
): Array<[string, string]> {
  return Object.entries(fees);
}
