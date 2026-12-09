/**
 * The box file of ONE order. Cloudprinter prints nothing of its own on a
 * puzzle box (its written answer of 8 Dec 2026): the marketer's postal
 * address and a barcode of the order reference must be in the box file we
 * send. The address is the same on every box, so it is part of the box
 * sheet. The barcode differs per order, so every order gets its own file.
 *
 * How: the hosted box sheet is a TEMPLATE. Its last PDF object is a content
 * stream of fixed length that holds only a marker comment and spaces (the
 * "order block"). The file of an order is the template with exactly those
 * bytes replaced by the bars of a Code 128 barcode of the order reference
 * (vector rectangles in 100% black, padded with spaces to the same length).
 * No offset in the PDF moves, so the file stays a plain one-revision PDF.
 *
 * Cloudprinter wants the md5 of every file with the order. The webhook must
 * not download megabytes to hash them, so the catalogue keeps the md5
 * chaining state of the template up to the order block, and the bytes after
 * it (`tail`, the end of the PDF). The md5 of an order's file is then
 * md5(state, block, tail): a few kilobytes of work.
 *
 * Pure: no network, no secrets, no Node API. Used by the order builder
 * (fulfilment.ts), by the route that serves the file to Cloudprinter
 * (routes/api.puzzle-box.$sku.$file.tsx) and by the `mapped` step, which
 * reads the order block out of the local copy of a template.
 */

/** Page coordinates in PDF points, origin bottom-left. */
export type BoxOrderZone = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/**
 * What the catalogue records of a box template's order block
 * (`mapping.boxFile.orderBlock`), written by `mapped`, never by hand.
 */
export type BoxOrderBlock = {
  /** Byte offset of the order block in the template. */
  offset: number;
  /** Its length in bytes; every order's block has this length. */
  length: number;
  /** Where the bars go: [x, y, width, height] in points. */
  zone: [number, number, number, number];
  /** md5 chaining state after the last whole 64-byte block before `offset`. */
  md5State: string;
  /** The bytes between that 64-byte boundary and `offset`, as hex. */
  md5Pending: string;
  /** Everything after the order block (end of stream, xref, trailer), base64. */
  tail: string;
};

/** The first line of an order block in a template. */
export const BOX_ORDER_MARKER = '% CM-ORDER-BLOCK 1';

/** Order block lengths this code accepts. */
export const BOX_ORDER_BLOCK_MIN = 1024;
export const BOX_ORDER_BLOCK_MAX = 16384;
/** The bytes after the block are the PDF's xref and trailer: never large. */
export const BOX_ORDER_TAIL_MAX = 8192;

const MM = 72 / 25.4;
/** Code 128 module width: as wide as the zone allows, within these bounds. */
export const BARCODE_MODULE_MM = {max: 0.33, min: 0.25} as const;
/** Quiet zone on each side, in modules (the standard asks for 10). */
export const BARCODE_QUIET_MODULES = 10;

/**
 * An order reference that can be put on a box: what cloudprinterReference
 * makes (`shopify-<order id>`) and what the sandbox check uses. Letters,
 * digits and hyphens only, so it is also safe in a URL path and a file name.
 */
export const BOX_ORDER_REFERENCE = /^[A-Za-z0-9][A-Za-z0-9-]{0,39}$/;

// ---------------------------------------------------------------- Code 128

/**
 * Code 128 symbol patterns: bar, space, bar, space, bar, space widths in
 * modules (11 modules each). Values 0 to 102, then Start A, Start B,
 * Start C. The stop pattern is separate (13 modules, ends with a bar).
 */
const CODE128 = (
  '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 ' +
  '221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 ' +
  '221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 ' +
  '212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 ' +
  '231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 ' +
  '231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 ' +
  '314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 ' +
  '112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 ' +
  '111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 ' +
  '214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 ' +
  '114131 311141 411131 211412 211214 211232'
).split(' ');
const CODE128_STOP = '2331112';
const START_B = 104;

/**
 * The symbol values of a text in code set B (ASCII 32 to 126), with the
 * start symbol and the check symbol; null if a character is outside the set.
 */
export function code128Values(text: string): number[] | null {
  const values = [START_B];
  let sum = START_B;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 32 || code > 126) return null;
    values.push(code - 32);
    sum += (code - 32) * (i + 1);
  }
  values.push(sum % 103);
  return values;
}

/**
 * The bars of a text: for each bar its start and its width, in modules from
 * the first bar's left edge, and the symbol's total width in modules.
 */
export function code128Bars(
  text: string,
): {bars: Array<[start: number, width: number]>; modules: number} | null {
  const values = code128Values(text);
  if (!values || text.length === 0) return null;
  const bars: Array<[number, number]> = [];
  let at = 0;
  for (const pattern of [
    ...values.map((value) => CODE128[value]),
    CODE128_STOP,
  ]) {
    for (let i = 0; i < pattern.length; i++) {
      const width = Number(pattern[i]);
      if (i % 2 === 0) bars.push([at, width]);
      at += width;
    }
  }
  return {bars, modules: at};
}

// ------------------------------------------------------------ order block

const ascii = (text: string) => {
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i) & 0x7f;
  return bytes;
};

const num = (value: number) => value.toFixed(3);

export type BoxOrderProblem = {problem: string};

/**
 * The order block of one order: PDF content operators that draw the
 * barcode of `reference` inside `zone`, centred, the bars as tall as the
 * zone, filled with 100% black (DeviceCMYK, as the sheet's output intent is
 * CMYK). Padded with spaces to exactly `length` bytes, ending in a newline.
 */
export function boxOrderBlock(
  reference: string,
  {length, zone}: Pick<BoxOrderBlock, 'length' | 'zone'>,
): Uint8Array | BoxOrderProblem {
  if (!BOX_ORDER_REFERENCE.test(reference))
    return {
      problem: `the order reference ${JSON.stringify(reference)} cannot be put on a box (letters, digits and hyphens only, at most 40)`,
    };
  const code = code128Bars(reference);
  if (!code) return {problem: `no barcode can be made of ${reference}`};
  const [x, y, width, height] = zone;
  const total = code.modules + 2 * BARCODE_QUIET_MODULES;
  const module = Math.min(BARCODE_MODULE_MM.max * MM, width / total);
  if (module < BARCODE_MODULE_MM.min * MM - 1e-9)
    return {
      problem: `the barcode of ${reference} needs ${(total * BARCODE_MODULE_MM.min).toFixed(1)} mm, the box sheet leaves ${(width / MM).toFixed(1)} mm`,
    };
  const left = x + (width - code.modules * module) / 2;
  const lines = [`% order ${reference}`, 'q', '0 0 0 1 k'];
  for (const [start, span] of code.bars)
    lines.push(
      `${num(left + start * module)} ${num(y)} ${num(span * module)} ${num(height)} re`,
    );
  lines.push('f', 'Q');
  const text = lines.join('\n');
  if (text.length + 1 > length)
    return {
      problem: `the barcode of ${reference} takes ${text.length + 1} bytes, the box sheet's order block holds ${length}`,
    };
  return ascii(`${text}${' '.repeat(length - text.length - 1)}\n`);
}

// -------------------------------------------------------------------- md5

type Md5 = {words: Uint32Array; pending: Uint8Array; bytes: number};

const S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5,
  9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11,
  16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10,
  15, 21,
];
const K = new Uint32Array(64);
for (let i = 0; i < 64; i++)
  K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0;

function md5Block(words: Uint32Array, data: Uint8Array, at: number) {
  const m = new Uint32Array(16);
  for (let i = 0; i < 16; i++) {
    const p = at + i * 4;
    m[i] =
      (data[p] | (data[p + 1] << 8) | (data[p + 2] << 16) | (data[p + 3] << 24)) >>>
      0;
  }
  let a = words[0];
  let b = words[1];
  let c = words[2];
  let d = words[3];
  for (let i = 0; i < 64; i++) {
    let f: number;
    let g: number;
    if (i < 16) {
      f = (b & c) | (~b & d);
      g = i;
    } else if (i < 32) {
      f = (d & b) | (~d & c);
      g = (5 * i + 1) % 16;
    } else if (i < 48) {
      f = b ^ c ^ d;
      g = (3 * i + 5) % 16;
    } else {
      f = c ^ (b | ~d);
      g = (7 * i) % 16;
    }
    const sum = (a + f + K[i] + m[g]) >>> 0;
    a = d;
    d = c;
    c = b;
    b = (b + ((sum << S[i]) | (sum >>> (32 - S[i])))) >>> 0;
  }
  words[0] = (words[0] + a) >>> 0;
  words[1] = (words[1] + b) >>> 0;
  words[2] = (words[2] + c) >>> 0;
  words[3] = (words[3] + d) >>> 0;
}

function md5Start(): Md5 {
  return {
    bytes: 0,
    pending: new Uint8Array(0),
    words: new Uint32Array([0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476]),
  };
}

function md5Add(state: Md5, data: Uint8Array) {
  let input = data;
  if (state.pending.length) {
    input = new Uint8Array(state.pending.length + data.length);
    input.set(state.pending);
    input.set(data, state.pending.length);
  }
  const whole = input.length - (input.length % 64);
  for (let at = 0; at < whole; at += 64) md5Block(state.words, input, at);
  state.pending = input.slice(whole);
  state.bytes += data.length;
}

const HEX = '0123456789abcdef';

function wordsHex(words: Uint32Array) {
  let out = '';
  for (const word of words)
    for (let shift = 0; shift < 32; shift += 8) {
      const byte = (word >>> shift) & 0xff;
      out += HEX[byte >> 4] + HEX[byte & 15];
    }
  return out;
}

function md5End(state: Md5) {
  const bits = state.bytes * 8;
  const used = state.pending.length;
  const padded = new Uint8Array(used < 56 ? 64 : 128);
  padded.set(state.pending);
  padded[used] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, bits >>> 0, true);
  view.setUint32(padded.length - 4, Math.floor(bits / 2 ** 32), true);
  const words = state.words.slice();
  for (let at = 0; at < padded.length; at += 64) md5Block(words, padded, at);
  return wordsHex(words);
}

/** The md5 of some bytes, as 32 lower-case hex characters. */
export function md5Hex(...parts: Uint8Array[]) {
  const state = md5Start();
  for (const part of parts) md5Add(state, part);
  return md5End(state);
}

const hexBytes = (hex: string) => {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++)
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
};

const bytesHex = (bytes: Uint8Array) => {
  let out = '';
  for (const byte of bytes) out += HEX[byte >> 4] + HEX[byte & 15];
  return out;
};

function base64Bytes(text: string): Uint8Array | null {
  try {
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function bytesBase64(bytes: Uint8Array) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

// -------------------------------------------------- the catalogue's record

/**
 * What is wrong with a recorded order block; empty when it can make an
 * order's file. The release gate and the order builder both ask this
 * (through cloudprinterMappingIssues).
 */
export function boxOrderBlockIssues(block: unknown): string[] {
  if (!block || typeof block !== 'object' || Array.isArray(block))
    return [
      'the box file has no order block: Cloudprinter prints no barcode on the box, so the box sheet must be a template whose order block takes each order\'s barcode (rebuild the sheet, then run mapped again)',
    ];
  const {offset, length, zone, md5State, md5Pending, tail} =
    block as Partial<BoxOrderBlock>;
  const issues: string[] = [];
  const whole = (value: unknown) =>
    typeof value === 'number' && Number.isInteger(value) && value >= 0;
  if (!whole(offset) || offset === 0)
    issues.push('order block offset must be a positive whole number');
  if (
    !whole(length) ||
    length! < BOX_ORDER_BLOCK_MIN ||
    length! > BOX_ORDER_BLOCK_MAX
  )
    issues.push(
      `order block length must be ${BOX_ORDER_BLOCK_MIN} to ${BOX_ORDER_BLOCK_MAX} bytes`,
    );
  if (
    !Array.isArray(zone) ||
    zone.length !== 4 ||
    zone.some((value) => typeof value !== 'number' || !Number.isFinite(value)) ||
    zone[0] < 0 ||
    zone[1] < 0 ||
    zone[2] <= 0 ||
    zone[3] <= 0
  )
    issues.push('order block zone must be [x, y, width, height] in points');
  if (typeof md5State !== 'string' || !/^[0-9a-f]{32}$/.test(md5State))
    issues.push('order block md5State must be 32 lower-case hex characters');
  if (
    typeof md5Pending !== 'string' ||
    !/^([0-9a-f]{2}){0,63}$/.test(md5Pending) ||
    (whole(offset) && md5Pending.length / 2 !== offset! % 64)
  )
    issues.push(
      'order block md5Pending must be the bytes after the last 64-byte boundary before the offset, as hex',
    );
  const tailBytes = typeof tail === 'string' ? base64Bytes(tail) : null;
  if (!tailBytes || !tailBytes.length || tailBytes.length > BOX_ORDER_TAIL_MAX)
    issues.push(
      `order block tail must be base64 of 1 to ${BOX_ORDER_TAIL_MAX} bytes`,
    );
  return issues;
}

/** The length in bytes of a template and of every order's file made of it. */
export function boxOrderFileLength(block: BoxOrderBlock) {
  return block.offset + block.length + (base64Bytes(block.tail)?.length ?? 0);
}

/**
 * The md5 of the box file of the order `reference`, from the catalogue's
 * record alone (no download), or why there is none.
 */
export function boxOrderFileMd5(
  block: BoxOrderBlock,
  reference: string,
): {md5: string} | BoxOrderProblem {
  const issues = boxOrderBlockIssues(block);
  if (issues.length) return {problem: issues.join('; ')};
  const bars = boxOrderBlock(reference, block);
  if (!(bars instanceof Uint8Array)) return bars;
  const pending = hexBytes(block.md5Pending);
  const state: Md5 = {
    bytes: block.offset,
    pending,
    words: new Uint32Array(4),
  };
  const view = new DataView(hexBytes(block.md5State).buffer);
  for (let i = 0; i < 4; i++) state.words[i] = view.getUint32(i * 4, true);
  md5Add(state, bars);
  md5Add(state, base64Bytes(block.tail)!);
  return {md5: md5End(state)};
}

function sameBytes(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function startsWith(bytes: Uint8Array, at: number, text: string) {
  if (at < 0 || at + text.length > bytes.length) return false;
  for (let i = 0; i < text.length; i++)
    if (bytes[at + i] !== text.charCodeAt(i)) return false;
  return true;
}

/**
 * The box file of the order `reference`: the hosted template's bytes with
 * the order block replaced. Refuses a template that is not the recorded one
 * (other length, no marker at the offset, other tail), so a replaced file
 * never reaches the printer under a wrong md5.
 */
export function boxOrderFileBytes(
  template: Uint8Array,
  block: BoxOrderBlock,
  reference: string,
): Uint8Array | BoxOrderProblem {
  const issues = boxOrderBlockIssues(block);
  if (issues.length) return {problem: issues.join('; ')};
  const tail = base64Bytes(block.tail)!;
  if (template.length !== block.offset + block.length + tail.length)
    return {
      problem: `the hosted box sheet has ${template.length} bytes, the recorded one ${block.offset + block.length + tail.length}`,
    };
  if (!startsWith(template, block.offset, BOX_ORDER_MARKER))
    return {
      problem: 'the hosted box sheet has no order block at the recorded offset',
    };
  if (!sameBytes(template.subarray(block.offset + block.length), tail))
    return {problem: 'the hosted box sheet does not end as the recorded one'};
  const bars = boxOrderBlock(reference, block);
  if (!(bars instanceof Uint8Array)) return bars;
  const file = template.slice();
  file.set(bars, block.offset);
  return file;
}

// ------------------------------------------------- reading a template file

function indexOfText(bytes: Uint8Array, text: string, from = 0) {
  const first = text.charCodeAt(0);
  for (let at = from; at <= bytes.length - text.length; at++)
    if (bytes[at] === first && startsWith(bytes, at, text)) return at;
  return -1;
}

/**
 * Reads the order block of a box template (the `mapped` step, on the local
 * copy of the file to be hosted): the record for the catalogue, or why the
 * file is not a template. The marker line is
 * `% CM-ORDER-BLOCK 1 zone=<x>,<y>,<w>,<h> length=<bytes>`; the block is the
 * whole data of the last stream of the file, and only spaces follow the
 * marker line in it.
 */
export function readBoxOrderTemplate(
  template: Uint8Array,
): {orderBlock: BoxOrderBlock} | BoxOrderProblem {
  const offset = indexOfText(template, BOX_ORDER_MARKER);
  if (offset < 0)
    return {
      problem:
        'no order block in it (Cloudprinter prints no barcode on the box: the sheet must be built as a template, with the block that takes each order\'s barcode)',
    };
  if (indexOfText(template, BOX_ORDER_MARKER, offset + 1) >= 0)
    return {problem: 'more than one order block in it'};
  let lineEnd = offset;
  while (lineEnd < template.length && template[lineEnd] !== 0x0a) lineEnd++;
  let line = '';
  for (let i = offset; i < lineEnd; i++) line += String.fromCharCode(template[i]);
  const match =
    /^% CM-ORDER-BLOCK 1 zone=([0-9.]+),([0-9.]+),([0-9.]+),([0-9.]+) length=(\d+)$/.exec(
      line,
    );
  if (!match) return {problem: `its order block marker cannot be read (${line.slice(0, 80)})`};
  const zone = match.slice(1, 5).map(Number) as BoxOrderBlock['zone'];
  const length = Number(match[5]);
  if (!startsWith(template, offset - 'stream\n'.length, 'stream\n'))
    return {problem: 'its order block is not the start of a stream'};
  if (!startsWith(template, offset + length, 'endstream'))
    return {
      problem: `its order block is not ${length} bytes long (no endstream after it)`,
    };
  for (let i = lineEnd + 1; i < offset + length; i++)
    if (template[i] !== 0x20 && template[i] !== 0x0a)
      return {problem: 'its order block holds more than the marker and spaces'};
  const tail = template.subarray(offset + length);
  if (tail.length > BOX_ORDER_TAIL_MAX)
    return {
      problem: `its order block is not the last object (${tail.length} bytes follow it, at most ${BOX_ORDER_TAIL_MAX})`,
    };
  const boundary = offset - (offset % 64);
  const state = md5Start();
  md5Add(state, template.subarray(0, boundary));
  const orderBlock: BoxOrderBlock = {
    length,
    md5Pending: bytesHex(template.subarray(boundary, offset)),
    md5State: wordsHex(state.words),
    offset,
    tail: bytesBase64(tail),
    zone,
  };
  const issues = boxOrderBlockIssues(orderBlock);
  if (issues.length) return {problem: issues.join('; ')};
  // The longest reference this code makes must fit: a Shopify order id of
  // 20 digits is far above today's 13 or 14.
  const probe = boxOrderBlock(`shopify-${'8'.repeat(20)}`, orderBlock);
  if (!(probe instanceof Uint8Array)) return probe;
  return {orderBlock};
}

// ------------------------------------------------------- where it is served

/** The path of the route that serves an order's box file. */
export const BOX_ORDER_FILE_ROUTE = '/api/puzzle-box';

/** The URL Cloudprinter fetches the box file of an order line from. */
export function boxOrderFileUrl(origin: string, sku: string, reference: string) {
  return `${origin.replace(/\/+$/, '')}${BOX_ORDER_FILE_ROUTE}/${encodeURIComponent(sku.trim().toUpperCase())}/${encodeURIComponent(reference)}.pdf`;
}

/** The reference a requested file name stands for, or null. */
export function boxOrderFileReference(file: string | undefined): string | null {
  const match = /^([A-Za-z0-9-]+)\.pdf$/.exec(file ?? '');
  return match && BOX_ORDER_REFERENCE.test(match[1]) ? match[1] : null;
}
