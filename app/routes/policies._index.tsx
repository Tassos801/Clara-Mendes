import {useLoaderData, Link} from 'react-router';
import type {Route} from './+types/policies._index';
import type {PoliciesQuery, PolicyItemFragment} from 'storefrontapi.generated';
import {InkArrow} from '~/components/InkMark';
import {WordsHead} from '~/components/PageHead';
import {buildSeoMeta, getCanonicalUrl} from '~/lib/seo';
import plainPagesStyles from '~/styles/plain-pages.css?url';

export const links: Route.LinksFunction = () => [
  {rel: 'stylesheet', href: plainPagesStyles},
];

export const meta: Route.MetaFunction = ({data}) => {
  return buildSeoMeta({
    title: 'Policies',
    description:
      'Read the Clara Mendes shipping, returns, privacy, and terms of service policies.',
    url: data?.canonicalUrl ?? 'https://shopclaramendes.com/policies',
  });
};

const POLICY_DESCRIPTIONS: Record<string, string> = {
  'privacy-policy':
    'How we collect, use, and protect the details you share with us.',
  'shipping-policy':
    'Timelines, carriers, and the journey each object takes to your door.',
  'terms-of-service':
    'The quiet framework that governs our relationship with you.',
  'refund-policy':
    'Returns, exchanges, and how we resolve the rare piece that falls short.',
};

export async function loader({context, request}: Route.LoaderArgs) {
  const data: PoliciesQuery = await context.storefront.query(POLICIES_QUERY);

  const shopPolicies = data.shop;
  const policies: PolicyItemFragment[] = [
    shopPolicies?.privacyPolicy,
    shopPolicies?.shippingPolicy,
    shopPolicies?.termsOfService,
    shopPolicies?.refundPolicy,
  ].filter((policy): policy is PolicyItemFragment => policy != null);

  if (!policies.length) {
    throw new Response('No policies found', {status: 404});
  }

  return {
    policies,
    canonicalUrl: getCanonicalUrl(request, '/policies'),
  };
}

export default function Policies() {
  const {policies} = useLoaderData<typeof loader>();

  return (
    <div className="policies-page">
      <WordsHead
        blue={{label: 'Ask us instead', to: '/contact'}}
        drawing="neo-deco"
        name={
          <>
            The <i>fine print</i>, kept quiet.
          </>
        }
        trail={[{label: 'Home', to: '/'}, {label: 'Policies'}]}
      >
        <p>
          The agreements and practices that shape every order — written plainly,
          so nothing gets in the way of the object.
        </p>
      </WordsHead>

      <ul className="policies-list" aria-label="Shop policies">
        {policies.map((policy) => (
          <li key={policy.id} className="policies-list-item">
            <Link to={`/policies/${policy.handle}`} className="policy-link">
              <span className="policy-body">
                <span className="policy-title">{policy.title}</span>
                {POLICY_DESCRIPTIONS[policy.handle] ? (
                  <span className="policy-desc">
                    {POLICY_DESCRIPTIONS[policy.handle]}
                  </span>
                ) : null}
              </span>
              <span className="policy-arrow" aria-hidden="true">
                <InkArrow />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

const POLICIES_QUERY = `#graphql
  fragment PolicyItem on ShopPolicy {
    id
    title
    handle
  }
  query Policies ($country: CountryCode, $language: LanguageCode)
    @inContext(country: $country, language: $language) {
    shop {
      privacyPolicy {
        ...PolicyItem
      }
      shippingPolicy {
        ...PolicyItem
      }
      termsOfService {
        ...PolicyItem
      }
      refundPolicy {
        ...PolicyItem
      }
    }
  }
` as const;
