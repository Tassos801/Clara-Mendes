// Relative imports keep this module loadable by the plain-Node test runner,
// which cannot resolve the Vite "~" alias.
import {
  ART_PRODUCT_CATALOG,
  isArtProductOnSale,
  type ArtProductCatalog,
  type ArtProductFamily,
} from './artProductCatalog.ts';
import {
  ART_REGISTRY,
  findArtist,
  findArtwork,
  type ArtRegistry,
} from './artRegistry.ts';
import {HOME_SET_ANCHOR} from './homeSetPricing.ts';

/**
 * Home sets: the throw, the cushion and the mug of one artwork, bought as
 * three ordinary cart lines in one submit (the Wall Sets pattern). Derived
 * from data/art-product-catalog.json, so an artwork joins the day its third
 * piece is released and leaves the day one retires. No Shopify products, no
 * flags. The saving and its maths live in homeSetPricing.ts.
 */
export const HOME_SET_FAMILIES = [
  'blanket',
  'cushion',
  'printful-mug',
] as const satisfies readonly ArtProductFamily[];

export type HomeSetFamily = (typeof HOME_SET_FAMILIES)[number];

/** What the buyer calls each piece. */
export const HOME_SET_PIECE_LABELS: Record<HomeSetFamily, string> = {
  blanket: 'Throw',
  cushion: 'Cushion',
  'printful-mug': 'Mug',
};

export type HomeSet = {
  /** The artwork's slug in its collection (`the-milkmaid`). */
  slug: string;
  collection: string;
  artworkId: string;
  /** "The Milkmaid set". */
  name: string;
  artworkTitle: string;
  artistName: string | null;
  /** Product handles in display order: throw, cushion, mug. */
  handles: [string, string, string];
};

export function listHomeSets(
  catalog: ArtProductCatalog = ART_PRODUCT_CATALOG,
  registry: ArtRegistry = ART_REGISTRY,
): HomeSet[] {
  const groups = new Map<
    string,
    {
      artworkId: string;
      collection: string;
      slug: string;
      handles: Partial<Record<HomeSetFamily, string>>;
    }
  >();
  for (const product of catalog.products) {
    const family = HOME_SET_FAMILIES.find((entry) => entry === product.family);
    if (!family || !isArtProductOnSale(product, catalog)) continue;
    // One artwork can be on sale in two collections (a plain blanket and an
    // Art & Words blanket): a set stays inside one collection and one print.
    const key = `${product.collection}/${product.print}`;
    const group = groups.get(key) ?? {
      artworkId: product.artworkId,
      collection: product.collection,
      slug: product.print,
      handles: {},
    };
    group.handles[family] ??= product.handle;
    groups.set(key, group);
  }
  const sets: HomeSet[] = [];
  for (const group of groups.values()) {
    const handles = HOME_SET_FAMILIES.map((family) => group.handles[family]);
    if (handles.some((handle) => !handle)) continue;
    const artwork = findArtwork(group.artworkId, registry);
    if (!artwork) continue;
    const artworkTitle = (artwork.shortTitle ?? artwork.title).trim();
    sets.push({
      slug: group.slug,
      collection: group.collection,
      artworkId: group.artworkId,
      name: `${artworkTitle} set`,
      artworkTitle,
      artistName: findArtist(artwork.artistId, registry)?.name ?? null,
      handles: handles as [string, string, string],
    });
  }
  return sets;
}

const SETS_BY_HANDLE = new Map<string, HomeSet>();
for (const set of listHomeSets()) {
  for (const handle of set.handles) SETS_BY_HANDLE.set(handle, set);
}

/** The set a throw, cushion or mug belongs to, if its artwork has all three. */
export function homeSetForHandle(handle?: string | null): HomeSet | null {
  const key = handle?.trim().toLowerCase();
  return key ? (SETS_BY_HANDLE.get(key) ?? null) : null;
}

/** Where a set is bought: the throw's page, at the set block. */
export function homeSetPath(set: HomeSet): string {
  return `/products/${set.handles[0]}#${HOME_SET_ANCHOR}`;
}
