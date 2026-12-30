import { getCollection } from 'astro:content';

// Pages with a fixed URL. Add new ones here; posts and projects are automatic.
const staticPaths = ['/', '/about/', '/blog/', '/projects/', '/resources/', '/timeline/'];

export async function GET(context: { site?: URL }) {
  const posts = await getCollection('blog', ({ data }) => !data.draft);
  const projects = await getCollection('projects', ({ data }) => !data.draft);

  const site = context.site ?? new URL('https://p2026.xyz');

  const paths = [
    ...staticPaths,
    ...posts.map((post) => `/blog/${post.id}/`).sort(),
    ...projects.map((project) => `/projects/${project.id}/`).sort(),
  ];

  const urls = paths
    .map((path) => `  <url><loc>${new URL(path, site).toString()}</loc></url>`)
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
}
