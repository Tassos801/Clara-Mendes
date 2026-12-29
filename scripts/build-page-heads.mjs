#!/usr/bin/env node

// Cuts the large picture at the top of each artist's page (/artists/<slug>)
// and of our own print collections (/collections/<slug>).
//
//   node scripts/build-page-heads.mjs
//
// It is a detail of one work (for an artist the first one the page lists, whole
// beside the story further down), for most of them the same work as the tile on
// /collections/all, so the picture a shopper clicks is the picture that opens.
// `box` is the detail as fractions of the source: left, top, width; the height
// follows from 3:2. On a phone the name stands over the lower left, on a wide
// screen the page may trim the top and the bottom.
//
// Output (public/images/shop-front/heads): <slug>.jpg at up to 1200 px,
// <slug>-800.jpg for phones and <slug>-560.jpg for a tile. JPEG, never WebP:
// Oxygen re-encodes WebP into bigger files. The slugs are listed in
// app/lib/pageHeads.ts.

import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

import sharp from 'sharp';

const images = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../public/images',
);
const out = path.join(images, 'shop-front/heads');

const museum = (work) => `product-art/museum-masterpieces/${work}.sheet.webp`;
const floating = (work) => `product-art/floating-world/${work}.sheet.webp`;
const colour = (work) => `product-art/line-and-colour/${work}.sheet.webp`;
const ours = (work) => `product-art/${work.slice(0, -3)}/${work}.webp`;

const HEADS = {
  // Artists
  'abraham-mignon': {source: museum('still-life-with-flowers-and-a-watch'), box: [0.1, 0.28, 0.8]},
  'alphonse-mucha': {source: museum('oriental-poppies'), box: [0.175, 0.315, 0.64]},
  'anna-atkins': {source: museum('new-zealand-fern'), box: [0.1, 0.2, 0.8]},
  'armand-guillaumin': {source: museum('garden-in-provence'), box: [0.09, 0.15, 0.82]},
  'arthur-silver': {source: museum('floral-sea'), box: [0.16, 0.25, 0.7]},
  'dagobert-peche': {source: museum('schatten'), box: [0.2, 0.25, 0.58]},
  degas: {source: museum('the-dance-class'), box: [0.07, 0.28, 0.86]},
  'henri-edmond-cross': {source: museum('the-pink-cloud'), box: [0.115, 0.1, 0.77]},
  'henri-rousseau': {source: museum('fight-between-a-tiger-and-a-buffalo'), box: [0.12, 0.22, 0.76]},
  hiroshige: {source: floating('nissaka-sayo-no-nakayama'), box: [0.1, 0.17, 0.8]},
  hokusai: {source: floating('the-great-wave-off-kanagawa'), box: [0.06, 0.13, 0.88]},
  'jan-davidsz-de-heem': {source: museum('glass-vase-with-flowers-and-fruit'), box: [0.1, 0.24, 0.8]},
  'jan-van-huysum': {source: museum('still-life-with-flowers-and-fruit'), box: [0.08, 0.28, 0.84]},
  'kamisaka-sekka': {source: museum('wisteria'), box: [0.07, 0.15, 0.84]},
  kandinsky: {source: colour('painting-with-troika'), box: [0.085, 0.14, 0.83]},
  'kate-faulkner': {source: museum('peony'), box: [0.2, 0.25, 0.6]},
  klimt: {source: museum('mada-primavesi'), box: [0.09, 0.055, 0.81]},
  mondrian: {source: colour('composition-with-red-yellow-and-blue'), box: [0.09, 0.16, 0.82]},
  monet: {source: museum('wheatstacks-snow-effect-morning'), box: [0.08, 0.16, 0.82]},
  'odilon-redon': {source: museum('vase-of-flowers'), box: [0.16, 0.17, 0.68]},
  'ohara-koson': {source: museum('egret-in-rain'), box: [0.15, 0.12, 0.7]},
  'paul-gauguin': {source: museum('tahitian-landscape'), box: [0.06, 0.1, 0.88]},
  'pierre-joseph-redoute': {source: museum('pasture-rose'), box: [0.16, 0.1, 0.7]},
  renoir: {source: museum('roses-in-a-vase'), box: [0.1, 0.1, 0.8]},
  'sakai-hoitsu': {source: museum('paulownias-and-chrysanthemums'), box: [0.2, 0.3, 0.6]},
  'suzuki-kiitsu': {source: museum('morning-glories'), box: [0.32, 0.255, 0.585]},
  'theo-van-hoytema': {source: museum('five-angora-rabbits'), box: [0.1, 0.1, 0.8]},
  'van-gogh': {source: museum('irises'), box: [0.06, 0.07, 0.88]},
  vermeer: {source: museum('the-milkmaid'), box: [0.07, 0.2, 0.86]},
  'william-morris': {source: museum('strawberry-thief'), box: [0.2, 0.33, 0.6]},
  'yoshida-hiroshi': {source: museum('kumoi-cherry-trees'), box: [0.06, 0.15, 0.88]},
  // Our own collections, cut as in build-shop-collection-tiles.mjs
  'midnight-garden': {source: ours('midnight-garden-02'), box: [0.06, 0.02, 0.9]},
  'neo-deco': {source: ours('neo-deco-02'), box: [0.04, 0.06, 0.92]},
  'patina-blue': {source: ours('patina-blue-02'), box: [0, 0.2, 1]},
  'quiet-form': {source: ours('quiet-form-03'), box: [0, 0.1, 1]},
  'sunlit-mosaic': {source: ours('sunlit-mosaic-02'), box: [0, 0.14, 1]},
};

async function cutHead([slug, {box, source}]) {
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
    ['', 1200, 72],
    ['-800', 800, 70],
    ['-560', 560, 70],
  ]) {
    const {size: bytes} = await sharp(file)
      .extract(cut)
      .resize(size, Math.round((size * 2) / 3))
      .jpeg({mozjpeg: true, quality})
      .toFile(path.join(out, `${slug}${suffix}.jpg`));
    // eslint-disable-next-line no-console
    console.log(`${slug}${suffix}.jpg: ${Math.round(bytes / 1024)} kB`);
  }
}

await mkdir(out, {recursive: true});
await Promise.all(Object.entries(HEADS).map(cutHead));
