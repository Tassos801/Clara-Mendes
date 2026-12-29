import {useEffect, useRef} from 'react';
import {useFetcher, useLocation} from 'react-router';
import {useAnalytics, type VisitorConsentCollected} from '@shopify/hydrogen';
import {useMarketingCartCleanup} from '~/hooks/useMarketingCartCleanup';
import {useMarketingConsent} from '~/hooks/useMarketingConsent';
import {
  consentChoiceFromCustomerPrivacy,
  restoreLandingCampaign,
} from '~/lib/landingCampaign';
import {
  MARKETING_ATTRIBUTION_INPUT_NAME,
  captureMarketingAttribution,
  clearMarketingAttribution,
  forgetLandingCampaign,
  marketingAttributionToAttach,
  rememberLandingCampaign,
} from '~/lib/marketingAttribution';

export function MarketingAttributionCapture() {
  const location = useLocation();
  const {cart} = useAnalytics();
  const marketingConsent = useMarketingConsent();

  // The visitor's answer, taken on `window` in the capture phase: before
  // Hydrogen and the pixels (listening on `document`) send their first page
  // view, so that view already carries the campaign.
  useEffect(() => {
    rememberLandingCampaign();
    let answered = false;

    const onConsent = (event: Event) => {
      const grant = (event as CustomEvent<VisitorConsentCollected>).detail;
      const customerPrivacy = (
        window as {
          Shopify?: {
            customerPrivacy?: Parameters<
              typeof consentChoiceFromCustomerPrivacy
            >[0];
          };
        }
      ).Shopify?.customerPrivacy;
      if (
        !grant ||
        consentChoiceFromCustomerPrivacy(customerPrivacy) === 'open'
      ) {
        return;
      }

      // Only the first answer: later ones find the visit already reported.
      if (!answered) restoreLandingCampaign(grant);
      answered = true;
      if (grant.marketingAllowed) {
        captureMarketingAttribution(true);
      } else {
        forgetLandingCampaign();
      }
    };

    window.addEventListener('visitorConsentCollected', onConsent, true);
    return () => {
      window.removeEventListener('visitorConsentCollected', onConsent, true);
    };
  }, []);

  useEffect(() => {
    if (marketingConsent === 'granted') {
      captureMarketingAttribution(true);
    } else if (marketingConsent === 'denied') {
      clearMarketingAttribution();
    }
  }, [location.pathname, location.search, marketingConsent]);

  const currentCart = cart as {
    attributes?: Array<{key?: string | null; value?: string | null}>;
    id?: string;
    totalQuantity?: number;
  } | null;
  const currentAttributes = currentCart?.attributes ?? [];
  useMarketingCartCleanup({
    attributes: currentAttributes,
    consent: marketingConsent,
  });

  // A fetcher, not fetch(): the page then reads the cart again, so a later
  // withdrawal of consent finds these attributes and removes them.
  const {submit} = useFetcher({key: 'cart-attribution'});
  const attachedCartId = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (marketingConsent !== 'granted') attachedCartId.current = undefined;
    if (attachedCartId.current === currentCart?.id) return;
    const attribution = marketingAttributionToAttach({
      cart: currentCart,
      consent: marketingConsent,
    });
    if (!attribution) return;

    attachedCartId.current = currentCart?.id;
    void submit(
      {[MARKETING_ATTRIBUTION_INPUT_NAME]: attribution},
      {action: '/api/cart-attribution', method: 'POST'},
    );
  }, [currentCart, marketingConsent, submit]);

  return null;
}
