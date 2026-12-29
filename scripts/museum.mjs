#!/usr/bin/env node
/* eslint-disable no-console */

/**
 * Museum sourcing for the artist shops (docs/artist-shops/brief.md §5, §8).
 * Reads and writes data/art-registry.json and commits the raw museum record
 * of every fetched object under data/museum-evidence/. Originals are cached
 * in the launch folder and re-fetchable by URL, verified by checksum. Nothing
 * here touches Shopify or Prodigi.
 *
 *   npm run museum -- status
 *   npm run museum -- search <query…> [--museum met|aic|cma] [--title|--anywhere] [--sizes] [--limit 20] [--offset 0]
 *     (The Met by default; aic is the Art Institute of Chicago, cma the
 *     Cleveland Museum of Art. Matches artist names by default; --title
 *     matches titles; --sizes reads each image's pixel size from its first
 *     256 KB, or from the record where the museum states it)
 *   npm run museum -- fetch <artwork id> --artist <artist id> [--short-title "…"]
 *     (met-45434 or a bare Met object id, aic-8991, cma-1967.215,
 *     getty-90.PA.20, rijks-SK-A-2344, yale-12507, mia-8747; search covers met,
 *     aic, cma)
 *   npm run museum -- qualify [artwork id …]
 *
 * Owner decisions — run only on the owner's explicit instruction:
 *
 *   npm run museum -- review <artwork id> --rights|--master <cleared|blocked|pending> --by "<name>" [--note "…"]
 *   npm run museum -- approve-artist <artist id> --by "<name>" [--revoke]
 *   npm run museum -- trim <artwork id> --top <px> [--right|--bottom|--left <px>] --by "<name>" [--note "…"] [--clear]
 *     (edge insets in original pixels that take mount tabs or labels off the
 *     photograph; recording or clearing one resets the master review)
 */

import {createHash} from 'node:crypto';
import {
  createWriteStream,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
  existsSync,
} from 'node:fs';
import path from 'node:path';
import {Readable, Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {
  artworkId,
  findArtist,
  findArtwork,
  masterSize,
  screenArtworkRights,
  validateArtRegistry,
} from '../app/lib/artRegistry.ts';
import {
  CROP_SHAPES,
  MUSEUM_CROPS,
  cropPlan,
  cropsApproved,
  validateMuseumCrops,
} from '../app/lib/museumCrops.ts';
import {PRINT_CATALOG, PRINT_SIZES} from '../app/lib/printCatalog.ts';
import {FAMILY_SPECS, wholePanelLayout} from '../app/lib/artProductCatalog.ts';
import {renderCropPreviews} from './lib/museum-crop-previews.mjs';
import {ppiVerdict, qualifySizes} from './lib/museum-layout.mjs';
import {
  artworkRecord,
  attributionIssues,
  impressionKey,
  jpegDimensions,
  servedImageIssues,
} from './lib/museum-record.mjs';
import {openOriginal} from './lib/museum-originals.mjs';
import {museumSourceFor, parseArtworkRef} from './lib/museum-sources.mjs';
import {
  CATALOG_PATH,
  REPO_ROOT,
  resolveLocalPaths,
  unverifyArtworkMappings,
} from './lib/product-pipeline.mjs';

const REGISTRY_PATH = path.join(REPO_ROOT, 'data/art-registry.json');
const EVIDENCE_DIR = 'data/museum-evidence';
const USER_AGENT =
  'ClaraMendesCatalogue/1.0 (+https://shopclaramendes.com; open-access sourcing)';
/** Per museum: requests wait for its adapter's `request.minGapMs`. */
const lastRequestAt = new Map();

const [step = 'status', ...rest] = process.argv.slice(2);
const TRIM_EDGES = ['top', 'right', 'bottom', 'left'];
const VALUE_OPTIONS = [
  'artist',
  'artwork',
  'by',
  'collection',
  'limit',
  'master',
  'museum',
  'note',
  'offset',
  'rights',
  'short-title',
  ...TRIM_EDGES,
];
const options = {};
const flags = new Set();
const positional = [];
for (let index = 0; index < rest.length; index++) {
  const arg = rest[index];
  if (!arg.startsWith('--')) {
    positional.push(arg);
    continue;
  }
  const [name, inline] = arg.slice(2).split(/=(.*)/s, 2);
  if (VALUE_OPTIONS.includes(name)) {
    options[name] = inline ?? rest[++index];
  } else {
    flags.add(name);
  }
}

const steps = {
  'approve-artist': approveArtist,
  crops,
  fetch: fetchArtwork,
  qualify,
  review,
  search,
  status,
  trim,
};
if (!steps[step]) {
  console.error(
    `Unknown step "${step}". Steps: ${Object.keys(steps).sort().join(', ')}`,
  );
  process.exit(2);
}

const registry = JSON.parse(readFileSync(REGISTRY_PATH, 'utf8'));
const problems = validateArtRegistry(registry);
if (problems.length) {
  console.error(
    `data/art-registry.json is invalid:\n- ${problems.join('\n- ')}`,
  );
  process.exit(1);
}
const museumRoot = path.join(resolveLocalPaths().launchRoot, 'museum');

try {
  await steps[step]();
} catch (error) {
  console.error(`\n${step} failed: ${error.message}`);
  process.exit(1);
}

// ---------------------------------------------------------------- steps --

function status() {
  const links = catalogLinks();
  console.log('\nArtists');
  console.table(
    registry.artists.map((artist) => ({
      artist: artist.id,
      page: `/artists/${artist.slug}`,
      kind: artist.kind,
      approved: artist.approval.approved,
      artworks: registry.artworks.filter((a) => a.artistId === artist.id)
        .length,
    })),
  );
  if (!registry.artworks.length) {
    console.log(
      'No artworks yet. Next: npm run museum -- search <query> → fetch <id> --artist <artist id>',
    );
    return;
  }
  console.log('\nArtworks');
  console.table(
    registry.artworks.map((artwork) => {
      const screen = screenArtworkRights(
        artwork,
        findArtist(artwork.artistId, registry),
      );
      const qualified = artwork.original
        ? qualifySizes(masterSize(artwork))
            .filter((layout) => layout.verdict === 'qualified')
            .map((layout) => layout.size)
            .join(' ')
        : '';
      const link = links.get(artwork.id);
      return {
        artwork: artwork.id,
        title: truncate(artwork.shortTitle, 32),
        original: artwork.original
          ? `${artwork.original.width}×${artwork.original.height}${artwork.trim ? ' (trimmed)' : ''}${capped(artwork) ? ' (capped)' : ''}`
          : 'not fetched',
        screen: screen.pass ? 'pass' : `fail (${screen.reasons.length})`,
        rights: artwork.reviews.rights.status,
        master: artwork.reviews.master.status,
        '300ppi': qualified || '—',
        catalog: link
          ? `${link.collection}/${link.print}${link.released ? ' (released)' : ''}`
          : '—',
      };
    }),
  );
  console.log(`Originals: ${path.join(museumRoot, 'originals')}`);
}

/**
 * Review sheets for the product crops (data/museum-crops.json): every crop
 * outlined on its work, then shaped as its product, with ppi and coverage.
 * `--artwork <id>` renders one; `--collection <slug>` the works of one print
 * collection, with an overview per product. Local files only.
 */
async function crops() {
  const problems = validateMuseumCrops(MUSEUM_CROPS, registry);
  if (problems.length)
    throw new Error(
      `data/museum-crops.json is invalid:\n- ${problems.join('\n- ')}`,
    );
  const collection = options.collection
    ? PRINT_CATALOG.collections.find(
        (entry) => entry.slug === options.collection,
      )
    : null;
  if (options.collection && !collection)
    throw new Error(`unknown print collection ${options.collection}`);
  const ids = options.artwork
    ? [options.artwork]
    : collection
      ? collection.prints
          .map((print) => print.artworkId)
          .filter((id) => MUSEUM_CROPS.crops[id])
      : Object.keys(MUSEUM_CROPS.crops);
  const prints = PRINT_CATALOG.collections
    .filter((entry) => !entry.edition)
    .flatMap((entry) => entry.prints);
  const artworks = ids.map((id) => {
    const artwork = findArtwork(id, registry);
    if (!artwork) throw new Error(`unknown artwork ${id}`);
    const print = prints.find((entry) => entry.artworkId === id);
    return {
      artwork,
      fileStem: print
        ? `${String(print.sequence).padStart(2, '0')}-${print.slug}`
        : id,
      label: print?.title ?? artwork.shortTitle ?? artwork.title,
    };
  });
  const outDir = path.join(
    museumRoot,
    'crops',
    ...(collection ? [collection.slug] : []),
  );
  const written = await renderCropPreviews({
    artworks,
    data: MUSEUM_CROPS,
    originalsDir: path.join(museumRoot, 'originals'),
    outDir,
    registry,
    ...(collection ? {title: collection.title} : {}),
  });
  console.table(
    artworks.map(({artwork, label}) => {
      const plan = cropPlan(artwork.id, {data: MUSEUM_CROPS, registry});
      return Object.fromEntries([
        ['work', label],
        ...CROP_SHAPES.map((shape) => {
          const entry = plan.shapes.find((item) => item.shape === shape);
          return [
            shape,
            entry
              ? `${Math.round(entry.ppi)} ppi ${Math.round(entry.coverage * 100)}%${entry.verdict === 'qualified' ? '' : ' !'}`
              : '—',
          ];
        }),
        ['approved', cropsApproved(artwork.id, MUSEUM_CROPS)],
      ]);
    }),
  );
  console.log(`\n${written.length} review sheets in ${outDir}`);
  const pending = artworks.filter(
    ({artwork}) => !cropsApproved(artwork.id, MUSEUM_CROPS),
  );
  console.log(
    pending.length
      ? `Not approved yet (${pending.map(({artwork}) => artwork.id).join(', ')}): the owner reviews these sheets, then sets that work's approval in data/museum-crops.json.`
      : 'Every listed work is approved.',
  );
}

async function search() {
  const query = positional.join(' ').trim();
  if (!query) throw new Error('Usage: npm run museum -- search <query…>');
  const limit = Number(options.limit ?? 20);
  const offset = Number(options.offset ?? 0);
  let match = 'artist';
  if (flags.has('title')) match = 'title';
  if (flags.has('anywhere')) match = 'anywhere';
  const source = museumSourceFor(options.museum);
  const {json: found} = await getJson(
    source.searchUrl({limit, match, offset, q: query}),
    {source},
  );
  const page = source.searchPage(found);
  const shown = (page.ids ?? page.records).length;
  console.log(
    `\n${source.label}: ${page.total} objects match "${query}"; showing ${offset + 1}–${offset + shown}.`,
  );
  const candidates = [];
  const skipped = [];
  // The Met's search lists ids, read one by one; the others return records.
  const records = page.records ?? [];
  for (const id of page.ids ?? []) {
    // One unreadable record or dead image link must not end the search.
    try {
      records.push((await getJson(source.objectUrl(id), {cache: true, source})).json);
    } catch (error) {
      skipped.push(`${id}: ${error.message}`);
    }
  }
  for (const record of records) {
    const candidate = source.normalize(record);
    const recorded = source.sizeFromRecord(candidate);
    if (flags.has('sizes') && recorded) candidate.pixels = recorded;
    else if (flags.has('sizes') && candidate.imageUrl) {
      try {
        candidate.pixels = await headerDimensions(candidate.imageUrl, source);
      } catch (error) {
        candidate.imageError = error.message;
      }
    }
    candidates.push(candidate);
  }
  const impressions = new Map();
  for (const candidate of candidates) {
    const key = impressionKey(candidate);
    impressions.set(key, (impressions.get(key) ?? 0) + 1);
  }
  const registeredKeys = registeredImpressionKeys();
  console.table(
    candidates.map((candidate) => {
      const key = impressionKey(candidate);
      const id = artworkId(candidate.museum, candidate.objectId);
      const otherRegistered = (registeredKeys.get(key) ?? []).filter(
        (registered) => registered !== id,
      );
      const full = candidate.fullResolution;
      return {
        id,
        title: truncate(candidate.title, 56),
        artist: truncate(candidate.artistDisplayName, 24),
        date: candidate.date,
        publicDomain: candidate.publicDomain,
        image: Boolean(candidate.imageUrl),
        attribution: attributionIssues(candidate).join('; ') || 'ok',
        ...(flags.has('sizes')
          ? {
              pixels: candidate.pixels
                ? `${candidate.pixels.width}×${candidate.pixels.height}${
                    full &&
                    (full.width > candidate.pixels.width ||
                      full.height > candidate.pixels.height)
                      ? ` (capped; full ${full.width}×${full.height})`
                      : ''
                  }`
                : candidate.imageError
                  ? 'image unavailable'
                  : '?',
              '300ppi': candidate.pixels
                ? qualifySizes(candidate.pixels)
                    .filter((layout) => layout.verdict === 'qualified')
                    .map((layout) => layout.size)
                    .join(' ') || 'none'
                : '?',
            }
          : {}),
        impressions:
          [
            impressions.get(key) > 1 ? `${impressions.get(key)} here` : '',
            otherRegistered.length ? `also ${otherRegistered.join(', ')}` : '',
          ]
            .filter(Boolean)
            .join('; ') || '—',
        registered: registry.artworks.some((artwork) => artwork.id === id),
      };
    }),
  );
  console.log(
    'Same-title rows may be different impressions: compare the images before choosing one.',
  );
  if (skipped.length)
    console.log(`Skipped (record unreadable):\n- ${skipped.join('\n- ')}`);
  const file = path.join(
    museumRoot,
    'candidates',
    `${source.key}-${slugify(query)}-${offset}.json`,
  );
  mkdirSync(path.dirname(file), {recursive: true});
  writeJson(file, {
    candidates,
    fetchedAt: new Date().toISOString(),
    museum: source.key,
    offset,
    query,
    skipped,
    total: page.total,
  });
  console.log(`Candidates: ${file}`);
  console.log('Search results are candidates, not a publication queue.');
}

async function fetchArtwork() {
  if (!positional[0])
    throw new Error(
      'Usage: npm run museum -- fetch <artwork id> --artist <artist id> (met-45434, aic-8991, cma-1967.215, getty-90.PA.20, rijks-SK-A-2344, yale-12507, mia-8747)',
    );
  const {museum, objectId, source} = parseArtworkRef(positional[0]);
  const artist = findArtist(options.artist ?? '', registry);
  if (!artist)
    throw new Error(
      `--artist must be one of: ${registry.artists.map((a) => a.id).join(', ')}`,
    );
  if (artist.kind !== 'historical')
    throw new Error(`${artist.id} is not a historical artist`);

  // Museums whose records live at an opaque URL find it first.
  const recordUrl = source.resolveObjectUrl
    ? await source.resolveObjectUrl(objectId, (url) => getJson(url, {source}))
    : source.objectUrl(objectId);
  const fetched = await getJson(recordUrl, {source});
  // A museum that sends its whole record names the fields that are
  // committed (source.evidence): the record is read from those alone, so
  // the committed file reproduces it.
  const json = source.evidence ? source.evidence(fetched.json) : fetched.json;
  const raw = source.evidence
    ? `${JSON.stringify(json, null, 2)}\n`
    : fetched.raw;
  const candidate = source.normalize(json);
  if (candidate.objectId !== objectId)
    throw new Error(
      `${source.label} returned object ${candidate.objectId}; fetch ${artworkId(museum, candidate.objectId)}`,
    );
  if (!candidate.imageUrl)
    throw new Error(
      `${source.label} object ${objectId} has no open-access image${museum === 'aic' ? ' with a known full resolution' : ''}`,
    );

  const id = artworkId(museum, objectId);
  const previous = registry.artworks.find((artwork) => artwork.id === id);
  if (previous && previous.artistId !== artist.id)
    throw new Error(`${id} is already registered to ${previous.artistId}`);
  const fetchedAt = new Date().toISOString();
  const evidenceFile = `${EVIDENCE_DIR}/${id}.json`;
  mkdirSync(path.join(REPO_ROOT, EVIDENCE_DIR), {recursive: true});
  writeFileSync(path.join(REPO_ROOT, evidenceFile), raw);
  const original = await downloadOriginal(candidate.imageUrl, id, source);
  const served = servedImageIssues(candidate, original);
  if (served.length) throw new Error(`${id}: ${served.join('; ')}`);

  const record = artworkRecord(candidate, {
    artistId: artist.id,
    evidenceFile,
    fetchedAt,
    metadataSha256: sha256(raw),
    original,
    previous,
    shortTitle: options['short-title'],
  });
  if (previous) registry.artworks[registry.artworks.indexOf(previous)] = record;
  else registry.artworks.push(record);
  saveRegistry();

  const screen = screenArtworkRights(record, artist);
  console.log(`\n${id}: ${record.title}`);
  console.log(
    `${record.source.artistDisplayName}, ${record.date}. ${record.medium}.`,
  );
  console.log(`Credit: ${record.source.creditLine}`);
  console.log(
    `Original: ${original.width}×${original.height} ${original.contentType}, ${(original.bytes / 1e6).toFixed(1)} MB, sha256 ${original.sha256.slice(0, 12)}…`,
  );
  const full = record.source.fullResolution;
  if (full && (full.width > original.width || full.height > original.height))
    console.log(
      `Served at ${source.label}'s size cap; the museum's full resolution is ${full.width}×${full.height}.`,
    );
  if (candidate.copyright)
    console.log(`Copyright text on the record: ${candidate.copyright}`);
  const issues = attributionIssues(candidate);
  if (issues.length) console.log(`Attribution: ${issues.join('; ')}`);
  const siblings = (
    registeredImpressionKeys().get(impressionKey(candidate)) ?? []
  ).filter((other) => other !== id);
  if (siblings.length)
    console.log(
      `Possible other impression(s) already registered: ${siblings.join(', ')}. Compare them; keep both records.`,
    );
  console.log(
    screen.pass
      ? 'Rights screen: pass (still needs the owner rights review)'
      : `Rights screen: FAIL\n- ${screen.reasons.join('\n- ')}`,
  );
  if (previous) {
    for (const kind of ['rights', 'master']) {
      if (record.reviews[kind].note && record.reviews[kind] !== previous.reviews[kind])
        console.log(`${kind} review: ${record.reviews[kind].note}`);
    }
  }
  printQualification([record]);
}

function qualify() {
  const artworks = positional.length
    ? positional.map((id) => {
        const artwork = registry.artworks.find((a) => a.id === id);
        if (!artwork) throw new Error(`Unknown artwork ${id}`);
        return artwork;
      })
    : registry.artworks;
  printQualification(artworks);
}

function review() {
  const id = positional[0];
  const artwork = registry.artworks.find((a) => a.id === id);
  if (!artwork)
    throw new Error(
      'Usage: npm run museum -- review <artwork id> --rights|--master <status> --by "<name>"',
    );
  const kinds = ['rights', 'master'].filter((kind) => options[kind]);
  if (kinds.length !== 1)
    throw new Error('Pass exactly one of --rights <status> or --master <status>');
  const [kind] = kinds;
  const decision = options[kind];
  if (!['blocked', 'cleared', 'pending'].includes(decision))
    throw new Error(`--${kind} must be cleared, blocked or pending`);
  if (decision !== 'pending' && !options.by?.trim())
    throw new Error('--by "<name>" records who made the decision');
  if (decision === 'cleared' && kind === 'rights') {
    const screen = screenArtworkRights(
      artwork,
      findArtist(artwork.artistId, registry),
    );
    if (!screen.pass)
      throw new Error(
        `the rights screen fails, so it cannot be cleared:\n- ${screen.reasons.join('\n- ')}`,
      );
  }
  if (decision === 'cleared' && kind === 'master' && !artwork.original)
    throw new Error('fetch the original before clearing its master');
  artwork.reviews[kind] = {
    status: decision,
    ...(decision === 'pending' ? {} : {by: options.by.trim()}),
    at: new Date().toISOString(),
    ...(options.note?.trim() ? {note: options.note.trim()} : {}),
  };
  saveRegistry();
  console.log(`${id}: ${kind} review ${decision}`);
}

function trim() {
  const id = positional[0];
  const artwork = registry.artworks.find((a) => a.id === id);
  if (!artwork)
    throw new Error(
      'Usage: npm run museum -- trim <artwork id> --top <px> [--right|--bottom|--left <px>] --by "<name>"',
    );
  if (!artwork.original) throw new Error('fetch the original before trimming it');
  if (flags.has('clear')) {
    delete artwork.trim;
  } else {
    if (!options.by?.trim())
      throw new Error('--by "<name>" records who decided the trim');
    const insets = Object.fromEntries(
      TRIM_EDGES.map((edge) => [edge, Number(options[edge] ?? 0)]),
    );
    if (Object.values(insets).every((inset) => inset === 0))
      throw new Error('pass at least one of --top, --right, --bottom or --left');
    artwork.trim = {
      ...insets,
      at: new Date().toISOString(),
      by: options.by.trim(),
      ...(options.note?.trim() ? {note: options.note.trim()} : {}),
    };
  }
  // The master review covers the pixels that are printed, so a new trim
  // needs a new look.
  artwork.reviews.master = {status: 'pending', at: new Date().toISOString()};
  const problems = validateArtRegistry(registry);
  if (problems.length) throw new Error(problems.join('\n- '));
  saveRegistry();
  // Mapped prints were verified against the old print file.
  const catalog = JSON.parse(readFileSync(CATALOG_PATH, 'utf8'));
  const remap = unverifyArtworkMappings(
    catalog,
    id,
    `trim changed ${new Date().toISOString().slice(0, 10)}; re-prepare, re-upload and re-map`,
  );
  if (remap.length) {
    writeJson(CATALOG_PATH, catalog);
    console.log(
      `Prodigi mappings now unverified (re-prepare, upload and map again): ${remap.join(', ')}`,
    );
  }
  const size = masterSize(artwork);
  console.log(
    `${id}: ${artwork.trim ? `trimmed to ${size.width}×${size.height}` : 'trim cleared'}; master review reset to pending`,
  );
  printQualification([artwork]);
}

function approveArtist() {
  const artist = findArtist(positional[0] ?? '', registry);
  if (!artist)
    throw new Error(
      'Usage: npm run museum -- approve-artist <artist id> --by "<name>"',
    );
  if (flags.has('revoke')) {
    artist.approval = {approved: false};
  } else {
    if (!options.by?.trim())
      throw new Error('--by "<name>" records who approved the artist');
    artist.approval = {
      approved: true,
      at: new Date().toISOString(),
      by: options.by.trim(),
    };
  }
  saveRegistry();
  console.log(`${artist.id}: approved ${artist.approval.approved}`);
}

// -------------------------------------------------------------- helpers --

function printQualification(artworks) {
  const rows = artworks.flatMap((artwork) => {
    if (!artwork.original)
      return [{artwork: artwork.id, verdict: 'original not fetched'}];
    const master = masterSize(artwork);
    const original = `${artwork.original.width}×${artwork.original.height}${
      artwork.trim ? ` trimmed to ${master.width}×${master.height}` : ''
    }${
      capped(artwork)
        ? ` (capped; full ${artwork.source.fullResolution.width}×${artwork.source.fullResolution.height})`
        : ''
    }`;
    // The mug prints the whole work too, once in each of its two panels.
    const mug = wholePanelLayout(master, 'mug');
    return [
      ...qualifySizes(master, Object.keys(PRINT_SIZES)).map((layout) => ({
        artwork: artwork.id,
        size: layout.size,
        paper: `${layout.paperInches.width}×${layout.paperInches.height} in ${layout.orientation}`,
        image: `${layout.imageInches.width}×${layout.imageInches.height} in`,
        needs: `${layout.image.width}×${layout.image.height}px`,
        original,
        ppi: layout.nativePpi,
        verdict: layout.verdict,
      })),
      {
        artwork: artwork.id,
        size: 'mug',
        paper: `11 oz wrap, ${FAMILY_SPECS.mug.file.wholePanels.length} panels`,
        image: `${mug.imageMm.width}×${mug.imageMm.height} mm`,
        needs: `${mug.placements[0].width}×${mug.placements[0].height}px`,
        original,
        ppi: mug.nativePpi,
        verdict: ppiVerdict(mug.nativePpi),
      },
    ];
  });
  console.log(
    '\nSize qualification (full composition: prints on a white border, the mug twice on white; 300 ppi target)',
  );
  console.table(rows);
}

/** Served below the museum's full resolution (AIC's 3000 px cap). */
function capped(artwork) {
  const full = artwork.source.fullResolution;
  return Boolean(
    full &&
      artwork.original &&
      (full.width > artwork.original.width ||
        full.height > artwork.original.height),
  );
}

/** impression key → registered artwork ids, from their stored evidence. */
function registeredImpressionKeys() {
  const keys = new Map();
  for (const artwork of registry.artworks) {
    const key = impressionKey({
      artistDisplayName: artwork.source.artistDisplayName,
      title: artwork.title,
    });
    keys.set(key, [...(keys.get(key) ?? []), artwork.id]);
  }
  return keys;
}

/**
 * artwork id → the print-catalog entry that sells it. Edition collections
 * are skipped: their prints carry family products of a work another
 * collection sells as a print.
 */
function catalogLinks() {
  const catalog = JSON.parse(readFileSync(CATALOG_PATH, 'utf8'));
  const links = new Map();
  for (const collection of catalog.collections.filter(
    (entry) => !entry.edition,
  ))
    for (const print of collection.prints)
      if (print.artworkId)
        links.set(print.artworkId, {
          collection: collection.slug,
          print: print.slug,
          released: print.released === true,
        });
  return links;
}

/**
 * One request under its museum's policy: the adapter's headers and at least
 * `request.minGapMs` since that museum's previous request (retries too).
 */
async function request(
  url,
  {attempts = 4, headers = {}, source, timeoutMs = 60_000},
) {
  const policy = source.request;
  for (let attempt = 1; ; attempt++) {
    const wait =
      (lastRequestAt.get(source.key) ?? 0) + policy.minGapMs - Date.now();
    if (wait > 0) await delay(wait);
    lastRequestAt.set(source.key, Date.now());
    let response;
    try {
      response = await fetch(url, {
        headers: {'User-Agent': USER_AGENT, ...policy.headers, ...headers},
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      if (attempt >= attempts) throw new Error(`${url}: ${error.message}`);
      await delay(1000 * 2 ** (attempt - 1));
      continue;
    }
    if (response.ok) return response;
    const retryable = [429, 500, 502, 503, 504].includes(response.status);
    await response.body?.cancel();
    if (!retryable || attempt >= attempts)
      throw new Error(`${url}: HTTP ${response.status}`);
    const retryAfter = Number(response.headers.get('retry-after'));
    await delay(
      retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** (attempt - 1),
    );
  }
}

/** JSON plus its exact bytes; `cache` keeps search browsing polite. */
async function getJson(url, {cache = false, source}) {
  const cacheFile = path.join(
    museumRoot,
    'cache',
    `${createHash('sha1').update(url).digest('hex')}.json`,
  );
  if (cache && existsSync(cacheFile)) {
    const raw = readFileSync(cacheFile, 'utf8');
    return {json: JSON.parse(raw), raw};
  }
  const raw = await (await request(url, {source})).text();
  const json = JSON.parse(raw);
  if (cache) {
    mkdirSync(path.dirname(cacheFile), {recursive: true});
    writeFileSync(cacheFile, raw);
  }
  return {json, raw};
}

/**
 * An image's pixel size from its first 256 KB (cached by URL). Servers that
 * ignore the range (AIC's IIIF) are read as a stream and cancelled.
 */
async function headerDimensions(url, source) {
  const cacheFile = path.join(
    museumRoot,
    'cache',
    `${createHash('sha1').update(`dims:${url}`).digest('hex')}.json`,
  );
  if (existsSync(cacheFile)) return JSON.parse(readFileSync(cacheFile, 'utf8'));
  const response = await request(url, {
    headers: {Range: 'bytes=0-262143'},
    source,
  });
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  while (size < 262144) {
    const {done, value} = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  await reader.cancel();
  const dimensions = jpegDimensions(Buffer.concat(chunks));
  mkdirSync(path.dirname(cacheFile), {recursive: true});
  writeFileSync(cacheFile, JSON.stringify(dimensions));
  return dimensions;
}

async function downloadOriginal(url, id, source) {
  const extension = path.extname(new URL(url).pathname).toLowerCase() || '.jpg';
  const dir = path.join(museumRoot, 'originals');
  mkdirSync(dir, {recursive: true});
  const file = path.join(dir, `${id}${extension}`);
  const partial = `${file}.part`;
  // Cleveland's full-resolution TIFFs run to hundreds of megabytes.
  const response = await request(url, {source, timeoutMs: 1_800_000});
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.startsWith('image/'))
    throw new Error(`${url} is ${contentType || 'not an image'}`);
  const hash = createHash('sha256');
  let bytes = 0;
  try {
    await pipeline(
      Readable.fromWeb(response.body),
      new Transform({
        transform(chunk, _encoding, callback) {
          hash.update(chunk);
          bytes += chunk.length;
          callback(null, chunk);
        },
      }),
      createWriteStream(partial),
    );
  } catch (error) {
    rmSync(partial, {force: true});
    throw error;
  }
  renameSync(partial, file);
  const metadata = await openOriginal(file).metadata();
  // EXIF orientations 5–8 swap the displayed width and height.
  const swapped = (metadata.orientation ?? 1) >= 5;
  return {
    fileName: path.basename(file),
    sha256: hash.digest('hex'),
    bytes,
    contentType: contentType.split(';')[0],
    width: swapped ? metadata.height : metadata.width,
    height: swapped ? metadata.width : metadata.height,
  };
}

function saveRegistry() {
  const after = validateArtRegistry(registry);
  if (after.length)
    throw new Error(`refusing to save an invalid registry:\n- ${after.join('\n- ')}`);
  writeJson(REGISTRY_PATH, registry);
}

function writeJson(file, value) {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

function sha256(text) {
  return createHash('sha256').update(text).digest('hex');
}

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}

function truncate(text, length) {
  return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/* eslint-enable no-console */
