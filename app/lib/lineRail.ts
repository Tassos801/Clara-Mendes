// Relative imports keep this module loadable by the plain-Node test runner.
import pastelPots from '../../data/pastel-plant-pots.json' with {type: 'json'};
import {releasedArtProductTypes} from './artProductCatalog.ts';
import {publicArtists} from './artistShops.ts';
import {BOOK_NOOKS_PATH, releasedBookNooks} from './bookNooks.ts';
import {
  isReleasedProductHandle,
  PERSONALISED_RELEASE_FLAGS,
  PRODUCT_RELEASE_FLAGS,
  SKY_PRODUCT_HANDLE,
} from './catalogFilters.ts';
import {christmasPicturesSeason, storeToday} from './christmasDelivery.ts';
import {YOUR_SKY_PAGE} from './featurePages.ts';
import {GIFTS_PATH} from './giftPage.ts';
import {TOUGH_CASE_HANDLE} from './toughCase.ts';

export type LineRailEntry = {
  key:
    | 'prints'
    | 'gifts'
    | 'blankets'
    | 'cushions'
    | 'mugs'
    | 'socks'
    | 'puzzles'
    | 'artists'
    | 'clothing'
    | 'book-nooks'
    | 'cases'
    | 'your-sky'
    | 'pots';
  label: string;
  href: string;
  image: {src: string; width: number; height: number};
  /** CSS object-position for the arched crop; centre when omitted. */
  objectPosition?: string;
};

export type LineRailGates = {
  /** Public artist shops; defaults to publicArtists().length. */
  artists?: number;
  /** Released nooks; defaults to releasedBookNooks().length. */
  bookNooks?: number;
  /** Product types of the art products on sale; defaults to releasedArtProductTypes(). */
  artProductTypes?: readonly string[];
  personalisedFlags?: Record<string, boolean>;
  productFlags?: Record<string, boolean>;
  /** The store date (YYYY-MM-DD) that picks the pictures; defaults to today. */
  today?: string;
};

type RailPicture = Pick<LineRailEntry, 'image' | 'objectPosition'>;
const square = (src: string): RailPicture => ({
  image: {src, width: 360, height: 360},
});

/**
 * Each line's rail picture, the rest of the year and at Christmas (1
 * November to 6 January, christmasPicturesSeason; the homepage loader picks
 * per request). Files in public/ are cached by
 * browsers for a year, so a changed picture always gets a new file name.
 * The year-round entries are the ones live before the Christmas pictures
 * (lineRail.ts at commit 183134e).
 */
const PICTURES: Record<
  LineRailEntry['key'],
  {year: RailPicture; christmas: RailPicture}
> = {
  prints: {
    year: {
      image: {src: '/images/line-rail/prints.jpg', width: 360, height: 450},
    },
    christmas: square('/images/line-rail/prints-christmas.jpg'),
  },
  // The gift edit's print shows Hiroshige's fireworks blanket (tied with a
  // bow at Christmas).
  gifts: {
    year: {
      image: {
        src: 'https://cdn.shopify.com/s/files/1/1027/6533/0766/files/cm-floating-world-fireworks-at-ryogoku-bridge-blanket.webp?v=1792155060&width=360',
        width: 360,
        height: 450,
      },
    },
    christmas: square('/images/line-rail/gifts-christmas.jpg'),
  },
  // Blankets, cushions and mugs: Van Gogh's wheat field, Morris's Strawberry
  // Thief and Van Gogh's Night Cafe. The rest of the year, the plain product
  // photos; at Christmas, the same products in the cosy scenes made for the
  // museum products (12 Nov 2026), cropped square.
  blankets: {
    year: square('/images/line-rail/blankets.jpg'),
    christmas: square('/images/line-rail/blankets-christmas.jpg'),
  },
  cushions: {
    year: square('/images/line-rail/cushions.jpg'),
    christmas: square('/images/line-rail/cushions-christmas.jpg'),
  },
  mugs: {
    year: square('/images/line-rail/mugs.jpg'),
    christmas: square('/images/line-rail/mugs-christmas.jpg'),
  },
  // Hokusai's Great Wave socks, worn: feet up on a footstool by an
  // armchair, cut square from the product's worn photo (10 Dec 2026; the
  // flat pair before). The room is cosy all year, so the Christmas file is
  // the same photo under its own name.
  socks: {
    year: square('/images/line-rail/socks-worn.jpg'),
    christmas: square('/images/line-rail/socks-worn-christmas.jpg'),
  },
  // Van Gogh's Irises as a jigsaw: loose pieces beside a finished corner,
  // cut from the puzzle's own close-up photo. Puzzles joined the rail on
  // 9 Dec 2026, after the Christmas scenes were made, so the Christmas
  // file is the same photo until a scene exists.
  puzzles: {
    year: square('/images/line-rail/puzzles.jpg'),
    christmas: square('/images/line-rail/puzzles-christmas.jpg'),
  },
  artists: {
    year: {
      image: {src: '/images/line-rail/artists.jpg', width: 450, height: 360},
    },
    christmas: square('/images/line-rail/artists-christmas.jpg'),
  },
  // The Counter-Diagonal heavyweight hoodie, worn, seen from behind with its
  // back print, in a warm room (10 Dec 2026; a garment laid flat before):
  // made in ChatGPT from the product's own back-view photo, cut square. The
  // room is cosy all year, so the Christmas file is the same photo under its
  // own name.
  clothing: {
    year: square('/images/line-rail/clothing-worn.jpg'),
    christmas: square('/images/line-rail/clothing-worn-christmas.jpg'),
  },
  'book-nooks': {
    year: {
      image: {src: '/images/line-rail/book-nooks.jpg', width: 360, height: 450},
    },
    christmas: square('/images/line-rail/book-nooks-christmas.jpg'),
  },
  cases: {
    year: {
      image: {src: '/images/line-rail/cases.jpg', width: 360, height: 551},
      objectPosition: '50% 40%',
    },
    christmas: square('/images/line-rail/cases-christmas.jpg'),
  },
  'your-sky': {
    year: {
      image: {src: '/images/line-rail/your-sky-painted.jpg', width: 360, height: 450},
    },
    christmas: square('/images/line-rail/your-sky-painted-christmas.jpg'),
  },
  // Anna Atkins's fern pot, one of the museum pots, all year and at
  // Christmas (11 Dec 2026), under two names.
  pots: {
    year: square('/images/line-rail/pots-atkins.jpg'),
    christmas: square('/images/line-rail/pots-atkins-christmas.jpg'),
  },
};

/** The Pastel Forms pots; the line shows once any one is released. */
const POT_HANDLES: readonly string[] = pastelPots.designs.map(
  (design) => design.handle,
);

/**
 * The released product lines, in rail order; an unreleased line never
 * appears. The homepage renders one print per entry under the hero, so the
 * gates match the primary navigation's (app/lib/navLinks.ts).
 */
export function lineRailEntries(gates: LineRailGates = {}): LineRailEntry[] {
  const artists = gates.artists ?? publicArtists().length;
  const bookNooks = gates.bookNooks ?? releasedBookNooks().length;
  const artProductTypes = gates.artProductTypes ?? releasedArtProductTypes();
  const personalisedFlags =
    gates.personalisedFlags ?? PERSONALISED_RELEASE_FLAGS;
  const productFlags = gates.productFlags ?? PRODUCT_RELEASE_FLAGS;

  const season =
    christmasPicturesSeason(gates.today ?? storeToday()) === 'open'
      ? 'christmas'
      : 'year';

  const lines: Array<[released: boolean, entry: Omit<LineRailEntry, 'image'>]> =
    [
      [
        true,
        {
          key: 'prints',
          label: 'Prints',
          href: '/collections/all?type=Art+Prints',
        },
      ],
      // The gift edit (/gifts): museum art on blankets, mugs and more.
      [
        true,
        {
          key: 'gifts',
          label: 'Gifts',
          href: GIFTS_PATH,
        },
      ],
      // Each opens the shop filtered to its product type, like Prints.
      [
        true,
        {
          key: 'blankets',
          label: 'Blankets',
          href: '/collections/all?type=Blankets',
        },
      ],
      [
        true,
        {
          key: 'cushions',
          label: 'Cushions',
          href: '/collections/all?type=Cushions',
        },
      ],
      [
        true,
        {
          key: 'mugs',
          label: 'Mugs',
          href: '/collections/all?type=Mugs',
        },
      ],
      [
        artProductTypes.includes('Socks'),
        {
          key: 'socks',
          label: 'Socks',
          href: '/collections/all?type=Socks',
        },
      ],
      [
        artProductTypes.includes('Jigsaw Puzzles'),
        {
          key: 'puzzles',
          label: 'Puzzles',
          href: '/collections/all?type=Jigsaw+Puzzles',
        },
      ],
      [
        artists > 0,
        {
          key: 'artists',
          label: 'Artists',
          href: '/artists',
        },
      ],
      [
        true,
        {
          key: 'clothing',
          label: 'Clothing',
          href: '/clothing',
        },
      ],
      [
        bookNooks > 0,
        {
          key: 'book-nooks',
          label: 'Book Nooks',
          href: BOOK_NOOKS_PATH,
        },
      ],
      [
        isReleasedProductHandle(TOUGH_CASE_HANDLE, productFlags),
        {
          key: 'cases',
          label: 'Cases',
          href: `/products/${TOUGH_CASE_HANDLE}`,
        },
      ],
      [
        Boolean(personalisedFlags[SKY_PRODUCT_HANDLE]),
        {
          key: 'your-sky',
          label: 'Your Sky',
          href: YOUR_SKY_PAGE.path,
        },
      ],
      [
        POT_HANDLES.some((handle) =>
          isReleasedProductHandle(handle, productFlags),
        ),
        {
          key: 'pots',
          label: 'Pots',
          href: '/pastel-forms',
        },
      ],
    ];

  return lines.flatMap(([released, entry]) =>
    released ? [{...entry, ...PICTURES[entry.key][season]}] : [],
  );
}

/** Resolve the same seasonal photos as Home without changing the shop's filter links. */
export function catalogPictures(today: string): Record<string, RailPicture> {
  const keys: Partial<Record<LineRailEntry['key'], string>> = {
    prints: 'Art Prints',
    blankets: 'Blankets',
    cushions: 'Cushions',
    mugs: 'Mugs',
    socks: 'Socks',
    puzzles: 'Jigsaw Puzzles',
    clothing: 'Clothing',
    'book-nooks': 'Book Nooks',
    cases: 'Phone Cases',
    pots: 'Plant Pots',
  };
  const photos: Record<string, RailPicture> = {
    'Framed Art': square('https://cdn.shopify.com/s/files/1/1027/6533/0766/files/cm-floating-world-kinryusan-temple-at-asakusa-framed-print.webp?v=1791895432&width=360&height=360&crop=center'),
    'Canvas Art': square('https://cdn.shopify.com/s/files/1/1027/6533/0766/files/cm-floating-world-sudden-shower-over-shin-ohashi-bridge-and-atake-canvas.webp?v=1791895457&width=360&height=360&crop=center'),
  };
  for (const {key, image, objectPosition} of lineRailEntries({today})) {
    const type = keys[key];
    if (type) photos[type] = {image, objectPosition};
  }
  return photos;
}
