/**
 * Shopify `orders/paid` payload → Prodigi order payload for every line
 * Prodigi's Shopify app does not fulfil: signed personalised lines (star map
 * or birth poster, told apart by `_kind`), Art Tough Phone Case lines
 * (mapped by SKU, see toughCase.ts) and museum phone-case lines (released
 * products of data/art-product-catalog.json only, see artProductCatalog.ts).
 * Pure apart from HMAC verification; the webhook route and the replay script
 * both call this.
 */
import {
  canonicalNatalParams,
  fromNatalCartAttributes,
  NATAL_KIND,
} from '../natal/params.ts';
import {natalVariantForSku} from '../natal/products.ts';
import type {ProdigiOrderPayload} from '../prodigi.server.ts';
import {toughCasePrintUrl, toughCaseVariantForSku} from '../toughCase.ts';
import {
  artCaseLineForSku,
  type ArtProductCatalog,
} from '../artProductCatalog.ts';
import {
  giftNoteCanonical,
  giftNoteFromAttributes,
  giftSlipUrl,
  slipCanonical,
} from './gift.ts';
import {canonicalSkyParams, fromCartAttributes} from './params.ts';
import {skyVariantForSku} from './products.ts';
import {
  encodeCanonicalToken,
  encodeSkyToken,
  verifyCanonical,
} from './sign.server.ts';

/** Subset of Shopify's orders/paid webhook payload that we read. */
export type ShopifyOrderWebhook = {
  id: number;
  name: string;
  /** True for an order paid with a test payment (Bogus gateway, test mode). */
  test?: boolean | null;
  email?: string | null;
  phone?: string | null;
  shipping_address?: {
    name?: string | null;
    first_name?: string | null;
    last_name?: string | null;
    address1?: string | null;
    address2?: string | null;
    city?: string | null;
    province?: string | null;
    province_code?: string | null;
    company?: string | null;
    zip?: string | null;
    country_code?: string | null;
    phone?: string | null;
  } | null;
  line_items: Array<{
    id: number;
    sku?: string | null;
    quantity: number;
    /** The quantity after order edits and removals, when Shopify sends it. */
    current_quantity?: number | null;
    properties?: Array<{name: string; value: string | null}> | null;
  }>;
};

/**
 * Why a shipping address cannot go to a lab, naming the part it lacks. A
 * country without postal codes (Hong Kong, the UAE) gives a whole address
 * with an empty zip: the log line must not call that a missing address.
 */
export function shippingAddressProblem(
  address: ShopifyOrderWebhook['shipping_address'],
): string {
  if (!address) return 'Missing shipping address.';
  const missing = [
    !address.address1?.trim() && 'street',
    !address.city?.trim() && 'city',
    !address.zip?.trim() && 'postal code',
    !address.country_code?.trim() && 'country',
  ].filter(Boolean);
  return missing.length > 0
    ? `The shipping address has no ${missing.join(', ')}.`
    : 'Missing shipping address.';
}

export type FulfilmentBuild =
  | {kind: 'skip'; reason: string}
  | {kind: 'problem'; reason: string}
  | {kind: 'order'; payload: ProdigiOrderPayload};

export function skyPrintUrl(origin: string, token: string, size: string) {
  return `${origin}/api/sky-print/${token}.pdf?size=${size}`;
}

export function natalPrintUrl(origin: string, token: string, size: string) {
  return `${origin}/api/natal-print/${token}.pdf?size=${size}`;
}

/**
 * A Shopify test order took no money, so it may reach Prodigi's sandbox but
 * never the live lab, which would print it and charge for it.
 */
export function isTestOrderForLiveLab(
  order: Pick<ShopifyOrderWebhook, 'test'>,
  lab: {isSandbox: boolean},
): boolean {
  return order.test === true && !lab.isSandbox;
}

type OrderLine = ShopifyOrderWebhook['line_items'][number];

/**
 * A line an order edit took out of the order: Shopify keeps it in
 * `line_items` with its first `quantity` and `current_quantity: 0`.
 */
function removedFromOrder(line: OrderLine) {
  return typeof line.current_quantity === 'number' && line.current_quantity <= 0;
}

/**
 * The copies to make: the quantity after order edits when Shopify sends it,
 * else the quantity bought. Never less than one for a line that is sent.
 */
export function copiesToMake(line: OrderLine): number {
  const current = line.current_quantity;
  return Math.max(
    1,
    typeof current === 'number' && Number.isFinite(current)
      ? Math.floor(current)
      : line.quantity,
  );
}

/** The lines of an order that only this integration sends to the lab. */
function prodigiApiLines(
  order: ShopifyOrderWebhook,
  artProducts?: ArtProductCatalog,
) {
  // A line removed by an order edit is no longer part of the order.
  const lines = order.line_items.filter((l) => !removedFromOrder(l));
  const personalisedLines = lines.filter((l) =>
    l.properties?.some((p) => p.name === '_v'),
  );
  // A personalised SKU bought without its signed properties (a /cart
  // permalink, the Shop app, a raw Storefront API cart) has nothing to
  // print. Flag it: acknowledging it as "no personalised lines" would take
  // the payment and never fulfil the order.
  const unsigned = lines.find(
    (l) =>
      !personalisedLines.includes(l) &&
      (skyVariantForSku(l.sku) || natalVariantForSku(l.sku)),
  );
  const caseLines = lines.filter(
    (l) => !personalisedLines.includes(l) && toughCaseVariantForSku(l.sku),
  );
  // Museum cases: one product per artwork, Device option; the release gate
  // in artCaseLineForSku keeps staged Drafts out of this path.
  const museumCaseLines = lines.flatMap((l) => {
    if (personalisedLines.includes(l) || caseLines.includes(l)) return [];
    const item = artCaseLineForSku(l.sku, artProducts);
    return item ? [{item, line: l}] : [];
  });
  return {personalisedLines, unsigned, caseLines, museumCaseLines};
}

/**
 * Whether the order has a line that reaches the lab through this integration
 * only. Needs no secret, so the webhook can tell "nothing to do" from "not
 * sent" before it reads any configuration.
 */
export function orderHasProdigiApiLines(
  order: ShopifyOrderWebhook,
  artProducts?: ArtProductCatalog,
): boolean {
  const lines = prodigiApiLines(order, artProducts);
  return (
    Boolean(lines.unsigned) ||
    lines.personalisedLines.length > 0 ||
    lines.caseLines.length > 0 ||
    lines.museumCaseLines.length > 0
  );
}

export async function buildProdigiOrderFromShopify(
  order: ShopifyOrderWebhook,
  {
    artProducts,
    origin,
    secret,
  }: {artProducts?: ArtProductCatalog; origin: string; secret: string},
): Promise<FulfilmentBuild> {
  const {personalisedLines, unsigned, caseLines, museumCaseLines} =
    prodigiApiLines(order, artProducts);
  if (unsigned)
    return {
      kind: 'problem',
      reason: `Line ${unsigned.id}: personalised SKU ${unsigned.sku} was bought without its personalisation.`,
    };
  if (
    personalisedLines.length === 0 &&
    caseLines.length === 0 &&
    museumCaseLines.length === 0
  )
    return {kind: 'skip', reason: 'No personalised or phone case lines.'};

  const items: ProdigiOrderPayload['items'] = [];
  const giftNotes: string[] = [];
  for (const line of personalisedLines) {
    const attrs = (line.properties ?? []).map((p) => ({
      key: p.name,
      value: p.value,
    }));
    const isNatal = attrs.some(
      (a) => a.key === '_kind' && (a.value ?? '') === NATAL_KIND,
    );

    const gift = giftNoteFromAttributes(attrs);
    if (gift.note) {
      if (
        !gift.sig ||
        !(await verifyCanonical(giftNoteCanonical(gift.note), gift.sig, secret))
      ) {
        return {kind: 'problem', reason: `Line ${line.id}: bad gift note signature.`};
      }
      if (!giftNotes.includes(gift.note)) giftNotes.push(gift.note);
    }

    if (isNatal) {
      const decoded = fromNatalCartAttributes(attrs);
      if (!decoded.ok)
        return {kind: 'problem', reason: `Line ${line.id}: ${decoded.error}`};
      const canonical = canonicalNatalParams(decoded.params);
      if (
        !decoded.sig ||
        !(await verifyCanonical(canonical, decoded.sig, secret))
      ) {
        return {kind: 'problem', reason: `Line ${line.id}: bad signature.`};
      }
      const variant = natalVariantForSku(line.sku);
      if (!variant) {
        return {kind: 'problem', reason: `Line ${line.id}: unknown SKU ${line.sku ?? '(none)'}.`};
      }
      const token = await encodeCanonicalToken(canonical, secret, 'print');
      items.push({
        merchantReference: `line:${line.id}`,
        sku: variant.prodigiSku,
        copies: copiesToMake(line),
        sizing: 'fillPrintArea',
        attributes: variant.attributes,
        assets: [
          {printArea: 'default', url: natalPrintUrl(origin, token, variant.size)},
        ],
      });
      continue;
    }

    const decoded = fromCartAttributes(attrs);
    if (!decoded.ok) return {kind: 'problem', reason: `Line ${line.id}: ${decoded.error}`};
    if (
      !decoded.sig ||
      !(await verifyCanonical(canonicalSkyParams(decoded.params), decoded.sig, secret))
    ) {
      return {kind: 'problem', reason: `Line ${line.id}: bad signature.`};
    }
    const variant = skyVariantForSku(line.sku);
    if (!variant) {
      return {kind: 'problem', reason: `Line ${line.id}: unknown SKU ${line.sku ?? '(none)'}.`};
    }
    const token = await encodeSkyToken(decoded.params, secret);
    items.push({
      merchantReference: `line:${line.id}`,
      sku: variant.prodigiSku,
      copies: copiesToMake(line),
      sizing: 'fillPrintArea',
      attributes: variant.attributes,
      assets: [{printArea: 'default', url: skyPrintUrl(origin, token, variant.size)}],
    });
  }

  for (const line of caseLines) {
    const variant = toughCaseVariantForSku(line.sku)!;
    items.push({
      merchantReference: `line:${line.id}`,
      sku: variant.phone.prodigiSku,
      copies: copiesToMake(line),
      // One 4:5 print file per artwork; Prodigi centre-crops it to the
      // device's print area, matching the product previews.
      sizing: 'fillPrintArea',
      attributes: variant.phone.prodigiAttributes,
      assets: [
        {printArea: 'default', url: toughCasePrintUrl(origin, variant.design)},
      ],
    });
  }

  for (const {item, line} of museumCaseLines) {
    items.push({
      merchantReference: `line:${line.id}`,
      sku: item.providerSku,
      copies: copiesToMake(line),
      // The same 4:5 contract as the studio cases: Prodigi centre-crops the
      // file to the device's print area.
      sizing: 'fillPrintArea',
      attributes: item.attributes,
      assets: [{printArea: 'default', url: `${origin}${item.printUrlPath}`}],
    });
  }

  const a = order.shipping_address;
  if (!a?.address1 || !a.city || !a.zip || !a.country_code) {
    return {kind: 'problem', reason: shippingAddressProblem(a)};
  }
  const name =
    a.name || [a.first_name, a.last_name].filter(Boolean).join(' ') || 'Customer';

  // Prodigi rejects empty strings anywhere (MustNotBeEmptyOrWhitespace) and
  // Shopify sends "" rather than null for some blank fields, so every
  // optional value is dropped unless it has content — caught by the first
  // sandbox order, whose recipient had no second address line.
  const line2 = a.address2?.trim();
  const email = order.email?.trim() || undefined;
  const phoneNumber = a.phone?.trim() || order.phone?.trim() || undefined;
  const stateOrCounty = a.province?.trim() || null;

  // A gift note becomes Prodigi's packing slip: a signed token URL the lab
  // fetches at print time, so the note is never stored on our side.
  const packingSlip =
    giftNotes.length > 0
      ? {
          url: giftSlipUrl(
            origin,
            await encodeCanonicalToken(
              slipCanonical({orderName: order.name, note: giftNotes.join('\n')}),
              secret,
              'slip',
            ),
          ),
        }
      : null;

  return {
    kind: 'order',
    payload: {
      idempotencyKey: `shopify:${order.id}`,
      merchantReference: order.name,
      shippingMethod: 'Standard',
      ...(packingSlip ? {packingSlip} : {}),
      recipient: {
        name,
        ...(email ? {email} : {}),
        ...(phoneNumber ? {phoneNumber} : {}),
        address: {
          line1: a.address1,
          ...(line2 ? {line2} : {}),
          townOrCity: a.city,
          stateOrCounty,
          postalOrZipCode: a.zip,
          countryCode: a.country_code,
        },
      },
      items,
    },
  };
}
