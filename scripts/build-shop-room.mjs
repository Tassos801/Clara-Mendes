#!/usr/bin/env node
/* eslint-disable no-console */

/**
 * The shop page's one room: takes a photograph of a room with our throw,
 * cushion, mug and plant pot and an empty wall, gives the wall more height
 * and hangs the real framed print on it, at its true size in that room.
 *
 *   node scripts/build-shop-room.mjs <photo> <print file>
 *
 * The positions of the pieces are in `app/lib/shopRoom.ts`.
 */

import {writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

import sharp from 'sharp';

import {
  FRAME_FACE_CM,
  PRINT_CM,
  frameAround,
  lightOn,
} from './build-wall-scenes.mjs';

const WIDTH = 1536;
const HEIGHT = 1180;
/** More wall above the photograph: its own top part, turned over. */
const MORE_WALL = 230;
/** The wall's scale: the sofa's 45 cm cushion is a little nearer. */
const PER_CM = 6.3;
/** The middle of the sofa, and the top of the frame. */
const HANG = {middle: 672, top: 122};

const [photo, printFile] = process.argv.slice(2);
if (!photo || !printFile)
  throw new Error('Usage: node scripts/build-shop-room.mjs <photo> <print file>');

const room = await sharp(photo).removeAlpha().resize({width: WIDTH}).toBuffer();
const {height: roomHeight} = await sharp(room).metadata();
const above = await sharp(room)
  .extract({left: 0, top: 0, width: WIDTH, height: MORE_WALL})
  .flip()
  .toBuffer();
const tall = await sharp({
  create: {width: WIDTH, height: MORE_WALL + roomHeight, channels: 3, background: '#fff'},
})
  .composite([
    {input: above, left: 0, top: 0},
    {input: room, left: 0, top: MORE_WALL},
  ])
  .png()
  .toBuffer();
const whole = await sharp(tall)
  .extract({left: 0, top: 0, width: WIDTH, height: HEIGHT})
  .toBuffer();

const width = Math.round((PRINT_CM.long + FRAME_FACE_CM * 2) * PER_CM);
const height = Math.round((PRINT_CM.short + FRAME_FACE_CM * 2) * PER_CM);
const box = {left: Math.round(HANG.middle - width / 2), top: HANG.top, width, height};
const framed = await frameAround(printFile, {
  width,
  height,
  face: Math.round(FRAME_FACE_CM * PER_CM),
});
const lit = await sharp(framed)
  .composite([{input: await lightOn(whole, box), blend: 'multiply'}])
  .png()
  .toBuffer();
const shade = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}"><defs>` +
    `<filter id="w" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="13"/></filter>` +
    `<filter id="c"><feGaussianBlur stdDeviation="3"/></filter></defs>` +
    `<rect x="${box.left + 10}" y="${box.top + 16}" width="${width}" height="${height}" fill="#2b2218" fill-opacity=".26" filter="url(#w)"/>` +
    `<rect x="${box.left + 3}" y="${box.top + 5}" width="${width}" height="${height}" fill="#2b2218" fill-opacity=".38" filter="url(#c)"/></svg>`,
);
const picture = await sharp(whole)
  .composite([{input: shade}, {input: lit, left: box.left, top: box.top}])
  .png()
  .toBuffer();

const folder = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../public/images/shop-front',
);
for (const [name, size, quality] of [
  ['one-room.jpg', WIDTH, 80],
  ['one-room-800.jpg', 800, 78],
]) {
  const file = await sharp(picture)
    .resize({width: size})
    .jpeg({quality, mozjpeg: true, progressive: true})
    .toBuffer();
  await writeFile(path.join(folder, name), file);
  console.log(`${name}: ${Math.round(file.length / 1024)} kB`);
}
console.log(
  `frame at ${((box.left / WIDTH) * 100).toFixed(1)}%, ${((box.top / HEIGHT) * 100).toFixed(1)}%, ${((width / WIDTH) * 100).toFixed(1)}% × ${((height / HEIGHT) * 100).toFixed(1)}%`,
);

/* eslint-enable no-console */
