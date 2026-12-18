/**
 * Shopify `orders/paid` payload → Cloudprinter `orders/add` order for the
 * jigsaw puzzle lines (SKU ending `-PUZZLE<pieces>`). Pure: no network, no
 * secrets; the webhook (puzzle/paidOrder.server.ts) and the hand-run
 * sandbox check (scripts/cloudprinter-sandbox-order.mjs) send what this
 * builds. Every line is resolved by its SKU to its catalogue variant
 * (data/art-product-catalog.json), which holds the product reference, the
 * box and material options and the print file; a line whose variant fails
 * cloudprinterMappingIssues (the release gate's own check) is refused.
 * Every other line of the order is left to its own path (Prodigi API,
 * Printful app, Prodigi app).
 *
 * The box file of a printed box is the ORDER'S OWN file: the hosted box
 * template with the barcode of the order reference in it (boxOrderFile.ts).
 * The order line names the storefront route that serves it and the md5
 * worked out from the catalogue's record, so nothing is downloaded here.
 */
import type {
  CloudprinterAddress,
  CloudprinterItemFileType,
  CloudprinterOrder,
  CloudprinterOrderItem,
} from '../cloudprinter.server.ts';
import {PUZZLE_SHIPPING_FEES} from '../puzzleShipping.ts';
import {
  shippingAddressProblem,
  type ShopifyOrderWebhook,
} from '../sky/fulfilment.ts';
import {STOREFRONT_ORIGIN} from '../storefrontBasics.ts';
import {boxOrderFileMd5, boxOrderFileUrl} from './boxOrderFile.ts';
import {
  CLOUDPRINTER_BOX_FILE_TYPE,
  cloudprinterMappingIssues,
  cloudprinterOptions,
  PUZZLE_SHIPPING_LEVEL,
} from './cloudprinterMapping.ts';
import {
  parsePuzzleSku,
  puzzleVariantForSku,
  type PuzzleCatalog,
} from './printFiles.ts';

/** Where the order builder reads its data; tests pass their own. */
export type PuzzleConfig = {
  catalog?: PuzzleCatalog;
  /** Stands in for CLOUDPRINTER_BOX_FILE_TYPE (tests only). */
  boxFileType?: CloudprinterItemFileType | null;
  /** Where the order's box file is served; the storefront's own origin. */
  boxOrigin?: string;
};

export type PuzzleBuild =
  {kind: 'problem'; reason: string} | {kind: 'order'; order: CloudprinterOrder};

type Line = ShopifyOrderWebhook['line_items'][number];

export function puzzleLines(order: ShopifyOrderWebhook): Line[] {
  return order.line_items.filter((line) => parsePuzzleSku(line.sku) !== null);
}

export function orderHasPuzzleLines(order: ShopifyOrderWebhook): boolean {
  return puzzleLines(order).length > 0;
}

/** The count to print: the line's current quantity when the payload has one. */
export function lineCount(line: Line): number {
  const current = line.current_quantity;
  return typeof current === 'number' && Number.isFinite(current)
    ? Math.max(0, Math.floor(current))
    : Math.max(0, Math.floor(line.quantity));
}

/**
 * The Cloudprinter order reference for a Shopify order. Unique among all the
 * account's orders and the same on every webhook retry, so `orders/info`
 * with it tells whether a previous delivery already placed the order.
 */
export function cloudprinterReference(order: Pick<ShopifyOrderWebhook, 'id'>) {
  return `shopify-${order.id}`;
}

/** The absolute URL of a print file, or null if it cannot be made. */
export function printFileUrl(file: string, filesBase?: string): string | null {
  if (/^https:\/\//i.test(file)) return file;
  if (/^[a-z]+:/i.test(file)) return null; // http:, data:, … are refused
  const base = filesBase?.trim();
  if (!base || !/^https:\/\//i.test(base)) return null;
  // A base may carry a query (an access key): the path goes before it.
  const [path, query] = base.split('?', 2);
  const joined = `${path.replace(/\/+$/, '')}/${file.replace(/^\/+/, '')}`;
  return query
    ? `${joined}${joined.includes('?') ? '&' : '?'}${query}`
    : joined;
}

/**
 * The order line of one paid puzzle line, or why it cannot be made. The
 * same checks as the release gate, then the URLs. `reference` is the
 * Cloudprinter order reference: the barcode on the box.
 */
export function puzzleOrderItem(
  line: Line,
  {
    filesBase,
    reference,
    catalog,
    boxFileType = CLOUDPRINTER_BOX_FILE_TYPE,
    boxOrigin = STOREFRONT_ORIGIN,
  }: {filesBase?: string; reference: string} & PuzzleConfig,
):
  | {kind: 'item'; item: CloudprinterOrderItem}
  | {kind: 'problem'; reason: string} {
  const sku = line.sku?.trim() ?? '';
  const found = puzzleVariantForSku(sku, catalog);
  if (!found)
    return {
      kind: 'problem',
      reason: `Line ${line.id}: no puzzle variant with SKU ${sku} in data/art-product-catalog.json.`,
    };
  const {product, variant} = found;
  const issues = cloudprinterMappingIssues(variant, {boxFileType});
  if (issues.length)
    return {
      kind: 'problem',
      reason: `Line ${line.id} (${variant.sku}): mapping incomplete: ${issues.join('; ')} (npm run product -- mapped ${product.collection} --family ${product.family} --cloudprinter <file>).`,
    };
  const {printFile, boxFile} = variant.mapping;
  const refs: Array<{
    type: CloudprinterItemFileType;
    label: string;
    path: string;
    md5: string;
  }> = [{type: 'product', label: 'print file', ...printFile!}];
  const box = boxFile && boxFile !== 'none-needed' && boxFileType ? boxFile : null;
  // A box file that is not a template (a box that is not printed) is sent as it is.
  if (box && !box.orderBlock)
    refs.push({type: boxFileType!, label: 'box file', ...box});
  const files: CloudprinterOrderItem['files'] = [];
  for (const ref of refs) {
    const url = printFileUrl(ref.path.trim(), filesBase);
    if (!url)
      return {
        kind: 'problem',
        reason: `Line ${line.id} (${variant.sku}): the ${ref.label} ${ref.path} has no https URL (set CLOUDPRINTER_FILES_BASE or record a full https URL).`,
      };
    files.push({type: ref.type, url, md5sum: ref.md5});
  }
  if (box?.orderBlock) {
    // The template itself must be reachable: the route fetches it.
    if (!printFileUrl(box.path.trim(), filesBase))
      return {
        kind: 'problem',
        reason: `Line ${line.id} (${variant.sku}): the box file ${box.path} has no https URL (set CLOUDPRINTER_FILES_BASE or record a full https URL).`,
      };
    if (!/^https:\/\//i.test(boxOrigin))
      return {
        kind: 'problem',
        reason: `Line ${line.id} (${variant.sku}): the order's box file needs an https origin to be served from, not ${boxOrigin}.`,
      };
    const hashed = boxOrderFileMd5(box.orderBlock, reference);
    if ('problem' in hashed)
      return {
        kind: 'problem',
        reason: `Line ${line.id} (${variant.sku}): no box file for order ${reference}: ${hashed.problem}.`,
      };
    files.push({
      type: boxFileType!,
      url: boxOrderFileUrl(boxOrigin, variant.sku, reference),
      md5sum: hashed.md5,
    });
  }
  return {
    kind: 'item',
    item: {
      reference: `line-${line.id}`,
      product: variant.providerSku,
      count: String(lineCount(line)),
      shipping_level: PUZZLE_SHIPPING_LEVEL,
      title: `${product.title}, ${variant.option}`,
      files,
      options: cloudprinterOptions(variant),
    },
  };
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
  return {
    firstname: words.slice(0, -1).join(' '),
    lastname: words[words.length - 1],
  };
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
    reference = cloudprinterReference(order),
    config = {},
  }: {
    supportEmail: string;
    filesBase?: string;
    fallbackPhone?: string;
    /**
     * Stands in for cloudprinterReference(order): the sandbox script's own
     * reference. Given here, not changed afterwards, because the box file
     * carries the reference the order is sent with.
     */
    reference?: string;
    config?: PuzzleConfig;
  },
): PuzzleBuild {
  const items: CloudprinterOrderItem[] = [];
  for (const line of puzzleLines(order)) {
    // A line removed by an order edit has nothing left to print.
    if (lineCount(line) === 0) continue;
    const built = puzzleOrderItem(line, {filesBase, reference, ...config});
    if (built.kind === 'problem') return built;
    items.push(built.item);
  }
  if (items.length === 0) {
    return {
      kind: 'problem',
      reason: 'No puzzle line left to print (current quantity 0).',
    };
  }

  const a = order.shipping_address;
  if (
    !a?.address1?.trim() ||
    !a.city?.trim() ||
    !a.zip?.trim() ||
    !a.country_code?.trim()
  ) {
    return {kind: 'problem', reason: shippingAddressProblem(a)};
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
  // The shipping profile is the usual guard, but a draft order made in the
  // admin or an order edit bypasses it: only the fee table's countries.
  const country = a.country_code.trim().toUpperCase();
  if (!Object.hasOwn(PUZZLE_SHIPPING_FEES, country)) {
    return {
      kind: 'problem',
      reason: `Destination ${country} is not a country the puzzle is sold to.`,
    };
  }
  const street2 = a.address2?.trim();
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
      reference,
      email: supportEmail,
      addresses: [address],
      items,
    },
  };
}
