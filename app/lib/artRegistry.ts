// Relative imports keep this module loadable by the plain-Node test runner
// and by scripts/museum.mjs, which cannot resolve the Vite "~" alias.
import artRegistry from '../../data/art-registry.json' with {type: 'json'};

/**
 * Artists and artworks behind the artist shops (docs/artist-shops/brief.md).
 * `data/art-registry.json` is the single source: stable ids are the
 * relationship keys, so a print-catalog entry points at an artwork id and the
 * artwork points at an artist id — never at a display name.
 *
 * Museum artworks are written by `npm run museum -- fetch` with the source
 * record, rights evidence and original-file checksum; people record the rights
 * and master reviews. Nothing here publishes anything: a product is visible
 * only through the existing release gate (printCatalog.ts), and an artist
 * page only lists those released products (artistShops.ts).
 */

export type ArtistKind = 'historical' | 'studio';

/** `display` keeps uncertainty ("ca. 1760") exactly as the source gives it. */
export type LifeDate = {display: string; year: number | null};

export type Approval = {approved: boolean; at?: string; by?: string};

export type Artist = {
  aliases: string[];
  /** Owner-reviewed name, dates, biography and note. Public pages need it. */
  approval: Approval;
  bio: string;
  bioSources: string[];
  born?: LifeDate;
  curatorNote: string;
  died?: LifeDate;
  id: string;
  kind: ArtistKind;
  /** Where the life dates come from (historical artists only). */
  lifeDatesSource?: string;
  name: string;
  nationality?: string;
  /** Artwork shown on the artists index; must belong to this artist. */
  representativeArtworkId?: string;
  slug: string;
  sortName: string;
  tags?: {country?: string; era?: string; movement?: string};
};

export type ReviewStatus = 'blocked' | 'cleared' | 'pending';

export type Review = {
  at?: string;
  by?: string;
  note?: string;
  status: ReviewStatus;
};

/**
 * Museums with an adapter in scripts/lib/museum-<key>.mjs: The Met, the Art
 * Institute of Chicago, the Cleveland Museum of Art, the J. Paul Getty
 * Museum, the Rijksmuseum, Yale University Art Gallery and the Minneapolis
 * Institute of Art.
 */
export type MuseumKey =
  | 'met'
  | 'aic'
  | 'cma'
  | 'getty'
  | 'rijks'
  | 'yale'
  | 'mia';

export type ArtworkSource = {
  apiUrl: string;
  accessionNumber?: string;
  /** Attribution exactly as the museum displays it, with any qualifier. */
  artistDisplayName: string;
  artistPrefix: string;
  /**
   * The credit the museum asks reproductions to carry. For the Met and
   * Cleveland it follows the institution's name; AIC's ("Artist. Title,
   * Date. The Art Institute of Chicago") names the institution itself.
   */
  creditLine: string;
  /** Committed raw API response, relative to the repository root. */
  evidenceFile: string;
  fetchedAt: string;
  /**
   * The museum's full-resolution size when its image server caps what it
   * serves (AIC: 3000 px on the long side). `original` is what was served.
   */
  fullResolution?: {height: number; width: number};
  imageUrl: string;
  institution: string;
  metadataSha256: string;
  museum: MuseumKey;
  objectId: string;
  objectUrl: string;
  rights: {
    designation: string;
    evidenceUrl: string;
    /** The museum's own object-level public-domain flag. */
    publicDomain: boolean;
  };
};

export type ArtworkOriginal = {
  bytes: number;
  contentType: string;
  fileName: string;
  height: number;
  sha256: string;
  width: number;
};

/**
 * Edge insets, in original pixels, removed before layout: an owner decision
 * that takes museum mount tabs and labels off the photograph. The artwork
 * itself is never cropped beyond the sheet edge.
 */
export type ArtworkTrim = {
  at: string;
  bottom: number;
  by: string;
  left: number;
  note?: string;
  right: number;
  top: number;
};

/** No inset may take more than this share of the original's side. */
export const MAX_TRIM_FRACTION = 0.05;

export type Artwork = {
  artistId: string;
  /** Source date text, never normalised into a false exact date. */
  date: string;
  dimensions?: string;
  id: string;
  medium: string;
  original?: ArtworkOriginal;
  reviews: {master: Review; rights: Review};
  series?: string;
  /** Customer-facing short title; `title` keeps the museum's full title. */
  shortTitle: string;
  source: ArtworkSource;
  title: string;
  trim?: ArtworkTrim;
};

export type ArtRegistry = {artists: Artist[]; artworks: Artwork[]};

export const ART_REGISTRY = artRegistry as unknown as ArtRegistry;

export const MUSEUMS: Record<
  MuseumKey,
  {
    /** The credit line already names the institution (see creditLine). */
    creditNamesInstitution?: boolean;
    institution: string;
    shortName: string;
    rightsDesignation: string;
  }
> = {
  met: {
    institution: 'The Metropolitan Museum of Art',
    shortName: 'The Met',
    rightsDesignation: 'Public domain: The Met Open Access (CC0)',
  },
  aic: {
    creditNamesInstitution: true,
    institution: 'The Art Institute of Chicago',
    shortName: 'Art Institute of Chicago',
    rightsDesignation:
      'Public domain: The Art Institute of Chicago Open Access (CC0)',
  },
  cma: {
    institution: 'The Cleveland Museum of Art',
    shortName: 'Cleveland Museum of Art',
    rightsDesignation:
      'Public domain: The Cleveland Museum of Art Open Access (CC0)',
  },
  getty: {
    // Its credit line is "The J. Paul Getty Museum, Los Angeles".
    creditNamesInstitution: true,
    institution: 'The J. Paul Getty Museum',
    shortName: 'Getty Museum',
    rightsDesignation: 'Public domain: Getty Open Content Program (CC0)',
  },
  rijks: {
    institution: 'Rijksmuseum',
    shortName: 'Rijksmuseum',
    rightsDesignation:
      'Public domain: Rijksmuseum open data (Public Domain Mark / CC0)',
  },
  yale: {
    institution: 'Yale University Art Gallery',
    shortName: 'Yale University Art Gallery',
    rightsDesignation: 'Public domain: Yale University Art Gallery open access',
  },
  mia: {
    institution: 'Minneapolis Institute of Art',
    shortName: 'Minneapolis Institute of Art',
    // Its image page: images of works marked Public Domain may be used,
    // also commercially, without asking. A mark, not a CC0 waiver.
    rightsDesignation:
      'Public domain: Minneapolis Institute of Art (Public Domain Mark)',
  },
};

/**
 * Ordinary EU term: life of the author plus 70 years, running to the end of
 * the calendar year (Directive 2006/116/EC, Articles 1 and 8). An artist who
 * died in `year - 71` or earlier clears this time screen in `year`. It is an
 * initial screen, not legal clearance.
 */
const MONTHS =
  'January|February|March|April|May|June|July|August|September|October|November|December';

/**
 * An artwork's date as the shop shows it. The registry keeps each museum's
 * own wording (scripts/museumSources.node-test.mjs pins it to the evidence),
 * so captions and artist pages tidy it here: one circa form ("c."), the
 * British day-month order, and no calendar-cycle prefix.
 * "ca. 1830–32" → "c. 1830–32", "c 1936" → "c. 1936",
 * "about 1673–1674" → "c. 1673–1674", "c. 1660 - c. 1679" → "c. 1660–1679",
 * "snake year 1857" → "1857", "January 18, 1911" → "18 January 1911",
 * "Early 20th century" → "early 20th century", "Early 1830s" → "early 1830s".
 */
export function displayArtworkDate(date: string): string;
export function displayArtworkDate(date: string | null | undefined): string | null;
export function displayArtworkDate(date: string | null | undefined) {
  if (!date) return date === '' ? '' : null;
  return date
    .trim()
    .replace(/^(?:about|ca\.?|c\.?|circa)\s*(?=\d)/i, 'c. ')
    // The Rijksmuseum repeats the circa: "c. 1660 - c. 1679".
    .replace(/^(c\. \d{4}) - c\. (\d{4})$/, '$1–$2')
    .replace(/^[a-z]+ year (?=\d{4}\b)/i, '')
    // A work dated by century ("Early 20th century") or by decade ("early
    // 1830s") reads on after the artist's name in a caption, so its first
    // word is lower case.
    .replace(
      /^(early|mid|late)(?= (?:\d{1,2}(?:st|nd|rd|th) century|\d{3}0s)$)/i,
      (word) => word.toLowerCase(),
    )
    .replace(new RegExp(`^(${MONTHS}) (\\d{1,2}), (\\d{4})$`), '$2 $1 $3')
    // A range whose end year has one digit ("1901–2", Cleveland's Mucha
    // plate) ends in two, as "1940–41" does: "1901–02".
    .replace(/(\d\d(\d)(\d))[–-](\d)$/, (range, start, tens, unit, end) =>
      end > unit ? `${start}–${tens}${end}` : range,
    );
}

export function lifePlusSeventyCutoff(year: number) {
  return year - 71;
}

export type RightsScreen = {pass: boolean; reasons: string[]};

/**
 * The automated part of the release rules (brief §5). Passing it only makes
 * an artwork eligible for the human rights review; it never clears one.
 */
export function screenArtworkRights(
  artwork: Artwork,
  artist: Artist | undefined,
  {year = new Date().getUTCFullYear()}: {year?: number} = {},
): RightsScreen {
  const reasons: string[] = [];
  const {source} = artwork;
  if (!source.rights.publicDomain)
    reasons.push('the museum does not flag this object as public domain');
  if (!source.rights.designation.trim() || !source.rights.evidenceUrl.trim())
    reasons.push('missing rights designation or evidence URL');
  if (!artist) {
    reasons.push(`unknown artist ${artwork.artistId}`);
  } else {
    if (artist.kind !== 'historical')
      reasons.push(`${artist.name} is not a historical artist`);
    const died = artist.died?.year;
    if (typeof died !== 'number')
      reasons.push(`${artist.name} has no evidenced death year`);
    else if (died > lifePlusSeventyCutoff(year))
      reasons.push(
        `${artist.name} died in ${died}; life + 70 clears only deaths in ${lifePlusSeventyCutoff(year)} or earlier in ${year}`,
      );
    if (!matchesArtistName(artist, source.artistDisplayName))
      reasons.push(
        `museum attribution "${source.artistDisplayName}" does not match ${artist.name}`,
      );
  }
  if (source.artistPrefix.trim())
    reasons.push(
      `qualified attribution "${source.artistPrefix.trim()}" stays outside automated release`,
    );
  if (!artwork.date.trim()) reasons.push('missing source date');
  if (!source.creditLine.trim()) reasons.push('missing credit line');
  if (!source.imageUrl.trim()) reasons.push('missing original image URL');
  if (!artwork.original?.sha256) reasons.push('original file not fetched');
  return {pass: reasons.length === 0, reasons};
}

/** Lower-case, accent-free form for name and search matching. */
export function foldName(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function artistNames(artist: Pick<Artist, 'aliases' | 'name'>) {
  return [artist.name, ...artist.aliases];
}

export function matchesArtistName(
  artist: Pick<Artist, 'aliases' | 'name'>,
  name: string,
) {
  const folded = foldName(name);
  return Boolean(folded) && artistNames(artist).some((n) => foldName(n) === folded);
}

export function lifeDatesLabel(artist: Pick<Artist, 'born' | 'died'>) {
  if (!artist.born?.display && !artist.died?.display) return '';
  return `${artist.born?.display ?? ''}–${artist.died?.display ?? ''}`;
}

/**
 * The institution and its credit: "The Metropolitan Museum of Art, H. O.
 * Havemeyer Collection, …", or AIC's own form, which names itself.
 */
export function sourceCredit(
  source: Pick<ArtworkSource, 'creditLine' | 'institution' | 'museum'>,
) {
  return MUSEUMS[source.museum].creditNamesInstitution
    ? source.creditLine
    : `${source.institution}, ${source.creditLine}`;
}

/** "Source: The Metropolitan Museum of Art, … Object 45434." */
export function artworkCreditLine(artwork: Pick<Artwork, 'source'>) {
  const {source} = artwork;
  return `Source: ${sourceCredit(source)}. ${MUSEUMS[source.museum].rightsDesignation}. Object ${source.objectId}.`;
}

export function findArtist(id: string, registry: ArtRegistry = ART_REGISTRY) {
  return registry.artists.find((artist) => artist.id === id);
}

export function findArtwork(id: string, registry: ArtRegistry = ART_REGISTRY) {
  return registry.artworks.find((artwork) => artwork.id === id);
}

export function artworkId(museum: MuseumKey, objectId: string | number) {
  return `${museum}-${objectId}`;
}

/** The pixels a print uses: the original less any recorded trim. */
export function masterSize({
  original,
  trim,
}: Pick<Artwork, 'original' | 'trim'>): {height: number; width: number} | null {
  if (!original) return null;
  if (!trim) return {height: original.height, width: original.width};
  return {
    height: original.height - trim.top - trim.bottom,
    width: original.width - trim.left - trim.right,
  };
}

export type Orientation = 'landscape' | 'portrait';

/** Paper orientation for a work; near-square works use portrait paper. */
export function orientationOf({
  height,
  width,
}: {
  height: number;
  width: number;
}): Orientation {
  return width > height * 1.02 ? 'landscape' : 'portrait';
}

function trimProblems(artwork: Artwork, at: string) {
  const {original, trim} = artwork;
  if (!trim) return [];
  if (!original) return [`${at}: trim without a fetched original`];
  const problems: string[] = [];
  if (!trim.by?.trim() || !trim.at?.trim())
    problems.push(`${at}: a trim records who decided it and when`);
  for (const [edge, side] of [
    ['top', original.height],
    ['bottom', original.height],
    ['left', original.width],
    ['right', original.width],
  ] as const) {
    const inset = trim[edge];
    if (!Number.isInteger(inset) || inset < 0)
      problems.push(`${at}: trim.${edge} must be a whole number of pixels`);
    else if (inset > side * MAX_TRIM_FRACTION)
      problems.push(
        `${at}: trim.${edge} ${inset}px is more than ${MAX_TRIM_FRACTION * 100}% of the original`,
      );
  }
  return problems;
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SHA256 = /^[a-f0-9]{64}$/;

/**
 * Everything that would make the registry unsafe to ship. Run by the test
 * suite and by every `museum` step.
 */
export function validateArtRegistry(
  registry: ArtRegistry = ART_REGISTRY,
): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  const slugs = new Set<string>();
  const names = new Map<string, string>();

  for (const artist of registry.artists) {
    const at = `artist ${artist.id || '(no id)'}`;
    if (!SLUG.test(artist.id ?? '')) problems.push(`${at}: id must be kebab-case`);
    if (!SLUG.test(artist.slug ?? ''))
      problems.push(`${at}: slug must be kebab-case`);
    if (ids.has(artist.id)) problems.push(`${at}: duplicate id`);
    ids.add(artist.id);
    if (slugs.has(artist.slug)) problems.push(`${at}: duplicate slug`);
    slugs.add(artist.slug);
    for (const field of ['name', 'sortName'] as const)
      if (!artist[field]?.trim()) problems.push(`${at}: missing ${field}`);
    if (!['historical', 'studio'].includes(artist.kind))
      problems.push(`${at}: kind must be historical or studio`);
    if (!Array.isArray(artist.aliases))
      problems.push(`${at}: aliases must be a list`);
    for (const name of artistNames(artist)) {
      const folded = foldName(name ?? '');
      const owner = names.get(folded);
      if (owner && owner !== artist.id)
        problems.push(`${at}: name or alias "${name}" also belongs to ${owner}`);
      names.set(folded, artist.id);
    }
    if (typeof artist.approval?.approved !== 'boolean')
      problems.push(`${at}: approval.approved must be true or false`);
    if (artist.approval?.approved) {
      if (!artist.approval.by?.trim() || !artist.approval.at?.trim())
        problems.push(`${at}: an approval records who approved it and when`);
      if (!artist.bio?.trim()) problems.push(`${at}: approved without a bio`);
      if (!artist.curatorNote?.trim())
        problems.push(`${at}: approved without a curator's note`);
    }
    if (artist.kind === 'historical') {
      if (typeof artist.died?.year !== 'number' || !artist.died.display?.trim())
        problems.push(`${at}: historical artists need an evidenced death year`);
      if (!artist.born?.display?.trim())
        problems.push(`${at}: historical artists need a birth date display`);
      if (!artist.lifeDatesSource?.trim())
        problems.push(`${at}: historical artists need a life-dates source`);
      if (artist.bio?.trim() && !artist.bioSources?.length)
        problems.push(`${at}: a historical biography needs sources`);
    }
  }

  const artworkIds = new Set<string>();
  for (const artwork of registry.artworks) {
    const at = `artwork ${artwork.id || '(no id)'}`;
    const artist = registry.artists.find((a) => a.id === artwork.artistId);
    if (!artist) problems.push(`${at}: unknown artist ${artwork.artistId}`);
    if (artworkIds.has(artwork.id)) problems.push(`${at}: duplicate id`);
    artworkIds.add(artwork.id);
    const source = artwork.source;
    if (!source || !(source.museum in MUSEUMS)) {
      problems.push(`${at}: unknown museum`);
      continue;
    }
    if (artwork.id !== artworkId(source.museum, source.objectId))
      problems.push(`${at}: id must be ${artworkId(source.museum, source.objectId)}`);
    for (const field of ['title', 'shortTitle', 'date', 'medium'] as const)
      if (!artwork[field]?.trim()) problems.push(`${at}: missing ${field}`);
    for (const field of [
      'apiUrl',
      'objectUrl',
      'imageUrl',
      'creditLine',
      'evidenceFile',
      'fetchedAt',
      'institution',
    ] as const)
      if (!source[field]?.trim()) problems.push(`${at}: missing source.${field}`);
    if (!SHA256.test(source.metadataSha256 ?? ''))
      problems.push(`${at}: source.metadataSha256 must be a sha256`);
    if (artwork.original) {
      if (!SHA256.test(artwork.original.sha256 ?? ''))
        problems.push(`${at}: original.sha256 must be a sha256`);
      if (
        !Number.isInteger(artwork.original.width) ||
        !Number.isInteger(artwork.original.height) ||
        artwork.original.width < 1 ||
        artwork.original.height < 1
      )
        problems.push(`${at}: original needs pixel dimensions`);
    }
    const full = source.fullResolution;
    if (
      full &&
      !(
        Number.isInteger(full.width) &&
        Number.isInteger(full.height) &&
        full.width > 0 &&
        full.height > 0
      )
    )
      problems.push(`${at}: source.fullResolution needs pixel dimensions`);
    for (const kind of ['rights', 'master'] as const) {
      const review = artwork.reviews?.[kind];
      if (!review || !['blocked', 'cleared', 'pending'].includes(review.status)) {
        problems.push(`${at}: ${kind} review status must be pending, cleared or blocked`);
        continue;
      }
      if (review.status !== 'pending' && (!review.by?.trim() || !review.at?.trim()))
        problems.push(`${at}: a ${kind} review records who decided it and when`);
    }
    // A cleared rights review must still pass the automated screen; the
    // screen year is the review year so a later year cannot un-clear it.
    if (artwork.reviews?.rights?.status === 'cleared') {
      const year = Number(artwork.reviews.rights.at?.slice(0, 4));
      const screen = screenArtworkRights(artwork, artist, {
        year: Number.isInteger(year) ? year : undefined,
      });
      if (!screen.pass)
        problems.push(`${at}: rights cleared but the screen fails: ${screen.reasons.join('; ')}`);
    }
    if (artwork.reviews?.master?.status === 'cleared' && !artwork.original)
      problems.push(`${at}: master cleared without a fetched original`);
    if (artwork.trim) problems.push(...trimProblems(artwork, at));
  }

  for (const artist of registry.artists) {
    if (!artist.representativeArtworkId) continue;
    const artwork = registry.artworks.find(
      (a) => a.id === artist.representativeArtworkId,
    );
    if (!artwork || artwork.artistId !== artist.id)
      problems.push(
        `artist ${artist.id}: representative artwork must be one of their artworks`,
      );
  }

  return problems;
}
