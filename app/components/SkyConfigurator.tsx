import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {SkyPainting, SkyPaintingThumb} from '~/components/SkyPainting';
import {SkyTimeSlider} from '~/components/SkyTimeSlider';
import {SkyTurnSlider} from '~/components/SkyTurnSlider';
import type {SkyPositions} from '~/lib/sky/astro';
import {loadSkyCatalog, type SkyCatalog} from '~/lib/sky/catalog';
import {
  buildSkyShareUrl,
  DEFAULT_SKY_PICTURE,
  getSkyPreviewStatus,
  nextSkyPlaceIndex,
  nextSkyRequiredField,
  normaliseSkyPreset,
  parseSkyDraft,
  parseSkySearch,
  serializeSkyDraft,
  SKY_DRAFT_STORAGE_KEY,
  SKY_PRESET_EVENT,
  skyPaintingKeys,
  type SkyPicture,
  type SkyPreviewStatus,
  type SkyRequiredField,
} from '~/lib/sky/configuratorState';
import {keepCartPicture} from '~/lib/sky/paint/cartPicture';
import {composePainting, positionsFor} from '~/lib/sky/paint/composition';
import {describePainting} from '~/lib/sky/paint/describe';
import {bestFacing, SUN_VISIBLE_ALTITUDE} from '~/lib/sky/paint/view';
import {
  formatSkyDate,
  parseSkyMarks,
  SKY_DEFAULT_TIME,
  SKY_LAND_IDS,
  SKY_LAND_LABELS,
  SKY_MARK_IDS,
  SKY_MARK_LABELS,
  SKY_MAX_YEAR,
  SKY_MIN_YEAR,
  SKY_PEOPLE_IDS,
  SKY_PEOPLE_LABELS,
  SKY_TITLE_MAX,
  unprintableCharacters,
  validatePaintedParams,
  type PaintedParams,
  type SkyMark,
} from '~/lib/sky/params';
import type {PlaceResult} from '~/lib/sky/places.server';
import {NO_PLACES_MESSAGE, placeDetails} from '~/lib/sky/placeDetails';
import {SKY_SIZES, type SkyFinish, type SkySizeKey} from '~/lib/sky/products';
import {minutesToTime, timeToMinutes} from '~/lib/sky/timeSlider';
import {skyTimeline} from '~/lib/sky/twilight';
import {useReducedMotion} from '~/lib/useReducedMotion';

/**
 * What stands on the easel before they begin. The picture is a file
 * (scripts/generate-your-sky-images.mjs), so the page needs no star
 * catalogue until someone comes near the studio.
 */
const EXAMPLE = {
  date: '2019-06-14',
  time: '22:40',
  title: 'The night we met',
  facing: 170,
  people: 'two' as const,
  image: '/images/your-sky/example.w1016.jpg',
  label:
    'An example: the painted sky over Paris on 14 June 2019, with the Moon low over the water and two people watching it',
};

const EXAMPLE_PLACE: PlaceResult = {
  name: 'Paris',
  country: 'France',
  countryCode: 'FR',
  lat: 48.8566,
  lon: 2.3522,
  tz: 'Europe/Paris',
  label: 'Paris, France',
};

const MARK_HINTS: Record<SkyMark, string> = {
  lines: 'Fine lines that join the stars into their constellations',
  time: 'Adds the hour to the line under the title',
};

/** An empty sage wall from the story page; the print is placed on it to scale. */
const WALL_ROOM_SRC = '/images/backdrops/our-story-light.w2560.jpg';

const PREVIEW_LABELS: Record<SkyPreviewStatus, string> = {
  example: 'Example',
  updating: 'Painting',
  ready: 'Ready to print',
  error: 'Preview unavailable',
};

function useDebounced<T>(value: T, ms: number) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timeout = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(timeout);
  }, [value, ms]);
  return debounced;
}

function formatLatLon(place: PlaceResult) {
  const lat = `${Math.abs(place.lat).toFixed(4)}° ${place.lat >= 0 ? 'N' : 'S'}`;
  const lon = `${Math.abs(place.lon).toFixed(4)}° ${place.lon >= 0 ? 'E' : 'W'}`;
  return `${lat}, ${lon} · ${place.tz.replace(/_/g, ' ')}`;
}

export type SkyConfiguratorStatus = {
  nextRequired: SkyRequiredField;
  params: PaintedParams | null;
  preview: SkyPreviewStatus;
};

/**
 * Builds one exact artwork state from customer input. The PDP only receives
 * purchasable params after the current input and the rendered preview share
 * the same canonical key.
 */
// With site data blocked the sessionStorage getter itself throws
// (SecurityError), and setItem can throw on quota; the draft is a nicety, so
// neither may take the page down.
function readSessionDraft() {
  try {
    return window.sessionStorage.getItem(SKY_DRAFT_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** The share link this tab already opened, so its later edits win over it. */
const APPLIED_LINK_KEY = 'cm:your-sky:link';

function linkAlreadyApplied(link: string) {
  try {
    if (window.sessionStorage.getItem(APPLIED_LINK_KEY) === link) return true;
    window.sessionStorage.setItem(APPLIED_LINK_KEY, link);
  } catch {
    // Without storage there is no draft to prefer either.
  }
  return false;
}

function writeSessionDraft(value: string | null) {
  try {
    if (value === null) window.sessionStorage.removeItem(SKY_DRAFT_STORAGE_KEY);
    else window.sessionStorage.setItem(SKY_DRAFT_STORAGE_KEY, value);
  } catch {
    // Drafts simply do not persist in this browser.
  }
}

export function SkyConfigurator({
  finish,
  size,
  onStatus,
}: {
  finish: SkyFinish;
  size: SkySizeKey;
  onStatus: (status: SkyConfiguratorStatus) => void;
}) {
  const [catalog, setCatalog] = useState<SkyCatalog | null>(null);
  const [catalogFailed, setCatalogFailed] = useState(false);
  const [placeQuery, setPlaceQuery] = useState('');
  const [placeResults, setPlaceResults] = useState<PlaceResult[]>([]);
  const [placesOpen, setPlacesOpen] = useState(false);
  const [placesStatus, setPlacesStatus] = useState<
    'idle' | 'loading' | 'ready' | 'empty' | 'error'
  >('idle');
  const [activePlaceIndex, setActivePlaceIndex] = useState(-1);
  const [place, setPlace] = useState<PlaceResult | null>(null);
  const [date, setDate] = useState('');
  const [time, setTime] = useState(SKY_DEFAULT_TIME);
  const linkOpenedRef = useRef<boolean | null>(null);
  const [typedTitle, setTitle] = useState('');
  // Pasted text can hold "é" as two characters, which would print apart.
  const title = typedTitle.normalize('NFC');
  const [picture, setPicture] = useState<SkyPicture>(DEFAULT_SKY_PICTURE);
  const {land, people, facing: chosenFacing, marks} = picture;
  const [slidingTime, setSlidingTime] = useState(false);
  const [turning, setTurning] = useState(false);
  const moving = slidingTime || turning;
  const reducedMotion = useReducedMotion();
  const [touched, setTouched] = useState(false);
  const [placeBlurred, setPlaceBlurred] = useState(false);
  const [dateBlurred, setDateBlurred] = useState(false);
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [placesAttempt, setPlacesAttempt] = useState(0);
  const [restored, setRestored] = useState(false);
  const [compactPreview, setCompactPreview] = useState(false);
  const [view, setView] = useState<'print' | 'wall'>('print');
  const [copied, setCopied] = useState(false);
  const [near, setNear] = useState(false);
  const [painted, setPainted] = useState<{
    picture: string;
    canvas: HTMLCanvasElement;
  } | null>(null);
  const previewRef = useRef<HTMLElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const placesRequestRef = useRef(0);
  const listId = 'sky-place-results';
  const placeStatusId = 'sky-place-status';

  // The star catalogue is only fetched by someone who comes to the studio.
  useEffect(() => {
    const preview = previewRef.current;
    if (!preview || near) return;
    const observer = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && setNear(true),
      {rootMargin: '900px 0px'},
    );
    observer.observe(preview);
    return () => observer.disconnect();
  }, [near]);

  const wantsCatalog = near || touched;
  useEffect(() => {
    if (!wantsCatalog) return;
    let alive = true;
    setCatalog(null);
    setCatalogFailed(false);
    loadSkyCatalog()
      .then((loaded) => {
        if (alive) setCatalog(loaded);
      })
      .catch((error) => {
        console.error('Sky catalogue failed to load', error);
        if (alive) setCatalogFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [catalogAttempt, wantsCatalog]);

  useEffect(() => {
    const shared = parseSkySearch(window.location.search);
    const restoredDraft = parseSkyDraft(readSessionDraft());
    // A refresh, or Back from the cart, must keep what was changed since the
    // link was opened.
    // Asked once per visit: asking also marks the link as opened.
    linkOpenedRef.current ??= shared
      ? linkAlreadyApplied(window.location.search)
      : false;
    if (shared && !(linkOpenedRef.current && restoredDraft)) {
      const [name, ...rest] = shared.place.split(',');
      setPlace({
        name: name.trim(),
        country: rest.join(',').trim(),
        countryCode: '',
        lat: shared.lat,
        lon: shared.lon,
        tz: shared.tz,
        label: shared.place,
      });
      setPlaceQuery(shared.place);
      setDate(shared.date);
      setTime(shared.time);
      setTitle(shared.title);
      setPicture({
        land: shared.land,
        people: shared.people,
        facing: shared.facing,
        marks: shared.marks,
      });
      setTouched(true);
      setRestored(true);
      return;
    }
    if (restoredDraft) {
      setPlace(restoredDraft.place);
      setPlaceQuery(restoredDraft.place?.label ?? '');
      setDate(restoredDraft.date);
      setTime(restoredDraft.time);
      setTitle(restoredDraft.title);
      setPicture({
        land: restoredDraft.land,
        people: restoredDraft.people,
        facing: restoredDraft.facing,
        marks: restoredDraft.marks,
      });
      setTouched(
        Boolean(
          restoredDraft.place || restoredDraft.date || restoredDraft.title,
        ),
      );
    }
    setRestored(true);
  }, []);

  useEffect(() => {
    if (!restored) return;
    if (
      !place &&
      !date &&
      !title &&
      time === SKY_DEFAULT_TIME &&
      picture === DEFAULT_SKY_PICTURE
    ) {
      writeSessionDraft(null);
    } else {
      writeSessionDraft(
        serializeSkyDraft({place, date, time, title, ...picture}),
      );
    }
  }, [date, picture, place, restored, time, title]);

  useEffect(() => {
    function applyPreset(event: Event) {
      const preset = normaliseSkyPreset((event as CustomEvent).detail);
      if (!preset) return;
      setTitle(preset.title);
      setTime(preset.time);
      setPicture((current) => ({
        ...current,
        land: preset.land ?? current.land,
        people: preset.people ?? current.people,
        facing: null,
      }));
      setTouched(true);
      window.setTimeout(() => {
        document.getElementById('sky-place')?.focus({preventScroll: true});
      }, 350);
    }
    window.addEventListener(SKY_PRESET_EVENT, applyPreset);
    return () => window.removeEventListener(SKY_PRESET_EVENT, applyPreset);
  }, []);

  // On narrow screens the full preview scrolls away like any other block.
  // Once it has left the viewport, a fixed strip (thumbnail, status and a
  // way back) stands in for it until the buying panel has scrolled past.
  // Nothing in the flow ever changes size, so the browser never has to
  // re-anchor the scroll position — which is what made the old collapsing
  // preview flicker and jump on phones.
  useEffect(() => {
    const preview = previewRef.current;
    if (!preview) return;
    const narrow = window.matchMedia('(max-width: 767px)');
    let timer = 0;
    const measure = () => {
      timer = 0;
      if (!narrow.matches) {
        setCompactPreview(false);
        return;
      }
      const headerHeight =
        parseFloat(
          getComputedStyle(document.documentElement).getPropertyValue(
            '--header-height',
          ),
        ) || 60;
      const stage =
        preview.closest('.product-detail-layout') ?? preview.parentElement;
      const previewGone =
        preview.getBoundingClientRect().bottom <= headerHeight;
      const stageInView = stage
        ? stage.getBoundingClientRect().bottom > headerHeight + 160
        : true;
      setCompactPreview(previewGone && stageInView);
    };
    // One measurement per frame while scrolling, with a short timer as the
    // fallback for throttled or hidden documents. The strip is a fixed
    // overlay, so flipping it never changes layout or feeds back into scroll.
    let raf = 0;
    const run = () => {
      if (raf) window.cancelAnimationFrame(raf);
      if (timer) window.clearTimeout(timer);
      raf = 0;
      timer = 0;
      measure();
    };
    const schedule = () => {
      if (raf || timer) return;
      raf = window.requestAnimationFrame(run);
      timer = window.setTimeout(run, 80);
    };
    measure();
    window.addEventListener('scroll', schedule, {passive: true});
    window.addEventListener('resize', schedule);
    narrow.addEventListener('change', schedule);
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      if (timer) window.clearTimeout(timer);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      narrow.removeEventListener('change', schedule);
    };
  }, []);

  const debouncedQuery = useDebounced(placeQuery, 200);
  // Mirrors the live input so the search effect can tell a fresh keystroke
  // from the moment right after a pick, when the debounced query still
  // holds what was typed but the field already shows the chosen label.
  const placeQueryRef = useRef(placeQuery);
  useEffect(() => {
    placeQueryRef.current = placeQuery;
  }, [placeQuery]);
  const selectedLabel = place?.label ?? null;
  useEffect(() => {
    abortRef.current?.abort();
    const requestId = ++placesRequestRef.current;
    const query = debouncedQuery.trim();
    if (
      query.length < 2 ||
      selectedLabel === debouncedQuery ||
      (selectedLabel !== null && placeQueryRef.current === selectedLabel)
    ) {
      setPlaceResults([]);
      setPlacesStatus('idle');
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setPlacesStatus('loading');
    fetch(`/api/places?q=${encodeURIComponent(query)}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`Place search failed: ${response.status}`);
        }
        return response.json() as Promise<{results: PlaceResult[]}>;
      })
      .then(({results}) => {
        if (requestId !== placesRequestRef.current) return;
        setPlaceResults(results);
        setActivePlaceIndex(-1);
        setPlacesOpen(true);
        setPlacesStatus(results.length > 0 ? 'ready' : 'empty');
      })
      .catch((error: unknown) => {
        if (
          controller.signal.aborted ||
          requestId !== placesRequestRef.current
        ) {
          return;
        }
        console.error('Place search failed', error);
        setPlaceResults([]);
        setPlacesStatus('error');
        setPlacesOpen(true);
      });
    return () => controller.abort();
  }, [debouncedQuery, placesAttempt, selectedLabel]);

  function selectPlace(result: PlaceResult) {
    // A search still in flight must not reopen the list over the pick.
    abortRef.current?.abort();
    placesRequestRef.current += 1;
    setPlace(result);
    setPlaceQuery(result.label);
    setPlaceResults([]);
    setPlacesOpen(false);
    setPlacesStatus('idle');
    setActivePlaceIndex(-1);
    setPlaceBlurred(false);
    setTouched(true);
  }

  function clearPlace() {
    abortRef.current?.abort();
    placesRequestRef.current += 1;
    setPlace(null);
    setPlaceQuery('');
    setPlaceResults([]);
    setPlacesOpen(false);
    setPlacesStatus('idle');
    setActivePlaceIndex(-1);
    setPlaceBlurred(false);
  }

  function resetConfigurator() {
    abortRef.current?.abort();
    placesRequestRef.current += 1;
    setPlace(null);
    setPlaceQuery('');
    setPlaceResults([]);
    setPlacesOpen(false);
    setPlacesStatus('idle');
    setActivePlaceIndex(-1);
    setDate('');
    setTime(SKY_DEFAULT_TIME);
    setTitle('');
    setPicture(DEFAULT_SKY_PICTURE);
    setTouched(false);
    setPlaceBlurred(false);
    setDateBlurred(false);
    writeSessionDraft(null);
  }

  function handlePlaceKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!placesOpen || placeResults.length === 0) {
      if (event.key === 'Escape') setPlacesOpen(false);
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 'ArrowDown' : 'ArrowUp';
      setActivePlaceIndex((current) =>
        nextSkyPlaceIndex(current, direction, placeResults.length),
      );
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      setActivePlaceIndex(event.key === 'Home' ? 0 : placeResults.length - 1);
    } else if (event.key === 'Enter' && activePlaceIndex >= 0) {
      event.preventDefault();
      selectPlace(placeResults[activePlaceIndex]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setPlacesOpen(false);
      setActivePlaceIndex(-1);
    }
  }

  // Until they touch something the easel shows the example as a file.
  const pristine = !touched && !place && !date && picture === DEFAULT_SKY_PICTURE;
  const example = pristine && time === SKY_DEFAULT_TIME;
  const shownPlace = place ?? EXAMPLE_PLACE;
  const shownDate = date || EXAMPLE.date;
  const shownTime = example ? EXAMPLE.time : time || SKY_DEFAULT_TIME;
  const {lat, lon, tz} = shownPlace;

  // The moment, without its words: what the easel has to know.
  const moment = useMemo(() => {
    const result = validatePaintedParams({
      date: shownDate,
      time: shownTime,
      lat,
      lon,
      tz,
      place: 'here',
      land: 'water',
      people: 'none',
      facing: 0,
    });
    return result.ok ? result.params : null;
  }, [lat, lon, shownDate, shownTime, tz]);
  const positions = useMemo<SkyPositions | null>(() => {
    if (!catalog || !moment) return null;
    try {
      return positionsFor(moment, catalog);
    } catch (error) {
      console.error('Sky positions failed', error);
      return null;
    }
  }, [catalog, moment]);

  // Unless they turned, we look for them: anew for another place or date,
  // and only when the view has clearly become worse for another hour.
  const [automatic, setAutomatic] = useState<{
    facing: number;
    moment: PaintedParams | null;
  }>({facing: EXAMPLE.facing, moment: null});
  useEffect(() => {
    if (!positions || !moment || slidingTime) return;
    setAutomatic((before) => {
      if (before.moment === moment) return before;
      const same =
        before.moment?.date === moment.date &&
        before.moment.lat === moment.lat &&
        before.moment.lon === moment.lon;
      return {
        facing: bestFacing(positions, same ? before.facing : null),
        moment,
      };
    });
  }, [moment, positions, slidingTime]);
  const facing = example ? EXAMPLE.facing : (chosenFacing ?? automatic.facing);
  const settled =
    chosenFacing !== null || slidingTime || automatic.moment === moment;

  const paintingParams = useMemo<PaintedParams | null>(
    () =>
      moment && {
        ...moment,
        land,
        people: example ? EXAMPLE.people : people,
        facing,
        marks,
      },
    [example, facing, land, marks, moment, people],
  );
  const keys = useMemo(
    () => paintingParams && skyPaintingKeys(paintingParams, size),
    [paintingParams, size],
  );
  const painting = useMemo(() => {
    if (!catalog || !positions || !paintingParams) return null;
    try {
      return composePainting({params: paintingParams, size, catalog, positions});
    } catch (error) {
      console.error('Sky painting failed', error);
      return null;
    }
  }, [catalog, paintingParams, positions, size]);
  const failed = Boolean(catalog && moment && !painting);

  // The same sheet with the words on it, as they type them.
  const sheetParams = useMemo<PaintedParams>(() => {
    const words = {
      place: shownPlace.label,
      title: touched ? title : EXAMPLE.title,
    };
    return {
      v: 3,
      date: shownDate,
      time: shownTime,
      lat,
      lon,
      tz,
      land,
      people,
      facing,
      marks,
      ...words,
    };
  }, [
    facing,
    land,
    lat,
    lon,
    marks,
    people,
    shownDate,
    shownPlace.label,
    shownTime,
    title,
    touched,
    tz,
  ]);
  const timeline = useMemo(() => {
    try {
      return skyTimeline({
        date: shownDate,
        lat,
        lon,
        tz,
      });
    } catch {
      return null;
    }
  }, [lat, lon, shownDate, tz]);
  const onSlide = useCallback(
    (minutes: number) => setTime(minutesToTime(minutes)),
    [],
  );
  const choose = useCallback((change: Partial<SkyPicture>) => {
    setPicture((current) => ({...current, ...change}));
    setTouched(true);
  }, []);
  function toggleMark(id: SkyMark, on: boolean) {
    choose({
      marks:
        parseSkyMarks(on ? [...marks, id] : marks.filter((m) => m !== id)) ?? [],
    });
  }
  const onPainted = useCallback(
    (key: string, canvas: HTMLCanvasElement) =>
      setPainted({picture: key, canvas}),
    [],
  );
  const turnedFrom = useRef<number | null>(null);
  function turn(degrees: number, going: boolean) {
    turnedFrom.current ??= facing;
    const next = Math.round(turnedFrom.current + degrees);
    choose({facing: ((next % 360) + 360) % 360});
    setTurning(going);
    if (!going) turnedFrom.current = null;
  }

  const purchasable = useMemo(
    () =>
      place && date
        ? validatePaintedParams({
            date,
            time,
            lat: place.lat,
            lon: place.lon,
            tz: place.tz,
            place: place.label,
            title,
            land,
            people,
            facing,
            marks,
          })
        : null,
    [date, facing, land, marks, people, place, time, title],
  );
  const purchasableParams = purchasable?.ok ? purchasable.params : null;
  const nextRequired = nextSkyRequiredField({place, date});
  const preview = getSkyPreviewStatus({
    failed: catalogFailed || failed,
    hasRequired: nextRequired === null,
    wanted: purchasableParams && ((settled && keys?.picture) || 'pending'),
    painted: painted?.picture ?? null,
  });

  const badTitleCharacter = unprintableCharacters(title)[0] ?? null;
  const placeError =
    placeBlurred && !place ? 'Choose a place from the list.' : null;
  // A complete but invalid pair (for example a typed year outside the
  // supported range) can never render; say why under the field instead of
  // leaving the preview on "Painting".
  const dateError =
    dateBlurred && !date
      ? 'Choose a date.'
      : purchasable && !purchasable.ok && !badTitleCharacter
        ? purchasable.error
        : null;
  const titleError = badTitleCharacter
    ? `“${badTitleCharacter}” can’t be printed — please use letters, numbers and punctuation.`
    : null;
  const readyParams =
    preview === 'ready' && !titleError ? purchasableParams : null;
  function copyShareLink() {
    if (!readyParams) return;
    const url = buildSkyShareUrl(
      window.location.origin,
      window.location.pathname,
      readyParams,
      window.location.search,
    );
    const done = () => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    };
    const fallback = () => window.prompt('Copy this link to your sky', url);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(fallback);
    } else {
      fallback();
    }
  }

  // What is painted here is what the cart will show beside its line.
  const sheet = painted?.canvas ?? null;
  useEffect(() => {
    if (readyParams && painting && sheet) {
      keepCartPicture(readyParams, painting, sheet);
    }
  }, [painting, readyParams, sheet]);

  const status = useMemo<SkyConfiguratorStatus>(
    () => ({nextRequired, params: readyParams, preview}),
    [nextRequired, preview, readyParams],
  );

  useEffect(() => {
    onStatus(status);
  }, [onStatus, status]);

  return (
    <div className="sky-configurator">
      {/* On a phone the picture is painted right under these fields; on a wide
          screen the layout sets it at the left (app.css). */}
      <form
        aria-label="Personalise your sky"
        className="sky-form"
        onSubmit={(event) => event.preventDefault()}
      >
        <p className="sky-stage-heading">
          <span>1</span> Personalise
        </p>

        <div className="sky-field">
          <div className="sky-field-meta">
            <label htmlFor="sky-place">Place</label>
            {place || placeQuery ? (
              <button
                className="sky-inline-action"
                onClick={clearPlace}
                type="button"
              >
                Clear
              </button>
            ) : null}
          </div>
          <input
            aria-activedescendant={
              placesOpen && activePlaceIndex >= 0
                ? `sky-place-option-${activePlaceIndex}`
                : undefined
            }
            aria-autocomplete="list"
            aria-controls={listId}
            aria-describedby={
              placeError ? `${placeStatusId} sky-place-error` : placeStatusId
            }
            aria-expanded={placesOpen && placeResults.length > 0}
            aria-invalid={Boolean(placeError)}
            autoCapitalize="words"
            autoComplete="off"
            autoCorrect="off"
            enterKeyHint="search"
            id="sky-place"
            spellCheck={false}
            onBlur={() => {
              window.setTimeout(() => setPlacesOpen(false), 150);
              setPlaceBlurred(true);
            }}
            onChange={(event) => {
              setPlaceQuery(event.target.value);
              setPlace(null);
              setPlaceBlurred(false);
              setTouched(true);
            }}
            onFocus={() => {
              if (placeResults.length > 0) setPlacesOpen(true);
            }}
            onKeyDown={handlePlaceKeyDown}
            placeholder="City or town"
            role="combobox"
            type="text"
            value={placeQuery}
          />
          {placesOpen && placeResults.length > 0 ? (
            <ul className="sky-place-results" id={listId} role="listbox">
              {placeResults.map((result, index) => (
                <li
                  aria-selected={activePlaceIndex === index}
                  className={activePlaceIndex === index ? 'is-active' : ''}
                  id={`sky-place-option-${index}`}
                  key={`${result.name}-${result.lat}-${result.lon}`}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    selectPlace(result);
                  }}
                  role="option"
                >
                  <span>{result.name}</span>
                  <small>{placeDetails(placeResults)[index]}</small>
                </li>
              ))}
            </ul>
          ) : null}
          <div
            aria-live="polite"
            className="sky-place-status"
            id={placeStatusId}
            role="status"
          >
            <span>
              {placesStatus === 'loading'
                ? 'Searching places…'
                : placesStatus === 'ready'
                  ? `${placeResults.length} place${placeResults.length === 1 ? '' : 's'} found`
                  : placesStatus === 'empty'
                    ? NO_PLACES_MESSAGE
                    : placesStatus === 'error'
                      ? 'Place search is unavailable.'
                      : place
                        ? formatLatLon(place)
                        : ''}
            </span>
            {placesStatus === 'error' ? (
              <button
                className="sky-inline-action"
                onClick={() => setPlacesAttempt((attempt) => attempt + 1)}
                type="button"
              >
                Try again
              </button>
            ) : null}
          </div>
          {placeError ? (
            <p className="sky-field-error" id="sky-place-error" role="alert">
              {placeError}
            </p>
          ) : null}
        </div>

        <div className="sky-field-row">
          <div className="sky-field">
            <label htmlFor="sky-date">Date</label>
            <input
              aria-describedby={dateError ? 'sky-date-error' : undefined}
              aria-invalid={Boolean(dateError)}
              id="sky-date"
              max={`${SKY_MAX_YEAR}-12-31`}
              min={`${SKY_MIN_YEAR}-01-01`}
              onBlur={() => setDateBlurred(true)}
              onChange={(event) => {
                setDate(event.target.value);
                setDateBlurred(false);
                setTouched(true);
              }}
              type="date"
              value={date}
            />
            {dateError ? (
              <p className="sky-field-error" id="sky-date-error" role="alert">
                {dateError}
              </p>
            ) : null}
          </div>
          <div className="sky-field">
            <label htmlFor="sky-time">
              Time <em>(local)</em>
            </label>
            <input
              id="sky-time"
              onChange={(event) =>
                setTime(event.target.value || SKY_DEFAULT_TIME)
              }
              type="time"
              value={time}
            />
          </div>
        </div>

        <div className="sky-field">
          <div className="sky-field-meta">
            <label htmlFor="sky-title">Title (optional)</label>
            <span className="sky-character-count">
              {title.length}/{SKY_TITLE_MAX}
            </span>
          </div>
          <input
            aria-describedby={titleError ? 'sky-title-error' : undefined}
            aria-invalid={Boolean(titleError)}
            autoCapitalize="sentences"
            enterKeyHint="done"
            id="sky-title"
            maxLength={SKY_TITLE_MAX}
            onChange={(event) => {
              setTitle(event.target.value);
              setTouched(true);
            }}
            placeholder={EXAMPLE.title}
            type="text"
            value={title}
          />
          {titleError ? (
            <p className="sky-field-error" id="sky-title-error" role="alert">
              {titleError}
            </p>
          ) : null}
        </div>

        <div className="sky-form-footer">
          <p className="sky-form-note">
            By day the brightest stars are painted too, where they stood.
          </p>
          {placeQuery || date || title || time !== SKY_DEFAULT_TIME ? (
            <button
              className="sky-reset-button"
              onClick={resetConfigurator}
              type="button"
            >
              Reset
            </button>
          ) : null}
        </div>
      </form>

      <section
        aria-label="Your Sky artwork preview"
        className="sky-preview"
        ref={previewRef}
        id="sky-preview"
        tabIndex={-1}
      >
        <div className="sky-preview-toolbar">
          <span
            aria-live="polite"
            className={`sky-preview-status is-${preview}`}
          >
            {PREVIEW_LABELS[preview]}
          </span>
          <div
            aria-label="Preview view"
            className="sky-view-toggle"
            role="group"
          >
            <button
              aria-pressed={view === 'print'}
              onClick={() => setView('print')}
              type="button"
            >
              Print
            </button>
            <button
              aria-pressed={view === 'wall'}
              onClick={() => setView('wall')}
              type="button"
            >
              On the wall
            </button>
          </div>
          {catalogFailed ? (
            <button
              className="sky-inline-action"
              onClick={() => setCatalogAttempt((attempt) => attempt + 1)}
              type="button"
            >
              Try again
            </button>
          ) : null}
        </div>
        {/* One canvas for both views: hanging it on the wall is only CSS. */}
        <div
          className={
            view === 'wall'
              ? `sky-wall sky-wall--${size} sky-wall--${finish}`
              : `sky-preview-frame sky-preview-frame--${finish}`
          }
        >
          {view === 'wall' ? (
            <img
              alt=""
              className="sky-wall-room"
              decoding="async"
              height={1714}
              key="room"
              src={WALL_ROOM_SRC}
              width={2560}
            />
          ) : null}
          <div className="sky-print" key="print">
            <SkyPainting
              example={EXAMPLE.image}
              hung={
                view === 'wall' && painted?.picture === keys?.picture
                  ? (painted?.picture ?? null)
                  : null
              }
              keys={keys}
              label={
                painting && !example
                  ? `${sheetParams.place}, ${formatSkyDate(sheetParams)}. ${describePainting(painting)}`
                  : EXAMPLE.label
              }
              moving={moving}
              onPainted={onPainted}
              onTurn={turn}
              painting={example ? null : painting}
              params={sheetParams}
              reducedMotion={reducedMotion}
              size={size}
            />
          </div>
          {view === 'wall' ? (
            <p className="sky-wall-note" key="note">
              {SKY_SIZES[size].label} · approximate scale
            </p>
          ) : null}
        </div>
        <div className="sky-preview-controls">
          <SkyTimeSlider
            minutes={timeToMinutes(shownTime) ?? 1320}
            onChange={onSlide}
            onScrub={setSlidingTime}
            timeline={timeline}
          />
          <SkyTurnSlider
            automatic={example || chosenFacing === null}
            facing={facing}
            moon={bearingOf(positions?.moon, 0)}
            onAutomatic={() => choose({facing: null})}
            onChange={(next) => choose({facing: next})}
            onScrub={setTurning}
            sun={bearingOf(positions?.sun, SUN_VISIBLE_ALTITUDE)}
          />
        </div>
        {painting && !example ? (
          <div className="sky-preview-footer">
            <p className="sky-preview-facts">{describePainting(painting)}</p>
            {readyParams ? (
              <button
                className="sky-inline-action"
                onClick={copyShareLink}
                type="button"
              >
                {copied ? 'Link copied' : 'Copy link'}
              </button>
            ) : null}
          </div>
        ) : null}
        {preview === 'example' ? (
          <p className="sky-preview-hint">
            This is an example. Add your place and date, and yours is painted
            here.
          </p>
        ) : null}
      </section>

      {compactPreview ? (
        <a
          aria-label="Back to your preview"
          className="sky-preview-strip"
          href="#sky-preview"
          onClick={(event) => {
            event.preventDefault();
            previewRef.current?.scrollIntoView({block: 'start'});
          }}
        >
          <SkyPaintingThumb
            example={EXAMPLE.image}
            painting={painting}
            source={example ? null : (painted?.canvas ?? null)}
            version={painted?.picture ?? null}
          />
          <span className="sky-preview-strip-text">
            <span className={`sky-preview-status is-${preview}`}>
              {PREVIEW_LABELS[preview]}
            </span>
            <span className="sky-preview-strip-summary">
              {place ? place.label : 'Add your place and date'}
            </span>
          </span>
          <span className="sky-preview-strip-cta">View</span>
        </a>
      ) : null}

      <fieldset
        aria-label="Choose what is in the picture"
        className="sky-theme-picker"
      >
        <legend>
          <span>2</span> Your picture
        </legend>
        <p className="sky-option-label" id="sky-land-label">
          Under the sky
        </p>
        <div
          aria-labelledby="sky-land-label"
          className="sky-theme-options sky-land-options"
          role="group"
        >
          {SKY_LAND_IDS.map((id) => (
            <PictureChoice
              chosen={land === id}
              image={`/images/your-sky/pick-${id}.w480.jpg`}
              key={id}
              label={SKY_LAND_LABELS[id]}
              onChoose={() => choose({land: id})}
              size={[480, 270]}
            />
          ))}
        </div>
        <p className="sky-option-label" id="sky-people-label">
          Who is there
        </p>
        <div
          aria-labelledby="sky-people-label"
          className="sky-theme-options sky-people-options"
          role="group"
        >
          {SKY_PEOPLE_IDS.map((id) => (
            <PictureChoice
              chosen={people === id}
              image={`/images/your-sky/pick-${id}.w300.jpg`}
              key={id}
              label={SKY_PEOPLE_LABELS[id]}
              onChoose={() => choose({people: id})}
              size={[300, 300]}
            />
          ))}
        </div>
        <p className="sky-option-label" id="sky-details-label">
          Details
        </p>
        <div
          aria-labelledby="sky-details-label"
          className="sky-detail-switches"
          role="group"
        >
          {SKY_MARK_IDS.map((id) => (
            <label className="sky-switch" key={id}>
              <input
                aria-describedby={`sky-detail-hint-${id}`}
                checked={marks.includes(id)}
                onChange={(event) => toggleMark(id, event.target.checked)}
                role="switch"
                type="checkbox"
              />
              <span aria-hidden="true" className="sky-switch-track" />
              <span className="sky-switch-text">
                {SKY_MARK_LABELS[id]}
                <small id={`sky-detail-hint-${id}`}>{MARK_HINTS[id]}</small>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

function PictureChoice({
  chosen,
  image,
  label,
  onChoose,
  size: [width, height],
}: {
  chosen: boolean;
  image: string;
  label: string;
  onChoose: () => void;
  size: [number, number];
}) {
  return (
    <button
      aria-pressed={chosen}
      className={chosen ? 'is-selected' : ''}
      onClick={onChoose}
      type="button"
    >
      <img
        alt=""
        height={height}
        loading="lazy"
        src={image}
        style={{aspectRatio: `${width} / ${height}`}}
        width={width}
      />
      <span>{label}</span>
    </button>
  );
}

/** Whole-degree bearing of a body that is up, or null. */
function bearingOf(
  body: {alt: number; az: number} | undefined,
  lowest: number,
) {
  return body && body.alt > lowest ? Math.round(body.az) % 360 : null;
}
