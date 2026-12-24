/**
 * Print file of a painted sky: a vector PDF at the exact sheet size, so the
 * brushstrokes are as sharp on a 20 × 24 in print as on the screen. The
 * strokes go straight into one content stream as bytes; tens of thousands of
 * pdf-lib draw calls would cost an Oxygen worker seconds and memory.
 */
import fontkit from '@pdf-lib/fontkit';
import {PDFDocument, PDFName, rgb} from 'pdf-lib';
import {drawTracked, supported, type SkyFonts} from '../pdf.server.ts';
import {SKY_SIZES, type SkySizeKey} from '../products.ts';
import type {Surface} from './brush.ts';
import {layoutCaption} from './caption.ts';
import {INK, INK_SOFT, PAPER} from './colour.ts';
import type {Painting} from './composition.ts';
import {deckle} from './deckle.ts';
import {paint} from './painter.ts';

/** Coordinates are whole twentieths of a painting point. */
const UNITS = 20;
/** Transparency in steps of 1/20: one graphics state each. */
const ALPHA_STEPS = 20;

const channel = (n: number, shift: number) => ((n >> shift) & 255) / 255;
const paperInk = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return rgb(channel(n, 16), channel(n, 8), channel(n, 0));
};

/**
 * PDF operators as bytes. Whoever fills it empties it often with `take`, so
 * the whole painting is never in memory uncompressed.
 */
class Operators {
  private bytes = new Uint8Array(1 << 19);
  length = 0;

  text(s: string) {
    this.room(s.length);
    for (let i = 0; i < s.length; i++) {
      this.bytes[this.length++] = s.charCodeAt(i);
    }
  }

  private room(extra: number) {
    if (this.length + extra <= this.bytes.length) return;
    const next = new Uint8Array(
      Math.max(this.bytes.length * 2, this.length + extra),
    );
    next.set(this.bytes);
    this.bytes = next;
  }

  /** A whole number and a space. */
  private int(value: number) {
    let n = Math.round(value);
    const {bytes} = this;
    if (n < 0) {
      bytes[this.length++] = 45;
      n = -n;
    }
    let digits = 1;
    for (let limit = 10; n >= limit; limit *= 10) digits++;
    for (let i = this.length + digits - 1; i >= this.length; i--) {
      bytes[i] = 48 + (n % 10);
      n = Math.floor(n / 10);
    }
    this.length += digits;
    bytes[this.length++] = 32;
  }

  path(path: ArrayLike<number>, length: number) {
    this.room(length * 9 + 32);
    const {bytes} = this;
    for (let i = 0; i < length; i += 2) {
      this.int(path[i] * UNITS);
      this.int(path[i + 1] * UNITS);
      bytes[this.length++] = i ? 108 : 109; // l or m
      bytes[this.length++] = 10;
    }
  }

  /** What is written so far; the buffer starts again. */
  take() {
    const written = this.bytes.slice(0, this.length);
    this.length = 0;
    return written;
  }
}

class PdfSurface implements Surface {
  out: Operators;
  alphas = new Set<number>();
  private fillColour = -1;
  private lineColour = -1;
  private width = -1;
  private alpha = ALPHA_STEPS;

  constructor(out: Operators) {
    this.out = out;
  }

  private colour(value: number, operator: 'rg' | 'RG') {
    const part = (shift: number) => channel(value, shift).toFixed(3);
    this.out.text(`${part(16)} ${part(8)} ${part(0)} ${operator}\n`);
  }

  private see(alpha: number) {
    const step = Math.max(1, Math.round(alpha * ALPHA_STEPS));
    if (step === this.alpha) return;
    this.alpha = step;
    this.alphas.add(step);
    this.out.text(`/A${step} gs\n`);
  }

  fill(path: ArrayLike<number>, length: number, colour: number, alpha: number) {
    this.see(alpha);
    if (colour !== this.fillColour) {
      this.fillColour = colour;
      this.colour(colour, 'rg');
    }
    this.out.path(path, length);
    this.out.text('f\n');
  }

  line(
    path: ArrayLike<number>,
    length: number,
    colour: number,
    width: number,
    alpha: number,
  ) {
    this.see(alpha);
    if (colour !== this.lineColour) {
      this.lineColour = colour;
      this.colour(colour, 'RG');
    }
    const w = Math.round(width * UNITS * 10) / 10;
    if (w !== this.width) {
      this.width = w;
      this.out.text(`${w} w\n`);
    }
    this.out.path(path, length);
    this.out.text('S\n');
  }
}

export async function renderPaintingPdf({
  painting,
  size,
  fonts,
  createdAt,
}: {
  painting: Painting;
  size: SkySizeKey;
  fonts: SkyFonts;
  createdAt: Date;
}) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle('Your Sky — Clara Mendes');
  doc.setProducer('Clara Mendes');
  doc.setCreator('Your Sky');
  doc.setCreationDate(createdAt);
  doc.setModificationDate(createdAt);
  // Whole fonts on purpose; see renderSkyPdf.
  const regular = await doc.embedFont(fonts.regular, {subset: false});
  const italic = await doc.embedFont(fonts.italic, {subset: false});

  const [W, H] = SKY_SIZES[size].points;
  const scale = W / painting.width;
  const page = doc.addPage([W, H]);
  page.drawRectangle({x: 0, y: 0, width: W, height: H, color: paperInk(PAPER)});

  // Compressed by the platform while the painting is painted.
  const zlib = new CompressionStream('deflate');
  const packed = new Response(zlib.readable as BodyInit).arrayBuffer();
  const sink = zlib.writable.getWriter();
  const out = new Operators();
  const k = scale / UNITS;
  // y runs downwards in the painting, upwards in a PDF.
  out.text(`q\n${k.toFixed(6)} 0 0 ${(-k).toFixed(6)} 0 ${H} cm\n1 J 1 j\n`);
  const edge = deckle(painting.box, painting.landSeed);
  out.path(edge, edge.length);
  out.text('h W n\n');
  const surface = new PdfSurface(out);
  for (const share of paint(painting, surface)) {
    void share;
    if (out.length > 1 << 18) await sink.write(out.take());
  }
  out.text('Q\n');
  await sink.write(out.take());
  await sink.close();

  const {context} = doc;
  for (const step of surface.alphas) {
    page.node.setExtGState(
      PDFName.of(`A${step}`),
      context.register(
        context.obj({
          Type: 'ExtGState',
          ca: step / ALPHA_STEPS,
          CA: step / ALPHA_STEPS,
        }),
      ),
    );
  }
  const content = context.stream(new Uint8Array(await packed), {
    Filter: 'FlateDecode',
  });
  page.node.addContentStream(context.register(content));

  const {caption} = painting;
  const words = layoutCaption(
    {
      ...caption,
      title: supported(italic, caption.title),
      place: supported(regular, caption.place),
      rest: supported(regular, caption.rest),
    },
    painting.width,
    {
      italic: (text, at) => italic.widthOfTextAtSize(text, at),
      regular: (text, at) => regular.widthOfTextAtSize(text, at),
    },
  );
  for (const line of words.title) {
    page.drawText(line.text, {
      x: line.x * scale - italic.widthOfTextAtSize(line.text, line.size * scale) / 2,
      y: H - line.y * scale,
      size: line.size * scale,
      font: italic,
      color: paperInk(INK),
    });
  }
  for (const line of [...words.lines, words.credit]) {
    drawTracked(page, line.text, {
      x: line.x * scale,
      y: H - line.y * scale,
      size: line.size * scale,
      font: regular,
      color: paperInk(INK_SOFT),
      tracking: line.tracking * scale,
      opacity: line === words.credit ? 0.75 : undefined,
    });
  }
  return doc.save({useObjectStreams: false, addDefaultPage: false});
}
