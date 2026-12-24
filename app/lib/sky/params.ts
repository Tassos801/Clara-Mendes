/**
 * The personalisation a customer enters for their sky. These parameters
 * travel as cart line attributes, get signed server-side, and fully
 * determine the rendered artwork — the print file is regenerated from them.
 */
import {FONT_COVERAGE_RANGES} from './fontCoverage.ts';
import {compassWord} from './paint/view.ts';

export type SkyThemeId = 'linen' | 'midnight-garden' | 'quiet-form';
export const SKY_THEME_IDS: SkyThemeId[] = [
  'linen',
  'midnight-garden',
  'quiet-form',
];
export const SKY_THEME_LABELS: Record<SkyThemeId, string> = {
  linen: 'Linen',
  'midnight-garden': 'Midnight Garden',
  'quiet-form': 'Quiet Form',
};

export type SkyLayoutId = 'classic' | 'compass' | 'full' | 'minimal';
export const SKY_LAYOUT_IDS: SkyLayoutId[] = ['classic', 'compass', 'full', 'minimal'];
export const SKY_LAYOUT_LABELS: Record<SkyLayoutId, string> = {
  classic: 'Classic',
  compass: 'Compass',
  full: 'Full sky',
  minimal: 'Minimal',
};

/** Optional print details, in their canonical (signed) order. */
export type SkyDetail = 'names' | 'grid' | 'time';
// Signed order — never reorder; append new ids at the end.
export const SKY_DETAIL_IDS: SkyDetail[] = ['names', 'grid', 'time'];
export const SKY_DETAIL_LABELS: Record<SkyDetail, string> = {
  names: 'Constellation names',
  grid: 'Grid',
  time: 'Time',
};

/**
 * Choices from a list or a comma string, deduplicated and sorted into
 * canonical order. `''`, `'none'` and missing mean no details; an unknown
 * entry makes the whole value invalid (null).
 */
export const parseSkyDetails = (value: unknown) =>
  parseChoices(value, SKY_DETAIL_IDS);
export const parseSkyMarks = (value: unknown) =>
  parseChoices(value, SKY_MARK_IDS);

function parseChoices<T extends string>(value: unknown, ids: T[]): T[] | null {
  if (value == null) return [];
  let items: string[];
  if (Array.isArray(value)) {
    items = value.map(String);
  } else {
    const text = String(value).trim();
    if (text === '' || text === 'none') return [];
    items = text.split(',');
  }
  const chosen = new Set<string>();
  for (const raw of items) {
    const item = raw.trim();
    if (!item) continue;
    if (!(ids as string[]).includes(item)) return null;
    chosen.add(item);
  }
  return ids.filter((id) => chosen.has(id));
}

/** What lies under a painted sky. */
export type SkyLand = 'water' | 'hills';
export const SKY_LAND_IDS: SkyLand[] = ['water', 'hills'];
export const SKY_LAND_LABELS: Record<SkyLand, string> = {
  water: 'Over water',
  hills: 'Over hills',
};

/** Who stands in the picture, seen from behind. */
export type SkyPeople = 'none' | 'one' | 'two' | 'family';
export const SKY_PEOPLE_IDS: SkyPeople[] = ['none', 'one', 'two', 'family'];
export const SKY_PEOPLE_LABELS: Record<SkyPeople, string> = {
  none: 'Nobody',
  one: 'One person',
  two: 'Two people',
  family: 'A family',
};

/** Optional marks on a painted sky, in their canonical (signed) order. */
export type SkyMark = 'lines' | 'time';
// Signed order — never reorder; append new ids at the end.
export const SKY_MARK_IDS: SkyMark[] = ['lines', 'time'];
export const SKY_MARK_LABELS: Record<SkyMark, string> = {
  lines: 'Constellations',
  time: 'Time',
};

/** What every version shares: a place, a minute and the words under it. */
type SkyMoment = {
  /** YYYY-MM-DD, local calendar date at the place. */
  date: string;
  /** HH:MM, local wall-clock time at the place. */
  time: string;
  /** Degrees, 4 dp. */
  lat: number;
  /** Degrees, 4 dp. */
  lon: number;
  /** IANA zone id, e.g. Europe/Paris. */
  tz: string;
  /** Display label, e.g. "Paris, France". */
  place: string;
  /** Customer title line, may be empty. */
  title: string;
};

/**
 * A round star chart: v1 (no layout/details in the signed form) and v2. No
 * longer sold since the painted sky, but orders, carts and print links made
 * before it still verify and print.
 */
export type ChartParams = SkyMoment & {
  v: 1 | 2;
  theme: SkyThemeId;
  /** Always 'classic' for v1. */
  layout: SkyLayoutId;
  /** Canonical order; always empty for v1. */
  details: SkyDetail[];
};

/** The painted sky, v3: the only version the page makes. */
export type PaintedParams = SkyMoment & {
  v: 3;
  land: SkyLand;
  /** Compass bearing they look towards, whole degrees 0–359. */
  facing: number;
  people: SkyPeople;
  /** Canonical order. */
  marks: SkyMark[];
};

export type SkyParams = ChartParams | PaintedParams;

export const isPainted = (p: SkyParams): p is PaintedParams => p.v === 3;

export type SkyParamsInput = Partial<
  Record<
    keyof Omit<ChartParams, 'v'> | keyof Omit<PaintedParams, 'v'>,
    unknown
  >
> & {v?: unknown};

export type SkyValidation<P extends SkyParams = SkyParams> =
  | {ok: true; params: P}
  | {ok: false; error: string};

export const SKY_TITLE_MAX = 40;
export const SKY_PLACE_MAX = 80;
export const SKY_MIN_YEAR = 1900;
export const SKY_MAX_YEAR = 2100;
export const SKY_DEFAULT_TIME = '22:00';

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
// eslint-disable-next-line no-control-regex
const CONTROL_RE = /[\u0000-\u001f\u007f-\u009f]/g;

const round4 = (n: number) => Math.round(n * 1e4) / 1e4;

export function isValidTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat('en-US', {timeZone: tz});
    return true;
  } catch {
    return false;
  }
}

function isPrintableCodePoint(cp: number) {
  let lo = 0;
  let hi = FONT_COVERAGE_RANGES.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const [start, end] = FONT_COVERAGE_RANGES[mid];
    if (cp < start) hi = mid - 1;
    else if (cp > end) lo = mid + 1;
    else return true;
  }
  return false;
}

/**
 * Characters the print font cannot set (emoji, CJK, Arabic, …). The preview
 * and the PDF share this rule, so nothing is silently dropped on paper.
 */
export function unprintableCharacters(text: string) {
  const bad: string[] = [];
  for (const ch of text) {
    if (ch === ' ') continue;
    const cp = ch.codePointAt(0) ?? 0;
    if (!isPrintableCodePoint(cp) && !bad.includes(ch)) bad.push(ch);
  }
  return bad;
}

export function sanitizeText(value: unknown) {
  return String(value ?? '')
    .replace(CONTROL_RE, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function validateSkyParams(input: SkyParamsInput): SkyValidation {
  const versionText =
    input.v == null || input.v === '' ? '2' : String(input.v);
  if (!['1', '2', '3'].includes(versionText)) {
    return {ok: false, error: 'Unsupported personalisation version.'};
  }
  const v = Number(versionText) as 1 | 2 | 3;
  const date = String(input.date ?? '');
  const match = date.match(DATE_RE);
  if (!match) return {ok: false, error: 'Choose a date.'};
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    year < SKY_MIN_YEAR ||
    year > SKY_MAX_YEAR ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return {
      ok: false,
      error: `Choose a date between ${SKY_MIN_YEAR} and ${SKY_MAX_YEAR}.`,
    };
  }

  const time =
    input.time == null || input.time === ''
      ? SKY_DEFAULT_TIME
      : String(input.time);
  if (!TIME_RE.test(time)) {
    return {ok: false, error: 'Choose a time such as 22:00.'};
  }

  const lat = parseCoordinate(input.lat);
  const lon = parseCoordinate(input.lon);
  if (
    lat === null ||
    lon === null ||
    Math.abs(lat) > 90 ||
    Math.abs(lon) > 180
  ) {
    return {ok: false, error: 'Choose a place from the list.'};
  }

  const tz = String(input.tz ?? '');
  if (!tz || tz.length > 64 || !isValidTimeZone(tz)) {
    return {ok: false, error: 'Choose a place from the list.'};
  }

  const place = sanitizeText(input.place);
  if (
    !place ||
    place.length > SKY_PLACE_MAX ||
    unprintableCharacters(place).length > 0
  ) {
    return {ok: false, error: 'Choose a place from the list.'};
  }

  const title = sanitizeText(input.title);
  if (title.length > SKY_TITLE_MAX) {
    return {
      ok: false,
      error: `Keep the title to ${SKY_TITLE_MAX} characters.`,
    };
  }
  const unprintable = unprintableCharacters(title);
  if (unprintable.length > 0) {
    return {
      ok: false,
      error: `“${unprintable[0]}” can’t be printed — please use letters, numbers and punctuation.`,
    };
  }

  const moment: SkyMoment = {
    date,
    time,
    lat: round4(lat),
    lon: round4(lon),
    tz,
    place,
    title,
  };

  if (v === 3) {
    const land = String(input.land ?? '') as SkyLand;
    if (!SKY_LAND_IDS.includes(land)) {
      return {ok: false, error: 'Choose water or hills.'};
    }
    const facing = parseCoordinate(input.facing);
    if (
      facing === null ||
      !Number.isInteger(facing) ||
      facing < 0 ||
      facing > 359
    ) {
      return {ok: false, error: 'Choose which way to look.'};
    }
    const people = String(input.people ?? '') as SkyPeople;
    if (!SKY_PEOPLE_IDS.includes(people)) {
      return {ok: false, error: 'Choose who is in the picture.'};
    }
    const marks = parseSkyMarks(input.marks);
    if (!marks) return {ok: false, error: 'Unknown print detail.'};
    return {ok: true, params: {v, ...moment, land, facing, people, marks}};
  }

  const theme = String(input.theme ?? 'linen') as SkyThemeId;
  if (!SKY_THEME_IDS.includes(theme)) {
    return {ok: false, error: 'Unknown style.'};
  }

  let layout: SkyLayoutId = 'classic';
  let details: SkyDetail[] = [];
  if (v === 2) {
    const layoutText = String(input.layout ?? '').trim();
    const layoutInput = (layoutText === '' ? 'classic' : layoutText) as SkyLayoutId;
    if (!SKY_LAYOUT_IDS.includes(layoutInput)) {
      return {ok: false, error: 'Unknown layout.'};
    }
    layout = layoutInput;
    const parsedDetails = parseSkyDetails(input.details);
    if (!parsedDetails) return {ok: false, error: 'Unknown print detail.'};
    details = parsedDetails;
  }

  return {
    ok: true,
    params: {v, ...moment, theme, layout, details},
  };
}

/** The painted sky for whatever the customer has filled in so far. */
export function validatePaintedParams(
  input: Omit<SkyParamsInput, 'v'>,
): SkyValidation<PaintedParams> {
  const result = validateSkyParams({...input, v: 3});
  if (!result.ok) return result;
  return isPainted(result.params)
    ? {ok: true, params: result.params}
    : {ok: false, error: 'Unsupported personalisation version.'};
}

/**
 * Fixed key order; this exact string is what gets signed. v1 keeps its
 * original nine keys byte for byte, so signatures and print tokens made
 * before v2 still verify.
 */
export function canonicalSkyParams(p: SkyParams) {
  const base = [
    `v=${p.v}`,
    `date=${p.date}`,
    `time=${p.time}`,
    `lat=${p.lat}`,
    `lon=${p.lon}`,
    `tz=${encodeURIComponent(p.tz)}`,
    `place=${encodeURIComponent(p.place)}`,
    `title=${encodeURIComponent(p.title)}`,
  ];
  if (p.v === 3) {
    const marks = SKY_MARK_IDS.filter((m) => p.marks.includes(m));
    return [
      ...base,
      `land=${p.land}`,
      `facing=${p.facing}`,
      `people=${p.people}`,
      `marks=${marks.length ? marks.join(',') : 'none'}`,
    ].join('&');
  }
  base.push(`theme=${p.theme}`);
  if (p.v === 1) return base.join('&');
  // Re-sort into canonical order even if an in-memory object was built with
  // details out of order — a signed string can never come out unprintable.
  const sortedDetails = SKY_DETAIL_IDS.filter((d) => p.details.includes(d));
  return [
    ...base,
    `layout=${p.layout}`,
    `details=${sortedDetails.length ? sortedDetails.join(',') : 'none'}`,
  ].join('&');
}

export function parseCanonicalSkyParams(canonical: string): SkyValidation {
  const entries = new URLSearchParams(canonical);
  return validateSkyParams({
    v: entries.get('v'),
    date: entries.get('date'),
    time: entries.get('time'),
    lat: entries.get('lat'),
    lon: entries.get('lon'),
    tz: entries.get('tz'),
    place: entries.get('place'),
    title: entries.get('title') ?? '',
    theme: entries.get('theme'),
    layout: entries.get('layout'),
    details: entries.get('details'),
    land: entries.get('land'),
    facing: entries.get('facing'),
    people: entries.get('people'),
    marks: entries.get('marks'),
  });
}

export type CartAttribute = {key: string; value: string};

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function formatSkyDate(p: Pick<SkyMoment, 'date' | 'time'>) {
  const [y, m, d] = p.date.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}, ${p.time}`;
}

export function formatCoordinates(lat: number, lon: number) {
  const f = (n: number, pos: string, neg: string) =>
    `${Math.abs(n).toFixed(4)}° ${n >= 0 ? pos : neg}`;
  return `${f(lat, 'N', 'S')}, ${f(lon, 'E', 'W')}`;
}

/**
 * Cart line attributes. Keys starting with `_` are hidden by Shopify in the
 * cart, checkout and notifications; visible attributes are what the customer
 * sees confirmed.
 */
export function toCartAttributes(p: SkyParams, sig?: string): CartAttribute[] {
  const attrs = isPainted(p) ? paintedAttributes(p) : chartAttributes(p);
  if (sig) attrs.push({key: '_sig', value: sig});
  return attrs;
}

function paintedAttributes(p: PaintedParams): CartAttribute[] {
  const marks = p.marks.length ? p.marks.join(',') : 'none';
  return [
    ...(p.title ? [{key: 'Title', value: p.title}] : []),
    {key: 'Place', value: p.place},
    {key: 'Date', value: formatSkyDate(p)},
    {
      key: 'Picture',
      value: `${SKY_LAND_LABELS[p.land]}, looking ${compassWord(p.facing)}`,
    },
    {key: 'Figures', value: SKY_PEOPLE_LABELS[p.people]},
    {key: '_v', value: '3'},
    {key: '_date', value: p.date},
    {key: '_time', value: p.time},
    {key: '_lat', value: String(p.lat)},
    {key: '_lon', value: String(p.lon)},
    {key: '_tz', value: p.tz},
    {key: '_land', value: p.land},
    {key: '_facing', value: String(p.facing)},
    {key: '_people', value: p.people},
    {key: '_marks', value: marks},
  ];
}

function chartAttributes(p: ChartParams): CartAttribute[] {
  return [
    ...(p.title ? [{key: 'Title', value: p.title}] : []),
    {key: 'Style', value: SKY_THEME_LABELS[p.theme]},
    ...(p.v === 2 ? [{key: 'Layout', value: SKY_LAYOUT_LABELS[p.layout]}] : []),
    ...(p.v === 2 && p.details.length
      ? [
          {
            key: 'Details',
            value: p.details.map((d) => SKY_DETAIL_LABELS[d]).join(' · '),
          },
        ]
      : []),
    {key: 'Place', value: p.place},
    {key: 'Date', value: formatSkyDate(p)},
    {key: '_v', value: String(p.v)},
    {key: '_date', value: p.date},
    {key: '_time', value: p.time},
    {key: '_lat', value: String(p.lat)},
    {key: '_lon', value: String(p.lon)},
    {key: '_tz', value: p.tz},
    {key: '_theme', value: p.theme},
    ...(p.v === 2
      ? [
          {key: '_layout', value: p.layout},
          {key: '_details', value: p.details.length ? p.details.join(',') : 'none'},
        ]
      : []),
  ];
}

export type CartAttributesDecode =
  | {ok: true; params: SkyParams; sig: string | null}
  | {ok: false; error: string};

export function fromCartAttributes(
  attrs:
    | ReadonlyArray<{key: string; value?: string | null}>
    | null
    | undefined,
): CartAttributesDecode {
  const map = new Map((attrs ?? []).map((a) => [a.key, a.value ?? '']));
  const version = map.get('_v');
  if (!version || !['1', '2', '3'].includes(version) || map.has('_kind')) {
    return {ok: false, error: 'Not a sky line.'};
  }
  const result = validateSkyParams({
    v: version,
    layout: map.get('_layout'),
    details: map.get('_details'),
    date: map.get('_date'),
    time: map.get('_time'),
    lat: map.get('_lat'),
    lon: map.get('_lon'),
    tz: map.get('_tz'),
    place: map.get('Place'),
    title: map.get('Title') ?? '',
    theme: map.get('_theme'),
    land: map.get('_land'),
    facing: map.get('_facing'),
    people: map.get('_people'),
    marks: map.get('_marks'),
  });
  if (!result.ok) return result;
  return {ok: true, params: result.params, sig: map.get('_sig') ?? null};
}

export function isSkyCartLine(
  attrs: ReadonlyArray<{key: string}> | null | undefined,
) {
  // `_v` alone marks a sky line; other personalised products (the birth
  // poster) also carry `_v` but add a `_kind` discriminator, so its
  // absence is part of the sky contract.
  return Boolean(
    attrs?.some((a) => a.key === '_v') &&
      !attrs?.some((a) => a.key === '_kind'),
  );
}

/**
 * A finite coordinate from a number or a plain decimal string. `Number('')`
 * and `Number(null)` are 0, which would silently place a blank or missing
 * attribute at 0°, 0° in the Gulf of Guinea instead of rejecting it.
 */
export function parseCoordinate(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!/^-?[0-9]+([.][0-9]+)?$/.test(text)) return null;
  return Number(text);
}
