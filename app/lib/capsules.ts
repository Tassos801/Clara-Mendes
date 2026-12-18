// Relative imports keep this module loadable by the plain-Node test runner,
// which cannot resolve the Vite "~" alias.
import artCatalog from '../../data/original-art-catalog.json' with {type: 'json'};
import {
  ART_PRODUCT_CATALOG,
  releasedArtProductTypes,
  type ArtProductCatalog,
} from './artProductCatalog.ts';
import {ORIGINAL_ART_COLLECTIONS} from './catalogFilters.ts';
import {
  PRINT_CATALOG,
  releasedPrintCollections,
  type PrintCatalog,
} from './printCatalog.ts';

export type Capsule = {
  /** Product handles belonging to this capsule, from the catalog source. */
  handles: string[];
  /** Site-relative artwork path used for the capsule's share card. */
  image: string;
  /** Print-catalog collections: museum reproductions are never "original". */
  kind?: 'museum' | 'studio';
  note: string;
  /** Offered sizes; set only for print-catalog collections. */
  sizeLabels?: string[];
  /** Some members are not sold in every listed size. */
  sizesVary?: boolean;
  slug: string;
  title: string;
};

/**
 * The five art capsules with their member product handles, derived from the
 * authoritative catalog data so storefront filtering can work before (and
 * independently of) matching Shopify collections existing.
 */
export const CAPSULES: Capsule[] = ORIGINAL_ART_COLLECTIONS.map(
  (collection) => ({
    handles: artCatalog
      .filter((item) => item.capsule === collection.title)
      .map((item) => item.handle),
    image:
      artCatalog.find((item) => item.capsule === collection.title)?.image ?? '',
    note: collection.note,
    slug: collection.handle,
    title: collection.title,
  }),
);

export function getCapsuleBySlug(slug?: string | null): Capsule | null {
  if (!slug) return null;
  const normalized = slug.trim().toLowerCase();
  return CAPSULES.find((capsule) => capsule.slug === normalized) ?? null;
}

/**
 * Storefront `products(query:)` clause selecting the capsule's members.
 *
 * The catalog sync tags each print with its capsule title, and tag is a
 * supported product search field. (Handle is not — Shopify silently ignores
 * unsupported fields and would return the entire catalog.)
 */
export function buildCapsuleTagQuery(capsule: Capsule) {
  return `tag:"${capsule.title}"`;
}

/**
 * The five launch capsules plus every print-catalog collection with at least
 * one released print (data/print-catalog.json), carrying only its released
 * members.
 */
export function listShopCapsules(
  printCatalog: PrintCatalog = PRINT_CATALOG,
): Capsule[] {
  return [...CAPSULES, ...releasedPrintCollections(printCatalog)];
}

export function getShopCapsuleBySlug(
  slug?: string | null,
  printCatalog: PrintCatalog = PRINT_CATALOG,
): Capsule | null {
  const normalized = slug?.trim().toLowerCase();
  return (
    listShopCapsules(printCatalog).find(
      (capsule) => capsule.slug === normalized,
    ) ?? null
  );
}

/** The shop capsule a product belongs to, including print-catalog collections. */
export function findShopCapsuleForHandle(
  handle?: string | null,
  printCatalog: PrintCatalog = PRINT_CATALOG,
): Capsule | null {
  const key = handle?.toLowerCase();
  if (!key) return null;
  return (
    listShopCapsules(printCatalog).find((capsule) =>
      capsule.handles.includes(key),
    ) ?? null
  );
}

/**
 * Product types whose shop tab keeps a museum collection selected: its
 * prints, and each other type its works are on sale as (a museum work is
 * also a framed print, a canvas, a phone case and more). A type the
 * collection has no work in is left out, so that tab opens the shop's list
 * of the type and never an empty page (Floating World has no plant pot).
 */
export function museumCapsuleProductTypes(
  slug: string,
  artCatalog: ArtProductCatalog = ART_PRODUCT_CATALOG,
): string[] {
  return ['Art Prints', ...releasedArtProductTypes(artCatalog, slug)];
}

/** Only the launch capsules have landing pages; the rest use the shop filter. */
export function shopCapsulePath(slug: string) {
  return CAPSULES.some((capsule) => capsule.slug === slug)
    ? `/collections/${slug}`
    : `/collections/all?capsule=${slug}`;
}

export function shopCapsuleDescription(capsule: Capsule) {
  if (capsule.sizeLabels?.length) {
    const count = capsule.handles.length;
    const prints = count === 1 ? 'print' : 'prints';
    const sizes = `${joinLabels(capsule.sizeLabels)}${capsule.sizesVary ? ' (sizes vary by work)' : ''}`;
    if (capsule.kind === 'museum')
      return `${capsule.title} — ${capsule.note}. ${count} ${prints} of public-domain works from museum collections, each printed whole on a white border and available unframed in ${sizes}.`;
    return `${capsule.title} — ${capsule.note}. ${count} Clara Mendes ${prints} of our own, available unframed in ${sizes}.`;
  }
  return `The ${capsule.title} capsule — ${capsule.note}. Three coordinated Clara Mendes prints of our own.`;
}

function joinLabels(labels: string[]) {
  return labels.length < 3
    ? labels.join(' and ')
    : `${labels.slice(0, -1).join(', ')}, and ${labels.at(-1)}`;
}
