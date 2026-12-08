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
  CloudprinterNotConfiguredError,
  CloudprinterRequestError,
  createCloudprinterClient,
  summarizeCloudprinterError,
} from '../cloudprinter.server.ts';
import type {ShopifyOrderWebhook} from '../sky/fulfilment.ts';
import {SUPPORT_EMAIL} from '../storefrontBasics.ts';
import {
  buildCloudprinterOrderFromShopify,
  cloudprinterReference,
  DEFAULT_PUZZLE_CONFIG,
  puzzleLines,
  type PuzzleConfig,
} from './fulfilment.ts';

export type PuzzleEnv = {
  CLOUDPRINTER_API_KEY?: string;
  /** 'true' only while the key's CloudCore API Interface is in Sandbox mode. */
  CLOUDPRINTER_SANDBOX?: string;
  /** https base for print file paths in printFiles.ts (may carry an access key). */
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

/** Statuses that mean the order itself is wrong; a retry sends the same bytes. */
const CLOUDPRINTER_REJECTED_PAYLOAD = new Set([400, 409, 422]);

export function isCloudprinterSandbox(env: PuzzleEnv) {
  return env.CLOUDPRINTER_SANDBOX === 'true';
}

function needsAttention(log: Log, order: ShopifyOrderWebhook, detail: string) {
  // Same greppable prefix as the Prodigi part; order id and name only.
  log.error(
    `orders/paid NEEDS ATTENTION order ${order.id} (${order.name}): Cloudprinter puzzle: ${detail}`,
  );
}

export async function handlePuzzleLines(
  order: ShopifyOrderWebhook,
  {
    env,
    attempt,
    log = console,
    config = DEFAULT_PUZZLE_CONFIG,
    deadlineMs = CLOUDPRINTER_DEADLINE_MS,
  }: {
    env: PuzzleEnv;
    /** "attempt N min after the event", from the Prodigi part's helper. */
    attempt: string;
    log?: Log;
    config?: PuzzleConfig;
    deadlineMs?: number;
  },
): Promise<PuzzleAnswer | null> {
  const lines = puzzleLines(order);
  if (lines.length === 0) return null;

  // A Shopify test order took no money: it may reach a sandbox key, never a
  // live one, which would print and charge for it.
  if (order.test === true && !isCloudprinterSandbox(env)) {
    log.warn(
      `orders/paid: order ${order.id} (${order.name}) is a Shopify test order; puzzle lines not sent to the live Cloudprinter API.`,
    );
    return {status: 200, body: 'Test order: puzzle not sent'};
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

  const build = buildCloudprinterOrderFromShopify(order, {
    supportEmail: SUPPORT_EMAIL,
    filesBase: env.CLOUDPRINTER_FILES_BASE,
    fallbackPhone: env.CLOUDPRINTER_FALLBACK_PHONE,
    config,
  });
  if (build.kind === 'problem') {
    needsAttention(log, order, `not sent, ${build.reason}`);
    return {status: 200, body: 'Needs attention'};
  }

  const sandbox = isCloudprinterSandbox(env) ? ' sandbox' : '';
  const reference = cloudprinterReference(order);
  try {
    const client = createCloudprinterClient(env, {
      signal: AbortSignal.timeout(deadlineMs),
    });
    const existing = await client.orderInfo(reference);
    if (existing) {
      log.warn(
        `orders/paid: ${order.name} → Cloudprinter${sandbox} already has ${reference} (state ${existing.state_code ?? existing.state ?? '?'}); not sent again`,
      );
      return {status: 200, body: 'Cloudprinter: already placed'};
    }
    const placed = await client.addOrder(build.order);
    log.warn(
      `orders/paid: ${order.name} → Cloudprinter${sandbox} placed ${placed?.order ?? reference} (${build.order.items.length} item(s))`,
    );
    return {status: 200, body: 'Cloudprinter: placed'};
  } catch (error) {
    if (error instanceof CloudprinterNotConfiguredError) {
      needsAttention(log, order, `not sent, CLOUDPRINTER_API_KEY is not set (${attempt})`);
      return {status: 200, body: 'Cloudprinter not configured'};
    }
    if (
      error instanceof CloudprinterRequestError &&
      CLOUDPRINTER_REJECTED_PAYLOAD.has(error.status)
    ) {
      needsAttention(
        log,
        order,
        `Cloudprinter rejected order ${reference}: ${summarizeCloudprinterError(error.status, error.body)}`,
      );
      return {status: 200, body: 'Needs attention'};
    }
    // Retryable (auth, outage, network, timeout, anything unforeseen).
    const detail =
      error instanceof CloudprinterRequestError
        ? summarizeCloudprinterError(error.status, error.body)
        : error instanceof Error
          ? `${error.name}: ${error.message}`
          : String(error);
    needsAttention(log, order, `not sent, Shopify will retry (${attempt}): ${detail}`);
    return {status: 502, body: 'Cloudprinter error'};
  }
}
