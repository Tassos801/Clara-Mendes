// Relative imports keep this module loadable by the plain-Node test runner,
// which cannot resolve the Vite "~" alias.
import {countryPhrase} from './deliveryReach.ts';
import {deliversTo} from './markets.ts';

/** The footer line beside "Change". */
export function deliveringTo(code: string): string {
  return deliversTo(code)
    ? `Delivering to ${countryPhrase(code)}`
    : `We don’t deliver to ${countryPhrase(code)}`;
}

/**
 * Where the footer's change comes back to: this page, but the start of a
 * product list. Scrolling puts a cursor in the address, and the list is
 * another one in the next country.
 */
export function countryReturnPath(pathname: string, search: string): string {
  const params = new URLSearchParams(search);
  params.delete('cursor');
  params.delete('direction');
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}

/** Set in sessionStorage by a country form, read by the page it returns to. */
export const COUNTRY_CHANGE_KEY = 'cm:delivery-country';

/** Which form was sent: a product page's note shows its own error. */
export type CountryChangeOrigin = 'note' | 'switch';

/**
 * The message after a country change. The page reloads at its top, away
 * from the footer or drawer the change was made in, so it says what happened.
 */
export function countryChangeNotice({
  code,
  failed,
  origin,
}: {
  code: string;
  failed: boolean;
  origin: string | null;
}): string | null {
  if (!origin) return null;
  if (failed) {
    return origin === 'switch'
      ? 'We couldn’t change the delivery country. Please try again.'
      : null;
  }
  return `Now delivering to ${countryPhrase(code)}.`;
}
