import {useSearchParams} from 'react-router';
import type {DeliveryCountryChoice} from '~/lib/deliveryReach';
import {DeliveryCountryForm} from './DeliveryCountryForm';

/**
 * Under a purchase button disabled because the item doesn't ship to the
 * buyer's country (not because it sold out): says so, and lets a buyer
 * sending it elsewhere switch the delivery country and come back to this
 * page; a plain form post works before hydration.
 */
export function DeliveryCountryNote({
  choices,
  countryCode,
  countryPhrase,
  redirectTo,
}: {
  choices: readonly DeliveryCountryChoice[] | null;
  countryCode: string;
  countryPhrase: string;
  redirectTo: string;
}) {
  // Set by the /locale action when it could not switch the country
  // (MARKET_ERROR_PARAM in markets.server.ts).
  const [searchParams] = useSearchParams();
  const failed = searchParams.has('country-error');

  return (
    <div className="delivery-country-note">
      <p>
        We don&rsquo;t deliver this item to {countryPhrase}.
        {choices?.length ? ' Sending it to another country? Choose where:' : ''}
      </p>
      {choices?.length ? (
        <DeliveryCountryForm
          choices={choices}
          countryCode={countryCode}
          origin="note"
          redirectTo={redirectTo}
        />
      ) : null}
      {failed ? (
        <p role="alert">
          We couldn&rsquo;t change the delivery country. Please try again.
        </p>
      ) : null}
    </div>
  );
}
