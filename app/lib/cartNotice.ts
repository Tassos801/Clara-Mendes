/**
 * A short message above the page for a cart change whose own control cannot
 * show it: the "+" on a product card, or a line that was already taken off
 * the list. `CartConnectionGuard` renders it.
 */
export const CART_NOTICE_EVENT = 'clara:cart-notice';

export function showCartNotice(message: string) {
  window.dispatchEvent(
    new CustomEvent<string>(CART_NOTICE_EVENT, {detail: message}),
  );
}
