/**
 * What the `orders/paid` webhook does with one verified order: decide, log
 * and answer. The route keeps the HTTP part (method, HMAC, topic, JSON);
 * this part has no Request in it so the tests can run it.
 */
import {
  createProdigiClient,
  isProdigiSandbox,
  ProdigiNotConfiguredError,
  ProdigiRequestError,
  summarizeProdigiError,
  type ProdigiOrderPayload,
  type ProdigiOrderResponse,
} from '../prodigi.server.ts';
import {lineChanges, recipientChanges} from '../sentOrderChanges.ts';
import {STOREFRONT_ORIGIN} from '../storefrontBasics.ts';
import {
  buildProdigiOrderFromShopify,
  isTestOrderForLiveLab,
  orderHasProdigiApiLines,
  type ShopifyOrderWebhook,
} from './fulfilment.ts';
import {handlePuzzleLines, type PuzzleEnv} from '../puzzle/paidOrder.server.ts';
import type {PuzzleConfig} from '../puzzle/fulfilment.ts';

/** Prodigi statuses that mean the payload itself is wrong. */
const PRODIGI_REJECTED_PAYLOAD = new Set([400, 409, 422]);

/**
 * Shopify abandons a delivery after 5 s, so Prodigi gets ~4 s; a timeout
 * answers 502 and Shopify retries (the idempotency key makes that safe).
 */
const PRODIGI_TIMEOUT_MS = 4_000;

export type PaidOrderEnv = PuzzleEnv & {
  SKY_SIGNING_SECRET?: string;
  PRODIGI_API_KEY?: string;
  PRODIGI_API_BASE?: string;
};

export type PaidOrderAnswer = {status: number; body: string};

type Log = Pick<Console, 'error' | 'warn'>;

/**
 * One greppable line per paid order that did not reach the lab, for the
 * replay script (scripts/sky-replay-order.mjs). Order id and name only: no
 * customer data.
 */
function logNeedsAttention(
  log: Log,
  order: ShopifyOrderWebhook,
  detail: string,
) {
  log.error(
    `orders/paid NEEDS ATTENTION order ${order.id} (${order.name}): ${detail}`,
  );
}

/**
 * Shopify sends no attempt number, so the age of the event is the only hint
 * of how far into its retries a failed delivery is.
 */
function attemptNote(triggeredAt: string | null | undefined, now: number) {
  const at = Date.parse(triggeredAt ?? '');
  if (!Number.isFinite(at)) return 'event time unknown';
  const minutes = Math.max(0, Math.round((now - at) / 60_000));
  return `attempt ${minutes} min after the event`;
}

/**
 * What the order as it is now has that Prodigi's copy lacks, when Prodigi
 * answers "already exists": it then returns the first order and creates
 * nothing. Empty for every other outcome, for a plain retry (same lines,
 * same recipient) and for an answer without the order's lines and recipient.
 * Never throws: a surprise in the answer must not cost a sent order its 200.
 */
export function changedSinceSentToProdigi(
  payload: ProdigiOrderPayload,
  response: ProdigiOrderResponse,
): string[] {
  try {
    if (String(response.outcome ?? '').toLowerCase() !== 'alreadyexists') {
      return [];
    }
    const held = response.order;
    if (!held) return [];
    const lines = Array.isArray(held.items)
      ? lineChanges(
          payload.items.map((item) => ({
            reference: item.merchantReference,
            count: item.copies,
          })),
          held.items.map((item) => ({
            reference:
              typeof item?.merchantReference === 'string'
                ? item.merchantReference
                : '',
            count: typeof item?.copies === 'number' ? item.copies : null,
          })),
        )
      : [];
    return [...lines, ...recipientChanges(payload.recipient, held.recipient)];
  } catch {
    return [];
  }
}

/**
 * One Prodigi order per Shopify order covering every signed personalised
 * line and every phone case line. A 2xx tells Shopify we are done; any other
 * answer makes it retry 8 times over the next 4 hours, which is safe because
 * the Prodigi idempotency key is derived from the Shopify order id. Only
 * failures a retry can cure answer 5xx.
 *
 * Shopify does not say which attempt is the last, so every attempt that
 * leaves a paid order unsent writes the NEEDS ATTENTION line. A later
 * "→ Prodigi" line for the same order means a retry delivered it; no such
 * line means the order needs the replay script.
 *
 * Jigsaw puzzle lines go to Cloudprinter instead (handlePuzzleLines); their
 * lines say "Cloudprinter puzzle:" and a success says "→ Cloudprinter". The
 * replay script does not cover them: place such an order by hand.
 */
export async function handlePaidOrder(
  order: ShopifyOrderWebhook,
  {
    env,
    triggeredAt,
    now = Date.now(),
    log = console,
    puzzleConfig,
  }: {
    env: PaidOrderEnv;
    /** The delivery's X-Shopify-Triggered-At header. */
    triggeredAt?: string | null;
    now?: number;
    log?: Log;
    /** Tests only: a catalogue and box file type in place of the shipped ones. */
    puzzleConfig?: PuzzleConfig;
  },
): Promise<PaidOrderAnswer> {
  // Jigsaw puzzle lines go to Cloudprinter (puzzle/paidOrder.server.ts), in
  // parallel with the Prodigi part so both fit in Shopify's 5 s. An order
  // without puzzle lines gets exactly the Prodigi part's answer. The puzzle
  // part never throws (it degrades to a NEEDS ATTENTION line); the catch is
  // a second guard so it can never cost the Prodigi part its answer.
  const [prodigi, puzzle] = await Promise.all([
    handleProdigiPart(order, {env, triggeredAt, now, log}),
    handlePuzzleLines(order, {
      env,
      attempt: attemptNote(triggeredAt, now),
      log,
      ...(puzzleConfig ? {config: puzzleConfig} : {}),
    }).catch((): {status: number; body: string} => ({
      status: 200,
      body: 'Needs attention',
    })),
  ]);
  return combineAnswers(prodigi, puzzle);
}

/**
 * One answer for Shopify from both parts. Any 5xx wins, so a part that a
 * retry can cure gets its retry; the other part is idempotent (Prodigi's
 * idempotency key, Cloudprinter's order reference check).
 */
export function combineAnswers(
  prodigi: PaidOrderAnswer & {hadLines: boolean},
  puzzle: PaidOrderAnswer | null,
): PaidOrderAnswer {
  const prodigiAnswer = {status: prodigi.status, body: prodigi.body};
  if (!puzzle) return prodigiAnswer;
  if (!prodigi.hadLines) return puzzle;
  return {
    status: Math.max(prodigi.status, puzzle.status),
    body: `${prodigi.body}; ${puzzle.body}`,
  };
}

async function handleProdigiPart(
  order: ShopifyOrderWebhook,
  args: {
    env: PaidOrderEnv;
    triggeredAt?: string | null;
    now: number;
    log: Log;
  },
): Promise<PaidOrderAnswer & {hadLines: boolean}> {
  const hadLines = orderHasProdigiApiLines(order);
  const answer = await prodigiAnswer(order, args);
  return {...answer, hadLines};
}

/** The outcomes that need nobody: printing goes ahead by itself. */
const PRODIGI_PLACED = new Set(['created', 'alreadyexists']);

async function prodigiAnswer(
  order: ShopifyOrderWebhook,
  {
    env,
    triggeredAt,
    now,
    log,
  }: {
    env: PaidOrderEnv;
    triggeredAt?: string | null;
    now: number;
    log: Log;
  },
): Promise<PaidOrderAnswer> {
  if (!orderHasProdigiApiLines(order)) {
    return {status: 200, body: 'No lines for the Prodigi API'};
  }

  // Before any configuration is read: a test order is never a lost order.
  if (isTestOrderForLiveLab(order, {isSandbox: isProdigiSandbox(env)})) {
    log.warn(
      `orders/paid: order ${order.id} (${order.name}) is a Shopify test order; not sent to the live Prodigi API.`,
    );
    return {status: 200, body: 'Test order: not sent to the lab'};
  }

  const attempt = attemptNote(triggeredAt, now);
  const signingSecret = env.SKY_SIGNING_SECRET;
  if (!signingSecret) {
    logNeedsAttention(
      log,
      order,
      `not sent, SKY_SIGNING_SECRET is not set in the Oxygen environment (${attempt})`,
    );
    return {status: 500, body: 'Not configured'};
  }

  try {
    const build = await buildProdigiOrderFromShopify(order, {
      secret: signingSecret,
      origin: STOREFRONT_ORIGIN,
    });
    if (build.kind === 'skip') {
      return {status: 200, body: 'No lines for the Prodigi API'};
    }
    if (build.kind === 'problem') {
      // Retrying cannot fix a bad signature or an unmapped SKU; log for the
      // replay script and acknowledge.
      logNeedsAttention(log, order, build.reason);
      return {status: 200, body: 'Needs attention'};
    }

    const prodigi = createProdigiClient(env, {timeoutMs: PRODIGI_TIMEOUT_MS});
    const response = await prodigi.createOrder(build.payload);
    log.warn(
      `orders/paid: ${order.name} → Prodigi${prodigi.isSandbox ? ' sandbox' : ''} ${response.outcome} ${response.order?.id ?? ''}`,
    );
    // Prodigi keeps an order as it was first sent. A repeat delivery of an
    // order that was edited in between (an item added and paid for later, a
    // corrected address) changes nothing at the lab, so say so loudly.
    const changes = changedSinceSentToProdigi(build.payload, response);
    if (changes.length > 0) {
      const stage = response.order?.status?.stage;
      logNeedsAttention(
        log,
        order,
        `the order changed in Shopify after it went to Prodigi as ${response.order?.id ?? 'an earlier order'}${stage ? ` (stage ${stage})` : ''}, and Prodigi keeps its first version: ${changes.join('; ')}. Nothing was sent again: make the change in the Prodigi dashboard, or place a new line as its own order by hand`,
      );
      return {status: 200, body: 'Needs attention'};
    }
    // "CreatedWithIssues" and "OnHold" are accepted orders that will not be
    // printed until somebody looks at them.
    if (!PRODIGI_PLACED.has(String(response.outcome ?? '').toLowerCase())) {
      logNeedsAttention(
        log,
        order,
        `Prodigi took the order as ${response.order?.id ?? 'an order without a number'} but answered "${response.outcome}"; open it in the Prodigi dashboard`,
      );
      return {status: 200, body: 'Needs attention'};
    }
    return {status: 200, body: response.outcome};
  } catch (error) {
    if (error instanceof ProdigiNotConfiguredError) {
      logNeedsAttention(
        log,
        order,
        `not sent, PRODIGI_API_KEY is not set in the Oxygen environment (${attempt})`,
      );
      return {status: 500, body: 'Not configured'};
    }
    if (
      error instanceof ProdigiRequestError &&
      PRODIGI_REJECTED_PAYLOAD.has(error.status)
    ) {
      // Prodigi rejected the payload itself (400 validation, 409 idempotency
      // conflict, 422); a retry would send the same bytes and fail the same
      // way, so acknowledge and log for the replay script instead of
      // exhausting Shopify's retries. The body can echo the recipient, so
      // only its codes and fields.
      logNeedsAttention(
        log,
        order,
        `Prodigi rejected the order: ${summarizeProdigiError(error.status, error.body)}`,
      );
      return {status: 200, body: 'Needs attention'};
    }
    // Retryable (auth, rate limit, network, timeout, 5xx, anything
    // unforeseen): Shopify retries, so a rotated key or an outage gets them.
    const detail =
      error instanceof ProdigiRequestError
        ? summarizeProdigiError(error.status, error.body)
        : error instanceof Error
          ? `${error.name}: ${error.message}`
          : String(error);
    logNeedsAttention(
      log,
      order,
      `not sent, Shopify will retry (${attempt}): ${detail}`,
    );
    return {status: 502, body: 'Prodigi error'};
  }
}
