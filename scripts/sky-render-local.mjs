#!/usr/bin/env node
/* eslint-disable no-console */
// Render a sky to its print PDF locally for QA: the painting we sell, or,
// with --theme, a round map as orders from before 2027 have it.
//
//   node scripts/sky-render-local.mjs --date 2019-06-14 --time 22:40 \
//     --lat 48.8566 --lon 2.3522 --tz Europe/Paris --place "Paris, France" \
//     --title "The night we met" --land water --people two --size 8x10 \
//     --out output/sky/test.pdf      (west and south: --lon=-9.1393)
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname} from 'node:path';
import {parseArgs} from 'node:util';
import {composePainting, positionsFor} from '../app/lib/sky/paint/composition.ts';
import {renderPaintingPdf} from '../app/lib/sky/paint/pdf.server.ts';
import {bestFacing} from '../app/lib/sky/paint/view.ts';
import {validatePaintedParams, validateSkyParams} from '../app/lib/sky/params.ts';
import {renderSkyPdf} from '../app/lib/sky/pdf.server.ts';
import {computeSky} from '../app/lib/sky/scene.ts';
import {SKY_THEMES} from '../app/lib/sky/themes.ts';
import {loadSkyCatalogSync} from './lib/sky-catalog.mjs';

const {values: a} = parseArgs({
  options: {
    date: {type: 'string'},
    time: {type: 'string', default: '22:00'},
    lat: {type: 'string'},
    lon: {type: 'string'},
    tz: {type: 'string'},
    place: {type: 'string'},
    title: {type: 'string', default: ''},
    land: {type: 'string', default: 'water'},
    people: {type: 'string', default: 'none'},
    marks: {type: 'string', default: 'lines'},
    /** Degrees from north; left out, the brightest view. */
    facing: {type: 'string'},
    theme: {type: 'string'},
    size: {type: 'string', default: '8x10'},
    out: {type: 'string', default: 'output/sky/render.pdf'},
  },
});
const fail = (message) => {
  console.error(message);
  process.exit(1);
};
const {size} = a;
if (!['8x10', '20x24'].includes(size)) fail('--size must be 8x10 or 20x24');

const catalog = loadSkyCatalogSync();
const fonts = {
  regular: new Uint8Array(readFileSync('public/fonts/EBGaramond-Regular.ttf')),
  italic: new Uint8Array(readFileSync('public/fonts/EBGaramond-Italic.ttf')),
};
const createdAt = new Date(`${a.date}T00:00:00Z`);
const checked = a.theme
  ? validateSkyParams(a)
  : validatePaintedParams({...a, facing: a.facing ?? 0});
if (!checked.ok) fail(checked.error);

let pdf;
if (a.theme) {
  pdf = await renderSkyPdf({
    scene: computeSky({params: checked.params, size, catalog}),
    theme: SKY_THEMES[checked.params.theme],
    fonts,
    plate: new Uint8Array(
      readFileSync(`public/sky/plates/${checked.params.theme}-${size}.jpg`),
    ),
    createdAt,
  });
} else {
  const positions = positionsFor(checked.params, catalog);
  const params = {
    ...checked.params,
    facing: a.facing ? checked.params.facing : bestFacing(positions),
  };
  pdf = await renderPaintingPdf({
    painting: composePainting({params, size, catalog, positions}),
    size,
    fonts,
    createdAt,
  });
}
mkdirSync(dirname(a.out), {recursive: true});
writeFileSync(a.out, pdf);
console.log(`${a.out} ${(pdf.byteLength / 1e6).toFixed(1)} MB`);
/* eslint-enable no-console */
