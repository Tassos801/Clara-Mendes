import {useEffect, useState} from 'react';
import type {MeasureText} from './fit';

const FONT = "'EB Garamond', Georgia, 'Times New Roman', serif";

export type TextMeasure = {italic: MeasureText; regular: MeasureText};

/** Close enough for the server and the first render, which must agree. */
const ESTIMATE: TextMeasure = {
  italic: (text, size) => text.length * size * 0.4,
  regular: (text, size) => text.length * size * 0.52,
};

/** Measures words in the page font, exactly once EB Garamond has loaded. */
export function useTextMeasure() {
  const [measure, setMeasure] = useState(ESTIMATE);
  useEffect(() => {
    let alive = true;
    const context = document.createElement('canvas').getContext('2d');
    if (!context) return;
    const inFont =
      (style: string): MeasureText =>
      (text, size) => {
        context.font = `${style}${size}px ${FONT}`;
        return context.measureText(text).width;
      };
    Promise.all([
      document.fonts?.load("italic 30px 'EB Garamond'"),
      document.fonts?.load("30px 'EB Garamond'"),
    ])
      .catch(() => {})
      .finally(() => {
        // A new object, so what was fitted before the font is fitted again.
        if (alive) setMeasure({italic: inFont('italic '), regular: inFont('')});
      });
    return () => {
      alive = false;
    };
  }, []);
  return measure;
}
