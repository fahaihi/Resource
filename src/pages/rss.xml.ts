/** RSS 订阅源：/Resource/rss.xml */
import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { site } from '../site.config';
import { getPosts } from '../lib/content';
import { postUrl } from '../lib/url';

export async function GET(context: APIContext) {
  const posts = await getPosts();
  return rss({
    title: `${site.title.en} · ${site.author.en}`,
    description: site.tagline.en,
    site: context.site!,
    items: posts.map((p) => ({
      title: p.data.titleZh && p.data.lang === 'zh' ? p.data.titleZh : p.data.title,
      description: (p.data.lang === 'zh' ? p.data.summaryZh : undefined) ?? p.data.summary,
      pubDate: p.data.date,
      link: postUrl(p.id),
    })),
  });
}
