import type {Plugin} from 'vite';
import type {ArtProductCatalog} from './artProductCatalog.ts';

/**
 * What the browser needs of data/art-product-catalog.json: each product's
 * identity and release state, its variants' options (a single-variant
 * product shows its one size) and whether its files are cover crops (`fit`,
 * which changes its copy). That is all the storefront reads to list,
 * rank and describe family products. The pipeline's records (SKUs, supplier
 * mappings, file provenance and hashes, Shopify ids, inventory, prices) stay
 * in the server bundle and the scripts; the orders/paid webhook, which reads
 * variant mappings, runs on the server only.
 * scripts/artProductCatalogForBrowser.node-test.mjs checks that every
 * storefront reader answers the same from both.
 */
export function artProductCatalogForBrowser(
  catalog: ArtProductCatalog,
): ArtProductCatalog {
  return {
    ...catalog,
    products: catalog.products.map((product) => ({
      artworkId: product.artworkId,
      collection: product.collection,
      family: product.family,
      // The one fact kept of the file records: a pattern or a picture cut
      // edge to edge is described differently (isCoverProduct and
      // isEdgeProduct read `fit` where a product has no assets). The same rule as there, written out so this module
      // stays free of the catalog for vite.config.ts.
      ...sharedFit(Object.values(product.assets?.files ?? {})),
      handle: product.handle,
      orientation: product.orientation,
      print: product.print,
      released: product.released,
      title: product.title,
      variants: product.variants.map(({option}) => ({option})),
    })),
  } as unknown as ArtProductCatalog;
}

function sharedFit(
  files: {provenance?: {aiFill?: Record<string, unknown>}}[],
) {
  const fit = files[0]?.provenance?.aiFill?.fit;
  return (fit === 'cover' || fit === 'edge') &&
    files.every((file) => file.provenance?.aiFill?.fit === fit)
    ? {fit}
    : {};
}

const CATALOG_FILE = '/data/art-product-catalog.json';

/**
 * Vite plugin: the client build imports `artProductCatalogForBrowser`'s view
 * of the catalog instead of the whole file (about 1 MB of JavaScript that
 * the root route made every page download). Server builds keep it whole.
 */
export function browserArtProductCatalog(): Plugin {
  return {
    name: 'clara:browser-art-product-catalog',
    // Before vite:json turns the file into a module.
    enforce: 'pre',
    transform(code, id, options) {
      const server =
        options?.ssr || this?.environment?.config.consumer === 'server';
      const file = id.split('?')[0].replaceAll('\\', '/');
      if (server || !file.endsWith(CATALOG_FILE)) return null;
      const catalog = JSON.parse(code) as ArtProductCatalog;
      return {code: JSON.stringify(artProductCatalogForBrowser(catalog)), map: null};
    },
  };
}
