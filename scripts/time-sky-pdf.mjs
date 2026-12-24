#!/usr/bin/env node
/* eslint-disable no-console */
// Local render timing of the bigger print. Budget: < 2 s per render (Oxygen
// runs the same V8 code).
//
//   node scripts/time-sky-pdf.mjs
import {readFileSync} from 'node:fs';
import {composePainting} from '../app/lib/sky/paint/composition.ts';
import {renderPaintingPdf} from '../app/lib/sky/paint/pdf.server.ts';
import {validatePaintedParams} from '../app/lib/sky/params.ts';
import {loadSkyCatalogSync} from './lib/sky-catalog.mjs';

const size = '20x24';
const catalog = loadSkyCatalogSync();
const fonts = {
  regular: new Uint8Array(readFileSync('public/fonts/EBGaramond-Regular.ttf')),
  italic: new Uint8Array(readFileSync('public/fonts/EBGaramond-Italic.ttf')),
};
const {params} = validatePaintedParams({
  date: '2019-06-14',
  time: '22:40',
  lat: 48.8566,
  lon: 2.3522,
  tz: 'Europe/Paris',
  place: 'Paris, France',
  title: 'The night we met',
  land: 'water',
  people: 'family',
  facing: 170,
  marks: 'lines,time',
});
const times = [];
let bytes = 0;
for (let i = 0; i < 6; i++) {
  const start = performance.now();
  const pdf = await renderPaintingPdf({
    painting: composePainting({params, size, catalog}),
    size,
    fonts,
    createdAt: new Date(0),
  });
  times.push(performance.now() - start);
  bytes = pdf.byteLength;
}
const warm = times.slice(1).sort((a, b) => a - b);
console.log(
  `${size} painting: ${(bytes / 1e6).toFixed(1)} MB; first ${times[0].toFixed(0)} ms; then ${warm[2].toFixed(0)} ms`,
);
if (warm[2] > 2000) process.exitCode = 1;
/* eslint-enable no-console */
