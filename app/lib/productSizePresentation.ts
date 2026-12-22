export type PrintSizeKey = '8x10' | '16x20' | '20x24';

export type GalleryImage = {
  altText?: string | null;
  url: string;
};

export const PRINT_SIZE_SPECS = Object.freeze({
  '8x10': Object.freeze({
    centimeters: '20.3 × 25.4 cm',
    heightInches: 10,
    key: '8x10' as const,
    label: '8 × 10 in',
    widthInches: 8,
  }),
  '16x20': Object.freeze({
    centimeters: '40.6 × 50.8 cm',
    heightInches: 20,
    key: '16x20' as const,
    label: '16 × 20 in',
    widthInches: 16,
  }),
  '20x24': Object.freeze({
    centimeters: '50.8 × 61 cm',
    heightInches: 24,
    key: '20x24' as const,
    label: '20 × 24 in',
    widthInches: 20,
  }),
});

export function selectedPrintSize(
  selectedOptions: Array<{name: string; value: string}> = [],
) {
  const value = selectedOptions.find(
    (option) => option.name.toLowerCase() === 'size',
  )?.value;
  if (/20\s*[×x]\s*24/i.test(value ?? '')) {
    return PRINT_SIZE_SPECS['20x24'];
  }
  if (/16\s*[×x]\s*20/i.test(value ?? '')) {
    return PRINT_SIZE_SPECS['16x20'];
  }
  return PRINT_SIZE_SPECS['8x10'];
}

function roomMockupSize(image: GalleryImage): PrintSizeKey | null {
  const identity = `${image.url} ${image.altText ?? ''}`.toLowerCase();
  const isRoomMockup =
    identity.includes('-room-') ||
    (identity.includes('unframed') &&
      (identity.includes('sage wall') || identity.includes('sage green wall')));

  if (!isRoomMockup) return null;
  if (/20(?:x|\s*(?:by|×)\s*)24/.test(identity)) return '20x24';
  if (/16(?:x|\s*(?:by|×)\s*)20/.test(identity)) return '16x20';
  return '8x10';
}

export function filterGalleryImagesForSize(
  images: GalleryImage[],
  size: PrintSizeKey,
  isArtPrint: boolean,
) {
  if (!isArtPrint) return images;
  return images.filter((image) => {
    const mockupSize = roomMockupSize(image);
    return mockupSize === null || mockupSize === size;
  });
}

/**
 * The scale diagram's print, drawn the way it hangs: a landscape print (the
 * museum landscapes) keeps its size name, "8 × 10 in", but is wider than
 * tall.
 */
export function printScaleGeometry(
  size: PrintSizeKey,
  orientation: 'landscape' | 'portrait' = 'portrait',
) {
  const spec = PRINT_SIZE_SPECS[size];
  const unitsPerInch = 3.5;
  const landscape = orientation === 'landscape';
  const widthInches = landscape ? spec.heightInches : spec.widthInches;
  const heightInches = landscape ? spec.widthInches : spec.heightInches;
  return {
    ...spec,
    height: heightInches * unitsPerInch,
    heightInches,
    orientation,
    width: widthInches * unitsPerInch,
    widthInches,
  };
}

/**
 * Describe only the sizes this product sells, including single-size prints.
 * Sizes staged in Shopify but not yet released (tracked at zero, DENY) are
 * left out; a fully sold-out product still names its sizes.
 */
export function printSizeAvailabilityCopy(
  variants: Array<{
    availableForSale: boolean;
    outOfReach?: boolean;
    selectedOptions: Array<{name: string; value: string}>;
  }> = [],
) {
  const buyable = variants.filter((variant) => variant.availableForSale);
  // Nothing ships to this buyer: name the sizes on sale elsewhere.
  const available = buyable.length
    ? buyable
    : variants.filter((variant) => variant.outOfReach);
  const labels = [
    ...new Set(
      (available.length ? available : variants)
        .map((variant) =>
          variant.selectedOptions
            .find((option) => option.name.trim().toLowerCase() === 'size')
            ?.value.trim(),
        )
        .filter(Boolean),
    ),
  ];
  if (!labels.length) return '';
  return labels.length === 1
    ? `Available in ${labels[0]}.`
    : `Choose ${labels.join(', ')}.`;
}
