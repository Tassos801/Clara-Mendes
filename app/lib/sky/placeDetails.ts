import type {PlaceResult} from './places.server.ts';

function formatCoordinates({lat, lon}: Pick<PlaceResult, 'lat' | 'lon'>) {
  const latitude = `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? 'N' : 'S'}`;
  const longitude = `${Math.abs(lon).toFixed(2)}° ${lon >= 0 ? 'E' : 'W'}`;
  return `${latitude}, ${longitude}`;
}

function areaOf({country, region}: PlaceResult) {
  return region ? `${region}, ${country}` : country;
}

/**
 * The second line of each place in the list: its country, with the state in
 * the US. Hundreds of towns share a name within one country, and the wrong
 * one prints the wrong sky, so two results that would still read the same
 * also show their coordinates.
 */
export function placeDetails(results: readonly PlaceResult[]): string[] {
  const seen = new Map<string, number>();
  const key = (result: PlaceResult) => `${result.name}|${areaOf(result)}`;
  for (const result of results) {
    seen.set(key(result), (seen.get(key(result)) ?? 0) + 1);
  }
  return results.map((result) =>
    (seen.get(key(result)) ?? 0) > 1
      ? `${areaOf(result)} · ${formatCoordinates(result)}`
      : areaOf(result),
  );
}

/** The sky barely changes over a short distance, so a near town will do. */
export const NO_PLACES_MESSAGE =
  'No places found. Try the nearest larger town.';
