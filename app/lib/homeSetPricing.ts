/**
 * The saving on home sets, and the maths the storefront shows for it.
 *
 * The price reduction itself is ONE Shopify automatic discount made in
 * Shopify admin: 10% off products of type Blankets, Cushions and Mugs when
 * the cart holds three or more of them, in every market, with no end date,
 * combining with no other discount (a code such as the welcome code replaces
 * it only when the code saves the buyer more).
 * It acts in the cart and at checkout only; product prices, JSON-LD and the
 * feeds never change. The constants below mirror it. If the discount in
 * admin changes, change this file too (and scripts/homeSets.node-test.mjs).
 *
 * Shopify counts pieces. It does not check that the three are one artwork
 * or one of each kind, so the storefront states the rule as it is.
 *
 * No catalog imports: the purchase block runs in the browser.
 */
export const HOME_SET_DISCOUNT = {
  /** The discount's title in Shopify admin, as the cart shows it. */
  title: 'Home set 10% off',
  percent: 10,
  minimumPieces: 3,
  productTypes: ['Blankets', 'Cushions', 'Mugs'],
} as const;

/** The rule in the buyer's words, shown wherever a set saving is shown. */
export const HOME_SET_RULE_LINE =
  '10% off any three throws, cushions or mugs. Taken off in your cart.';

export const HOME_SETS_PATH = '/sets';

/** The Sets page's words. */
export const SETS_PAGE_COPY = {
  eyebrow: 'Matching sets',
  title: 'Art sets for the sofa',
  navLabel: 'Sets',
  lead: 'The throw, the cushion and the mug of one artwork, made to order.',
  seoTitle: 'Art Sets: Matching Throw, Cushion and Mug',
  metaDescription:
    'Matching art sets: the throw blanket, the cushion and the mug of one painting or print. 10% off any three throws, cushions or mugs, taken off in your cart.',
} as const;
/** The id of the block on a product page (`/products/<handle>#…`). */
export const HOME_SET_ANCHOR = 'complete-the-set';

export type SetMoney = {amount: string; currencyCode: string};

export type HomeSetVariant = {
  id: string;
  availableForSale: boolean;
  price: SetMoney;
  selectedOptions: Array<{name: string; value: string}>;
  title?: string | null;
};

export type HomeSetImage = {
  url: string;
  altText?: string | null;
  width?: number | null;
  height?: number | null;
};

export type HomeSetMember = {
  id: string;
  handle: string;
  title: string;
  vendor: string;
  productType: string;
  /** The room photo where the product has one, else its first picture. */
  image: HomeSetImage | null;
  variants: HomeSetVariant[];
};

/** A set as a page gets it: its name and its three pieces, throw first. */
export type HomeSetData = {
  name: string;
  artistName: string | null;
  /** Where the set is bought: the throw's page, at the set block. */
  path: string;
  members: Array<HomeSetMember & {piece: string}>;
};

const CENTS = /^\d+(?:\.\d{1,2})?$/;

function toCents(amount: string): number | null {
  if (!CENTS.test(amount)) return null;
  const cents = Math.round(Number(amount) * 100);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

/**
 * What three or more pieces cost with the set saving. Shopify takes the
 * percentage off each piece and rounds that saving DOWN to the cent
 * (real carts, 15 Dec 2026: 10% of 24.99 is 2.49, of three such mugs 7.47),
 * so the saving is summed per piece, each rounded down. Null for fewer
 * pieces than the rule needs, mixed currencies or an amount that is not a
 * plain price.
 */
export function homeSetPrice(
  prices: ReadonlyArray<SetMoney | null | undefined>,
): {full: SetMoney; saving: SetMoney; total: SetMoney} | null {
  if (prices.length < HOME_SET_DISCOUNT.minimumPieces) return null;
  const currencyCode = prices[0]?.currencyCode;
  if (!currencyCode) return null;
  let full = 0;
  let saving = 0;
  for (const price of prices) {
    if (!price || price.currencyCode !== currencyCode) return null;
    const cents = toCents(price.amount);
    if (cents === null) return null;
    full += cents;
    const hundredths = cents * HOME_SET_DISCOUNT.percent;
    saving += (hundredths - (hundredths % 100)) / 100;
  }
  const money = (cents: number): SetMoney => ({
    amount: (cents / 100).toFixed(2),
    currencyCode,
  });
  return {full: money(full), saving: money(saving), total: money(full - saving)};
}

/** The variants of a member the buyer can buy, in Shopify's order. */
export function buyableVariants(member: HomeSetMember): HomeSetVariant[] {
  return member.variants.filter((variant) => variant.availableForSale);
}

/** "18 × 18 in · Cover only": a variant's options for a picker. */
export function variantLabel(variant: HomeSetVariant): string {
  const values = variant.selectedOptions
    .map((option) => option.value.trim())
    .filter((value) => value && value !== 'Default Title');
  return values.join(' · ');
}

export type HomeSetLine = {
  merchandiseId: string;
  quantity: 1;
  selectedVariant: HomeSetVariant & {
    image: HomeSetImage | null;
    product: Omit<HomeSetMember, 'variants' | 'image'>;
  };
};

/**
 * The cart lines and prices that buy the set: one piece of each member.
 * `chosen` maps a member's handle to the variant the buyer picked; a member
 * without a choice takes its first buyable variant. Null unless every
 * member has a buyable variant and the prices add up in one currency.
 */
export function homeSetPurchase(
  members: readonly HomeSetMember[],
  chosen: Readonly<Record<string, string | undefined>> = {},
): {
  lines: HomeSetLine[];
  variants: HomeSetVariant[];
  price: NonNullable<ReturnType<typeof homeSetPrice>>;
} | null {
  if (members.length < HOME_SET_DISCOUNT.minimumPieces) return null;
  const variants: HomeSetVariant[] = [];
  const lines: HomeSetLine[] = [];
  for (const member of members) {
    const buyable = buyableVariants(member);
    const variant =
      buyable.find((candidate) => candidate.id === chosen[member.handle]) ??
      buyable[0];
    if (!variant) return null;
    variants.push(variant);
    const {variants: _variants, image, ...product} = member;
    lines.push({
      merchandiseId: variant.id,
      quantity: 1,
      selectedVariant: {...variant, image, product},
    });
  }
  const price = homeSetPrice(variants.map((variant) => variant.price));
  return price ? {lines, variants, price} : null;
}
