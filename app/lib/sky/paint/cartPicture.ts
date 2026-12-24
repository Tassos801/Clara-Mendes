import {loadSkyCatalog} from '../catalog.ts';
import {skyPaintingKeys} from '../configuratorState.ts';
import {fromCartAttributes, isPainted, type PaintedParams} from '../params.ts';
import {Easel} from './canvas.ts';
import {composePainting, type Painting} from './composition.ts';
import {pictureOnly, shrink} from './shrink.ts';

type Attributes = Parameters<typeof fromCartAttributes>[0];

/** In pixels: twice the size it is shown at. */
const WIDTH = 176;
const HEIGHT = 220;
/** A customer may try many skies; the cart needs the last few. */
const KEPT = 12;

/** Finished pictures, so opening the cart doesn't paint them again. */
const finished = new Map<string, HTMLCanvasElement>();

/** The sky and what stands under it. The words don't show in the cart. */
const keyOf = (params: PaintedParams) => skyPaintingKeys(params, '8x10').picture;

/** Keeps a small copy of a finished sheet, and drops the oldest. */
function keep(key: string, painting: Painting, sheet: HTMLCanvasElement) {
  const picture = document.createElement('canvas');
  picture.width = WIDTH;
  picture.height = HEIGHT;
  shrink(sheet, picture, pictureOnly(painting, sheet.width));
  finished.delete(key);
  finished.set(key, picture);
  for (const oldest of finished.keys()) {
    if (finished.size <= KEPT) break;
    finished.delete(oldest);
  }
  return picture;
}

/** The studio has just painted this sky: the cart can show it at once. */
export function keepCartPicture(
  params: PaintedParams,
  painting: Painting,
  sheet: HTMLCanvasElement,
) {
  keep(keyOf(params), painting, sheet);
}

/**
 * Paints the sky a cart line describes into a small canvas. Calls `done`
 * with false when the line isn't a painting this page can make.
 */
export function paintCartPicture(
  target: HTMLCanvasElement,
  attributes: Attributes,
  done: (painted: boolean) => void,
) {
  const line = fromCartAttributes(attributes);
  if (!line.ok || !isPainted(line.params)) {
    done(false);
    return () => {};
  }
  const {params} = line;
  const key = keyOf(params);
  const put = (picture: HTMLCanvasElement) => {
    target.getContext('2d')?.drawImage(picture, 0, 0);
    done(true);
  };
  const ready = finished.get(key);
  if (ready) {
    put(ready);
    return () => {};
  }
  let easel: Easel | null = null;
  let stopped = false;
  const work = async () => {
    const catalog = await loadSkyCatalog();
    if (stopped) return;
    const painting = composePainting({params, size: '8x10', catalog});
    const sheet = document.createElement('canvas');
    sheet.width = painting.width;
    sheet.height = Math.round(painting.height);
    easel = new Easel(sheet, () => put(keep(key, painting, sheet)));
    easel.paint(painting, {sky: key, picture: key}, {instant: true});
  };
  work().catch(() => {
    if (!stopped) done(false);
  });
  return () => {
    stopped = true;
    easel?.dispose();
  };
}
