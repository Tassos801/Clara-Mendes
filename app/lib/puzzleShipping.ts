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
 * A full table is not proof that checkout charges it. Release also needs a
 * recorded check that the puzzles' Shopify shipping profile holds these
 * rates: the profile as read in Shopify admin (profile, zones, rates, the
 * variants in it), `families.puzzle.shippingProfile` in
 * data/art-product-catalog.json. What checkout really charges can only be
 * quoted once a puzzle is on sale: `verify` quotes a cart per fee
 * (puzzleFeeProbes, puzzleQuoteCheck) after release.
 *
 * The owner approved these amounts on 2026-12-08 ("Yes, approve both").
 */
export const PUZZLE_SHIPPING_FEES: Readonly<Record<string, string>> = {
  AT: '7.49',
  BE: '7.49',
  BG: '15.49',
  CY: '12.49',
  CZ: '12.49',
  DE: '7.49',
  DK: '12.49',
  EE: '12.49',
  ES: '9.99',
  FI: '12.49',
  FR: '9.99',
  GR: '12.49',
  HR: '12.49',
  HU: '12.49',
  IE: '12.49',
  IT: '9.99',
  LT: '12.49',
  LU: '7.49',
  LV: '12.49',
  MT: '12.49',
  NL: '7.49',
  PL: '12.49',
  PT: '12.49',
  RO: '12.49',
  SE: '12.49',
  SI: '12.49',
  SK: '12.49',
};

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

/**
 * The countries `verify` quotes a released puzzle's cart in: one per
 * distinct fee, the alphabetically first country charging it, cheapest
 * fee first. One cart per fee checks every zone of the profile without a
 * cart per country (a burst of carts gets the IP throttled).
 */
export function puzzleFeeProbes(
  fees: Readonly<Record<string, string>> = PUZZLE_SHIPPING_FEES,
): Array<{country: string; fee: string}> {
  const byFee = new Map<string, string>();
  for (const country of Object.keys(fees).sort()) {
    const fee = fees[country];
    if (fee && !byFee.has(fee)) byFee.set(fee, country);
  }
  return [...byFee]
    .map(([fee, country]) => ({country, fee}))
    .sort((a, b) => Number(a.fee) - Number(b.fee));
}

/**
 * Whether a cart quote charges the table's fee: at least one delivery
 * option, every option in EUR, every option equal to the fee (two
 * decimals). `detail` says what was quoted.
 */
export function puzzleQuoteCheck(
  options: ReadonlyArray<{amount: string; currencyCode: string}>,
  fee: string,
): {detail: string; ok: boolean} {
  if (!options.length) return {detail: 'no delivery option', ok: false};
  const quoted = options.map(
    (option) => `${option.currencyCode} ${Number(option.amount).toFixed(2)}`,
  );
  const ok = options.every(
    (option) =>
      option.currencyCode === 'EUR' &&
      Number.isFinite(Number(option.amount)) &&
      Number(option.amount).toFixed(2) === Number(fee).toFixed(2),
  );
  return {
    detail: `quoted ${quoted.join(', ')}; the table says EUR ${fee}`,
    ok,
  };
}
