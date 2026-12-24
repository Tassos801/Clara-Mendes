import type {Route} from './+types/api.sky-print.$token[.pdf]';
import {loadSkyCatalog, type SkyCatalog} from '~/lib/sky/catalog';
import {
  fontsUnavailableResponse,
  loadSkyFontsOrNull,
} from '~/lib/sky/fonts.server';
import {composePainting} from '~/lib/sky/paint/composition';
import {renderPaintingPdf} from '~/lib/sky/paint/pdf.server';
import {isPainted, type ChartParams} from '~/lib/sky/params';
import {renderSkyPdf, type SkyFonts} from '~/lib/sky/pdf.server';
import type {SkySizeKey} from '~/lib/sky/products';
import {computeSky} from '~/lib/sky/scene';
import {decodeSkyToken} from '~/lib/sky/sign.server';
import {platePath, SKY_THEMES} from '~/lib/sky/themes';

// Per-isolate cache: plates are static public assets (fonts: fonts.server).
// Resolved bytes only, never an in-flight promise: on Oxygen/workerd a
// request must not await a promise created by another request (see
// adminToken.server.ts), so each request without a cached plate fetches it.
const plateCache = new Map<string, Uint8Array>();

async function fetchBytes(url: URL) {
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`${url.pathname} → ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

async function loadPlate(base: URL, path: string) {
  const cached = plateCache.get(path);
  if (cached) return cached;
  try {
    const plate = await fetchBytes(new URL(path, base));
    plateCache.set(path, plate);
    return plate;
  } catch (error: unknown) {
    console.error('sky-print: plate unavailable', error);
    return null;
  }
}

/**
 * Print-ready PDF for a signed parameter token. Prodigi fetches this URL
 * (up to 10 attempts) after the order is created. `?size=` selects the
 * sheet; defaults to 8x10.
 */
export async function loader({params, request, context}: Route.LoaderArgs) {
  const secret = context.env.SKY_SIGNING_SECRET;
  if (!secret) return new Response('Not configured', {status: 500});

  const decoded = await decodeSkyToken(params.token, secret);
  if (!decoded.ok) return new Response('Not found', {status: 404});

  const url = new URL(request.url);
  const size: SkySizeKey =
    url.searchParams.get('size') === '20x24' ? '20x24' : '8x10';
  const {params: sky} = decoded;
  const [catalog, fonts] = await Promise.all([
    loadSkyCatalog(),
    loadSkyFontsOrNull(url, 'sky-print'),
  ]);
  if (!fonts) return fontsUnavailableResponse();
  const createdAt = new Date(`${sky.date}T00:00:00Z`);
  const pdf = isPainted(sky)
    ? await renderPaintingPdf({
        painting: composePainting({params: sky, size, catalog}),
        size,
        fonts,
        createdAt,
      })
    : await renderChart({params: sky, size, catalog, fonts, createdAt, url});
  if (pdf instanceof Response) return pdf;

  return new Response(new Blob([pdf as BlobPart], {type: 'application/pdf'}), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="your-sky-${size}.pdf"`,
      'Cache-Control': 'private, max-age=86400',
      'X-Robots-Tag': 'noindex',
    },
  });
}

/** Round star charts are no longer sold; orders made for one still print. */
async function renderChart({
  params,
  size,
  catalog,
  fonts,
  createdAt,
  url,
}: {
  params: ChartParams;
  size: SkySizeKey;
  catalog: SkyCatalog;
  fonts: SkyFonts;
  createdAt: Date;
  url: URL;
}) {
  const theme = SKY_THEMES[params.theme];
  const plate = await loadPlate(url, platePath(theme.id, size));
  // Every theme ships a plate, so a missing one is a transient fetch
  // failure. Answer 503 so Prodigi retries rather than printing a paid order
  // on a flat background that the customer never saw in the preview.
  if (!plate)
    return new Response('Plate temporarily unavailable', {
      status: 503,
      headers: {'Retry-After': '60'},
    });
  const scene = computeSky({params, size, catalog});
  return renderSkyPdf({scene, theme, fonts, plate, createdAt});
}
