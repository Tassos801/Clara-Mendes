#!/usr/bin/env node
/* eslint-disable no-console */

// Paints the pictures of /your-sky with the same painter that makes the
// print: the example on the easel, the choices, the occasions, the hours and
// the framed print of the page's head and the shop, and the two prints on Our
// Story's wall on a phone (same wall, same frame). Deterministic; the files
// are committed under public/images/. Needs Google Chrome (CHROME_PATH).
//
//   npm run sky:feature:images            all of them
//   npm run sky:feature:images -- pick    only files whose name has "pick"

import {mkdirSync, statSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';
import {
  ART_HEIGHT,
  ART_WIDTH,
  buildFrameSections,
  FRAME_FACE_PX,
} from './generate-classic-frame-mockups.mjs';
import {chromePictures} from './lib/chrome-pictures.mjs';
import {paintingFor, paintingSvg} from './lib/sky-painting.mjs';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);
const images = path.join(repoRoot, 'public', 'images');
const rail = path.join(images, 'line-rail');
const outDir = path.join(images, 'your-sky');
mkdirSync(outDir, {recursive: true});
const only = process.argv[2] ?? '';

const PARIS = {lat: 48.8566, lon: 2.3522, tz: 'Europe/Paris', place: 'Paris, France'};
const LISBON = {lat: 38.7223, lon: -9.1393, tz: 'Europe/Lisbon', place: 'Lisbon, Portugal'};
const SANTORINI = {lat: 36.3932, lon: 25.4615, tz: 'Europe/Athens', place: 'Santorini, Greece'};
const NICOSIA = {lat: 35.1856, lon: 33.3823, tz: 'Asia/Nicosia', place: 'Nicosia, Cyprus'};

const MET = {...PARIS, date: '2019-06-14', time: '22:40', title: 'The night we met', people: 'two'};
const BORN = {...LISBON, date: '2023-03-02', time: '06:10', title: 'The morning she was born', people: 'family', land: 'hills'};
const YES = {...SANTORINI, date: '2021-09-18', time: '20:30', title: 'Where you said yes', people: 'two'};
const HOME = {...NICOSIA, date: '2024-01-20', time: '22:00', title: 'Our first home', people: 'none', land: 'hills'};

/** The painting alone, a hair inside its hand-painted edge. */
const inside = ({box}) => [
  box.x0,
  box.y0,
  box.x1 - box.x0,
  box.y1 - box.y0,
];
/** The same, 4:5. */
const pictureOnly = ({box}) => {
  const h = box.y1 - box.y0 - 8;
  return [(box.x0 + box.x1 - h * 0.8) / 2, box.y0 + 4, h * 0.8, h];
};
const around = (painting, side, w, h, rise = 0) => {
  const {box} = painting;
  const x = side === 'left' ? box.x0 + 122 : box.x1 - 122;
  return [x - w / 2, box.y1 - h - rise, w, h];
};

/** name → {sky, crop?, sheet?, widths, quality?} */
const PICTURES = {
  example: {sky: MET, crop: inside, sheet: false, widths: [640, 1016]},
  // The shop's menu and, until their own is painted, the cart.
  small: {sky: MET, crop: pictureOnly, sheet: false, widths: [176, 360]},
  'painted-met': {sky: MET, widths: [480, 800]},
  'painted-born': {sky: BORN, widths: [480, 800]},
  'painted-yes': {sky: YES, widths: [480, 800]},
  'pick-water': {
    sky: {...MET, people: 'none'},
    crop: ({box}) => [box.x0 + 60, box.y1 - 216, 384, 216],
    sheet: false,
    widths: [480],
  },
  'pick-hills': {
    sky: {...MET, people: 'none', land: 'hills'},
    crop: ({box}) => [box.x0 + 60, box.y1 - 216, 384, 216],
    sheet: false,
    widths: [480],
  },
  ...Object.fromEntries(
    ['none', 'one', 'two', 'family'].map((people) => [
      `pick-${people}`,
      {
        sky: {...MET, people},
        crop: (painting) => around(painting, 'right', 132, 132, 4),
        sheet: false,
        widths: [300],
      },
    ]),
  ),
  ...Object.fromEntries(
    [
      ['dawn', '05:20'],
      ['day', '13:30'],
      ['dusk', '22:40'],
      ['night', '01:30'],
    ].map(([hour, time]) => [
      `hour-${hour}`,
      {
        sky: {...MET, time, people: 'none'},
        crop: inside,
        sheet: false,
        widths: [360, 640],
      },
    ]),
  ),
  // As close as the nose comes to a 20 × 24 in print.
  closeup: {
    sky: {...HOME, people: 'two'},
    crop: ({moon}) => [moon.x - 150, moon.y - 62, 320, 160],
    sheet: false,
    widths: [800, 1440],
  },
  // The same on a phone, where the picture stands above its words.
  'closeup-phone': {
    sky: {...HOME, people: 'two'},
    crop: ({moon}) => [moon.x - 104, moon.y - 92, 208, 220],
    sheet: false,
    widths: [720, 1080],
  },
};

const jobs = Object.entries(PICTURES)
  .filter(([name]) => name.includes(only))
  .map(([name, picture]) => {
    const painting = paintingFor({land: 'water', ...picture.sky});
    const {svg, crop} = paintingSvg(painting, {
      crop: picture.crop?.(painting),
      sheet: picture.sheet,
    });
    return {name, svg, crop, widths: picture.widths};
  });
const PRINTS = {'framed-print': YES, christmas: MET};
const prints = Object.entries(PRINTS).filter(([name]) => name.includes(only));
for (const [name, sky] of prints) {
  const {svg, crop} = paintingSvg(paintingFor({land: 'water', ...sky}));
  jobs.push({name, svg, crop, widths: [ART_WIDTH], print: true});
}

const shots = await chromePictures(
  jobs.map(({svg, crop: [, , w, h], widths}) => {
    const width = Math.max(...widths);
    return {svg, width, height: Math.round((width * h) / w)};
  }),
);

const save = async (image, file, quality = 76) => {
  await image.jpeg({quality, mozjpeg: true}).toFile(file);
  console.log(
    path.relative(repoRoot, file),
    `${Math.round(statSync(file).size / 1024)} KB`,
  );
};

const saveWidths = async (image, file, widths) => {
  const png = await image.png().toBuffer();
  for (const width of widths) {
    await save(sharp(png).resize({width}), `${file}.w${width}.jpg`, 78);
  }
};

const sheets = {};
for (const [index, {name, widths, print}] of jobs.entries()) {
  if (print) {
    sheets[name] = shots[index];
    continue;
  }
  for (const width of widths) {
    await save(
      sharp(shots[index]).resize({width}),
      name === 'small' && width === 360
        ? path.join(rail, 'your-sky-painted.jpg')
        : path.join(outDir, `${name}.w${width}.jpg`),
      width > 900 ? 70 : 74,
    );
  }
}

/** The sheet in Prodigi's natural classic frame, as the frame mockups. */
async function framed(sheet) {
  const art = await sharp(sheet)
    .resize(ART_WIDTH, ART_HEIGHT, {fit: 'cover'})
    .removeAlpha()
    .png()
    .toBuffer();
  const sections = await buildFrameSections();
  const f = FRAME_FACE_PX;
  const right = f + ART_WIDTH;
  const bottom = f + ART_HEIGHT;
  return sharp({
    create: {
      width: ART_WIDTH + f * 2,
      height: ART_HEIGHT + f * 2,
      channels: 4,
      background: {r: 0, g: 0, b: 0, alpha: 0},
    },
  })
    .composite([
      {input: art, left: f, top: f},
      {input: sections.topLeft, left: 0, top: 0},
      {input: sections.top, left: f, top: 0},
      {input: sections.topRight, left: right, top: 0},
      {input: sections.left, left: 0, top: f},
      {input: sections.right, left: right, top: f},
      {input: sections.bottomLeft, left: 0, top: bottom},
      {input: sections.bottom, left: f, top: bottom},
      {input: sections.bottomRight, left: right, top: bottom},
    ])
    .png()
    .toBuffer();
}

/** Framed prints on the sage wall of the story page, light from the left. */
async function onWall(
  prints,
  {width, height, printHeight, y, wall = {left: 160, top: 60, width: 1500, height: 937}},
) {
  const room = await sharp(
    path.join(images, 'backdrops', 'our-story-light.w2560.jpg'),
  )
    .extract(wall)
    .resize(width, height, {fit: 'cover'})
    .toBuffer();
  const layers = [];
  for (const {print, x} of prints) {
    const hung = await sharp(print).resize({height: printHeight}).png().toBuffer();
    const {width: w, height: h} = await sharp(hung).metadata();
    const left = Math.round(width * x - w / 2);
    const top = Math.round(height * y - h / 2);
    layers.push(
      {input: await shadow({w, h, left: left + 18, top: top + 26}, 0.5, 20), left: 0, top: 0},
      {input: await shadow({w, h, left: left + 3, top: top + 5}, 0.45, 5), left: 0, top: 0},
      {input: hung, left, top},
    );
  }
  return sharp(await sharp(room).composite(layers).png().toBuffer());

  // Two steps: sharp blurs before it composites, whatever the order.
  async function shadow({w, h, left, top}, alpha, blur) {
    const hard = await sharp({
      create: {width, height, channels: 4, background: {r: 30, g: 34, b: 26, alpha: 0}},
    })
      .composite([
        {
          input: {
            create: {
              width: w,
              height: h,
              channels: 4,
              background: {r: 30, g: 34, b: 26, alpha},
            },
          },
          left,
          top,
        },
      ])
      .png()
      .toBuffer();
    return sharp(hard).blur(blur).png().toBuffer();
  }
}

if (sheets['framed-print']) {
  const print = await framed(sheets['framed-print']);
  const wide = await onWall([{print, x: 0.66}], {
    width: 1280,
    height: 800,
    printHeight: 700,
    y: 0.5,
  });
  await save(wide, path.join(outDir, 'framed-print.w1280.jpg'), 80);
  // A phone sees the print itself, not the wall beside it.
  const phone = await onWall([{print, x: 0.5}], {
    width: 1080,
    height: 1080,
    printHeight: 960,
    y: 0.485,
  });
  await saveWidths(phone, path.join(outDir, 'framed-print-phone'), [720, 1080]);
}

if ('our-story-wall'.includes(only)) {
  const work = async (file) =>
    framed(await sharp(path.join(images, 'product-art', file)).png().toBuffer());
  const wall = await onWall(
    [
      {print: await work('sunlit-mosaic/sunlit-mosaic-01.webp'), x: 0.275},
      {print: await work('neo-deco/neo-deco-02.webp'), x: 0.725},
    ],
    {
      width: 1080,
      height: 720,
      printHeight: 560,
      y: 0.485,
      // Left of the lamp.
      wall: {left: 100, top: 60, width: 1350, height: 900},
    },
  );
  await saveWidths(wall, path.join(images, 'our-story', 'wall-phone'), [720, 1080]);
}
/**
 * The Christmas picture of the shop's menu: its frame, candle and fir stay,
 * the print inside is ours. The room's light on the old print is kept by
 * dividing out its paper and blurring what was drawn on it.
 */
async function inChristmasFrame(sheet) {
  const file = path.join(repoRoot, 'scripts', 'data', 'your-sky-christmas-room.jpg');
  const size = 360;
  const inner = {left: 63, top: 34, width: 235, height: 296};
  const light = await sharp(file)
    .extract(inner)
    .median(15)
    .blur(14)
    .removeAlpha()
    .raw()
    .toBuffer();
  const art = await sharp(sheet)
    .resize(inner.width, inner.height, {fit: 'fill', kernel: 'lanczos3'})
    .removeAlpha()
    .raw()
    .toBuffer();
  const paper = [248, 236, 218];
  for (let i = 0; i < art.length; i++) {
    art[i] = Math.min(255, (art[i] * light[i]) / paper[i % 3]);
  }
  const print = await sharp(art, {
    raw: {width: inner.width, height: inner.height, channels: 3},
  })
    .png()
    .toBuffer();
  return sharp(file)
    .resize(size, size)
    .composite([{input: print, left: inner.left, top: inner.top}]);
}

if (sheets.christmas) {
  const picture = await inChristmasFrame(sheets.christmas);
  await save(
    sharp(await picture.png().toBuffer()),
    path.join(rail, 'your-sky-painted-christmas.jpg'),
    82,
  );
}
/* eslint-enable no-console */
