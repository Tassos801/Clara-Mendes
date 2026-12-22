/**
 * Minimal Cloudprinter CloudCore API v1.0 client
 * (https://docs.cloudprinter.com/client/cloudprinter-core-api-v1-0).
 *
 * Every call is an HTTP POST of a JSON body that carries the API key
 * (`apikey`), so the key is in the body, never in a header or URL, and a
 * request body must never be logged. Sandbox or live is a property of the
 * key (its "CloudCore API Interface" mode in the Cloudprinter dashboard),
 * not of the URL: the same base serves both.
 *
 * Request bodies are built by pure functions so tests can check them
 * without the network.
 */
export class CloudprinterNotConfiguredError extends Error {}

export class CloudprinterRequestError extends Error {
  // Plain field assignments (not TS parameter properties) so the plain-Node
  // operator scripts can import this module under strip-only type stripping.
  status: number;
  body: unknown;

  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

export const CLOUDPRINTER_API_BASE = 'https://api.cloudprinter.com/cloudcore/1.0';

/** Status given to a request that timed out before Cloudprinter answered (retryable). */
export const CLOUDPRINTER_TIMEOUT_STATUS = 504;

/** Documented levels; a missing level is served by the next higher one. */
export type CloudprinterShippingLevel =
  | 'cp_postal'
  | 'cp_ground'
  | 'cp_saver'
  | 'cp_fast';

export type CloudprinterOption = {type: string; count: string};

/**
 * Item file types for `items[].files[].type`. The API docs list `product`,
 * `cover` and `book`. `box` is not in that list: it is what `orders/add`
 * itself asks for, and accepts, for a puzzle with a printed box (seen
 * 8 Dec 2026; see CLOUDPRINTER_BOX_FILE_TYPE).
 */
export type CloudprinterItemFileType = 'product' | 'cover' | 'book' | 'box';

export type CloudprinterFile = {
  type: CloudprinterItemFileType;
  url: string;
  md5sum: string;
};

export type CloudprinterAddress = {
  type: 'delivery';
  company?: string;
  firstname: string;
  lastname: string;
  street1: string;
  street2?: string;
  zip: string;
  city: string;
  /** ANSI INCITS 38:2009 alpha-2; required for US and CA only. */
  state?: string;
  /** ISO 3166-1 alpha-2. */
  country: string;
  email: string;
  phone: string;
};

export type CloudprinterOrderItem = {
  /** Unique within the order. */
  reference: string;
  product: string;
  /** Counts are strings in this API. */
  count: string;
  shipping_level: CloudprinterShippingLevel;
  title?: string;
  files: CloudprinterFile[];
  options?: CloudprinterOption[];
};

/** `orders/add` body without the key; `addOrderBody` adds it. */
export type CloudprinterOrder = {
  /** Unique among all orders of the account. */
  reference: string;
  /** The shop's support address, for production problems. */
  email: string;
  addresses: CloudprinterAddress[];
  items: CloudprinterOrderItem[];
};

export type CloudprinterQuoteItem = {
  reference: string;
  product: string;
  count: string;
  options?: CloudprinterOption[];
};

export type CloudprinterQuoteRequest = {
  country: string;
  currency?: string;
  state?: string;
  items: CloudprinterQuoteItem[];
};

export type CloudprinterQuoteResponse = {
  price: string;
  vat: string;
  currency: string;
  expire_date?: string;
  subtotals?: {items?: string; fee?: string; app_fee?: string};
  shipments?: Array<{
    total_weight?: string;
    items?: Array<{reference: string}>;
    quotes?: Array<{
      quote: string;
      service: string;
      shipping_level: string;
      shipping_option: string;
      price: string;
      vat: string;
      currency: string;
    }>;
  }>;
  invoice_currency?: string;
  invoice_exchange_rate?: string;
};

export type CloudprinterOrderInfo = {
  reference: string;
  state: string;
  state_code: string;
  order_date?: string;
  items?: Array<{
    reference: string;
    count?: string;
    shipping_option?: string;
    tracking?: string;
  }>;
};

/* ---------- pure request builders ---------- */

export function addOrderBody(apikey: string, order: CloudprinterOrder) {
  return {apikey, ...order};
}

export function orderReferenceBody(apikey: string, reference: string) {
  return {apikey, reference};
}

/** Body for `orders/quote` and `prices/lookup` (the two are compatible). */
export function quoteBody(apikey: string, request: CloudprinterQuoteRequest) {
  return {apikey, ...request};
}

/**
 * Status and the top-level field names of an error body, for logs. Never the
 * values: a validation error can echo the recipient's name or address.
 */
export function summarizeCloudprinterError(status: number, body: unknown) {
  const parts = [`status ${status}`];
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    const keys = Object.keys(body as Record<string, unknown>).slice(0, 8);
    if (keys.length) parts.push(`fields ${keys.join(', ')}`);
  }
  return parts.join(', ');
}

/**
 * Statuses `orders/info` may use for "no order with that reference": 410
 * (documented), 204 (the list call's "nothing") and 404. NOT YET SEEN from
 * the live API; the first sandbox run confirms which one it is.
 */
export const CLOUDPRINTER_ORDER_NOT_FOUND = new Set([204, 404, 410]);

/**
 * Whether an `orders/info` answer is an order this code recognises: a plain
 * object whose `reference` is the one asked for and that has a state. Any
 * other 200 body (`{}`, an error object, an array) is not proof that the
 * order was placed.
 */
export function cloudprinterOrderInfoRecognised(
  info: unknown,
  reference: string,
): info is CloudprinterOrderInfo {
  if (!info || typeof info !== 'object' || Array.isArray(info)) return false;
  const record = info as Record<string, unknown>;
  const text = (value: unknown) =>
    typeof value === 'string' || typeof value === 'number'
      ? String(value).trim()
      : '';
  const asked = String(reference).trim();
  if (!asked || text(record.reference) !== asked) return false;
  return text(record.state) !== '' || text(record.state_code) !== '';
}

export function createCloudprinterClient(
  env: {CLOUDPRINTER_API_KEY?: string},
  {
    timeoutMs,
    signal,
  }: {
    /** Abort each request after this long (operator scripts). */
    timeoutMs?: number;
    /** One deadline shared by every request (the orders/paid webhook). */
    signal?: AbortSignal;
  } = {},
) {
  const apiKey = env.CLOUDPRINTER_API_KEY;
  if (!apiKey) {
    throw new CloudprinterNotConfiguredError('CLOUDPRINTER_API_KEY is not set.');
  }
  const base = CLOUDPRINTER_API_BASE;

  /** Answers the status and parsed JSON (null when empty); throws on errors. */
  async function post<T>(
    path: string,
    body: unknown,
    {okStatuses = []}: {okStatuses?: number[]} = {},
  ): Promise<{status: number; json: T | null}> {
    let res: Response;
    try {
      res = await fetch(`${base}${path}`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(body),
        signal: signal ?? (timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined),
      });
    } catch (error) {
      if (
        error instanceof Error &&
        (error.name === 'TimeoutError' || error.name === 'AbortError')
      ) {
        throw new CloudprinterRequestError(
          `Cloudprinter POST ${path} timed out`,
          CLOUDPRINTER_TIMEOUT_STATUS,
          null,
        );
      }
      throw error;
    }
    const text = await res.text().catch(() => '');
    let json: T | null = null;
    if (text) {
      try {
        json = JSON.parse(text) as T;
      } catch {
        json = null;
      }
    }
    if (!res.ok && !okStatuses.includes(res.status)) {
      throw new CloudprinterRequestError(
        `Cloudprinter POST ${path} → ${res.status}`,
        res.status,
        json,
      );
    }
    return {status: res.status, json};
  }

  return {
    base,
    /** Full quote with 48-hour quote hashes per shipping option. Read-only. */
    quote: async (request: CloudprinterQuoteRequest) =>
      (await post<CloudprinterQuoteResponse>('/orders/quote', quoteBody(apiKey, request))).json,
    /** Faster price check, same body and answer as `quote`. Read-only. */
    priceLookup: async (request: CloudprinterQuoteRequest) =>
      (await post<CloudprinterQuoteResponse>('/prices/lookup', quoteBody(apiKey, request))).json,
    /** The order with this reference, or null when Cloudprinter has none. */
    orderInfo: async (reference: string) => {
      const {status, json} = await post<CloudprinterOrderInfo>(
        '/orders/info',
        orderReferenceBody(apiKey, reference),
        {okStatuses: [...CLOUDPRINTER_ORDER_NOT_FOUND]},
      );
      if (CLOUDPRINTER_ORDER_NOT_FOUND.has(status)) return null;
      if (!json) {
        // An empty or cut-off answer says nothing about the order. Read as
        // "no such order" it would be printed and charged a second time;
        // as a gateway error, Shopify delivers the order again.
        throw new CloudprinterRequestError(
          `Cloudprinter POST /orders/info → ${status} without an answer`,
          502,
          null,
        );
      }
      return json;
    },
    /** Places an order: it is printed and charged unless the key is a sandbox key. */
    addOrder: async (order: CloudprinterOrder) =>
      (await post<{order?: string}>('/orders/add', addOrderBody(apiKey, order))).json,
  };
}
