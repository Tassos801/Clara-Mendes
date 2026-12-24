// Relative imports keep this module loadable by the plain-Node test runner.
import {foldName} from './artRegistry.ts';
import {PERSONALISED_RELEASE_FLAGS, SKY_PRODUCT_HANDLE} from './catalogFilters.ts';
import {YOUR_SKY_PAGE} from './featurePages.ts';

/**
 * The star map has a page of its own and is kept out of every product list,
 * so Shopify's search never returns it: "star map" said "Nothing in the
 * shop". These are the words people use for it.
 */
const SKY_PHRASES = [
  'your sky',
  'star map',
  'starmap',
  'star chart',
  'star print',
  'star poster',
  'sky map',
  'sky chart',
  'sky print',
  'night sky',
  'constellation',
  'personalis',
  'personaliz',
];
const SKY_WORDS = new Set(['sky', 'star', 'stars', 'custom', 'customised', 'customized']);

export type SearchFeature = {line: string; name: string; path: string};

export function searchFeaturePages(term: string): SearchFeature[] {
  if (!PERSONALISED_RELEASE_FLAGS[SKY_PRODUCT_HANDLE]) return [];
  const folded = foldName(term);
  const asked =
    SKY_WORDS.has(folded) ||
    SKY_PHRASES.some((phrase) => ` ${folded}`.includes(` ${phrase}`));
  return asked
    ? [
        {
          line: 'A personalised star map, painted and printed to order',
          name: YOUR_SKY_PAGE.navLabel,
          path: YOUR_SKY_PAGE.path,
        },
      ]
    : [];
}
