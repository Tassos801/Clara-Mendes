/**
 * The words under a painted sky, fitted once for every surface. Each caller
 * brings its own measurer (canvas on the page, font metrics in the PDF).
 */
import {fitSubtitle, fitTitle, trackedWidth, type MeasureText} from '../fit.ts';
import {TITLE_LINE_HEIGHT} from '../style.ts';
import type {PaintingCaption} from './composition.ts';

export type CaptionText = {
  text: string;
  /** Middle of the line and its baseline, sheet points. */
  x: number;
  y: number;
  size: number;
  /** Space added between letters. */
  tracking: number;
  style: 'italic' | 'regular';
};

export type CaptionLayout = {
  title: CaptionText[];
  lines: CaptionText[];
  credit: CaptionText;
};

export function layoutCaption(
  caption: PaintingCaption,
  width: number,
  measure: {italic: MeasureText; regular: MeasureText},
): CaptionLayout {
  const x = width / 2;
  const title = fitTitle(
    caption.title,
    caption.titleSize,
    caption.maxWidth,
    measure.italic,
    {maxTwoLineSize: caption.titleTwoLineMaxSize},
  );
  const tracking = (size: number) => 1.7 * (size / caption.lineSize);
  const line = fitSubtitle(
    {place: caption.place, rest: caption.rest},
    caption.lineSize,
    caption.maxWidth,
    (text, size) => trackedWidth(text, size, tracking(size), measure.regular),
  );
  return {
    title: title.lines.map((text, i) => ({
      text,
      x,
      y:
        caption.titleY +
        (title.lines.length === 1
          ? 0
          : (i - 0.62) * title.size * TITLE_LINE_HEIGHT),
      size: title.size,
      tracking: 0,
      style: 'italic' as const,
    })),
    lines: line.lines.map((text, i) => ({
      text,
      x,
      y: caption.lineY + i * line.size * 1.5,
      size: line.size,
      tracking: tracking(line.size),
      style: 'regular' as const,
    })),
    credit: {
      text: caption.credit,
      x,
      y: caption.creditY,
      size: caption.creditSize,
      tracking: 1.4,
      style: 'regular',
    },
  };
}
