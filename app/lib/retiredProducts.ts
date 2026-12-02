// Relative imports keep this module loadable by the plain-Node test runner,
// which cannot resolve the Vite "~" alias.
import {
  ART_PRODUCT_CATALOG,
  retiredArtProducts,
  type ArtProductCatalog,
} from './artProductCatalog.ts';
import {ART_REGISTRY, findArtwork, type ArtRegistry} from './artRegistry.ts';
import {artistPath, publicArtists} from './artistShops.ts';
import {RETIRED_STUDIO_PRODUCTS} from './catalogFilters.ts';
import {
  isEditionCollection,
  PRINT_CATALOG,
  printHandle,
  type PrintCatalog,
} from './printCatalog.ts';

/**
 * Products the owner took off sale, and where their old pages send a
 * visitor. Nothing is listed by hand: the retired products are the released
 * products of every family with a `retired` record in
 * data/art-product-catalog.json, plus RETIRED_STUDIO_PRODUCTS
 * (catalogFilters.ts), and each target is worked out from what is on sale
 * now:
 *
 * 1. a museum product goes to the art print of the same artwork, when that
 *    print is released;
 * 2. otherwise to its artist's shop, when the artist is public;
 * 3. otherwise, and for the studio products, to the shop page.
 *
 * A target is always a page that is on sale itself, so one redirect ends the
 * trip. A product that was never released (a Draft of a retired family) has
 * no entry: its address was never public and keeps answering 404.
 */

/** The shop page: the target when nothing closer is on sale. */
export const SHOP_PATH = '/collections/all';

type Sources = {
  artProducts?: ArtProductCatalog;
  catalog?: PrintCatalog;
  registry?: ArtRegistry;
  studioProducts?: readonly string[];
};

function buildRedirects({
  artProducts = ART_PRODUCT_CATALOG,
  catalog = PRINT_CATALOG,
  registry = ART_REGISTRY,
  studioProducts = RETIRED_STUDIO_PRODUCTS,
}: Sources): Map<string, string> {
  const redirects = new Map<string, string>();
  for (const handle of studioProducts)
    redirects.set(handle.toLowerCase(), SHOP_PATH);

  // One art print per artwork (validateArtistLinks); an edition's prints
  // only carry its family products and are never released as prints.
  const prints = new Map<string, string>();
  for (const collection of catalog.collections) {
    if (isEditionCollection(collection)) continue;
    for (const print of collection.prints)
      if (print.released === true && print.artworkId)
        prints.set(print.artworkId, `/products/${printHandle(print)}`);
  }
  const artists = new Map(
    publicArtists({artProducts, catalog, registry}).map(({artist}) => [
      artist.id,
      artistPath(artist),
    ]),
  );
  for (const product of retiredArtProducts(artProducts)) {
    const artistId = findArtwork(product.artworkId, registry)?.artistId;
    redirects.set(
      product.handle,
      prints.get(product.artworkId) ??
        (artistId ? artists.get(artistId) : undefined) ??
        SHOP_PATH,
    );
  }
  return redirects;
}

let defaultRedirects: Map<string, string> | null = null;

/** Every retired product handle with the path its page redirects to. */
export function retiredProductRedirects(
  sources: Sources = {},
): ReadonlyMap<string, string> {
  if (Object.values(sources).some((source) => source !== undefined))
    return buildRedirects(sources);
  defaultRedirects ??= buildRedirects({});
  return defaultRedirects;
}

/**
 * The path a retired product's page redirects to (permanently), or null for
 * any other handle. Handles compare case-insensitively, as Shopify resolves
 * them, so a wrongly cased link is answered in one redirect too.
 */
export function retiredProductRedirect(
  handle: string | null | undefined,
  sources: Sources = {},
): string | null {
  const key = handle?.trim().toLowerCase();
  return key ? (retiredProductRedirects(sources).get(key) ?? null) : null;
}

/** Whether a handle is a product the owner took off sale. */
export function isRetiredProductHandle(
  handle: string | null | undefined,
  sources: Sources = {},
) {
  return retiredProductRedirect(handle, sources) !== null;
}

/**
 * The redirect for a request to a retired product's page, with the
 * request's query string kept (a feed link's `?country=`, campaign
 * parameters, click ids), or null for any other handle.
 */
export function retiredProductLocation(
  handle: string | null | undefined,
  search: string,
  sources: Sources = {},
): string | null {
  const target = retiredProductRedirect(handle, sources);
  return target ? `${target}${search}` : null;
}
