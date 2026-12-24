import {Analytics, CartForm, useOptimisticCart} from '@shopify/hydrogen';
import {data, useLoaderData} from 'react-router';
import type {Route} from './+types/cart';
import {CartMain} from '~/components/CartMain';
import {WordsHead} from '~/components/PageHead';
import {getCartOrNull} from '~/lib/cart';
import {
  CART_CONNECTION_MESSAGE,
  CART_EXPIRED_MESSAGE,
  DEFAULT_CART_ERROR,
  getCartFormErrorMessages,
} from '~/lib/cartFormErrors';
import {
  marketingAttributionToCartAttributes,
  MARKETING_ATTRIBUTION_INPUT_NAME,
  mergeCartAttributes,
} from '~/lib/marketingAttribution';
import {
  relevantCartWarnings,
  removeUnfulfilledLines,
} from '~/lib/cartLineWarnings';
import {showCartNotice} from '~/lib/cartNotice';
import {cartItemCountLabel} from '~/lib/cartPresentation';
import {
  cartCreateLines,
  isMissingCartResult,
  recreateMissingCart,
} from '~/lib/cartRecovery';
import {toLocalPath} from '~/lib/redirect';
import {signSkyCartLines} from '~/lib/sky/cartLines.server';
import plainPagesStyles from '~/styles/plain-pages.css?url';

export const links: Route.LinksFunction = () => [
  {rel: 'stylesheet', href: plainPagesStyles},
];

export const meta: Route.MetaFunction = () => {
  return [{title: 'Cart | Clara Mendes'}];
};

export async function loader({context}: Route.LoaderArgs) {
  return {
    cart: await getCartOrNull(context.cart),
  };
}

export async function action({request, context}: Route.ActionArgs) {
  const {cart} = context;
  const formData = await request.formData();
  const {action, inputs} = CartForm.getFormInput(formData);

  if (!action) {
    return data({errors: [{message: DEFAULT_CART_ERROR}]}, {status: 400});
  }

  let status = 200;
  let result;
  // What the customer submitted, so only warnings about that change reach
  // the form: Shopify re-attaches cart-level warnings (an inapplicable
  // discount code, say) to every later mutation.
  let submittedLineIds: string[] = [];
  let submittedMerchandiseIds: string[] = [];
  let warnedLines: Parameters<typeof relevantCartWarnings>[0]['lines'];

  // A Storefront outage, rate limit or dropped connection must come back to
  // the form that submitted as a message beside its control (CartFormError),
  // not throw to the root error boundary and replace the whole page.
  try {
    switch (action) {
      case CartForm.ACTIONS.AttributesUpdateInput:
        result = await cart.updateAttributes(inputs.attributes);
        break;
      case CartForm.ACTIONS.LinesAdd: {
        // Personalised star-map lines arrive unsigned from the browser; the
        // server validates them and attaches the HMAC before they enter the
        // cart, so the webhook can trust what it later fulfils.
        const signed = await signSkyCartLines(
          inputs.lines,
          context.env.SKY_SIGNING_SECRET,
        );
        if (!signed.ok) {
          return data({errors: [{message: signed.error}]}, {status: 400});
        }
        // After a paid order the cookie still names the old cart; the buyer's
        // next add starts a new one instead of failing.
        const added = await recreateMissingCart(
          await cart.addLines(signed.lines),
          () => cart.create({lines: cartCreateLines(signed.lines)}),
        );
        submittedMerchandiseIds = signed.lines.map(
          (line) => line.merchandiseId,
        );
        warnedLines = added.cart?.lines?.nodes;
        // Shopify keeps a sold-out line at quantity zero and only warns; drop
        // it again so the cart holds what the customer actually got, and let
        // the warning travel back to the form as the failure message.
        result = await removeUnfulfilledLines({
          result: added,
          removeLines: (lineIds) =>
            cart.removeLines(lineIds, {cartId: added.cart?.id}),
        });
        result = await updateCartAttribution({
          cart,
          formData,
          result,
        });
        break;
      }
      case CartForm.ACTIONS.LinesUpdate:
        submittedLineIds = (inputs.lines as Array<{id: string}>).map(
          (line) => line.id,
        );
        result = await cart.updateLines(inputs.lines);
        break;
      case CartForm.ACTIONS.LinesRemove:
        submittedLineIds = inputs.lineIds as string[];
        result = await cart.removeLines(inputs.lineIds);
        break;
      case CartForm.ACTIONS.DiscountCodesUpdate: {
        const formDiscountCode = formData.get('discountCode');
        const discountCodes = [
          ...(typeof formDiscountCode === 'string' && formDiscountCode
            ? [formDiscountCode]
            : []),
          ...((inputs.discountCodes as string[] | undefined) ?? []),
        ];
        result = await cart.updateDiscountCodes(discountCodes);
        break;
      }
      case CartForm.ACTIONS.GiftCardCodesAdd: {
        const formGiftCardCode = formData.get('giftCardCode');
        const giftCardCodes =
          typeof formGiftCardCode === 'string' && formGiftCardCode
            ? [formGiftCardCode]
            : ((inputs.giftCardCodes as string[] | undefined) ?? []);
        result = await cart.addGiftCardCodes(giftCardCodes);
        break;
      }
      case CartForm.ACTIONS.GiftCardCodesRemove:
        result = await cart.removeGiftCardCodes(inputs.giftCardCodes);
        break;
      case CartForm.ACTIONS.BuyerIdentityUpdate:
        result = await cart.updateBuyerIdentity(inputs.buyerIdentity);
        break;
      default:
        return data({errors: [{message: DEFAULT_CART_ERROR}]}, {status: 400});
    }
  } catch (error) {
    console.error('Cart action failed.', {action, error});
    return data({errors: [{message: DEFAULT_CART_ERROR}]}, {status: 502});
  }

  if (isMissingCartResult(result)) {
    result = {...result, userErrors: [{message: CART_EXPIRED_MESSAGE}]};
  }

  const cartResult = result?.cart;
  const headers = cartResult?.id
    ? cart.setCartId(cartResult.id)
    : new Headers();
  const redirectTo = toLocalPath(formData.get('redirectTo'));

  if (redirectTo) {
    status = 303;
    headers.set('Location', redirectTo);
  }

  return data(
    {
      cart: cartResult,
      errors: result?.errors,
      userErrors: result?.userErrors,
      warnings: relevantCartWarnings({
        action,
        warnings: result?.warnings,
        lineIds: submittedLineIds,
        merchandiseIds: submittedMerchandiseIds,
        lines: warnedLines ?? cartResult?.lines?.nodes,
      }),
    },
    {status, headers},
  );
}

/**
 * The offline guard (CartConnectionGuard) only knows what the device reports.
 * In a lift or on a captive portal the phone still says it is online and the
 * request fails; left alone, React Router replaces the whole page with the
 * error page. It comes back to the form as a message instead. The 503 also
 * skips the page refresh that follows a cart change, which would fail the
 * same way.
 */
export async function clientAction({
  request,
  serverAction,
}: Route.ClientActionArgs) {
  const submitted = CartForm.getFormInput(await request.clone().formData());

  try {
    const result = await serverAction();
    const [message] = getCartFormErrorMessages(result);
    // A removed line leaves the list at once and takes its own message
    // with it, and an expired cart leaves no list at all.
    if (
      message &&
      (submitted.action === CartForm.ACTIONS.LinesRemove ||
        message === CART_EXPIRED_MESSAGE)
    ) {
      showCartNotice(message);
    }
    return result;
  } catch (error) {
    // Redirects travel as thrown responses.
    if (error instanceof Response) throw error;
    if (submitted.action === CartForm.ACTIONS.LinesRemove) {
      showCartNotice(CART_CONNECTION_MESSAGE);
    }
    return data(
      {errors: [{message: CART_CONNECTION_MESSAGE}]},
      {status: 503},
    );
  }
}

async function updateCartAttribution({
  cart,
  formData,
  result,
}: {
  cart: Route.ActionArgs['context']['cart'];
  formData: FormData;
  result: any;
}) {
  const cartResult = result?.cart;
  const attributionAttributes = marketingAttributionToCartAttributes(
    formData.get(MARKETING_ATTRIBUTION_INPUT_NAME),
  );

  if (!cartResult?.id || attributionAttributes.length === 0) {
    return result;
  }

  const attributes = mergeCartAttributes(
    cartResult.attributes,
    attributionAttributes,
  );

  try {
    const updatedResult = await cart.updateAttributes(attributes, {
      cartId: cartResult.id,
    });

    if (updatedResult?.errors?.length || updatedResult?.userErrors?.length) {
      console.warn('Unable to persist marketing attribution cart attributes.', {
        errors: updatedResult.errors,
        userErrors: updatedResult.userErrors,
      });
      return result;
    }

    return updatedResult?.cart
      ? {
          ...result,
          cart: updatedResult.cart,
          warnings: [
            ...((result?.warnings as unknown[]) ?? []),
            ...((updatedResult?.warnings as unknown[]) ?? []),
          ],
        }
      : result;
  } catch (error) {
    console.warn('Unable to update cart attribution attributes.', error);
    return result;
  }
}

export default function Cart() {
  const {cart} = useLoaderData<typeof loader>();
  const count = useOptimisticCart(cart)?.totalQuantity ?? 0;

  return (
    <div className="cart-page">
      <Analytics.CartView />
      <WordsHead
        blue={{label: 'Keep looking', to: '/collections/all'}}
        name={
          <>
            Your <i>cart</i>
          </>
        }
        trail={[{label: 'Home', to: '/'}, {label: 'Cart'}]}
        yellow={count > 0 ? cartItemCountLabel(count) : undefined}
      >
        <p>Review your pieces, apply codes, and continue to secure checkout.</p>
      </WordsHead>

      <CartMain cart={cart} layout="page" />
    </div>
  );
}
