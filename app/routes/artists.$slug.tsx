import {useEffect, useRef, useState} from 'react';
import {
  Form,
  Link,
  redirect,
  useLoaderData,
  useLocation,
  useNavigation,
  useSearchParams,
} from 'react-router';
import type {Route} from './+types/artists.$slug';
import {
  ClaraProductCard,
  ProductCardStyles,
  type ClaraCardProduct,
} from '~/components/ClaraProductCard';
import {InkArrow} from '~/components/InkMark';
import {PageHead} from '~/components/PageHead';
import {ArtistTile, PlaceSection} from '~/components/ShopFront';
import {FewProducts} from '~/components/FewProducts';
import {
  ARTIST_SORTS,
  artistArtworks,
  artistElsewhere,
  artistFacetValue,
  artistFamilies,
  artistPageTitle,
  artistPath,
  artistProductsQuery,
  artistShopView,
  artistShortName,
  collectPages,
  firstSentence,
  publicArtistBySlug,
  publicArtists,
  type ArtistFacetGroup,
  type ArtistProduct,
} from '~/lib/artistShops';
import {
  artworkCreditLine,
  displayArtworkDate,
  lifeDatesLabel,
  MUSEUMS,
} from '~/lib/artRegistry';
import {filterDemoProducts} from '~/lib/catalogFilters';
import {withDeliveryReach} from '~/lib/deliveryReach.server';
import {keepTabInside} from '~/lib/focusTrap';
import {pageHeadPicture} from '~/lib/pageHeads';
import {PRODUCT_CARD_FRAGMENT} from '~/lib/productCardFragment';
import {buildSeoMeta} from '~/lib/seo';
import {
  buyableOrAll,
  leadPicture,
  lowestPrice,
} from '~/lib/shopFront.server';
import {
  artistShelves,
  FEW_PRODUCTS,
  otherArtists,
} from '~/lib/shopPages.server';
import {
  categoryLabel,
  categoryOrder,
  type PlaceShelf,
} from '~/lib/shopPlaces';
import {STOREFRONT_ORIGIN} from '~/lib/storefrontBasics';
import styles from '~/styles/artists.css?url';
import shopStyles from '~/styles/shop-front.css?url';
import pageStyles from '~/styles/shop-pages.css?url';

export const links: Route.LinksFunction = () => [
  {rel: 'stylesheet', href: shopStyles},
  {rel: 'stylesheet', href: pageStyles},
  {rel: 'stylesheet', href: styles},
];

export const meta: Route.MetaFunction = ({data}) => {
  if (!data) return [{title: 'Artist not found | Clara Mendes'}];
  const {artist} = data;
  return buildSeoMeta({
    description: firstSentence(artist.bio),
    image: data.shareImage ?? undefined,
    title: artist.pageTitle,
    // Refine and sort are views of one page.
    url: `${STOREFRONT_ORIGIN}${artist.path}`,
  });
};

/** Where the story and the list of products start, for the links to them. */
const STORY_ID = 'about';
const SHOP_ID = 'shop';

export async function loader({context, params, request}: Route.LoaderArgs) {
  const entry = publicArtistBySlug(params.slug);
  if (!entry) throw new Response('Not found', {status: 404});
  const {artist} = entry;
  const url = new URL(request.url);
  if (params.slug !== artist.slug) {
    throw redirect(`${artistPath(artist)}${url.search}`, 301);
  }

  // Shopify returns only Active products published to this channel; the
  // release gate decides which may be listed, and the artist's own handles
  // decide which of the tagged collection members are theirs.
  const query = artistProductsQuery(entry.products);
  const nodes = await collectPages((after) =>
    context.storefront
      .query(ARTIST_SHOP_QUERY, {variables: {after, query}})
      .then((page) => page.products),
  );
  const live = new Map(
    filterDemoProducts(nodes as ClaraCardProduct[]).map(
      (product) => [product.handle, product],
    ),
  );
  const listed = entry.products.filter((product) => live.has(product.handle));
  if (!listed.length) throw new Response('Not found', {status: 404});

  // Framed pieces don't reach every country; their cards say so instead of
  // "Sold out".
  const cards = new Map(
    (
      await withDeliveryReach(
        context.storefront,
        listed.map((product) => live.get(product.handle)!),
      )
    ).map((product) => [product.handle, product]),
  );
  const cardsOf = (products: ArtistProduct[]) =>
    products.map((product) => cards.get(product.handle)!);

  // Everything by place, as the shop sorts it, or, once a type or an order
  // is chosen, one list. An artist with few products shows them all at once.
  const view = artistShopView(listed, url.searchParams);
  const asked = view.activeCount > 0 || view.sort !== 'featured';
  const few = listed.length <= FEW_PRODUCTS && !asked;
  const byPlace = view.sections
    ? artistShelves(
        view.sections.map((section) => {
          const search = new URLSearchParams(url.searchParams);
          search.set('type', section.value);
          return {
            label: section.label,
            path: `${artistPath(artist)}?${search}#${SHOP_ID}`,
            products: cardsOf(section.products),
          };
        }),
      )
    : null;
  const shelves = few ? null : byPlace;
  const products =
    few && byPlace
      ? byPlace.flatMap((shelf) => shelf.products)
      : cardsOf(view.products);

  const artworks = artistArtworks(listed);
  const first =
    listed.find((product) => product.artworkId === artworks[0]?.id) ??
    listed[0];

  return {
    artist: {
      bio: artist.bio,
      curatorNote: artist.curatorNote,
      elsewhere: artistElsewhere(artist, artworks),
      kind: artist.kind,
      meta: [
        lifeDatesLabel(artist),
        artist.nationality,
        artist.tags?.movement,
      ].filter((value): value is string => Boolean(value)),
      name: artist.name,
      shortName: artistShortName(artist),
      pageTitle: artistPageTitle(artist, artistFamilies(listed)),
      path: artistPath(artist),
    },
    artworks: artworks.map((artwork) => ({
      credit: artworkCreditLine(artwork),
      date: displayArtworkDate(artwork.date),
      id: artwork.id,
      medium: artwork.medium,
      museum: MUSEUMS[artwork.source.museum].shortName,
      objectId: artwork.source.objectId,
      objectUrl: artwork.source.objectUrl,
      shortTitle: artwork.shortTitle,
      title: artwork.title,
    })),
    artistCount: publicArtists().length,
    few,
    from: lowestPrice(buyableOrAll([...cards.values()])),
    groups: view.groups,
    // A new artist has no picture of their own yet: the print's stands in.
    head: pageHeadPicture(artist.slug) ?? {
      height: first.sheet.height,
      src: first.sheet.src,
      width: first.sheet.width,
    },
    lead: few ? leadPicture(products[0]) : null,
    others: otherArtists(artist.slug),
    // In the rows already, when there are rows.
    products: shelves ? [] : products,
    shareImage: cards.get(first.handle)?.featuredImage?.url ?? null,
    sheet: first.sheet,
    shelves,
    shown: view.products.length,
    sort: view.sort,
    total: listed.length,
  };
}

export default function ArtistShop() {
  const {
    artist,
    artistCount,
    artworks,
    few,
    from,
    groups,
    head,
    lead,
    others,
    products,
    sheet,
    shelves,
    shown,
    sort,
    total,
  } = useLoaderData<typeof loader>();

  return (
    <div className="cv-shop shop-page artists-page artist-shop">
      <ProductCardStyles />
      <PageHead
        line={[
          artist.kind === 'studio' ? 'Generated studio work' : null,
          ...artist.meta,
        ]
          .filter(Boolean)
          .join(' · ')}
        name={<ArtistName name={artist.name} shortName={artist.shortName} />}
        picture={
          head
            ? {
                ...head,
                alt: artworks[0]
                  ? `Detail of ${artworks[0].shortTitle} by ${artist.name}`
                  : '',
              }
            : null
        }
        pieces={{count: `${total} ${total === 1 ? 'piece' : 'pieces'}`, from}}
        story={{label: `About ${artist.shortName}`, section: STORY_ID}}
        trail={[
          {label: 'Home', to: '/'},
          {label: 'Artists', to: '/artists'},
          {label: artist.name},
        ]}
      />

      {/* One or two products leave room beside them for the story. */}
      <div className={total <= 2 ? 'sp-beside' : undefined}>
        <section
          aria-labelledby="artist-products"
          className="artist-listing"
          id={SHOP_ID}
        >
          <h2 className="sr-only" id="artist-products">
            Shop {artist.name}
          </h2>
          {few ? (
            <FewProducts lead={lead} products={products} />
          ) : (
            <ArtistListing
              groups={groups}
              path={artist.path}
              products={products}
              shelves={shelves}
              shown={shown}
              sort={sort}
              total={total}
            />
          )}
        </section>

        <ArtistStory artist={artist} artwork={artworks[0]} sheet={sheet} />
      </div>

      {artworks.length ? <ArtistWorks artworks={artworks} /> : null}

      {others.length ? (
        <section className="sf-artists" aria-labelledby="other-artists">
          <h2 id="other-artists">
            Another <i>name</i>
          </h2>
          <ul>
            {others.map((other) => (
              <li key={other.path}>
                <ArtistTile artist={other} />
              </li>
            ))}
            <li className="sf-picture-links">
              <Link prefetch="intent" to="/artists">
                <span>All {artistCount} artists</span>
                <InkArrow />
              </Link>
              <Link prefetch="intent" to="/collections/all">
                <span>The whole shop</span>
                <InkArrow />
              </Link>
            </li>
          </ul>
        </section>
      ) : null}
    </div>
  );
}

/** "Katsushika *Hokusai*": the name we call them by in italics. */
function ArtistName({name, shortName}: {name: string; shortName: string}) {
  const start = name.length - shortName.length;
  const known = name.slice(start);
  return start > 0 && known.toLowerCase() === shortName.toLowerCase() ? (
    <>
      {name.slice(0, start)}
      <i>{known}</i>
    </>
  ) : (
    <>{name}</>
  );
}

type LoaderData = Awaited<ReturnType<typeof loader>>;

/** Who they were, beside the work of the big picture, whole. */
function ArtistStory({
  artist,
  artwork,
  sheet,
}: {
  artist: LoaderData['artist'];
  artwork?: ArtworkSource;
  sheet: LoaderData['sheet'];
}) {
  return (
    <section
      aria-labelledby="artist-about"
      className="sp-story artist-about"
      id={STORY_ID}
    >
      <figure className="sp-story-work">
        <img
          alt={artwork ? `${artwork.shortTitle} by ${artist.name}` : ''}
          decoding="async"
          height={sheet.height}
          loading="lazy"
          src={sheet.src}
          width={sheet.width}
        />
        {artwork ? (
          <figcaption className="sf-label">
            <span className="sf-label-name">{artwork.shortTitle}</span>
            <span className="sf-label-price">
              {artwork.date} · {artwork.museum}
            </span>
          </figcaption>
        ) : null}
      </figure>
      <div className="sp-story-copy">
        <h2 id="artist-about">
          About <i>{artist.shortName}</i>
        </h2>
        {artist.bio ? <p>{artist.bio}</p> : null}
        {artist.curatorNote ? (
          <figure className="artist-about__note">
            <p>{artist.curatorNote}</p>
            <figcaption>Curator’s note</figcaption>
          </figure>
        ) : null}
        {artist.elsewhere.length ? (
          <div className="artist-about__elsewhere">
            <p>See more of their work at</p>
            <ul>
              {artist.elsewhere.map((link) => (
                <li key={link.url}>
                  <a href={link.url} rel="noreferrer" target="_blank">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}

type ArtworkSource = {
  credit: string;
  date: string;
  id: string;
  medium: string;
  museum: string;
  objectId: string;
  objectUrl: string;
  shortTitle: string;
  title: string;
};

/**
 * Where each work comes from. The page HTML always lists every title, credit
 * and museum link in full, as wide screens show them. On phones, once the
 * page runs, each work folds to one row (short title, date, museum object)
 * that opens to the same facts.
 */
function ArtistWorks({artworks}: {artworks: ArtworkSource[]}) {
  const compact = useMediaQuery('(max-width: 900px)');

  return (
    <section className="sp-line artist-works" aria-labelledby="artist-works">
      <h2 id="artist-works">
        About the <i>{artworks.length === 1 ? 'work' : 'works'}</i>
      </h2>
      <ol>
        {artworks.map((artwork) => {
          const facts = (
            <>
              <p>
                {artwork.date}. {artwork.medium}.
              </p>
              <p>{artwork.credit}</p>
              <a
                className="text-link"
                href={artwork.objectUrl}
                rel="noreferrer"
                target="_blank"
              >
                Museum record
              </a>
            </>
          );

          return (
            <li key={artwork.id}>
              {compact ? (
                <details>
                  <summary>
                    <h3>{artwork.shortTitle}</h3>
                    {/* Two impressions can share a short title. */}
                    <span className="artist-works__meta">
                      {artwork.date} · {artwork.museum}, object{' '}
                      {artwork.objectId}
                    </span>
                    <svg
                      aria-hidden
                      fill="none"
                      height="14"
                      viewBox="0 0 16 16"
                      width="14"
                    >
                      <path
                        d="M3.5 6 8 10.5 12.5 6"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="1.5"
                      />
                    </svg>
                  </summary>
                  <div className="artist-works__facts">
                    <p className="artist-works__title">{artwork.title}</p>
                    {facts}
                  </div>
                </details>
              ) : (
                <>
                  <h3>{artwork.title}</h3>
                  {facts}
                </>
              )}
            </li>
          );
        })}
      </ol>
      <p className="artist-works__disclaimer">
        Reproduced from public-domain museum images. Clara Mendes is not
        affiliated with or endorsed by the museums.
      </p>
    </section>
  );
}

/** Whether `query` matches; false during SSR and the first client render. */
function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const list = window.matchMedia(query);
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener('change', update);
    return () => list.removeEventListener('change', update);
  }, [query]);
  return matches;
}

/**
 * Product types, then everything by place in rows, as the shop shows it, or
 * the one list the shopper chose. Refine opens as a sheet from the right, and
 * every choice lives in the URL, so without JavaScript the types are links.
 */
function ArtistListing({
  groups,
  path,
  products,
  shelves,
  shown,
  sort,
  total,
}: {
  groups: ArtistFacetGroup[];
  path: string;
  products: ClaraCardProduct[];
  shelves: Array<PlaceShelf<ClaraCardProduct>> | null;
  shown: number;
  sort: string;
  total: number;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigation = useNavigation();
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const typesRef = useRef<HTMLElement>(null);

  // Product type is the chips' choice; the other groups are Refine's.
  const types = groups.find((group) => group.key === 'type');
  const refine = groups.filter((group) => group !== types);
  const refineCount = refine.reduce(
    (sum, group) =>
      sum + group.options.filter((option) => option.selected).length,
    0,
  );

  // Show a choice as made while its page loads.
  const pending =
    navigation.location?.pathname === location.pathname
      ? new URLSearchParams(navigation.location.search)
      : searchParams;
  const isChecked = (key: string, value: string) =>
    pending.getAll(key).some((entry) => artistFacetValue(key, entry) === value);

  const update = (mutate: (params: URLSearchParams) => void) => {
    // From the pending URL, so quick successive clicks all count.
    const next = new URLSearchParams(pending);
    mutate(next);
    void setSearchParams(next, {preventScrollReset: true});
  };
  const toggle = (key: string, value: string) =>
    update((params) => {
      const kept = params
        .getAll(key)
        .filter((entry) => artistFacetValue(key, entry) !== value);
      params.delete(key);
      for (const entry of kept) params.append(key, entry);
      if (!isChecked(key, value)) params.append(key, value);
    });
  const clear = () =>
    update((params) => {
      for (const group of groups) params.delete(group.key);
      params.delete('type');
    });
  const clearRefine = () =>
    update((params) => {
      for (const group of refine) params.delete(group.key);
    });

  // One type, or every type: the chips' links keep the other choices.
  const typeTo = (value: string | null) => {
    const params = new URLSearchParams(searchParams);
    params.delete('type');
    if (value) params.set('type', value);
    const search = params.toString();
    return {pathname: path, search: search ? `?${search}` : ''};
  };
  const typeChosen = types?.options.some((option) =>
    isChecked('type', option.value),
  );

  // Phones swipe the chips sideways; keep the chosen one in view without
  // moving the page.
  useEffect(() => {
    const row = typesRef.current;
    const active = row?.querySelector<HTMLElement>('[aria-current]');
    if (!row || !active || row.scrollWidth <= row.clientWidth) return;
    row.scrollLeft = Math.max(
      0,
      active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2,
    );
  }, [searchParams]);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        toggleRef.current?.focus();
      }
      if (event.key === 'Tab' && sheetRef.current) {
        keepTabInside(event, sheetRef.current);
      }
    };
    document.documentElement.classList.add('artist-refine-open');
    window.addEventListener('keydown', onKey);
    return () => {
      document.documentElement.classList.remove('artist-refine-open');
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);
  const close = () => {
    setOpen(false);
    toggleRef.current?.focus();
  };

  const count = `${shown} ${shown === 1 ? 'piece' : 'pieces'}`;

  // The form wraps the panel only: each card's quick add is a form of its
  // own, and forms cannot nest. The sort menu joins it by id. With no group
  // that can narrow the shop there is no panel and no Filter button.
  // Open, the sheet is a modal and keeps wheel scrolling native under smooth
  // scroll, so its list scrolls instead of the page behind it.
  return (
    <div>
      {refine.length ? (
        <>
          <aside
            aria-label="Refine"
            aria-modal={open || undefined}
            className="artist-refine"
            data-lenis-prevent={open || undefined}
            data-open={open ? 'true' : undefined}
            id="artist-refine"
            ref={sheetRef}
            role={open ? 'dialog' : undefined}
          >
            <Form
              action={path}
              className="artist-refine__form"
              id={REFINE_FORM_ID}
              method="get"
            >
              {/* The chips' choice rides along with a no-JS Apply. */}
              {searchParams.getAll('type').map((value) => (
                <input key={value} name="type" type="hidden" value={value} />
              ))}
              <div className="artist-refine__head">
                <p className="artist-refine__title">Refine</p>
                {refineCount ? (
                  <button
                    className="artist-refine__clear"
                    onClick={clearRefine}
                    type="button"
                  >
                    Clear all
                  </button>
                ) : null}
                <button
                  aria-label="Close filters"
                  className="artist-refine__close"
                  onClick={close}
                  ref={closeRef}
                  type="button"
                >
                  <svg
                    aria-hidden
                    fill="none"
                    height="16"
                    viewBox="0 0 16 16"
                    width="16"
                  >
                    <path
                      d="M3.5 3.5l9 9M12.5 3.5l-9 9"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeWidth="1.5"
                    />
                  </svg>
                </button>
              </div>
              <div className="artist-refine__groups">
                {refine.map((group) => (
                  <details
                    className="artist-refine__group"
                    key={group.key}
                    open
                  >
                    <summary>
                      {group.label}
                      <svg
                        aria-hidden
                        fill="none"
                        height="14"
                        viewBox="0 0 16 16"
                        width="14"
                      >
                        <path
                          d="M3.5 6 8 10.5 12.5 6"
                          stroke="currentColor"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="1.5"
                        />
                      </svg>
                    </summary>
                    <ul>
                      {group.options.map((option) => {
                        const id = `refine-${group.key}-${option.value}`;
                        const checked = isChecked(group.key, option.value);
                        return (
                          <li key={option.value}>
                            <input
                              checked={checked}
                              disabled={!option.count && !checked}
                              id={id}
                              name={group.key}
                              onChange={() => toggle(group.key, option.value)}
                              type="checkbox"
                              value={option.value}
                            />
                            <label htmlFor={id}>
                              <span>{option.label}</span>
                              <span className="artist-refine__count">
                                {option.count}
                              </span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                ))}
              </div>
              <noscript>
                <button className="artist-refine__apply" type="submit">
                  Apply
                </button>
              </noscript>
              <div className="artist-refine__foot">
                <button
                  className="artist-refine__done"
                  onClick={close}
                  type="button"
                >
                  Show {count}
                </button>
              </div>
            </Form>
          </aside>
          {open ? (
            <button
              aria-label="Close filters"
              className="artist-refine__scrim"
              data-lenis-prevent
              onClick={close}
              tabIndex={-1}
              type="button"
            />
          ) : null}
        </>
      ) : null}

      <div
        className={`artist-listing__bar${shelves && !refineCount ? ' is-front' : ''}`}
      >
        {types ? (
          <nav
            aria-label="Product type"
            className="artist-types"
            ref={typesRef}
          >
            <Link
              aria-current={typeChosen ? undefined : 'true'}
              className="artist-types__link"
              prefetch="intent"
              preventScrollReset
              to={typeTo(null)}
            >
              All
              <span className="artist-types__count">
                {types.options.reduce((sum, option) => sum + option.count, 0)}
              </span>
            </Link>
            {types.options
              .filter((option) => option.count || option.selected)
              .sort((a, b) => categoryOrder(a.label) - categoryOrder(b.label))
              .map((option) => (
                <Link
                  aria-current={
                    isChecked('type', option.value) ? 'true' : undefined
                  }
                  className="artist-types__link"
                  key={option.value}
                  prefetch="intent"
                  preventScrollReset
                  to={typeTo(option.value)}
                >
                  {categoryLabel(option.label)}
                  <span className="artist-types__count">{option.count}</span>
                </Link>
              ))}
          </nav>
        ) : null}
        <div className="artist-listing__toolbar">
          {refine.length ? (
            <button
              aria-controls="artist-refine"
              aria-expanded={open}
              className="artist-listing__filter"
              onClick={() => setOpen(true)}
              ref={toggleRef}
              type="button"
            >
              <svg
                aria-hidden
                fill="none"
                height="16"
                viewBox="0 0 16 16"
                width="16"
              >
                <path
                  d="M2.5 4.5h11M4.5 8h7M6.5 11.5h3"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeWidth="1.5"
                />
              </svg>
              Filter{refineCount ? ` (${refineCount})` : ''}
            </button>
          ) : null}
          <p aria-live="polite" className="artist-listing__count">
            {shown === total ? count : `${shown} of ${total} pieces`}
          </p>
          <label className="artist-listing__sort">
            <span className="sr-only">Sort by</span>
            <select
              form={refine.length ? REFINE_FORM_ID : undefined}
              name="sort"
              onChange={(event) => {
                const value = event.currentTarget.value;
                update((params) => {
                  if (value === 'featured') params.delete('sort');
                  else params.set('sort', value);
                });
              }}
              value={pending.get('sort') ?? sort}
            >
              {ARTIST_SORTS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {shelves ? (
        shelves.map((shelf) => (
          <PlaceSection complete key={shelf.key} shelf={shelf} />
        ))
      ) : products.length ? (
        <div className="artist-grid">
          {products.map((product, index) => (
            <ClaraProductCard
              embedStyles={false}
              key={product.id}
              loading={index < 4 ? 'eager' : 'lazy'}
              product={product}
            />
          ))}
        </div>
      ) : (
        <div className="artist-listing__empty">
          <p>Nothing matches every choice.</p>
          <button className="text-link" onClick={clear} type="button">
            Clear all
          </button>
        </div>
      )}
    </div>
  );
}

const REFINE_FORM_ID = 'artist-refine-form';

const ARTIST_SHOP_QUERY = `#graphql
  query ArtistShop(
    $after: String
    $country: CountryCode
    $language: LanguageCode
    $query: String!
  ) @inContext(country: $country, language: $language) {
    products(first: 100, after: $after, query: $query) {
      nodes {
        ...ClaraProductCard
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
  ${PRODUCT_CARD_FRAGMENT}
` as const;
