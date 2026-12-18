/**
 * The jigsaw puzzle part of the `orders/paid` webhook: one Cloudprinter order
 * per Shopify order, covering every puzzle line. Called by handlePaidOrder
 * (sky/paidOrder.server.ts) beside the Prodigi part; returns null when the
 * order has no puzzle line, so orders without puzzles behave exactly as
 * before.
 *
 * Idempotency: Cloudprinter has no idempotency key, but an order reference
 * must be unique per account. The reference is derived from the Shopify
 * order id, and `orders/info` is asked first: an order that a previous
 * delivery already placed is not placed again.
 */
import {
  CLOUDPRINTER_TIMEOUT_STATUS,
  CloudprinterNotConfiguredError,
  CloudprinterRequestError,
  cloudprinterOrderInfoRecognised,
  createCloudprinterClient,
  summarizeCloudprinterError,
  type CloudprinterOrderInfo,
} from '../cloudprinter.server.ts';
import {lineChanges, type SentLine} from '../sentOrderChanges.ts';
import type {ShopifyOrderWebhook} from '../sky/fulfilment.ts';
import {SUPPORT_EMAIL} from '../storefrontBasics.ts';
import {
  buildCloudprinterOrderFromShopify,
  cloudprinterReference,
  puzzleLines,
  type PuzzleBuild,
  type PuzzleConfig,
} from './fulfilment.ts';

export type PuzzleEnv = {
  CLOUDPRINTER_API_KEY?: string;
  /** https base for the print file paths in the catalogue mappings (may carry an access key). */
  CLOUDPRINTER_FILES_BASE?: string;
  /** Phone given to Cloudprinter when the order has none (it requires one). */
  CLOUDPRINTER_FALLBACK_PHONE?: string;
};

export type PuzzleAnswer = {status: number; body: string};

type Log = Pick<Console, 'error' | 'warn'>;

/**
 * Shopify abandons a delivery after 5 s; both Cloudprinter calls (info,
 * then add) share this deadline. A timeout answers 502 and Shopify retries,
 * and the info call makes the retry safe.
 */
export const CLOUDPRINTER_DEADLINE_MS = 4_000;

/** A key Cloudprinter refuses: no retry can cure it. */
const CLOUDPRINTER_KEY_REFUSED = new Set([401, 403]);

/**
 * Whether a retry can cure a failed request: a timeout, a rate limit or a
 * server error. A network error never reaches here as a status (it is not a
 * CloudprinterRequestError) and is retryable too.
 */
function retryableStatus(status: number) {
  return (
    status === CLOUDPRINTER_TIMEOUT_STATUS || status === 429 || status >= 500
  );
}

/**
 * Whether an existing order's state means it will not be printed:
 * cancelled (500), a sandbox order (501, never printed), or a state code
 * naming a cancel, failure, error or rejection. NOT YET SEEN from the live
 * API: the codes come from the state definitions page only.
 */
export function cloudprinterOrderDead(
  info: Pick<CloudprinterOrderInfo, 'state' | 'state_code'>,
) {
  const state = String(info.state ?? '').trim();
  const code = String(info.state_code ?? '');
  return (
    state === '500' ||
    state === '501' ||
    /cancel|fail|error|reject|sandbox/i.test(code)
  );
}

/**
 * What the order as it is now has that Cloudprinter's copy lacks. Empty for
 * a plain retry and for a lookup answer without items. Never throws.
 */
export function changedSinceSentToCloudprinter(
  linesNow: SentLine[],
  info: Pick<CloudprinterOrderInfo, 'items'>,
): string[] {
  try {
    if (!Array.isArray(info.items)) return [];
    return lineChanges(
      linesNow,
      info.items.map((item) => {
        const count = Number(item?.count);
        return {
          reference: typeof item?.reference === 'string' ? item.reference : '',
          count: item?.count != null && Number.isFinite(count) ? count : null,
        };
      }),
    );
  } catch {
    return [];
  }
}

function needsAttention(log: Log, order: ShopifyOrderWebhook, detail: string) {
  // Same greppable prefix as the Prodigi part; order id and name only.
  log.error(
    `orders/paid NEEDS ATTENTION order ${order.id} (${order.name}): Cloudprinter puzzle: ${detail}`,
  );
}

function errorDetail(error: unknown) {
  return error instanceof CloudprinterRequestError
    ? summarizeCloudprinterError(error.status, error.body)
    : error instanceof Error
      ? `${error.name}: ${error.message}`
      : String(error);
}

/**
 * The puzzle part. Never throws: an unforeseen error degrades to a NEEDS
 * ATTENTION line, so it can never cost the Prodigi part its answer.
 */
export async function handlePuzzleLines(
  order: ShopifyOrderWebhook,
  args: {
    env: PuzzleEnv;
    /** "attempt N min after the event", from the Prodigi part's helper. */
    attempt: string;
    log?: Log;
    config?: PuzzleConfig;
    deadlineMs?: number;
  },
): Promise<PuzzleAnswer | null> {
  const log = args.log ?? console;
  try {
    return await puzzlePart(order, {...args, log});
  } catch (error) {
    try {
      needsAttention(
        log,
        order,
        `not sent, unexpected error: ${errorDetail(error)}`,
      );
    } catch {
      // A broken logger must not take the answer down either.
    }
    return {status: 200, body: 'Needs attention'};
  }
}

async function puzzlePart(
  order: ShopifyOrderWebhook,
  {
    env,
    attempt,
    log,
    config,
    deadlineMs = CLOUDPRINTER_DEADLINE_MS,
  }: {
    env: PuzzleEnv;
    attempt: string;
    log: Log;
    config?: PuzzleConfig;
    deadlineMs?: number;
  },
): Promise<PuzzleAnswer | null> {
  const lines = puzzleLines(order);
  if (lines.length === 0) return null;

  // A Shopify test order took no money and is never sent: a live key would
  // print and charge for it. The first end-to-end check is the hand-run
  // scripts/cloudprinter-sandbox-order.mjs instead. The order is answered
  // as if it had no puzzle part.
  if (order.test === true) {
    log.warn(
      `orders/paid: order ${order.id} (${order.name}) is a Shopify test order, puzzle line not sent`,
    );
    return null;
  }

  if (!env.CLOUDPRINTER_API_KEY) {
    // Not configured yet: do nothing, but never silently. The answer stays
    // 200 so this part alone never makes Shopify retry (or drop) the webhook.
    needsAttention(
      log,
      order,
      `${lines.length} line(s) not sent, CLOUDPRINTER_API_KEY is not set in the Oxygen environment; place the order by hand (${attempt})`,
    );
    return {status: 200, body: 'Cloudprinter not configured'};
  }

  let build: PuzzleBuild;
  try {
    build = buildCloudprinterOrderFromShopify(order, {
      supportEmail: SUPPORT_EMAIL,
      filesBase: env.CLOUDPRINTER_FILES_BASE,
      fallbackPhone: env.CLOUDPRINTER_FALLBACK_PHONE,
      config,
    });
  } catch (error) {
    needsAttention(
      log,
      order,
      `not sent, the order could not be built: ${errorDetail(error)}`,
    );
    return {status: 200, body: 'Needs attention'};
  }
  if (build.kind === 'problem') {
    needsAttention(log, order, `not sent, ${build.reason}`);
    return {status: 200, body: 'Needs attention'};
  }

  const reference = cloudprinterReference(order);
  // The lines as they are now, to compare with an order Cloudprinter
  // already holds.
  const linesNow: SentLine[] = build.order.items.map((item) => ({
    reference: item.reference,
    count: Number(item.count),
  }));
  const client = createCloudprinterClient(env, {
    signal: AbortSignal.timeout(deadlineMs),
  });

  // 1. Is it placed already? (204/404/410 = no such order yet.)
  let existing: unknown;
  try {
    existing = await client.orderInfo(reference);
  } catch (error) {
    return failure(error, 'lookup');
  }
  if (existing) {
    if (!cloudprinterOrderInfoRecognised(existing, reference)) {
      // A 200 body that is not this order is no proof it was placed.
      needsAttention(
        log,
        order,
        `not sent, the order lookup of ${reference} answered a body this code does not recognise (${summarizeCloudprinterError(200, existing)}); check the dashboard, then place it by hand (${attempt})`,
      );
      return {status: 200, body: 'Needs attention'};
    }
    return foundOrder(existing, '');
  }

  // 2. Place it.
  try {
    const placed = await client.addOrder(build.order);
    log.warn(
      `orders/paid: ${order.name} → Cloudprinter placed ${placed?.order ?? reference} (${build.order.items.length} item(s))`,
    );
    return {status: 200, body: 'Cloudprinter: placed'};
  } catch (error) {
    if (
      error instanceof CloudprinterRequestError &&
      error.status >= 400 &&
      error.status < 500 &&
      !retryableStatus(error.status) &&
      !CLOUDPRINTER_KEY_REFUSED.has(error.status)
    ) {
      return rejectedAdd(error);
    }
    return failure(error, 'add');
  }

  /** An order Cloudprinter already has: live = done, dead = by hand. */
  function foundOrder(info: CloudprinterOrderInfo, when: string): PuzzleAnswer {
    const state = info.state_code ?? info.state ?? '?';
    if (cloudprinterOrderDead(info)) {
      needsAttention(
        log,
        order,
        `Cloudprinter already has ${reference}${when} but in state ${state} (cancelled, failed or sandbox): it will not be printed; not sent again, place it by hand`,
      );
      return {status: 200, body: 'Needs attention'};
    }
    // Cloudprinter keeps an order as it was first sent. A repeat delivery
    // of an order that was edited in between changes nothing there.
    const changes = changedSinceSentToCloudprinter(linesNow, info);
    if (changes.length > 0) {
      needsAttention(
        log,
        order,
        `the order changed in Shopify after it went to Cloudprinter as ${reference}${when} (state ${state}), and Cloudprinter keeps its first version: ${changes.join('; ')}. Nothing was sent again: change it in the Cloudprinter dashboard, or place a new line by hand`,
      );
      return {status: 200, body: 'Needs attention'};
    }
    log.warn(
      `orders/paid: ${order.name} → Cloudprinter already has ${reference}${when} (state ${state}); not sent again`,
    );
    return {status: 200, body: 'Cloudprinter: already placed'};
  }

  /**
   * A refused add may be a duplicate reference (two deliveries raced, or the
   * first lookup lagged): look once more before anyone places it by hand.
   */
  async function rejectedAdd(
    error: CloudprinterRequestError,
  ): Promise<PuzzleAnswer> {
    const detail = summarizeCloudprinterError(error.status, error.body);
    let again: unknown = null;
    try {
      again = await client.orderInfo(reference);
    } catch {
      again = null;
    }
    if (cloudprinterOrderInfoRecognised(again, reference)) {
      return foundOrder(again, ' (found after a rejected add)');
    }
    needsAttention(
      log,
      order,
      `Cloudprinter rejected order ${reference}: ${detail}; check the dashboard for ${reference} before placing it by hand`,
    );
    return {status: 200, body: 'Needs attention'};
  }

  function failure(error: unknown, step: 'lookup' | 'add'): PuzzleAnswer {
    if (error instanceof CloudprinterNotConfiguredError) {
      needsAttention(
        log,
        order,
        `not sent, CLOUDPRINTER_API_KEY is not set (${attempt})`,
      );
      return {status: 200, body: 'Cloudprinter not configured'};
    }
    if (error instanceof CloudprinterRequestError) {
      const detail = summarizeCloudprinterError(error.status, error.body);
      if (CLOUDPRINTER_KEY_REFUSED.has(error.status)) {
        // No retry can cure a refused key: say so and acknowledge, so the
        // webhook never ends up failing for good (and Prodigi lines with it).
        needsAttention(
          log,
          order,
          `not sent, Cloudprinter refused the API key (${detail}); fix CLOUDPRINTER_API_KEY, then place ${reference} by hand (${attempt})`,
        );
        return {status: 200, body: 'Needs attention'};
      }
      if (!retryableStatus(error.status)) {
        needsAttention(
          log,
          order,
          step === 'lookup'
            ? `not sent, the order lookup of ${reference} failed (${detail}); check the dashboard, then place it by hand (${attempt})`
            : `Cloudprinter rejected order ${reference}: ${detail}; check the dashboard for ${reference} before placing it by hand`,
        );
        return {status: 200, body: 'Needs attention'};
      }
    }
    // Retryable: timeout, rate limit, 5xx, network error.
    needsAttention(
      log,
      order,
      `not sent, Shopify will retry (${attempt}): ${errorDetail(error)}`,
    );
    return {status: 502, body: 'Cloudprinter error'};
  }
}
