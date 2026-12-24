import type {CSSProperties} from 'react';
import {Link, useLoaderData} from 'react-router';
import type {Route} from './+types/artists._index';
import {InkArrow} from '~/components/InkMark';
import {PageHead} from '~/components/PageHead';
import {StructuredData} from '~/components/StructuredData';
import {
  artistFamilies,
  artistFamilyLabel,
  artistIndexEntry,
  artistProductsQuery,
  collectPages,
  publicArtists,
  type ArtistIndexWork,
  type ArtistProductFamily,
} from '~/lib/artistShops';
import {filterDemoProducts} from '~/lib/catalogFilters';
import {clothingCapsules} from '~/lib/clothing';
import {loadClothingProducts} from '~/lib/clothing.server';
import {CLOTHING_ARTISTS} from '~/lib/clothingArtists';
import {capsuleStoryData} from '~/lib/clothingEditorial';
import {formatMoney, type MoneyAmount} from '~/lib/money';
import {pageHeadPicture, pageHeadTile} from '~/lib/pageHeads';
import {deriveCardPricing} from '~/lib/productCardPricing';
import {breadcrumbSchema, buildSeoMeta} from '~/lib/seo';
import {STOREFRONT_ORIGIN} from '~/lib/storefrontBasics';
import styles from '~/styles/artists.css?url';

export const links: Route.LinksFunction = () => [
  {rel: 'stylesheet', href: styles},
];

const PAGE_URL = `${STOREFRONT_ORIGIN}/artists`;

export const meta: Route.MetaFunction = ({data}) => {
  const names = data?.artists.map((artist) => artist.shortName) ?? [];
  const clothing = data?.clothing.map((row) => row.name) ?? [];
  return buildSeoMeta({
    description: data
      ? `Shop by artist: ${listWords(names)}. Public-domain museum works printed to order as ${listWords(data.families.map(artistFamilyLabel)).toLowerCase()}.${
          clothing.length
            ? ` And clothing in our own designs, inspired by ${listWords(clothing)}.`
            : ''
        }`
      : 'The artists behind the museum works Clara Mendes prints.',
    image: data?.shareImage ?? undefined,
    // Name the artists while the list is short enough to read in a title.
    title:
      names.length && names.length <= 3
        ? `Artists: ${listWords(names)} | Clara Mendes`
        : 'Artists | Clara Mendes',
    url: PAGE_URL,
  });
};

/** The clothing rows, for the blue plane at the top. */
const CLOTHING_SECTION = 'artists-clothing';

/** The picture at the top: Van Gogh's irises, or the first artist's. */
const HEAD_ARTIST = '/artists/van-gogh';

/** Letter headings only help once the list is long enough to scan. */
const LETTER_GROUPS_FROM = 9;

/** Works hung beside each artist; narrow phones show two (artists.css). */
const WALL_WORKS = 3;

export async function loader({context}: Route.LoaderArgs) {
  const artists = publicArtists();
  if (!artists.length) throw new Response('Not found', {status: 404});

  // Shopify returns only Active products published to this channel; the
  // release gate then decides which of those may be listed.
  const query = artistProductsQuery(artists.flatMap((entry) => entry.products));
  const [nodes, clothingProducts] = await Promise.all([
    collectPages((after) =>
      context.storefront
        .query(ARTISTS_INDEX_QUERY, {variables: {after, query}})
        .then((page) => page.products),
    ),
    // The clothing lines' artists list while their capsule has a piece.
    loadClothingProducts(context.storefront).catch(() => []),
  ]);
  const live = new Map(
    filterDemoProducts(nodes).map((product) => [product.handle, product]),
  );

  const rows = artists.flatMap(({artist, products}) => {
    const listed = products.filter((product) => live.has(product.handle));
    if (!listed.length) return [];
    // "From" follows what this buyer can buy: availableForSale is per buyer
    // country, so a US buyer is not quoted the price of a card that doesn't
    // ship there. With nothing buyable the row still prices every work.
    const liveListed = listed.map((product) => live.get(product.handle)!);
    const buyable = liveListed.filter((product) => product.availableForSale);
    const prices = (buyable.length ? buyable : liveListed).map(
      (product) =>
        (buyable.length ? deriveCardPricing(product).price : null) ??
        product.priceRange.minVariantPrice,
    );
    const entry = artistIndexEntry(artist, listed);
    return [
      {
        ...entry,
        fromPrice: prices.reduce<MoneyAmount>(
          (lowest, price) =>
            Number(price.amount) < Number(lowest.amount) ? price : lowest,
          prices[0],
        ),
        leadImage:
          live.get(
            (
              listed.find(
                (product) =>
                  product.artworkId === artist.representativeArtworkId,
              ) ?? listed[0]
            ).handle,
          )?.featuredImage?.url ?? null,
        letter: artist.sortName.charAt(0).toUpperCase(),
      },
    ];
  });
  const clothing = CLOTHING_ARTISTS.flatMap((entry) => {
    const pieces = clothingProducts.filter((product) =>
      product.collections.nodes.some(
        (collection) => collection.handle === entry.capsule,
      ),
    );
    const capsule = clothingCapsules(pieces).find(
      (candidate) => candidate.handle === entry.capsule,
    );
    const prices = pieces.flatMap((product) => {
      const price = product.priceRange?.minVariantPrice;
      return price ? [price] : [];
    });
    if (!capsule || !prices.length) return [];
    return [
      {
        ...entry,
        line: capsule.title,
        path: `/collections/${entry.capsule}`,
        pieces: pieces.length,
        fromPrice: prices.reduce<MoneyAmount>(
          (lowest, price) =>
            Number(price.amount) < Number(lowest.amount) ? price : lowest,
          prices[0],
        ),
        image: capsuleStoryData(entry.capsule)?.looksImage ?? null,
      },
    ];
  });
  if (!rows.length && !clothing.length)
    throw new Response('Not found', {status: 404});

  return {
    artists: rows,
    clothing,
    families: artistFamilies(
      artists.flatMap(({products}) =>
        products.filter((product) => live.has(product.handle)),
      ),
    ),
    shareImage: rows[0]?.leadImage ?? null,
  };
}

export default function Artists() {
  const {artists, clothing} = useLoaderData<typeof loader>();
  const groups =
    artists.length >= LETTER_GROUPS_FROM
      ? [...new Set(artists.map((artist) => artist.letter))].map((letter) => ({
          letter,
          artists: artists.filter((artist) => artist.letter === letter),
        }))
      : [{letter: null, artists}];
  const lead =
    artists.find((artist) => artist.path === HEAD_ARTIST) ?? artists[0];
  const picture = lead ? pageHeadPicture(lead.path.split('/').at(-1)!) : null;
  const cheapest = artists.reduce<MoneyAmount | null>(
    (lowest, {fromPrice}) =>
      !lowest || Number(fromPrice.amount) < Number(lowest.amount)
        ? fromPrice
        : lowest,
    null,
  );

  return (
    <div className="artists-page">
      <StructuredData
        data={[
          breadcrumbSchema({
            items: [
              {name: 'Home', url: `${STOREFRONT_ORIGIN}/`},
              {name: 'Artists', url: PAGE_URL},
            ],
          }),
          {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: 'Artists',
            url: PAGE_URL,
            mainEntity: {
              '@type': 'ItemList',
              itemListElement: [
                ...artists.map((artist) => ({
                  name: artist.name,
                  url: `${STOREFRONT_ORIGIN}${artist.path}`,
                })),
                ...clothing.map((row) => ({
                  name: `${row.line}, clothing inspired by ${row.name}`,
                  url: `${STOREFRONT_ORIGIN}${row.path}`,
                })),
              ].map((item, index) => ({
                '@type': 'ListItem',
                position: index + 1,
                ...item,
              })),
            },
          },
        ]}
      />

      <PageHead
        name={<i>Artists</i>}
        picture={
          lead && picture
            ? {...picture, alt: `A detail of a work by ${lead.name}`}
            : null
        }
        pieces={{
          count: `${artists.length} ${artists.length === 1 ? 'artist' : 'artists'}`,
          from: cheapest ? formatMoney(cheapest) : null,
        }}
        story={
          clothing.length
            ? {label: 'Clothing inspired by', section: CLOTHING_SECTION}
            : {label: 'Everything we make', to: '/collections/all'}
        }
        trail={[{label: 'Home', to: '/'}, {label: 'Artists'}]}
      >
        <p>
          Museum works: public-domain works from museum open-access collections,
          printed to order. Pick an artist to see everything we make from their
          work and where each original is held.
          {clothing.length
            ? ' Clothing: our own designs, inspired by modern artists; never copies of their works.'
            : ''}
        </p>
      </PageHead>

      {clothing.length && artists.length ? (
        <h2 className="artists-group-title">Museum works</h2>
      ) : null}
      {groups.map((group, groupIndex) => {
        // Names sit under the letter and group headings when there are any.
        const Name = group.letter || clothing.length ? 'h3' : 'h2';
        return (
          <section
            className="artists-letter"
            key={group.letter ?? 'all'}
            aria-label={
              group.letter ? `Artists: ${group.letter}` : 'All artists'
            }
          >
            {group.letter ? <h2>{group.letter}</h2> : null}
            <ul className="artists-list">
              {group.artists.map((artist, index) => (
                <li className="artist-row" key={artist.path}>
                  <div className="artist-row__copy">
                    <Name className="artist-row__name">
                      {/* Stretched over the row, so the whole row opens the
                          shop while the link's name stays the artist's. */}
                      <Link
                        className="artist-row__link"
                        prefetch="intent"
                        to={artist.path}
                      >
                        {artist.name}
                      </Link>
                    </Name>
                    {artist.meta.length ? (
                      <p className="artist-row__meta">
                        {artist.meta.join(' · ')}
                      </p>
                    ) : null}
                    {artist.note ? (
                      <p className="artist-row__note">{artist.note}</p>
                    ) : null}
                    <p className="artist-row__offer">
                      <strong>
                        {artist.works.length}{' '}
                        {artist.works.length === 1 ? 'work' : 'works'}
                      </strong>
                      {' · '}from {formatMoney(artist.fromPrice)}
                    </p>
                    <p className="artist-row__families">
                      {familiesLine(artist.families)}
                    </p>
                    <span className="artist-row__cta" aria-hidden="true">
                      <span>Shop {artist.shortName}</span> <InkArrow />
                    </span>
                  </div>
                  <PhonePicture path={artist.path} />
                  <div
                    className="artist-row__wall"
                    style={wallStyle(artist.works.slice(0, WALL_WORKS))}
                  >
                    {artist.works
                      .slice(0, WALL_WORKS)
                      .map((work, workIndex) => (
                        <figure
                          className="artist-row__work"
                          key={work.src}
                          // Grow in proportion to the shape, so a row of mixed
                          // landscape and portrait sheets shares one height.
                          style={{flexGrow: work.width / work.height}}
                        >
                          <span data-ink-picture="">
                            <img
                              alt={`${work.title} by ${artist.name}`}
                              decoding="async"
                              height={work.height}
                              // Narrow phones hide the third work; lazy keeps it
                              // from loading there.
                              loading={
                                groupIndex === 0 && index === 0 && workIndex < 2
                                  ? 'eager'
                                  : 'lazy'
                              }
                              src={work.src}
                              style={{
                                aspectRatio: `${work.width} / ${work.height}`,
                              }}
                              width={work.width}
                            />
                          </span>
                          <figcaption>{work.title}</figcaption>
                        </figure>
                      ))}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {clothing.length ? (
        <section
          className="artists-clothing"
          id={CLOTHING_SECTION}
          aria-labelledby="artists-clothing-title"
        >
          <h2 className="artists-group-title" id="artists-clothing-title">
            Clothing <i>inspired by</i>
          </h2>
          <ul className="artists-list">
            {clothing.map((row) => (
              <li className="artist-row" key={row.capsule}>
                <div className="artist-row__copy">
                  <h3 className="artist-row__name">
                    <Link
                      className="artist-row__link"
                      prefetch="intent"
                      to={row.path}
                    >
                      {row.name}
                    </Link>
                  </h3>
                  <p className="artist-row__meta">{row.meta.join(' · ')}</p>
                  <p className="artist-row__note">{row.note}</p>
                  <p className="artist-row__offer">
                    <strong>
                      {row.pieces} {row.pieces === 1 ? 'piece' : 'pieces'}
                    </strong>
                    {' · '}from {formatMoney(row.fromPrice)}
                  </p>
                  <p className="artist-row__families">
                    Clothing inspired by {row.name}: the {row.line} line
                  </p>
                  <span className="artist-row__cta" aria-hidden="true">
                    <span>Shop {row.line}</span> <InkArrow />
                  </span>
                </div>
                {row.image ? (
                  <div
                    className="artist-row__wall"
                    style={wallStyle([
                      {
                        src: row.image.src,
                        width: row.image.width,
                        height: row.image.height,
                        title: row.line,
                      },
                    ])}
                  >
                    {/* A photograph of the line, not a work: no caption. */}
                    <figure
                      className="artist-row__work"
                      style={{flexGrow: row.image.width / row.image.height}}
                    >
                      <img
                        alt={row.image.alt}
                        decoding="async"
                        height={row.image.height}
                        loading="lazy"
                        src={row.image.src}
                        style={{
                          aspectRatio: `${row.image.width} / ${row.image.height}`,
                        }}
                        width={row.image.width}
                      />
                    </figure>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

/**
 * The wall's widest useful width, as shape ratios and gap counts for
 * artists.css: every work then stands at most --wall-max-height tall. The
 * "-2" values are for narrow phones, which show the first two works.
 */
/**
 * On a phone the row's picture is the detail that opens the artist's page,
 * filling its cell; the hung works take its place on wider screens
 * (artists.css). Lazy, so the one that is not shown is not loaded. Without a
 * cut of its own an artist keeps the first hung work.
 */
function PhonePicture({path}: {path: string}) {
  const src = pageHeadTile(path.split('/').at(-1)!);
  return src ? (
    <span className="artist-row__detail" data-ink-picture="">
      <img
        alt=""
        decoding="async"
        height={373}
        loading="lazy"
        src={src}
        width={560}
      />
    </span>
  ) : null;
}

function wallStyle(works: ArtistIndexWork[]) {
  const ratio = (count: number) =>
    works
      .slice(0, count)
      .reduce((sum, work) => sum + work.width / work.height, 0)
      .toFixed(3);
  return {
    '--wall-count-gaps': Math.max(works.length - 1, 0),
    '--wall-count-gaps-2': Math.max(Math.min(works.length, 2) - 1, 0),
    '--wall-ratio': ratio(works.length),
    '--wall-ratio-2': ratio(2),
  } as CSSProperties;
}

/** "Art prints, framed art and canvas art", as the artist shop names them. */
function familiesLine(families: ArtistProductFamily[]) {
  const sentence = listWords(families.map(artistFamilyLabel)).toLowerCase();
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

function listWords(words: readonly string[]) {
  if (words.length < 2) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}

const ARTISTS_INDEX_QUERY = `#graphql
  query ArtistsIndex(
    $after: String
    $country: CountryCode
    $language: LanguageCode
    $query: String!
  ) @inContext(country: $country, language: $language) {
    products(first: 100, after: $after, query: $query) {
      nodes {
        handle
        title
        vendor
        productType
        tags
        storefrontApproved: metafield(namespace: "custom", key: "storefront_approved") {
          type
          value
        }
        fulfillmentVerified: metafield(namespace: "custom", key: "fulfillment_verified") {
          type
          value
        }
        availableForSale
        featuredImage {
          url
        }
        priceRange {
          minVariantPrice {
            amount
            currencyCode
          }
        }
        # Released prices only, as the product cards price (productCardPricing).
        sizeVariants: variants(first: 10) {
          nodes {
            availableForSale
            price {
              amount
              currencyCode
            }
          }
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
` as const;
