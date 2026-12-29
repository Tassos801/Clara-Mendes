import {STOREFRONT_ORIGIN} from './storefrontBasics.ts';
import type {MarketingConsentState} from './marketingConsent.ts';

export const MARKETING_ATTRIBUTION_INPUT_NAME = 'marketingAttribution';

const ATTRIBUTION_STORAGE_KEY = 'clara.marketingAttribution.v1';
const MAX_ATTRIBUTE_VALUE_LENGTH = 240;
const MAX_STORED_JSON_LENGTH = 3000;

/**
 * How long a campaign counts for a later visit: the click window of the
 * Google Ads action "Purchase (click import)" (90 days). A click id older
 * than that can no longer be matched, and a direct visit is direct again.
 */
export const CAMPAIGN_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;
/** Idle time after which the next page starts a new session, as Shopify's. */
export const SESSION_IDLE_MS = 30 * 60 * 1000;

export const UTM_PARAMS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'utm_id',
] as const;

const CLICK_ID_PARAMS = [
  'fbclid',
  'ttclid',
  'gclid',
  'gbraid',
  'wbraid',
  'msclkid',
] as const;

export const ATTRIBUTION_PARAMS = [...UTM_PARAMS, ...CLICK_ID_PARAMS] as const;
export const MARKETING_CART_ATTRIBUTE_KEYS = [
  ...UTM_PARAMS,
  ...CLICK_ID_PARAMS,
  ...CLICK_ID_PARAMS.map((param) => `clara_${param}`),
  'clara_session_id',
  'clara_first_landing_page',
  'clara_first_referrer',
  'clara_first_touch_source',
  'clara_first_touch_at',
  'clara_last_landing_page',
  'clara_last_referrer',
  'clara_last_touch_source',
  'clara_last_touch_at',
] as const;

type AttributionParam = (typeof ATTRIBUTION_PARAMS)[number];

export type MarketingTouch = Partial<Record<AttributionParam, string>> & {
  captured_at: string;
  landing_page: string;
  referrer?: string;
  source: string;
};

export type MarketingAttributionSnapshot = {
  version: 1;
  session_id: string;
  /** When this was last written; missing in records before 2026-12-29. */
  seen_at?: string;
  current_page: string;
  first_touch: MarketingTouch;
  last_touch: MarketingTouch;
};

export type CartAttributeInput = {
  key: string;
  value: string;
};

/**
 * The tagged address this page load opened on. Kept in memory only, never on
 * the device and never sent, so it needs no consent: a visitor who accepts on
 * the second page would otherwise have lost the campaign that brought them.
 * It ends with the page, or when the visitor declines.
 */
let landingCampaign: MarketingTouch | null = null;

export function rememberLandingCampaign() {
  if (typeof window === 'undefined') return;
  const touch = createTouchFromWindow();
  if (hasAttributionSignal(touch)) landingCampaign = touch;
}

export function forgetLandingCampaign() {
  landingCampaign = null;
}

export function landingCampaignUrl() {
  return landingCampaign ? landingCampaign.landing_page : null;
}

export function captureMarketingAttribution(marketingAllowed: boolean) {
  if (typeof window === 'undefined') return null;

  if (!marketingAllowed) {
    clearMarketingAttribution();
    return null;
  }

  const now = Date.now();
  const stored = getStoredMarketingAttribution();
  const sameSession = isWithin(stored?.seen_at, SESSION_IDLE_MS, now);
  const storedFirst = freshTouch(stored?.first_touch, now);
  const storedLast = freshTouch(stored?.last_touch, now);

  // The landing address wins over the current one: after a late Accept the
  // same tags stand in the address of another page (landingCampaign.ts).
  const currentTouch = landingCampaign ?? createTouchFromWindow();
  const isNewCampaign =
    hasAttributionSignal(currentTouch) &&
    (!storedLast ||
      // Not when another tab has stored a later click since, and not when a
      // reload shows the same tags again.
      (Date.parse(currentTouch.captured_at) >
        Date.parse(storedLast.captured_at) &&
        !(sameSession && sameCampaign(storedLast, currentTouch))));
  const lastTouch = isNewCampaign ? currentTouch : (storedLast ?? currentTouch);
  const snapshot: MarketingAttributionSnapshot = {
    version: 1,
    session_id: (sameSession && stored?.session_id) || createSessionId(),
    seen_at: new Date(now).toISOString(),
    current_page: safePageUrl(window.location.href),
    first_touch: storedFirst ?? storedLast ?? currentTouch,
    last_touch: lastTouch,
  };

  writeStoredAttribution(snapshot);
  return snapshot;
}

export function getSerializedMarketingAttribution(marketingAllowed: boolean) {
  const snapshot = captureMarketingAttribution(marketingAllowed);
  if (!snapshot) return '';

  return serializeMarketingAttribution(snapshot);
}

export function marketingAttributionValueForConsent(
  consent: MarketingConsentState,
  serialize: () => string,
) {
  return consent === 'granted' ? serialize() : '';
}

export function getSerializedMarketingAttributionFromUrl(
  value: string,
  referrer = '',
) {
  const touch = createTouchFromUrl(value, referrer, '');
  const snapshot: MarketingAttributionSnapshot = {
    version: 1,
    session_id: '',
    current_page: touch.landing_page,
    first_touch: touch,
    last_touch: touch,
  };

  return serializeMarketingAttribution(snapshot);
}

function serializeMarketingAttribution(snapshot: MarketingAttributionSnapshot) {
  const serialized = JSON.stringify(snapshot);
  if (serialized.length <= MAX_STORED_JSON_LENGTH) return serialized;

  return JSON.stringify({
    version: snapshot.version,
    session_id: snapshot.session_id,
    current_page: snapshot.current_page,
    first_touch: compactTouch(snapshot.first_touch),
    last_touch: compactTouch(snapshot.last_touch),
  });
}

export function buildCheckoutUrlWithAttribution(
  checkoutUrl: string,
  marketingAllowed: boolean,
) {
  const snapshot = captureMarketingAttribution(marketingAllowed);
  if (!snapshot) return checkoutUrl;

  return buildCheckoutUrlWithAttributionSnapshot(checkoutUrl, snapshot);
}

export function buildCheckoutUrlWithAttributionSnapshot(
  checkoutUrl: string,
  snapshot: MarketingAttributionSnapshot,
) {
  try {
    const url = new URL(checkoutUrl);
    const touch = snapshot.last_touch;

    ATTRIBUTION_PARAMS.forEach((param) => {
      const value = touch[param];
      if (value && !url.searchParams.has(param)) {
        url.searchParams.set(param, value);
      }
    });

    return url.toString();
  } catch {
    return checkoutUrl;
  }
}

export function clearMarketingAttribution() {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.removeItem(ATTRIBUTION_STORAGE_KEY);
  } catch {
    // Storage may be unavailable in private browsing or strict privacy modes.
  }
}

export function marketingAttributionToCartAttributes(
  value: FormDataEntryValue | null,
) {
  const snapshot = parseMarketingAttribution(value);
  if (!snapshot) return [];

  const attributes: CartAttributeInput[] = [];
  const addAttribute = (key: string, rawValue?: string) => {
    const sanitizedValue = sanitizeAttributeValue(rawValue);
    if (sanitizedValue) {
      attributes.push({key, value: sanitizedValue});
    }
  };

  UTM_PARAMS.forEach((param) =>
    addAttribute(param, snapshot.last_touch[param]),
  );
  CLICK_ID_PARAMS.forEach((param) =>
    addAttribute(`clara_${param}`, snapshot.last_touch[param]),
  );

  addAttribute('clara_session_id', snapshot.session_id);
  addAttribute('clara_first_landing_page', snapshot.first_touch.landing_page);
  addAttribute('clara_first_referrer', snapshot.first_touch.referrer);
  addAttribute('clara_first_touch_source', snapshot.first_touch.source);
  addAttribute('clara_first_touch_at', snapshot.first_touch.captured_at);
  addAttribute('clara_last_landing_page', snapshot.last_touch.landing_page);
  addAttribute('clara_last_referrer', snapshot.last_touch.referrer);
  addAttribute('clara_last_touch_source', snapshot.last_touch.source);
  addAttribute('clara_last_touch_at', snapshot.last_touch.captured_at);

  return attributes;
}

export function mergeCartAttributes(
  existingAttributes: Array<{key?: string | null; value?: string | null}> = [],
  nextAttributes: CartAttributeInput[],
) {
  const merged = new Map<string, string>();

  existingAttributes.forEach((attribute) => {
    const key = sanitizeAttributeKey(attribute.key);
    const value = sanitizeAttributeValue(attribute.value);
    if (key && value) merged.set(key, value);
  });

  nextAttributes.forEach((attribute) => {
    const key = sanitizeAttributeKey(attribute.key);
    const value = sanitizeAttributeValue(attribute.value);
    if (key && value) merged.set(key, value);
  });

  return Array.from(merged, ([key, value]) => ({key, value}));
}

export function removeMarketingCartAttributes(
  attributes: Array<{key?: string | null; value?: string | null}> = [],
) {
  const marketingKeys = new Set<string>(MARKETING_CART_ATTRIBUTE_KEYS);

  return attributes
    .filter(
      (attribute): attribute is {key: string; value: string} =>
        typeof attribute.key === 'string' &&
        typeof attribute.value === 'string' &&
        !marketingKeys.has(attribute.key),
    )
    .map(({key, value}) => ({key, value}));
}

export function hasMarketingCartAttributes(
  attributes: Array<{key?: string | null; value?: string | null}> = [],
) {
  const marketingKeys = new Set<string>(MARKETING_CART_ATTRIBUTE_KEYS);
  return attributes.some(
    ({key}) => typeof key === 'string' && marketingKeys.has(key),
  );
}

type AttributableCart = {
  attributes?: Array<{key?: string | null; value?: string | null}>;
  id?: string;
  totalQuantity?: number;
};

/**
 * What to write on a cart that was filled before the visitor accepted, or ''
 * when there is nothing to do. Adding a piece writes the campaign on the cart
 * by itself; this is only for a visitor who adds first and accepts later,
 * whose order would otherwise carry no click id.
 */
export function marketingAttributionToAttach({
  cart,
  consent,
  readSnapshot = getStoredMarketingAttribution,
}: {
  cart: AttributableCart | null | undefined;
  consent: MarketingConsentState;
  readSnapshot?: () => MarketingAttributionSnapshot | null;
}) {
  if (consent !== 'granted' || !cart?.id || !cart.totalQuantity) return '';
  if (hasMarketingCartAttributes(cart.attributes)) return '';

  const snapshot = readSnapshot();
  if (!snapshot?.last_touch || snapshot.last_touch.source === 'direct') {
    return '';
  }
  return serializeMarketingAttribution(snapshot);
}

export function cartAttributesSignature(
  attributes: Array<{key?: string | null; value?: string | null}> = [],
) {
  return JSON.stringify(attributes.map(({key, value}) => [key, value]));
}

export function isMarketingCartCleanupResponseSuccessful(
  responseOk: boolean,
  payload: unknown,
) {
  if (!responseOk || !payload || typeof payload !== 'object') return false;

  const result = payload as {
    cart?: {attributes?: Array<{key?: string | null; value?: string | null}>};
    errors?: unknown[];
    userErrors?: unknown[];
  };

  if (result.errors?.length || result.userErrors?.length) return false;
  if (!Array.isArray(result.cart?.attributes)) return false;

  return !hasMarketingCartAttributes(result.cart.attributes);
}

function parseMarketingAttribution(value: FormDataEntryValue | null) {
  if (typeof value !== 'string' || !value.trim()) return null;

  try {
    const parsed = JSON.parse(value) as Partial<MarketingAttributionSnapshot>;
    if (!parsed.first_touch || !parsed.last_touch) return null;

    return parsed as MarketingAttributionSnapshot;
  } catch {
    return null;
  }
}

function createTouchFromWindow(): MarketingTouch {
  return createTouchFromUrl(
    window.location.href,
    document.referrer,
    new Date().toISOString(),
  );
}

function createTouchFromUrl(
  value: string,
  referrer: string,
  capturedAt: string,
): MarketingTouch {
  const url = safeUrl(value) ?? new URL(value, STOREFRONT_ORIGIN);
  const params = url.searchParams;
  const touch: MarketingTouch = {
    captured_at: capturedAt,
    landing_page: safePageUrl(url.toString()),
    referrer: safeReferrer(referrer),
    source: inferSource(params, referrer),
  };

  ATTRIBUTION_PARAMS.forEach((param) => {
    const value = params.get(param);
    if (value) touch[param] = sanitizeAttributeValue(value);
  });

  return touch;
}

export function getStoredMarketingAttribution() {
  try {
    const value = window.localStorage.getItem(ATTRIBUTION_STORAGE_KEY);
    if (!value) return null;

    return JSON.parse(value) as MarketingAttributionSnapshot;
  } catch {
    return null;
  }
}

function writeStoredAttribution(snapshot: MarketingAttributionSnapshot) {
  try {
    window.localStorage.setItem(
      ATTRIBUTION_STORAGE_KEY,
      JSON.stringify(snapshot),
    );
  } catch {
    // Storage may be unavailable in private browsing or strict privacy modes.
  }
}

function hasAttributionSignal(touch: MarketingTouch) {
  return ATTRIBUTION_PARAMS.some((param) => Boolean(touch[param]));
}

function sameCampaign(one: MarketingTouch, other: MarketingTouch) {
  return ATTRIBUTION_PARAMS.every((param) => one[param] === other[param]);
}

function isWithin(time: string | undefined, span: number, now: number) {
  return time !== undefined && now - Date.parse(time) <= span;
}

function freshTouch(touch: MarketingTouch | undefined, now: number) {
  return touch && isWithin(touch.captured_at, CAMPAIGN_MAX_AGE_MS, now)
    ? touch
    : undefined;
}

function inferSource(params: URLSearchParams, referrer: string) {
  const utmSource = params.get('utm_source');
  if (utmSource) return sanitizeAttributeValue(utmSource);
  if (params.get('fbclid')) return 'facebook';
  if (params.get('ttclid')) return 'tiktok';
  if (params.get('gclid') || params.get('gbraid') || params.get('wbraid')) {
    return 'google';
  }
  if (params.get('msclkid')) return 'microsoft';

  const referrerUrl = safeUrl(referrer);
  return referrerUrl?.hostname || 'direct';
}

function safePageUrl(value: string) {
  const url = safeUrl(value);
  if (!url) return '';

  const params = new URLSearchParams();
  ATTRIBUTION_PARAMS.forEach((param) => {
    const paramValue = url.searchParams.get(param);
    if (paramValue) params.set(param, sanitizeAttributeValue(paramValue));
  });

  url.search = params.toString();
  url.hash = '';
  return url.toString();
}

function safeReferrer(value: string) {
  const url = safeUrl(value);
  if (!url) return undefined;

  url.search = '';
  url.hash = '';
  return url.toString();
}

function safeUrl(value: string) {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

function compactTouch(touch: MarketingTouch) {
  return {
    ...touch,
    landing_page: touch.landing_page.slice(0, MAX_ATTRIBUTE_VALUE_LENGTH),
    referrer: touch.referrer?.slice(0, MAX_ATTRIBUTE_VALUE_LENGTH),
  };
}

function createSessionId() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }

  return `cm-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function sanitizeAttributeKey(value?: string | null) {
  if (!value) return '';
  return value.replace(/[^\w-]/g, '').slice(0, 64);
}

function sanitizeAttributeValue(value?: string | null) {
  if (!value) return '';
  return stripControlCharacters(value)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_ATTRIBUTE_VALUE_LENGTH);
}

function stripControlCharacters(value: string) {
  return Array.from(value)
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join('');
}
