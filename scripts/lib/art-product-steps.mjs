/* eslint-disable no-console */

/**
 * The family steps of scripts/product.mjs: the same verbs as prints, for
 * museum works as framed prints, canvas, greeting cards, postcards, tough
 * phone cases and mugs (one Shopify Draft per artwork per family). Selected
 * with `--families` (every family the collection offers in
 * data/art-product-catalog.json) or `--family <f>[,<f>]`:
 *
 *   npm run product -- status   <collection> --families
 *   npm run product -- prepare  <collection> --families [--only a,b]
 *   npm run product -- stage    <collection> --families [--only a,b] [--apply]
 *   npm run product -- handoff  <collection> --families
 *   npm run product -- mapped   <collection> --family <f> <print>=<prodigi id> …
 *   npm run product -- mapped   <collection> --family phone-case <print> …
 *   npm run product -- printful <collection> --family <printful family> [--apply] [--files <json>]
 *   npm run product -- mapped   <collection> --family <printful family> --printful <readback.json>
 *   npm run product -- mapped   <collection> --family puzzle --cloudprinter <mapping.json> --print-dir <dir> [--apply]
 *   npm run product -- release  <collection> --family <f> [--only a,b] [--apply]
 *   npm run product -- media    <collection> --family <f> [--only a,b] [--apply]
 *   npm run product -- verify   <collection> --families [--origin https://…]
 *
 * Only data/art-product-catalog.json and files under the launch folder (and,
 * for `mapped --family phone-case`, the deploy copy under public/print-files/)
 * are written locally; data/print-catalog.json is read, never written.
 */

import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import {
  casePrintUrlPath,
  editionRecordKey,
  FAMILY_SPECS,
  familyRetirement,
  validateArtProductCatalog,
  variantFile,
} from '../../app/lib/artProductCatalog.ts';
import {retiredProductRedirects} from '../../app/lib/retiredProducts.ts';
import {puzzleQuoteCheck} from '../../app/lib/puzzleShipping.ts';
import {cloudprinterBoxSheetMm} from '../../app/lib/puzzle/cloudprinterMapping.ts';
import {findArtwork, masterSize} from '../../app/lib/artRegistry.ts';
import toughCaseManifest from '../../data/art-tough-phone-case.json' with {type: 'json'};
import {
  artMatchError,
  caseMasks,
  compareDeployedImage,
  compareEditionFile,
  describeFile,
  findCaseTemplate,
  MAX_GALLERY_REENCODE_DIFFERENCE,
  renderFamilyFile,
  renderFamilyPreview,
  renderSuppliedPreview,
  sha256 as hashBuffer,
} from './art-product-assets.mjs';
import {
  ART_CATALOG_PATH,
  assetIssues,
  buildFamilyProductInput,
  casePublicFile,
  cloudprinterMappingPlan,
  cloudprinterQuotePlan,
  localPrintPdfName,
  mappingFileProduct,
  descriptionText,
  familyAssetPlan,
  familyHandoffRows,
  familyGalleryPlan,
  familyImageAlt,
  familyPhotos,
  familyPhotosDir,
  familySceneAlt,
  familyDraftCopyUpdate,
  familyReadbackIssues,
  familyScenePath,
  familyReleaseBlockers,
  familyStageAction,
  familyStatus,
  familySummary,
  findArtCollection,
  formatArtProductCatalog,
  FRAMED_PRINT_SIZE,
  parseFamilyMappings,
  printfulMappingFromReadback,
  printfulSyncPlan,
  recordFamilyIds,
  retiredFamilyNotice,
  selectFamilyProducts,
  suppliedAssetPlan,
  syncFamilyProducts,
  unverifyFamilyMappings,
} from './art-product-pipeline.mjs';
import {borderedLayout} from './museum-layout.mjs';
import {mutationErrors} from './admin.mjs';
import {PENDING_TAGS, toCsv} from './product-pipeline.mjs';
import {PREVIEW_DEVICE} from '../generate-tough-case-assets.mjs';

/** Largest acceptable mean difference between a panel and its crop (0–255). */
const MAX_ART_MATCH_ERROR = 4;

const PRODUCT_FIELDS = `
  id handle title vendor productType status tags totalInventory descriptionHtml
  seo { title description }
  featuredMedia { id status mediaContentType ... on MediaImage { image { url width height } } }
  media(first: 10) { nodes { id alt status mediaContentType } }
  variants(first: 50) { nodes { id sku price taxable inventoryPolicy selectedOptions { name value } inventoryItem { tracked requiresShipping } } }
`;

const fileSha = (file) =>
  createHash('sha256').update(readFileSync(file)).digest('hex');

/** Seconds between new carts in `verify`'s quotes (as build-shipping-fees). */
const QUOTE_CART_GAP_MS = 20_000;

export function createFamilySteps({
  apply,
  // Tests only: a catalogue to work on in place of the file's. It is never
  // written back.
  artCatalog: suppliedCatalog,
  collection,
  families,
  helpers,
  launchDir,
  launchRoot,
  only,
  option,
  positional,
}) {
  const artCatalog =
    suppliedCatalog ?? JSON.parse(readFileSync(ART_CATALOG_PATH, 'utf8'));
  const assertValid = (problems = validateArtProductCatalog(artCatalog)) => {
    if (problems.length)
      throw new Error(
        `data/art-product-catalog.json is invalid:\n- ${problems.join('\n- ')}`,
      );
  };
  // `prepare` first refreshes the entries not yet in Shopify from their
  // collection (a price approved after their files were made), so it checks
  // the catalog after that sync; every other step needs it valid as it is.
  const invalid = validateArtProductCatalog(artCatalog);
  const artCollection = findArtCollection(artCatalog, collection.slug);
  const selected = () =>
    selectFamilyProducts(artCatalog, collection, {families, only});
  const absolute = (relativePath) =>
    path.join(launchRoot, ...relativePath.split('/'));

  /**
   * The problems less "released without current assets" on products of the
   * selected families in other collections (`here`: in this one too), which
   * `prepare` of their own collection refreshes (a renderer change touches
   * every collection).
   */
  function withoutStaleRenders(problems, {here = false} = {}) {
    const elsewhere = new Set(
      artCatalog.products
        .filter(
          (product) =>
            (here || product.collection !== collection.slug) &&
            families.includes(product.family),
        )
        .map((product) => product.handle),
    );
    return problems.filter((problem) => {
      const stale = /^art-product (\S+): released without current assets$/.exec(
        problem,
      );
      return !stale || !elsewhere.has(stale[1]);
    });
  }

  function saveArtCatalog({allowStaleElsewhere = false} = {}) {
    assert.ok(
      !suppliedCatalog,
      'a catalogue passed to createFamilySteps is never written to data/art-product-catalog.json',
    );
    const all = validateArtProductCatalog(artCatalog);
    const problems = allowStaleElsewhere ? withoutStaleRenders(all) : all;
    if (problems.length < all.length)
      console.log(
        `Still stale in other collections (run prepare there too): ${all
          .filter((problem) => !problems.includes(problem))
          .map((problem) => problem.split(' ')[1].replace(/:$/, ''))
          .join(', ')}`,
      );
    if (problems.length)
      throw new Error(
        `refusing to write an invalid data/art-product-catalog.json:\n- ${problems.join('\n- ')}`,
      );
    writeFileSync(ART_CATALOG_PATH, formatArtProductCatalog(artCatalog));
  }

  function writeJson(name, value) {
    const file = path.join(launchDir, name);
    helpers.writeJson(file, value);
    return file;
  }

  /** The recorded files still exist with their recorded checksums. */
  const shaCache = new Map();
  function onDisk(entry) {
    const file = absolute(entry.path);
    if (!existsSync(file)) return false;
    if (!shaCache.has(file)) shaCache.set(file, fileSha(file));
    return shaCache.get(file) === entry.sha256;
  }
  function assetsOnDisk(product) {
    if (!product.assets) return false;
    return [
      product.assets.print,
      product.assets.preview,
      ...Object.values(product.assets.files ?? {}),
    ].every(onDisk);
  }

  function requirePrepared(products) {
    const stale = products.filter(
      (product) => !familyStatus(product).current || !assetsOnDisk(product),
    );
    assert.equal(
      stale.length,
      0,
      `assets missing or stale for ${stale.map((p) => p.handle).join(', ')} — run npm run product -- prepare ${collection.slug} --families`,
    );
  }

  // --------------------------------------------------------------- status --

  function status() {
    const products = selected();
    if (!products.length) {
      console.log(
        `No ${families.join('/')} products for ${collection.slug} yet. Next: npm run product -- prepare ${collection.slug} --families`,
      );
      return;
    }
    console.log(`\n${collection.title} (${collection.slug}) — families`);
    console.table(
      familySummary(products).map((row) => ({
        ...row,
        retired: artCollection.families[row.family]?.retired?.at ?? '',
      })),
    );
    console.table(
      products.map((product) => {
        const onDisk = assetsOnDisk(product);
        const state = familyStatus(product, {catalog: artCatalog});
        return {
          handle: product.handle,
          ppi: product.assets?.ppi ?? '',
          assets: state.current && onDisk ? 'current' : 'missing/stale',
          staged: state.staged,
          mapped: state.mapped,
          released: state.released,
          retired: state.retired?.at ?? '',
          next:
            !state.retired && state.current && !onDisk
              ? 'prepare --families'
              : state.next,
        };
      }),
    );
    // A retired family is off sale whatever `released` says of its products.
    for (const family of families) {
      const notice = retiredFamilyNotice(artCollection, family);
      if (notice) console.log(notice);
    }
  }

  // -------------------------------------------------------------- prepare --

  /**
   * Supplied families: check each finished file against its manifest row
   * (sha256, pixels, dpi, sRGB) and its master's AI-fill log (museum pixels
   * pasted back unchanged), copy the row and the log into the catalog as
   * the file's provenance, and draw the shopper preview. Native ppi below
   * the family's floor is reported, not refused: Drafts can be staged, and
   * release stays blocked until the owner accepts it or the file changes.
   */
  async function prepareSupplied(products, {plans, problems, rows}) {
    const belowFloor = [];
    if (!products.length) return belowFloor;
    assert.ok(
      artCollection.suppliedFiles,
      `${collection.slug}: set "suppliedFiles" in data/art-product-catalog.json to the folder (under the launch folder) that holds products/manifest.json`,
    );
    const folder = absolute(artCollection.suppliedFiles);
    const manifestFile = path.join(folder, 'products', 'manifest.json');
    const assemblyFile = path.join(folder, 'masters', 'assembly.json');
    // An edition's files are set on its base products' files: no AI-fill log.
    for (const file of collection.edition
      ? [manifestFile]
      : [manifestFile, assemblyFile])
      assert.ok(existsSync(file), `${file} is missing`);
    const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
    const assembly = collection.edition
      ? {}
      : JSON.parse(readFileSync(assemblyFile, 'utf8'));
    // A master logged without a canvas is the work itself: read its size.
    const masterSizes = new Map();
    for (const row of manifest) {
      if (!row.source_master) continue;
      const key = row.source_master
        .replace(/^masters\//, '')
        .replace(/\.png$/, '');
      if (
        assembly[key] &&
        !assembly[key].canvas &&
        !masterSizes.has(row.source_master)
      ) {
        const meta = await sharp(
          path.join(folder, ...row.source_master.split('/')),
        ).metadata();
        masterSizes.set(row.source_master, [meta.width, meta.height]);
      }
    }
    for (const product of products) {
      const plan = suppliedAssetPlan(product, {
        artCatalog,
        artCollection,
        assembly,
        collection,
        launchRoot,
        manifest,
        masterPixels: (row) => masterSizes.get(row.source_master),
      });
      plans.push(plan);
      problems.push(...plan.problems);
      const buffers = new Map();
      for (const file of plan.files) {
        if (!existsSync(file.file)) {
          problems.push(`${product.handle}: ${file.path} is missing`);
          continue;
        }
        const buffer = readFileSync(file.file);
        const facts = await describeFile(buffer);
        buffers.set(file.key, buffer);
        if (facts.sha256 !== file.sha256)
          problems.push(
            `${product.handle}: ${file.path} is not the file its manifest records (sha256)`,
          );
        if (facts.width !== file.width || facts.height !== file.height)
          problems.push(
            `${product.handle}: ${file.path} is ${facts.width}×${facts.height}, expected ${file.width}×${file.height}`,
          );
        if (Math.round(facts.dpi ?? 0) !== file.dpi)
          problems.push(
            `${product.handle}: ${file.path} is ${facts.dpi} dpi, expected ${file.dpi}`,
          );
        if (facts.space !== 'srgb' || facts.channels !== 3)
          problems.push(
            `${product.handle}: ${file.path} is not 3-channel sRGB`,
          );
        if (!(file.ppi >= plan.minPpi))
          belowFloor.push({
            file: file.key,
            handle: product.handle,
            minPpi: plan.minPpi,
            ppi: file.ppi,
          });
        // An edition file: compared with its base file, pixel cell by cell.
        if (file.edition) {
          if (!existsSync(file.base.file)) {
            problems.push(`${product.handle}: base file ${file.base.path} is missing`);
            continue;
          }
          const baseBuffer = readFileSync(file.base.file);
          if (hashBuffer(baseBuffer) !== file.base.sha256)
            problems.push(
              `${product.handle}: ${file.base.path} is not the base file the edition was set on (sha256)`,
            );
          const check = await compareEditionFile(
            baseBuffer,
            buffer,
            file.edition.textBoxes,
          );
          file.provenance.edition = {
            ...check,
            baseSha256: file.base.sha256,
            record: editionRecordKey(file.edition),
          };
          if (check.status !== 'ok')
            problems.push(
              `${product.handle}: ${file.path} differs from its base file outside its text boxes or not inside them: ${JSON.stringify(check)}`,
            );
        }
        rows.push({
          handle: product.handle,
          family: product.family,
          pixels: `${facts.width}×${facts.height}`,
          dpi: Math.round(facts.dpi ?? 0),
          ppi: file.ppi,
          minPpi: plan.minPpi,
          artMatch: file.edition
            ? file.provenance.edition.status === 'ok'
              ? `edition: only text boxes changed (outside max ${file.provenance.edition.outsideMaxDifference}/255, limit ${file.provenance.edition.outsideMax})`
              : 'EDITION CHECK FAILED'
            : file.provenance.aiFill.block_identical
              ? 'museum pixels unchanged (log)'
              : 'NOT CHECKED',
          file: file.key,
          sha256: facts.sha256.slice(0, 12),
        });
      }
      if (buffers.size !== plan.files.length || !plan.files.length) continue;

      const lead = plan.files.find(
        (file) => file.key === product.variants[0].file,
      );
      const files = Object.fromEntries(
        plan.files.map((file) => [
          file.key,
          {
            dpi: file.dpi,
            height: file.height,
            path: file.path,
            ppi: file.ppi,
            provenance: file.provenance,
            sha256: file.sha256,
            width: file.width,
          },
        ]),
      );
      const unchanged =
        product.assets?.sourceSignature === plan.sourceSignature &&
        product.assets.print.sha256 === lead.sha256 &&
        existsSync(plan.preview.file) &&
        product.assets.preview.path === plan.preview.path;
      let previewBuffer;
      if (unchanged) previewBuffer = readFileSync(plan.preview.file);
      else {
        previewBuffer = await renderSuppliedPreview(
          plan,
          buffers.get(lead.key),
        );
        mkdirSync(path.dirname(plan.preview.file), {recursive: true});
        writeFileSync(plan.preview.file, previewBuffer);
      }
      const preview = await describeFile(previewBuffer);
      if (
        preview.width !== plan.preview.width ||
        preview.height !== plan.preview.height
      )
        problems.push(
          `${product.handle}: preview is not ${plan.preview.width}×${plan.preview.height}`,
        );
      // A variant whose file changed must be mapped again; so must an
      // edition's whose words, font or boxes changed.
      const editionChanged =
        plan.files.some((file) => file.edition) &&
        product.assets?.sourceSignature !== plan.sourceSignature;
      for (const variant of product.variants) {
        const before = variantFile(product, variant);
        if (
          before &&
          (before.sha256 !== files[variant.file]?.sha256 || editionChanged) &&
          variant.mapping.verified
        )
          variant.mapping = {
            ...variant.mapping,
            note: `print file changed ${new Date().toISOString().slice(0, 10)}; re-map`,
            verified: false,
          };
      }
      product.assets = {
        box: null,
        ppi: plan.ppi,
        preparedAt:
          unchanged && product.assets?.preparedAt
            ? product.assets.preparedAt
            : new Date().toISOString(),
        preview: {
          height: preview.height,
          path: plan.preview.path,
          sha256: preview.sha256,
          width: preview.width,
        },
        print: {
          dpi: lead.dpi,
          height: lead.height,
          path: lead.path,
          sha256: lead.sha256,
          width: lead.width,
        },
        files,
        sourceSignature: plan.sourceSignature,
      };
    }
    return belowFloor;
  }

  async function prepare() {
    const prints = only?.length
      ? collection.prints.filter((print) => only.includes(print.slug))
      : collection.prints;
    const {added, refreshed, skipped} = syncFamilyProducts(
      artCatalog,
      collection,
      {families, prints},
    );
    for (const {family, print, reason} of skipped)
      console.log(`Skipped ${print} ${family}: ${reason}.`);
    // A released product of these families whose renderer changed has
    // stale assets until `prepare` draws them again, in this collection or
    // the next one run; every other problem stops the run.
    assertValid(
      withoutStaleRenders(validateArtProductCatalog(artCatalog), {here: true}),
    );
    const products = selected().filter(
      (product) => !FAMILY_SPECS[product.family].suppliedFiles,
    );
    const supplied = selected().filter(
      (product) => FAMILY_SPECS[product.family].suppliedFiles,
    );

    // The framed print reuses `prepare`'s bordered 16×20 file: it must be
    // the current one in its asset report.
    const reportPath = path.join(launchDir, 'asset-validation.json');
    const printReport = existsSync(reportPath)
      ? JSON.parse(readFileSync(reportPath, 'utf8'))
      : null;
    const originals = new Map();
    const checkOriginal = (plan) => {
      if (!originals.has(plan.source.file)) {
        assert.ok(
          existsSync(plan.source.file),
          `${plan.source.file} is missing; re-run npm run museum -- fetch for ${plan.artworkId}`,
        );
        originals.set(plan.source.file, fileSha(plan.source.file));
      }
      assert.equal(
        originals.get(plan.source.file),
        plan.source.sha256,
        `${plan.source.file}: checksum differs from the registry; re-fetch it`,
      );
    };
    let masks = null;
    if (products.some((product) => product.family === 'phone-case')) {
      const device = toughCaseManifest.phones.find(
        (phone) => phone.code === PREVIEW_DEVICE,
      );
      masks = await caseMasks(findCaseTemplate(device));
    }

    const plans = [];
    const rows = [];
    const problems = [];
    for (const product of products) {
      const artwork = findArtwork(product.artworkId);
      const framedPpi =
        product.family === 'framed-print'
          ? borderedLayout(masterSize(artwork), FRAMED_PRINT_SIZE).nativePpi
          : undefined;
      const plan = familyAssetPlan(product, {
        artCatalog,
        collection,
        framedPpi,
        launchRoot,
      });
      plans.push(plan);
      checkOriginal(plan);

      let printBuffer;
      let rendered = false;
      const reusable =
        product.assets?.sourceSignature === plan.sourceSignature &&
        product.assets.print.path === plan.output.path &&
        assetsOnDisk(product);
      if (plan.output.reused) {
        assert.ok(
          existsSync(plan.output.file),
          `${plan.output.file} is missing — run npm run product -- prepare ${collection.slug} (prints) first`,
        );
        printBuffer = readFileSync(plan.output.file);
        const recorded = printReport?.files
          ?.find((file) => file.slug === product.print)
          ?.sizes.find((size) => size.size === FRAMED_PRINT_SIZE);
        if (!recorded)
          problems.push(
            `${product.handle}: ${FRAMED_PRINT_SIZE} is not in ${reportPath}`,
          );
        else if (recorded.sha256 !== hashBuffer(printBuffer))
          problems.push(
            `${product.handle}: ${path.basename(plan.output.file)} is not the file prepare last recorded`,
          );
      } else if (reusable) {
        printBuffer = readFileSync(plan.output.file);
      } else {
        printBuffer = await renderFamilyFile(plan);
        mkdirSync(path.dirname(plan.output.file), {recursive: true});
        writeFileSync(plan.output.file, printBuffer);
        rendered = true;
      }
      const file = await describeFile(printBuffer);
      problems.push(...assetIssues(plan, file));
      if (file.space !== 'srgb' || file.channels !== 3)
        problems.push(`${product.handle}: file is not 3-channel sRGB`);
      const matchError = plan.extract
        ? await artMatchError(plan, printBuffer)
        : null;
      if (matchError !== null && matchError > MAX_ART_MATCH_ERROR)
        problems.push(
          `${product.handle}: artwork panel differs from its crop (mean ${matchError}/255)`,
        );

      let previewBuffer;
      if (reusable && existsSync(plan.preview.file))
        previewBuffer = readFileSync(plan.preview.file);
      else {
        previewBuffer = await renderFamilyPreview(plan, printBuffer, {masks});
        mkdirSync(path.dirname(plan.preview.file), {recursive: true});
        writeFileSync(plan.preview.file, previewBuffer);
      }
      const preview = await describeFile(previewBuffer);
      if (
        preview.width !== plan.preview.width ||
        preview.height !== plan.preview.height
      )
        problems.push(
          `${product.handle}: preview is not ${plan.preview.width}×${plan.preview.height}`,
        );

      const previous = product.assets?.print.sha256;
      if (previous && previous !== file.sha256)
        unverifyFamilyMappings(
          product,
          `print file changed ${new Date().toISOString().slice(0, 10)}; re-map`,
        );
      product.assets = {
        box: plan.box,
        ppi: plan.ppi,
        preparedAt:
          !rendered && product.assets?.preparedAt
            ? product.assets.preparedAt
            : new Date().toISOString(),
        preview: {
          height: preview.height,
          path: plan.preview.path,
          sha256: preview.sha256,
          width: preview.width,
        },
        print: {
          dpi: Math.round(file.dpi),
          height: file.height,
          path: plan.output.path,
          sha256: file.sha256,
          width: file.width,
        },
        sourceSignature: plan.sourceSignature,
      };
      rows.push({
        handle: product.handle,
        family: product.family,
        pixels: `${file.width}×${file.height}`,
        dpi: Math.round(file.dpi),
        ppi: plan.ppi,
        minPpi: plan.minPpi,
        artMatch: matchError ?? 'whole print',
        file: rendered
          ? 'rendered'
          : plan.output.reused
            ? 'reused print'
            : 'current',
        sha256: file.sha256.slice(0, 12),
      });
    }
    const belowFloor = await prepareSupplied(supplied, {plans, problems, rows});
    if (problems.length)
      throw new Error(
        `Assets failed their checks:\n- ${problems.join('\n- ')}`,
      );
    saveArtCatalog({allowStaleElsewhere: true});

    const prepared = [...products, ...supplied];
    const byFamily = families
      .map((family) => {
        const ppis = rows
          .filter((row) => row.family === family)
          .map((row) => row.ppi);
        const lead = prepared.find((p) => p.family === family);
        return ppis.length
          ? {
              family,
              files: ppis.length,
              minPpi: Math.min(...ppis),
              maxPpi: Math.max(...ppis),
              accepted: FAMILY_SPECS[family].minPpi,
              ownerExceptions: Object.keys(
                artCollection.families[family]?.ppiExceptions ?? {},
              ).length,
              file: FAMILY_SPECS[family].suppliedFiles
                ? `${Object.keys(FAMILY_SPECS[family].suppliedFiles).length} supplied file(s) per work`
                : `${lead.assets.print.width}×${lead.assets.print.height} @ ${FAMILY_SPECS[family].file.dpi} dpi (${family === 'framed-print' || family === 'canvas' ? 'in the work’s orientation' : 'fixed'})`,
            }
          : null;
      })
      .filter(Boolean);
    // A run of only supplied families keeps its own reports, so the
    // rendered families' evidence is not overwritten.
    const report = products.length ? 'families' : 'families-supplied';
    const slash = (file) => file.replaceAll('\\', '/');
    writeJson(`${report}-plan.json`, {
      collection: collection.slug,
      families,
      launchRoot: slash(launchRoot),
      plans: plans.map((plan) =>
        plan.files
          ? {
              ...plan,
              files: plan.files.map((file) => ({
                ...file,
                file: slash(file.file),
              })),
              preview: {...plan.preview, file: slash(plan.preview.file)},
            }
          : {
              ...plan,
              output: {...plan.output, file: slash(plan.output.file)},
              preview: {...plan.preview, file: slash(plan.preview.file)},
              source: {...plan.source, file: slash(plan.source.file)},
            },
      ),
    });
    writeJson(`${report}-assets.json`, {
      collection: collection.slug,
      checkedAt: new Date().toISOString(),
      maxArtMatchError: MAX_ART_MATCH_ERROR,
      summary: byFamily,
      files: rows,
      generatedPixels: supplied.length > 0,
      belowPpiFloor: belowFloor,
      note: supplied.length
        ? 'Supplied families print finished files whose margins were filled outside the pipeline (plain paper or calm sky/water); each file is checked against its manifest sha256 and its AI-fill log (museum pixels unchanged). Rendered families cut the approved crop and resample it; nothing generated.'
        : 'Cropped families cut the approved crop from the museum original and resample it; the framed print reuses the bordered 16x20 print file byte for byte.',
    });
    console.table(rows);
    console.table(byFamily);
    if (belowFloor.length)
      console.log(
        `\n${belowFloor.length} supplied file(s) are below their family's ppi floor. Drafts can be staged; release stays blocked until the owner accepts each (ppiExceptions) or the file is replaced:\n${belowFloor.map((entry) => `- ${entry.handle} ${entry.file}: ${entry.ppi} ppi (floor ${entry.minPpi})`).join('\n')}`,
      );
    if (added.length || refreshed.length)
      console.log(
        `Catalog: ${added.length} product(s) added, ${refreshed.length} refreshed in data/art-product-catalog.json.`,
      );
    console.log(
      `Files: ${path.join(launchDir, '<family>')} (+ web/ previews). Plan and report: ${report}-plan.json, ${report}-assets.json. Next: stage --families (dry run).`,
    );
  }

  // ---------------------------------------------------------------- stage --

  async function lookupHandles(admin, handles) {
    const found = new Map();
    for (const handle of handles) {
      const {data} = await admin(
        `query FamilyByHandle($handle: String!) {
          productByIdentifier(identifier: {handle: $handle}) {
            id handle status vendor descriptionHtml
            seo { title description }
            media(first: 5) { nodes { id status } }
            variants(first: 50) { nodes { id sku } }
          }
        }`,
        {handle},
      );
      if (data.productByIdentifier) found.set(handle, data.productByIdentifier);
    }
    return found;
  }

  /** Fresh Admin readback, eight products per query to stay under the cost limit. */
  async function readProducts(admin, ids) {
    const nodes = [];
    for (let start = 0; start < ids.length; start += 8) {
      const {data} = await admin(
        `query FamilyReadback($ids: [ID!]!) { nodes(ids: $ids) { ... on Product { ${PRODUCT_FIELDS} } } }`,
        {ids: ids.slice(start, start + 8)},
      );
      nodes.push(...data.nodes);
    }
    return nodes;
  }

  async function waitForPreview(admin, ids) {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const nodes = await readProducts(admin, ids);
      if (
        nodes.every(
          (node) =>
            node?.featuredMedia?.status === 'READY' &&
            node.media.nodes.every((media) => media.status === 'READY'),
        ) ||
        nodes.some((node) =>
          node?.media.nodes.some((media) => media.status === 'FAILED'),
        )
      )
        return nodes;
      await helpers.delay(1500);
    }
    return readProducts(admin, ids);
  }

  async function stage() {
    const products = selected();
    assert.ok(
      products.length,
      `no products — run npm run product -- prepare ${collection.slug} --families first`,
    );
    requirePrepared(products);
    const work = products.map((product) => ({
      input: buildFamilyProductInput(product, {artCollection, collection}),
      product,
    }));
    const admin = await helpers.adminClient();
    const before = await helpers.vendorProducts(admin);
    const lookups = await lookupHandles(
      admin,
      work.map(({input}) => input.handle),
    );
    for (const entry of work) {
      entry.found = lookups.get(entry.input.handle) ?? null;
      if (entry.product.released) {
        entry.action = 'released (left alone)';
        continue;
      }
      entry.action = familyStageAction(
        entry.product,
        entry.input,
        entry.found,
      ).action;
      // A Draft whose text no longer says what the catalogue says (its
      // file now comes from another scan, say) gets its text rewritten.
      entry.copy = familyDraftCopyUpdate(entry.input, entry.found);
    }
    const summary = familySummary(products);
    console.table(
      work.map(({input, action, copy, product}) => ({
        handle: input.handle,
        action:
          (action === 'create'
            ? 'create Draft'
            : action === 'present'
              ? 'already a Draft'
              : action) + (copy ? '; update text' : ''),
        type: input.productType,
        variants: input.variants.length,
        price: product.variants[0].priceEUR,
        firstSku: input.variants[0].sku,
      })),
    );
    console.table(summary);
    const planned = new Set(work.map(({input}) => input.handle));
    const unrelated = before.filter((product) => !planned.has(product.handle));

    if (!apply) {
      const file = writeJson(`stage-families-dry-run-${helpers.stamp()}.json`, {
        dryRun: true,
        collection: collection.slug,
        families,
        summary,
        totals: {
          products: work.length,
          variants: work.reduce(
            (sum, {input}) => sum + input.variants.length,
            0,
          ),
          create: work.filter(({action}) => action === 'create').length,
          present: work.filter(({action}) => action === 'present').length,
          attachPreview: work.filter(({action}) => action === 'attach preview')
            .length,
          updateText: work.filter(({copy}) => copy).length,
        },
        existingVendorProducts: before.length,
        unrelatedProductsToCompare: unrelated.length,
        actions: work.map(({action, copy, found, input, product}) => ({
          action,
          updateText: Object.keys(copy ?? {}),
          existingId: found?.id ?? null,
          handle: input.handle,
          preview: product.assets.preview.path,
          previewSha256: product.assets.preview.sha256,
          printFile: product.assets.print.path,
          printSha256: product.assets.print.sha256,
        })),
        inputs: work.map(({input, product}) => ({
          ...input,
          files: [
            {
              alt: familyImageAlt(product, {collection}),
              contentType: 'IMAGE',
              filename: `cm-${collection.slug}-${product.handle}.webp`,
              originalSource: '<staged upload of the preview>',
            },
          ],
        })),
      });
      console.log(
        `Dry run — nothing written to Shopify. ${work.length} product(s), ${unrelated.length} unrelated Clara Mendes products would be compared. Saved ${file}. Re-run with --apply to create the Drafts.`,
      );
      return;
    }

    const created = [];
    const updatedText = [];
    for (const entry of work) {
      const {input, product} = entry;
      if (entry.copy) {
        assert.equal(entry.found.status, 'DRAFT');
        const result = await admin(
          `mutation UpdateFamilyDraftText($product: ProductUpdateInput!) {
            productUpdate(product: $product) { product { id } userErrors { field message } }
          }`,
          {product: {id: entry.found.id, ...entry.copy}},
        );
        mutationErrors(
          result.data.productUpdate,
          `Update text ${input.handle}`,
        );
        updatedText.push(input.handle);
        console.log(
          `UPDATED TEXT ${input.handle} (${Object.keys(entry.copy).join(', ')})`,
        );
      }
      if (entry.action === 'create' || entry.action === 'attach preview') {
        const filename = `cm-${collection.slug}-${product.handle}.webp`;
        const resourceUrl = await helpers.uploadImage(
          admin,
          absolute(product.assets.preview.path),
          filename,
        );
        const file = {
          alt: familyImageAlt(product, {collection}),
          contentType: 'IMAGE',
          filename,
          originalSource: resourceUrl,
        };
        if (entry.action === 'create') {
          const result = await admin(
            `mutation StageFamily($input: ProductSetInput!) {
              productSet(input: $input, synchronous: true) {
                product { id handle status variants(first: 50) { nodes { id sku } } }
                userErrors { code field message }
              }
            }`,
            {input: {...input, files: [file]}},
          );
          mutationErrors(result.data.productSet, `Create ${input.handle}`);
          const live = result.data.productSet.product;
          assert.equal(live.status, 'DRAFT');
          assert.equal(
            live.handle,
            input.handle,
            'Shopify changed the handle — a product with this handle may already exist.',
          );
          entry.found = live;
          created.push(live.handle);
          console.log(`CREATED DRAFT ${live.handle} ${live.id}`);
        } else {
          assert.equal(entry.found.status, 'DRAFT');
          const result = await admin(
            `mutation AttachFamilyPreview($product: ProductUpdateInput!, $media: [CreateMediaInput!]) {
              productUpdate(product: $product, media: $media) { product { id } userErrors { field message } }
            }`,
            {
              media: [
                {
                  alt: file.alt,
                  mediaContentType: 'IMAGE',
                  originalSource: resourceUrl,
                },
              ],
              product: {id: entry.found.id},
            },
          );
          mutationErrors(result.data.productUpdate, `Attach ${input.handle}`);
          console.log(`ATTACHED PREVIEW ${input.handle}`);
        }
      }
      if (entry.found) {
        recordFamilyIds(product, entry.found);
        // Ids are written as soon as they exist, so a re-run after a
        // partial create finds the Drafts by handle and never duplicates.
        saveArtCatalog();
      }
    }

    // Nothing else in the catalogue may move because of a launch.
    const after = await helpers.vendorProducts(admin);
    for (const old of unrelated)
      assert.deepEqual(
        after.find((product) => product.id === old.id),
        old,
        `Existing product changed during staging: ${old.handle}`,
      );
    const readback = await waitForPreview(
      admin,
      work
        .filter(({product}) => product.shopify?.productId)
        .map(({product}) => product.shopify.productId),
    );
    const issues = [];
    for (const {input, product} of work) {
      if (product.released) continue;
      const live = readback.find(
        (node) => node?.id === product.shopify?.productId,
      );
      issues.push(...familyReadbackIssues(input, live));
      if (live && live.featuredMedia?.status !== 'READY')
        issues.push(
          `${input.handle}: preview image is ${live.featuredMedia?.status ?? 'missing'}`,
        );
    }
    const file = writeJson(`stage-families-${helpers.stamp()}.json`, {
      collection: collection.slug,
      families,
      created,
      updatedText,
      summary,
      unrelatedProductsChecked: unrelated.length,
      unrelatedProductsUnchanged: true,
      readbackIssues: issues,
      readback,
    });
    assert.equal(
      issues.length,
      0,
      `Readback differs from the catalog (evidence ${file}):\n- ${issues.join('\n- ')}`,
    );
    console.log(
      `\nStaged ${created.length} new Draft(s), ${updatedText.length} Draft text(s) rewritten; ${work.length} verified on a fresh readback, ${unrelated.length} unrelated products unchanged. Ids written to data/art-product-catalog.json; evidence ${file}. Next: handoff --families.`,
    );
  }

  // -------------------------------------------------------------- handoff --

  /**
   * Handoff file names: a run of only supplied families keeps its own, so
   * the rendered families' handoff is not overwritten.
   */
  const handoffSuffix = families.every(
    (family) => FAMILY_SPECS[family].suppliedFiles,
  )
    ? 'families-supplied'
    : 'families';

  function handoff() {
    const printful = selected().filter(
      (product) => FAMILY_SPECS[product.family].route === 'printful',
    );
    const products = selected().filter(
      (product) => FAMILY_SPECS[product.family].route === 'channel',
    );
    const cloudprinter = selected().filter(
      (product) => FAMILY_SPECS[product.family].route === 'cloudprinter',
    );
    assert.ok(
      products.length || printful.length || cloudprinter.length,
      'no channel-mapped, Printful or Cloudprinter family products selected',
    );
    if (printful.length) printfulHandoff(printful);
    if (cloudprinter.length) cloudprinterHandoff(cloudprinter);
    if (!products.length) return;
    for (const product of products) {
      assert.ok(
        product.shopify?.productId,
        `${product.handle}: run stage --families --apply first (no Shopify ids)`,
      );
      assert.ok(
        product.assets,
        `${product.handle}: run prepare --families first`,
      );
    }
    const rows = familyHandoffRows(products, {
      artCollection,
      collection,
      launchRoot,
      sha256: (file) => {
        assert.ok(existsSync(file), `Missing ${file} — run prepare --families`);
        return fileSha(file);
      },
    });
    const stale = rows.filter((row) => row.sha256 !== row.recordedSha256);
    assert.equal(
      stale.length,
      0,
      `files changed since prepare: ${stale.map((row) => row.handle).join(', ')}`,
    );
    writeFileSync(
      path.join(launchDir, `prodigi-handoff-${handoffSuffix}.csv`),
      toCsv(rows),
    );
    writeFileSync(
      path.join(launchDir, `prodigi-handoff-${handoffSuffix}.md`),
      [
        `# Prodigi mapping — ${collection.title} ${new Intl.ListFormat('en-GB').format(families.filter((family) => FAMILY_SPECS[family].route === 'channel').map((family) => FAMILY_SPECS[family].artistFamily.toLowerCase()))}`,
        '',
        'Prodigi dashboard → Sales channels → Clara Mendes → Products. Each row is a',
        'variant of its own Shopify product. Per row: the Prodigi SKU, attributes and',
        'settings listed, its own file from the Image library, then "Fulfilled by',
        'Prodigi automatically". Re-read on a fresh load, then record the channel',
        `product id: \`npm run product -- mapped ${collection.slug} --family <family> <print>=<id> …\`.`,
        'Phone cases are not mapped here (orders/paid webhook → Prodigi API).',
        '',
        '| Product | Option | SKU | Prodigi SKU | Attributes | Settings | File | Pixels | Mapped |',
        '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
        ...rows.map(
          (row) =>
            `| ${row.product} | ${row.option} | ${row.sku} | ${row.providerSku} | ${row.providerAttributes} | ${row.settings} | ${path.basename(row.printFile)} | ${row.pixels} @ ${row.dpi} dpi | ${row.verified ? `yes (${row.prodigiChannelProductId})` : 'no'} |`,
        ),
        '',
        `Files: \`${launchDir.replaceAll('\\', '/')}/<family>/\` (framed prints use \`print/*-16x20-300dpi.jpg\`, the same files as the 16×20 prints; supplied families use the folder in \`suppliedFiles\`).`,
        '',
        'Known dashboard traps (docs/add-products-runbook.md §Prodigi): upload from the',
        'Image library page (files over 10 MB need the injected upload); both modals',
        'drop the first typed search; keep the tab visible; confirm shipping on a reload.',
        '',
      ].join('\n'),
    );
    console.table(
      rows.map(({handle, sku, providerSku, pixels, verified}) => ({
        handle,
        sku,
        providerSku,
        pixels,
        verified,
      })),
    );
    console.log(
      `Handoff written to ${launchDir} (prodigi-handoff-${handoffSuffix}.csv/.md)`,
    );
  }

  /**
   * The Cloudprinter rows: each Shopify variant with its SKU (the orders/paid
   * webhook finds the line by it), the Cloudprinter product and the file to
   * send. Nothing is sent to Cloudprinter here: the fulfilment work turns
   * each file into the print PDF, puts it where Cloudprinter fetches it and
   * records the mapping.
   */
  function cloudprinterHandoff(products) {
    for (const product of products)
      assert.ok(
        product.shopify?.productId && product.assets,
        `${product.handle}: prepare and stage --apply first`,
      );
    const rows = familyHandoffRows(products, {
      artCollection,
      collection,
      launchRoot,
      route: 'cloudprinter',
      sha256: (file) => {
        assert.ok(existsSync(file), `Missing ${file} — run prepare`);
        return fileSha(file);
      },
    });
    const stale = rows.filter((row) => row.sha256 !== row.recordedSha256);
    assert.equal(
      stale.length,
      0,
      `files changed since prepare: ${stale.map((row) => row.handle).join(', ')}`,
    );
    writeFileSync(
      path.join(launchDir, `cloudprinter-handoff-${handoffSuffix}.csv`),
      toCsv(rows),
    );
    console.table(
      rows.map(({handle, sku, providerSku, pixels, verified}) => ({
        handle,
        sku,
        providerSku,
        pixels,
        verified,
      })),
    );
    console.log(
      `Cloudprinter handoff written to ${launchDir} (cloudprinter-handoff-${handoffSuffix}.csv)`,
    );
  }

  /** The Printful rows: each Shopify variant, its Printful variant and file. */
  function printfulHandoff(products) {
    for (const product of products)
      assert.ok(
        product.shopify?.productId && product.assets,
        `${product.handle}: prepare and stage --apply first`,
      );
    const rows = familyHandoffRows(products, {
      artCollection,
      collection,
      launchRoot,
      route: 'printful',
      sha256: (file) => {
        assert.ok(existsSync(file), `Missing ${file} — run prepare`);
        return fileSha(file);
      },
    });
    const stale = rows.filter((row) => row.sha256 !== row.recordedSha256);
    assert.equal(
      stale.length,
      0,
      `files changed since prepare: ${stale.map((row) => row.handle).join(', ')}`,
    );
    writeFileSync(
      path.join(launchDir, `printful-handoff-${handoffSuffix}.csv`),
      toCsv(rows),
    );
    writeFileSync(
      path.join(launchDir, `printful-handoff-${handoffSuffix}.md`),
      [
        `# Printful sync — ${collection.title}`,
        '',
        'Printful dashboard → Stores → Clara Mendes (Shopify) → the product → each',
        'variant: the Printful product and variant listed, its own file (cushions:',
        'the same file front and back). Then read the sync products back (they list',
        'each Shopify variant id with its Printful variant and files) and record',
        `them: \`npm run product -- mapped ${collection.slug} --family <family> --printful <readback.json>\`.`,
        '',
        '| Product | Option | SKU | Printful variant | Settings | File | Pixels | Synced |',
        '| --- | --- | --- | --- | --- | --- | --- | --- |',
        ...rows.map(
          (row) =>
            `| ${row.product} | ${row.option} | ${row.sku} | ${row.providerSku} | ${row.settings} | ${path.basename(row.printFile)} | ${row.pixels} @ ${row.dpi} dpi | ${row.verified ? `yes (${row.printfulSyncVariantId})` : 'no'} |`,
        ),
        '',
      ].join('\n'),
    );
    console.table(
      rows.map(({handle, option, providerSku, pixels, verified}) => ({
        handle,
        option,
        providerSku,
        pixels,
        verified,
      })),
    );
    console.log(
      `Printful handoff written to ${launchDir} (printful-handoff-${handoffSuffix}.csv/.md)`,
    );
  }

  // --------------------------------------------------------------- mapped --

  async function mapped() {
    assert.equal(
      families.length,
      1,
      'mapped records one family at a time: pass --family <family>',
    );
    const [family] = families;
    const today = new Date().toISOString().slice(0, 10);
    if (FAMILY_SPECS[family].route === 'printful') {
      mappedPrintful(family, today);
      return;
    }
    if (FAMILY_SPECS[family].route === 'cloudprinter') {
      await mappedCloudprinter(family, today);
      return;
    }
    for (const {slug, id} of parseFamilyMappings(
      collection,
      family,
      positional.slice(1),
    )) {
      const product = artCatalog.products.find(
        (entry) =>
          entry.collection === collection.slug &&
          entry.print === slug &&
          entry.family === family,
      );
      assert.ok(
        product,
        `${slug}: no ${family} product — run prepare --families`,
      );
      assert.ok(
        product.shopify?.productId,
        `${product.handle}: not staged in Shopify`,
      );
      assert.ok(
        familyStatus(product).current && assetsOnDisk(product),
        `${product.handle}: assets are stale — prepare, upload and map the current file`,
      );
      const assetSha256 = product.assets.print.sha256;
      if (FAMILY_SPECS[family].route === 'api') {
        // The webhook sends this URL to Prodigi; the release PR deploys it.
        const target = casePublicFile(product);
        mkdirSync(path.dirname(target), {recursive: true});
        copyFileSync(absolute(product.assets.print.path), target);
        assert.equal(fileSha(target), assetSha256);
        for (const variant of product.variants)
          variant.mapping = {
            assetSha256,
            printUrlPath: casePrintUrlPath(product),
            verified: true,
            verifiedAt: today,
          };
        console.log(
          `${product.handle}: ${product.variants.length} device SKUs → Prodigi API with ${casePrintUrlPath(product)} (commit public${casePrintUrlPath(product)})`,
        );
      } else {
        // Each variant is verified on the file it prints (hangers and
        // acrylics print a different file per size).
        for (const variant of product.variants)
          variant.mapping = {
            assetSha256: variantFile(product, variant).sha256,
            channelProductId: id,
            verified: true,
            verifiedAt: today,
          };
        console.log(`${product.handle} → Prodigi channel product ${id}`);
      }
    }
    saveArtCatalog();
  }

  /**
   * Cloudprinter families: `--cloudprinter <mapping.json>` names, per
   * product, the uploaded print PDF (path under CLOUDPRINTER_FILES_BASE or
   * full https URL, and its md5) and the box decision (see
   * cloudprinterMappingPlan). `--print-dir <dir>` (required) holds a local
   * copy of every print PDF, `<dir>/<basename of printFile.path>`: each is
   * opened and its one image compared, pixel for pixel, with the product's
   * prepared file (helpers.checkPrintPdf), and its md5 is computed here.
   * A box file's local copy, `<dir>/<basename of boxFile.path>`, must be a
   * one-page PDF of the box option's sheet that holds the order block
   * (helpers.checkBoxPdf): a template that takes each order's barcode. Its
   * md5 and the order block's record are read here too.
   * Dry by default: prints what it would record; `--apply` writes
   * data/art-product-catalog.json (nothing else, no network). Every mapping
   * must pass these checks and the webhook's own, or nothing is recorded.
   */
  async function mappedCloudprinter(family, today) {
    const file = option('cloudprinter');
    assert.ok(
      file && existsSync(file),
      'Pass --cloudprinter <mapping.json> (print file path + md5 per product, and the box decision)',
    );
    const printDir = option('print-dir');
    assert.ok(
      printDir && existsSync(printDir),
      'Pass --print-dir <dir> holding a local copy of every print PDF (and box PDF): each is compared with its prepared file before a Cloudprinter mapping is recorded',
    );
    const products = selected().filter((product) => product.family === family);
    assert.ok(products.length, `no ${family} products selected`);
    const input = JSON.parse(readFileSync(file, 'utf8'));
    // Each named print PDF, compared with the prepared file of every variant.
    const printChecks = {};
    const boxChecks = {};
    for (const [key, value] of Object.entries(
      input?.products &&
        typeof input.products === 'object' &&
        !Array.isArray(input.products)
        ? input.products
        : {},
    )) {
      const product = mappingFileProduct(products, key);
      // The box PDF (a file of its own per product, or one for all).
      const box = value?.boxFile ?? input.boxFile;
      const boxName =
        box && typeof box === 'object' ? localPrintPdfName(box.path) : '';
      if (product && boxName) {
        const sheets = [
          ...new Set(
            product.variants.map((variant) =>
              JSON.stringify(cloudprinterBoxSheetMm(variant)),
            ),
          ),
        ];
        const sheetMm = sheets.length === 1 ? JSON.parse(sheets[0]) : null;
        boxChecks[product.handle] = sheetMm
          ? await helpers.checkBoxPdf({
              pdfPath: path.join(printDir, boxName),
              sheetMm,
            })
          : {
              problem:
                'no single box sheet size is known for its box option; a box file cannot be checked',
            };
      }
      const pdfName = localPrintPdfName(value?.printFile?.path);
      if (!product || !pdfName) continue; // the plan names the problem
      const prepared = [
        ...new Set(
          product.variants
            .map((variant) => variantFile(product, variant)?.path)
            .filter(Boolean),
        ),
      ];
      printChecks[product.handle] =
        prepared.length !== 1
          ? {
              problem: `its variants print ${prepared.length} different files; one print PDF cannot match them`,
            }
          : await helpers.checkPrintPdf({
        pdfPath: path.join(printDir, pdfName),
        preparedPath: absolute(prepared[0]),
      });
    }
    const {entries, problems} = cloudprinterMappingPlan(products, input, {
      boxChecks,
      printChecks,
      today,
    });
    for (const {product} of entries)
      if (!(familyStatus(product).current && assetsOnDisk(product)))
        problems.push(
          `${product.handle}: assets are stale — prepare, make the print PDF from the current file and map it`,
        );
    assert.equal(
      problems.length,
      0,
      `Cloudprinter mapping file does not pass; nothing recorded:\n- ${problems.join('\n- ')}`,
    );
    console.table(
      entries.flatMap(({product, mappings}) =>
        product.variants.map((variant) => {
          const mapping = mappings[variant.key];
          return {
            handle: product.handle,
            sku: variant.sku,
            product: mapping.cloudprinterProduct,
            printFile: mapping.printFile.path,
            md5: mapping.printFile.md5,
            comparedWith: mapping.assetSha256.slice(0, 12),
            boxFile:
              typeof mapping.boxFile === 'object'
                ? mapping.boxFile.path
                : mapping.boxFile,
            boxMd5:
              typeof mapping.boxFile === 'object' ? mapping.boxFile.md5 : '',
            orderBlock:
              typeof mapping.boxFile === 'object' && mapping.boxFile.orderBlock
                ? `${mapping.boxFile.orderBlock.length} bytes at ${mapping.boxFile.orderBlock.offset}`
                : '',
          };
        }),
      ),
    );
    if (!apply) {
      console.log(
        `DRY RUN: nothing written. Add --apply to record ${entries.length} mapping(s) in data/art-product-catalog.json.`,
      );
      return;
    }
    for (const {product, mappings} of entries)
      for (const variant of product.variants)
        variant.mapping = mappings[variant.key];
    saveArtCatalog();
    console.log(
      `Recorded ${entries.length} Cloudprinter mapping(s) in data/art-product-catalog.json.`,
    );
  }

  /**
   * Printful families: `--printful <readback.json>` holds the Printful sync
   * products as read back after syncing (an array of `GET
   * /sync/products/{id}` results). Every selected product of the family must
   * be in it and pass printfulMappingFromReadback; nothing is recorded
   * otherwise.
   */
  function mappedPrintful(family, today) {
    const evidence = option('printful');
    assert.ok(
      evidence && existsSync(evidence),
      'Pass --printful <readback.json> (the Printful sync products read back after syncing)',
    );
    const readbacks = JSON.parse(readFileSync(evidence, 'utf8'));
    const products = selected().filter((product) => product.family === family);
    assert.ok(products.length, `no ${family} products selected`);
    const facts = new Map();
    const fileFacts = (recorded) => {
      if (!facts.has(recorded.path)) {
        const buffer = readFileSync(absolute(recorded.path));
        facts.set(recorded.path, {
          md5: createHash('md5').update(buffer).digest('hex'),
          name: path.basename(recorded.path),
        });
      }
      return facts.get(recorded.path);
    };
    const problems = [];
    const results = [];
    for (const product of products) {
      assert.ok(
        product.shopify?.productId,
        `${product.handle}: not staged in Shopify`,
      );
      assert.ok(
        familyStatus(product).current && assetsOnDisk(product),
        `${product.handle}: assets are stale — prepare and sync the current file`,
      );
      const shopifyId = product.shopify.productId.split('/').pop();
      const readback = readbacks.find(
        (entry) => String(entry?.sync_product?.external_id) === shopifyId,
      );
      if (!readback) {
        problems.push(`${product.handle}: not in ${evidence}`);
        continue;
      }
      const result = printfulMappingFromReadback(product, readback, {
        fileFacts,
        today,
      });
      problems.push(...result.problems);
      results.push({product, result});
    }
    assert.equal(
      problems.length,
      0,
      `Printful readback does not match the catalog; nothing recorded:\n- ${problems.join('\n- ')}`,
    );
    for (const {product, result} of results) {
      for (const variant of product.variants)
        variant.mapping = result.mappings[variant.key];
      console.log(
        `${product.handle} → Printful sync product ${result.mappings[product.variants[0].key].printfulSyncProductId} (${product.variants.length} variant(s))`,
      );
    }
    saveArtCatalog();
  }

  // ------------------------------------------------------------- printful --

  /**
   * Printful families go through the store's Printful app: Printful lists
   * each Shopify product as a sync product, and this attaches every Shopify
   * variant to its Printful catalogue variant and print file. Without
   * `--apply` it only reads Printful and prints the plan. With it, each
   * supplied file goes once into the Printful file library from a temporary
   * Shopify staged-upload URL (Printful's md5 must match the local file;
   * ids are kept in <launch>/museum/printful-files.json), the variants are
   * synced, and the read-back is written to
   * `printful-readback-<family>-<stamp>.json` for `mapped --printful`.
   * A file over the 20 MB staged-upload limit must be added to the Printful
   * file library by hand and passed as `--files <json>`
   * ({"<file name>": <Printful file id>}).
   */
  async function printful() {
    assert.equal(
      families.length,
      1,
      'printful syncs one family at a time: pass --family <family>',
    );
    const [family] = families;
    assert.equal(
      FAMILY_SPECS[family].route,
      'printful',
      `${family} is not a Printful family`,
    );
    const products = selected().filter((product) => product.family === family);
    assert.ok(products.length, `no ${family} products selected`);
    for (const product of products) {
      assert.ok(
        product.shopify?.productId,
        `${product.handle}: not staged in Shopify`,
      );
      assert.ok(
        familyStatus(product).current && assetsOnDisk(product),
        `${product.handle}: assets are stale — prepare first`,
      );
    }
    const api = helpers.printfulApi();
    const storeId = await printfulStoreId(api);
    const cachePath = path.join(launchRoot, 'museum', 'printful-files.json');
    const cache = existsSync(cachePath)
      ? JSON.parse(readFileSync(cachePath, 'utf8'))
      : {};
    const fileIdsOf = (product) =>
      new Map(
        Object.entries(product.assets.files).map(([key, file]) => [
          key,
          cache[file.sha256]?.id,
        ]),
      );
    const readProduct = async (product) => {
      const shopifyId = product.shopify.productId.split('/').pop();
      const response = await api('GET', `/sync/products/@${shopifyId}`, {
        storeId,
      });
      if (response.status === 404) return null;
      assert.ok(
        response.ok,
        `${product.handle}: Printful read failed (HTTP ${response.status}): ${response.error}`,
      );
      return response.result;
    };

    const readbacks = new Map();
    for (const product of products)
      readbacks.set(product.handle, await readProduct(product));
    const plan = (product) =>
      printfulSyncPlan(
        product,
        readbacks.get(product.handle),
        fileIdsOf(product),
      );
    const missingProducts = products.flatMap(
      (product) => plan(product).problems,
    );
    const table = () =>
      products.flatMap((product) =>
        plan(product).rows.map((row) => ({
          action: row.action,
          file: row.body.files[0].id ?? 'to add',
          handle: row.handle,
          variant: row.key,
          was: row.was
            ? `${row.was.synced ? 'synced' : 'not synced'} ${row.was.variantId ?? '-'} [${row.was.files.join(',')}]`
            : 'not in Printful',
        })),
      );
    if (!apply) {
      console.table(table());
      if (missingProducts.length)
        console.log(`\nNot ready:\n- ${missingProducts.join('\n- ')}`);
      console.log(
        `\nDry run (store ${storeId}). Re-run with --apply to add the files and sync the variants.`,
      );
      return;
    }
    assert.equal(
      missingProducts.length,
      0,
      `Printful does not list every product yet; nothing synced:\n- ${missingProducts.join('\n- ')}`,
    );

    // Files: each supplied file once into the Printful file library.
    const byHand = option('files')
      ? JSON.parse(readFileSync(option('files'), 'utf8'))
      : {};
    const admin = await helpers.adminClient();
    for (const product of products)
      for (const recorded of Object.values(product.assets.files)) {
        const name = path.basename(recorded.path);
        const buffer = readFileSync(absolute(recorded.path));
        const md5 = createHash('md5').update(buffer).digest('hex');
        if (cache[recorded.sha256]?.md5 === md5) continue;
        let id = byHand[name];
        if (id === undefined) {
          assert.ok(
            buffer.length <= 20 * 1024 * 1024,
            `${name} is ${(buffer.length / 1e6).toFixed(1)} MB, over the 20 MB staged-upload limit: add it to the Printful file library by hand and pass its id with --files`,
          );
          const url = await publicFileUrl(admin, buffer, name);
          const added = await api('POST', '/files', {
            body: {filename: name, url},
            storeId,
          });
          assert.ok(
            added.ok,
            `${name}: Printful file upload failed (HTTP ${added.status}): ${added.error}`,
          );
          id = added.result.id;
        }
        const file = await printfulFileReady(api, storeId, id);
        assert.equal(
          file.hash,
          md5,
          `${name}: Printful file ${id} is not this file (md5 differs)`,
        );
        cache[recorded.sha256] = {
          addedAt: new Date().toISOString(),
          filename: name,
          height: file.height,
          id,
          md5,
          width: file.width,
        };
        helpers.writeJson(cachePath, cache);
        console.log(`${name} → Printful file ${id}`);
      }

    // Variants.
    for (const product of products)
      for (const row of plan(product).rows) {
        if (row.action === 'keep') continue;
        let response;
        // Printful allows few sync writes a minute; it says how long to wait.
        for (let attempt = 0; attempt < 6; attempt += 1) {
          response = await api('PUT', `/sync/variant/@${row.externalId}`, {
            body: row.body,
            storeId,
          });
          if (response.status !== 429) break;
          const seconds = Number(
            /after (\d+) seconds/.exec(response.error)?.[1],
          );
          console.log(
            `Printful rate limit: waiting ${seconds || 60} s before ${row.handle} ${row.key}`,
          );
          await helpers.delay(((seconds || 60) + 2) * 1000);
        }
        assert.ok(
          response.ok,
          `${row.handle} ${row.key}: Printful sync failed (HTTP ${response.status}): ${response.error}`,
        );
        console.log(
          `${row.handle} ${row.key} → Printful variant ${row.body.variant_id}`,
        );
        await helpers.delay(600);
      }

    const readback = [];
    for (const product of products) readback.push(await readProduct(product));
    const file = writeJson(
      `printful-readback-${family}-${helpers.stamp()}.json`,
      readback,
    );
    console.log(
      `\nRead-back written to ${file}\nRecord it: npm run product -- mapped ${collection.slug} --family ${family} --printful "${file}"`,
    );
  }

  /** The Printful store that is this Shopify store's Printful app. */
  async function printfulStoreId(api) {
    const stores = await api('GET', '/stores');
    if (stores.ok) {
      const shopify = (stores.result ?? []).filter(
        (store) => store.type === 'shopify',
      );
      assert.equal(
        shopify.length,
        1,
        `expected one Shopify store in Printful, found: ${(stores.result ?? []).map((store) => `${store.name} (${store.type})`).join(', ') || 'none'}`,
      );
      return shopify[0].id;
    }
    // A store-level token reads only its own store.
    const store = await api('GET', '/store');
    assert.ok(
      store.ok,
      `Printful store read failed (HTTP ${store.status}): ${store.error}`,
    );
    assert.equal(
      store.result?.type,
      'shopify',
      `the Printful token's store is ${store.result?.type}, not the Shopify app store`,
    );
    return store.result.id;
  }

  /** Waits until Printful has fetched and processed a library file. */
  async function printfulFileReady(api, storeId, id) {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const response = await api('GET', `/files/${id}`, {storeId});
      assert.ok(
        response.ok,
        `Printful file ${id} read failed (HTTP ${response.status}): ${response.error}`,
      );
      if (response.result.status === 'ok') return response.result;
      assert.notEqual(
        response.result.status,
        'failed',
        `Printful could not process file ${id}`,
      );
      await helpers.delay(3000);
    }
    throw new Error(`Printful file ${id} is still processing after 2 minutes`);
  }

  /**
   * A temporary public URL for a local file (Shopify staged upload, 20 MB at
   * most), read back and checked by sha256 before Printful fetches it.
   */
  async function publicFileUrl(admin, buffer, filename) {
    const staged = await admin(
      `mutation StageUpload($input: [StagedUploadInput!]!) {
        stagedUploadsCreate(input: $input) { stagedTargets { url resourceUrl parameters { name value } } userErrors { field message } }
      }`,
      {
        input: [
          {
            fileSize: String(buffer.length),
            filename,
            httpMethod: 'POST',
            mimeType: 'image/jpeg',
            resource: 'IMAGE',
          },
        ],
      },
    );
    mutationErrors(staged.data.stagedUploadsCreate, `Stage upload ${filename}`);
    const [target] = staged.data.stagedUploadsCreate.stagedTargets;
    const form = new FormData();
    for (const parameter of target.parameters)
      form.append(parameter.name, parameter.value);
    form.append('file', new Blob([buffer], {type: 'image/jpeg'}), filename);
    const uploaded = await fetch(target.url, {body: form, method: 'POST'});
    assert.ok(uploaded.ok, `${filename}: upload HTTP ${uploaded.status}`);
    await uploaded.body?.cancel();
    const back = await fetch(target.resourceUrl);
    const got = Buffer.from(await back.arrayBuffer());
    assert.ok(
      back.ok && hashBuffer(got) === hashBuffer(buffer),
      `${filename}: the public copy does not read back (HTTP ${back.status})`,
    );
    return target.resourceUrl;
  }

  // ---------------------------------------------------------------- media --

  /**
   * Brings a staged product's gallery up to date with its prepared images,
   * released products included: the current preview first (a renderer
   * change, such as blankets turned back upright), then its scene when one
   * was made (`<launch>/<collection>/<family>/scene/<handle>.jpg`, a
   * supplier photo template holding the print file), then its own photos
   * when it has any (`<launch>/<collection>/<family>/photos/<handle>/`: the
   * JPEGs in file-name order, each with its alt text in `alt.json`), then
   * every image it already has, in their order. It only adds and reorders
   * media: no image is deleted (the owner removes outdated ones), and no
   * print file, copy, price or variant is touched. Live images are matched
   * by pixels (Shopify re-encodes uploads). Dry run unless --apply.
   */
  async function media() {
    const products = selected().filter((product) => product.shopify?.productId);
    assert.ok(products.length, 'no staged products selected');
    requirePrepared(products);
    const admin = await helpers.adminClient();

    async function liveGallery(product) {
      const {data} = await admin(
        `query FamilyGallery($id: ID!) { product(id: $id) { id handle status
          media(first: 50) { nodes { id alt status mediaContentType ... on MediaImage { image { url width height } } } } } }`,
        {id: product.shopify.productId},
      );
      assert.equal(data.product?.handle, product.handle);
      return data.product;
    }
    // One download per live image, however many files it is compared with.
    const served = new Map();
    const matches = async (url, file) => {
      if (!url || !existsSync(file)) return false;
      if (!served.has(url)) {
        const response = await fetch(url);
        if (!response.ok) return false;
        served.set(url, Buffer.from(await response.arrayBuffer()));
      }
      const result = await compareDeployedImage(
        served.get(url),
        readFileSync(file),
        {maxMeanDifference: MAX_GALLERY_REENCODE_DIFFERENCE},
      );
      return result.ok;
    };
    // The product's own photos: named, with alt text, and the gallery's shape.
    async function photosOf(product) {
      const dir = absolute(familyPhotosDir(product));
      if (!existsSync(dir)) return [];
      const altFile = path.join(dir, 'alt.json');
      const photos = familyPhotos(
        readdirSync(dir),
        existsSync(altFile) ? JSON.parse(readFileSync(altFile, 'utf8')) : {},
      ).map((photo) => ({...photo, file: path.join(dir, photo.name)}));
      for (const photo of photos) {
        const {format, height, width} = await sharp(photo.file).metadata();
        assert.ok(
          format === 'jpeg' &&
            width >= 1600 &&
            height >= 2000 &&
            width * 5 === height * 4,
          `${product.handle}: photo ${photo.name} is ${format} ${width}x${height}; a photo is a JPEG of 4:5, at least 1600x2000`,
        );
      }
      return photos;
    }
    async function planFor(product) {
      const live = await liveGallery(product);
      const previewFile = absolute(product.assets.preview.path);
      const sceneFile = absolute(familyScenePath(product));
      const scene = existsSync(sceneFile);
      const photos = await photosOf(product);
      const nodes = [];
      for (const node of live.media.nodes) {
        const url = node.image?.url ?? null;
        let photo = null;
        for (const candidate of photos)
          if (!photo && (await matches(url, candidate.file)))
            photo = candidate.name;
        nodes.push({
          alt: node.alt,
          id: node.id,
          photo,
          preview: await matches(url, previewFile),
          scene: scene && (await matches(url, sceneFile)),
          status: node.status,
          url,
        });
      }
      return {
        live,
        nodes,
        photos,
        plan: familyGalleryPlan(nodes, {
          photos: photos.map((photo) => photo.name),
          scene,
        }),
        previewFile,
        product,
        sceneFile: scene ? sceneFile : null,
      };
    }
    const uploadFile = (entry, kind) =>
      kind === 'preview'
        ? entry.previewFile
        : kind === 'scene'
          ? entry.sceneFile
          : entry.photos.find((photo) => `photo:${photo.name}` === kind).file;

    const work = [];
    for (const product of products) work.push(await planFor(product));
    const describe = (entry, id) => {
      if (id === 'preview') return 'NEW preview (upload)';
      if (id === 'scene') return 'NEW scene (upload)';
      if (id.startsWith('photo:')) return `NEW photo ${id.slice(6)} (upload)`;
      const node = entry.nodes.find((media) => media.id === id);
      const shows = node.preview
        ? ' (= current preview)'
        : node.scene
          ? ' (= scene)'
          : node.photo
            ? ` (= photo ${node.photo})`
            : ' (kept)';
      return `${id.split('/').pop()}${shows}`;
    };
    console.table(
      work.map((entry) => ({
        handle: entry.product.handle,
        status: entry.live.status,
        now: entry.nodes.length,
        upload: entry.plan.upload.join(', ') || '-',
        after: entry.plan.order.length,
        action: entry.plan.inPlace ? 'in place' : 'add / reorder',
      })),
    );
    const report = work.map((entry) => ({
      handle: entry.product.handle,
      productId: entry.product.shopify.productId,
      status: entry.live.status,
      before: entry.nodes.map(({alt, id, photo, preview, scene, url}) => ({
        alt,
        id,
        photo,
        preview,
        scene,
        url,
      })),
      upload: entry.plan.upload.map((kind) => ({
        kind,
        file: uploadFile(entry, kind),
        sha256: fileSha(uploadFile(entry, kind)),
      })),
      after: entry.plan.order.map((id) => describe(entry, id)),
      inPlace: entry.plan.inPlace,
    }));
    if (!apply) {
      const file = writeJson(`media-families-dry-run-${helpers.stamp()}.json`, {
        collection: collection.slug,
        dryRun: true,
        families,
        products: report,
      });
      for (const entry of report.filter((row) => !row.inPlace))
        console.log(`${entry.handle}: ${entry.after.join(' → ')}`);
      console.log(
        `Dry run — nothing written to Shopify. ${report.filter((row) => !row.inPlace).length} of ${report.length} galleries would change (add + reorder only; nothing removed). Saved ${file}. Re-run with --apply.`,
      );
      return;
    }

    const results = [];
    for (const entry of work) {
      if (entry.plan.inPlace) continue;
      const {product} = entry;
      const alt = familyImageAlt(product, {collection});
      const uploads = {
        preview: {
          alt,
          file: entry.previewFile,
          mime: 'image/webp',
          name: `cm-${collection.slug}-${product.handle}-${product.assets.preview.sha256.slice(0, 8)}.webp`,
        },
        scene: {
          alt: familySceneAlt(product, {collection}),
          file: entry.sceneFile,
          mime: 'image/jpeg',
          name: `cm-${collection.slug}-${product.handle}-scene.jpg`,
        },
        ...Object.fromEntries(
          entry.photos.map((photo) => [
            `photo:${photo.name}`,
            {
              alt: photo.alt,
              file: photo.file,
              mime: 'image/jpeg',
              name: `cm-${collection.slug}-${product.handle}-${photo.name}`,
            },
          ]),
        ),
      };
      if (entry.plan.upload.length) {
        const staged = [];
        for (const kind of entry.plan.upload) {
          const upload = uploads[kind];
          staged.push({
            alt: upload.alt,
            mediaContentType: 'IMAGE',
            originalSource: await helpers.uploadImage(
              admin,
              upload.file,
              upload.name,
              upload.mime,
            ),
          });
        }
        const result = await admin(
          `mutation AddFamilyMedia($product: ProductUpdateInput!, $media: [CreateMediaInput!]) {
            productUpdate(product: $product, media: $media) { product { id } userErrors { field message } }
          }`,
          {media: staged, product: {id: product.shopify.productId}},
        );
        mutationErrors(
          result.data.productUpdate,
          `Add media ${product.handle}`,
        );
      }
      // Wait for the new images, then find them by pixels.
      let fresh = null;
      for (let attempt = 0; attempt < 40; attempt += 1) {
        fresh = await planFor(product);
        const ready = fresh.live.media.nodes.every(
          (node) => node.status === 'READY',
        );
        if (ready && fresh.plan.upload.length === 0) break;
        if (fresh.live.media.nodes.some((node) => node.status === 'FAILED'))
          throw new Error(`${product.handle}: an uploaded image FAILED`);
        await helpers.delay(1500);
      }
      assert.equal(
        fresh.plan.upload.length,
        0,
        `${product.handle}: new images not READY or not matched`,
      );
      const moves = fresh.plan.order
        .map((id, index) => ({id, newPosition: String(index)}))
        .filter(({id}, index) => fresh.nodes[index]?.id !== id);
      if (moves.length) {
        const reordered = await admin(
          `mutation OrderFamilyMedia($id: ID!, $moves: [MoveInput!]!) {
            productReorderMedia(id: $id, moves: $moves) { job { done id } mediaUserErrors { code field message } }
          }`,
          {id: product.shopify.productId, moves},
        );
        const payload = reordered.data.productReorderMedia;
        mutationErrors(
          {userErrors: payload.mediaUserErrors},
          `Order media ${product.handle}`,
        );
        for (let attempt = 0; payload.job && !payload.job.done; attempt += 1) {
          assert.ok(
            attempt < 30,
            `${product.handle}: media order job timed out`,
          );
          await helpers.delay(1000);
          const {data} = await admin(
            `query($id: ID!) { job(id: $id) { done } }`,
            {
              id: payload.job.id,
            },
          );
          if (data.job?.done) break;
        }
      }
      const after = await planFor(product);
      // Every image it had is still there; the new order holds.
      const kept = entry.nodes.map((node) => node.id);
      const missing = kept.filter(
        (id) => !after.nodes.some((node) => node.id === id),
      );
      assert.equal(missing.length, 0, `${product.handle}: media disappeared`);
      assert.ok(after.plan.inPlace, `${product.handle}: gallery order differs`);
      results.push({
        handle: product.handle,
        gallery: after.nodes.map(({alt, id, photo, preview, scene, url}) => ({
          alt,
          id,
          photo,
          preview,
          scene,
          url,
        })),
      });
      console.log(
        `VERIFIED ${product.handle}: ${after.nodes.length} images, preview first`,
      );
    }
    const file = writeJson(`media-families-${helpers.stamp()}.json`, {
      collection: collection.slug,
      families,
      products: report,
      results,
    });
    console.log(
      `Updated ${results.length} gallery(ies); nothing removed. Evidence ${file}. The storefront reads the new first image at once (no deploy); the Merchant feeds pick it up on their next fetch.`,
    );
  }

  // -------------------------------------------------------------- release --

  async function release() {
    const products = selected();
    assert.ok(products.length, 'no family products selected');
    const blocked = products
      .map((product) => ({
        handle: product.handle,
        issues: familyReleaseBlockers(product, {catalog: artCatalog}),
      }))
      .filter((entry) => entry.issues.length);
    if (blocked.length)
      throw new Error(
        `not releasable:\n- ${blocked.map((entry) => `${entry.handle}: needs ${entry.issues.join(', ')}`).join('\n- ')}`,
      );
    requirePrepared(products);
    for (const product of products.filter((p) => p.family === 'phone-case')) {
      const target = casePublicFile(product);
      assert.ok(
        existsSync(target) && fileSha(target) === product.assets.print.sha256,
        `${product.handle}: public${casePrintUrlPath(product)} is missing or stale — run mapped --family phone-case`,
      );
    }
    const admin = await helpers.adminClient();
    const ids = products.map((product) => product.shopify.productId);
    const before = await readProducts(admin, ids);
    const work = products.map((product) => {
      const live = before.find(
        (node) => node?.id === product.shopify.productId,
      );
      assert.ok(live, `${product.handle}: Shopify product not found`);
      assert.equal(live.handle, product.handle);
      // An unreleased product may already be Active: the owner activated
      // 38 hanger and acrylic Drafts on 2026-10-18 and kept them so. The
      // handle and every SKU and price are still checked below.
      assert.ok(
        live.status === 'DRAFT' || live.status === 'ACTIVE',
        `${product.handle}: expected DRAFT or ACTIVE before release, found ${live.status}`,
      );
      assert.equal(
        live.featuredMedia?.status,
        'READY',
        `${product.handle}: preview image not READY`,
      );
      for (const variant of product.variants) {
        const node = live.variants.nodes.find(
          (entry) => entry.id === product.shopify.variantIds[variant.key],
        );
        assert.ok(node, `${product.handle} ${variant.key}: variant not found`);
        assert.equal(node.sku, variant.sku);
        assert.equal(
          node.price,
          variant.priceEUR,
          `${product.handle} ${variant.key}: price differs`,
        );
      }
      return {
        activate: live.status !== 'ACTIVE',
        live,
        product,
        untag: live.tags.filter((tag) => PENDING_TAGS.includes(tag)),
        untrack: live.variants.nodes.filter(
          (node) =>
            node.inventoryItem.tracked || node.inventoryPolicy !== 'DENY',
        ),
      };
    });
    console.table(
      work.map(({activate, live, product, untag, untrack}) => ({
        handle: product.handle,
        status: live.status,
        untrackVariants: untrack.length,
        removeTags: untag.length,
        activate,
        flipReleased: !product.released,
      })),
    );
    console.log(
      'Before --apply: the products must be in the right Shopify shipping profile (cards and postcards: Letter post, EU only; canvas: the canvas profile; framed: a framed profile; cases: the phone-case profile; Prodigi mugs: a mug profile, not set up yet; hanger, acrylic and metal prints, Printful mugs, cushions and blankets: "Free EU shipping – artist products", which the owner sets up; plant pots: "Pastel Forms plant pots", profile 147873595726) — new products land in General. See docs/add-products-runbook.md.',
    );
    if (!apply) {
      console.log('Dry run — nothing written. Re-run with --apply to release.');
      return;
    }

    for (const {live, product, untag, untrack, activate} of work) {
      if (untrack.length) {
        const result = await admin(
          `mutation UntrackFamily($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
            productVariantsBulkUpdate(productId: $productId, variants: $variants) { userErrors { field message } }
          }`,
          {
            productId: live.id,
            variants: untrack.map((node) => ({
              id: node.id,
              inventoryItem: {tracked: false},
              inventoryPolicy: 'DENY',
            })),
          },
        );
        mutationErrors(
          result.data.productVariantsBulkUpdate,
          `Untrack ${product.handle}`,
        );
      }
      if (untag.length) {
        const result = await admin(
          `mutation UntagFamily($id: ID!, $tags: [String!]!) { tagsRemove(id: $id, tags: $tags) { userErrors { field message } } }`,
          {id: live.id, tags: untag},
        );
        mutationErrors(result.data.tagsRemove, `Untag ${product.handle}`);
      }
      if (activate) {
        const result = await admin(
          `mutation ActivateFamily($product: ProductUpdateInput!) { productUpdate(product: $product) { product { id status } userErrors { field message } } }`,
          {product: {id: live.id, status: 'ACTIVE'}},
        );
        mutationErrors(result.data.productUpdate, `Activate ${product.handle}`);
      }
    }
    const publication = await helpers.publish(admin, collection, ids);
    const after = await readProducts(admin, ids);
    for (const {product} of work) {
      const live = after.find((node) => node?.id === product.shopify.productId);
      assert.equal(live.status, 'ACTIVE');
      assert.ok(!live.tags.some((tag) => PENDING_TAGS.includes(tag)));
      assert.ok(
        live.variants.nodes.every(
          (node) => node.inventoryItem.tracked === false,
        ),
      );
      const expected = buildFamilyProductInput(product, {
        artCollection,
        collection,
      });
      assert.equal(
        descriptionText(live.descriptionHtml),
        descriptionText(expected.descriptionHtml),
      );
    }
    const storefront = await storefrontProducts(products);
    const unavailable = [];
    for (const product of products) {
      const entry = storefront.find(
        (candidate) => candidate.handle === product.handle,
      );
      for (const variant of product.variants) {
        const node = entry?.variants.find(
          (candidate) => candidate.sku === variant.sku,
        );
        if (
          !node?.availableForSale ||
          Number(node.price.amount) !== Number(variant.priceEUR) ||
          node.price.currencyCode !== 'EUR'
        )
          unavailable.push(`${product.handle}/${variant.key}`);
      }
    }
    writeJson(`release-families-${helpers.stamp()}.json`, {
      after,
      before,
      publication,
      storefront,
    });
    if (unavailable.length) {
      console.log(
        `\nActive in Shopify, but not yet sellable through the Storefront API: ${unavailable.slice(0, 12).join(', ')}${unavailable.length > 12 ? ` … (${unavailable.length})` : ''}.\n` +
          (publication.manual
            ? `Publish by hand — Admin → Products → filter tag "${collection.title}" → select the family products → ⋯ → Include in sales channels → ${collection.publications.join(' + ')} — then re-run this command.`
            : 'Re-run this command in a minute; publication can lag.') +
          '\n`released` was NOT flipped.',
      );
      process.exitCode = 1;
      return;
    }
    for (const product of products) {
      product.released = true;
      for (const variant of product.variants)
        variant.inventory = {policy: 'DENY', quantity: 0, tracked: false};
    }
    saveArtCatalog();
    console.log(
      '\nReleased and sellable through the Storefront API; `released` written to data/art-product-catalog.json. Commit it (and public/print-files/ for cases), merge the PR, deploy, then run verify --families.',
    );
  }

  async function storefrontProducts(products) {
    const results = [];
    for (const product of products) {
      const data = await helpers.storefront(
        `query VerifyFamily($handle: String!) {
          product(handle: $handle) { handle availableForSale variants(first: 50) { nodes { id sku availableForSale price { amount currencyCode } } } }
        }`,
        {handle: product.handle},
      );
      results.push({
        availableForSale: data.product?.availableForSale === true,
        handle: product.handle,
        variants: data.product?.variants.nodes ?? [],
      });
    }
    return results;
  }

  // --------------------------------------------------------------- verify --

  async function verify() {
    const origin = (option('origin') ?? helpers.defaultOrigin).replace(
      /\/$/,
      '',
    );
    const products = selected();
    // A retired family is checked off the site: the pages of its products
    // that were on sale redirect, and its Drafts are not served.
    const retired = products.filter((product) =>
      familyRetirement(product, artCatalog),
    );
    const released = products.filter(
      (product) => product.released && !retired.includes(product),
    );
    const staged = products.filter((product) => !product.released);
    const checks = [];
    const check = (subject, name, ok, detail = '') =>
      checks.push({check: name, detail, ok: Boolean(ok), subject});
    const storefront = await storefrontProducts(released);
    const sitemap = await helpers.sitemapProductUrls(origin);
    for (const product of released) {
      const entry = storefront.find(
        (candidate) => candidate.handle === product.handle,
      );
      check(
        product.handle,
        'storefront: available for sale',
        entry?.availableForSale,
      );
      const wrong = product.variants.filter((variant) => {
        const node = entry?.variants.find(
          (candidate) => candidate.sku === variant.sku,
        );
        return (
          !node?.availableForSale ||
          Number(node.price.amount) !== Number(variant.priceEUR)
        );
      });
      check(
        product.handle,
        `storefront: ${product.variants.length} variant(s) at €${product.variants[0].priceEUR}`,
        wrong.length === 0,
        wrong.length ? `${wrong.length} unavailable or mispriced` : '',
      );
      const first = entry?.variants.find((node) => node.availableForSale);
      if (first) {
        const cart = await helpers.addToCart(first.id);
        check(
          product.handle,
          'cart: add to cart',
          cart.quantity === 1 && !cart.errors.length,
          cart.errors.join('; ') || `subtotal ${cart.subtotal}`,
        );
      }
      const pdp = await helpers.page(`${origin}/products/${product.handle}`);
      check(
        product.handle,
        'PDP: 200 with title',
        pdp.status === 200 &&
          pdp.body.includes(helpers.htmlText(product.title)),
        `HTTP ${pdp.status}`,
      );
      check(
        product.handle,
        'sitemap: listed',
        sitemap.some((url) => url.endsWith(`/products/${product.handle}`)),
      );
      if (product.family === 'phone-case') {
        // Oxygen re-encodes images under /print-files/, so the served bytes
        // never hash like the committed file: compare pixels instead,
        // against the committed copy (which must still be the recorded one).
        const response = await fetch(`${origin}${casePrintUrlPath(product)}`);
        const type = response.headers.get('content-type') ?? '';
        const body = response.ok
          ? Buffer.from(await response.arrayBuffer())
          : null;
        const committed = casePublicFile(product);
        const reference =
          existsSync(committed) &&
          fileSha(committed) === product.assets.print.sha256
            ? readFileSync(committed)
            : null;
        const recorded = product.assets.print;
        const match =
          body && reference && type.startsWith('image/jpeg')
            ? await compareDeployedImage(body, reference)
            : null;
        const sizeOk = match?.size
          ? match.size.width === recorded.width &&
            match.size.height === recorded.height
          : false;
        check(
          product.handle,
          'case print file deployed (same pixels within re-encode tolerance)',
          response.status === 200 && match?.ok && sizeOk,
          [
            `HTTP ${response.status}`,
            type || 'no content type',
            reference
              ? null
              : 'committed copy missing or not the recorded sha256',
            match?.detail,
            match && !sizeOk
              ? `recorded ${recorded.width}x${recorded.height}`
              : null,
          ]
            .filter(Boolean)
            .join('; '),
        );
      }
    }
    // Cloudprinter's fee differs per country: quote what checkout charges
    // for each released puzzle against the fee table (puzzleShipping.ts).
    // Before release a Draft cannot be quoted, so the release gate rests on
    // a read of the Shopify profile; this is the proof after it. New carts
    // go 20 s apart (a burst of carts gets the IP throttled; see
    // scripts/build-shipping-fees.mjs). No released puzzle, no cart.
    for (const quote of cloudprinterQuotePlan(released)) {
      const handle = quote.product.handle;
      const name = `checkout: shipping to ${quote.country} is €${quote.fee}`;
      const variant = storefront
        .find((candidate) => candidate.handle === handle)
        ?.variants.find((node) => node.availableForSale);
      if (!variant) {
        check(handle, name, false, 'no variant for sale to quote');
        continue;
      }
      await helpers.delay(QUOTE_CART_GAP_MS);
      try {
        const quoted = await helpers.quoteCart(variant.id, quote.country);
        const verdict = puzzleQuoteCheck(quoted.options, quote.fee);
        check(
          handle,
          name,
          verdict.ok && !quoted.errors.length,
          [quoted.errors.join('; '), verdict.detail, quoted.warnings.join('; ')]
            .filter(Boolean)
            .join('; '),
        );
      } catch (error) {
        check(handle, name, false, error.message);
      }
    }
    const redirects = retiredProductRedirects({artProducts: artCatalog});
    for (const product of retired.filter((entry) => entry.released)) {
      const target = redirects.get(product.handle);
      const pdp = await helpers.page(`${origin}/products/${product.handle}`);
      check(
        product.handle,
        `retired: page redirects to ${target}`,
        pdp.status === 301 &&
          new URL(pdp.location || '/', origin).pathname === target,
        `HTTP ${pdp.status}${pdp.location ? ` to ${pdp.location}` : ''}`,
      );
      check(
        product.handle,
        'retired: not in sitemap',
        !sitemap.some((url) => url.endsWith(`/products/${product.handle}`)),
      );
    }
    for (const product of staged) {
      const pdp = await helpers.page(`${origin}/products/${product.handle}`);
      check(
        product.handle,
        'staged: PDP not served',
        pdp.status !== 200,
        `HTTP ${pdp.status}`,
      );
      check(
        product.handle,
        'staged: not in sitemap',
        !sitemap.some((url) => url.endsWith(`/products/${product.handle}`)),
      );
    }
    console.table(
      checks.map(({check: name, detail, ok, subject}) => ({
        subject,
        check: name,
        result: ok ? 'PASS' : 'FAIL',
        detail,
      })),
    );
    const failed = checks.filter((entry) => !entry.ok);
    writeJson(`verify-families-${helpers.stamp()}.json`, {
      checks,
      failed: failed.length,
      origin,
      passed: checks.length - failed.length,
    });
    console.log(
      `${checks.length - failed.length}/${checks.length} checks passed against ${origin}. Screenshots of the artist shop (Product type filter), one PDP per family and the cart are still owed.`,
    );
    if (failed.length) process.exitCode = 1;
  }

  const checked =
    (step) =>
    (...args) => {
      assertValid(invalid);
      return step(...args);
    };
  return {
    handoff: checked(handoff),
    mapped: checked(mapped),
    media: checked(media),
    printful: checked(printful),
    prepare,
    release: checked(release),
    stage: checked(stage),
    status: checked(status),
    verify: checked(verify),
  };
}

/* eslint-enable no-console */
