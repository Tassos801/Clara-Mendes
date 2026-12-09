import type {Route} from './+types/api.puzzle-box.$sku.$file';
import {puzzleBoxFileResponse} from '~/lib/puzzle/boxOrderRoute.server';

/**
 * The box file of one puzzle order, `/api/puzzle-box/<SKU>/<reference>.pdf`:
 * the hosted box template with the barcode of the order reference in it.
 * Cloudprinter fetches this URL after it accepts the order. See
 * app/lib/puzzle/boxOrderRoute.server.ts.
 */
export async function loader({params, context}: Route.LoaderArgs) {
  return puzzleBoxFileResponse(
    {sku: params.sku, file: params.file},
    {env: context.env},
  );
}
