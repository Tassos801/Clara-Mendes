import {Link, useLoaderData} from 'react-router';
import type {Route} from './+types/policies.$handle';
import {type Shop} from '@shopify/hydrogen/storefront-api-types';
import {InkArrow} from '~/components/InkMark';
import {JumpLink} from '~/components/JumpLink';
import {WordsHead} from '~/components/PageHead';
import {cleanStorefrontPolicy, type PolicyName} from '~/lib/policyContent';
import {
  POLICY_META_DESCRIPTIONS,
  policyCanonicalPath,
} from '~/lib/policyMetadata';
import {withPolicySections} from '~/lib/policySections';
import {buildSeoMeta, getCanonicalUrl} from '~/lib/seo';
import {SUPPORT_EMAIL} from '~/lib/storefrontBasics';
import plainPagesStyles from '~/styles/plain-pages.css?url';

type SelectedPolicies = keyof Pick<
  Shop,
  'privacyPolicy' | 'shippingPolicy' | 'termsOfService' | 'refundPolicy'
>;

export const links: Route.LinksFunction = () => [
  {rel: 'stylesheet', href: plainPagesStyles},
];

export const meta: Route.MetaFunction = ({data}) => {
  if (!data?.policy) return [{title: 'Policy | Clara Mendes'}];

  return buildSeoMeta({
    title: data.policy.title,
    description: data.description,
    url: data.canonicalUrl,
  });
};

export async function loader({params, context, request}: Route.LoaderArgs) {
  if (!params.handle) {
    throw new Response('No handle was passed in', {status: 404});
  }

  const policyName = params.handle.replace(
    /-([a-z])/g,
    (_: unknown, m1: string) => m1.toUpperCase(),
  ) as SelectedPolicies & PolicyName;
  const canonicalPath = policyCanonicalPath(params.handle);
  if (!canonicalPath) {
    throw new Response('Could not find the policy', {status: 404});
  }

  const data = await context.storefront.query(POLICY_CONTENT_QUERY, {
    variables: {
      privacyPolicy: false,
      shippingPolicy: false,
      termsOfService: false,
      refundPolicy: false,
      [policyName]: true,
      language: context.storefront.i18n?.language,
    },
  });

  const policy = cleanStorefrontPolicy(policyName, data.shop?.[policyName]);

  if (!policy) {
    throw new Response('Could not find the policy', {status: 404});
  }

  const {body, sections} = withPolicySections(policy.body);

  return {
    policy: {...policy, body},
    sections,
    description: POLICY_META_DESCRIPTIONS[policyName],
    canonicalUrl: getCanonicalUrl(request, canonicalPath),
  };
}

export default function Policy() {
  const {policy, sections} = useLoaderData<typeof loader>();

  return (
    <div className="policies-page policy-detail">
      <WordsHead
        blue={{label: 'All policies', to: '/policies'}}
        drawing="neo-deco"
        name={policy.title}
        trail={[
          {label: 'Home', to: '/'},
          {label: 'Policies', to: '/policies'},
          {label: policy.title},
        ]}
      />

      <div
        className={`policy-sheet${sections.length > 0 ? ' policy-sheet--toc' : ''}`}
      >
        {sections.length > 0 ? (
          <nav className="policy-toc" aria-labelledby="policy-toc-heading">
            <p className="policy-toc-title" id="policy-toc-heading">
              On this page
            </p>
            <ul>
              {sections.map((section) => (
                <li key={section.id}>
                  <JumpLink section={section.id}>{section.title}</JumpLink>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}

        {/* Admin-authored HTML: hand-pasted <img> tags must use Shopify-hosted
          URLs — other hosts are blocked by the img-src allowlist in app/lib/csp.ts. */}
        <article
          className="policy-body-content"
          dangerouslySetInnerHTML={{__html: policy.body}}
        />
      </div>

      <div className="sp-line policy-footer-nav">
        <p className="policy-help">
          Still have a question? Email{' '}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> and we&apos;ll
          reply within one business day.
        </p>
        <div className="policy-footer-links">
          <Link to="/collections/all" className="text-link">
            Back to the shop
          </Link>
          <Link to="/policies" className="text-link">
            <InkArrow to="left" /> All policies
          </Link>
        </div>
      </div>
    </div>
  );
}

// NOTE: https://shopify.dev/docs/api/storefront/latest/objects/Shop
const POLICY_CONTENT_QUERY = `#graphql
  fragment Policy on ShopPolicy {
    body
    handle
    id
    title
    url
  }
  query Policy(
    $country: CountryCode
    $language: LanguageCode
    $privacyPolicy: Boolean!
    $refundPolicy: Boolean!
    $shippingPolicy: Boolean!
    $termsOfService: Boolean!
  ) @inContext(language: $language, country: $country) {
    shop {
      privacyPolicy @include(if: $privacyPolicy) {
        ...Policy
      }
      shippingPolicy @include(if: $shippingPolicy) {
        ...Policy
      }
      termsOfService @include(if: $termsOfService) {
        ...Policy
      }
      refundPolicy @include(if: $refundPolicy) {
        ...Policy
      }
    }
  }
` as const;
