import {Link, useLoaderData} from 'react-router';
import type {Route} from './+types/blogs.$blogHandle.$articleHandle';
import {Image} from '@shopify/hydrogen';
import {InkArrow} from '~/components/InkMark';
import {ItalicEnd, WordsHead} from '~/components/PageHead';
import {StructuredData} from '~/components/StructuredData';
import {redirectIfHandleIsLocalized} from '~/lib/redirect';
import {breadcrumbSchema, buildSeoMeta, SITE_NAME} from '~/lib/seo';
import {STOREFRONT_ORIGIN} from '~/lib/storefrontBasics';
import styles from '~/styles/journal.css?url';

export const links: Route.LinksFunction = () => [
  {rel: 'stylesheet', href: styles},
];

export const meta: Route.MetaFunction = ({data, params}) => {
  return buildSeoMeta({
    description:
      data?.article.seo?.description ||
      `${data?.article.title ?? 'An issue'} — from Karina of Time, the ${SITE_NAME} journal.`,
    image: data?.article.image?.url,
    title: data?.article.seo?.title || data?.article.title || 'Journal',
    url: `${STOREFRONT_ORIGIN}/blogs/${params.blogHandle}/${params.articleHandle}`,
  });
};

export async function loader(args: Route.LoaderArgs) {
  // Start fetching non-critical data without blocking time to first byte
  const deferredData = loadDeferredData(args);

  // Await the critical data required to render initial state of the page
  const criticalData = await loadCriticalData(args);

  return {...deferredData, ...criticalData};
}

/**
 * Load data necessary for rendering content above the fold. This is the critical data
 * needed to render the page. If it's unavailable, the whole page should 400 or 500 error.
 */
async function loadCriticalData({context, request, params}: Route.LoaderArgs) {
  const {blogHandle, articleHandle} = params;

  if (!articleHandle || !blogHandle) {
    throw new Response('Not found', {status: 404});
  }

  const [{blog}] = await Promise.all([
    context.storefront.query(ARTICLE_QUERY, {
      variables: {blogHandle, articleHandle},
    }),
    // Add other queries here, so that they are loaded in parallel
  ]);

  if (!blog?.articleByHandle) {
    throw new Response(null, {status: 404});
  }

  redirectIfHandleIsLocalized(
    request,
    {
      handle: articleHandle,
      data: blog.articleByHandle,
    },
    {
      handle: blogHandle,
      data: blog,
    },
  );

  const article = blog.articleByHandle;

  return {article, blogHandle: blog.handle, blogTitle: blog.title};
}

/**
 * Load data for rendering content below the fold. This data is deferred and will be
 * fetched after the initial page load. If it's unavailable, the page should still 200.
 * Make sure to not throw any errors here, as it will cause the page to 500.
 */
function loadDeferredData({context}: Route.LoaderArgs) {
  return {};
}

export default function Article() {
  const {article, blogHandle, blogTitle} = useLoaderData<typeof loader>();
  const {title, image, contentHtml} = article;

  // A fixed zone keeps the server and browser text identical for hydration.
  const publishedDate = new Intl.DateTimeFormat('en-GB', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(article.publishedAt));

  const articleUrl = `${STOREFRONT_ORIGIN}/blogs/${blogHandle}/${article.handle}`;

  return (
    <div className="kot-article-root">
      <StructuredData
        data={[
          {
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: title,
            datePublished: article.publishedAt,
            image: image?.url ? [image.url] : undefined,
            // Issues are studio dispatches: the organization is the author.
            // (The admin's author picker only offers staff accounts, whose
            // real names must not become public bylines.)
            author: {'@type': 'Organization', name: SITE_NAME},
            publisher: {'@type': 'Organization', name: SITE_NAME},
            url: articleUrl,
          },
          breadcrumbSchema({
            items: [
              {
                name: blogTitle,
                url: `${STOREFRONT_ORIGIN}/blogs/${blogHandle}`,
              },
              {name: title, url: articleUrl},
            ],
          }),
        ]}
      />

      <article className="kot-article">
        <WordsHead
          blue={{label: 'All issues', to: `/blogs/${blogHandle}`}}
          drawing="anna-atkins"
          name={<ItalicEnd>{title}</ItalicEnd>}
          trail={[
            {label: blogTitle, to: `/blogs/${blogHandle}`},
            {label: title},
          ]}
          yellow={<time dateTime={article.publishedAt}>{publishedDate}</time>}
        />

        {image && (
          <figure className="kot-article-cover">
            <Image
              data={image}
              sizes="(min-width: 900px) 840px, 94vw"
              loading="eager"
            />
          </figure>
        )}

        {/* Admin-authored HTML: hand-pasted <img> tags must use Shopify-hosted
            URLs — other hosts are blocked by the img-src allowlist in app/lib/csp.ts. */}
        <div
          dangerouslySetInnerHTML={{__html: contentHtml}}
          className="kot-article-body"
        />

        <Link
          className="sf-plane sf-plane--blue kot-shop"
          prefetch="intent"
          to={`/blogs/${blogHandle}`}
        >
          <span>All issues</span>
          <InkArrow />
        </Link>
      </article>
    </div>
  );
}

// NOTE: https://shopify.dev/docs/api/storefront/latest/objects/blog#field-blog-articlebyhandle
const ARTICLE_QUERY = `#graphql
  query Article(
    $articleHandle: String!
    $blogHandle: String!
    $country: CountryCode
    $language: LanguageCode
  ) @inContext(language: $language, country: $country) {
    blog(handle: $blogHandle) {
      handle
      title
      articleByHandle(handle: $articleHandle) {
        handle
        title
        contentHtml
        publishedAt
        author: authorV2 {
          name
        }
        image {
          id
          altText
          url
          width
          height
        }
        seo {
          description
          title
        }
      }
    }
  }
` as const;
