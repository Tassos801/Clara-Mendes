/**
 * The delivery window the product page's Shipping text
 * (components/ProductShippingText.tsx) states for this buyer, for the short
 * line beside "Dispatched in ...": the US window for a US buyer who reads
 * it there, the EU window for an EU buyer, the international window
 * elsewhere. Null where that text states no window for the buyer: a curated
 * product's own shipping copy, or an EU-only line outside the EU.
 *
 * It only picks among the windows the page already states
 * (lib/storefrontBasics.ts); it never makes up a number.
 */
export function arrivalWindowForBuyer({
  buyerInEu,
  curatedShipping,
  deliveryWindow,
  internationalDeliveryWindow,
  isPlantPot,
  reach = 'worldwide',
  usDeliveryWindow,
}: {
  buyerInEu: boolean;
  curatedShipping?: string | null;
  deliveryWindow: string;
  internationalDeliveryWindow: string;
  isPlantPot: boolean;
  reach?: 'worldwide' | 'selected' | 'eu';
  usDeliveryWindow?: string | null;
}): string | null {
  if (curatedShipping) return null;
  // The same test ProductShippingText uses before its US sentence.
  if (usDeliveryWindow && !isPlantPot && reach !== 'eu') return usDeliveryWindow;
  if (buyerInEu) return deliveryWindow;
  return reach === 'eu' ? null : internationalDeliveryWindow;
}
