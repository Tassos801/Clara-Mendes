#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * Makes the box file of ONE order from a local copy of a box template: the
 * same bytes the storefront route /api/puzzle-box/<sku>/<reference>.pdf
 * serves to Cloudprinter (app/lib/puzzle/boxOrderFile.ts). For checks, and
 * for an order placed by hand. Reads and writes local files only.
 *
 *   node scripts/puzzle-box-order-file.mjs <template.pdf> <reference> [<out.pdf>]
 *
 * Prints the order block's record, the file's md5 computed two ways (from
 * the record alone, as the webhook does, and from the bytes) and, with an
 * output path, writes the file. Exits 1 on any problem.
 */
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {
  boxOrderFileBytes,
  boxOrderFileMd5,
  readBoxOrderTemplate,
} from '../app/lib/puzzle/boxOrderFile.ts';

const [templatePath, reference, outPath] = process.argv.slice(2);
if (!templatePath || !reference) {
  console.error(
    'usage: node scripts/puzzle-box-order-file.mjs <template.pdf> <reference> [<out.pdf>]',
  );
  process.exit(1);
}

const template = new Uint8Array(readFileSync(templatePath));
const read = readBoxOrderTemplate(template);
if ('problem' in read) {
  console.error(`${templatePath}: ${read.problem}`);
  process.exit(1);
}
const {orderBlock} = read;
const fromRecord = boxOrderFileMd5(orderBlock, reference);
const file = boxOrderFileBytes(template, orderBlock, reference);
if ('problem' in fromRecord || !(file instanceof Uint8Array)) {
  console.error(fromRecord.problem ?? file.problem);
  process.exit(1);
}
const fromBytes = createHash('md5').update(file).digest('hex');
if (fromBytes !== fromRecord.md5) {
  console.error(
    `md5 from the record ${fromRecord.md5} is not the md5 of the bytes ${fromBytes}`,
  );
  process.exit(1);
}
if (outPath) writeFileSync(outPath, file);
console.log(
  JSON.stringify({
    reference,
    md5: fromBytes,
    bytes: file.length,
    templateMd5: createHash('md5').update(template).digest('hex'),
    offset: orderBlock.offset,
    length: orderBlock.length,
    zone: orderBlock.zone,
    tailBytes: Buffer.from(orderBlock.tail, 'base64').length,
    ...(outPath ? {written: outPath} : {}),
  }),
);
/* eslint-enable no-console */
