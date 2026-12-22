#!/usr/bin/env node
/* eslint-disable no-console */

import {mkdir, readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

import sharp from 'sharp';

import {
  SOFA_SCENES,
  sofaMockupRelativePath,
} from './lib/sofa-mockup-scenes.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const sourceRoot = path.join(__dirname, 'assets', 'sofa-mockups');
const outputRoot = path.join(
  repoRoot,
  'public',
  'images',
  'product-art-mockups',
);
const catalog = JSON.parse(
  await readFile(
    path.join(repoRoot, 'data', 'original-art-catalog.json'),
    'utf8',
  ),
);

const WIDTH = 1080;
const HEIGHT = 1350;
// The part of the room that is shown: the sofa's back and the wall above it.
// Every size uses the same part, so the three sizes stay true to each other.
const ZOOM = 1.36;
const VIEW_TOP = 0.075;
// Closer to the sofa than in the first set, in output pixels.
const LOWER = 70;
const CAPSULE_SCENES = Object.freeze({
  'midnight-garden': Object.freeze({artY: 338}),
  'neo-deco': Object.freeze({artY: 302}),
  'patina-blue': Object.freeze({artY: 320}),
  'quiet-form': Object.freeze({artY: 338}),
  'sunlit-mosaic': Object.freeze({artY: 300}),
});

function svg(content) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">${content}</svg>`,
  );
}

/** A wide soft shade and a close one: paper on the wall, not a sticker. */
function shadowRect(x, y, width, height) {
  const rect = (dx, dy, opacity, id) =>
    `<rect x="${x + dx}" y="${y + dy}" width="${width}" height="${height}" fill="#1c140c" opacity="${opacity}" filter="url(#${id})"/>`;
  return `<defs><filter id="wide" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="13"/></filter><filter id="close"><feGaussianBlur stdDeviation="3"/></filter></defs>${rect(8, 15, 0.24, 'wide')}${rect(2, 4, 0.34, 'close')}`;
}

function capsuleSlugFor(item) {
  const match = item.image.match(/^\/images\/product-art\/([^/]+)\//);
  if (!match) throw new Error(`${item.handle}: invalid catalog image path`);
  return match[1];
}

async function buildSofaMockup(item, sizeScene) {
  const capsuleSlug = capsuleSlugFor(item);
  const scene = CAPSULE_SCENES[capsuleSlug];
  if (!scene) throw new Error(`${item.handle}: missing sofa scene settings`);

  const backgroundPath = path.join(
    sourceRoot,
    `${capsuleSlug}-living-room.png`,
  );
  const artPath = path.join(repoRoot, 'public', ...item.image.split('/'));
  const relativeOutput = sofaMockupRelativePath(item.image, sizeScene);
  const outputPath = path.join(outputRoot, ...relativeOutput.split('/'));
  await mkdir(path.dirname(outputPath), {recursive: true});

  const background = await sharp(
    await sharp(backgroundPath)
      .resize(Math.round(WIDTH * ZOOM), Math.round(HEIGHT * ZOOM), {
        fit: 'cover',
        kernel: 'lanczos3',
        position: 'centre',
      })
      .toBuffer(),
  )
    .extract({
      height: HEIGHT,
      left: Math.round((WIDTH * (ZOOM - 1)) / 2),
      top: Math.round(HEIGHT * ZOOM * VIEW_TOP),
      width: WIDTH,
    })
    .toBuffer();
  // The approved 16 x 20 placement is 180 px wide in the whole room. Keeping
  // 11.25 pixels per physical inch, times the zoom, makes the three offered
  // sizes honest at 1 : 2 : 2.5 width.
  const pixelsPerInch = 11.25 * ZOOM;
  const artWidth = Math.round(sizeScene.widthInches * pixelsPerInch);
  const artHeight = Math.round(sizeScene.heightInches * pixelsPerInch);
  const artX = Math.round((WIDTH - artWidth) / 2);
  const artCenterY =
    (scene.artY + 225 / 2) * ZOOM - HEIGHT * ZOOM * VIEW_TOP + LOWER;
  const artY = Math.round(artCenterY - artHeight / 2);
  const art = await sharp(artPath)
    .resize(artWidth, artHeight, {fit: 'cover', position: 'centre'})
    .toBuffer();
  const overlay = svg(shadowRect(artX, artY, artWidth, artHeight));

  await sharp(background)
    .composite([
      {input: overlay, top: 0, left: 0},
      {input: art, top: artY, left: artX},
    ])
    .jpeg({quality: 92, chromaSubsampling: '4:4:4'})
    .toFile(outputPath);

  return path.relative(repoRoot, outputPath);
}

const outputs = [];
for (const item of catalog) {
  for (const sizeScene of SOFA_SCENES) {
    outputs.push(await buildSofaMockup(item, sizeScene));
  }
}

console.log(`Generated ${outputs.length} sofa mockups:`);
for (const output of outputs) console.log(`  ${output}`);

/* eslint-enable no-console */
