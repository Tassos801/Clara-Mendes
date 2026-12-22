import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import test from 'node:test';

import sharp from 'sharp';

import {
  FRAME_FACE_CM,
  PRINT_CM,
  WALL_ROOMS,
  buildWallScene,
} from './build-wall-scenes.mjs';

const ROOMS = resolve('scripts/assets/print-room-mockups/floating-world');
const RED = {r: 192, g: 32, b: 32};

/** A plain red print, wide or tall, in place of an artwork. */
const print = (orientation) => {
  const [width, height] = orientation === 'landscape' ? [500, 400] : [400, 500];
  return sharp({create: {width, height, channels: 3, background: RED}})
    .png()
    .toBuffer();
};

for (const family of Object.keys(WALL_ROOMS))
  test(`a ${family} hangs at true size, above the furniture`, async () => {
    const face = family === 'framed-print' ? FRAME_FACE_CM * 2 : 0;
    const long = PRINT_CM.long + face;
    const short = PRINT_CM.short + face;
    for (const orientation of ['landscape', 'portrait']) {
      const {box, furniture, image} = await buildWallScene({
        family,
        orientation,
        printFile: await print(orientation),
        roomFile: resolve(ROOMS, `great-wave-${WALL_ROOMS[family].room}.png`),
      });
      const {height, width} = await sharp(image).metadata();
      assert.deepEqual([width, height], [1200, 1500]);
      const want = orientation === 'landscape' ? long / short : short / long;
      assert.ok(Math.abs(box.width / box.height - want) < 0.01, orientation);
      assert.ok(box.top > 0 && box.top + box.height < furniture, orientation);
      // The print itself shows in the middle of the piece.
      const [r, g, b] = await sharp(image)
        .extract({
          left: box.left + Math.round(box.width / 2) - 5,
          top: box.top + Math.round(box.height / 2) - 5,
          width: 10,
          height: 10,
        })
        .resize(1, 1)
        .removeAlpha()
        .raw()
        .toBuffer();
      assert.ok(r > 120 && r > g * 2.5 && r > b * 2.5, `${r}, ${g}, ${b}`);
    }
  });
