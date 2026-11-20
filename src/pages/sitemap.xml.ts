/** 站点地图：/Resource/sitemap.xml，列出首页、专题页、全部文章页和每篇文章，供搜索引擎收录。 */
import type { APIContext } from 'astro';
import { getPosts, getTopics, lastTouched } from '../lib/content';
import { url, topicUrl, postUrl, fmtDate } from '../lib/url';

export async function GET(context: APIContext) {
  const abs = (path: string) => new URL(path, context.site).href;
  const topics = (await getTopics()).filter((t) => t.data.status === 'active');
  const posts = await getPosts();
  const newest = posts.map(lastTouched).sort((a, b) => b.valueOf() - a.valueOf())[0];
  const entries: { loc: string; lastmod?: Date }[] = [
    { loc: url('/'), lastmod: newest },
    { loc: url('archive/'), lastmod: newest },
    ...topics.map((t) => ({ loc: topicUrl(t.id) })),
    ...posts.map((p) => ({ loc: postUrl(p.id), lastmod: lastTouched(p) })),
  ];
  const body =
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    entries.map((e) => `  <url><loc>${abs(e.loc)}</loc>${e.lastmod ? `<lastmod>${fmtDate(e.lastmod)}</lastmod>` : ''}</url>`).join('\n') +
    '\n</urlset>\n';
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
