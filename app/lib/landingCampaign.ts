import {
  ATTRIBUTION_PARAMS,
  UTM_PARAMS,
  landingCampaignUrl,
} from './marketingAttribution.ts';

type CustomerPrivacyChoice = {
  currentVisitorConsent: () => Record<string, unknown>;
  shouldShowBanner: () => boolean;
};

type ConsentGrant = {analyticsAllowed: boolean; marketingAllowed: boolean};

/**
 * `visitorConsentCollected` also fires before the visitor has answered the
 * banner, with everything refused. Hydrogen tells the two apart in the same
 * way: the banner is still due and no category has an answer.
 */
export function consentChoiceFromCustomerPrivacy(
  customerPrivacy: Partial<CustomerPrivacyChoice> | null | undefined,
): 'made' | 'open' {
  if (
    typeof customerPrivacy?.shouldShowBanner !== 'function' ||
    typeof customerPrivacy.currentVisitorConsent !== 'function'
  ) {
    return 'open';
  }
  if (!customerPrivacy.shouldShowBanner()) return 'made';

  const consent = customerPrivacy.currentVisitorConsent() ?? {};
  return ['analytics', 'marketing', 'preferences'].some((category) =>
    Boolean(consent[category]),
  )
    ? 'made'
    : 'open';
}

/**
 * Shopify's page view reads the campaign from the address bar, and it is
 * only sent once the visitor accepts. Accepted on the second page, the visit
 * reached Shopify's reports as "direct" (reproduced on the live site,
 * 2026-12-29). So the tags the visitor arrived with go back into the address
 * first. Click ids identify an ad click, so they need marketing consent; the
 * campaign's name needs analytics consent.
 */
export function restoreLandingCampaign({
  analyticsAllowed,
  marketingAllowed,
}: ConsentGrant) {
  const landing = landingCampaignUrl();
  if (!landing || (!analyticsAllowed && !marketingAllowed)) return;

  const current = new URL(window.location.href);
  if (ATTRIBUTION_PARAMS.some((param) => current.searchParams.has(param))) {
    return;
  }

  const tags = new URL(landing).searchParams;
  for (const param of marketingAllowed ? ATTRIBUTION_PARAMS : UTM_PARAMS) {
    const value = tags.get(param);
    if (value) current.searchParams.set(param, value);
  }
  // The router's own entry (its key and index) stays, so Back still works.
  window.history.replaceState(
    window.history.state,
    '',
    `${current.pathname}${current.search}${current.hash}`,
  );
}
