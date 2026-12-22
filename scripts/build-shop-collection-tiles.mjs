#!/usr/bin/env node

// Cuts the picture of each collection for the end of the shop page
// (/collections/all, "Or start with a collection").
//
//   node scripts/build-shop-collection-tiles.mjs
//
// A print collection shows a detail of one work, a clothing line its hoodie
// on the line's own ground. `box` is the detail as fractions of the source:
// left, top, width; the height follows from the 3:2 tile. The page crops the
// sides further where a tile is narrow, and the label covers the lower left, so
// what matters stands in the middle and high.
//
// Output (public/images/shop-front/collections): <slug>.jpg at 960 px and
// <slug>-560.jpg. JPEG, never WebP: Oxygen re-encodes WebP into bigger files.

import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

import sharp from 'sharp';

const images = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../public/images',
);
const out = path.join(images, 'shop-front/collections');

const TILES = {
  'floating-world': {
    source:
      'product-art/floating-world/sudden-shower-over-shin-ohashi-bridge-and-atake.sheet.webp',
    box: [0.19, 0.47, 0.62],
  },
  'sunlit-mosaic': {
    source: 'product-art/sunlit-mosaic/sunlit-mosaic-02.webp',
    box: [0, 0.14, 1],
  },
  'counter-diagonal': {
    source: 'clothing/counter-diagonal-collection-hero.jpg',
    box: [0.46, 0.12, 0.36],
  },
  'midnight-garden': {
    source: 'product-art/midnight-garden/midnight-garden-02.webp',
    box: [0.06, 0.02, 0.9],
  },
  'neo-deco': {
    source: 'product-art/neo-deco/neo-deco-02.webp',
    box: [0.04, 0.06, 0.92],
  },
  'circle-rhythm': {
    source: 'clothing/circle-rhythm-collection-hero.jpg',
    box: [0.475, 0.19, 0.36],
  },
  'light-and-silence': {
    source: 'product-art/light-and-silence/where-mist-rests.webp',
    box: [0, 0.12, 1],
  },
  'patina-blue': {
    source: 'product-art/patina-blue/patina-blue-02.webp',
    box: [0, 0.2, 1],
  },
  'scifi-cinema': {
    source: 'product-art/scifi-cinema/desert-signal.webp',
    box: [0, 0.06, 1],
  },
  'free-abyss': {
    source: 'clothing/free-abyss-collection-hero.jpg',
    box: [0.465, 0.13, 0.36],
  },
  'quiet-form': {
    source: 'product-art/quiet-form/quiet-form-03.webp',
    box: [0, 0.1, 1],
  },
};

await mkdir(out, {recursive: true});
for (const [slug, {box, source}] of Object.entries(TILES)) {
  const file = path.join(images, source);
  const {height, width} = await sharp(file).metadata();
  const [left, top, wide] = box;
  const cut = {
    left: Math.round(left * width),
    top: Math.round(top * height),
    width: Math.round(wide * width),
    height: Math.round((wide * width * 2) / 3),
  };
  if (cut.left + cut.width > width || cut.top + cut.height > height)
    throw new Error(`${slug}: the detail runs over the edge of its source`);
  for (const [suffix, size, quality] of [
    ['', 960, 76],
    ['-560', 560, 74],
  ]) {
    const target = path.join(out, `${slug}${suffix}.jpg`);
    const {size: bytes} = await sharp(file)
      .extract(cut)
      .resize({width: size})
      .jpeg({mozjpeg: true, quality})
      .toFile(target);
    // eslint-disable-next-line no-console
    console.log(`${path.basename(target)}: ${Math.round(bytes / 1024)} kB`);
  }
}
