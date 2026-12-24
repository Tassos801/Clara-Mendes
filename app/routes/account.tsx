import {Form, Outlet, useLoaderData} from 'react-router';
import type {Route} from './+types/account';
import {WordsHead} from '~/components/PageHead';
import {CUSTOMER_DETAILS_QUERY} from '~/graphql/customer-account/CustomerDetailsQuery';
import plainPagesStyles from '~/styles/plain-pages.css?url';

export const links: Route.LinksFunction = () => [
  {rel: 'stylesheet', href: plainPagesStyles},
];

export const meta: Route.MetaFunction = () => {
  return [{title: 'Account | Clara Mendes'}];
};

/** A shared computer must not show the name and addresses again on Back. */
export const headers: Route.HeadersFunction = () => ({
  'Cache-Control': 'no-cache, no-store, must-revalidate',
});

export function shouldRevalidate() {
  return true;
}

export async function loader({context}: Route.LoaderArgs) {
  const {customerAccount} = context;
  const {data, errors} = await customerAccount.query(CUSTOMER_DETAILS_QUERY, {
    variables: {
      language: customerAccount.i18n.language,
    },
  });

  if (errors?.length || !data?.customer) {
    throw new Response('Customer account not found', {status: 404});
  }

  return {customer: data.customer};
}

export default function Account() {
  const {customer} = useLoaderData<typeof loader>();
  const name = [customer.firstName, customer.lastName]
    .filter(Boolean)
    .join(' ');
  const addresses = customer.addresses.nodes;

  return (
    <div className="account-page">
      <WordsHead
        blue={{label: 'Continue shopping', to: '/collections/all'}}
        name={
          name ? (
            <>
              Welcome, <i>{name}</i>
            </>
          ) : (
            <>
              Your <i>account</i>
            </>
          )
        }
        trail={[{label: 'Home', to: '/'}, {label: 'Account'}]}
      >
        <p>Your details and saved addresses.</p>
      </WordsHead>

      <section className="sp-line account-summary" aria-label="Account summary">
        <div>
          <h2>Saved addresses</h2>
          {addresses.length > 0 ? (
            <div className="account-addresses">
              {addresses.map((address) => (
                <address key={address.id}>
                  {address.formatted.map((line) => (
                    <span key={line}>{line}</span>
                  ))}
                </address>
              ))}
            </div>
          ) : (
            <p className="small-muted">
              Saved delivery addresses will appear after Shopify records them.
            </p>
          )}
        </div>

        <div className="account-actions">
          <Form method="post" action="/account/logout">
            <button className="text-button" type="submit">
              Sign out
            </button>
          </Form>
        </div>
      </section>

      <Outlet />
    </div>
  );
}
