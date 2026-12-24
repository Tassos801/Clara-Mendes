import {useCallback, useEffect, useRef, useState} from 'react';
import {Link} from 'react-router';
import {Image} from '@shopify/hydrogen';
import {
  ClaraProductCard,
  type ClaraCardProduct,
} from '~/components/ClaraProductCard';
import {InkArrow} from '~/components/InkMark';
import {JumpLink} from '~/components/JumpLink';
import {HOME_SET_RULE_LINE, HOME_SETS_PATH} from '~/lib/homeSetPricing';
import {GIFTS_PATH} from '~/lib/giftPage';
import {storefrontImageLoader} from '~/lib/imageLoader';
import {SHOP_LIST_PATH} from '~/lib/shopListView';
import {RETURN_WINDOW_DAYS} from '~/lib/storefrontBasics';
import {
  SHOP_PLACES,
  categoryHref,
  categoryLabel,
  type PlacePicture,
  type PlaceShelf,
  type ShopArtist,
  type ShopCollection,
  type ShopFront,
  type ShopPlace,
  type ShopRoom,
  type ShopSetOffer,
} from '~/lib/shopPlaces';

const ARTISTS_ID = 'by-artist';
const COLLECTIONS_ID = 'by-collection';

type Shelf = PlaceShelf<ClaraCardProduct>;
type Front = ShopFront<ClaraCardProduct>;

const placeByKey = (key: ShopPlace['key']): ShopPlace =>
  SHOP_PLACES.find((place) => place.key === key)!;
const placeOf = (shelf: Shelf): ShopPlace => placeByKey(shelf.key);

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
            data-ink-picture=""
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

        <JumpLink className="sf-plane sf-plane--yellow" section={ARTISTS_ID}>
          <span>By artist</span>
          <InkArrow to="down" />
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

/**
 * The shelves, the set offer, the artists and the collections. The page ends
 * there: the list of every product, mixed, has its own address, one tile away.
 */
export function ShopShelves({front, total}: {front: Front; total: number}) {
  return (
    <>
      <PlaceDock places={front.places} />
      {front.places.map((shelf, index) => (
        <div key={shelf.key}>
          <PlaceSection shelf={shelf} />
          {index === 0 && front.set ? <SetOffer set={front.set} /> : null}
          {shelf.key === 'wall' && front.room ? (
            <OneRoom room={front.room} />
          ) : null}
        </div>
      ))}
      {front.artists.length > 0 ? (
        <section
          className="sf-artists"
          id={ARTISTS_ID}
          aria-labelledby="sf-artists-title"
        >
          <h2 id="sf-artists-title">
            Or start with a <i>name</i>
          </h2>
          <p>Pick the artist first, the thing second.</p>
          <ul>
            {front.artists.map((artist) => (
              <li key={artist.path}>
                <ArtistTile artist={artist} />
              </li>
            ))}
            <li className="sf-picture-links">
              <Link prefetch="intent" to="/artists">
                <span>All {front.artistCount} artists</span>
                <InkArrow />
              </Link>
              <Link prefetch="intent" to={GIFTS_PATH}>
                <span>Gifts by price</span>
                <InkArrow />
              </Link>
            </li>
          </ul>
        </section>
      ) : null}
      <section
        className="sf-artists sf-collections"
        id={COLLECTIONS_ID}
        aria-labelledby="sf-collections-title"
      >
        <h2 id="sf-collections-title">
          Or start with a <i>collection</i>
        </h2>
        <p>Each one has a look of its own.</p>
        <ul>
          {front.collections.map((collection) => (
            <li key={collection.path}>
              <CollectionTile collection={collection} />
            </li>
          ))}
          <li className="sf-picture-links">
            <Link prefetch="intent" to={SHOP_LIST_PATH}>
              <span>See all {total} in one list</span>
              <InkArrow />
            </Link>
          </li>
        </ul>
      </section>
    </>
  );
}

/** A detail of one work with the artist's name on it. */
export function ArtistTile({artist}: {artist: ShopArtist}) {
  return (
    <Link
      className="sf-picture"
      data-ink-picture=""
      prefetch="intent"
      to={artist.path}
    >
      <img
        alt=""
        decoding="async"
        height={520}
        loading="lazy"
        src={artist.image}
        width={560}
      />
      <span className="sf-label">
        <span className="sr-only">{artist.fullName}, </span>
        <span className="sf-label-name" aria-hidden="true">
          {artist.name}
        </span>
        <span className="sf-label-price">
          {artist.count} {artist.count === 1 ? 'piece' : 'pieces'}
        </span>
      </span>
    </Link>
  );
}

/** A detail of one work, or the hoodie of a clothing line. */
export function CollectionTile({collection}: {collection: ShopCollection}) {
  const {image, path, size, title} = collection;
  const ours = image.startsWith('/images/shop-front/');
  return (
    <Link className="sf-picture" data-ink-picture="" prefetch="intent" to={path}>
      <img
        alt=""
        decoding="async"
        height={640}
        loading="lazy"
        sizes="(min-width: 981px) 32vw, 50vw"
        src={image}
        srcSet={
          ours
            ? `${image.replace(/\.jpg$/, '-560.jpg')} 560w, ${image} 960w`
            : undefined
        }
        width={960}
      />
      <span className="sf-label">
        <span className="sf-label-name">{title}</span>{' '}
        {size ? <span className="sf-label-price">{size}</span> : null}
      </span>
    </Link>
  );
}

/** An artist's row can hold twenty cards; the far ones wait for the swipe. */
const SHELF_EAGER = 8;

/** The width of a row's large first picture. */
export const LEAD_SIZES = '(min-width: 981px) 32vw, (min-width: 721px) 42vw, 64vw';

/**
 * The places again, in a small bar at the foot of the screen, from the first
 * shelf to the end of the page: it is long and the opening is soon far above.
 * It stands where a list keeps its "Filter & sort", and leaves with the
 * footer. The line across the middle of the screen says where we are.
 */
function PlaceDock({places}: {places: Shelf[]}) {
  const [here, setHere] = useState<string | null>(null);
  const [atFooter, setAtFooter] = useState(false);

  // The collections are the last thing on the page: the bar goes as the
  // footer comes in, or it would stand on the footer's links.
  useEffect(() => {
    const footer = document.querySelector('.site-footer');
    if (!footer || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) =>
      setAtFooter(entry.isIntersecting),
    );
    observer.observe(footer);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const stops = [
      ...places.map((shelf) => document.getElementById(placeOf(shelf).id)?.parentElement),
      document.getElementById(ARTISTS_ID),
      document.getElementById(COLLECTIONS_ID),
      document.querySelector('.sf-open'),
    ].filter((stop): stop is HTMLElement => Boolean(stop));
    const crossing = new Set<Element>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const {isIntersecting, target} of entries)
          if (isIntersecting) crossing.add(target);
          else crossing.delete(target);
        const stop = stops.find((element) => crossing.has(element));
        const id = stop?.id || stop?.querySelector('section')?.id;
        setHere(!stop || stop.matches('.sf-open') ? null : (id ?? null));
      },
      {rootMargin: '-50% 0px -49% 0px'},
    );
    stops.forEach((stop) => observer.observe(stop));
    return () => observer.disconnect();
  }, [places]);

  return (
    <nav
      aria-label="Places in the shop"
      className={`sf-dock${here && !atFooter ? ' is-visible' : ''}`}
    >
      {places.map((shelf) => {
        const place = placeOf(shelf);
        return (
          <JumpLink
            aria-current={here === place.id ? 'location' : undefined}
            className={`sf-dock--${place.key}`}
            key={place.key}
            section={place.id}
          >
            <span className="sr-only">{place.name[0]} </span>
            <i>{place.name[1]}</i>
          </JumpLink>
        );
      })}
      <JumpLink
        aria-current={here === ARTISTS_ID ? 'location' : undefined}
        section={ARTISTS_ID}
      >
        Artists
      </JumpLink>
    </nav>
  );
}

/**
 * One place: its name, its categories and its row. The shop closes the row
 * with a card that leads to the rest; an artist's page has every product in
 * the row already.
 */
export function PlaceSection({
  complete = false,
  shelf,
}: {
  complete?: boolean;
  shelf: Shelf;
}) {
  const place = placeOf(shelf);
  const also = (shelf.also ?? []).map(placeByKey);
  const name = [place, ...also].map(({name: words}) => words.join(' ')).join(', ');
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
          {also.map((other) => (
            <span key={other.key}>
              , {other.name[0].toLowerCase()} <i>{other.name[1]}</i>
            </span>
          ))}
        </h2>
        {complete ? null : <p>{place.line}</p>}
      </header>
      {/* Beside the name on a desktop, under the row on a phone. */}
      <ul
        aria-label={`${name}: categories`}
        className="sf-cats"
      >
        {shelf.categories.map(({category, count, from, path}) => (
          <li key={category}>
            <Link prefetch="intent" to={path ?? categoryHref(category)}>
              {categoryLabel(category)}{' '}
              <span className="sf-cat-facts">
                {count > 1 ? <span className="sf-count">{count}</span> : null}{' '}
                {from ? <span className="sf-cat-from">from {from}</span> : null}
                {/* Your Sky is one product, painted for each buyer. */}
                {category === 'Personalised Art' ? (
                  <span className="sf-cat-from">painted for you</span>
                ) : null}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Rail label={name}>
        {(onScreen) => (
          <>
            {shelf.products.map((product, index) => (
              <li className={index === 0 ? 'sf-lead' : undefined} key={product.id}>
                <ClaraProductCard
                  embedStyles={false}
                  loading={onScreen && index < SHELF_EAGER ? 'eager' : 'lazy'}
                  picture={index === 0 ? shelf.lead : undefined}
                  product={product}
                  sizes={index === 0 ? LEAD_SIZES : undefined}
                />
              </li>
            ))}
            {complete ? null : (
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
                    <InkArrow />
                  </Link>
                ))}
              </li>
            )}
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
          <InkArrow to="left" />
        </button>
        <button
          aria-label={`${label}: more`}
          disabled={edges.end}
          onClick={() => step(1)}
          type="button"
        >
          <InkArrow />
        </button>
      </div>
    </div>
  );
}

/**
 * One photograph of a room where every piece with a picture on it is ours.
 * Each piece is a link over its place in the photograph, with its name and
 * price on a tag. On a phone the photograph is wider than the screen and
 * moves sideways.
 */
function OneRoom({room}: {room: ShopRoom}) {
  const {picture, pieces} = room;
  return (
    <section className="sf-room" aria-labelledby="sf-room-title">
      <div className="sf-room-copy">
        <h2 id="sf-room-title">
          One room, <i>{pieces.length === 5 ? 'five' : 'four'} pieces</i>
        </h2>
        <p>Everything with a picture on it is in the shop. Choose a piece to see it.</p>
      </div>
      <div className="sf-room-view">
        <div className="sf-room-photo">
          <img
            alt={picture.altText ?? ''}
            decoding="async"
            height={picture.height ?? undefined}
            loading="lazy"
            sizes="(max-width: 720px) 165vw, (max-width: 980px) 94vw, 70vw"
            src={picture.url}
            srcSet={`${picture.url.replace(/\.jpg$/, '-800.jpg')} 800w, ${picture.url} ${picture.width}w`}
            width={picture.width ?? undefined}
          />
          {pieces.map(({box, label, path, price, tag, title}) => (
            <Link
              aria-label={`${title}, ${price}`}
              data-tag={tag}
              key={path}
              prefetch="intent"
              style={{
                height: `${box.height}%`,
                left: `${box.left}%`,
                top: `${box.top}%`,
                width: `${box.width}%`,
              }}
              to={path}
            >
              <span>
                {label} <b>{price}</b>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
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
