import {
  canonicalSkyParams,
  isPainted,
  parseCanonicalSkyParams,
  parseSkyDetails,
  parseSkyMarks,
  SKY_DEFAULT_TIME,
  SKY_LAND_IDS,
  SKY_PEOPLE_IDS,
  SKY_TITLE_MAX,
  unprintableCharacters,
  validatePaintedParams,
  type PaintedParams,
  type SkyLand,
  type SkyMark,
  type SkyParams,
  type SkyPeople,
} from './params.ts';
import type {PlaceResult} from './places.server.ts';
import type {SkySizeKey} from './products.ts';

/**
 * A shareable link for a designed sky: the canonical sky query merged
 * into the current search so the chosen size and finish travel with it.
 */
export function buildSkyShareUrl(
  origin: string,
  path: string,
  params: SkyParams,
  currentSearch: string,
): string {
  const query = new URLSearchParams(currentSearch);
  for (const [key, value] of new URLSearchParams(canonicalSkyParams(params))) {
    query.set(key, value);
  }
  return `${origin}${path}?${query.toString()}`;
}

/** What the customer chooses besides the moment and the words. */
export type SkyPicture = {
  land: SkyLand;
  people: SkyPeople;
  /** Null: we look towards the brightest part of the sky for them. */
  facing: number | null;
  marks: SkyMark[];
};

export const DEFAULT_SKY_PICTURE: SkyPicture = {
  land: 'water',
  people: 'none',
  facing: null,
  marks: ['lines'],
};

export type SharedSky = SkyPicture &
  Pick<PaintedParams, 'date' | 'time' | 'lat' | 'lon' | 'tz' | 'place' | 'title'>;

/**
 * The sky carried by a share link, or null when the search has none. A link
 * to one of the round charts we no longer sell opens as a painting of the
 * same moment.
 */
export function parseSkySearch(search: string): SharedSky | null {
  const query = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  if (!query.has('date') || !query.has('lat') || !query.has('lon') || !query.has('tz')) {
    return null;
  }
  const result = parseCanonicalSkyParams(query.toString());
  if (!result.ok) return null;
  const {date, time, lat, lon, tz, place, title} = result.params;
  const moment = {date, time, lat, lon, tz, place, title};
  if (isPainted(result.params)) {
    const {land, people, facing, marks} = result.params;
    return {...moment, land, people, facing, marks};
  }
  return {
    ...moment,
    ...DEFAULT_SKY_PICTURE,
    marks: marksFromChart(result.params.details),
  };
}

/** The one detail of a round chart that a painting has as well. */
function marksFromChart(details: string[]): SkyMark[] {
  return details.includes('time') ? ['lines', 'time'] : ['lines'];
}

/** Window event an occasion card dispatches to prefill the configurator. */
export const SKY_PRESET_EVENT = 'cm:sky-preset';

export type SkyPreset = {
  title: string;
  time: string;
  land?: SkyLand;
  people?: SkyPeople;
};

/**
 * Validates an occasion preset before it touches the form: a printable
 * title within the title limit and a 24-hour local time, defaulting to
 * the evening sky when the preset carries no time.
 */
export function normaliseSkyPreset(input: unknown): SkyPreset | null {
  if (!input || typeof input !== 'object') return null;
  const candidate = input as Record<keyof SkyPreset, unknown>;
  if (typeof candidate.title !== 'string') return null;
  const title = candidate.title.trim();
  if (!title || title.length > SKY_TITLE_MAX) return null;
  if (unprintableCharacters(title).length > 0) return null;
  const time = candidate.time === undefined ? SKY_DEFAULT_TIME : candidate.time;
  if (typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    return null;
  }
  const land = SKY_LAND_IDS.find((id) => id === candidate.land);
  const people = SKY_PEOPLE_IDS.find((id) => id === candidate.people);
  return {title, time, ...(land ? {land} : {}), ...(people ? {people} : {})};
}
export const SKY_DRAFT_STORAGE_KEY = 'cm:your-sky:draft:v1';

export type SkyDraft = {
  place: PlaceResult | null;
  date: string;
  time: string;
  title: string;
} & SkyPicture;

export type SkyRequiredField = 'place' | 'date' | null;
export type SkyPreviewStatus = 'example' | 'updating' | 'ready' | 'error';

const FALLBACK_PLACE: PlaceResult = {
  name: 'Paris',
  country: 'France',
  countryCode: 'FR',
  lat: 48.8566,
  lon: 2.3522,
  tz: 'Europe/Paris',
  label: 'Paris, France',
};

export function nextSkyRequiredField(
  input: Pick<SkyDraft, 'place' | 'date'>,
): SkyRequiredField {
  if (!input.place) return 'place';
  if (!input.date) return 'date';
  return null;
}

export function nextSkyPlaceIndex(
  current: number,
  key: 'ArrowDown' | 'ArrowUp',
  count: number,
) {
  if (count <= 0) return -1;
  if (current < 0) return key === 'ArrowDown' ? 0 : count - 1;
  const delta = key === 'ArrowDown' ? 1 : -1;
  return (current + delta + count) % count;
}

export function serializeSkyDraft(draft: SkyDraft) {
  return JSON.stringify({v: 3, ...draft});
}

/** Drafts of a round chart (v1, v2) keep their moment and their words. */
export function parseSkyDraft(raw: string | null): SkyDraft | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    if (value.v !== 1 && value.v !== 2 && value.v !== 3) return null;
    const painted = value.v === 3;
    const land = (painted ? value.land : DEFAULT_SKY_PICTURE.land) as SkyLand;
    const people = (
      painted ? value.people : DEFAULT_SKY_PICTURE.people
    ) as SkyPeople;
    const facing = painted ? (value.facing ?? null) : null;
    const marks = painted
      ? parseSkyMarks(value.marks ?? [])
      : marksFromChart(parseSkyDetails(value.details ?? []) ?? []);
    if (!marks || (facing !== null && typeof facing !== 'number')) return null;
    const date = String(value.date ?? '');
    const time = String(value.time ?? SKY_DEFAULT_TIME);
    const title = String(value.title ?? '');
    if (title.length > SKY_TITLE_MAX) return null;
    const candidate = value.place as Partial<PlaceResult> | null | undefined;
    const place = candidate
      ? {
          name: String(candidate.name ?? ''),
          country: String(candidate.country ?? ''),
          countryCode: String(candidate.countryCode ?? ''),
          lat: Number(candidate.lat),
          lon: Number(candidate.lon),
          tz: String(candidate.tz ?? ''),
          label: String(candidate.label ?? ''),
        }
      : null;
    // A place restored from a share link carries no country code; the draft
    // must survive that, or the whole session draft is thrown away.
    if (
      place &&
      (!place.name ||
        place.name.length > 100 ||
        !place.country ||
        place.country.length > 100 ||
        !/^([A-Z]{2})?$/.test(place.countryCode))
    ) {
      return null;
    }
    // A title with an emoji keeps its message under the field; it must not
    // cost the buyer the date and the place as well.
    const titlePrintable = unprintableCharacters(title).length === 0;
    const validationPlace = place ?? FALLBACK_PLACE;
    const validation = validatePaintedParams({
      date: date || '2000-01-01',
      time,
      lat: validationPlace.lat,
      lon: validationPlace.lon,
      tz: validationPlace.tz,
      place: validationPlace.label,
      title: titlePrintable ? title : '',
      land,
      people,
      facing: facing ?? 0,
      marks,
    });
    if (!validation.ok) return null;
    return {
      place: place
        ? {
            ...place,
            lat: validation.params.lat,
            lon: validation.params.lon,
            tz: validation.params.tz,
            label: validation.params.place,
          }
        : null,
      date,
      time: validation.params.time,
      title: titlePrintable ? validation.params.title : title,
      land: validation.params.land,
      people: validation.params.people,
      facing: facing === null ? null : validation.params.facing,
      marks: validation.params.marks,
    };
  } catch {
    return null;
  }
}

/**
 * What the easel has to paint again. The words are set over the picture, so
 * typing a title never touches it; the land and the figures leave the sky
 * alone.
 */
export function skyPaintingKeys(p: PaintedParams, size: SkySizeKey) {
  const lines = p.marks.includes('lines') ? 'lines' : 'bare';
  const sky = [size, p.date, p.time, p.lat, p.lon, p.tz, p.facing, lines].join('|');
  return {sky, picture: [sky, p.land, p.people].join('|')};
}

export function getSkyPreviewStatus({
  failed,
  hasRequired,
  wanted,
  painted,
}: {
  failed: boolean;
  hasRequired: boolean;
  /** Picture key of the current input, or null when it isn't valid. */
  wanted: string | null;
  /** Picture key of what is finished on the easel. */
  painted: string | null;
}): SkyPreviewStatus {
  if (failed) return 'error';
  if (!hasRequired) return 'example';
  // Both fields are present but the parameters do not validate (a typed
  // year outside the supported range, say): nothing will ever render, so
  // say so instead of promising an update.
  if (!wanted) return 'error';
  return wanted === painted ? 'ready' : 'updating';
}
