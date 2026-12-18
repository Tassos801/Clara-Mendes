/**
 * The box file of one puzzle order, as the storefront serves it to
 * Cloudprinter: `/api/puzzle-box/<SKU>/<order reference>.pdf`.
 *
 * Cloudprinter prints nothing of its own on the box (its written answer of
 * 8 Dec 2026), so the box sheet of every order carries the barcode of that
 * order's reference. The sheet is the puzzle's hosted box template with the
 * barcode in its order block (boxOrderFile.ts). The order line names this
 * URL and the file's md5, worked out from the catalogue's record
 * (fulfilment.ts); Cloudprinter fetches the URL after it accepts the order.
 * The same URL answers the same bytes for as long as the mapping stands.
 *
 * Not signed, on purpose: the answer holds nothing private (the address is
 * printed on every box, the reference comes from the request) and the
 * template is a public file already. A secret here would be one more thing
 * that can be wrong on the day of the first order.
 */
import {
  boxOrderFileBytes,
  boxOrderFileMd5,
  boxOrderFileReference,
  md5Hex,
} from './boxOrderFile.ts';
import {cloudprinterMappingIssues} from './cloudprinterMapping.ts';
import {printFileUrl} from './fulfilment.ts';
import {puzzleVariantForSku, type PuzzleCatalog} from './printFiles.ts';

const notFound = () => new Response('Not found', {status: 404});

/** md5 by the runtime (workerd has it; Node's Web Crypto does not), or null. */
async function nativeMd5(bytes: Uint8Array) {
  try {
    const digest = await crypto.subtle.digest('MD5', bytes as BufferSource);
    return [...new Uint8Array(digest)]
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return null;
  }
}

export async function puzzleBoxFileResponse(
  {sku, file}: {sku?: string; file?: string},
  {
    env,
    catalog,
    fetchImpl = fetch,
    log = console,
  }: {
    env: {CLOUDPRINTER_FILES_BASE?: string};
    catalog?: PuzzleCatalog;
    fetchImpl?: typeof fetch;
    log?: Pick<Console, 'error'>;
  },
): Promise<Response> {
  const reference = boxOrderFileReference(file);
  const found = puzzleVariantForSku(sku, catalog);
  if (!reference || !found) return notFound();
  const {variant} = found;
  const box = variant.mapping.boxFile;
  if (
    cloudprinterMappingIssues(variant).length ||
    !box ||
    box === 'none-needed' ||
    !box.orderBlock
  )
    return notFound();
  const expected = boxOrderFileMd5(box.orderBlock, reference);
  // A reference the barcode cannot hold: the order builder refused it too.
  if ('problem' in expected) return notFound();

  const templateUrl = printFileUrl(box.path.trim(), env.CLOUDPRINTER_FILES_BASE);
  if (!templateUrl) return new Response('Not configured', {status: 500});

  let template: Uint8Array;
  let templateStatus: number | null = null;
  try {
    const response = await fetchImpl(templateUrl);
    if (!response.ok) {
      templateStatus = response.status;
      throw new Error(`HTTP ${response.status}`);
    }
    template = new Uint8Array(await response.arrayBuffer());
  } catch (error: unknown) {
    const why = error instanceof Error ? error.message : 'fetch failed';
    // A fetch that fails now may work on the next attempt. A file the host
    // says is not there (4xx) stays away until someone uploads it, and the
    // order waits at Cloudprinter meanwhile: that line names the order, in
    // the words the owner searches the log for. Never the URL: a files base
    // may carry an access key.
    const gone =
      templateStatus !== null &&
      templateStatus >= 400 &&
      templateStatus < 500 &&
      templateStatus !== 408 &&
      templateStatus !== 429;
    log.error(
      gone
        ? `puzzle-box NEEDS ATTENTION ${variant.sku} ${reference}: the hosted box template answered ${why}; upload the mapped template again or run mapped again`
        : `puzzle-box: box template of ${variant.sku} unavailable for ${reference} (${why})`,
    );
    return new Response('Box template temporarily unavailable', {
      status: 503,
      headers: {'Retry-After': '60'},
    });
  }

  // Never answer a sheet other than the one the order line's md5 names.
  const made = boxOrderFileBytes(template, box.orderBlock, reference);
  const problem =
    made instanceof Uint8Array
      ? ((await nativeMd5(made)) ?? md5Hex(made)) === expected.md5
        ? null
        : 'the hosted box template is not the mapped file (md5 differs)'
      : made.problem;
  if (problem || !(made instanceof Uint8Array)) {
    log.error(
      `puzzle-box NEEDS ATTENTION ${variant.sku} ${reference}: ${problem}; upload the mapped template again or run mapped again`,
    );
    return new Response('Box file cannot be made', {status: 502});
  }

  return new Response(new Blob([made as BlobPart], {type: 'application/pdf'}), {
    headers: {
      'Cache-Control': 'public, max-age=3600',
      'Content-Disposition': `inline; filename="${reference}-box.pdf"`,
      'Content-Length': String(made.length),
      'Content-Type': 'application/pdf',
      'X-Robots-Tag': 'noindex',
    },
  });
}
