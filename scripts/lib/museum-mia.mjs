/**
 * The Minneapolis Institute of Art's collection records, as pure functions
 * over their JSON so the tests cover them without the network. Each object
 * has one record (search.artsmia.org/id/<id>) with the catalogue fields, a
 * `rights_type` of "Public Domain" for works free of known copyright, the
 * image's pixel size, and where its image is kept (`Cache_Location` and
 * `Primary_RenditionNumber`): the file behind the download button of the
 * object's own page. The museum's image page says that images of works
 * marked Public Domain may be copied and used, also for commercial
 * purposes, without asking; it is a Public Domain Mark, not a CC0 waiver.
 *
 * Works are identified by the museum's object id (`mia-8747`), the number
 * in its own URLs; the accession number is kept beside it.
 */

export const MIA_RECORDS = 'https://search.artsmia.org/id';
export const MIA_IMAGES = 'https://img.artsmia.org/web_objects_cache';
export const MIA_RIGHTS_EVIDENCE_URL =
  'https://new.artsmia.org/copyright-and-image-access';

/**
 * The record fields committed as evidence, in this order. The museum sends
 * the whole record with no field list of its own; a fixed list keeps the
 * committed record (and its checksum) to the catalogue facts: free of the
 * museum's descriptive text, gallery location, lists and update stamps.
 */
export const MIA_FIELDS = [
  'id',
  'accession_number',
  'title',
  'TitleAlt',
  'artist',
  'role',
  'life_date',
  'nationality',
  'country',
  'dated',
  'medium',
  'dimension',
  'classification',
  'object_name',
  'portfolio',
  'signed',
  'creditline',
  'department',
  'rights_type',
  'Rights_Image_Display',
  'image',
  'image_width',
  'image_height',
  'Cache_Location',
  'Primary_RenditionNumber',
];

/** A fetched record cut to MIA_FIELDS (a field the record lacks is left out). */
export function miaEvidence(record) {
  return Object.fromEntries(
    MIA_FIELDS.filter((field) => record?.[field] !== undefined).map((field) => [
      field,
      record[field],
    ]),
  );
}

const text = (value) => (typeof value === 'string' ? value.trim() : '');

/**
 * "Katsushika Hokusai; Publisher: Nishimuraya Yohachi" → the makers with
 * their roles. A part with no role of its own takes the record's `role`.
 */
export function miaMakers(artist, role = '') {
  return text(artist)
    .split(/\s*;\s*/)
    .filter(Boolean)
    .map((part) => {
      const match = part.match(/^([^:]+):\s*(.+)$/);
      return match
        ? {name: match[2].trim(), role: match[1].trim()}
        : {name: part, role: text(role)};
    });
}

/** The full-size file of the object page's download button, or ''. */
export function miaImageUrl(record) {
  const folder = text(record?.Cache_Location).replace(/\\+/g, '/');
  const stem = text(record?.Primary_RenditionNumber).replace(/\.[a-z]+$/i, '');
  if (record?.image !== 'valid' || !folder || !stem) return '';
  if (!/^[0-9/]+$/.test(folder) || !/^[A-Za-z0-9_-]+$/.test(stem)) return '';
  return `${MIA_IMAGES}/${folder}/${stem}_full.jpg`;
}

/**
 * Roles that name the maker's own craft: the maker is the work's author,
 * not a qualified attribution ("Attributed to", "Workshop of", "After").
 * Minneapolis gives Anna Atkins' cyanotypes the role "Photographer"
 * (mia-99168).
 */
const AUTHOR_ROLES = new Set(['Artist', 'Photographer']);

/** A Mia record as a candidate. */
export function normalizeMiaArtwork(record) {
  const objectId = record?.id == null ? '' : String(record.id);
  const makers = miaMakers(record?.artist, record?.role);
  // The record's own role names what the first maker did; a publisher or a
  // printer listed after it is not an artist of the work.
  const artists = makers.filter(
    (maker, index) => index === 0 || maker.role === 'Artist',
  );
  const role = artists[0]?.role ?? '';
  const width = Number(record?.image_width);
  const height = Number(record?.image_height);
  const title = text(record?.title);
  return {
    accessionNumber: text(record?.accession_number),
    apiUrl: objectId ? `${MIA_RECORDS}/${objectId}` : '',
    artistDisplayName: artists[0]?.name ?? '',
    artistPrefix: role && !AUTHOR_ROLES.has(role) ? role : '',
    artists: artists.map((maker) => maker.name),
    copyright: '',
    creditLine: text(record?.creditline),
    date: text(record?.dated),
    // The first line is the work; later lines are its frame or mount.
    dimensions: text(record?.dimension).split(/\r?\n/)[0].trim(),
    imageUrl: miaImageUrl(record),
    medium: text(record?.medium),
    museum: 'mia',
    objectId,
    objectUrl: `https://collections.artsmia.org/art/${objectId}`,
    pixels:
      Number.isInteger(width) && Number.isInteger(height) && width > 0
        ? {height, width}
        : null,
    proposedShortTitle: title,
    publicDomain: text(record?.rights_type) === 'Public Domain',
    rightsEvidenceUrl: MIA_RIGHTS_EVIDENCE_URL,
    series: text(record?.portfolio),
    title,
  };
}

/** The Minneapolis Institute of Art behind `npm run museum` (`mia-<object id>`). */
export const MIA_SOURCE = {
  key: 'mia',
  label: 'Minneapolis Institute of Art',
  idPattern: /^\d+$/,
  request: {headers: {}, minGapMs: 1000},
  searchUrl: () => {
    throw new Error(
      'search is not available for Minneapolis; fetch mia-<object id> (the number in collections.artsmia.org/art/<id>)',
    );
  },
  searchPage: () => ({records: [], total: 0}),
  objectUrl: (objectId) => `${MIA_RECORDS}/${objectId}`,
  evidence: miaEvidence,
  normalize: normalizeMiaArtwork,
  proposeShortTitle: text,
  evidenceObjectId: (json) => normalizeMiaArtwork(json).objectId,
  sizeFromRecord: (candidate) => candidate.pixels,
};
