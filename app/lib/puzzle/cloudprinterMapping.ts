/**
 * What a Cloudprinter order line needs from a catalogue variant, checked in
 * one place. The release gate (variantMappingCurrent in
 * app/lib/artProductCatalog.ts) and the orders/paid order builder
 * (app/lib/puzzle/fulfilment.ts) both ask cloudprinterMappingIssues, so a
 * puzzle can never be released while a paid order for it would be refused.
 *
 * Imports types and boxOrderFile.ts (itself without imports) only, so the
 * catalogue can import it without a cycle.
 */
import type {
  CloudprinterItemFileType,
  CloudprinterOption,
  CloudprinterShippingLevel,
} from '../cloudprinter.server.ts';
import {boxOrderBlockIssues, type BoxOrderBlock} from './boxOrderFile.ts';

/**
 * The API file type (`items[].files[].type`) of a printed box file: `box`.
 * The API itself said so (sandbox interface, 8 Dec 2026). An order for the
 * puzzle with the printed box option and only the product file was refused:
 * 400 `item_files_missing`, "Required: product and box. Provided:
 * product." The same order with a second file of type `box` was accepted
 * (201) and read back with both files. While this is null, a mapping that
 * names a box file is refused by the release gate and by the webhook.
 */
export const CLOUDPRINTER_BOX_FILE_TYPE: CloudprinterItemFileType | null =
  'box';

/**
 * The page of the box file, by box option: Cloudprinter's own box template
 * for the option (read 8 Dec 2026). One sheet holds the lid, its four
 * sides, the folded edges and `bleed` mm of bleed on every side.
 */
export const CLOUDPRINTER_BOX_SHEETS_MM: Readonly<
  Record<string, {bleed: number; height: number; width: number}>
> = {
  puzzle_box_printed_373x273x56_mm: {bleed: 3, height: 421, width: 521},
};

/**
 * Tracked ground delivery. Cloudprinter serves a level it lacks for a
 * country with the next higher one, which can cost more (see
 * docs/llm-wiki/modules/fulfillment.md).
 */
export const PUZZLE_SHIPPING_LEVEL: CloudprinterShippingLevel = 'cp_ground';

/** The catalogue variant's providerAttributes keys sent as item options. */
export const CLOUDPRINTER_OPTION_KEYS = ['box', 'material'] as const;

/** A file Cloudprinter fetches: a full https URL or a path under CLOUDPRINTER_FILES_BASE. */
export type CloudprinterFileRef = {path: string; md5: string};

/**
 * A printed box's file. Cloudprinter prints nothing of its own on the box
 * (its written answer of 8 Dec 2026): the marketer's postal address and a
 * barcode of the order reference must be in our file. So the hosted file is
 * a TEMPLATE (`path`, `md5`), and `orderBlock` records the block of it that
 * takes each order's barcode (boxOrderFile.ts); the order line then names
 * the order's own file, served by the storefront. `mapped` writes it.
 */
export type CloudprinterBoxFileRef = CloudprinterFileRef & {
  orderBlock?: BoxOrderBlock;
};

/**
 * The box decision: its own file, or none needed. A printed box always
 * takes its own file (cloudprinterBoxNeedsFile), so "none-needed" is only
 * for a box option that is not printed.
 */
export type CloudprinterBoxDecision = CloudprinterBoxFileRef | 'none-needed';

export type CloudprinterMappingFields = {
  verified: boolean;
  /** Must equal the variant's providerSku. */
  cloudprinterProduct?: string;
  /** The puzzle sheet's print PDF. */
  printFile?: CloudprinterFileRef;
  /** Recorded explicitly; absent means "not decided" and refuses. */
  boxFile?: CloudprinterBoxDecision;
};

export type CloudprinterVariantFields = {
  sku: string;
  providerSku: string;
  providerAttributes?: Record<string, string>;
  mapping: CloudprinterMappingFields;
};

const MD5 = /^[0-9a-f]{32}$/;

/** A path relative to the files base, or a full https URL; never another scheme. */
function fileRefIssues(label: string, ref: unknown): string[] {
  if (!ref || typeof ref !== 'object') return [`no ${label}`];
  const {path, md5} = ref as Partial<CloudprinterFileRef>;
  const issues: string[] = [];
  const trimmed = typeof path === 'string' ? path.trim() : '';
  if (!trimmed) issues.push(`no ${label} path`);
  else if (
    /^[a-z][a-z0-9+.-]*:/i.test(trimmed) &&
    !/^https:\/\//i.test(trimmed)
  )
    issues.push(
      `${label} path must be an https URL or a path under CLOUDPRINTER_FILES_BASE`,
    );
  if (typeof md5 !== 'string' || !MD5.test(md5))
    issues.push(`${label} md5 must be 32 lower-case hex characters`);
  return issues;
}

/** The box sheet of this variant's box option, or null when none is known. */
export function cloudprinterBoxSheetMm(
  variant: Pick<CloudprinterVariantFields, 'providerAttributes'>,
) {
  return (
    CLOUDPRINTER_BOX_SHEETS_MM[variant.providerAttributes?.box?.trim() ?? ''] ??
    null
  );
}

/**
 * Whether this variant's box is printed, so that Cloudprinter refuses an
 * order line without a box file: an option with a known box sheet, or one
 * whose reference says "printed".
 */
export function cloudprinterBoxNeedsFile(
  variant: Pick<CloudprinterVariantFields, 'providerAttributes'>,
): boolean {
  return (
    cloudprinterBoxSheetMm(variant) !== null ||
    /(^|_)printed(_|$)/i.test(variant.providerAttributes?.box ?? '')
  );
}

/**
 * What stops this variant's mapping from producing a complete Cloudprinter
 * order line; empty when it can. `boxFileType` is for tests.
 */
export function cloudprinterMappingIssues(
  variant: CloudprinterVariantFields,
  {
    boxFileType = CLOUDPRINTER_BOX_FILE_TYPE,
  }: {boxFileType?: CloudprinterItemFileType | null} = {},
): string[] {
  const {mapping} = variant;
  const issues: string[] = [];
  if (!mapping?.verified) issues.push('mapping not verified');
  if (!variant.providerSku?.trim())
    issues.push('no Cloudprinter product reference');
  else if (mapping?.cloudprinterProduct !== variant.providerSku)
    issues.push(
      `mapping product ${mapping?.cloudprinterProduct ?? '(none)'} is not ${variant.providerSku}`,
    );
  for (const key of CLOUDPRINTER_OPTION_KEYS)
    if (!variant.providerAttributes?.[key]?.trim())
      issues.push(`no ${key} option (providerAttributes.${key})`);
  issues.push(...fileRefIssues('print file', mapping?.printFile));
  const box = mapping?.boxFile;
  if (box === undefined || box === null)
    issues.push('no box decision (boxFile)');
  else if (box === 'none-needed') {
    if (cloudprinterBoxNeedsFile(variant))
      issues.push(
        `the printed box (${variant.providerAttributes?.box}) needs its own box file, Cloudprinter refuses the order without one: boxFile must be {path, md5}`,
      );
  } else {
    if (typeof box !== 'object')
      issues.push('boxFile must be {path, md5} or "none-needed"');
    else {
      issues.push(...fileRefIssues('box file', box));
      // A printed box carries the order's barcode: its file is a template.
      if (cloudprinterBoxNeedsFile(variant))
        issues.push(...boxOrderBlockIssues(box.orderBlock));
      if (!boxFileType)
        issues.push(
          "the box file's API file type is unconfirmed (CLOUDPRINTER_BOX_FILE_TYPE is not set)",
        );
    }
  }
  return issues;
}

/** The item options of a variant, in the API's shape: one of each, count "1". */
export function cloudprinterOptions(
  variant: Pick<CloudprinterVariantFields, 'providerAttributes'>,
): CloudprinterOption[] {
  return CLOUDPRINTER_OPTION_KEYS.map((key) => ({
    type: variant.providerAttributes?.[key] ?? '',
    count: '1',
  }));
}
