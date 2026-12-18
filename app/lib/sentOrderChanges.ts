/**
 * A lab keeps an order as it was first sent. Prodigi answers a repeat of an
 * idempotency key with "already exists" and the first order; Cloudprinter
 * is asked for the order reference first and nothing is placed twice. So
 * when Shopify delivers `orders/paid` again for an order that was edited in
 * between (an item added and paid for later, an address corrected), the
 * change never reaches the lab.
 *
 * These helpers say what the lab's copy lacks, so the webhook can write a
 * NEEDS ATTENTION line instead of an ordinary one. Line ids and field names
 * only: never a name, a street or a postal code. A part the lab's answer
 * does not carry is not compared: no answer, no claim.
 */

/** One line as a lab knows it: our reference (`line:<id>` or `line-<id>`) and its count. */
export type SentLine = {reference: string; count: number | null};

const OUR_REFERENCE = /^line[:-](.+)$/;

const lineId = (reference: string) =>
  reference.match(OUR_REFERENCE)?.[1] ?? reference;

function named(references: string[]) {
  const ids = references.map(lineId);
  return ids.length === 1 ? `line ${ids[0]}` : `lines ${ids.join(', ')}`;
}

/**
 * How the lines of the order as it is now differ from the lines the lab
 * holds. Empty when they match, and when the lab's copy names none of our
 * line references (nothing to compare with).
 */
export function lineChanges(now: SentLine[], held: SentLine[]): string[] {
  const heldCounts = new Map<string, number | null>();
  for (const line of held) {
    if (!OUR_REFERENCE.test(line.reference)) continue;
    const before = heldCounts.get(line.reference);
    heldCounts.set(
      line.reference,
      before === undefined
        ? line.count
        : before === null || line.count === null
          ? null
          : before + line.count,
    );
  }
  if (heldCounts.size === 0) return [];

  const nowCounts = new Map(now.map((line) => [line.reference, line.count]));
  const missing = [...nowCounts.keys()].filter((ref) => !heldCounts.has(ref));
  const gone = [...heldCounts.keys()].filter((ref) => !nowCounts.has(ref));
  const recounted = [...nowCounts]
    .filter(([ref, count]) => {
      const heldCount = heldCounts.get(ref);
      return (
        typeof heldCount === 'number' &&
        typeof count === 'number' &&
        heldCount !== count
      );
    })
    .map(([ref]) => ref);

  const changes: string[] = [];
  if (missing.length > 0) {
    changes.push(
      `${named(missing)} ${missing.length === 1 ? 'is' : 'are'} not in the lab's order`,
    );
  }
  if (gone.length > 0) {
    changes.push(
      `${named(gone)} ${gone.length === 1 ? 'is' : 'are'} in the lab's order but no longer in the Shopify order`,
    );
  }
  if (recounted.length > 0) {
    changes.push(
      `${named(recounted)} ${recounted.length === 1 ? 'has' : 'have'} another quantity in the lab's order`,
    );
  }
  return changes;
}

/** Prodigi's address fields and the words the log line uses for them. */
const ADDRESS_FIELDS = [
  ['line1', 'street'],
  ['line2', 'second address line'],
  ['townOrCity', 'city'],
  ['stateOrCounty', 'state or county'],
  ['postalOrZipCode', 'postal code'],
  ['countryCode', 'country'],
] as const;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** Blank, null and missing are one value; case and spacing do not count. */
function comparable(value: unknown, {noSpaces = false} = {}) {
  const text =
    typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  const tidy = text.trim().replace(/\s+/g, noSpaces ? '' : ' ');
  return tidy.toLowerCase();
}

/**
 * Which parts of the recipient differ between the order as it is now and
 * the lab's copy, by field name only. Empty when they match or when the
 * lab's answer carries no recipient.
 */
export function recipientChanges(
  now: {name: string; address: Record<string, unknown>},
  held: unknown,
): string[] {
  if (!isRecord(held)) return [];
  const changed: string[] = [];
  if ('name' in held && comparable(held.name) !== comparable(now.name)) {
    changed.push('name');
  }
  const address = held.address;
  if (isRecord(address)) {
    for (const [field, label] of ADDRESS_FIELDS) {
      if (!(field in address)) continue;
      const noSpaces = field === 'postalOrZipCode';
      if (
        comparable(address[field], {noSpaces}) !==
        comparable(now.address[field], {noSpaces})
      ) {
        changed.push(label);
      }
    }
  }
  return changed.length > 0
    ? [`the recipient differs from the lab's order (${changed.join(', ')})`]
    : [];
}
