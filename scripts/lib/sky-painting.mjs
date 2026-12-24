// The painted sky as an SVG string, for our own pictures and for checks.
// Same painter and same strokes as the page's canvas and the print PDF.
import {readFileSync} from 'node:fs';
import fontkit from '@pdf-lib/fontkit';
import {composePainting} from '../../app/lib/sky/paint/composition.ts';
import {INK, INK_SOFT, PAPER} from '../../app/lib/sky/paint/colour.ts';
import {deckle} from '../../app/lib/sky/paint/deckle.ts';
import {layoutCaption} from '../../app/lib/sky/paint/caption.ts';
import {paint} from '../../app/lib/sky/paint/painter.ts';
import {validatePaintedParams} from '../../app/lib/sky/params.ts';
import {bestFacing} from '../../app/lib/sky/paint/view.ts';
import {positionsFor} from '../../app/lib/sky/paint/composition.ts';
import {loadSkyCatalogSync} from './sky-catalog.mjs';

const catalog = loadSkyCatalogSync();
const face = (name) =>
  fontkit.create(
    readFileSync(
      new URL(`../../public/fonts/EBGaramond-${name}.ttf`, import.meta.url),
    ),
  );
const FACES = {italic: face('Italic'), regular: face('Regular')};
const color = (n) => `#${n.toString(16).padStart(6, '0')}`;
const points = (path, length) => {
  let d = 'M';
  for (let i = 0; i < length; i += 2) {
    d += `${i ? 'L' : ''}${path[i].toFixed(1)} ${path[i + 1].toFixed(1)}`;
  }
  return d;
};

export const measure = {
  italic: (text, size) =>
    (FACES.italic.layout(text).advanceWidth * size) / FACES.italic.unitsPerEm,
  regular: (text, size) =>
    (FACES.regular.layout(text).advanceWidth * size) / FACES.regular.unitsPerEm,
};

function lettering({text, x, y, size, tracking = 0, style}, fill, opacity = 1) {
  const font = FACES[style];
  const run = font.layout(text);
  const k = size / font.unitsPerEm;
  let at =
    x - (run.advanceWidth * k + tracking * (run.glyphs.length - 1)) / 2;
  let out = '';
  run.glyphs.forEach((glyph, i) => {
    const d = glyph.path.toSVG();
    if (d) {
      out += `<path transform="translate(${at.toFixed(2)} ${y.toFixed(2)}) scale(${k} ${-k})" d="${d}"/>`;
    }
    at += run.positions[i].xAdvance * k + tracking;
  });
  return `<g fill="${fill}" opacity="${opacity}">${out}</g>`;
}

/** Fills in the direction when the caller leaves it to us. */
export function paintingFor(input, size = '8x10') {
  const first = validatePaintedParams({
    land: 'water',
    people: 'none',
    marks: 'lines',
    facing: 0,
    ...input,
  });
  if (!first.ok) throw new Error(first.error);
  const positions = positionsFor(first.params, catalog);
  const params = {
    ...first.params,
    facing: input.facing ?? bestFacing(positions),
  };
  return composePainting({params, size, catalog, positions});
}

/**
 * The painting as one SVG. `crop` is [x, y, width, height] in sheet points;
 * `sheet: false` leaves out the paper and the words.
 */
export function paintingSvg(
  painting,
  {bristles = 2, crop, sheet = true} = {},
) {
  const {width, height, box, caption} = painting;
  const [x, y, w, h] = crop ?? [0, 0, width, height];
  const out = [];
  const see = (alpha) => (alpha < 1 ? ` opacity="${alpha.toFixed(2)}"` : '');
  const surface = {
    fill(path, length, fill, alpha) {
      out.push(
        `<path d="${points(path, length)}Z" fill="${color(fill)}"${see(alpha)}/>`,
      );
    },
    line(path, length, stroke, lineWidth, alpha) {
      out.push(
        `<path d="${points(path, length)}" stroke="${color(stroke)}" stroke-width="${lineWidth.toFixed(2)}"${see(alpha)}/>`,
      );
    },
  };
  for (const share of paint(painting, surface, {bristles})) void share;
  const marks = out.length;
  if (sheet) {
    const edge = deckle(box, painting.landSeed);
    const words = layoutCaption(caption, width, measure);
    out.push(
      `<path fill="${PAPER}" fill-rule="evenodd" d="M-9 -9H${width + 9}V${height + 9}H-9Z${points(edge, edge.length)}Z"/>`,
      ...words.title.map((line) => lettering(line, INK)),
      ...words.lines.map((line) => lettering(line, INK_SOFT)),
      lettering(words.credit, INK_SOFT, 0.75),
    );
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}"><g fill="none" stroke-linecap="round" stroke-linejoin="round">${out.join('')}</g></svg>`;
  return {svg, marks, crop: [x, y, w, h]};
}
