import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSkyShareUrl,
  parseSkySearch,
} from '../app/lib/sky/configuratorState.ts';
import {
  validatePaintedParams,
  validateSkyParams,
} from '../app/lib/sky/params.ts';

const moment = {
  date: '2019-06-14',
  time: '22:00',
  lat: 48.8566,
  lon: 2.3522,
  tz: 'Europe/Paris',
  place: 'Paris, France',
  title: 'The night we met',
};
const picture = {land: 'hills', people: 'family', facing: 170, marks: ['time']};
const {params} = validatePaintedParams({...moment, ...picture});

test('a share link carries the sky and keeps the chosen size and finish', () => {
  const url = buildSkyShareUrl(
    'https://shopclaramendes.com',
    '/your-sky',
    params,
    '?Size=8+%C3%97+10+in&Finish=Natural+frame',
  );
  const parsed = new URL(url);
  assert.equal(parsed.origin + parsed.pathname, 'https://shopclaramendes.com/your-sky');
  assert.equal(parsed.searchParams.get('Size'), '8 × 10 in');
  assert.equal(parsed.searchParams.get('Finish'), 'Natural frame');
  assert.equal(parsed.searchParams.get('place'), 'Paris, France');
  assert.equal(parsed.searchParams.get('land'), 'hills');
  assert.equal(parsed.searchParams.get('title'), 'The night we met');
});

test('a share link opens as the same picture', () => {
  const url = buildSkyShareUrl('https://x.test', '/your-sky', params, '');
  assert.deepEqual(parseSkySearch(new URL(url).search), {...moment, ...picture});
});

test('searches without a complete sky give nothing back', () => {
  assert.equal(parseSkySearch(''), null);
  assert.equal(parseSkySearch('?Size=8+%C3%97+10+in'), null);
  assert.equal(parseSkySearch('?date=2019-06-14&place=Paris'), null);
});

test('a link to one of the round maps opens as a painting of the same moment', () => {
  const chart = validateSkyParams({
    ...moment,
    theme: 'midnight-garden',
    layout: 'minimal',
    details: 'grid,time',
  }).params;
  const url = buildSkyShareUrl('https://shop.example', '/your-sky', chart, '');
  assert.deepEqual(parseSkySearch(new URL(url).search), {
    ...moment,
    land: 'water',
    people: 'none',
    facing: null,
    marks: ['lines', 'time'],
  });
});
