import {useEffect, useRef} from 'react';
import {Link, NavLink} from 'react-router';
import type {Route} from './+types/our-story';
import {BrandLogo} from '~/components/BrandLogo';
import {PRIMARY_LINKS} from '~/lib/navLinks';
import {StructuredData} from '~/components/StructuredData';
import {useAside} from '~/components/Aside';
import {JumpLink} from '~/components/JumpLink';
import {
  isReleasedExtensionHandle,
  isReleasedProductHandle,
  PERSONALISED_RELEASE_FLAGS,
  SKY_PRODUCT_HANDLE,
} from '~/lib/catalogFilters';
import {BOOK_NOOKS_PATH, releasedBookNooks} from '~/lib/bookNooks';
import {listShopCapsules, shopCapsulePath} from '~/lib/capsules';
import {YOUR_SKY_PAGE} from '~/lib/featurePages';
import {
  HERO_BLUR_PX,
  OUR_STORY_SPOTLIGHT_RADIUS_PX,
} from '~/lib/heroSpotlight';
import {buildSeoMeta} from '~/lib/seo';
import {STOREFRONT_ORIGIN} from '~/lib/storefrontBasics';
import {TOUGH_CASE_HANDLE} from '~/lib/toughCase';
import {capitalize, catalogCounts, countWord} from '~/lib/catalogSummary';
import {BRAND} from '~/content/brand';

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
    note: 'A star map of the place and minute you choose, drawn as a Clara Mendes print with your own title.',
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
  const {open} = useAside();
  const blurRef = useRef<HTMLDivElement | null>(null);
  const dotRef = useRef<HTMLDivElement | null>(null);
  const outlineRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);

  // Cursor-reactive hero blur — a progressive enhancement for fine
  // pointers only; reduced-motion visitors get the static composition.
  useEffect(() => {
    const hero = heroRef.current;
    const blur = blurRef.current;
    const dot = dotRef.current;
    const outline = outlineRef.current;
    if (!hero || !blur || !dot || !outline) return;

    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!finePointer.matches || reduceMotion.matches) return;

    let mouseX = window.innerWidth / 2;
    let mouseY = window.innerHeight / 2;
    let cursorX = mouseX;
    let cursorY = mouseY;
    let raf = 0;

    const onMove = (e: MouseEvent) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      dot.style.left = `${mouseX}px`;
      dot.style.top = `${mouseY}px`;
    };

    const tick = () => {
      const ease = 0.08;
      cursorX += (mouseX - cursorX) * ease;
      cursorY += (mouseY - cursorY) * ease;
      outline.style.left = `${cursorX}px`;
      outline.style.top = `${cursorY}px`;

      const rect = hero.getBoundingClientRect();
      const xPercent = (cursorX / window.innerWidth) * 100;
      const yPercent = rect.height
        ? ((cursorY - rect.top) / rect.height) * 100
        : 50;
      blur.style.setProperty('--x', `${xPercent}%`);
      blur.style.setProperty('--y', `${yPercent}%`);

      raf = requestAnimationFrame(tick);
    };

    window.addEventListener('mousemove', onMove);
    raf = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('mousemove', onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div className="our-story-root">
      <style suppressHydrationWarning>{ourStoryCss}</style>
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

      <section ref={heroRef} className="os-hero" aria-labelledby="os-title">
        <div className="os-layer-sharp" />
        <div ref={blurRef} className="os-layer-blur" />
        <div className="os-noise-overlay" />

        <div className="os-ui-layer">
          <header className="os-header-top">
            {/* Phones: one row like the homepage header (menu, name,
                search, cart); the site menu lists every page. */}
            <button
              className="os-icon-button os-menu-button"
              type="button"
              onClick={() => open('mobile')}
              aria-label="Open menu"
              aria-haspopup="dialog"
            >
              <svg width="20" height="12" viewBox="0 0 20 12" fill="none" aria-hidden="true">
                <line x1="0" y1="1" x2="20" y2="1" stroke="currentColor" strokeWidth="1.3" />
                <line x1="0" y1="6" x2="20" y2="6" stroke="currentColor" strokeWidth="1.3" />
                <line x1="0" y1="11" x2="20" y2="11" stroke="currentColor" strokeWidth="1.3" />
              </svg>
            </button>
            <Link
              to="/"
              className="os-nav-text os-brand"
              aria-label="Clara Mendes home"
            >
              <BrandLogo variant="horizontal" />
            </Link>
            <nav className="os-nav-group" aria-label="Site navigation">
              {PRIMARY_LINKS.map(({to, label}) => (
                <NavLink
                  key={to}
                  to={to}
                  prefetch="intent"
                  className={({isActive}) =>
                    `os-nav-text${isActive ? ' os-active-tab' : ''}`
                  }
                >
                  {label}
                </NavLink>
              ))}
              {/* Search and cart as icons, as in the homepage header and
                  the site header, so the three headers read as one. */}
              <Link
                to="/search"
                className="os-icon-button"
                prefetch="intent"
                aria-label="Search"
              >
                <svg width="19" height="19" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <circle cx="9" cy="9" r="6.5" stroke="currentColor" strokeWidth="1.3" />
                  <line x1="13.5" y1="13.5" x2="18" y2="18" stroke="currentColor" strokeWidth="1.3" />
                </svg>
              </Link>
              <button
                className="os-icon-button os-cart-link"
                type="button"
                onClick={() => open('cart')}
                aria-label="Cart"
                aria-haspopup="dialog"
              >
                <svg width="19" height="19" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path d="M4 6.5h12l-1 11H5l-1-11Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
                  <path d="M7 8V5.5a3 3 0 0 1 6 0V8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                </svg>
              </button>
            </nav>
          </header>

          <div className="os-content-container">
            <h1 id="os-title" className="os-story-title">
              {BRAND.ourStory.title}
            </h1>
            <div className="os-story-body">
              {BRAND.ourStory.intro.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
            <JumpLink className="os-scroll-cue" section="os-letter">
              Read the story
              <span aria-hidden>↓</span>
            </JumpLink>
          </div>
        </div>

        <div ref={dotRef} className="os-cursor-dot" />
        <div ref={outlineRef} className="os-cursor-outline" />
      </section>

      <section
        id="os-letter"
        className="os-section os-section--letter"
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
        <div className="os-letter-copy">
          <p className="os-eyebrow">{BRAND.letter.eyebrow}</p>
          <h2 id="os-letter-title">{BRAND.letter.title}</h2>
          {BRAND.letter.paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
          <p className="os-letter-sign">{BRAND.letter.signature}</p>
        </div>
      </section>

      <section
        id="os-collection"
        className="os-section"
        aria-labelledby="os-collection-title"
      >
        <p className="os-eyebrow">The capsules</p>
        <h2 id="os-collection-title">
          {capitalize(WORKS)} works. {capitalize(CAPSULES)} capsules. One
          considered whole.
        </h2>
        <p className="os-section-lede">{BRAND.ourStory.capsulesLede}</p>
        <ul className="os-capsule-list">
          {STUDIO_CAPSULES.map((capsule) => (
            <li key={capsule.slug}>
              <Link
                className="os-capsule-item"
                to={shopCapsulePath(capsule.slug)}
              >
                <span className="os-capsule-name">{capsule.title}</span>
                <span className="os-capsule-note">{capsule.note}</span>
                <span className="os-capsule-cta" aria-hidden>
                  View the {countWord(capsule.handles.length)} works →
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {RANGE.length ? (
        <section
          className="os-section os-section--range"
          aria-labelledby="os-range-title"
        >
          <p className="os-eyebrow">Around the art</p>
          <h2 id="os-range-title">The same eye, beyond the wall.</h2>
          <p className="os-section-lede">
            The shop has grown around the prints: the art on things you use
            every day, museum works we have chosen to print, and pieces made to
            sit beside them. Each product page explains how it is made and how
            it ships.
          </p>
          <ul className="os-capsule-list">
            {RANGE.map((line) => (
              <li key={line.to}>
                <Link className="os-capsule-item" to={line.to}>
                  <span className="os-capsule-name">{line.name}</span>
                  <span className="os-capsule-note">{line.note}</span>
                  <span className="os-capsule-cta" aria-hidden>
                    Explore →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section
        className="os-section os-section--facts"
        aria-labelledby="os-made-title"
      >
        <p className="os-eyebrow">How each print is made</p>
        <h2 id="os-made-title">Printed to order, made to keep.</h2>
        <dl className="os-facts">
          <div>
            <dt>Format</dt>
            <dd>
              Unframed prints in three sizes — 8 × 10, 16 × 20, and 20 × 24 in
              — made to work alone, in pairs, or as a full capsule.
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
              Canvas, phone cases, plant pots and clothing are made to
              order too. Book nook kits ship ready to build from our fulfilment
              partner.
            </dd>
          </div>
        </dl>
      </section>

      <section className="os-section os-section--cta" aria-label="Continue">
        <h2>{BRAND.ourStory.closing}</h2>
        <div className="os-cta-row">
          <Link className="os-cta os-cta--primary" to="/collections/all">
            Shop the collection
          </Link>
          <Link className="os-cta" to="/contact">
            Get in touch
          </Link>
        </div>
      </section>
    </div>
  );
}

const ourStoryCss = `
html:has(.our-story-root) .site-header {
  display: none !important;
}
html:has(.our-story-root) main {
  margin: 0;
  padding: 0;
}

.our-story-root {
  --os-bg-base: #6B655B;
  --os-ink: #26231f;
  --os-muted: var(--color-muted);
  --os-paper: #fbfaf6;
  --os-text-main: #ffffff;
  --os-text-muted: rgba(255, 255, 255, 0.7);
  --os-ease-fluid: cubic-bezier(0.25, 1, 0.5, 1);
  --os-font-serif: var(--serif);
  --os-font-sans: var(--sans);

  background: var(--color-page);
  color: var(--os-ink);
  font-family: var(--os-font-sans);
  -webkit-font-smoothing: antialiased;
}

/* ── Cinematic hero ── */
.os-hero {
  position: relative;
  min-height: 92svh;
  overflow: hidden;
  background-color: var(--os-bg-base);
  color: var(--os-text-main);
  isolation: isolate;
}

@media (hover: hover) and (pointer: fine) {
  .os-hero,
  .os-hero * {
    cursor: none;
  }
}

.os-layer-sharp {
  position: absolute;
  top: 0; left: 0;
  width: 100%; height: 100%;
  background-image: url(/images/backdrops/our-story-light.w2560.jpg);
  background-size: cover;
  background-position: center;
  z-index: 1;
  filter: sepia(0.3) grayscale(0.2) brightness(0.9);
}

.os-layer-blur {
  position: absolute;
  top: 0; left: 0;
  width: 100%; height: 100%;
  background-image: url(/images/backdrops/our-story-light.w2560.jpg);
  background-size: cover;
  background-position: center;
  filter: blur(${HERO_BLUR_PX}px) brightness(0.65) sepia(0.4);
  transform: scale(1.04);
  z-index: 2;
  mask-image: radial-gradient(circle ${OUR_STORY_SPOTLIGHT_RADIUS_PX}px at var(--x, 50%) var(--y, 50%), transparent 0%, black 100%);
  -webkit-mask-image: radial-gradient(circle ${OUR_STORY_SPOTLIGHT_RADIUS_PX}px at var(--x, 50%) var(--y, 50%), transparent 0%, black 100%);
}

.os-noise-overlay {
  position: absolute;
  top: 0; left: 0;
  width: 100%; height: 100%;
  z-index: 3;
  opacity: 0.12;
  pointer-events: none;
  mix-blend-mode: overlay;
  background-image: url(data:image/svg+xml,%3Csvg%20viewBox=%220%200%20200%20200%22%20xmlns=%22http://www.w3.org/2000/svg%22%3E%3Cfilter%20id=%22noiseFilter%22%3E%3CfeTurbulence%20type=%22fractalNoise%22%20baseFrequency=%220.85%22%20numOctaves=%223%22%20stitchTiles=%22stitch%22/%3E%3C/filter%3E%3Crect%20width=%22100%25%22%20height=%22100%25%22%20filter=%22url(%23noiseFilter)%22/%3E%3C/svg%3E);
}

.os-ui-layer {
  position: relative;
  z-index: 10;
  display: flex;
  flex-direction: column;
  min-height: 92svh;
  padding: 4rem 5rem;
}

.os-nav-text {
  font-family: var(--os-font-sans);
  font-size: var(--text-xs);
  letter-spacing: 0.2em;
  text-transform: uppercase;
  font-weight: 500;
  color: var(--os-text-main);
  transition: opacity 0.3s ease;
  text-decoration: none;
}

.os-nav-text:hover { opacity: 0.6; }

.os-cart-link {
  background: transparent;
  border: 0;
  padding: 0;
}

.os-icon-button {
  align-items: center;
  border-radius: 999px;
  color: var(--os-text-main);
  cursor: pointer;
  display: inline-flex;
  height: 44px;
  justify-content: center;
  margin: -12px 0;
  transition: background 0.3s ease;
  width: 44px;
}

.os-icon-button:hover,
.os-icon-button:focus-visible {
  background: rgba(255, 255, 255, 0.14);
}

.os-menu-button {
  background: transparent;
  border: 0;
  display: none;
  margin: 0;
  padding: 0;
}

.os-header-top {
  backdrop-filter: blur(24px) saturate(1.25);
  -webkit-backdrop-filter: blur(24px) saturate(1.25);
  background:
    linear-gradient(135deg, rgba(255,255,255,0.16), transparent 48%),
    rgba(24, 22, 18, 0.24);
  border: 1px solid rgba(255,255,255,0.24);
  border-radius: 24px;
  box-shadow:
    0 18px 46px rgba(10, 9, 7, 0.2),
    inset 0 1px 0 rgba(255,255,255,0.28),
    inset 0 -1px 0 rgba(0,0,0,0.12);
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
  padding: 14px 18px;
}

.os-nav-group {
  align-items: center;
  display: flex;
  gap: clamp(1rem, 2.6vw, 3rem);
}

/* The one-line logo, sized like the glass header's (36 px there). */
.os-brand {
  align-items: center;
  display: inline-flex;
  flex-shrink: 0;
}

.os-brand .brand-logo {
  height: 34px;
}

.os-content-container {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  max-width: 640px;
}

.os-story-title {
  font-family: var(--os-font-serif);
  font-size: clamp(2.4rem, 5vw, 3.5rem);
  font-weight: 400;
  font-style: italic;
  margin: 0 0 2.5rem;
  line-height: 1.15;
}

.os-story-body {
  font-family: var(--os-font-sans);
  font-size: var(--text-lg);
  line-height: 1.8;
  font-weight: 300;
  color: var(--os-text-muted);
}

.os-story-body p { margin: 0 0 1.5rem; }

.os-scroll-cue {
  align-items: center;
  color: var(--os-text-main);
  display: inline-flex;
  font-size: var(--text-xs);
  font-weight: 600;
  gap: 10px;
  letter-spacing: 0.2em;
  margin-top: 1rem;
  text-decoration: none;
  text-transform: uppercase;
  width: fit-content;
}

.os-scroll-cue:hover { opacity: 0.7 !important; }

.os-cursor-dot,
.os-cursor-outline {
  position: fixed;
  top: 0; left: 0;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  z-index: 9999;
  pointer-events: none;
  display: none;
}

@media (hover: hover) and (pointer: fine) {
  .os-cursor-dot,
  .os-cursor-outline {
    display: block;
  }
}

.os-cursor-dot {
  width: 4px; height: 4px;
  background-color: white;
}

.os-cursor-outline {
  width: 32px; height: 32px;
  border: 1px solid rgba(255, 255, 255, 0.3);
  transition: width 0.2s, height 0.2s, background-color 0.2s;
}

.os-active-tab {
  border-bottom: 1px solid white;
  padding-bottom: 2px;
}

/* ── Story content ── */
.os-section {
  margin: 0 auto;
  max-width: 1060px;
  padding: clamp(64px, 9vw, 128px) clamp(20px, 5vw, 70px);
}

.os-eyebrow {
  color: var(--os-muted);
  font-size: var(--text-xs);
  font-weight: 600;
  letter-spacing: 0.26em;
  margin: 0 0 18px;
  text-transform: uppercase;
}

.os-section h2 {
  font-family: var(--os-font-serif);
  font-size: clamp(1.9rem, 3.6vw, 3rem);
  font-weight: 400;
  letter-spacing: -0.02em;
  line-height: 1.12;
  margin: 0 0 22px;
  max-width: 22ch;
  text-wrap: balance;
}

.os-section-lede {
  color: var(--os-muted);
  font-size: var(--text-base);
  line-height: 1.75;
  margin: 0 0 40px;
  max-width: 62ch;
}

.os-section--letter {
  align-items: start;
  display: grid;
  gap: clamp(28px, 5vw, 72px);
  grid-template-columns: minmax(240px, 0.8fr) minmax(0, 1.2fr);
}

.os-letter-portrait {
  margin: 0;
}

.os-letter-portrait img {
  aspect-ratio: 4 / 5;
  border-radius: 10px;
  display: block;
  height: auto;
  object-fit: cover;
  width: 100%;
}

.os-letter-copy p:not(.os-eyebrow) {
  color: var(--os-muted);
  font-size: var(--text-base);
  line-height: 1.75;
  margin: 0 0 1.15em;
  max-width: 60ch;
}

.os-letter-copy p.os-letter-sign {
  color: inherit;
  font-family: var(--os-font-serif);
  font-size: var(--text-xl);
  font-style: italic;
  margin-top: 1.6em;
}

.os-capsule-list {
  border-top: 1px solid rgba(38, 35, 31, 0.14);
  list-style: none;
  margin: 0;
  padding: 0;
}

.os-capsule-item {
  border-bottom: 1px solid rgba(38, 35, 31, 0.14);
  color: inherit;
  display: grid;
  gap: 6px 28px;
  grid-template-columns: minmax(150px, 0.55fr) 1fr;
  padding: 22px 2px;
  text-decoration: none;
  transition: background 300ms ease;
}

.os-capsule-item:hover {
  background: rgba(38, 35, 31, 0.035);
}

.os-capsule-item:focus-visible {
  outline: 1.5px solid var(--os-ink);
  outline-offset: 3px;
}

.os-capsule-name {
  font-family: var(--os-font-serif);
  font-size: clamp(1.25rem, 2vw, 1.6rem);
}

.os-capsule-note {
  color: var(--os-muted);
  font-size: var(--text-base);
  line-height: 1.55;
}

.os-capsule-cta {
  color: var(--os-muted);
  font-size: var(--text-xs);
  font-weight: 600;
  grid-column: 2;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  transition: color 300ms ease;
}

.os-capsule-item:hover .os-capsule-cta {
  color: var(--os-ink);
}

.os-section--range,
.os-section--facts {
  border-top: 1px solid rgba(38, 35, 31, 0.12);
}

.os-facts {
  display: grid;
  gap: clamp(24px, 3.5vw, 44px);
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin: 34px 0 0;
}

.os-facts dt {
  font-size: var(--text-xs);
  font-weight: 700;
  letter-spacing: 0.2em;
  margin-bottom: 10px;
  text-transform: uppercase;
}

.os-facts dd {
  color: var(--os-muted);
  font-size: var(--text-base);
  line-height: 1.7;
  margin: 0;
  max-width: 44ch;
}

.os-section--cta {
  border-top: 1px solid rgba(38, 35, 31, 0.12);
  text-align: center;
}

.os-section--cta h2 {
  margin-left: auto;
  margin-right: auto;
}

.os-cta-row {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  justify-content: center;
  margin-top: 10px;
}

.os-cta {
  align-items: center;
  backdrop-filter: blur(16px) saturate(1.16);
  -webkit-backdrop-filter: blur(16px) saturate(1.16);
  background:
    linear-gradient(135deg, rgba(255,255,255,0.46), transparent 56%),
    rgba(251,250,246,0.68);
  border: 1px solid rgba(38, 35, 31, 0.32);
  border-radius: 999px;
  box-shadow:
    0 10px 24px rgba(55,48,39,0.1),
    inset 0 1px 0 rgba(255,255,255,0.78);
  color: var(--os-ink);
  display: inline-flex;
  font-size: var(--text-xs);
  font-weight: 600;
  justify-content: center;
  letter-spacing: 0.16em;
  min-height: 48px;
  min-width: 190px;
  padding: 0 22px;
  text-decoration: none;
  text-transform: uppercase;
  transition: background 240ms ease, color 240ms ease, border-color 240ms ease;
}

.os-cta:hover {
  border-color: var(--os-ink);
}

.os-cta--primary {
  background:
    linear-gradient(135deg, rgba(255,255,255,0.12), transparent 46%),
    rgba(38,35,31,0.95);
  border-color: var(--os-ink);
  color: var(--os-paper);
}

.os-cta--primary:hover {
  background: #3a352f;
}

@media (max-width: 768px) {
  .os-ui-layer { padding: 2rem; }

  .os-section--letter {
    grid-template-columns: 1fr;
  }

  .os-letter-portrait {
    max-width: 320px;
  }

  .os-header-top {
    gap: 4px;
    padding: 10px 8px;
  }

  .os-menu-button {
    display: inline-flex;
  }

  .os-brand {
    margin-right: auto;
  }

  .os-nav-group {
    flex-wrap: nowrap;
    gap: 0;
  }

  .os-nav-group > .os-nav-text {
    display: none;
  }

  .os-nav-text {
    font-size: var(--text-xs);
    letter-spacing: 0.16em;
  }

  .os-brand .brand-logo {
    height: 28px;
  }

  .os-facts {
    grid-template-columns: 1fr;
  }

  .os-capsule-item {
    grid-template-columns: 1fr;
  }

  .os-capsule-cta {
    grid-column: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .os-scroll-cue { scroll-behavior: auto; }

  .os-capsule-item,
  .os-cta {
    transition: none;
  }
}
`;
