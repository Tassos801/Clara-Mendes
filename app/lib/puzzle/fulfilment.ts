/**
 * Shopify `orders/paid` payload → Cloudprinter `orders/add` order for the
 * jigsaw puzzle lines (SKU ending `-PUZZLE<pieces>`). Pure: no network, no
 * secrets; the webhook (puzzle/paidOrder.server.ts) sends what this builds.
 * Every other line of the order is left to its own path (Prodigi API,
 * Printful app, Prodigi app).
 */
import type {
  CloudprinterAddress,
  CloudprinterOrder,
  CloudprinterOrderItem,
} from '../cloudprinter.server.ts';
import type {ShopifyOrderWebhook} from '../sky/fulfilment.ts';
import {
  parsePuzzleSku,
  PUZZLE_PRINT_FILES,
  PUZZLE_PRODUCTS,
  type PuzzlePrintFile,
  type PuzzleProduct,
} from './printFiles.ts';

export type PuzzleConfig = {
  products: Readonly<Record<number, PuzzleProduct>>;
  files: Readonly<Record<string, readonly PuzzlePrintFile[]>>;
};

export const DEFAULT_PUZZLE_CONFIG: PuzzleConfig = {
  products: PUZZLE_PRODUCTS,
  files: PUZZLE_PRINT_FILES,
};

export type PuzzleBuild =
  | {kind: 'problem'; reason: string}
  | {kind: 'order'; order: CloudprinterOrder};

type Line = ShopifyOrderWebhook['line_items'][number];

export function puzzleLines(order: ShopifyOrderWebhook): Line[] {
  return order.line_items.filter((line) => parsePuzzleSku(line.sku) !== null);
}

export function orderHasPuzzleLines(order: ShopifyOrderWebhook): boolean {
  return puzzleLines(order).length > 0;
}

/**
 * The Cloudprinter order reference for a Shopify order. Unique among all the
 * account's orders and the same on every webhook retry, so `orders/info`
 * with it tells whether a previous delivery already placed the order.
 */
export function cloudprinterReference(order: Pick<ShopifyOrderWebhook, 'id'>) {
  return `shopify-${order.id}`;
}

const MD5 = /^[0-9a-f]{32}$/;

/** The absolute URL of a print file, or null if it cannot be made. */
export function printFileUrl(file: string, filesBase?: string): string | null {
  if (/^https:\/\//i.test(file)) return file;
  if (/^[a-z]+:/i.test(file)) return null; // http:, data:, … are refused
  const base = filesBase?.trim();
  if (!base || !/^https:\/\//i.test(base)) return null;
  // A base may carry a query (an access key): the path goes before it.
  const [path, query] = base.split('?', 2);
  const joined = `${path.replace(/\/+$/, '')}/${file.replace(/^\/+/, '')}`;
  return query ? `${joined}${joined.includes('?') ? '&' : '?'}${query}` : joined;
}

function splitName(a: NonNullable<ShopifyOrderWebhook['shipping_address']>) {
  const first = a.first_name?.trim();
  const last = a.last_name?.trim();
  if (first && last) return {firstname: first, lastname: last};
  const words = (a.name ?? [first, last].filter(Boolean).join(' '))
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return null;
  if (words.length === 1) return {firstname: words[0], lastname: words[0]};
  return {firstname: words.slice(0, -1).join(' '), lastname: words[words.length - 1]};
}

/**
 * Builds the Cloudprinter order for the puzzle lines, or says why it cannot.
 * A problem is never retryable (missing data stays missing), so the webhook
 * logs it and acknowledges.
 */
export function buildCloudprinterOrderFromShopify(
  order: ShopifyOrderWebhook,
  {
    supportEmail,
    filesBase,
    fallbackPhone,
    config = DEFAULT_PUZZLE_CONFIG,
  }: {
    supportEmail: string;
    filesBase?: string;
    fallbackPhone?: string;
    config?: PuzzleConfig;
  },
): PuzzleBuild {
  const lines = puzzleLines(order);
  const items: CloudprinterOrderItem[] = [];
  for (const line of lines) {
    const {artworkId, pieces} = parsePuzzleSku(line.sku)!;
    const product = config.products[pieces];
    if (!product?.product) {
      return {
        kind: 'problem',
        reason: `Line ${line.id}: no Cloudprinter product for ${pieces}-piece puzzles (app/lib/puzzle/printFiles.ts).`,
      };
    }
    const entries = config.files[artworkId];
    if (!entries || entries.length === 0) {
      return {
        kind: 'problem',
        reason: `Line ${line.id}: no print file entry for artwork ${artworkId} (app/lib/puzzle/printFiles.ts).`,
      };
    }
    const files: CloudprinterOrderItem['files'] = [];
    for (const entry of entries) {
      const url = printFileUrl(entry.file, filesBase);
      if (!url) {
        return {
          kind: 'problem',
          reason: `Line ${line.id}: print file ${entry.file} of ${artworkId} has no https URL (set CLOUDPRINTER_FILES_BASE or use a full https URL).`,
        };
      }
      if (!MD5.test(entry.md5)) {
        return {
          kind: 'problem',
          reason: `Line ${line.id}: print file ${entry.file} of ${artworkId} has no valid md5.`,
        };
      }
      files.push({type: entry.type, url, md5sum: entry.md5});
    }
    items.push({
      reference: `line-${line.id}`,
      product: product.product,
      count: String(Math.max(1, line.quantity)),
      shipping_level: product.shippingLevel,
      title: product.title,
      files,
      ...(product.options.length ? {options: [...product.options]} : {}),
    });
  }
  if (items.length === 0) {
    return {kind: 'problem', reason: 'No puzzle lines.'};
  }

  const a = order.shipping_address;
  if (!a?.address1?.trim() || !a.city?.trim() || !a.zip?.trim() || !a.country_code?.trim()) {
    return {kind: 'problem', reason: 'Missing shipping address.'};
  }
  const name = splitName(a);
  if (!name) return {kind: 'problem', reason: 'Missing recipient name.'};
  // Cloudprinter requires a delivery email and phone (used if delivery has
  // a problem). Shopify's checkout phone may be optional, hence the fallback.
  const phone = a.phone?.trim() || order.phone?.trim() || fallbackPhone?.trim();
  if (!phone) {
    return {
      kind: 'problem',
      reason:
        'No phone number on the order and CLOUDPRINTER_FALLBACK_PHONE is not set; Cloudprinter requires one.',
    };
  }
  const street2 = a.address2?.trim();
  const country = a.country_code.trim().toUpperCase();
  const state =
    country === 'US' || country === 'CA' ? a.province_code?.trim() : undefined;

  const address: CloudprinterAddress = {
    type: 'delivery',
    firstname: name.firstname,
    lastname: name.lastname,
    street1: a.address1.trim(),
    ...(street2 ? {street2} : {}),
    zip: a.zip.trim(),
    city: a.city.trim(),
    ...(state ? {state} : {}),
    country,
    email: order.email?.trim() || supportEmail,
    phone,
  };
  const company = a.company?.trim();
  if (company) address.company = company;

  return {
    kind: 'order',
    order: {
      reference: cloudprinterReference(order),
      email: supportEmail,
      addresses: [address],
      items,
    },
  };
}
