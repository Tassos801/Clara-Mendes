/**
 * Art Tough Phone Case: one Shopify product, Artwork × Phone Model
 * (24 × 40 variants). Paid case lines go to Prodigi through the orders/paid
 * webhook rather than Prodigi's Shopify app, so the whole mapping lives in
 * data/art-tough-phone-case.json: variant SKU `<artwork prefix>-TC-<phone
 * code>` → Prodigi SKU + attributes (read back from GET /v4.0/products) +
 * the artwork's print file, which Prodigi centre-crops to each device.
 */
// Relative import keeps this module loadable by the plain-Node scripts.
import manifest from '../../data/art-tough-phone-case.json' with {type: 'json'};

export const TOUGH_CASE_HANDLE = manifest.handle;

/** Artworks the homepage teaser shows, one per temperament, in order. */
export const TOUGH_CASE_TEASER_ARTWORKS = [
  'Midnight Garden II',
  'Sunlit Mosaic II',
  'Neo Deco I',
  'Neon After Rain',
  'Fern in Shadow',
];
export const TOUGH_CASE_ARTWORK_OPTION = 'Artwork';
export const TOUGH_CASE_PHONE_OPTION = 'Phone Model';

export type ToughCaseDesign = {
  title: string;
  skuPrefix: string;
  sourceHandle: string;
  /** Storefront path of the 4:5 print file Prodigi fills each case with. */
  printFilePath: string;
};

export type ToughCasePhone = {
  label: string;
  code: string;
  brand: 'Apple' | 'Google' | 'Samsung';
  prodigiSku: string;
  prodigiAttributes: Record<string, string>;
};

export type ToughCaseVariant = {
  design: ToughCaseDesign;
  phone: ToughCasePhone;
};

/** "midnight-garden-ii-art-print" → "midnight-garden-02". */
export function toughCaseArtworkSlug(sourceHandle: string) {
  const roman: Record<string, string> = {i: '01', ii: '02', iii: '03'};
  return sourceHandle
    .replace(/-art-print$/, '')
    .replace(/-(i|ii|iii)$/, (_, numeral: string) => `-${roman[numeral]}`);
}

export const TOUGH_CASE_DESIGNS: ToughCaseDesign[] = manifest.designs.map(
  (design) => ({
    title: design.title,
    skuPrefix: design.skuPrefix,
    sourceHandle: design.sourceHandle,
    printFilePath: `/print-files/tough-case/${toughCaseArtworkSlug(design.sourceHandle)}.jpg`,
  }),
);

export const TOUGH_CASE_PHONES: ToughCasePhone[] = manifest.phones.map(
  (phone) => {
    const attributes = phone.providerAttributes as Record<string, string>;
    return {
      label: phone.label,
      code: phone.code,
      brand: attributes.brand as ToughCasePhone['brand'],
      prodigiSku: phone.providerSku,
      prodigiAttributes: attributes,
    };
  },
);

const PHONE_BRANDS = ['Apple', 'Samsung', 'Google'] as const;
const BRAND_LABELS: Record<ToughCasePhone['brand'], string> = {
  Apple: 'iPhone',
  Samsung: 'Samsung Galaxy',
  Google: 'Google Pixel',
};

export type ToughCasePhoneGroup = {
  brand: ToughCasePhone['brand'];
  label: string;
  phones: ToughCasePhone[];
};

/** Where a model sits inside its generation: "iPhone 16e" after "iPhone 16". */
const PHONE_TIER_RANK: Record<string, number> = {
  '': 0,
  e: 1,
  fe: 1,
  mini: 2,
  plus: 3,
  pro: 4,
  'pro max': 5,
  'pro xl': 5,
  ultra: 6,
};

/** [generation, tier] of a label such as "Samsung Galaxy S23 FE" → [23, 1]. */
function phoneOrder(label: string): [number, number] {
  const match = /(\d+)\s*(.*)$/.exec(label);
  if (!match) return [Number.MAX_SAFE_INTEGER, 0];
  return [
    Number(match[1]),
    PHONE_TIER_RANK[match[2].trim().toLowerCase()] ?? 99,
  ];
}

/**
 * The "Select your phone" list, grouped by brand. Inside a brand the models
 * run oldest generation first, then base, e/FE, Mini, Plus, Pro, Pro
 * Max/XL, Ultra, so a buyer finds a phone where they expect it. The
 * manifest keeps the order the lab's catalogue grew in (the pipeline checks
 * variants against it), so the order is made here, for display only. Pass
 * the option values a product actually offers (a museum case's `Device`
 * values) to leave out any model it lacks; empty groups are dropped.
 */
export function toughCasePhoneGroups(
  offered?: Iterable<string> | null,
  phones: ToughCasePhone[] = TOUGH_CASE_PHONES,
): ToughCasePhoneGroup[] {
  const allowed = offered ? new Set(offered) : null;
  return PHONE_BRANDS.map((brand) => ({
    brand,
    label: BRAND_LABELS[brand],
    phones: phones
      .filter(
        (phone) =>
          phone.brand === brand && (!allowed || allowed.has(phone.label)),
      )
      .map((phone) => ({phone, order: phoneOrder(phone.label)}))
      // Array.prototype.sort is stable: unknown tiers keep manifest order.
      .sort((a, b) => a.order[0] - b.order[0] || a.order[1] - b.order[1])
      .map(({phone}) => phone),
  })).filter((group) => group.phones.length > 0);
}

/**
 * The model a URL asks for, only if the product offers it: cases are cut
 * per device, so a missing or unknown model is never defaulted.
 */
export function requestedPhoneModel(
  requested: Array<{name: string; value: string}>,
  optionName: string,
  offered: Iterable<string>,
): string | null {
  const value = requested.find((option) => option.name === optionName)?.value;
  return value && new Set(offered).has(value) ? value : null;
}

/**
 * Whether the page's structured data may say "in stock". With a model chosen
 * it follows that variant. With none chosen there is no variant to judge (the
 * model is never defaulted), so it follows whether any case can be bought:
 * the plain product URL is the one search engines read, and it must not
 * report a product that can be bought as out of stock.
 */
export function toughCaseOfferAvailable(
  variant: {availableForSale: boolean; outOfReach?: boolean} | null | undefined,
  anyAvailable: boolean,
): boolean {
  // Out of reach is on sale, only not to this buyer (deliveryReach.ts).
  return variant
    ? variant.availableForSale || Boolean(variant.outOfReach)
    : anyAvailable;
}

const VARIANTS_BY_SKU = new Map<string, ToughCaseVariant>(
  TOUGH_CASE_DESIGNS.flatMap((design) =>
    TOUGH_CASE_PHONES.map(
      (phone) =>
        [`${design.skuPrefix}-TC-${phone.code}`, {design, phone}] as const,
    ),
  ),
);

export function toughCaseVariantForSku(
  sku: string | null | undefined,
): ToughCaseVariant | null {
  if (!sku) return null;
  return VARIANTS_BY_SKU.get(sku.trim().toUpperCase()) ?? null;
}

export function toughCasePrintUrl(origin: string, design: ToughCaseDesign) {
  return `${origin}${design.printFilePath}`;
}
