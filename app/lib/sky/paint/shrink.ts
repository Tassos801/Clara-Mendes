import type {Painting} from './composition.ts';

/**
 * A small copy of a big painting. Browsers average only a few pixels when
 * they scale, so thousands of strokes turn to grain in one step: halve the
 * picture until the last step is a small one. `crop` in the source's pixels.
 */
export function shrink(
  source: HTMLCanvasElement,
  target: HTMLCanvasElement,
  [x, y, w, h]: readonly [number, number, number, number],
) {
  let from = source;
  let [left, top, width, height] = [x, y, w, h];
  while (width > target.width * 2) {
    const half = document.createElement('canvas');
    half.width = Math.ceil(width / 2);
    half.height = Math.ceil(height / 2);
    const context = half.getContext('2d');
    if (!context) return;
    context.drawImage(from, left, top, width, height, 0, 0, half.width, half.height);
    [from, left, top, width, height] = [half, 0, 0, half.width, half.height];
  }
  const context = target.getContext('2d');
  if (!context) return;
  context.imageSmoothingQuality = 'high';
  context.clearRect(0, 0, target.width, target.height);
  context.drawImage(from, left, top, width, height, 0, 0, target.width, target.height);
}

/** The painting without its paper, 4:5, in the pixels of its canvas. */
export function pictureOnly(
  {box, width}: Pick<Painting, 'box' | 'width'>,
  canvasWidth: number,
): [number, number, number, number] {
  const scale = canvasWidth / width;
  const h = box.y1 - box.y0 - 8;
  const w = h * 0.8;
  return [
    ((box.x0 + box.x1 - w) / 2) * scale,
    (box.y0 + 4) * scale,
    w * scale,
    h * scale,
  ];
}
