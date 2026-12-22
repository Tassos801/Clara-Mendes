import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {SkyLivePreview} from '~/components/SkyLivePreview';
import {SkyTimeSlider} from '~/components/SkyTimeSlider';
import {loadSkyCatalog, type SkyCatalog} from '~/lib/sky/catalog';
import {
  createSkyRenderKey,
  getSkyPreviewStatus,
  nextSkyPlaceIndex,
  nextSkyRequiredField,
  parseSkyDraft,
  serializeSkyDraft,
  buildSkyShareUrl,
  normaliseSkyPreset,
  parseSkySearch,
  SKY_DRAFT_STORAGE_KEY,
  SKY_PRESET_EVENT,
  type SkyPreviewStatus,
  type SkyRequiredField,
} from '~/lib/sky/configuratorState';
import {
  parseSkyDetails,
  SKY_DEFAULT_TIME,
  SKY_DETAIL_IDS,
  SKY_DETAIL_LABELS,
  SKY_LAYOUT_IDS,
  SKY_LAYOUT_LABELS,
  SKY_MAX_YEAR,
  SKY_MIN_YEAR,
  SKY_THEME_IDS,
  SKY_THEME_LABELS,
  SKY_TITLE_MAX,
  canonicalSkyParams,
  unprintableCharacters,
  validateSkyParams,
  type SkyDetail,
  type SkyLayoutId,
  type SkyParams,
  type SkyThemeId,
} from '~/lib/sky/params';
import type {PlaceResult} from '~/lib/sky/places.server';
import {NO_PLACES_MESSAGE, placeDetails} from '~/lib/sky/placeDetails';
import {describeSkyScene} from '~/lib/sky/describe';
import {SKY_SIZES, type SkyFinish, type SkySizeKey} from '~/lib/sky/products';
import {createSkySceneMemo} from '~/lib/sky/sceneMemo';
import {SkySvg} from '~/lib/sky/svg';
import {platePath, SKY_THEMES} from '~/lib/sky/themes';
import {minutesToTime, timeToMinutes} from '~/lib/sky/timeSlider';
import {skyTimeline} from '~/lib/sky/twilight';
import {useReducedMotion} from '~/lib/useReducedMotion';

const EXAMPLE = {
  date: '2019-06-14',
  time: SKY_DEFAULT_TIME,
  title: 'The night we met',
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

const DETAIL_HINTS: Record<SkyDetail, string> = {
  names: 'Latin names of the constellations above the horizon',
  grid: 'Altitude rings and compass spokes',
  time: 'Adds the hour to the line under the title',
};

/** An empty sage wall from the story page; the print is placed on it to scale. */
const WALL_ROOM_SRC = '/images/backdrops/our-story-light.w2560.jpg';

const PREVIEW_LABELS: Record<SkyPreviewStatus, string> = {
  example: 'Example',
  updating: 'Updating',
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
  params: SkyParams | null;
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
  initialTheme,
  size,
  onStatus,
}: {
  finish: SkyFinish;
  initialTheme: SkyThemeId;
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
  const [theme, setTheme] = useState(initialTheme);
  const [layout, setLayout] = useState<SkyLayoutId>('classic');
  const [details, setDetails] = useState<SkyDetail[]>([]);
  const [scrubbing, setScrubbing] = useState(false);
  const reducedMotion = useReducedMotion();
  const [sceneMemo] = useState(createSkySceneMemo);
  const [touched, setTouched] = useState(false);
  const [placeBlurred, setPlaceBlurred] = useState(false);
  const [dateBlurred, setDateBlurred] = useState(false);
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [placesAttempt, setPlacesAttempt] = useState(0);
  const [renderAttempt, setRenderAttempt] = useState(0);
  const [restored, setRestored] = useState(false);
  const [compactPreview, setCompactPreview] = useState(false);
  const [view, setView] = useState<'print' | 'wall'>('print');
  const [copied, setCopied] = useState(false);
  const previewRef = useRef<HTMLElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const placesRequestRef = useRef(0);
  const listId = 'sky-place-results';
  const placeStatusId = 'sky-place-status';

  useEffect(() => {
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
  }, [catalogAttempt]);

  useEffect(() => {
    const shared = parseSkySearch(window.location.search);
    const restoredDraft = parseSkyDraft(readSessionDraft(), initialTheme);
    // A refresh, or Back from the cart, must keep what was changed since the
    // link was opened.
    // Asked once per visit: asking also marks the link as opened.
    linkOpenedRef.current ??= shared
      ? linkAlreadyApplied(canonicalSkyParams(shared))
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
      setTheme(shared.theme);
      setLayout(shared.layout);
      setDetails(shared.details);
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
      setTheme(restoredDraft.theme);
      setLayout(restoredDraft.layout);
      setDetails(restoredDraft.details);
      setTouched(
        Boolean(
          restoredDraft.place || restoredDraft.date || restoredDraft.title,
        ),
      );
    }
    setRestored(true);
  }, [initialTheme]);

  useEffect(() => {
    if (!restored) return;
    if (
      !place &&
      !date &&
      !title &&
      time === SKY_DEFAULT_TIME &&
      theme === initialTheme &&
      layout === 'classic' &&
      details.length === 0
    ) {
      writeSessionDraft(null);
    } else {
      writeSessionDraft(
        serializeSkyDraft({place, date, time, title, theme, layout, details}),
      );
    }
  }, [date, details, initialTheme, layout, place, restored, theme, time, title]);

  useEffect(() => {
    function applyPreset(event: Event) {
      const preset = normaliseSkyPreset((event as CustomEvent).detail);
      if (!preset) return;
      setTitle(preset.title);
      setTime(preset.time);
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
    setTheme(initialTheme);
    setLayout('classic');
    setDetails([]);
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

  const previewInput = useMemo(() => {
    const previewPlace = place ?? EXAMPLE_PLACE;
    return {
      date: date || EXAMPLE.date,
      time: time || SKY_DEFAULT_TIME,
      lat: previewPlace.lat,
      lon: previewPlace.lon,
      tz: previewPlace.tz,
      place: previewPlace.label,
      title: touched ? title : EXAMPLE.title,
      theme,
      layout,
      details,
    };
  }, [date, details, layout, place, theme, time, title, touched]);
  const debouncedInput = useDebounced(previewInput, 150);
  const previewValidation = useMemo(
    () => validateSkyParams(debouncedInput),
    [debouncedInput],
  );
  const rendered = useMemo(() => {
    if (!catalog || !previewValidation.ok) {
      return {kind: 'empty'} as const;
    }
    try {
      return {
        kind: 'ready',
        attempt: renderAttempt,
        key: createSkyRenderKey(previewValidation.params, size),
        scene: sceneMemo({params: previewValidation.params, size, catalog}),
      } as const;
    } catch (error) {
      console.error('Sky preview failed to render', error);
      return {kind: 'error', attempt: renderAttempt} as const;
    }
  }, [catalog, previewValidation, renderAttempt, sceneMemo, size]);

  // The undebounced current sky, for the sketch while the slider moves.
  const live = useMemo(() => {
    const validation = validateSkyParams(previewInput);
    return validation.ok
      ? {
          params: validation.params,
          key: createSkyRenderKey(validation.params, size),
        }
      : null;
  }, [previewInput, size]);
  const timeline = useMemo(() => {
    try {
      return skyTimeline({
        date: previewInput.date,
        lat: previewInput.lat,
        lon: previewInput.lon,
        tz: previewInput.tz,
      });
    } catch {
      return null;
    }
  }, [previewInput.date, previewInput.lat, previewInput.lon, previewInput.tz]);
  const onSlide = useCallback(
    (minutes: number) => setTime(minutesToTime(minutes)),
    [],
  );
  function toggleDetail(id: SkyDetail, on: boolean) {
    setDetails(
      (current) =>
        parseSkyDetails(
          on ? [...current, id] : current.filter((d) => d !== id),
        ) ?? [],
    );
    setTouched(true);
  }

  const purchasable = useMemo(
    () =>
      place && date
        ? validateSkyParams({
            date,
            time,
            lat: place.lat,
            lon: place.lon,
            tz: place.tz,
            place: place.label,
            title,
            theme,
            layout,
            details,
          })
        : null,
    [date, details, layout, place, theme, time, title],
  );
  const purchasableParams = purchasable?.ok ? purchasable.params : null;
  const currentRenderKey = purchasableParams
    ? createSkyRenderKey(purchasableParams, size)
    : null;
  const nextRequired = nextSkyRequiredField({place, date});
  const preview = getSkyPreviewStatus({
    failed: catalogFailed || rendered.kind === 'error',
    hasRequired: nextRequired === null,
    renderKey: currentRenderKey,
    sceneKey: rendered.kind === 'ready' ? rendered.key : null,
  });

  const badTitleCharacter = unprintableCharacters(title)[0] ?? null;
  const placeError =
    placeBlurred && !place ? 'Choose a place from the list.' : null;
  // A complete but invalid pair (for example a typed year outside the
  // supported range) can never render; say why under the field instead of
  // leaving the preview on "Charting your sky…".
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

  const status = useMemo<SkyConfiguratorStatus>(
    () => ({nextRequired, params: readyParams, preview}),
    [nextRequired, preview, readyParams],
  );

  useEffect(() => {
    onStatus(status);
  }, [onStatus, status]);

  return (
    <div className="sky-configurator">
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
          {readyParams ? (
            <button
              className="sky-inline-action"
              onClick={copyShareLink}
              type="button"
            >
              {copied ? 'Link copied' : 'Copy link'}
            </button>
          ) : null}
          {catalogFailed || rendered.kind === 'error' ? (
            <button
              className="sky-inline-action"
              onClick={() => {
                if (catalogFailed) setCatalogAttempt((attempt) => attempt + 1);
                if (rendered.kind === 'error') {
                  setRenderAttempt((attempt) => attempt + 1);
                }
              }}
              type="button"
            >
              Try again
            </button>
          ) : null}
        </div>
        {rendered.kind === 'ready' ? (
          view === 'wall' ? (
            <div className={`sky-wall sky-wall--${size} sky-wall--${finish}`}>
              <img
                alt=""
                className="sky-wall-room"
                decoding="async"
                height={1714}
                src={WALL_ROOM_SRC}
                width={2560}
              />
              <div className="sky-wall-print">
                <SkySvg
                  className="sky-wall-svg"
                  plateUrl={platePath(theme, 'preview')}
                  scene={rendered.scene}
                  theme={SKY_THEMES[theme]}
                />
              </div>
              <p className="sky-wall-note">
                {SKY_SIZES[size].label} · approximate scale
              </p>
            </div>
          ) : (
            <div className={`sky-preview-frame sky-preview-frame--${finish}`}>
              <SkyLivePreview
                catalog={catalog}
                live={live}
                plateUrl={platePath(theme, 'preview')}
                reducedMotion={reducedMotion}
                scene={rendered.scene}
                sceneKey={rendered.key}
                scrubbing={scrubbing}
                size={size}
                theme={SKY_THEMES[theme]}
              />
            </div>
          )
        ) : (
          <div className="sky-preview-loading">
            {preview === 'error' ? 'Preview unavailable' : 'Charting your sky…'}
          </div>
        )}
        <SkyTimeSlider
          minutes={timeToMinutes(time) ?? timeToMinutes(SKY_DEFAULT_TIME) ?? 1320}
          onChange={onSlide}
          onScrub={setScrubbing}
          timeline={timeline}
        />
        {rendered.kind === 'ready' ? (
          <div className="sky-preview-footer">
            <p className="sky-preview-facts">
              {describeSkyScene(rendered.scene)}
            </p>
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
          </div>
        ) : null}
        {preview === 'example' ? (
          <p className="sky-preview-hint">
            Showing an example — add your place and date to see your sky.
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
          <img alt="" src={platePath(theme, 'preview')} />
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

      <form
        aria-label="Personalise your star map"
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
            Leave the time at 22:00 for the evening sky, or set the exact local
            hour. Stars are shown as they stood above the horizon, even by day.
          </p>
          <button
            className="sky-reset-button"
            onClick={resetConfigurator}
            type="button"
          >
            Reset
          </button>
        </div>
      </form>

      <fieldset
        aria-label="Choose the style, layout and details"
        className="sky-theme-picker"
      >
        <legend>
          <span>2</span> Style
        </legend>
        <p className="sky-option-label" id="sky-colour-label">Colour</p>
        <div aria-labelledby="sky-colour-label" className="sky-theme-options" role="group">
          {SKY_THEME_IDS.map((id) => (
            <button
              aria-pressed={theme === id}
              className={theme === id ? 'is-selected' : ''}
              key={id}
              onClick={() => {
                setTheme(id);
                setTouched(true);
              }}
              type="button"
            >
              <img
                alt=""
                aria-hidden="true"
                height={300}
                loading="lazy"
                src={`/images/your-sky/swatch-${layout}-${id}.w240.jpg`}
                width={240}
              />
              <span>{SKY_THEME_LABELS[id]}</span>
            </button>
          ))}
        </div>
        <p className="sky-option-label" id="sky-layout-label">Layout</p>
        <div
          aria-labelledby="sky-layout-label"
          className="sky-theme-options sky-layout-options"
          role="group"
        >
          {SKY_LAYOUT_IDS.map((id) => (
            <button
              aria-pressed={layout === id}
              className={layout === id ? 'is-selected' : ''}
              key={id}
              onClick={() => {
                setLayout(id);
                setTouched(true);
              }}
              type="button"
            >
              <img
                alt=""
                aria-hidden="true"
                height={300}
                loading="lazy"
                src={`/images/your-sky/swatch-${id}-${theme}.w240.jpg`}
                width={240}
              />
              <span>{SKY_LAYOUT_LABELS[id]}</span>
            </button>
          ))}
        </div>
        <p className="sky-option-label" id="sky-details-label">Details</p>
        <div
          aria-labelledby="sky-details-label"
          className="sky-detail-switches"
          role="group"
        >
          {SKY_DETAIL_IDS.map((id) => (
            <label className="sky-switch" key={id}>
              <input
                aria-describedby={`sky-detail-hint-${id}`}
                checked={details.includes(id)}
                onChange={(event) => toggleDetail(id, event.target.checked)}
                role="switch"
                type="checkbox"
              />
              <span aria-hidden="true" className="sky-switch-track" />
              <span className="sky-switch-text">
                {SKY_DETAIL_LABELS[id]}
                <small id={`sky-detail-hint-${id}`}>{DETAIL_HINTS[id]}</small>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
