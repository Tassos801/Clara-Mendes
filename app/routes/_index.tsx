import {Suspense, useEffect, useRef, useState} from 'react';
import {Image} from '@shopify/hydrogen';
import {formatMoney} from '~/lib/money';
import {HOME_HANDLES, homeSelection} from '~/lib/homeSelection';
import {
  Await,
  Link,
  useLoaderData,
  useRouteLoaderData,
} from 'react-router';
import type {Route} from './+types/_index';
import {BrandLogo} from '~/components/BrandLogo';
import {LineRail} from '~/components/LineRail';
import {PRIMARY_LINKS} from '~/lib/navLinks';
import {lineRailEntries} from '~/lib/lineRail';
import {requestToday} from '~/lib/christmasDelivery';
import {BRAND} from '~/content/brand';
import {StructuredData} from '~/components/StructuredData';
import {useAside} from '~/components/Aside';
import {CartCount} from '~/components/ClaraShell';
import type {loader as rootLoader} from '~/root';
import {
  buildSeoMeta,
  getCanonicalUrl,
  organizationSchema,
  websiteSchema,
} from '~/lib/seo';
import {RETURN_WINDOW_DAYS, STOREFRONT_ORIGIN} from '~/lib/storefrontBasics';
import {
  HERO_BACKDROP,
  HERO_BACKDROP_MEDIA,
  heroBackdropMeta,
} from '~/lib/heroBackdrop';
import {
  DESKTOP_SPOTLIGHT_RADIUS_PX,
  HERO_BLUR_PX,
  SPOTLIGHT_EASE,
  TOUCH_RESUME_DELAY_MS,
  TOUCH_SPOTLIGHT_RADIUS_PX,
  spotlightDriftPoint,
  touchPointInHero,
} from '~/lib/heroSpotlight';

/** Set on <html> once the hero's glass pill has scrolled out of view. */
const HOME_PAST_HERO_CLASS = 'home-past-hero';

// The featured photo loads eagerly. Only preload a seasonal backdrop when
// the shop cannot offer the featured piece in this market.
export const meta: Route.MetaFunction = ({data, matches}) => [
  ...buildSeoMeta({
    description: BRAND.seo.homeDescription,
    title: BRAND.seo.homeTitle,
    url: data?.seoUrl ?? `${STOREFRONT_ORIGIN}/`,
  }),
  ...(data?.featured ? [] : heroBackdropMeta(matches)),
];

const HOME_SELECTION_QUERY = `#graphql
  query HomeSelection(
    $country: CountryCode
    $language: LanguageCode
    $throwHandle: String!
    $mugHandle: String!
    $puzzleHandle: String!
    $alternateHandle: String!
  ) @inContext(country: $country, language: $language) {
    throwProduct: product(handle: $throwHandle) { ...HomePick }
    mug: product(handle: $mugHandle) { ...HomePick }
    puzzle: product(handle: $puzzleHandle) { ...HomePick }
    alternate: product(handle: $alternateHandle) { ...HomePick }
  }
  fragment HomePick on Product {
    handle
    productType
    title
    vendor
    tags
    images(first: 4) { nodes { url altText width height } }
    variants(first: 2) { nodes { availableForSale price { amount currencyCode } } }
  }
` as const;

export async function loader({request, context}: Route.LoaderArgs) {
  const {storefront} = context;
  const selection = await storefront
    .query(HOME_SELECTION_QUERY, {
      variables: HOME_HANDLES,
      cache: storefront.CacheShort(),
    })
    .catch(() => null);
  return {
    ...homeSelection(selection),
    lineRail: lineRailEntries({today: requestToday(request)}),
    seoUrl: getCanonicalUrl(request, '/'),
  };
}

export default function Homepage() {
  const {featured, gifts, underForty, lineRail, seoUrl} =
    useLoaderData<typeof loader>();
  const {open, type: asideType} = useAside();
  const root = useRouteLoaderData<typeof rootLoader>('root');
  const cart = root?.cart;
  const hasFeature = Boolean(featured);
  const blurRef = useRef<HTMLDivElement | null>(null);
  const sharpRef = useRef<HTMLDivElement | null>(null);
  const dotRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);
  // True on touch screens once the drifting spotlight runs (homeCss
  // [data-touch-spot]); server HTML and reduced motion keep the still hero.
  const [touchSpot, setTouchSpot] = useState(false);
  const outlineRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // The custom cursor follows a mouse. Touch screens and reduced motion
    // keep the system cursor (homeCss matches) and skip the frame loop.
    if (
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    if (hasFeature) return;
    const blur = blurRef.current;
    const dot = dotRef.current;
    const outline = outlineRef.current;
    if (!blur || !dot || !outline) return;

    let mouseX = window.innerWidth / 2;
    let mouseY = window.innerHeight / 2;
    let cursorX = mouseX;
    let cursorY = mouseY;
    let raf = 0;
    let isVisible = false;

    const showCursor = () => {
      if (!isVisible) {
        isVisible = true;
        dot.style.opacity = '1';
        outline.style.opacity = '1';
      }
    };

    const onMove = (event: MouseEvent) => {
      mouseX = event.clientX;
      mouseY = event.clientY;
      dot.style.left = `${mouseX}px`;
      dot.style.top = `${mouseY}px`;
      showCursor();
    };

    const onResize = () => {
      mouseX = window.innerWidth / 2;
      mouseY = window.innerHeight / 2;
    };

    const tick = () => {
      cursorX += (mouseX - cursorX) * 0.1;
      cursorY += (mouseY - cursorY) * 0.1;
      outline.style.left = `${cursorX}px`;
      outline.style.top = `${cursorY}px`;
      blur.style.setProperty('--x', `${(cursorX / window.innerWidth) * 100}%`);
      blur.style.setProperty('--y', `${(cursorY / window.innerHeight) * 100}%`);
      raf = requestAnimationFrame(tick);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('resize', onResize);
    raf = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('resize', onResize);
      cancelAnimationFrame(raf);
    };
  }, [hasFeature]);

  useEffect(() => {
    // Touch screens have no hover, so the spotlight drifts slowly over the
    // room and follows a finger on the hero (app/lib/heroSpotlight.ts).
    // The blurred layer stays still; only the sharp layer's mask moves,
    // which keeps the frame cheap on phones. Reduced motion keeps the
    // still hero, and the loop sleeps while the hero is off screen.
    if (
      window.matchMedia('(hover: hover) and (pointer: fine)').matches ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    if (hasFeature) return;
    const hero = heroRef.current;
    const sharp = sharpRef.current;
    if (!hero || !sharp) return;
    setTouchSpot(true);

    const start = performance.now();
    let {x, y} = spotlightDriftPoint(0);
    let target = {x, y};
    let touching = false;
    let resumeAt = 0;
    let raf = 0;

    const tick = (now: number) => {
      if (!touching && now >= resumeAt) {
        target = spotlightDriftPoint(now - start);
      }
      x += (target.x - x) * SPOTLIGHT_EASE;
      y += (target.y - y) * SPOTLIGHT_EASE;
      // On the layer that uses them, not on the hero: a custom property
      // on the hero restyles every element inside it on each frame.
      sharp.style.setProperty('--x', `${x.toFixed(2)}%`);
      sharp.style.setProperty('--y', `${y.toFixed(2)}%`);
      raf = requestAnimationFrame(tick);
    };
    const run = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const sleep = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    const onTouch = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!touch) return;
      touching = true;
      target = touchPointInHero(
        touch.clientX,
        touch.clientY,
        hero.getBoundingClientRect(),
      );
    };
    const onRelease = () => {
      touching = false;
      resumeAt = performance.now() + TOUCH_RESUME_DELAY_MS;
    };

    // Passive, so a finger on the hero still scrolls the page.
    hero.addEventListener('touchstart', onTouch, {passive: true});
    hero.addEventListener('touchmove', onTouch, {passive: true});
    hero.addEventListener('touchend', onRelease);
    hero.addEventListener('touchcancel', onRelease);

    const observer =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting) run();
            else sleep();
          });
    if (observer) observer.observe(hero);
    else run();

    return () => {
      sleep();
      observer?.disconnect();
      hero.removeEventListener('touchstart', onTouch);
      hero.removeEventListener('touchmove', onTouch);
      hero.removeEventListener('touchend', onRelease);
      hero.removeEventListener('touchcancel', onRelease);
    };
  }, [hasFeature]);

  // The hero carries its own glass pill, so the global header stays hidden
  // until that pill has scrolled away; then the class on <html> brings the
  // fixed site header back (homeCss), and scrolling up hides it again.
  // Without JavaScript the class never lands and the page is as before.
  useEffect(() => {
    const pill = headerRef.current;
    if (!pill || typeof IntersectionObserver === 'undefined') return;
    const root = document.documentElement;
    const observer = new IntersectionObserver(([entry]) => {
      root.classList.toggle(HOME_PAST_HERO_CLASS, !entry.isIntersecting);
    });
    observer.observe(pill);
    return () => {
      observer.disconnect();
      root.classList.remove(HOME_PAST_HERO_CLASS);
    };
  }, []);


  return (
    <div className="commerce-home">
      <style suppressHydrationWarning>{homeCss}</style>
      <StructuredData
        data={[organizationSchema(seoUrl), websiteSchema(seoUrl)]}
      />

      <section
        ref={heroRef}
        className="home-root"
        data-featured={hasFeature ? '' : undefined}
        data-touch-spot={!hasFeature && touchSpot ? '' : undefined}
        aria-labelledby="home-title"
      >
        {featured ? (
          <Image
            className="home-feature-photo"
            data={featured.image}
            alt={featured.image.altText || featured.title}
            loading="eager"
            sizes="(max-width: 768px) 100vw, 56vw"
            {...{fetchpriority: 'high'}}
          />
        ) : (
          <>
            <div ref={sharpRef} className="hm-layer-sharp" />
            <div ref={blurRef} className="hm-layer-blur" />
            <div className="hm-noise-overlay" />
            <div className="hm-vignette" />
          </>
        )}

        <div className="hm-ui-layer">
          <header ref={headerRef} className="hm-header-top">
            {/* Desktops show the three main links beside search and the
                cart; phones get one calm row (menu, name, search, cart)
                and the site's own mobile menu lists every page. */}
            <button
              className="hm-icon-button hm-menu-button"
              type="button"
              onClick={() => open('mobile')}
              aria-label="Open menu"
              aria-expanded={asideType === 'mobile'}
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
              className="hm-nav-text hm-brand"
              aria-label="Clara Mendes home"
            >
              <BrandLogo variant="horizontal" />
            </Link>
            <nav className="hm-nav-group" aria-label="Home navigation">
              {PRIMARY_LINKS.map(({to, label}) => (
                <Link key={to} to={to} className="hm-nav-text" prefetch="intent">
                  {label}
                </Link>
              ))}
            </nav>
            <div className="hm-header-icons">
              <Link className="hm-icon-button" to="/search" aria-label="Search">
                <svg width="19" height="19" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <circle cx="9" cy="9" r="6.5" stroke="currentColor" strokeWidth="1.3" />
                  <line x1="13.5" y1="13.5" x2="18" y2="18" stroke="currentColor" strokeWidth="1.3" />
                </svg>
              </Link>
              <button
                className="hm-icon-button"
                type="button"
                onClick={() => open('cart')}
                aria-expanded={asideType === 'cart'}
                aria-haspopup="dialog"
              >
                {/* Named like the shell's cart button: "Cart" and the count. */}
                <span className="sr-only">
                  Cart{' '}
                  <Suspense fallback="0">
                    <Await resolve={cart}>
                      <CartCount />
                    </Await>
                  </Suspense>
                </span>
                <svg width="19" height="19" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path d="M4 6.5h12l-1 11H5l-1-11Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
                  <path d="M7 8V5.5a3 3 0 0 1 6 0V8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                </svg>
              </button>
            </div>
          </header>

          <div className="hm-hero-text">
            <h1 id="home-title" className="hm-prompt-main" tabIndex={-1}>
              {featured ? BRAND.hero.throwHeadline : BRAND.hero.headline}
            </h1>
            {featured ? (
              <>
                <p className="home-feature-name">
                  {BRAND.hero.throwName} · {formatMoney(featured.price)}
                </p>
                <div className="home-feature-links">
                  <Link
                    to={`/products/${featured.handle}`}
                    className="hm-label-enter"
                    prefetch="intent"
                  >
                    Shop the throw
                    <span className="hm-orb" aria-hidden="true">→</span>
                  </Link>
                  <Link to="/collections/all">Shop all</Link>
                </div>
              </>
            ) : (
              <Link to="/collections/all" className="hm-label-enter">
                Enter the shop
                <span className="hm-orb" aria-hidden="true">→</span>
              </Link>
            )}
          </div>
        </div>

        <div ref={dotRef} className="hm-cursor-dot" />
        <div ref={outlineRef} className="hm-cursor-outline" />
      </section>

      {gifts.length > 0 ? (
        <section className="home-gifts" aria-labelledby="gift-title">
          <div className="home-gift-heading">
            <h2 id="gift-title">{underForty ? 'Art gifts under €40' : 'Art gifts'}</h2>
            <Link to="/gifts">All gifts</Link>
          </div>
          <div className="home-gift-picks">
            {gifts.map(({handle, title, image, price}) => (
              <Link key={handle} to={`/products/${handle}`} prefetch="intent">
                <Image data={image} alt="" sizes="(max-width: 768px) 45vw, 265px" />
                <span>
                  {handle === HOME_HANDLES.puzzleHandle
                    ? 'Great Wave Puzzle'
                    : handle === HOME_HANDLES.alternateHandle
                      ? 'Great Wave Mug'
                      : title}
                </span>
                <strong>{formatMoney(price)}</strong>
              </Link>
            ))}
          </div>
          {root?.newsletter.welcomeOffer ? (
            <a className="home-letters" href="#letters-from-nicosia">
              Join Letters from Nicosia for 10% off your first order
            </a>
          ) : null}
        </section>
      ) : null}

      <LineRail entries={lineRail} />

      <p className="home-trust-line" data-chapter="linen">
        <Link to="/policies/shipping-policy">International delivery</Link>
        <span aria-hidden="true"> · </span>
        <Link to="/policies/refund-policy">
          {RETURN_WINDOW_DAYS}-day returns
        </Link>
      </p>
    </div>
  );
}

const homeCss = `
/* The hero's own glass pill stands in for the site header; the fixed
   header returns once that pill has scrolled away (home-past-hero). */
html:has(.home-root):not(.home-past-hero) .site-header {
  display: none !important;
}

html.home-past-hero .site-header {
  animation: homeHeaderIn 320ms cubic-bezier(0.25, 1, 0.5, 1) both;
}

@keyframes homeHeaderIn {
  from { opacity: 0; transform: translateY(-12px); }
  to { opacity: 1; transform: none; }
}

html:has(.home-root) main {
  margin: 0;
  padding: 0;
}

.commerce-home {
  /* Translucent wash over the solid page body background */
  background: color-mix(in srgb, var(--color-page) 85%, transparent);
}

.home-root {
  --hm-bg-base: #6B655B;
  --hm-bg-overlay: rgba(107, 101, 91, 0.85);
  --hm-text-main: #ffffff;
  --hm-ease-fluid: cubic-bezier(0.25, 1, 0.5, 1);
  --hm-font-serif: var(--serif);
  --hm-font-sans: var(--sans);

  position: relative;
  min-height: 94vh;
  min-height: 94svh;
  overflow: hidden;
  background-color: var(--hm-bg-base);
  color: var(--hm-text-main);
  font-family: var(--hm-font-sans);
  -webkit-font-smoothing: antialiased;
  isolation: isolate;
}

/* Hidden only where the custom cursor runs (the same gate as its effect). */
@media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .home-root,
  .home-root * {
    cursor: none;
  }
}

.hm-layer-sharp {
  position: absolute;
  top: 0; left: 0;
  width: 100%; height: 100%;
  background-image: ${HERO_BACKDROP.desktop};
  background-size: cover;
  background-position: center;
  z-index: 1;
  filter: sepia(0.2) grayscale(0.2);
}

.hm-layer-blur {
  position: absolute;
  top: 0; left: 0;
  width: 100%; height: 100%;
  background-image: ${HERO_BACKDROP.desktop};
  background-size: cover;
  background-position: center;
  filter: blur(${HERO_BLUR_PX}px) brightness(0.9) sepia(0.25);
  transform: scale(1.04);
  z-index: 2;
  mask-image: radial-gradient(circle ${DESKTOP_SPOTLIGHT_RADIUS_PX}px at var(--x, 50%) var(--y, 50%), transparent 0%, black 100%);
  -webkit-mask-image: radial-gradient(circle ${DESKTOP_SPOTLIGHT_RADIUS_PX}px at var(--x, 50%) var(--y, 50%), transparent 0%, black 100%);
}

@media ${HERO_BACKDROP_MEDIA.large} {
  .hm-layer-sharp,
  .hm-layer-blur {
    background-image: ${HERO_BACKDROP.large};
  }
}

@media ${HERO_BACKDROP_MEDIA.mobile} {
  .hm-layer-sharp,
  .hm-layer-blur {
    background-image: ${HERO_BACKDROP.mobile};
  }
}

/* Touch screens ([data-touch-spot], set by the drift effect): the blurred
   layer covers the hero and stays still, and the sharp layer above it
   shows through a smaller soft circle that moves with --x / --y. */
.home-root[data-touch-spot] .hm-layer-blur {
  -webkit-mask-image: none;
  mask-image: none;
  z-index: 1;
}

.home-root[data-touch-spot] .hm-layer-sharp {
  z-index: 2;
  -webkit-mask-image: radial-gradient(circle ${TOUCH_SPOTLIGHT_RADIUS_PX}px at var(--x, 50%) var(--y, 50%), black 0%, black 30%, transparent 100%);
  mask-image: radial-gradient(circle ${TOUCH_SPOTLIGHT_RADIUS_PX}px at var(--x, 50%) var(--y, 50%), black 0%, black 30%, transparent 100%);
}

.hm-noise-overlay {
  position: absolute;
  top: 0; left: 0;
  width: 100%; height: 100%;
  z-index: 3;
  opacity: 0.08;
  pointer-events: none;
  mix-blend-mode: overlay;
  background-image: url(data:image/svg+xml,%3Csvg%20viewBox=%220%200%20200%20200%22%20xmlns=%22http://www.w3.org/2000/svg%22%3E%3Cfilter%20id=%22noiseFilter%22%3E%3CfeTurbulence%20type=%22fractalNoise%22%20baseFrequency=%220.8%22%20numOctaves=%223%22%20stitchTiles=%22stitch%22/%3E%3C/filter%3E%3Crect%20width=%22100%25%22%20height=%22100%25%22%20filter=%22url(%23noiseFilter)%22/%3E%3C/svg%3E);
}

.hm-noise-overlay::after {
  content: '';
  position: absolute;
  top: 0; left: 0;
  width: 100%; height: 100%;
  background: var(--hm-bg-overlay);
  mix-blend-mode: multiply;
}

.hm-ui-layer {
  position: relative;
  z-index: 10;
  width: 100%;
  min-height: 94vh;
  min-height: 94svh;
  display: grid;
  grid-template-rows: auto 1fr;
  grid-template-columns: minmax(0, 1fr);
  row-gap: 24px;
  padding: clamp(24px, 6svh, 64px) 5rem;
  pointer-events: none;
}

.hm-nav-text {
  font-family: var(--hm-font-sans);
  font-size: var(--text-xs);
  letter-spacing: 0.2em;
  text-transform: uppercase;
  font-weight: 500;
  color: var(--hm-text-main);
  pointer-events: auto;
  transition: opacity 0.3s ease;
  text-decoration: none;
  mix-blend-mode: normal;
}

.hm-nav-text:hover { opacity: 0.6; }

.hm-header-top {
  backdrop-filter: blur(24px) saturate(1.25);
  -webkit-backdrop-filter: blur(24px) saturate(1.25);
  background:
    linear-gradient(135deg, rgba(255,255,255,0.16), transparent 48%),
    rgba(24, 22, 18, 0.48);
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

.hm-nav-group {
  align-items: center;
  display: flex;
  gap: clamp(1rem, 1.6vw, 3rem);
}

/* One line per link; narrower desktops tighten the type below instead. */
.hm-nav-group .hm-nav-text {
  white-space: nowrap;
}

.hm-header-icons {
  align-items: center;
  display: inline-flex;
}

.hm-icon-button {
  align-items: center;
  background: transparent;
  border: 0;
  border-radius: 999px;
  color: var(--hm-text-main);
  display: inline-flex;
  height: 44px;
  justify-content: center;
  padding: 0;
  pointer-events: auto;
  transition: background 0.3s ease;
  width: 44px;
}

.hm-icon-button:hover,
.hm-icon-button:focus-visible {
  background: rgba(255, 255, 255, 0.14);
}

.hm-icon-button:focus-visible {
  outline: 2px solid rgba(255, 255, 255, 0.9);
  outline-offset: 1px;
}

/* Phone-only control; the 768px query shows it. */
.hm-menu-button {
  display: none;
}

/* The one-line logo, sized like the glass header's (36 px there). */
.hm-brand {
  align-items: center;
  display: inline-flex;
  flex-shrink: 0;
}

.hm-brand .brand-logo {
  height: 34px;
}

.hm-hero-text {
  align-self: center;
  padding-bottom: 16svh;
  text-align: center;
  width: 100%;
  pointer-events: none;
}

.hm-prompt-main {
  font-family: var(--hm-font-serif);
  font-size: clamp(3.2rem, 7vw, 5rem);
  line-height: 1.1;
  font-weight: 400;
  letter-spacing: -0.02em;
  margin: 0 auto;
  max-width: 16ch;
  text-wrap: balance;
  color: var(--hm-text-main);
  text-shadow: 0 2px 18px rgba(24, 21, 17, 0.48);
}

.hm-label-enter {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  min-height: 48px;
  margin-top: clamp(18px, 3svh, 32px);
  padding: 8px 12px 8px 22px;
  border: 1px solid rgba(255,255,255,0.42);
  border-radius: 999px;
  background: rgba(32, 29, 24, 0.9);
  box-shadow: 0 4px 18px rgba(24, 21, 17, 0.16);
  color: var(--hm-text-main);
  font-family: var(--hm-font-sans);
  font-size: var(--text-xs);
  font-weight: 600;
  letter-spacing: 0.13em;
  text-transform: uppercase;
  text-decoration: none;
  pointer-events: auto;
}

.hm-label-enter:hover,
.hm-label-enter:focus-visible {
  background: #191713;
  color: white;
}

.hm-label-enter:focus-visible {
  outline: 2px solid white;
  outline-offset: 3px;
  box-shadow: 0 0 0 6px #191713;
}

.hm-orb {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border: 1px solid rgba(255,255,255,0.58);
  border-radius: 50%;
  font-size: 18px;
  line-height: 1;
  letter-spacing: 0;
}

.hm-cursor-dot,
.hm-cursor-outline {
  position: fixed;
  top: 0; left: 0;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  z-index: 9999;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.4s ease;
}

.hm-cursor-dot {
  width: 4px; height: 4px;
  background-color: white;
}

.hm-cursor-outline {
  width: 32px; height: 32px;
  border: 1px solid rgba(255, 255, 255, 0.3);
  transition: width 0.25s var(--hm-ease-fluid), height 0.25s var(--hm-ease-fluid),
              background-color 0.2s ease, border-color 0.2s ease, opacity 0.4s ease;
}

.hm-vignette {
  position: absolute;
  inset: 0;
  z-index: 4;
  pointer-events: none;
  background: radial-gradient(
    ellipse 120% 100% at 50% 50%,
    rgba(24, 21, 17, 0.22) 15%,
    transparent 55%,
    rgba(30, 28, 24, 0.55) 100%
  );
}

/* One quiet line under the rail; each half opens its policy. */
.home-trust-line {
  color: var(--color-muted);
  font-size: var(--text-sm);
  line-height: 1.5;
  margin: 0;
  padding: clamp(16px, 2.5vw, 28px) 20px;
  text-align: center;
}

.home-trust-line a {
  color: inherit;
  text-decoration: underline;
  text-decoration-color: rgba(82, 77, 69, 0.35);
  text-underline-offset: 3px;
}

.home-trust-line a:hover,
.home-trust-line a:focus-visible {
  color: var(--color-ink);
  text-decoration-color: currentColor;
}


/* Narrower desktops: the three links keep their size; only the page
   padding and the brand tighten. */
@media (max-width: 1360px) {
  .hm-ui-layer {
    padding-left: 2.5rem;
    padding-right: 2.5rem;
  }
}

@media (max-width: 960px) {
  .hm-ui-layer {
    padding-left: 1.5rem;
    padding-right: 1.5rem;
  }

  .hm-brand .brand-logo {
    height: 30px;
  }
}

@media (max-width: 768px) {
  .home-root,
  .home-root * {
    cursor: auto;
  }

  /* Keep the header and shop link in flow, even with larger text. */
  .hm-ui-layer {
    display: grid;
    /* Let long text wrap rather than push the grid past the viewport. */
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto 1fr;
    padding: 1.25rem 1.25rem 1.5rem;
    row-gap: 16px;
  }

  .hm-header-top {
    border-radius: 999px;
    gap: 2px;
    justify-content: flex-start;
    padding: 5px;
  }

  .hm-menu-button,
  .hm-header-icons {
    display: inline-flex;
  }

  .hm-header-icons {
    margin-left: auto;
  }

  /* The text links move into the site's mobile menu. */
  .hm-nav-group {
    display: none;
  }

  .hm-brand .brand-logo {
    height: 28px;
  }

  .hm-nav-text {
    font-size: var(--text-xs);
    letter-spacing: 0.16em;
  }

  .hm-brand.hm-nav-text {
    padding-left: 4px;
  }

  .hm-brand .brand-logo {
    height: 26px;
  }

  .hm-hero-text {
    align-self: center;
    grid-row: 2;
    justify-self: center;
    left: auto;
    max-width: 340px;
    padding-bottom: 10svh;
    position: static;
    top: auto;
    transform: none;
    width: 100%;
  }

  .hm-prompt-main {
    font-size: 2.72rem;
    letter-spacing: -0.01em;
    line-height: 1.04;
    margin-bottom: 0;
    text-wrap: balance;
  }


  .hm-cursor-dot,
  .hm-cursor-outline {
    display: none;
  }
}

/* Short phones (landscape, small viewports): tighter type and spacing on
   the same grid. */
@media (max-width: 768px) and (max-height: 680px) {
  .hm-ui-layer {
    padding: 1rem 1.25rem 1.25rem;
    row-gap: 8px;
  }

  .hm-brand .brand-logo {
    height: 24px;
  }

  .hm-hero-text {
    max-width: 300px;
    padding-bottom: 10svh;
  }

  .hm-prompt-main {
    font-size: clamp(2.3rem, 14vw, 2.65rem);
    line-height: 1;
    margin-bottom: 0;
  }

  .hm-label-enter {
    margin-top: 14px;
  }
}

@media (prefers-reduced-motion: reduce) {

  html.home-past-hero .site-header {
    animation: none;
  }
}

/* The shop window shows the actual room photo. Keep the spotlight and
   seasonal interior for the fallback only. */
.home-root[data-featured],
.home-root[data-featured] .hm-ui-layer {
  min-height: clamp(530px, 52vw, 780px);
  cursor: auto;
}
.home-root[data-featured] { background: #372b20; }
.home-root[data-featured] * { cursor: auto; }
.home-root[data-featured] :is(button, a),
.home-root[data-featured] :is(button, a) * { cursor: pointer; }
.home-feature-photo {
  position: absolute;
  inset: 0 0 0 auto;
  width: 56% !important;
  height: 100% !important;
  object-fit: cover;
  object-position: center 52%;
}
.home-root[data-featured]::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, #33281e 0%, #453324 44%, transparent 62%);
  pointer-events: none;
}
.home-root[data-featured] .hm-hero-text {
  width: 45%;
  padding: clamp(28px, 4vw, 62px) 0;
  text-align: left;
}
.home-root[data-featured] .hm-prompt-main {
  font-size: clamp(3rem, 5.2vw, 5.6rem);
  line-height: 1.02;
  letter-spacing: -.04em;
  max-width: 11ch;
  margin: 0;
}
.home-feature-name {
  font-size: clamp(1rem, 1.32vw, 1.3rem);
  margin: 1rem 0 1.5rem;
  color: #fffaf1;
  text-wrap: balance;
}
.home-feature-links {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px 24px;
}
.home-feature-links a { pointer-events: auto; color: white; text-underline-offset: .25em; }
.home-feature-links .hm-label-enter {
  color: #30261d;
  background: #fffaf1;
  margin-top: 0;
}
.home-feature-links .hm-label-enter:hover { background: #f3e2c6; }
.home-feature-links .hm-orb { border-color: #49352955; }
.home-feature-links a + a { padding-block: 12px; text-decoration: underline; }
.home-gifts {
  max-width: 1160px;
  margin-inline: auto;
  padding: clamp(30px, 4vw, 60px) 5% 22px;
}
.home-gift-heading, .home-gift-picks {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: clamp(12px, 2vw, 24px);
}
.home-gift-heading { margin-bottom: 20px; }
.home-gift-heading h2 {
  font: 400 clamp(1.45rem, 3.2vw, 2.5rem)/1.1 var(--serif);
  letter-spacing: -.035em;
  margin: 0;
}
.home-gift-heading a, .home-letters {
  color: inherit;
  font-size: var(--text-sm);
  text-decoration: underline;
  text-underline-offset: .22em;
}
.home-gift-heading a { flex-shrink: 0; padding-block: 10px; }
.home-gift-picks { align-items: stretch; }
.home-gift-picks a {
  display: grid;
  flex: 1;
  grid-template-columns: 48% 1fr;
  grid-template-rows: 1fr 1fr;
  gap: 8px 5%;
  color: inherit;
  text-decoration: none;
}
.home-gift-picks img {
  width: 100% !important;
  height: auto !important;
  aspect-ratio: 1/1 !important;
  object-fit: cover;
  border-radius: 12px;
  grid-row: span 2;
}
.home-gift-picks span {
  font: 400 clamp(1.1rem, 1.9vw, 1.6rem)/1.15 var(--serif);
  letter-spacing: -.02em;
  align-self: end;
}
.home-gift-picks a:hover span { text-decoration: underline; text-underline-offset: .15em; }
.home-gift-picks strong { font-weight: 500; }
.home-gift-picks a:only-child { max-width: 470px; }
.home-letters { display: block; text-align: center; padding: 22px 0 6px; }
#letters-from-nicosia { scroll-margin-top: 105px; }
@media (max-width: 768px) {
  .home-root[data-featured], .home-root[data-featured] .hm-ui-layer {
    min-height: clamp(435px, 124vw, 635px);
  }
  .home-feature-photo { width: 100% !important; }
  .home-root[data-featured]::after {
    background: linear-gradient(180deg, #1d140f30, transparent 26%, #21150966 52%, #170f08ed 100%);
  }
  .home-root[data-featured] .hm-hero-text {
    justify-self: start;
    align-self: end;
    width: 100%;
    max-width: none;
    padding: 0;
  }
  .home-root[data-featured] .hm-prompt-main { font-size: clamp(2.4rem, 10.4vw, 3.5rem); }
  .home-feature-name { margin: 10px 0 16px; font-size: .96rem; }
  .home-feature-links { gap: 10px 18px; }
  .home-feature-links .hm-label-enter { font-size: .73rem; padding-left: 16px; gap: 10px; }
  .home-gift-picks a { display: flex; flex-direction: column; min-width: 0; }
  .home-gift-picks a:only-child { display: grid; align-items: center; }
  .home-gift-picks a:only-child span { align-self: end; }
  .home-gift-picks a:only-child strong { align-self: start; margin: 0; }
  .home-gift-picks span { align-self: stretch; }
  .home-gift-picks strong { margin-top: auto; font-size: .93rem; }
  .home-gift-heading { margin-bottom: 12px; }
  .home-gifts { padding-top: 18px; }
}
`;
