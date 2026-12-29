import {data} from 'react-router';
import type {Route} from './+types/api.cart-attribution';
import {MARKETING_ATTRIBUTION_INPUT_NAME} from '~/lib/marketingAttribution';
import {attachMarketingCartAttributes} from '~/lib/marketingCartAttach.server';

const MAX_VALUE_LENGTH = 20_000;

export async function loader() {
  return data({ok: false}, {status: 405});
}

/** A cart filled before the visitor accepted (MarketingAttribution.tsx). */
export async function action({request, context}: Route.ActionArgs) {
  if (request.method !== 'POST') return data({ok: false}, {status: 405});

  const value = (await request.formData()).get(
    MARKETING_ATTRIBUTION_INPUT_NAME,
  );
  if (typeof value !== 'string' || value.length > MAX_VALUE_LENGTH) {
    return data({ok: false}, {status: 400});
  }

  try {
    const {ok, status} = await attachMarketingCartAttributes({
      cart: context.cart,
      value,
    });
    return data({ok}, {status});
  } catch (error) {
    console.error('Unable to add the campaign to the cart.', error);
    return data({ok: false}, {status: 502});
  }
}
