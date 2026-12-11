import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import * as registry from '../app/lib/artRegistry.ts';
import * as aic from './lib/museum-aic.mjs';
import * as cma from './lib/museum-cma.mjs';
import * as mia from './lib/museum-mia.mjs';
import {
  artworkRecord,
  attributionIssues,
  servedImageIssues,
} from './lib/museum-record.mjs';
import {
  evidenceObjectId,
  MUSEUM_SOURCES,
  museumSourceFor,
  parseArtworkRef,
} from './lib/museum-sources.mjs';
import {REPO_ROOT} from './lib/product-pipeline.mjs';

/** AIC's record of Kandinsky's Improvisation No. 30 (fields as fetched, 2026-10-14). */
const AIC_8991 = {
  data: {
    id: 8991,
    title: 'Improvisation No. 30 (Cannons)',
    thumbnail: {
      lqip: 'data:image/gif;base64,R0lG',
      width: 10199,
      height: 10244,
      alt_text: 'Abstract painting in various bright colors.',
    },
    main_reference_number: '1931.511',
    date_display: '1913',
    artist_display:
      'Vasily Kandinsky\nBorn Moscow (formerly Russian Empire, now Russia), 1866; died Neuilly-sur-Seine, France, 1944',
    dimensions: '111 × 111.3 cm (43 11/16 × 43 13/16 in.)',
    medium_display: 'Oil on canvas',
    credit_line: 'Arthur Jerome Eddy Memorial Collection',
    is_public_domain: true,
    artist_title: 'Vasily Kandinsky',
    artist_titles: ['Vasily Kandinsky'],
    image_id: 'b5bc6b66-9e6e-fe57-dcec-fc49e820e904',
  },
  info: {version: '1.16'},
  config: {iiif_url: 'https://www.artic.edu/iiif/2'},
};

/** Cleveland's record of Mondrian's 1967.215 (fields as fetched, 2026-10-14). */
const CMA_1967_215 = {
  data: {
    id: 143278,
    accession_number: '1967.215',
    share_license_status: 'CC0',
    title: 'Composition with Red, Yellow, and Blue',
    creation_date: '1927',
    technique: 'oil on canvas',
    measurements:
      'Framed: 62.2 x 62.6 x 10.8 cm (24 1/2 x 24 5/8 x 4 1/4 in.); Unframed: 49.5 x 49.5 cm (19 1/2 x 19 1/2 in.)',
    copyright: null,
    url: 'https://clevelandart.org/art/1967.215',
    images: {
      annotation: null,
      web: {
        url: 'https://openaccess-cdn.clevelandart.org/1967.215/1967.215_web.jpg',
        width: '887',
        height: '900',
      },
      full: {
        url: 'https://openaccess-cdn.clevelandart.org/1967.215/1967.215_full.tif',
        width: '9856',
        height: '9998',
        filesize: '295646980',
      },
    },
    creditline: 'Contemporary Collection of The Cleveland Museum of Art',
    creators: [
      {
        id: 3204,
        description: 'Piet Mondrian (Dutch, 1872–1944)',
        qualifier: null,
        role: 'artist',
        birth_year: '1872',
        death_year: '1944',
      },
    ],
  },
};

const ORIGINAL = {
  bytes: 1,
  contentType: 'image/jpeg',
  sha256: 'b'.repeat(64),
};

/** Test-only artist records; the shipped registry is not edited here. */
const historical = (id, name, born, died) => ({
  aliases: [],
  approval: {approved: false},
  bio: '',
  bioSources: [],
  born: {display: String(born), year: born},
  curatorNote: '',
  died: {display: String(died), year: died},
  id,
  kind: 'historical',
  lifeDatesSource: 'test fixture',
  name,
  slug: id,
  sortName: name,
});
const KANDINSKY = historical(
  'vasily-kandinsky',
  'Vasily Kandinsky',
  1866,
  1944,
);
const MONDRIAN = historical('piet-mondrian', 'Piet Mondrian', 1872, 1944);

function fetched(candidate, artistId, original) {
  return artworkRecord(candidate, {
    artistId,
    evidenceFile: `data/museum-evidence/${candidate.museum}-${candidate.objectId}.json`,
    fetchedAt: '2026-10-14T12:00:00.000Z',
    metadataSha256: 'a'.repeat(64),
    original,
  });
}

test('an AIC record normalises with its credit, rights flag and full resolution', () => {
  const candidate = aic.normalizeAicArtwork(AIC_8991);
  assert.equal(candidate.museum, 'aic');
  assert.equal(candidate.objectId, '8991');
  assert.equal(candidate.accessionNumber, '1931.511');
  assert.equal(candidate.publicDomain, true);
  assert.equal(candidate.artistDisplayName, 'Vasily Kandinsky');
  assert.equal(candidate.artistPrefix, '');
  assert.deepEqual(attributionIssues(candidate), []);
  assert.equal(candidate.medium, 'Oil on canvas');
  // The thumbnail size is the museum's master, kept apart from the file.
  assert.deepEqual(candidate.fullResolution, {height: 10244, width: 10199});
  assert.equal(
    candidate.creditLine,
    'Vasily Kandinsky. Improvisation No. 30 (Cannons), 1913. The Art Institute of Chicago',
  );
  assert.equal(
    candidate.museumCreditLine,
    'Arthur Jerome Eddy Memorial Collection',
  );
  assert.equal(candidate.objectUrl, 'https://www.artic.edu/artworks/8991');
  assert.equal(candidate.rightsEvidenceUrl, aic.AIC_RIGHTS_EVIDENCE_URL);
  // Modern titles keep their brackets: "(Cannons)" is part of the title.
  assert.equal(candidate.proposedShortTitle, 'Improvisation No. 30 (Cannons)');
  // A search hit is the bare record, without the envelope.
  assert.deepEqual(aic.normalizeAicArtwork(AIC_8991.data), candidate);
  assert.equal(
    aic.normalizeAicArtwork({...AIC_8991.data, is_public_domain: false})
      .publicDomain,
    false,
  );
});

test('AIC images are requested at the 3000 px cap and never above the full resolution', () => {
  const base = 'https://www.artic.edu/iiif/2/abc/full';
  assert.equal(
    aic.aicImageUrl('abc', {height: 10244, width: 10199}),
    `${base}/3000,/0/default.jpg`,
  );
  // A small master is asked for at its own width, so nothing is upscaled.
  assert.equal(
    aic.aicImageUrl('abc', {height: 2250, width: 2417}),
    `${base}/2417,/0/default.jpg`,
  );
  assert.equal(
    aic.normalizeAicArtwork(AIC_8991).imageUrl,
    'https://www.artic.edu/iiif/2/b5bc6b66-9e6e-fe57-dcec-fc49e820e904/full/3000,/0/default.jpg',
  );
  // Without the full resolution there is no safe request: no URL at all.
  const unknown = aic.normalizeAicArtwork({...AIC_8991.data, thumbnail: null});
  assert.equal(unknown.imageUrl, '');
  assert.equal(unknown.fullResolution, undefined);
  // The served file (2987×3000 for this work) is what gets recorded; a file
  // larger than the full resolution was upscaled and is refused.
  const candidate = aic.normalizeAicArtwork(AIC_8991);
  assert.deepEqual(
    servedImageIssues(candidate, {height: 3000, width: 2987}),
    [],
  );
  assert.match(
    servedImageIssues(
      {fullResolution: {height: 2250, width: 2417}},
      {height: 3000, width: 3223},
    )[0],
    /exceeds the museum's full resolution 2417×2250 \(upscaled\)/,
  );
});

test('AIC attribution qualifiers and shared works are flagged', () => {
  const circle = aic.normalizeAicArtwork({
    ...AIC_8991.data,
    artist_display: 'Circle of Vasily Kandinsky\nRussian, 1866–1944',
  });
  assert.equal(circle.artistPrefix, 'Circle of');
  assert.deepEqual(attributionIssues(circle), [
    'attribution qualifier "Circle of"',
  ]);
  const other = aic.normalizeAicArtwork({
    ...AIC_8991.data,
    artist_display: 'Unknown artist\nGermany',
  });
  assert.deepEqual(attributionIssues(other), [
    'attribution qualifier "Unknown artist"',
  ]);
  const pair = aic.normalizeAicArtwork({
    ...AIC_8991.data,
    artist_titles: ['Vasily Kandinsky', 'Gabriele Münter'],
  });
  assert.deepEqual(attributionIssues(pair), ['2 artist constituents']);
});

test('AIC search asks for public-domain works with images, 100 at most per page', () => {
  const url = new URL(
    aic.aicSearchUrl({limit: 500, offset: 20, q: 'kandinsky'}),
  );
  assert.equal(
    url.origin + url.pathname,
    'https://api.artic.edu/api/v1/artworks/search',
  );
  const params = Object.fromEntries(url.searchParams);
  assert.equal(
    params['query[bool][must][0][match][artist_title][query]'],
    'kandinsky',
  );
  assert.equal(
    params['query[bool][must][0][match][artist_title][operator]'],
    'and',
  );
  assert.equal(
    params['query[bool][filter][0][term][is_public_domain]'],
    'true',
  );
  assert.equal(params['query[bool][filter][1][exists][field]'], 'image_id');
  assert.equal(params.limit, '100');
  assert.equal(params.from, '20');
  assert.equal(params.fields, aic.AIC_FIELDS.join(','));
  const titles = new URL(aic.aicSearchUrl({match: 'title', q: 'Troika'}));
  assert.equal(
    titles.searchParams.get('query[bool][must][0][match][title][query]'),
    'Troika',
  );
  const anywhere = new URL(
    aic.aicSearchUrl({match: 'anywhere', q: 'mondrian lozenge'}),
  );
  assert.equal(
    anywhere.searchParams.get('query[bool][must][0][multi_match][query]'),
    'mondrian lozenge',
  );
  // The object request names the same fixed fields, so evidence is stable.
  assert.equal(
    aic.aicObjectUrl('8991'),
    `https://api.artic.edu/api/v1/artworks/8991?fields=${aic.AIC_FIELDS.join(',')}`,
  );
  assert.deepEqual(
    aic.AIC_SOURCE.searchPage({data: [{id: 1}], pagination: {total: 7}}),
    {
      records: [{id: 1}],
      total: 7,
    },
  );
});

test('every AIC request names Clara Mendes and stays within 60 per minute', () => {
  const {request} = aic.AIC_SOURCE;
  assert.equal(
    request.headers['AIC-User-Agent'],
    'Clara Mendes (https://shopclaramendes.com)',
  );
  assert.ok(request.minGapMs >= 1000, 'one request a second at most');
  assert.ok(60_000 / request.minGapMs <= 60);
  // The other museums send no AIC header.
  assert.deepEqual(MUSEUM_SOURCES.met.request.headers, {});
  assert.deepEqual(MUSEUM_SOURCES.cma.request.headers, {});
});

test('a Cleveland record normalises from its CC0 status, creators and full TIFF', () => {
  const candidate = cma.normalizeCmaArtwork(CMA_1967_215);
  assert.equal(candidate.museum, 'cma');
  assert.equal(candidate.objectId, '1967.215');
  assert.equal(candidate.accessionNumber, '1967.215');
  assert.equal(candidate.publicDomain, true);
  assert.equal(candidate.artistDisplayName, 'Piet Mondrian');
  assert.deepEqual(candidate.artists, ['Piet Mondrian']);
  assert.equal(candidate.artistPrefix, '');
  assert.deepEqual(attributionIssues(candidate), []);
  assert.equal(candidate.medium, 'Oil on canvas');
  assert.equal(candidate.date, '1927');
  assert.equal(
    candidate.creditLine,
    'Contemporary Collection of The Cleveland Museum of Art',
  );
  assert.equal(
    candidate.imageUrl,
    'https://openaccess-cdn.clevelandart.org/1967.215/1967.215_full.tif',
  );
  // Cleveland serves the full resolution: the record states the file's size.
  assert.deepEqual(candidate.pixels, {height: 9998, width: 9856});
  assert.equal(candidate.fullResolution, undefined);
  assert.deepEqual(cma.CMA_SOURCE.sizeFromRecord(candidate), {
    height: 9998,
    width: 9856,
  });
  assert.equal(candidate.objectUrl, 'https://clevelandart.org/art/1967.215');
  assert.deepEqual(cma.normalizeCmaArtwork(CMA_1967_215.data), candidate);

  const restricted = cma.normalizeCmaArtwork({
    ...CMA_1967_215.data,
    share_license_status: 'Copyrighted',
  });
  assert.equal(restricted.publicDomain, false);
  const attributed = cma.normalizeCmaArtwork({
    ...CMA_1967_215.data,
    creators: [
      {...CMA_1967_215.data.creators[0], qualifier: 'attributed to'},
      {description: 'Publisher (Dutch)', role: 'publisher'},
    ],
  });
  assert.deepEqual(attributionIssues(attributed), [
    'attribution qualifier "attributed to"',
  ]);
  assert.equal(
    cma.creatorName('Piet Mondrian (Dutch, 1872–1944)'),
    'Piet Mondrian',
  );
});

test('Cleveland search filters to CC0 works with images', () => {
  const url = new URL(
    cma.cmaSearchUrl({limit: 900, offset: 40, q: 'mondrian'}),
  );
  assert.equal(
    url.origin + url.pathname,
    'https://openaccess-api.clevelandart.org/api/artworks/',
  );
  assert.equal(url.searchParams.get('artists'), 'mondrian');
  assert.equal(url.searchParams.get('cc0'), '1');
  assert.equal(url.searchParams.get('has_image'), '1');
  assert.equal(url.searchParams.get('limit'), '100');
  assert.equal(url.searchParams.get('skip'), '40');
  assert.equal(url.searchParams.get('fields'), cma.CMA_FIELDS.join(','));
  assert.equal(
    new URL(
      cma.cmaSearchUrl({match: 'title', q: 'Chrysanthemum'}),
    ).searchParams.get('title'),
    'Chrysanthemum',
  );
  assert.equal(
    new URL(cma.cmaSearchUrl({match: 'anywhere', q: 'grid'})).searchParams.get(
      'q',
    ),
    'grid',
  );
  assert.equal(
    cma.cmaObjectUrl('1967.215'),
    `https://openaccess-api.clevelandart.org/api/artworks/1967.215?fields=${cma.CMA_FIELDS.join(',')}`,
  );
  assert.deepEqual(
    cma.CMA_SOURCE.searchPage({data: [{id: 1}], info: {total: 4}}),
    {
      records: [{id: 1}],
      total: 4,
    },
  );
});

test('artwork ids name their museum; bare numbers stay Met object ids', () => {
  const ref = (value) => {
    const {museum, objectId} = parseArtworkRef(value);
    return [museum, objectId];
  };
  assert.deepEqual(ref('aic-8991'), ['aic', '8991']);
  assert.deepEqual(ref('cma-1967.215'), ['cma', '1967.215']);
  assert.deepEqual(ref('met-45434'), ['met', '45434']);
  assert.deepEqual(ref('45434'), ['met', '45434']);
  assert.throws(() => parseArtworkRef('aic-abc'), /not an artwork id/);
  assert.throws(() => parseArtworkRef('kandinsky'), /not an artwork id/);
  assert.throws(() => museumSourceFor('louvre'), /Unknown museum "louvre"/);
  assert.equal(evidenceObjectId('aic', AIC_8991), '8991');
  assert.equal(evidenceObjectId('cma', CMA_1967_215), '1967.215');
  assert.equal(evidenceObjectId('met', {objectID: 45434}), '45434');
});

test('fetched AIC and Cleveland works are valid registry records that pass the rights screen', () => {
  const improvisation = fetched(
    aic.normalizeAicArtwork(AIC_8991),
    KANDINSKY.id,
    {
      ...ORIGINAL,
      fileName: 'aic-8991.jpg',
      height: 3000,
      width: 2987,
    },
  );
  const composition = fetched(
    cma.normalizeCmaArtwork(CMA_1967_215),
    MONDRIAN.id,
    {
      ...ORIGINAL,
      contentType: 'image/tiff',
      fileName: 'cma-1967.215.tif',
      height: 9998,
      width: 9856,
    },
  );
  assert.equal(improvisation.id, 'aic-8991');
  assert.equal(composition.id, 'cma-1967.215');
  assert.deepEqual(improvisation.source.fullResolution, {
    height: 10244,
    width: 10199,
  });
  assert.equal(improvisation.original.width, 2987);
  assert.equal(composition.source.fullResolution, undefined);
  assert.equal(
    improvisation.source.rights.evidenceUrl,
    aic.AIC_RIGHTS_EVIDENCE_URL,
  );
  assert.equal(
    composition.source.rights.evidenceUrl,
    cma.CMA_RIGHTS_EVIDENCE_URL,
  );
  assert.deepEqual(
    registry.validateArtRegistry({
      artists: [
        ...registry.ART_REGISTRY.artists.filter(
          (artist) => ![KANDINSKY.id, MONDRIAN.id].includes(artist.id),
        ),
        KANDINSKY,
        MONDRIAN,
      ],
      artworks: [improvisation, composition],
    }),
    [],
  );
  for (const [artwork, artist] of [
    [improvisation, KANDINSKY],
    [composition, MONDRIAN],
  ])
    assert.deepEqual(
      registry.screenArtworkRights(artwork, artist, {year: 2026}),
      {pass: true, reasons: []},
      artwork.id,
    );
  // AIC's flag is the gate: a work it does not mark public domain fails.
  const flagged = fetched(
    aic.normalizeAicArtwork({...AIC_8991.data, is_public_domain: false}),
    KANDINSKY.id,
    {...ORIGINAL, fileName: 'aic-8991.jpg', height: 3000, width: 2987},
  );
  assert.ok(
    registry
      .screenArtworkRights(flagged, KANDINSKY, {year: 2026})
      .reasons.includes(
        'the museum does not flag this object as public domain',
      ),
  );
  // An unusable full-resolution size is a registry problem.
  assert.match(
    registry
      .validateArtRegistry({
        artists: [KANDINSKY],
        artworks: [
          {
            ...improvisation,
            source: {
              ...improvisation.source,
              fullResolution: {height: 0, width: 1},
            },
          },
        ],
      })
      .join('\n'),
    /source.fullResolution needs pixel dimensions/,
  );
});

test('credits follow each museum: AIC names itself, the others follow the institution', () => {
  const improvisation = fetched(
    aic.normalizeAicArtwork(AIC_8991),
    KANDINSKY.id,
  );
  const composition = fetched(
    cma.normalizeCmaArtwork(CMA_1967_215),
    MONDRIAN.id,
  );
  assert.equal(
    registry.artworkCreditLine(improvisation),
    'Source: Vasily Kandinsky. Improvisation No. 30 (Cannons), 1913. The Art Institute of Chicago. Public domain: The Art Institute of Chicago Open Access (CC0). Object 8991.',
  );
  assert.equal(
    registry.artworkCreditLine(composition),
    'Source: The Cleveland Museum of Art, Contemporary Collection of The Cleveland Museum of Art. Public domain: The Cleveland Museum of Art Open Access (CC0). Object 1967.215.',
  );
  const wave = registry.findArtwork('met-39799');
  assert.equal(
    registry.sourceCredit(wave.source),
    `The Metropolitan Museum of Art, ${wave.source.creditLine}`,
  );
});

test('re-reading committed evidence reproduces every registered record', () => {
  for (const artwork of registry.ART_REGISTRY.artworks) {
    const raw = readFileSync(
      path.join(REPO_ROOT, artwork.source.evidenceFile),
      'utf8',
    );
    const source = museumSourceFor(artwork.source.museum);
    const rebuilt = artworkRecord(source.normalize(JSON.parse(raw)), {
      artistId: artwork.artistId,
      evidenceFile: artwork.source.evidenceFile,
      fetchedAt: artwork.source.fetchedAt,
      metadataSha256: artwork.source.metadataSha256,
      original: artwork.original,
      previous: artwork,
    });
    assert.deepEqual(rebuilt, artwork, artwork.id);
  }
});

/** A committed evidence file, parsed. */
const evidence = (id) =>
  JSON.parse(
    readFileSync(path.join(REPO_ROOT, 'data/museum-evidence', `${id}.json`), 'utf8'),
  );

test('Getty, Rijksmuseum and Yale records normalise with their rights, image and credit', () => {
  const irises = museumSourceFor('getty').normalize(evidence('getty-90.PA.20'));
  assert.equal(irises.objectId, '90.PA.20');
  assert.equal(irises.artistDisplayName, 'Vincent van Gogh');
  assert.equal(irises.publicDomain, true);
  assert.match(irises.imageUrl, /^https:\/\/media\.getty\.edu\/iiif\/image\/[0-9a-f-]+\/full\/max\/0\/default\.jpg$/);
  assert.equal(irises.creditLine, 'The J. Paul Getty Museum, Los Angeles');
  assert.equal(
    registry.sourceCredit({creditLine: irises.creditLine, institution: 'The J. Paul Getty Museum', museum: 'getty'}),
    'The J. Paul Getty Museum, Los Angeles',
  );

  const milkmaid = museumSourceFor('rijks').normalize(evidence('rijks-SK-A-2344'));
  assert.equal(milkmaid.objectId, 'SK-A-2344');
  assert.equal(milkmaid.title, 'The Milkmaid');
  assert.equal(milkmaid.artistDisplayName, 'Johannes Vermeer');
  assert.equal(milkmaid.publicDomain, true);
  assert.match(milkmaid.imageUrl, /^https:\/\/iiif\.micr\.io\/[A-Za-z0-9]+\/full\/max\/0\/default\.jpg$/);
  // A second maker named once, not as a list (rijks-BK-1983-93-A: Dagobert
  // Peche, then the Wiener Werkstätte as a Group).
  const shared = structuredClone(evidence('rijks-SK-A-2344'));
  const vermeer = shared.produced_by;
  shared.produced_by = {
    part: [
      ...(vermeer.part ?? [vermeer]),
      {carried_out_by: [{type: 'Group', notation: {'@language': 'nl', '@value': 'Wiener Werkstätte'}}]},
    ],
  };
  const both = museumSourceFor('rijks').normalize(shared);
  assert.equal(both.artistDisplayName, 'Johannes Vermeer');
  assert.deepEqual(both.artists, ['Johannes Vermeer', 'Wiener Werkstätte']);
  // No medium statement: the materials it is made of, in English.
  shared.referred_to_by = shared.referred_to_by.filter(
    (entry) => !(entry.classified_as ?? []).some((type) => type.id === 'http://vocab.getty.edu/aat/300435429'),
  );
  shared.made_of = [{type: 'Material', notation: [{'@language': 'en', '@value': 'silk'}, {'@language': 'nl', '@value': 'zijde'}]}];
  assert.equal(museumSourceFor('rijks').normalize(shared).medium, 'Silk');

  const cafe = museumSourceFor('yale').normalize(evidence('yale-12507'));
  assert.equal(cafe.objectId, '12507');
  assert.equal(cafe.accessionNumber, '1961.18.34');
  assert.equal(cafe.artistDisplayName, 'Vincent van Gogh');
  assert.equal(cafe.artistPrefix, '');
  assert.equal(cafe.publicDomain, true);
  assert.deepEqual(cafe.pixels, {height: 5848, width: 7408});
});

test('a record without a public-domain mark is not public domain', () => {
  const record = evidence('rijks-SK-A-2344');
  for (const subject of record.subject_of)
    for (const carrier of subject.digitally_carried_by ?? [])
      for (const note of carrier.referred_to_by ?? [])
        note.content = 'http://rightsstatements.org/vocab/InC/1.0/';
  assert.equal(museumSourceFor('rijks').normalize(record).publicDomain, false);
  const yale = evidence('yale-12507');
  yale.metadata = yale.metadata.filter((entry) => Object.values(entry.label)[0][0] !== 'Copyright Statement');
  assert.equal(museumSourceFor('yale').normalize(yale).publicDomain, false);
});

test('new museum ids parse with their own prefixes', () => {
  assert.equal(parseArtworkRef('getty-90.PA.20').museum, 'getty');
  assert.equal(parseArtworkRef('rijks-SK-A-2344').objectId, 'SK-A-2344');
  assert.equal(parseArtworkRef('yale-12507').museum, 'yale');
  assert.throws(() => parseArtworkRef('yale-abc'));
});

test('a Minneapolis record normalises with its rights, makers, full-size file and credit', () => {
  const wave = museumSourceFor('mia').normalize(evidence('mia-8747'));
  assert.equal(wave.museum, 'mia');
  assert.equal(wave.objectId, '8747');
  assert.equal(wave.accessionNumber, '74.1.230');
  assert.equal(wave.title, 'Under the Wave off Kanagawa');
  assert.equal(wave.date, '1830–33');
  // The record names the publisher beside the artist: only the artist is
  // the maker the registry screens.
  assert.equal(wave.artistDisplayName, 'Katsushika Hokusai');
  assert.equal(wave.artistPrefix, '');
  assert.deepEqual(attributionIssues(wave), []);
  assert.deepEqual(mia.miaMakers('Katsushika Hokusai; Publisher: Nishimuraya Yohachi', 'Artist'), [
    {name: 'Katsushika Hokusai', role: 'Artist'},
    {name: 'Nishimuraya Yohachi', role: 'Publisher'},
  ]);
  // A role that names the maker's craft is no qualifier: Minneapolis lists
  // Anna Atkins as the "Photographer" of her cyanotypes. A real qualifier
  // still stops the automated screen.
  const fern = museumSourceFor('mia').normalize(evidence('mia-99168'));
  assert.equal(fern.artistDisplayName, 'Anna Atkins');
  assert.equal(fern.artistPrefix, '');
  assert.deepEqual(attributionIssues(fern), []);
  const attributed = museumSourceFor('mia').normalize({
    ...evidence('mia-99168'),
    role: 'Attributed to',
  });
  assert.deepEqual(attributionIssues(attributed), [
    'attribution qualifier "Attributed to"',
  ]);
  // The first of the two size lines (the sheet, not the frame).
  assert.match(wave.dimensions, /^10 1\/4 × 14 13\/16 in\. \(26 × 37\.7 cm\)/);
  assert.doesNotMatch(wave.dimensions, /19 × 23/);
  assert.equal(wave.publicDomain, true);
  assert.deepEqual(wave.pixels, {height: 6583, width: 9568});
  // The file behind the object page's own download button.
  assert.equal(
    wave.imageUrl,
    'https://img.artsmia.org/web_objects_cache/008000/700/40/8747/mia_7001682_full.jpg',
  );
  assert.equal(wave.objectUrl, 'https://collections.artsmia.org/art/8747');
  assert.equal(MUSEUM_SOURCES.mia.objectUrl('8747'), 'https://search.artsmia.org/id/8747');
  assert.equal(
    registry.sourceCredit({creditLine: wave.creditLine, institution: registry.MUSEUMS.mia.institution, museum: 'mia'}),
    'Minneapolis Institute of Art, Bequest of Richard P. Gale',
  );
  // The museum marks the work Public Domain; it does not apply a CC0 waiver.
  assert.match(registry.MUSEUMS.mia.rightsDesignation, /Public Domain Mark/);
  assert.doesNotMatch(registry.MUSEUMS.mia.rightsDesignation, /CC0/);
  // The registered artwork is that record, by the shop's Hokusai.
  const artwork = registry.findArtwork('mia-8747');
  assert.equal(artwork.artistId, 'katsushika-hokusai');
  assert.equal(artwork.source.creditLine, 'Bequest of Richard P. Gale');
  assert.deepEqual([artwork.original.width, artwork.original.height], [9568, 6583]);
});

test('a Minneapolis record without the Public Domain right or a sound file is refused', () => {
  const record = evidence('mia-8747');
  assert.equal(mia.normalizeMiaArtwork({...record, rights_type: 'Copyright Protected'}).publicDomain, false);
  assert.equal(mia.normalizeMiaArtwork({...record, rights_type: ''}).publicDomain, false);
  // No full-size file: the record's image is not valid, or its location
  // or file name is not the plain folder and name the museum writes.
  assert.equal(mia.miaImageUrl({...record, image: 'invalid'}), '');
  assert.equal(mia.miaImageUrl({...record, Cache_Location: ''}), '');
  assert.equal(mia.miaImageUrl({...record, Cache_Location: '..\\..\\other'}), '');
  assert.equal(mia.miaImageUrl({...record, Primary_RenditionNumber: 'a/b?x=1.jpg'}), '');
  // The committed record holds the fixed field list only: the museum's
  // descriptive text, lists and update stamps are not copied into the repo.
  assert.deepEqual(Object.keys(record), mia.MIA_FIELDS);
  assert.deepEqual(
    mia.miaEvidence({...record, mtime: '2026-10-16', room: 'G237', text: 'A description.'}),
    record,
  );
  assert.equal(MUSEUM_SOURCES.mia.evidence, mia.miaEvidence);
  // An id is the number in collections.artsmia.org/art/<id>.
  assert.deepEqual(
    [parseArtworkRef('mia-8747').museum, parseArtworkRef('mia-8747').objectId],
    ['mia', '8747'],
  );
  assert.throws(() => parseArtworkRef('mia-74.1.230'));
  // The museum offers no search here: an artwork is fetched by its id.
  assert.throws(() => MUSEUM_SOURCES.mia.searchUrl('wave'), /fetch mia-<object id>/);
});

test('a Cleveland textile with no artist falls back to its designer', () => {
  const record = evidence('cma-1937.696');
  const candidate = cma.normalizeCmaArtwork(record);
  assert.equal(candidate.artistDisplayName, 'William Morris');
  assert.deepEqual(attributionIssues(candidate), []);
});

test('Cleveland\'s "designed by" is the designer; "designed in imitation of" is not', () => {
  const withRole = (role) =>
    cma.normalizeCmaArtwork({
      data: {
        accession_number: '1937.579',
        title: 'Tulip',
        creators: [{description: 'William Morris (British, 1834–1896)', role}],
      },
    });
  // The committed record of Tulip names its designer with the older wording.
  const tulip = cma.normalizeCmaArtwork(evidence('cma-1937.579'));
  assert.equal(tulip.artistDisplayName, 'William Morris');
  assert.deepEqual(attributionIssues(tulip), []);
  assert.equal(withRole('designed by').artistDisplayName, 'William Morris');
  assert.equal(withRole('Designed by').artistDisplayName, 'William Morris');
  // Another hand working after his design is not his work.
  const imitation = withRole('designed in imitation of');
  assert.equal(imitation.artistDisplayName, '');
  assert.deepEqual(imitation.artists, []);
  assert.notDeepEqual(attributionIssues(imitation), []);
  // A named artist still comes before any designer.
  const both = cma.normalizeCmaArtwork({
    data: {
      accession_number: 'x',
      creators: [
        {description: 'A Designer', role: 'designed by'},
        {description: 'An Artist', role: 'artist'},
      ],
    },
  });
  assert.equal(both.artistDisplayName, 'An Artist');
});
