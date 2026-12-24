import {useEffect, useRef} from 'react';
import {Link, useLoaderData} from 'react-router';
import type {Route} from './+types/blogs.$blogHandle._index';
import {Image, getPaginationVariables} from '@shopify/hydrogen';
import {ensurePaginatedData} from '~/lib/pagination';
import type {ArticleItemFragment} from 'storefrontapi.generated';
import {InkArrow} from '~/components/InkMark';
import {ItalicEnd, WordsHead} from '~/components/PageHead';
import {PaginatedResourceSection} from '~/components/PaginatedResourceSection';
import {StructuredData} from '~/components/StructuredData';
import {redirectIfHandleIsLocalized} from '~/lib/redirect';
import {buildSeoMeta, SITE_NAME} from '~/lib/seo';
import {STOREFRONT_ORIGIN} from '~/lib/storefrontBasics';
import {BRAND} from '~/content/brand';
import styles from '~/styles/journal.css?url';

/**
 * The store's single journal. "Karina of Time" reads as wordplay on the
 * surface, but the name is literal: καρίνα is Greek for a ship's keel —
 * the line that holds a vessel steady through time. The index frames each
 * post as a numbered "issue" and presents covers on a slowly revolving
 * ring (a progressive enhancement — the ring is a flat scroll row on
 * mobile, reduced motion, and no-JS).
 */
export const KARINA_HANDLE = 'karina-of-time';

const KARINA_DESCRIPTION = BRAND.seo.journalDescription;

/**
 * Covers that keep the ring full (and the page alive) before enough
 * articles exist: two plates from each of the five capsules, ordered so
 * neighbouring covers never share a palette.
 */
const PLATE_CAPSULES = [
  ['quiet-form', 'Quiet Form'],
  ['patina-blue', 'Patina Blue'],
  ['sunlit-mosaic', 'Sunlit Mosaic'],
  ['neo-deco', 'Neo Deco'],
  ['midnight-garden', 'Midnight Garden'],
] as const;

const ROMAN = ['I', 'II', 'III'] as const;

type Cover = {
  key: string;
  href: string;
  label: string;
  title: string;
  /** Shopify-hosted article image, when the cover is an issue. */
  imageData?: NonNullable<ArticleItemFragment['image']>;
  /** Local plate artwork, when the cover is a print. */
  src?: string;
};

function plateCovers(): Cover[] {
  const covers: Cover[] = [];
  for (let plate = 0; plate < 2; plate++) {
    for (const [slug, name] of PLATE_CAPSULES) {
      covers.push({
        key: `${slug}-${plate + 1}`,
        href: `/collections/all?capsule=${slug}`,
        label: `Plate ${String(covers.length + 1).padStart(2, '0')}`,
        title: `${name} ${ROMAN[plate]}`,
        // 460 px JPEG copy (scripts/write-storefront-images.mjs): covers
        // are at most 230 CSS px wide.
        src: `/images/product-art/${slug}/${slug}-0${plate + 1}.w460.jpg`,
      });
    }
  }
  return covers;
}

export const links: Route.LinksFunction = () => [
  {rel: 'stylesheet', href: styles},
];

export const meta: Route.MetaFunction = ({data}) => {
  if (data?.blog.handle === KARINA_HANDLE) {
    return buildSeoMeta({
      description: KARINA_DESCRIPTION,
      // An issue-less journal must not be indexed as a thin page
      noIndex: !data?.hasArticles,
      title: 'Karina of Time — Journal',
      url: `${STOREFRONT_ORIGIN}/blogs/${KARINA_HANDLE}`,
    });
  }

  return buildSeoMeta({
    description:
      data?.blog.seo?.description ||
      'Notes and updates from the Clara Mendes studio.',
    noIndex: !data?.hasArticles,
    title: data?.blog.seo?.title || data?.blog.title || 'Journal',
    url: `${STOREFRONT_ORIGIN}/blogs/${data?.blog.handle ?? ''}`,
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
  const paginationVariables = getPaginationVariables(request, {
    pageBy: 12,
  });

  if (!params.blogHandle) {
    throw new Response(`blog not found`, {status: 404});
  }

  const [result] = await Promise.all([
    context.storefront.query(BLOGS_QUERY, {
      variables: {
        blogHandle: params.blogHandle,
        ...paginationVariables,
      },
    }),
    // Add other queries here, so that they are loaded in parallel
  ]);
  ensurePaginatedData(request, result);
  const {blog} = result;

  if (!blog?.articles) {
    throw new Response('Not found', {status: 404});
  }

  redirectIfHandleIsLocalized(request, {handle: params.blogHandle, data: blog});

  return {blog, hasArticles: blog.articles.nodes.length > 0};
}

/**
 * Load data for rendering content below the fold. This data is deferred and will be
 * fetched after the initial page load. If it's unavailable, the page should still 200.
 * Make sure to not throw any errors here, as it will cause the page to 500.
 */
function loadDeferredData({context}: Route.LoaderArgs) {
  return {};
}

export default function Blog() {
  const {blog} = useLoaderData<typeof loader>();

  if (blog.handle === KARINA_HANDLE) {
    return <KarinaJournal blog={blog} />;
  }

  return <GenericBlog blog={blog} />;
}

/* ─────────────────────────── Karina of Time ─────────────────────────── */

function KarinaJournal({
  blog,
}: {
  blog: Awaited<ReturnType<typeof loadCriticalData>>['blog'];
}) {
  const articles = blog.articles.nodes;
  const hasArticles = articles.length > 0;

  // BLOGS_QUERY lists newest first (PUBLISHED_AT, reverse), so the newest
  // issue carries the highest number. Numbers are fixed per article before
  // the covers drop imageless issues, so a cover and its ledger row agree.
  const issueNumbers = new Map(
    articles.map((article, index) => [
      article.id,
      String(articles.length - index).padStart(2, '0'),
    ]),
  );
  const issueNumber = (id: string) => issueNumbers.get(id) ?? '';

  const issueCovers: Cover[] = articles
    .filter((article) => article.image)
    .map((article) => ({
      key: article.id,
      href: `/blogs/${blog.handle}/${article.handle}`,
      label: `Issue ${issueNumber(article.id)}`,
      title: article.title,
      imageData: article.image!,
    }));

  // Keep the ring full while the journal is young; plates take over the
  // remaining seats and route into the capsules they show.
  const covers = [...issueCovers, ...plateCovers()].slice(0, 10);

  return (
    <div className="kot-root">
      <StructuredData
        data={[
          {
            '@context': 'https://schema.org',
            '@type': 'Blog',
            name: 'Karina of Time',
            alternateName: 'καρίνα',
            description: KARINA_DESCRIPTION,
            url: `${STOREFRONT_ORIGIN}/blogs/${KARINA_HANDLE}`,
            publisher: {
              '@type': 'Organization',
              name: SITE_NAME,
              url: STOREFRONT_ORIGIN,
            },
          },
        ]}
      />

      <WordsHead
        blue={{label: 'Read the issues', section: 'kot-issues'}}
        drawing="anna-atkins"
        name={
          <>
            Karina <i>of</i> Time
          </>
        }
        trail={[{label: 'Home', to: '/'}, {label: 'Journal'}]}
        yellow={
          hasArticles
            ? `${articles.length} issue${articles.length === 1 ? '' : 's'} to date`
            : 'Issue 01 is at the press'
        }
      >
        <div className="kot-words">
          <p>The Clara Mendes journal</p>
          <p>
            <span lang="el">καρίνα</span> <span aria-hidden>·</span> Greek,{' '}
            <em>the keel</em> — the line beneath a vessel that holds it steady
            through time.
          </p>
        </div>
      </WordsHead>

      <section className="kot-ring-band" aria-label="Issue covers">
        <CoverRing covers={covers} />
      </section>

      <section
        aria-labelledby="kot-ledger-title"
        className="sp-line kot-ledger"
        id="kot-issues"
      >
        <h2 id="kot-ledger-title">
          The <i>issues</i>
        </h2>
        {hasArticles ? (
          <ol className="kot-ledger-list">
            {articles.map((article) => (
              <li key={article.id} data-reveal>
                <Link
                  className="kot-ledger-row"
                  to={`/blogs/${blog.handle}/${article.handle}`}
                  prefetch="intent"
                >
                  <span className="kot-ledger-issue">
                    Issue {issueNumber(article.id)}
                  </span>
                  <span className="kot-ledger-main">
                    <span className="kot-ledger-title">{article.title}</span>
                    {article.excerpt ? (
                      <span className="kot-ledger-excerpt">
                        {article.excerpt}
                      </span>
                    ) : null}
                  </span>
                  <time
                    className="kot-ledger-date"
                    dateTime={article.publishedAt ?? undefined}
                  >
                    {formatIssueDate(article.publishedAt)}
                  </time>
                </Link>
              </li>
            ))}
          </ol>
        ) : (
          <div className="kot-ledger-row kot-ledger-row--press" data-reveal>
            <span className="kot-ledger-issue">Issue 01</span>
            <span className="kot-ledger-main">
              <span className="kot-ledger-title">At the press</span>
              <span className="kot-ledger-excerpt">
                The first dispatch is being written — notes on the capsules, how
                the prints are made, and the rooms they live in. It publishes
                right here.
              </span>
            </span>
            <span className="kot-ledger-date">Soon</span>
          </div>
        )}
      </section>

      <Link
        className="sf-plane sf-plane--blue kot-shop"
        prefetch="intent"
        to="/collections/all"
      >
        <span>The plates hang in the shop. Browse the collection</span>
        <InkArrow />
      </Link>
    </div>
  );
}

function formatIssueDate(publishedAt?: string | null) {
  if (!publishedAt) return '';
  // A fixed zone keeps the server and browser text identical for hydration.
  return new Intl.DateTimeFormat('en-GB', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    timeZone: 'UTC',
  }).format(new Date(publishedAt));
}

/**
 * The revolving ring of covers. Server-rendered (and kept for reduced
 * motion and without JS) as a scroll-snap row; motion-friendly visitors
 * on every viewport get the slow 3D carousel — on phones the side
 * covers clip past the band's edges, which reads as the ring passing
 * through frame. Rotation pauses while hovered or focused. A
 * transform-only rAF stays cheap.
 */
function CoverRing({covers}: {covers: Cover[]}) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<HTMLUListElement | null>(null);

  useEffect(() => {
    const stage = stageRef.current;
    const ring = ringRef.current;
    if (!stage || !ring) return;

    const motionOk = window.matchMedia(
      '(prefers-reduced-motion: no-preference)',
    ).matches;
    if (!motionOk) return;

    const items = Array.from(ring.children) as HTMLElement[];
    const count = items.length;
    if (count < 4) return;

    const step = 360 / count;
    const cardWidth = items[0].offsetWidth || 230;
    // Ring radius that seats every card with breathing room between edges
    const radius = Math.round(cardWidth / 2 / Math.tan(Math.PI / count)) + 46;

    stage.classList.add('is-ring');
    items.forEach((item, index) => {
      item.style.transform = `rotateY(${index * step}deg) translateZ(${radius}px)`;
    });

    const BASE_SPEED = -3.6; // degrees per second; negative drifts covers rightward
    let angle = 0;
    let speed = 0;
    let paused = false;
    let last = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;

      // Ease toward the target speed so pause/resume feels like drag on
      // water rather than a switch.
      const target = paused ? 0 : BASE_SPEED;
      speed += (target - speed) * 0.055;
      angle = (angle + speed * dt) % 360;

      ring.style.transform = `translateZ(${-radius}px) rotateY(${angle}deg)`;

      for (let i = 0; i < count; i++) {
        const theta = ((i * step + angle) * Math.PI) / 180;
        const facing = Math.cos(theta); // 1 when the cover faces the viewer
        items[i].style.opacity = String(0.34 + 0.66 * Math.max(0, facing));
      }

      raf = requestAnimationFrame(tick);
    };

    const pause = () => {
      paused = true;
    };
    const resume = () => {
      paused = false;
    };

    // Hover-pause is a fine-pointer affordance. On touch, pointerenter
    // fires as the finger passes over and pointerleave never follows,
    // which would leave the ring stopped dead — so touch keeps turning.
    const finePointer = window.matchMedia(
      '(hover: hover) and (pointer: fine)',
    ).matches;
    if (finePointer) {
      stage.addEventListener('pointerenter', pause);
      stage.addEventListener('pointerleave', resume);
      stage.addEventListener('focusin', pause);
      stage.addEventListener('focusout', resume);
    }
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      stage.removeEventListener('pointerenter', pause);
      stage.removeEventListener('pointerleave', resume);
      stage.removeEventListener('focusin', pause);
      stage.removeEventListener('focusout', resume);
      stage.classList.remove('is-ring');
      ring.style.transform = '';
      items.forEach((item) => {
        item.style.transform = '';
        item.style.opacity = '';
      });
    };
  }, [covers.length]);

  return (
    <div ref={stageRef} className="kot-ring-stage">
      <ul ref={ringRef} className="kot-ring">
        {covers.map((cover) => (
          <li key={cover.key} className="kot-cover">
            <Link
              to={cover.href}
              prefetch="intent"
              aria-label={`${cover.label} — ${cover.title}`}
            >
              <span className="kot-cover-frame">
                {cover.imageData ? (
                  <Image
                    alt={cover.imageData.altText || cover.title}
                    data={cover.imageData}
                    loading="lazy"
                    sizes="230px"
                  />
                ) : (
                  <img
                    src={cover.src}
                    alt={cover.title}
                    loading="lazy"
                    width={460}
                    height={575}
                  />
                )}
              </span>
              <span className="kot-cover-label">
                {cover.label} — {cover.title}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ───────────────────────── Generic blog fallback ─────────────────────── */

function GenericBlog({
  blog,
}: {
  blog: Awaited<ReturnType<typeof loadCriticalData>>['blog'];
}) {
  const {articles} = blog;

  return (
    <div className="blog">
      <WordsHead
        drawing="monet"
        name={<ItalicEnd>{blog.title}</ItalicEnd>}
        trail={[{label: 'Home', to: '/'}, {label: blog.title}]}
      />
      <div className="blog-grid">
        <PaginatedResourceSection<ArticleItemFragment> connection={articles}>
          {({node: article, index}) => (
            <ArticleItem
              article={article}
              key={article.id}
              loading={index < 2 ? 'eager' : 'lazy'}
            />
          )}
        </PaginatedResourceSection>
      </div>
    </div>
  );
}

function ArticleItem({
  article,
  loading,
}: {
  article: ArticleItemFragment;
  loading?: HTMLImageElement['loading'];
}) {
  const publishedAt = new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(article.publishedAt!));
  return (
    <div className="blog-article" key={article.id}>
      <Link to={`/blogs/${article.blog.handle}/${article.handle}`}>
        {article.image && (
          <div className="blog-article-image">
            <Image
              alt={article.image.altText || article.title}
              aspectRatio="3/2"
              data={article.image}
              loading={loading}
              sizes="(min-width: 768px) 50vw, 100vw"
            />
          </div>
        )}
        <h3>{article.title}</h3>
        <small>{publishedAt}</small>
      </Link>
    </div>
  );
}

// NOTE: https://shopify.dev/docs/api/storefront/latest/objects/blog
const BLOGS_QUERY = `#graphql
  query Blog(
    $language: LanguageCode
    $blogHandle: String!
    $first: Int
    $last: Int
    $startCursor: String
    $endCursor: String
  ) @inContext(language: $language) {
    blog(handle: $blogHandle) {
      title
      handle
      seo {
        title
        description
      }
      articles(
        first: $first,
        last: $last,
        before: $startCursor,
        after: $endCursor,
        sortKey: PUBLISHED_AT,
        reverse: true
      ) {
        nodes {
          ...ArticleItem
        }
        pageInfo {
          hasPreviousPage
          hasNextPage
          endCursor
          startCursor
        }

      }
    }
  }
  fragment ArticleItem on Article {
    author: authorV2 {
      name
    }
    excerpt
    handle
    id
    image {
      id
      altText
      url
      width
      height
    }
    publishedAt
    title
    blog {
      handle
    }
  }
` as const;
