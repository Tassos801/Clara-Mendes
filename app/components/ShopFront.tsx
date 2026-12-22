import {useCallback, useEffect, useRef, useState} from 'react';
import {Link} from 'react-router';
import {Image} from '@shopify/hydrogen';
import {
  ClaraProductCard,
  type ClaraCardProduct,
} from '~/components/ClaraProductCard';
import {JumpLink} from '~/components/JumpLink';
import {HOME_SET_RULE_LINE, HOME_SETS_PATH} from '~/lib/homeSetPricing';
import {GIFTS_PATH} from '~/lib/giftPage';
import {storefrontImageLoader} from '~/lib/imageLoader';
import {RETURN_WINDOW_DAYS} from '~/lib/storefrontBasics';
import {
  SHOP_PLACES,
  categoryHref,
  categoryLabel,
  type PlacePicture,
  type PlaceShelf,
  type ShopFront,
  type ShopPlace,
  type ShopSetOffer,
} from '~/lib/shopPlaces';

/** The section id of the full list under the shelves. */
export const SHOP_LIST_ID = 'everything';

type Shelf = PlaceShelf<ClaraCardProduct>;
type Front = ShopFront<ClaraCardProduct>;

const placeOf = (shelf: Shelf): ShopPlace =>
  SHOP_PLACES.find((place) => place.key === shelf.key)!;

/** "On the *sofa*", as every heading and label writes it. */
function PlaceName({place}: {place: ShopPlace}) {
  return (
    <>
      {place.name[0]} <i>{place.name[1]}</i>
    </>
  );
}

function Picture({
  picture,
  sizes,
  priority = false,
  alt = picture.altText,
}: {
  picture: PlacePicture;
  sizes: string;
  priority?: boolean;
  alt?: string;
}) {
  // A file of ours has one small copy; Shopify's CDN cuts its own sizes.
  if (picture.url.startsWith('/')) {
    return (
      <img
        alt={alt}
        decoding="async"
        height={picture.height ?? undefined}
        loading="eager"
        sizes={sizes}
        src={picture.url}
        srcSet={`${picture.url.replace(/\.jpg$/, '-480.jpg')} 480w, ${picture.url} ${picture.width}w`}
        width={picture.width ?? undefined}
      />
    );
  }
  return (
    <Image
      alt={alt}
      data={picture}
      loader={storefrontImageLoader}
      loading="eager"
      sizes={sizes}
      // Lowercase: React 18 drops fetchPriority.
      {...(priority ? {fetchpriority: 'high'} : {})}
    />
  );
}

/**
 * The top of the shop: one picture made of five photographs, divided by
 * black lines and three small planes of colour like the logo. Each
 * photograph opens its place further down the page, and each plane says
 * something a shopper wants to know.
 */
export function ShopOpening({
  front,
  heading,
  total,
}: {
  front: Front;
  heading: {italic: string; rest: string};
  total: number;
}) {
  return (
    <section className="sf-open" aria-labelledby="sf-title">
      <div className="sf-open-grid">
        <div className="sf-open-text">
          <h1 id="sf-title">
            <i>{heading.italic}</i> {heading.rest}
          </h1>
          <p>{total} pieces, sorted by where they go.</p>
        </div>

        {front.places.map((shelf, index) => (
          <JumpLink
            className={`sf-tile sf-tile--${shelf.key}`}
            key={shelf.key}
            section={placeOf(shelf).id}
          >
            {shelf.picture ? (
              <Picture
                alt=""
                picture={shelf.picture}
                priority={index === 0}
                sizes={
                  shelf.key === 'sofa'
                    ? '(min-width: 981px) 34vw, 66vw'
                    : '(min-width: 981px) 26vw, 34vw'
                }
              />
            ) : null}
            <span className="sf-label">
              <span className="sf-label-name">
                <PlaceName place={placeOf(shelf)} />
              </span>
              {shelf.from ? (
                <span className="sf-label-price">from {shelf.from}</span>
              ) : null}
            </span>
          </JumpLink>
        ))}

        <JumpLink className="sf-plane sf-plane--yellow" section={SHOP_LIST_ID}>
          <span>See all {total}</span>
          <span aria-hidden="true">↓</span>
        </JumpLink>
        {front.set ? (
          <Link className="sf-plane sf-plane--red" to={HOME_SETS_PATH}>
            <span className="sf-plane-big">10% off</span>
            <span>any three throws, cushions or mugs</span>
          </Link>
        ) : (
          <span className="sf-plane sf-plane--red" aria-hidden="true" />
        )}
        <p className="sf-plane sf-plane--blue">
          <Link to="/policies/refund-policy">
            {RETURN_WINDOW_DAYS}-day returns
          </Link>
          <Link to="/policies/shipping-policy">{front.delivery}</Link>
        </p>
      </div>
    </section>
  );
}

/** The shelves, the set offer and the artists, above the full list. */
export function ShopShelves({front}: {front: Front}) {
  return (
    <>
      {front.places.map((shelf, index) => (
        <div key={shelf.key}>
          <PlaceSection shelf={shelf} />
          {index === 0 && front.set ? <SetOffer set={front.set} /> : null}
        </div>
      ))}
      {front.artists.length > 0 ? (
        <section className="sf-artists" aria-labelledby="sf-artists-title">
          <h2 id="sf-artists-title">
            Or start with a <i>name</i>
          </h2>
          <ul>
            {front.artists.map((artist) => (
              <li key={artist.path}>
                <Link prefetch="intent" to={artist.path}>
                  {artist.name}
                </Link>
                <sup>
                  <span className="sr-only">, </span>
                  {artist.count}
                  <span className="sr-only"> pieces</span>
                </sup>
              </li>
            ))}
          </ul>
          <p>
            <Link prefetch="intent" to="/artists">
              All {front.artistCount} artists
            </Link>
            <Link prefetch="intent" to={GIFTS_PATH}>
              Gifts by price
            </Link>
          </p>
        </section>
      ) : null}
    </>
  );
}

function PlaceSection({shelf}: {shelf: Shelf}) {
  const place = placeOf(shelf);
  const headingId = `${place.id}-title`;
  return (
    <section
      aria-labelledby={headingId}
      className={`sf-place sf-place--${place.key}`}
      id={place.id}
    >
      <header className="sf-place-head">
        <h2 id={headingId}>
          <PlaceName place={place} />
        </h2>
        <p>{place.line}</p>
        <ul aria-label={`${place.name.join(' ')}: categories`}>
          {shelf.categories.map(({category, count, from}) => (
            <li key={category}>
              <Link prefetch="intent" to={categoryHref(category)}>
                {categoryLabel(category)}
                {/* The star map is one product made for each buyer. */}
                {count > 1 ? <span className="sf-count">{count}</span> : null}
                {from ? <span className="sr-only">, from {from}</span> : null}
              </Link>
            </li>
          ))}
        </ul>
      </header>
      <Rail label={place.name.join(' ')}>
        {(onScreen) => (
          <>
            {shelf.products.map((product) => (
              <li key={product.id}>
                <ClaraProductCard
                  embedStyles={false}
                  loading={onScreen ? 'eager' : 'lazy'}
                  product={product}
                />
              </li>
            ))}
            <li className="sf-more">
              <p>
                And <i>the rest</i>
              </p>
              {shelf.categories.map(({category, count}) => (
                <Link key={category} prefetch="intent" to={categoryHref(category)}>
                  <span>
                    {count > 1 ? `All ${count} ` : ''}
                    {categoryLabel(category).toLowerCase()}
                  </span>
                  <span aria-hidden="true">→</span>
                </Link>
              ))}
            </li>
          </>
        )}
      </Rail>
    </section>
  );
}

/**
 * A row that scrolls sideways: a swipe on a phone, two buttons with a mouse.
 * The page has some forty of these cards and a phone shows two and a half of
 * a row, so the pictures from the fourth card on wait (shop-front.css) until
 * the row is on screen; then they load together, before a swipe gets there.
 */
function Rail({
  children,
  label,
}: {
  children: (onScreen: boolean) => React.ReactNode;
  label: string;
}) {
  const ref = useRef<HTMLUListElement>(null);
  const [onScreen, setOnScreen] = useState(false);
  const [edges, setEdges] = useState({start: true, end: false});

  const measure = useCallback(() => {
    const rail = ref.current;
    if (!rail) return;
    const start = rail.scrollLeft < 4;
    const end = rail.scrollLeft + rail.clientWidth > rail.scrollWidth - 4;
    setEdges((old) =>
      old.start === start && old.end === end ? old : {start, end},
    );
  }, []);

  useEffect(() => {
    const rail = ref.current;
    if (!rail) return;
    measure();
    rail.addEventListener('scroll', measure, {passive: true});
    window.addEventListener('resize', measure);
    const observer =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return;
            setOnScreen(true);
            observer?.disconnect();
          });
    if (observer) observer.observe(rail);
    else setOnScreen(true);
    return () => {
      rail.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, [measure]);

  const step = (direction: 1 | -1) => {
    const rail = ref.current;
    if (!rail) return;
    rail.scrollBy({
      left: direction * rail.clientWidth * 0.8,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth',
    });
  };

  return (
    <div className="sf-rail-wrap">
      {/* The page scrolls smoothly by itself (Lenis); a sideways swipe on a
          trackpad belongs to the row. */}
      <ul className={`sf-rail${onScreen ? '' : ' is-waiting'}`} ref={ref}>
        {children(onScreen)}
      </ul>
      <div className="sf-steps">
        <button
          aria-label={`${label}: back`}
          disabled={edges.start}
          onClick={() => step(-1)}
          type="button"
        >
          <span aria-hidden="true">←</span>
        </button>
        <button
          aria-label={`${label}: more`}
          disabled={edges.end}
          onClick={() => step(1)}
          type="button"
        >
          <span aria-hidden="true">→</span>
        </button>
      </div>
    </div>
  );
}

function SetOffer({set}: {set: ShopSetOffer}) {
  return (
    <section className="sf-set" aria-labelledby="sf-set-title">
      <Link
        aria-label={`${set.name}: throw, cushion and mug`}
        className="sf-set-pictures"
        prefetch="intent"
        to={set.path}
      >
        {set.pieces.map(({piece, picture}) => (
          <span key={piece}>
            {picture ? (
              <Image
                alt=""
                aspectRatio="4/5"
                data={picture}
                loader={storefrontImageLoader}
                loading="lazy"
                sizes="(min-width: 981px) 20vw, 33vw"
              />
            ) : null}
            <span className="sf-set-piece">{piece}</span>
          </span>
        ))}
      </Link>
      <div className="sf-set-copy">
        <h2 id="sf-set-title">
          One picture, <i>three ways</i>
        </h2>
        <p>
          {set.artworkTitle}
          {set.artistName ? ` by ${set.artistName}` : ''}, on a throw, a cushion
          and a mug.
        </p>
        <p className="sf-set-price">
          <strong>From {set.total}</strong>{' '}
          <s>
            <span className="sr-only">Separately </span>
            {set.full}
          </s>
        </p>
        <p className="sf-set-rule">{HOME_SET_RULE_LINE}</p>
        <p className="sf-set-links">
          <Link className="sf-button" prefetch="intent" to={set.path}>
            Choose this set
          </Link>
          <Link prefetch="intent" to={HOME_SETS_PATH}>
            All {set.setCount} sets
          </Link>
        </p>
      </div>
    </section>
  );
}
