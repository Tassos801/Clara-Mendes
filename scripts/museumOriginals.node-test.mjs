import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import {MAX_ORIGINAL_PIXELS, openOriginal} from './lib/museum-originals.mjs';
import {REPO_ROOT} from './lib/product-pipeline.mjs';

test('a museum original over sharp’s default limit opens', async () => {
  // Getty 2026.10, 320 megapixels: sharp's own limit is 268.
  const width = 15654;
  const height = 20434;
  const file = await sharp({
    create: {background: '#fff', channels: 3, height, width},
    limitInputPixels: MAX_ORIGINAL_PIXELS,
  })
    .png({compressionLevel: 1})
    .toBuffer();
  await assert.rejects(
    sharp(file)
      .metadata()
      .then(() =>
        sharp(file).extract({height: 8, left: 0, top: 0, width: 8}).toBuffer(),
      ),
    /pixel limit/,
  );
  const meta = await openOriginal(file).metadata();
  assert.deepEqual([meta.width, meta.height], [width, height]);
  const cut = await openOriginal(file)
    .extract({height: 8, left: 100, top: 20000, width: 8})
    .toBuffer();
  assert.ok(cut.length);
});

test('the print step reads originals up to the same size', () => {
  const python = readFileSync(
    path.join(REPO_ROOT, 'scripts/prepare-print-assets.py'),
    'utf8',
  );
  const [, limit] = python.match(/MAX_IMAGE_PIXELS = ([\d_]+)/);
  assert.equal(Number(limit.replaceAll('_', '')), MAX_ORIGINAL_PIXELS);
});
