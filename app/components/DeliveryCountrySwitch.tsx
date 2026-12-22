import {type ReactNode, useEffect, useRef, useState} from 'react';
import {useRouteLoaderData} from 'react-router';
import {countryPhrase} from '~/lib/deliveryReach';
import {DELIVERY_COUNTRIES, deliversTo} from '~/lib/markets';
import type {loader as rootLoader} from '~/root';
import {DeliveryCountryForm, rememberCountryChange} from './DeliveryCountryForm';

/**
 * A line that names the delivery country, with "Change" beside it: in the
 * footer of every page and under the cart's subtotal. It opens the country
 * picker, and a way back for a shopper who chose another country than the
 * one they are in. The picker's 205 options are rendered on first opening.
 */
export function DeliveryCountrySwitch({
  children,
  countryCode,
  redirectTo,
}: {
  children: ReactNode;
  countryCode: string;
  redirectTo: string;
}) {
  const here = useRouteLoaderData<typeof rootLoader>('root')?.deliveryCountry
    .here;
  const details = useRef<HTMLDetailsElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // Rendered on the first opening; `shown` counts the openings.
  const [shown, setShown] = useState(0);

  useEffect(() => {
    // Opened before the page's code was ready.
    if (details.current?.open) setShown((count) => count || 1);
  }, []);

  useEffect(() => {
    // The footer's line is often at the bottom edge of the screen.
    if (shown) panel.current?.scrollIntoView({block: 'nearest'});
  }, [shown]);

  return (
    <details
      className="delivery-country-switch"
      onToggle={(event) => {
        if (event.currentTarget.open) setShown((count) => count + 1);
      }}
      ref={details}
    >
      <summary>
        <span>{children}</span>{' '}
        <span className="delivery-country-change">Change</span>
      </summary>
      {shown ? (
        <div className="delivery-country-panel" ref={panel}>
          <DeliveryCountryForm
            choices={DELIVERY_COUNTRIES}
            countryCode={countryCode}
            key={countryCode}
            origin="switch"
            redirectTo={redirectTo}
          />
          {here && here !== countryCode && deliversTo(here) ? (
            <form
              action="/locale"
              method="post"
              onSubmit={() => rememberCountryChange('switch')}
            >
              <input name="redirectTo" type="hidden" value={redirectTo} />
              <button
                className="delivery-country-back"
                name="country"
                type="submit"
                value={here}
              >
                Back to {countryPhrase(here)}
              </button>
            </form>
          ) : null}
        </div>
      ) : null}
    </details>
  );
}
