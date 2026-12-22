/**
 * Offline place search over the bundled GeoNames list (cities ≥ 15k people,
 * CC BY 4.0). Matches on the primary name rank above matches on native
 * alternate names ("Lisboa", "Wien", "Αθήνα"); ties break on population.
 * A country or US state after the name narrows the search ("Paris, France",
 * "Springfield, IL"), so the text the field itself shows finds its place.
 */
import placesJson from '../../data/sky/places.json' with {type: 'json'};

export type PlaceResult = {
  name: string;
  country: string;
  countryCode: string;
  lat: number;
  lon: number;
  tz: string;
  label: string;
  /** US rows only: the state, to tell the many Springfields apart. */
  region?: string;
};

type Row = [
  string,
  string,
  string,
  number,
  number,
  number,
  number,
  string[],
  string?,
];
const {tz: ZONES, data: ROWS} = placesJson as unknown as {
  tz: string[];
  data: Row[];
};
const regionNames = new Intl.DisplayNames(['en'], {type: 'region'});

export function normalizePlaceQuery(q: string) {
  return q
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    // Phones type curly apostrophes, and few people type the hyphens.
    .replace(/[‘’ʻʼ`´]/g, "'")
    .replace(/[\s\u2010-\u2015-]+/g, ' ')
    .trim();
}

type IndexEntry = {primary: string[]; alternates: string[]};

// Built once per isolate.
let index: IndexEntry[] | null = null;
function getIndex() {
  index ??= ROWS.map((r) => {
    const primary = [...new Set([r[0], r[1]].map(normalizePlaceQuery))];
    const alternates = [
      ...new Set((r[7] ?? []).map(normalizePlaceQuery)),
    ].filter((n) => !primary.includes(n));
    return {primary, alternates};
  });
  return index;
}

/**
 * Lower is better: 0 exact primary name, 1 exact alternate, 2 primary
 * prefix, 3 alternate prefix, 4 later word of the primary name, 5 later word
 * of an alternate, -1 no match. Exact native names win ("roma" → Rome, not
 * Roman; "wien" → Vienna, not Wiener Neustadt); ties break on population.
 */
function matchScore(entry: IndexEntry, q: string) {
  let best = -1;
  const take = (score: number) => {
    best = best < 0 ? score : Math.min(best, score);
  };
  const consider = (names: string[], exact: number, prefix: number, word: number) => {
    for (const n of names) {
      if (n === q) take(exact);
      else if (n.startsWith(q)) take(prefix);
      else if (n.includes(` ${q}`)) take(word);
    }
  };
  consider(entry.primary, 0, 2, 4);
  if (best === 0) return 0;
  consider(entry.alternates, 1, 3, 5);
  return best;
}

function countryName(code: string) {
  try {
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}

const US_STATES: Readonly<Record<string, string>> = {
  AK: 'Alaska',
  AL: 'Alabama',
  AR: 'Arkansas',
  AZ: 'Arizona',
  CA: 'California',
  CO: 'Colorado',
  CT: 'Connecticut',
  DC: 'District of Columbia',
  DE: 'Delaware',
  FL: 'Florida',
  GA: 'Georgia',
  HI: 'Hawaii',
  IA: 'Iowa',
  ID: 'Idaho',
  IL: 'Illinois',
  IN: 'Indiana',
  KS: 'Kansas',
  KY: 'Kentucky',
  LA: 'Louisiana',
  MA: 'Massachusetts',
  MD: 'Maryland',
  ME: 'Maine',
  MI: 'Michigan',
  MN: 'Minnesota',
  MO: 'Missouri',
  MS: 'Mississippi',
  MT: 'Montana',
  NC: 'North Carolina',
  ND: 'North Dakota',
  NE: 'Nebraska',
  NH: 'New Hampshire',
  NJ: 'New Jersey',
  NM: 'New Mexico',
  NV: 'Nevada',
  NY: 'New York',
  OH: 'Ohio',
  OK: 'Oklahoma',
  OR: 'Oregon',
  PA: 'Pennsylvania',
  RI: 'Rhode Island',
  SC: 'South Carolina',
  SD: 'South Dakota',
  TN: 'Tennessee',
  TX: 'Texas',
  UT: 'Utah',
  VA: 'Virginia',
  VT: 'Vermont',
  WA: 'Washington',
  WI: 'Wisconsin',
  WV: 'West Virginia',
  WY: 'Wyoming',
};

/** What people write for a country instead of its ISO name or code. */
const COUNTRY_ALIASES: Readonly<Record<string, string>> = {
  america: 'US',
  england: 'GB',
  holland: 'NL',
  'northern ireland': 'GB',
  scotland: 'GB',
  uae: 'AE',
  uk: 'GB',
  usa: 'US',
  wales: 'GB',
};

/** Whether `area` ("france", "fr", "uk", "il", "illi") names the row's area. */
function inArea(row: Row, area: string) {
  const code = row[2];
  if (area === code.toLowerCase() || COUNTRY_ALIASES[area] === code) return true;
  if (normalizePlaceQuery(countryName(code)).startsWith(area)) return true;
  const state = row[8];
  if (!state) return false;
  return (
    area === state.toLowerCase() ||
    (US_STATES[state] ?? '').toLowerCase().startsWith(area)
  );
}

type Hit = {score: number; i: number};

function findPlaces(q: string, area = ''): Hit[] {
  const idx = getIndex();
  const hits: Hit[] = [];
  if (q.length < 2) return hits;
  for (let i = 0; i < ROWS.length; i++) {
    const score = matchScore(idx[i], q);
    if (score >= 0 && (!area || inArea(ROWS[i], area))) hits.push({score, i});
  }
  return hits;
}

/** "d.c." → "dc", "ny usa" → "ny": an area as `inArea` compares it. */
function normalizeArea(text: string) {
  const area = text.replace(/\./g, '').replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
  return area.replace(/ (usa|us|united states)$/, '');
}

function hitsFor(q: string): Hit[] {
  const comma = q.indexOf(',');
  if (comma >= 0) {
    const name = q.slice(0, comma).trim();
    const area = normalizeArea(q.slice(comma + 1));
    // An area we cannot read ("Λευκωσία, Κύπρος") must not hide the place:
    // the list names each result's country.
    const narrowed = area ? findPlaces(name, area) : [];
    return narrowed.length ? narrowed : findPlaces(name);
  }
  const hits = findPlaces(q);
  if (hits.length) return hits;
  // No comma and nothing found: "Nicosia Cyprus", "Springfield Illinois".
  const words = q.split(' ');
  const longestArea = 3; // "District of Columbia"
  for (
    let cut = words.length - 1;
    cut > 0 && cut >= words.length - longestArea;
    cut--
  ) {
    const area = normalizeArea(words.slice(cut).join(' '));
    const narrowed =
      area.length > 1 ? findPlaces(words.slice(0, cut).join(' '), area) : [];
    if (narrowed.length) return narrowed;
  }
  return [];
}

export function searchPlaces(query: string, limit = 8): PlaceResult[] {
  const q = normalizePlaceQuery(query);
  if (q.length < 2 || q.length > 60) return [];
  const hits = hitsFor(q);
  // Rows are pre-sorted by population, so ordering by (score, row index)
  // keeps the biggest city first within each tier.
  hits.sort((a, b) => a.score - b.score || a.i - b.i);
  return hits.slice(0, limit).map(({i}) => {
    const r = ROWS[i];
    const country = countryName(r[2]);
    return {
      name: r[0],
      country,
      countryCode: r[2],
      lat: r[3],
      lon: r[4],
      tz: ZONES[r[5]],
      label: `${r[0]}, ${country}`,
      ...(r[8] && US_STATES[r[8]] ? {region: US_STATES[r[8]]} : {}),
    };
  });
}
