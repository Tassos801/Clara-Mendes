import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {
  createSkyRenderKey,
  getSkyPreviewStatus,
  nextSkyPlaceIndex,
  nextSkyRequiredField,
  parseSkyDraft,
  serializeSkyDraft,
  SKY_DRAFT_STORAGE_KEY,
} from '../app/lib/sky/configuratorState.ts';
import {validateSkyParams} from '../app/lib/sky/params.ts';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const configuratorSource = readFileSync(
  path.join(ROOT, 'app/components/SkyConfigurator.tsx'),
  'utf8',
);
const productSource = readFileSync(
  path.join(ROOT, 'app/routes/products.$handle.tsx'),
  'utf8',
);
const appCss = readFileSync(path.join(ROOT, 'app/styles/app.css'), 'utf8');

const place = {
  name: 'Paris',
  country: 'France',
  countryCode: 'FR',
  lat: 48.8534,
  lon: 2.3488,
  tz: 'Europe/Paris',
  label: 'Paris, France',
};

const complete = {
  place,
  date: '2019-06-14',
  time: '22:00',
  title: 'Our first night',
  theme: 'midnight-garden',
  layout: 'compass',
  details: ['names', 'time'],
};

test('draft codec preserves valid incomplete state and rejects unsafe state', () => {
  assert.equal(SKY_DRAFT_STORAGE_KEY, 'cm:your-sky:draft:v1');
  const incomplete = {...complete, date: ''};
  assert.deepEqual(
    parseSkyDraft(serializeSkyDraft(incomplete), 'linen'),
    incomplete,
  );
  assert.equal(parseSkyDraft('{bad json', 'linen'), null);
  assert.equal(
    parseSkyDraft(JSON.stringify({...complete, theme: 'neon'}), 'linen'),
    null,
  );
  assert.equal(
    parseSkyDraft(JSON.stringify({...complete, date: '1850-01-01'}), 'linen'),
    null,
  );
});

test('an emoji in the title does not cost the buyer the date and the place', () => {
  const draft = {...complete, title: 'Us two 😊'};
  assert.deepEqual(parseSkyDraft(serializeSkyDraft(draft), 'linen'), draft);
});

test('a v1 draft restores as Classic with no details', () => {
  const v1 = {
    place,
    date: complete.date,
    time: complete.time,
    title: complete.title,
    theme: complete.theme,
  };
  assert.deepEqual(parseSkyDraft(JSON.stringify({v: 1, ...v1}), 'linen'), {
    ...v1,
    layout: 'classic',
    details: [],
  });
});

test('draft details are canonical and unknown layouts or details are refused', () => {
  const shuffled = JSON.stringify({
    v: 2,
    ...complete,
    details: ['time', 'names', 'time'],
  });
  assert.deepEqual(parseSkyDraft(shuffled, 'linen').details, ['names', 'time']);
  assert.equal(
    parseSkyDraft(JSON.stringify({v: 2, ...complete, layout: 'spiral'}), 'linen'),
    null,
  );
  assert.equal(
    parseSkyDraft(JSON.stringify({v: 2, ...complete, details: ['stars']}), 'linen'),
    null,
  );
  assert.equal(JSON.parse(serializeSkyDraft(complete)).v, 2);
});

test('next required field is deterministic', () => {
  assert.equal(nextSkyRequiredField({place: null, date: ''}), 'place');
  assert.equal(nextSkyRequiredField({place, date: ''}), 'date');
  assert.equal(nextSkyRequiredField({place, date: '2019-06-14'}), null);
});

test('the first place-list arrow selects the first result, then wraps', () => {
  assert.equal(nextSkyPlaceIndex(-1, 'ArrowDown', 3), 0);
  assert.equal(nextSkyPlaceIndex(-1, 'ArrowUp', 3), 2);
  assert.equal(nextSkyPlaceIndex(2, 'ArrowDown', 3), 0);
  assert.equal(nextSkyPlaceIndex(0, 'ArrowUp', 3), 2);
  assert.equal(nextSkyPlaceIndex(0, 'ArrowDown', 0), -1);
});

test('preview is ready only for the exact current rendered input', () => {
  const validation = validateSkyParams({
    date: complete.date,
    time: complete.time,
    lat: place.lat,
    lon: place.lon,
    tz: place.tz,
    place: place.label,
    title: complete.title,
    theme: complete.theme,
  });
  assert.equal(validation.ok, true);
  const key = createSkyRenderKey(validation.params, '20x24');
  assert.equal(
    getSkyPreviewStatus({
      failed: false,
      hasRequired: true,
      renderKey: key,
      sceneKey: key,
    }),
    'ready',
  );
  assert.equal(
    getSkyPreviewStatus({
      failed: false,
      hasRequired: true,
      renderKey: key,
      sceneKey: null,
    }),
    'updating',
  );
  assert.equal(
    getSkyPreviewStatus({
      failed: false,
      hasRequired: false,
      renderKey: null,
      sceneKey: key,
    }),
    'example',
  );
  assert.equal(
    getSkyPreviewStatus({
      failed: true,
      hasRequired: true,
      renderKey: key,
      sceneKey: null,
    }),
    'error',
  );
});

test('configurator exposes accessible recovery and all existing styles', () => {
  for (const token of [
    'aria-activedescendant',
    'ArrowDown',
    'ArrowUp',
    'NO_PLACES_MESSAGE',
    'Try again',
    'SKY_DRAFT_STORAGE_KEY',
    'Reset',
    'SKY_THEME_IDS',
    'Ready to print',
    'SKY_LAYOUT_IDS',
    'SKY_DETAIL_IDS',
    'role="switch"',
    'SkyTimeSlider',
    'SkyLivePreview',
    'swatch-',
  ]) {
    assert.ok(configuratorSource.includes(token), `missing ${token}`);
  }
});

test('Your Sky PDP has one guided review and exact completion actions', () => {
  for (const token of [
    'product-detail-layout--sky',
    'product-purchase-intro',
    'sky-product-options-stage',
    'sky-review',
    'Choose a place',
    'Choose a date',
    'Check your preview',
    'We print exactly this artwork',
    'skyFinishFromOptions',
    'SKY_THEME_LABELS',
  ]) {
    assert.ok(productSource.includes(token), `missing ${token}`);
  }
  assert.equal(
    (productSource.match(/<SkyConfigurator\s/g) ?? []).length,
    1,
    'the route should render one Your Sky configurator',
  );
});

test('personalised purchase panels never quote the return window', () => {
  // The refund policy lists custom or personalised orders as non-returnable;
  // only its damaged/defective promise applies to them.
  const studioSource = readFileSync(
    path.join(ROOT, 'app/components/SkyStudio.tsx'),
    'utf8',
  );
  assert.ok(!studioSource.includes('RETURN_WINDOW_DAYS'));
  assert.match(studioSource, /Free replacement or refund if damaged/);
  assert.match(
    productSource,
    /isPersonalisedType\s*\?\s*'Free replacement or refund if damaged'\s*:\s*`\$\{RETURN_WINDOW_DAYS\}-day returns`/,
  );
  assert.match(
    productSource,
    /\{isPersonalisedType \? \(\s*<>\s*Made to order for you, so personalised pieces can&apos;t be\s+returned/,
  );
});

test('Your Sky uses one responsive grid with theme and frame treatments', () => {
  for (const token of [
    '.product-detail-layout--sky',
    'grid-template-areas:',
    '.sky-theme-options',
    '.sky-preview-frame--natural',
    '.sky-preview-frame--black',
    '.sky-review',
    '.sky-preview-status',
    '.sky-place-status',
    '.sky-layout-options',
    '.sky-switch',
    '.sky-time-track',
    '.sky-live-sketch',
  ]) {
    assert.ok(appCss.includes(token), `missing ${token}`);
  }
  assert.match(
    appCss,
    /@media \(max-width: 767px\)[\s\S]*?"intro"[\s\S]*?"preview"[\s\S]*?"form"[\s\S]*?"themes"[\s\S]*?"options"[\s\S]*?"review"[\s\S]*?"buy"/,
  );
  assert.match(
    appCss,
    /\.sky-field input \{[\s\S]*?scroll-margin-top:/,
    'anchored fields must clear the fixed header',
  );
  // On phones the preview must stay in normal flow (a sticky block that
  // changes height while pinned makes the page re-anchor and flicker); a
  // fixed strip stands in for it, and anchored fields clear that strip.
  const phone = appCss.slice(appCss.indexOf('@media (max-width: 767px)'));
  assert.match(
    phone,
    /\.product-detail-layout--sky \.sky-preview \{[\s\S]*?position: relative;/,
    'the phone preview must not be sticky',
  );
  assert.ok(
    !appCss.includes('.sky-preview--compact'),
    'collapsing preview left',
  );
  assert.match(phone, /\.sky-preview-strip \{[\s\S]*?position: fixed;/);
  assert.match(
    phone,
    /\.product-detail-layout--sky \.sky-field input \{\s*scroll-margin-top: calc\(var\(--header-height\) \+ 96px\);/,
    'anchored fields must clear the preview strip',
  );
});

// A complete pair whose parameters do not validate (for example a typed year
// outside the supported range) has no render key and can never become
// ready; the status says so instead of promising an update.
assert.equal(
  getSkyPreviewStatus({
    failed: false,
    hasRequired: true,
    renderKey: null,
    sceneKey: null,
  }),
  'error',
);

// A place restored from a share link carries no country code; the session
// draft must survive it rather than being thrown away on the next visit.
{
  const shared = {...complete, place: {...complete.place, countryCode: ''}};
  const restored = parseSkyDraft(serializeSkyDraft(shared), 'linen');
  assert.ok(restored, 'share-link draft discarded');
  assert.equal(restored.place.countryCode, '');
}

test('a 320 px swatch exists for every layout in every colour', () => {
  for (const layout of ['classic', 'compass', 'full', 'minimal']) {
    for (const theme of ['linen', 'midnight-garden', 'quiet-form']) {
      assert.ok(
        existsSync(
          path.join(ROOT, `public/images/your-sky/swatch-${layout}-${theme}.webp`),
        ),
        `missing swatch-${layout}-${theme}.webp`,
      );
    }
  }
  assert.ok(!existsSync(path.join(ROOT, 'public/images/your-sky/style-linen.webp')));
});
