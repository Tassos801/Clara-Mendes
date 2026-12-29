/**
 * Opens a museum original. Sharp refuses images over 268 megapixels by
 * default, as a guard against decompression bombs; the originals are files
 * the pipeline fetched from the museum and checks by sha256, and some are
 * larger (Getty 2026.10 is 15654 × 20434 px). The limit here is the one
 * scripts/prepare-print-assets.py sets for the same files.
 */
import sharp from 'sharp';

export const MAX_ORIGINAL_PIXELS = 400_000_000;

export function openOriginal(file) {
  return sharp(file, {limitInputPixels: MAX_ORIGINAL_PIXELS});
}
