import assert from 'node:assert/strict';
import test from 'node:test';
import {placeDetails} from '../app/lib/sky/placeDetails.ts';
import {normalizePlaceQuery, searchPlaces} from '../app/lib/sky/places.server.ts';

test('normalises diacritics and case', () => {
  assert.equal(normalizePlaceQuery('  Zürich '), 'zurich');
  assert.equal(normalizePlaceQuery('São Paulo'), 'sao paulo');
  assert.equal(normalizePlaceQuery('ATHÍNA'), 'athina');
});

test('finds cities by prefix, ranked by population, with country names and zones', () => {
  const results = searchPlaces('par');
  assert.equal(results[0].name, 'Paris');
  assert.equal(results[0].country, 'France');
  assert.equal(results[0].countryCode, 'FR');
  assert.equal(results[0].tz, 'Europe/Paris');
  assert.equal(results[0].label, 'Paris, France');
  assert.ok(Math.abs(results[0].lat - 48.8534) < 0.05);
  assert.ok(results.length <= 8);
  assert.equal(searchPlaces('athen')[0].tz, 'Europe/Athens');
  assert.equal(searchPlaces('zurich')[0].country, 'Switzerland');
  assert.equal(searchPlaces('Zürich')[0].country, 'Switzerland');
  assert.equal(searchPlaces('new yo')[0].name, 'New York City');
  assert.deepEqual(searchPlaces('x'), []);
  assert.deepEqual(searchPlaces('zzzzqqq'), []);
});

test('matches later words and respects the limit', () => {
  assert.ok(searchPlaces('angeles').some((r) => r.name === 'Los Angeles'));
  assert.equal(searchPlaces('san', 3).length, 3);
});

test('native-language names reach the same city', () => {
  assert.equal(searchPlaces('lisboa')[0].label, 'Lisbon, Portugal');
  assert.equal(searchPlaces('münchen')[0].label, 'Munich, Germany');
  assert.equal(searchPlaces('roma')[0].label, 'Rome, Italy');
  assert.equal(searchPlaces('wien')[0].label, 'Vienna, Austria');
  assert.equal(searchPlaces('αθήνα')[0].label, 'Athens, Greece');
  assert.equal(searchPlaces('athina')[0].label, 'Athens, Greece');
  assert.equal(searchPlaces('praha')[0].label, 'Prague, Czechia');
});

test('the label a picked place shows finds that place again', () => {
  for (const query of ['paris', 'nicosia', 'london', 'new york', 'tokyo']) {
    const [place] = searchPlaces(query);
    assert.equal(searchPlaces(place.label)[0]?.label, place.label);
  }
});

const first = (query) => {
  const [place] = searchPlaces(query);
  return place && `${place.name}/${place.region ?? place.countryCode}`;
};

test('a country or US state after the name narrows the search', () => {
  assert.equal(first('Paris, TX'), 'Paris/Texas');
  assert.equal(first('Paris, Texas, USA'), 'Paris/Texas');
  assert.equal(first('London, UK'), 'London/GB');
  assert.equal(first('London, Ontario'), 'London/GB'); // unread area: by size
  assert.equal(first('Springfield, IL'), 'Springfield/Illinois');
  assert.equal(first('Springfield Illinois'), 'Springfield/Illinois');
  assert.equal(first('New York, NY'), 'New York City/New York');
  assert.equal(first('Washington, D.C.'), 'Washington/District of Columbia');
  assert.equal(first('Nicosia Cyprus'), 'Nicosia/CY');
  assert.equal(first('Λευκωσία, Κύπρος'), 'Nicosia/CY');
  // Half-typed: the place stays in the list on the way to the full name.
  for (const query of ['Paris,', 'Paris, ', 'Paris, F', 'Paris, Fr']) {
    assert.equal(first(query), 'Paris/FR', query);
  }
  assert.deepEqual(searchPlaces('Zzzzqqq, France'), []);
  assert.deepEqual(searchPlaces(', France'), []);
});

test('towns in Cyprus and Greece are found by their own names', () => {
  for (const [query, expected] of [
    ['Πάφος', 'Paphos/CY'],
    ['παφος', 'Paphos/CY'],
    ['Pafos', 'Paphos/CY'],
    ['Λάρνακα', 'Larnaca/CY'],
    ['Λεμεσός, Κύπρος', 'Limassol/CY'],
    ['Αμμόχωστος', 'Famagusta/CY'],
    ['Στρόβολος', 'Stróvolos/CY'],
    ['Χανιά', 'Chaniá/GR'],
  ]) {
    assert.equal(first(query), expected, query);
  }
});

test('hyphens and curly apostrophes never hide a place', () => {
  assert.equal(first('L’Aquila'), first("L'Aquila"));
  assert.match(first('L’Aquila'), /Aquila\/IT$/);
  assert.equal(first('Saint Etienne'), first('Saint-Étienne'));
  assert.match(first('Saint Etienne'), /\/FR$/);
  assert.match(first('stratford upon avon'), /\/GB$/);
});

test('places that share a name can be told apart in the list', () => {
  const springfields = searchPlaces('springfield');
  assert.ok(springfields.length > 4);
  const lines = springfields.map(
    (place, i) => `${place.name} ${placeDetails(springfields)[i]}`,
  );
  assert.equal(new Set(lines).size, springfields.length);
  assert.ok(lines.includes('Springfield Illinois, United States'));
  // Outside the US there is no state: a repeated line shows coordinates.
  const suzhou = searchPlaces('suzhou');
  const details = placeDetails(suzhou);
  assert.equal(details[0], 'China · 31.30° N, 120.60° E');
  assert.equal(new Set(details).size, suzhou.length);
  // A name that stands alone keeps the plain country.
  assert.deepEqual(placeDetails(searchPlaces('limassol')), ['Cyprus']);
});

test('no list of results ever repeats a line', () => {
  for (const query of ['san', 'springfield', 'columbia', 'baoshan', 'kyivskyi', 'santa cruz', 'victoria']) {
    const results = searchPlaces(query);
    const lines = placeDetails(results).map((d, i) => `${results[i].name} ${d}`);
    assert.equal(new Set(lines).size, lines.length, query);
  }
});
