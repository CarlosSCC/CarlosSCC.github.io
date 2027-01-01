import { getCollection } from 'astro:content';
import { SITE } from '../consts';
import { escapeXml } from '../utils/xml';

export async function GET() {
  const posts = await getCollection('writing');
  const paths = [
    '/',
    '/experience/',
    '/writing/',
    ...posts.map((post) => `/writing/${post.id}/`),
  ];
  const urls = paths
    .map((path) => `  <url><loc>${escapeXml(new URL(path, SITE.url).href)}</loc></url>`)
    .join('\n');

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
    {
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
      },
    },
  );
}
