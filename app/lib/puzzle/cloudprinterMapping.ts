/**
 * What a Cloudprinter order line needs from a catalogue variant, checked in
 * one place. The release gate (variantMappingCurrent in
 * app/lib/artProductCatalog.ts) and the orders/paid order builder
 * (app/lib/puzzle/fulfilment.ts) both ask cloudprinterMappingIssues, so a
 * puzzle can never be released while a paid order for it would be refused.
 *
 * Leaf module (type imports only), so the catalogue can import it without a
 * cycle.
 */
import type {
  CloudprinterItemFileType,
  CloudprinterOption,
  CloudprinterShippingLevel,
} from '../cloudprinter.server.ts';

/**
 * UNCONFIRMED: the API file type (`items[].files[].type`) of a printed box
 * file. The API documents `product`, `cover` and `book`; which one a puzzle
 * box takes (and whether the box needs its own file at all) is not known
 * until the box template is read and Cloudprinter confirms it. While this is
 * null, a mapping that names a box file is refused by the release gate and
 * by the webhook. Set it only from Cloudprinter's written answer.
 */
export const CLOUDPRINTER_BOX_FILE_TYPE: CloudprinterItemFileType | null = null;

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

/** The box decision: its own file, or none needed (the option covers it). */
export type CloudprinterBoxDecision = CloudprinterFileRef | 'none-needed';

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
  else if (box !== 'none-needed') {
    if (typeof box !== 'object')
      issues.push('boxFile must be {path, md5} or "none-needed"');
    else {
      issues.push(...fileRefIssues('box file', box));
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
