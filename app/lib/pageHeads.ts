/**
 * The pages behind the pictures of /collections/all that open on a large
 * picture of their own: each public artist, and our own print collections.
 * The files are cut by scripts/build-page-heads.mjs from the first work each
 * page lists. A new artist without one opens on the print's own picture until
 * it is made.
 */
export const PAGE_HEADS: readonly string[] = [
  // Artists
  'abraham-mignon',
  'alphonse-mucha',
  'anna-atkins',
  'armand-guillaumin',
  'arthur-silver',
  'dagobert-peche',
  'degas',
  'henri-edmond-cross',
  'henri-rousseau',
  'hiroshige',
  'hokusai',
  'jan-davidsz-de-heem',
  'jan-van-huysum',
  'kamisaka-sekka',
  'kandinsky',
  'kate-faulkner',
  'klimt',
  'mondrian',
  'monet',
  'odilon-redon',
  'ohara-koson',
  'paul-gauguin',
  'pierre-joseph-redoute',
  'renoir',
  'sakai-hoitsu',
  'suzuki-kiitsu',
  'theo-van-hoytema',
  'van-gogh',
  'vermeer',
  'william-morris',
  'yoshida-hiroshi',
  // Our own collections
  'midnight-garden',
  'neo-deco',
  'patina-blue',
  'quiet-form',
  'sunlit-mosaic',
];

/** The widths beside the full 1200 px file, as `<slug>-<width>.jpg`. */
export const PAGE_HEAD_WIDTHS = [560, 800] as const;

const FULL_WIDTH = 1200;
const FOLDER = '/images/shop-front/heads';

export type PageHeadPicture = {
  src: string;
  srcSet?: string;
  width: number;
  height: number;
};

export function pageHeadPicture(slug: string): PageHeadPicture | null {
  if (!PAGE_HEADS.includes(slug)) return null;
  const src = `${FOLDER}/${slug}.jpg`;
  return {
    src,
    srcSet: [
      ...PAGE_HEAD_WIDTHS.map((width) => `${FOLDER}/${slug}-${width}.jpg ${width}w`),
      `${src} ${FULL_WIDTH}w`,
    ].join(', '),
    width: FULL_WIDTH,
    height: (FULL_WIDTH * 2) / 3,
  };
}

/** The same detail at the size of a tile. */
export function pageHeadTile(slug: string): string | null {
  return PAGE_HEADS.includes(slug) ? `${FOLDER}/${slug}-560.jpg` : null;
}
