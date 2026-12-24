import {Link} from 'react-router';
import type {Route} from './+types/our-story';
import {InkArrow} from '~/components/InkMark';
import {PageHead} from '~/components/PageHead';
import {StructuredData} from '~/components/StructuredData';
import {
  isReleasedExtensionHandle,
  isReleasedProductHandle,
  PERSONALISED_RELEASE_FLAGS,
  SKY_PRODUCT_HANDLE,
} from '~/lib/catalogFilters';
import {BOOK_NOOKS_PATH, releasedBookNooks} from '~/lib/bookNooks';
import {listShopCapsules, shopCapsulePath} from '~/lib/capsules';
import {YOUR_SKY_PAGE} from '~/lib/featurePages';
import {buildSeoMeta} from '~/lib/seo';
import {STOREFRONT_ORIGIN} from '~/lib/storefrontBasics';
import {TOUGH_CASE_HANDLE} from '~/lib/toughCase';
import {capitalize, catalogCounts, countWord} from '~/lib/catalogSummary';
import {BRAND} from '~/content/brand';
import styles from '~/styles/our-story.css?url';

export const links: Route.LinksFunction = () => [
  {rel: 'stylesheet', href: styles},
];

const CATALOG = catalogCounts();
const WORKS = countWord(CATALOG.works);
const CAPSULES = countWord(CATALOG.capsules);
const PAGE_URL = `${STOREFRONT_ORIGIN}/our-story`;
// Kept under the 155-char meta truncation in buildSeoMeta.
const PAGE_DESCRIPTION = BRAND.ourStory.description;

// Clara Mendes' own capsules; museum collections appear with the range below.
const SHOP_CAPSULES = listShopCapsules();
const STUDIO_CAPSULES = SHOP_CAPSULES.filter(
  (capsule) => capsule.kind !== 'museum',
);

/** Everything else the shop sells, each line only once it is released. */
const RANGE = [
  {
    name: 'Art for Everyday Living',
    note: 'The founding capsules on stretched canvas.',
    released: [
      'fine-art-greeting-card',
      'fine-art-postcard',
      'stretched-canvas-art-16x20',
    ].some(isReleasedExtensionHandle),
    to: '/collections/clara-mendes-art-living',
  },
  {
    name: 'Phone cases',
    note: BRAND.ourStory.caseNote,
    released: isReleasedProductHandle(TOUGH_CASE_HANDLE),
    to: `/products/${TOUGH_CASE_HANDLE}`,
  },
  {
    name: YOUR_SKY_PAGE.navLabel,
    note: 'The real sky over a place and minute you choose, painted as a Clara Mendes print with your own title.',
    released: Boolean(PERSONALISED_RELEASE_FLAGS[SKY_PRODUCT_HANDLE]),
    to: YOUR_SKY_PAGE.path,
  },
  ...SHOP_CAPSULES.filter((capsule) => capsule.kind === 'museum').map(
    (capsule) => ({
      name: capsule.title,
      note: `${capsule.note}, as prints, wall art, phone cases and gifts.`,
      released: true,
      to: shopCapsulePath(capsule.slug),
    }),
  ),
  {
    name: 'Clothing',
    note: 'Hoodies, tees, caps, beanies and totes in our own designs, each inspired by a modern artist and made to order.',
    released: true,
    to: '/clothing',
  },
  {
    name: 'Plant Pots',
    note: 'Small ceramic plant pots wrapped in museum art, and four in soft pastel colours.',
    released: true,
    to: '/pastel-forms',
  },
  {
    name: 'Book Nooks',
    note: 'DIY kits for miniature rooms that slide between your books.',
    released: releasedBookNooks().length > 0,
    to: BOOK_NOOKS_PATH,
  },
].filter((line) => line.released);

export const meta: Route.MetaFunction = () => {
  return buildSeoMeta({
    description: PAGE_DESCRIPTION,
    image: `${STOREFRONT_ORIGIN}/images/product-art/quiet-form/quiet-form-01.webp`,
    title: 'Our Story',
    url: PAGE_URL,
  });
};

export default function OurStory() {
  return (
    <div className="our-story-root" data-ink-thread="">
      <StructuredData
        data={[
          {
            '@context': 'https://schema.org',
            '@type': 'AboutPage',
            name: 'Our Story | Clara Mendes',
            description: PAGE_DESCRIPTION,
            url: PAGE_URL,
          },
          {
            '@context': 'https://schema.org',
            '@type': 'Person',
            name: BRAND.letter.founder.name,
            jobTitle: 'Founder',
            image: `${STOREFRONT_ORIGIN}${BRAND.letter.portrait}`,
            address: {
              '@type': 'PostalAddress',
              addressLocality: BRAND.letter.founder.city,
              addressCountry: BRAND.letter.founder.country,
            },
            worksFor: {
              '@type': 'Organization',
              name: 'Clara Mendes',
              url: STOREFRONT_ORIGIN,
            },
          },
        ]}
      />

      <PageHead
        name={
          <>
            We like art. That&rsquo;s the <i>plan</i>.
          </>
        }
        picture={{
          alt: 'A green wall in soft daylight, where our prints hang',
          focus: '70% 40%',
          height: 1714,
          // On a phone the words stand under the wall, so the wall holds
          // two of our prints.
          phone: [720, 1080]
            .map((w) => `/images/our-story/wall-phone.w${w}.jpg ${w}w`)
            .join(', '),
          phoneUpTo: 720,
          sizes: '(max-width: 980px) 100vw, 56vw',
          src: '/images/backdrops/our-story-light.w2560.jpg',
          srcSet: [800, 1440, 2560]
            .map((w) => `/images/backdrops/our-story-light.w${w}.jpg ${w}w`)
            .join(', '),
          width: 2560,
        }}
        pieces={{
          count: `${CATALOG.works} works of our own, in ${CATALOG.capsules} capsules`,
        }}
        story={{label: 'Read the story', section: 'os-letter'}}
        trail={[{label: 'Home', to: '/'}, {label: 'Our Story'}]}
      >
        <div className="os-intro">
          {BRAND.ourStory.intro.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
      </PageHead>

      <section
        id="os-letter"
        className="os-letter"
        aria-labelledby="os-letter-title"
      >
        <figure className="os-letter-portrait">
          <img
            alt={BRAND.letter.portraitAlt}
            decoding="async"
            height={800}
            loading="lazy"
            src={BRAND.letter.portrait}
            width={640}
          />
        </figure>
        <p className="os-letter-who">{BRAND.letter.eyebrow}</p>
        <div className="os-letter-copy">
          <h2 id="os-letter-title">
            A letter from <i>Nicosia</i>.
          </h2>
          {BRAND.letter.paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
          <p className="os-letter-sign">{BRAND.letter.signature}</p>
        </div>
      </section>

      <section
        id="os-collection"
        className="sp-line os-capsules"
        aria-labelledby="os-collection-title"
      >
        <div className="sp-line-head">
          <h2 id="os-collection-title">
            {capitalize(WORKS)} works. {capitalize(CAPSULES)} capsules. One{' '}
            <i>considered whole</i>.
          </h2>
          <p>{BRAND.ourStory.capsulesLede}</p>
        </div>
        <ul className="os-cells">
          {STUDIO_CAPSULES.map((capsule) => (
            <li key={capsule.slug}>
              <Link prefetch="intent" to={shopCapsulePath(capsule.slug)}>
                <span className="os-cell-picture" data-ink-picture="">
                  <img
                    alt=""
                    decoding="async"
                    height={373}
                    loading="lazy"
                    src={`/images/shop-front/collections/${capsule.slug}-560.jpg`}
                    width={560}
                  />
                </span>
                <span className="os-cell-name">{capsule.title}</span>
                <span className="os-cell-note">{capsule.note}</span>
              </Link>
            </li>
          ))}
          <li className="os-cell-plane">
            <Link prefetch="intent" to="/collections/all">
              <span>See everything we make</span>
              <InkArrow />
            </Link>
          </li>
        </ul>
      </section>

      {RANGE.length ? (
        <section className="sp-line os-range" aria-labelledby="os-range-title">
          <div className="sp-line-head">
            <h2 id="os-range-title">
              The same eye, <i>beyond the wall</i>.
            </h2>
            <p>
              The shop has grown around the prints: the art on things you use
              every day, museum works we have chosen to print, and pieces made
              to sit beside them. Each product page explains how it is made and
              how it ships.
            </p>
          </div>
          <ul className="sp-cells">
            {RANGE.map((line) => (
              <li key={line.to}>
                <Link prefetch="intent" to={line.to}>
                  <span className="sp-cell-name">{line.name}</span>
                  <span className="sp-cell-note">{line.note}</span>
                  <span className="sp-cell-arrow" aria-hidden="true">
                    <InkArrow />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="sp-line os-made" aria-labelledby="os-made-title">
        <div className="sp-line-head">
          <h2 id="os-made-title">
            Printed to order, <i>made to keep</i>.
          </h2>
        </div>
        <dl className="sp-facts">
          <div>
            <dt>Format</dt>
            <dd>
              Unframed prints in three sizes — 8 × 10, 16 × 20, and 20 × 24 in —
              made to work alone, in pairs, or as a full capsule.
            </dd>
          </div>
          <div>
            <dt>Paper &amp; inks</dt>
            <dd>
              Giclée printed on 200gsm Enhanced Matte Art paper, chosen for its
              flat, painterly surface and faithful colour.
            </dd>
          </div>
          <div>
            <dt>Production</dt>
            <dd>
              Each print is produced when it is ordered — nothing sits in a
              warehouse, and nothing ships that wasn&apos;t asked for.
            </dd>
          </div>
          <div>
            <dt>Beyond prints</dt>
            <dd>
              Canvas, phone cases, plant pots and clothing are made to order
              too. Book nook kits ship ready to build from our fulfilment
              partner.
            </dd>
          </div>
        </dl>
      </section>

      <section className="os-close" aria-label="Continue">
        <h2>{BRAND.ourStory.closing}</h2>
        <Link className="os-close-shop" prefetch="intent" to="/collections/all">
          <span>Shop the collection</span>
          <InkArrow />
        </Link>
        <Link className="os-close-contact" prefetch="intent" to="/contact">
          <span>Get in touch</span>
          <InkArrow />
        </Link>
      </section>
    </div>
  );
}
