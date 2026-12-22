import {cartSetIdDefault, createHydrogenContext} from '@shopify/hydrogen';
import {AppSession} from '~/lib/session';
import {CART_MUTATE_FRAGMENT, CART_QUERY_FRAGMENT} from '~/lib/fragments';
import {getLocaleFromRequest, savedMarketCountry} from '~/lib/markets';
import {withdrawOffersWhereUndeliverable} from '~/lib/undeliverable';

/** Shopify drops a cart that nobody has changed for 30 days. */
const CART_COOKIE_SECONDS = 60 * 60 * 24 * 30;

// Define the additional context object
const additionalContext = {
  // Additional context for custom properties, CMS clients, 3P SDKs, etc.
  // These will be available as both context.propertyName and context.get(propertyContext)
  // Example of complex objects that could be added:
  // cms: await createCMSClient(env),
  // reviews: await createReviewsClient(env),
} as const;

// Automatically augment HydrogenAdditionalContext with the additional context type
type AdditionalContextType = typeof additionalContext;

declare global {
  interface HydrogenAdditionalContext extends AdditionalContextType {}
}

/**
 * Creates Hydrogen context for React Router 7.9.x
 * Returns HydrogenRouterContextProvider with hybrid access patterns
 * */
export async function createHydrogenRouterContext(
  request: Request,
  env: Env,
  executionContext: ExecutionContext,
) {
  /**
   * Open a cache instance in the worker and a custom session instance.
   */
  if (!env?.SESSION_SECRET) {
    throw new Error('SESSION_SECRET environment variable is not set');
  }

  const waitUntil = executionContext.waitUntil.bind(executionContext);
  const [cache, session] = await Promise.all([
    caches.open('hydrogen'),
    AppSession.init(request, [env.SESSION_SECRET]),
  ]);

  const hydrogenContext = createHydrogenContext(
    {
      env,
      request,
      cache,
      waitUntil,
      session,
      i18n: getLocaleFromRequest(request, savedMarketCountry(request, session)),
      cart: {
        // Without an age the cookie ends with the browser session, so a cart
        // filled in the Instagram or Facebook browser was empty next time.
        setId: cartSetIdDefault({
          maxage: CART_COOKIE_SECONDS,
          samesite: 'Lax',
        }),
        queryFragment: CART_QUERY_FRAGMENT,
        mutateFragment: CART_MUTATE_FRAGMENT,
      },
    },
    additionalContext,
  );

  withdrawOffersWhereUndeliverable(hydrogenContext.storefront);

  return hydrogenContext;
}
