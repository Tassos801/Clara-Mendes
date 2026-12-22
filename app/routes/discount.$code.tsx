import {redirect} from 'react-router';
import type {Route} from './+types/discount.$code';
import {recreateMissingCart} from '~/lib/cartRecovery';
import {toLocalPath, withSearchParams} from '~/lib/redirect';

/**
 * Automatically applies a discount found on the url
 * If a cart exists it's updated with the discount, otherwise a cart is created with the discount already applied
 *
 * @example
 * Example path applying a discount and optional redirecting (defaults to the home page)
 * ```js
 * /discount/FREESHIPPING?redirect=/products
 *
 * ```
 */
export async function loader({request, context, params}: Route.LoaderArgs) {
  const {cart} = context;
  const {code} = params;

  const url = new URL(request.url);
  const searchParams = new URLSearchParams(url.search);
  const redirectParam =
    toLocalPath(
      searchParams.get('redirect') || searchParams.get('return_to'),
    ) ?? '/';

  searchParams.delete('redirect');
  searchParams.delete('return_to');

  // Remaining parameters (utm_*, etc.) join the target's own query string.
  const redirectUrl = withSearchParams(redirectParam, searchParams);

  if (!code) {
    return redirect(redirectUrl);
  }

  // The page behind the link matters more than the code: if Shopify cannot
  // be reached, the visitor still gets there.
  let headers = new Headers();
  try {
    const result = await recreateMissingCart(
      await cart.updateDiscountCodes([code]),
      () => cart.create({discountCodes: [code]}),
    );
    if (result?.cart?.id) headers = cart.setCartId(result.cart.id);
  } catch (error) {
    console.error('Discount link could not apply its code.', error);
  }

  // Using set-cookie on a 303 redirect will not work if the domain origin have port number (:3000)
  // If there is no cart id and a new cart id is created in the progress, it will not be set in the cookie
  // on localhost:3000
  return redirect(redirectUrl, {
    status: 303,
    headers,
  });
}
