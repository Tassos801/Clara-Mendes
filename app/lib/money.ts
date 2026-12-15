export type MoneyAmount = {amount: string; currencyCode: string};

export function formatMoney(price: MoneyAmount) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: price.currencyCode,
  }).format(Number(price.amount));
}

/** The checked shipping tables quote one item. Never extrapolate a rate
 * across quantities, add unlike currencies or create a cart for a quote. */
export function singleItemEstimate(
  price: MoneyAmount | undefined,
  shipping: MoneyAmount | null | undefined,
  quantity: number,
) {
  if (
    !price ||
    !shipping ||
    quantity !== 1 ||
    price.currencyCode !== shipping.currencyCode ||
    !['EUR', 'USD'].includes(price.currencyCode)
  )
    return null;
  const amounts = [price.amount, shipping.amount];
  if (!amounts.every((value) => /^\d+(?:\.\d+)?$/.test(value))) return null;
  const cents = amounts.reduce(
    (sum, value) => sum + Math.round(Number(value) * 100),
    0,
  );
  if (!Number.isSafeInteger(cents)) return null;
  return {
    shipping: formatMoney(shipping),
    total: formatMoney({
      amount: (cents / 100).toFixed(2),
      currencyCode: price.currencyCode,
    }),
  };
}

/** Merchandise total before any cart discounts, in the buyer's currency. */
export function purchaseLabels(price: MoneyAmount, quantity: number) {
  const total = formatMoney({
    ...price,
    amount: String(Number(price.amount) * quantity),
  });
  return {
    main: `Add to cart - ${total}`,
    sticky: `Add - ${total}`,
  };
}

/** The lowest price among the variants on sale, or null if none is. */
export function cheapestPrice(
  variants: ReadonlyArray<{availableForSale: boolean; price: MoneyAmount}>,
): MoneyAmount | null {
  const prices = variants
    .filter((variant) => variant.availableForSale)
    .map((variant) => variant.price)
    .filter((price) => Number.isFinite(Number(price.amount)));
  if (!prices.length) return null;
  return prices.reduce((low, price) =>
    Number(price.amount) < Number(low.amount) ? price : low,
  );
}
