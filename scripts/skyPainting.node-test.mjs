import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {inflateSync} from 'node:zlib';
import {signSkyCartLines} from '../app/lib/sky/cartLines.server.ts';
import {buildProdigiOrderFromShopify} from '../app/lib/sky/fulfilment.ts';
import {Easel} from '../app/lib/sky/paint/canvas.ts';
import {keepCartPicture, paintCartPicture} from '../app/lib/sky/paint/cartPicture.ts';
import {composePainting, positionsFor} from '../app/lib/sky/paint/composition.ts';
import {describePainting} from '../app/lib/sky/paint/describe.ts';
import {paint} from '../app/lib/sky/paint/painter.ts';
import {renderPaintingPdf} from '../app/lib/sky/paint/pdf.server.ts';
import {BRIGHT_STARS} from '../app/lib/sky/paint/starNames.ts';
import {bestFacing} from '../app/lib/sky/paint/view.ts';
import {
  canonicalSkyParams,
  fromCartAttributes,
  parseCanonicalSkyParams,
  SKY_LAND_IDS,
  SKY_PEOPLE_IDS,
  toCartAttributes,
  validatePaintedParams,
} from '../app/lib/sky/params.ts';
import {decodeSkyToken, encodeSkyToken} from '../app/lib/sky/sign.server.ts';
import {loadSkyCatalogSync} from './lib/sky-catalog.mjs';

const SECRET = 'test-secret-at-least-32-characters-long!!';
const catalog = loadSkyCatalogSync();
const base = {
  date: '2019-06-14',
  time: '22:40',
  lat: 48.8566,
  lon: 2.3522,
  tz: 'Europe/Paris',
  place: 'Paris, France',
  title: 'The night we met',
  land: 'water',
  people: 'two',
  facing: 170,
  marks: 'lines',
};
const valid = (change = {}) => {
  const result = validatePaintedParams({...base, ...change});
  assert.ok(result.ok, result.error);
  return result.params;
};
const painting = (change, size = '8x10') =>
  composePainting({params: valid(change), size, catalog});

/** Every mark the brush leaves, as one fingerprint. */
function marks(picture, options) {
  const hash = createHash('sha256');
  let count = 0;
  const note = (path, length, ...rest) => {
    count += 1;
    hash.update(Array.from(path).slice(0, length).join() + rest.join());
  };
  const surface = {fill: note, line: note};
  const work = paint(picture, surface, {bristles: 1, ...options});
  while (!work.next().done);
  return {count, print: hash.digest('hex')};
}

test('a painting survives the link, the token and the cart unchanged', async () => {
  const params = valid({marks: 'time,lines'});
  const canonical = canonicalSkyParams(params);
  assert.match(canonical, /^v=3&/);
  assert.deepEqual(parseCanonicalSkyParams(canonical).params, params);

  const token = await encodeSkyToken(params, SECRET);
  assert.deepEqual((await decodeSkyToken(token, SECRET)).params, params);
  assert.equal((await decodeSkyToken(token, `${SECRET}!`)).ok, false);

  const signed = await signSkyCartLines(
    [{merchandiseId: 'x', quantity: 1, attributes: toCartAttributes(params)}],
    SECRET,
  );
  const line = signed.lines[0].attributes;
  assert.deepEqual(fromCartAttributes(line).params, params);
  // What the buyer reads in the cart and in the order.
  const read = Object.fromEntries(line.map(({key, value}) => [key, value]));
  assert.equal(read.Title, 'The night we met');
  assert.equal(read.Picture, 'Over water, looking south');
  assert.equal(read.Figures, 'Two people');
  assert.ok(!Object.keys(read).some((key) => /theme|layout/i.test(key)));
});

test('a paid painting goes to the printer with its own print file', async () => {
  const params = valid();
  const signed = await signSkyCartLines(
    [{merchandiseId: 'x', quantity: 1, attributes: toCartAttributes(params)}],
    SECRET,
  );
  const built = await buildProdigiOrderFromShopify(
    {
      id: 1,
      name: '#1',
      email: 'buyer@example.com',
      shipping_address: {
        name: 'A Buyer',
        address1: 'Street 1',
        city: 'Nicosia',
        zip: '1010',
        country_code: 'CY',
      },
      line_items: [
        {
          id: 2,
          sku: 'CM-SKY-8X10-UNF',
          quantity: 1,
          properties: signed.lines[0].attributes.map(({key, value}) => ({
            name: key,
            value,
          })),
        },
      ],
    },
    {origin: 'https://shop.example', secret: SECRET},
  );
  const text = JSON.stringify(built);
  const token = text.match(/api\/sky-print\/([^"?]+)\.pdf\?size=8x10/)?.[1];
  assert.ok(token, text.slice(0, 400));
  assert.deepEqual((await decodeSkyToken(token, SECRET)).params, params);
});

test('unknown land, people, marks or directions are refused', () => {
  for (const change of [
    {land: 'desert'},
    {people: 'crowd'},
    {marks: 'grid'},
    {facing: 'south'},
    {facing: -1},
    {facing: 360},
    {facing: 12.5},
  ]) {
    assert.equal(
      validatePaintedParams({...base, ...change}).ok,
      false,
      JSON.stringify(change),
    );
  }
});

test('the same sky is painted the same way, whoever stands under it', () => {
  const water = painting();
  const whole = marks(water);
  assert.ok(whole.count > 20000, `${whole.count} marks`);
  assert.equal(marks(painting({title: 'Other words'})).print, whole.print);

  const sky = marks(water, {part: 'sky'});
  const land = marks(water, {part: 'land'});
  assert.equal(sky.count + land.count, whole.count);
  const family = painting({land: 'hills', people: 'family'});
  assert.equal(marks(family, {part: 'sky'}).print, sky.print);
  assert.notEqual(marks(family, {part: 'land'}).print, land.print);
  assert.notEqual(marks(painting({time: '22:45'}), {part: 'sky'}).print, sky.print);
});

test('every land and company can be painted, day and night, north and south', () => {
  const places = [
    {},
    {time: '13:30', facing: 180},
    {lat: -33.8688, lon: 151.2093, tz: 'Australia/Sydney', time: '05:40', facing: 0},
    {lat: 69.6492, lon: 18.9553, tz: 'Europe/Oslo', time: '00:30', facing: 359},
    {lat: 90, lon: 0, tz: 'UTC', time: '12:00', facing: 90},
  ];
  let index = 0;
  for (const land of SKY_LAND_IDS) {
    for (const people of SKY_PEOPLE_IDS) {
      const picture = painting({...places[index % places.length], land, people});
      index += 1;
      const check = (path, length) => {
        for (let i = 0; i < length; i++) {
          if (!Number.isFinite(path[i])) throw new Error(`${land} ${people}: ${path[i]}`);
        }
      };
      const work = paint(picture, {fill: check, line: check}, {bristles: 1});
      while (!work.next().done);
      assert.match(describePainting(picture), /^Looking (north|east|south|west)/);
    }
  }
});

test('the example on the easel is what the page paints for that night', () => {
  const source = readFileSync('app/components/SkyConfigurator.tsx', 'utf8');
  const example = source.slice(source.indexOf('const EXAMPLE = {'));
  const params = valid();
  assert.match(example, new RegExp(`date: '${params.date}'`));
  assert.match(example, new RegExp(`time: '${params.time}'`));
  const facing = Number(example.match(/facing: (\d+)/)[1]);
  assert.equal(facing, bestFacing(positionsFor(params, catalog)));
});

test('the first view has the light in it', () => {
  // Paris that night: the Moon by dark, the Sun by day.
  const facing = (time) => bestFacing(positionsFor(valid({time}), catalog));
  assert.ok(painting({time: '01:30', facing: facing('01:30')}).inPicture.includes('the Moon'));
  assert.ok(painting({time: '13:30', facing: facing('13:30')}).inPicture.includes('the Sun'));
});

test('named stars stand where the star catalogue has them', () => {
  const rad = Math.PI / 180;
  for (const [name, ra, dec] of BRIGHT_STARS) {
    let nearest = Infinity;
    for (let i = 0; i < catalog.stars.length; i += 3) {
      const [r, d, mag] = [catalog.stars[i], catalog.stars[i + 1], catalog.stars[i + 2]];
      if (mag > 2.2) break;
      const apart = Math.acos(
        Math.min(
          1,
          Math.sin(d * rad) * Math.sin(dec * rad) +
            Math.cos(d * rad) * Math.cos(dec * rad) * Math.cos((r - ra) * rad),
        ),
      );
      nearest = Math.min(nearest, apart / rad);
    }
    assert.ok(nearest < 0.1, `${name}: ${nearest.toFixed(2)}° from any bright star`);
  }
});

test('the print file has the sheet, the words and every stroke', async () => {
  const fonts = {
    regular: new Uint8Array(readFileSync('public/fonts/EBGaramond-Regular.ttf')),
    italic: new Uint8Array(readFileSync('public/fonts/EBGaramond-Italic.ttf')),
  };
  const createdAt = new Date('2019-06-14T00:00:00Z');
  for (const [size, w, h] of [
    ['8x10', 576, 720],
    ['20x24', 1440, 1728],
  ]) {
    const render = () =>
      renderPaintingPdf({
        painting: painting({title: 'Ωμέγα & Жизнь'}, size),
        size,
        fonts,
        createdAt,
      });
    const pdf = Buffer.from(await render());
    const text = pdf.toString('latin1');
    assert.match(text, new RegExp(`/MediaBox \\[ ?0 0 ${w} ${h} ?\\]`), size);
    assert.match(text, /EBGaramond/);
    assert.ok(pdf.byteLength < 8e6, `${size}: ${pdf.byteLength} bytes`);
    // The biggest stream is the painting: tens of thousands of strokes.
    let strokes = 0;
    for (let at = text.indexOf('stream\n'); at >= 0; at = text.indexOf('stream\n', at + 7)) {
      if (text.slice(at - 3, at) === 'end') continue;
      try {
        const body = inflateSync(pdf.subarray(at + 7)).toString('latin1');
        strokes = Math.max(strokes, (body.match(/\bS\b|\bf\b/g) ?? []).length);
      } catch {
        // A font or an object table.
      }
    }
    assert.ok(strokes > 20000, `${size}: ${strokes} strokes in the file`);
    assert.ok(Buffer.from(await render()).equals(pdf), `${size}: the same file twice`);
  }
});

/** A page without pixels: canvases that take every stroke, frames by hand. */
function fakePage(t) {
  const context = new Proxy({}, {get: () => () => {}, set: () => true});
  const canvas = (width = 0, height = 0) => ({
    width,
    height,
    getContext: () => context,
  });
  let waiting = [];
  let frames = 0;
  const before = {window: globalThis.window, document: globalThis.document};
  globalThis.window = {
    requestAnimationFrame: (run) => waiting.push(run),
    cancelAnimationFrame: () => {},
    setTimeout: () => 0,
    clearTimeout: () => {},
  };
  globalThis.document = {createElement: () => canvas()};
  t.after(() => Object.assign(globalThis, before));
  // The clock stands still: only the pace decides how long a painting takes.
  t.mock.method(performance, 'now', () => 1000);
  return {
    canvas,
    framesUntil(finished) {
      while (!finished() && frames < 2000) {
        const run = waiting;
        waiting = [];
        frames += 1;
        for (const step of run) step();
      }
      return frames;
    },
  };
}

test('a sky is painted slowly where it is watched, at once where it is not', (t) => {
  for (const [instant, least, most] of [
    [false, 60, 400],
    [true, 1, 4],
  ]) {
    const page = fakePage(t);
    let done = false;
    const picture = painting();
    const easel = new Easel(page.canvas(576, 720), () => (done = true));
    easel.paint(picture, {sky: 'a', picture: 'a'}, {instant});
    const frames = page.framesUntil(() => done);
    assert.ok(done && frames >= least && frames <= most, `${instant}: ${frames}`);
    t.mock.restoreAll();
  }
});

test('the cart shows at once what the studio has just painted', (t) => {
  const page = fakePage(t);
  const params = valid({date: '2020-08-01'});
  keepCartPicture(params, painting({date: '2020-08-01'}), page.canvas(1152, 1440));
  const answers = [];
  // What the cart line says: the words don't matter for the small picture.
  paintCartPicture(
    page.canvas(176, 220),
    toCartAttributes(valid({date: '2020-08-01', title: 'Another title'})),
    (painted) => answers.push(painted),
  );
  assert.deepEqual(answers, [true]);
  // A line that is no painting keeps the shop's own picture.
  paintCartPicture(page.canvas(176, 220), [{key: 'Size', value: '8x10'}], (painted) =>
    answers.push(painted),
  );
  assert.deepEqual(answers, [true, false]);
});
