import {loadSkyCatalog} from '../catalog.ts';
import {fromCartAttributes, isPainted} from '../params.ts';
import {Easel} from './canvas.ts';
import {composePainting} from './composition.ts';
import {pictureOnly, shrink} from './shrink.ts';

type Attributes = Parameters<typeof fromCartAttributes>[0];

/** Finished pictures, so opening the cart again doesn't paint them again. */
const finished = new Map<string, HTMLCanvasElement>();

/**
 * Paints the sky a cart line describes into a small canvas. Calls `done`
 * with false when the line isn't a painting this page can make.
 */
export function paintCartPicture(
  target: HTMLCanvasElement,
  attributes: Attributes,
  done: (painted: boolean) => void,
) {
  const key = JSON.stringify(attributes);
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
    const line = fromCartAttributes(attributes);
    if (!line.ok || !isPainted(line.params)) return done(false);
    const catalog = await loadSkyCatalog();
    if (stopped) return;
    const painting = composePainting({params: line.params, size: '8x10', catalog});
    const sheet = document.createElement('canvas');
    sheet.width = painting.width;
    sheet.height = Math.round(painting.height);
    easel = new Easel(sheet, () => {
      const picture = document.createElement('canvas');
      picture.width = target.width;
      picture.height = target.height;
      shrink(sheet, picture, pictureOnly(painting, sheet.width));
      finished.set(key, picture);
      put(picture);
    });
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
