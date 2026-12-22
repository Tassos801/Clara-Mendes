import {useId} from 'react';
import {
  COUNTRY_CHANGE_KEY,
  type CountryChangeOrigin,
} from '~/lib/deliveryCountry';
import type {DeliveryCountryChoice} from '~/lib/deliveryReach';

/** Lets the page the change returns to say that it worked. */
export function rememberCountryChange(origin: CountryChangeOrigin) {
  try {
    window.sessionStorage.setItem(COUNTRY_CHANGE_KEY, origin);
  } catch {
    // Storage is blocked: the change still goes through, without a message.
  }
}

/**
 * Picks the delivery country. The /locale action moves the cart to it too
 * and comes back to `redirectTo`; a plain form post reloads every price.
 */
export function DeliveryCountryForm({
  choices,
  countryCode,
  origin,
  redirectTo,
}: {
  choices: readonly DeliveryCountryChoice[];
  countryCode: string;
  origin: CountryChangeOrigin;
  redirectTo: string;
}) {
  const selectId = useId();
  const listed = choices.some((choice) => choice.code === countryCode);

  return (
    <form
      action="/locale"
      className="delivery-country-form"
      method="post"
      onSubmit={() => rememberCountryChange(origin)}
    >
      <input name="redirectTo" type="hidden" value={redirectTo} />
      <label className="sr-only" htmlFor={selectId}>
        Delivery country
      </label>
      <select
        defaultValue={listed ? countryCode : ''}
        id={selectId}
        name="country"
        required
      >
        {listed ? null : (
          <option disabled value="">
            Choose a country
          </option>
        )}
        {choices.map((choice) => (
          <option key={choice.code} value={choice.code}>
            {choice.name}
          </option>
        ))}
      </select>
      <button className="secondary-button" type="submit">
        Update
      </button>
    </form>
  );
}
