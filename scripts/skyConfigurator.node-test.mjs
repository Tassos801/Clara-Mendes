import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {
  getSkyPreviewStatus,
  nextSkyPlaceIndex,
  nextSkyRequiredField,
  parseSkyDraft,
  serializeSkyDraft,
  SKY_DRAFT_STORAGE_KEY,
  skyPaintingKeys,
} from '../app/lib/sky/configuratorState.ts';
import {validatePaintedParams} from '../app/lib/sky/params.ts';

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
  land: 'hills',
  people: 'two',
  facing: 215,
  marks: ['lines', 'time'],
};

test('draft codec preserves valid incomplete state and rejects unsafe state', () => {
  assert.equal(SKY_DRAFT_STORAGE_KEY, 'cm:your-sky:draft:v1');
  const incomplete = {...complete, date: ''};
  assert.deepEqual(
    parseSkyDraft(serializeSkyDraft(incomplete)),
    incomplete,
  );
  assert.equal(parseSkyDraft('{bad json'), null);
  assert.equal(
    parseSkyDraft(JSON.stringify({v: 3, ...complete, land: 'moon'})),
    null,
  );
  assert.equal(
    parseSkyDraft(JSON.stringify({v: 3, ...complete, date: '1850-01-01'})),
    null,
  );
});

test('an emoji in the title does not cost the buyer the date and the place', () => {
  const draft = {...complete, title: 'Us two 😊'};
  assert.deepEqual(parseSkyDraft(serializeSkyDraft(draft)), draft);
});

test('a draft of a round map keeps its moment and its words', () => {
  const moment = {
    place,
    date: complete.date,
    time: complete.time,
    title: complete.title,
  };
  const picture = {land: 'water', people: 'none', facing: null};
  assert.deepEqual(
    parseSkyDraft(JSON.stringify({v: 1, ...moment, theme: 'linen'})),
    {...moment, ...picture, marks: ['lines']},
  );
  assert.deepEqual(
    parseSkyDraft(
      JSON.stringify({
        v: 2,
        ...moment,
        theme: 'linen',
        layout: 'compass',
        details: ['names', 'time'],
      }),
    ),
    {...moment, ...picture, marks: ['lines', 'time']},
  );
});

test('draft marks are canonical and unknown choices are refused', () => {
  const draft = (change) =>
    parseSkyDraft(JSON.stringify({v: 3, ...complete, ...change}));
  assert.deepEqual(draft({marks: ['time', 'lines', 'time']}).marks, ['lines', 'time']);
  assert.equal(draft({facing: null}).facing, null, 'the automatic view stays automatic');
  assert.equal(draft({people: 'crowd'}), null);
  assert.equal(draft({marks: ['stars']}), null);
  assert.equal(draft({facing: 'south'}), null);
  assert.equal(JSON.parse(serializeSkyDraft(complete)).v, 3);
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

test('preview is ready only when the picture on the easel is the one asked for', () => {
  const {params} = validatePaintedParams({
    date: complete.date,
    time: complete.time,
    lat: place.lat,
    lon: place.lon,
    tz: place.tz,
    place: place.label,
    title: complete.title,
    land: complete.land,
    people: complete.people,
    facing: complete.facing,
    marks: complete.marks,
  });
  const {picture, sky} = skyPaintingKeys(params, '20x24');
  const status = (change) =>
    getSkyPreviewStatus({
      failed: false,
      hasRequired: true,
      wanted: picture,
      painted: picture,
      ...change,
    });
  assert.equal(status(), 'ready');
  assert.equal(status({painted: null}), 'updating');
  assert.equal(status({hasRequired: false, wanted: null}), 'example');
  assert.equal(status({failed: true}), 'error');

  // Words are set over the picture: typing never repaints. The land and the
  // figures leave the sky as it is; the hour and the view do not.
  const keys = (change) => skyPaintingKeys({...params, ...change}, '20x24');
  assert.deepEqual(keys({title: 'Other', marks: ['lines']}), {picture, sky});
  assert.equal(keys({land: 'water'}).sky, sky);
  assert.notEqual(keys({land: 'water'}).picture, picture);
  assert.equal(keys({people: 'none'}).sky, sky);
  assert.notEqual(keys({facing: 216}).sky, sky);
  assert.notEqual(keys({time: '22:05'}).sky, sky);
  assert.notEqual(keys({marks: []}).sky, sky);
  assert.notEqual(skyPaintingKeys(params, '8x10').sky, sky);
});

test('configurator exposes accessible recovery and every choice', () => {
  for (const token of [
    'aria-activedescendant',
    'ArrowDown',
    'ArrowUp',
    'NO_PLACES_MESSAGE',
    'Try again',
    'SKY_DRAFT_STORAGE_KEY',
    'Reset',
    'Ready to print',
    'SKY_LAND_IDS',
    'SKY_PEOPLE_IDS',
    'SKY_MARK_IDS',
    'role="switch"',
    'SkyTimeSlider',
    'SkyTurnSlider',
    'SkyPainting',
    'reducedMotion',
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
    'SkyReviewRows',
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
    '.sky-land-options',
    '.sky-people-options',
    '.sky-switch',
    '.sky-time-track',
    '.sky-painting',
  ]) {
    assert.ok(appCss.includes(token), `missing ${token}`);
  }
  // A phone asks first and paints right under the answers: with the picture
  // first, the sky changed out of sight.
  assert.match(
    appCss,
    /@media \(max-width: 767px\)[\s\S]*?"intro"[\s\S]*?"form"[\s\S]*?"preview"[\s\S]*?"themes"[\s\S]*?"options"[\s\S]*?"review"[\s\S]*?"buy"/,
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
  // On an upright tablet the height asked for a print wider than its frame.
  assert.match(
    appCss,
    /\.sky-preview-frame \{[^}]*grid-template-columns: minmax\(0, 1fr\);/,
  );
  assert.match(
    phone,
    /\.product-detail-layout--sky \.sky-field input \{\s*scroll-margin-top: calc\(var\(--header-height\) \+ 96px\);/,
    'anchored fields must clear the preview strip',
  );
});

// A complete pair whose parameters do not validate (for example a typed year
// outside the supported range) has nothing to paint and can never become
// ready; the status says so instead of promising an update.
assert.equal(
  getSkyPreviewStatus({
    failed: false,
    hasRequired: true,
    wanted: null,
    painted: null,
  }),
  'error',
);

// A place restored from a share link carries no country code; the session
// draft must survive it rather than being thrown away on the next visit.
{
  const shared = {...complete, place: {...complete.place, countryCode: ''}};
  const restored = parseSkyDraft(serializeSkyDraft(shared));
  assert.ok(restored, 'share-link draft discarded');
  assert.equal(restored.place.countryCode, '');
}
