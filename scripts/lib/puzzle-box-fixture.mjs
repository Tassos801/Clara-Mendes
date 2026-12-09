/**
 * Test fixture: a small PDF built like a puzzle box template (one page of
 * the box sheet whose one content stream, the last object of the file, is
 * the order block), and the record `mapped` makes of it. See
 * app/lib/puzzle/boxOrderFile.ts. The real sheets also hold the artwork as
 * an image; nothing here depends on it.
 */
import {readBoxOrderTemplate} from '../../app/lib/puzzle/boxOrderFile.ts';

/** The barcode zone of the real sheets: 100 x 12 mm on the back side, in points. */
export const BOX_ZONE = [336.85, 1028.976, 283.465, 34.016];

/**
 * `padBytes` puts a comment of that length before the objects, so the order
 * block can start anywhere within a 64-byte md5 block.
 */
export function boxTemplatePdf({
  widthMm = 521,
  heightMm = 421,
  zone = BOX_ZONE,
  length = 4096,
  padBytes = 0,
  block,
} = {}) {
  const pt = (mm) => ((mm / 25.4) * 72).toFixed(3);
  const marker = `% CM-ORDER-BLOCK 1 zone=${zone.map((value) => value.toFixed(3)).join(',')} length=${length}`;
  const data = block ?? `${marker}\n${' '.repeat(length - marker.length - 2)}\n`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pt(widthMm)} ${pt(heightMm)}] /Resources << >> /Contents 4 0 R >>`,
    `<< /Length ${data.length} >>\nstream\n${data}endstream`,
  ];
  let pdf = `%PDF-1.6\n${padBytes ? `%${'x'.repeat(padBytes - 2)}\n` : ''}`;
  const offsets = objects.map((body, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets
    .map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`)
    .join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

export const BOX_TEMPLATE = boxTemplatePdf();
export const BOX_ORDER_BLOCK = readBoxOrderTemplate(
  new Uint8Array(BOX_TEMPLATE),
).orderBlock;
