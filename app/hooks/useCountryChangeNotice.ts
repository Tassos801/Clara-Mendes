import {useEffect} from 'react';
import {useRouteLoaderData, useSearchParams} from 'react-router';
import {showCartNotice} from '~/lib/cartNotice';
import {COUNTRY_CHANGE_KEY, countryChangeNotice} from '~/lib/deliveryCountry';
import type {loader as rootLoader} from '~/root';

/** Says once, on the page a country change came back to, how it went. */
export function useCountryChangeNotice() {
  const code =
    useRouteLoaderData<typeof rootLoader>('root')?.deliveryCountry.code;
  const [searchParams] = useSearchParams();
  const failed = searchParams.has('country-error');

  useEffect(() => {
    if (!code) return;
    // After CartConnectionGuard, which shows it, has started to listen.
    const timer = window.setTimeout(() => {
      try {
        const origin = window.sessionStorage.getItem(COUNTRY_CHANGE_KEY);
        window.sessionStorage.removeItem(COUNTRY_CHANGE_KEY);
        const message = countryChangeNotice({code, failed, origin});
        if (message) showCartNotice(message);
      } catch {
        // Storage is blocked: nothing was remembered.
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [code, failed]);
}
