#!/usr/bin/env node
/* eslint-disable no-console */

/**
 * Room photos of the framed prints and canvases, from what we already have:
 * the empty room photographs of `scripts/assets/print-room-mockups` and the
 * product's own print file. The artwork is the file that prints, never
 * redrawn, and it hangs at its true size (centimetres of the room below).
 *
 *   node scripts/build-wall-scenes.mjs <collection> --out <folder>
 *       [--family framed-print,canvas] [--launches <folder>]
 *
 * Writes `<out>/<family>/<handle>.jpg`. The folder of a family's scenes is
 * `<launches>/<collection>/<family>/scene`, where
 * `node scripts/product.mjs media` finds them.
 */

import {mkdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

import sharp from 'sharp';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rooms = path.join(repoRoot, 'scripts', 'assets', 'print-room-mockups');
const FRAME_PHOTO = path.join(
  repoRoot,
  'scripts/assets/classic-frame/prodigi-natural-classic-frame.png',
);
const OUTPUT = {width: 1200, height: 1500};

/**
 * The room each family hangs in. `perCm` is the room's scale in the source
 * photograph (a sideboard's bowl, a pillow); `view` is the part of the
 * photograph shown, as shares of its width and height, 4:5 like the whole.
 */
export const WALL_ROOMS = {
  'framed-print': {room: 'living-room', perCm: 7.4, view: {left: 0.12, top: 0.08, size: 0.75}},
  canvas: {room: 'bedroom', perCm: 7.8, view: {left: 0.11, top: 0.02, size: 0.77}},
};

/** What hangs, in centimetres: a 16 × 20 in print, its frame's 20 mm face. */
export const PRINT_CM = {short: 40.6, long: 50.8};
export const FRAME_FACE_CM = 2;

/** The room's height at which furniture starts, as a share: art stays above. */
async function wallBottom(source) {
  // The wall is smooth: the first row, from the top, with a strong edge.
  const width = 200;
  const {data, info} = await sharp(source)
    .resize(width)
    .greyscale()
    .blur(1.2)
    .raw()
    .toBuffer({resolveWithObject: true});
  const row = (y) => {
    let change = 0;
    for (let x = 60; x < 140; x += 1)
      change += Math.abs(data[(y + 3) * width + x] - data[y * width + x]);
    return change / 80;
  };
  for (let y = Math.round(info.height * 0.3); y < info.height - 4; y += 1)
    if (row(y) > 9) return y / info.height;
  return 0.6;
}

/** The supplier's frame photo, cut to the print's shape: corners keep. */
export async function frameAround(sheet, {width, height, face}) {
  const photo = sharp(FRAME_PHOTO).ensureAlpha();
  const {data, info} = await photo.raw().toBuffer({resolveWithObject: true});
  const at = (x, y) => (y * info.width + x) * 4;
  const wood = (x, y) => {
    const i = at(x, y);
    return data[i + 3] > 200 && data[i] - data[i + 2] > 14;
  };
  const mid = Math.round(info.width / 2);
  const middle = Math.round(info.height / 2);
  const first = (test, from, step) => {
    let value = from;
    while (!test(value)) value += step;
    return value;
  };
  const left = first((x) => wood(x, middle), 0, 1);
  const right = first((x) => wood(x, middle), info.width - 1, -1);
  const top = first((y) => wood(mid, y), 0, 1);
  const bottom = first((y) => wood(mid, y), info.height - 1, -1);
  let bar = 0;
  while (wood(left + bar, middle) || bar < 20) bar += 1;

  // One rail of the photo per side, cut with mitred ends.
  const rail = async (box, turn, long, side) => {
    const strip = await sharp(FRAME_PHOTO)
      .extract(box)
      .flatten({background: '#c9b79b'})
      .rotate(turn)
      .toBuffer();
    const mitre = {
      top: `0,0 ${long},0 ${long - face},${face} ${face},${face}`,
      bottom: `${face},0 ${long - face},0 ${long},${face} 0,${face}`,
      left: `0,0 ${face},${face} ${face},${long - face} 0,${long}`,
      right: `${face},0 ${face},${long} 0,${long - face} 0,${face}`,
    }[side];
    const flat = side === 'top' || side === 'bottom';
    const size = flat ? {width: long, height: face} : {width: face, height: long};
    return sharp(strip)
      .resize(size.width, size.height, {fit: 'fill'})
      .composite([
        {
          input: Buffer.from(
            `<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}"><polygon points="${mitre}" fill="#fff"/></svg>`,
          ),
          blend: 'dest-in',
        },
      ])
      .png()
      .toBuffer();
  };
  const upright = {top: top + bar, height: bottom - top - bar * 2, width: bar};
  const level = {left: left + bar, width: right - left - bar * 2, height: bar};
  const [north, south, west, east] = await Promise.all([
    rail({...level, top}, 0, width, 'top'),
    rail({...level, top: bottom - bar}, 0, width, 'bottom'),
    rail({...upright, left}, 0, height, 'left'),
    rail({...upright, left: right - bar}, 0, height, 'right'),
  ]);
  const inside = {width: width - face * 2, height: height - face * 2};
  const print = await sharp(sheet)
    .resize(inside.width, inside.height, {fit: 'fill', kernel: 'lanczos3'})
    .toBuffer();
  // The frame stands a little in front of the paper: its shade on the sheet.
  const shade = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs>` +
      `<linearGradient id="a" x2="0" y2="1"><stop stop-color="#2a1c0c" stop-opacity=".34"/><stop offset="1" stop-color="#2a1c0c" stop-opacity="0"/></linearGradient>` +
      `<linearGradient id="b"><stop stop-color="#2a1c0c" stop-opacity=".3"/><stop offset="1" stop-color="#2a1c0c" stop-opacity="0"/></linearGradient></defs>` +
      `<rect x="${face}" y="${face}" width="${inside.width}" height="${Math.round(face * 0.55)}" fill="url(#a)"/>` +
      `<rect x="${face}" y="${face}" width="${Math.round(face * 0.5)}" height="${inside.height}" fill="url(#b)"/>` +
      `<rect x=".5" y=".5" width="${width - 1}" height="${height - 1}" fill="none" stroke="#5b4326" stroke-opacity=".45"/>` +
      `<rect x="${face - 0.5}" y="${face - 0.5}" width="${inside.width + 1}" height="${inside.height + 1}" fill="none" stroke="#3b2a15" stroke-opacity=".5"/></svg>`,
  );
  return sharp({create: {width, height, channels: 4, background: '#0000'}})
    .composite([
      {input: print, left: face, top: face},
      {input: north, left: 0, top: 0},
      {input: south, left: 0, top: height - face},
      {input: west, left: 0, top: 0},
      {input: east, left: width - face, top: 0},
      {input: shade, left: 0, top: 0},
    ])
    .png()
    .toBuffer();
}

/** A canvas seen from the front, its edges just turning away. */
async function canvasFace(file, {width, height}) {
  const edge = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
      `<rect x="0" y="0" width="${width}" height="2" fill="#fff" fill-opacity=".28"/>` +
      `<rect x="${width - 3}" y="0" width="3" height="${height}" fill="#000" fill-opacity=".26"/>` +
      `<rect x="0" y="${height - 3}" width="${width}" height="3" fill="#000" fill-opacity=".3"/></svg>`,
  );
  return sharp(await sharp(file).resize(width, height, {fit: 'fill', kernel: 'lanczos3'}).toBuffer())
    .composite([{input: edge}])
    .png()
    .toBuffer();
}

/** The wall's own light on the piece: a blurred copy of the wall, evened. */
export async function lightOn(room, box) {
  const wall = await sharp(room).extract(box).blur(40).removeAlpha().toBuffer();
  const {channels} = await sharp(wall).stats();
  const brightest = Math.max(...channels.map((channel) => channel.mean));
  // White paper in this room: near white, with a third of the wall's tint.
  const gain = channels.map((channel) => (238 / channel.mean) * (0.67 + 0.33 * (channel.mean / brightest)));
  return sharp(wall).linear(gain, [0, 0, 0]).png().toBuffer();
}

export async function buildWallScene({family, orientation, printFile, roomFile}) {
  const setting = WALL_ROOMS[family];
  const source = await readFile(roomFile);
  const meta = await sharp(source).metadata();
  const view = {
    left: Math.round(setting.view.left * meta.width),
    top: Math.round(setting.view.top * meta.height),
    width: Math.round(setting.view.size * meta.width),
    height: Math.round(setting.view.size * meta.width * 1.25),
  };
  view.height = Math.min(view.height, meta.height - view.top);
  const zoom = OUTPUT.width / view.width;
  const room = await sharp(source)
    .extract(view)
    .resize(OUTPUT.width, OUTPUT.height, {fit: 'cover', position: 'top', kernel: 'lanczos3'})
    .removeAlpha()
    .toBuffer();

  const perCm = setting.perCm * zoom;
  const extra = family === 'framed-print' ? FRAME_FACE_CM * 2 : 0;
  const long = Math.round((PRINT_CM.long + extra) * perCm);
  const short = Math.round((PRINT_CM.short + extra) * perCm);
  const [width, height] = orientation === 'landscape' ? [long, short] : [short, long];
  const furniture = ((await wallBottom(source)) * meta.height - view.top) * zoom;
  const left = Math.round((OUTPUT.width - width) / 2);
  const top = Math.max(70, Math.round((furniture - height) * 0.46));
  const box = {left, top, width, height};

  const piece =
    family === 'framed-print'
      ? await frameAround(printFile, {width, height, face: Math.round(FRAME_FACE_CM * perCm)})
      : await canvasFace(printFile, {width, height});
  const lit = await sharp(piece)
    .composite([{input: await lightOn(room, box), blend: 'multiply'}])
    .png()
    .toBuffer();

  // Light comes from the upper left in every room: one wide shade, one close.
  const deep = family === 'canvas' ? 1.25 : 1;
  const shades = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${OUTPUT.width}" height="${OUTPUT.height}"><defs>` +
      `<filter id="w" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${20 * deep}"/></filter>` +
      `<filter id="c" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${4.5 * deep}"/></filter></defs>` +
      `<rect x="${left + 14 * deep}" y="${top + 24 * deep}" width="${width}" height="${height}" fill="#2b2218" fill-opacity=".3" filter="url(#w)"/>` +
      `<rect x="${left + 4 * deep}" y="${top + 7 * deep}" width="${width}" height="${height}" fill="#2b2218" fill-opacity=".42" filter="url(#c)"/></svg>`,
  );
  return {
    box,
    furniture,
    image: await sharp(room)
      .composite([{input: shades}, {input: lit, left, top}])
      .jpeg({quality: 90, chromaSubsampling: '4:4:4'})
      .toBuffer(),
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const option = (name, fallback) => {
    const index = process.argv.indexOf(`--${name}`);
    return index > 0 ? process.argv[index + 1] : fallback;
  };
  const collection = process.argv[2];
  const out = option('out');
  const launches = option('launches', path.join(repoRoot, 'output', 'launches'));
  const families = option('family', 'framed-print,canvas').split(',');
  if (!collection || collection.startsWith('--') || !out)
    throw new Error('Usage: node scripts/build-wall-scenes.mjs <collection> --out <folder>');
  const read = async (file) => JSON.parse(await readFile(path.join(repoRoot, 'data', file), 'utf8'));
  const [{products}, prints] = await Promise.all([
    read('art-product-catalog.json'),
    read('print-catalog.json'),
  ]);
  const {prints: works} = prints.collections.find(({slug}) => slug === collection);
  const jobs = products.filter(
    (product) =>
      product.collection === collection &&
      product.released &&
      families.includes(product.family),
  );
  for (const product of jobs) {
    const {room} = WALL_ROOMS[product.family];
    const work = works.find(({slug}) => slug === product.print);
    const {backgroundFile} = work.rooms.find(({key}) => key === room);
    const scene = await buildWallScene({
      family: product.family,
      orientation: product.orientation,
      printFile: path.join(launches, ...product.assets.print.path.split('/')),
      roomFile: path.join(rooms, collection, backgroundFile),
    });
    const file = path.join(out, product.family, `${product.handle}.jpg`);
    await mkdir(path.dirname(file), {recursive: true});
    await writeFile(file, scene.image);
    console.log(
      `${product.handle}: ${scene.box.width}×${scene.box.height} px at ${scene.box.left},${scene.box.top}; furniture from ${Math.round(scene.furniture)}`,
    );
  }
}

/* eslint-enable no-console */
