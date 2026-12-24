import {moonPhaseName} from '../describe.ts';
import type {Painting} from './composition.ts';
import {compassWord} from './view.ts';

const MOST_NAMES = 4;

export function joinNames(names: string[]) {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * What the customer is looking at, for the line under the preview and for
 * screen readers: "Looking south: a full Moon, Jupiter and Antares."
 */
export function describePainting(
  painting: Pick<Painting, 'inPicture' | 'moon' | 'view' | 'sunAltitude'>,
) {
  const {inPicture, moon, view} = painting;
  const names = [...new Set(inPicture)]
    .slice(0, MOST_NAMES)
    .map((name) =>
      name === 'the Moon' && moon
        ? `the ${moonPhaseName(moon.fraction, moon.waxing).toLowerCase()}`
        : name,
    );
  const looking = `Looking ${compassWord(view.facing)}`;
  return names.length
    ? `${looking}: ${joinNames(names)}.`
    : `${looking}, under quiet stars.`;
}
