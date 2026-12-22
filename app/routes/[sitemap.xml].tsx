import type {Route} from './+types/[sitemap.xml]';
import {getSitemap, getSitemapIndex} from '@shopify/hydrogen';
import {
  injectCustomSitemapEntry,
  removeEmptySitemapSections,
  SITEMAP_INDEX_TYPES,
  sitemapLink,
} from '~/lib/sitemap';

export async function loader({
  request,
  context: {storefront},
}: Route.LoaderArgs) {
  const shopifyIndex = await getSitemapIndex({
    storefront,
    request,
    types: [...SITEMAP_INDEX_TYPES],
  });

  const listed = await removeEmptySitemapSections(
    await shopifyIndex.text(),
    async (type, page) => {
      const section = await getSitemap({
        storefront,
        request,
        params: {type, page},
        locales: [],
        getLink: sitemapLink,
      });
      return section.text();
    },
  );

  const xml = injectCustomSitemapEntry(
    listed,
    new URL(request.url).origin,
  );

  const response = new Response(xml, {headers: shopifyIndex.headers});
  response.headers.set('Cache-Control', `max-age=${60 * 60 * 24}`);

  return response;
}
