// Relative imports keep this module loadable by the plain-Node test runner.
import {getShopCapsuleBySlug} from './capsules.ts';
import {countActiveFacets, parseFacetSelection} from './catalogFacets.ts';
import {getCollectionSortValue} from './collectionSort.ts';

/**
 * `/collections/all` has two faces. With nothing chosen it is the shop's
 * front: the places, the artists and the collections, no list. The list of
 * every product stands at `?view=list`; a type, a capsule, a filter or a
 * sort opens a list by itself and needs no `view`.
 */
export const SHOP_LIST_PATH = '/collections/all?view=list';

function chosen(params: URLSearchParams): boolean {
  return (
    getShopCapsuleBySlug(params.get('capsule')) !== null ||
    getCollectionSortValue(params) !== 'featured' ||
    countActiveFacets(parseFacetSelection(params)) > 0
  );
}

/** The address opens on the shop's front, not on a list. */
export function opensShopFront(params: URLSearchParams): boolean {
  return params.get('view') !== 'list' && !chosen(params);
}

/**
 * For a link or a control inside a list: the same address, with `view=list`
 * only where the address alone would open the front. Taking the last filter
 * off a list leaves the shopper in the list.
 */
export function keepInList(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params);
  next.delete('view');
  if (!chosen(next)) next.set('view', 'list');
  return next;
}
