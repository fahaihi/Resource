/**
 * 站内搜索用的索引：/Resource/search.json。
 * 每篇文章一条，正文去掉 Markdown 标记后保留纯文字。搜索框第一次打开时才下载（components/Search.astro）。
 */
import type { APIContext } from 'astro';
import { getPosts, getTopics, topicOf } from '../lib/content';
import { postUrl } from '../lib/url';

const plain = (md: string) =>
  md
    .replace(/```[\s\S]*?```/g, ' ')            // 代码块、mermaid 图
    .replace(/\$\$[\s\S]*?\$\$/g, ' ')          // 独立公式
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')      // 图片
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')    // 链接只留文字
    .replace(/<[^>]+>/g, ' ')
    .replace(/^>\s*\[![a-zA-Z]+\][+-]?/gm, ' ') // 提示框标记
    .replace(/^[>#\s|:-]+/gm, ' ')              // 引用、标题、表格分隔行
    .replace(/[*_`|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export async function GET(_: APIContext) {
  const topics = await getTopics();
  const posts = await getPosts();
  const items = posts.map((p) => {
    const topic = topics.find((t) => t.id === topicOf(p))?.data;
    return {
      u: postUrl(p.id),
      t: p.data.title,
      z: p.data.titleZh,
      p: topic?.title,
      pz: topic?.titleZh,
      g: p.data.tags.join(' '),
      s: p.data.summaryZh ?? p.data.summary,
      b: plain(p.body ?? ''),
    };
  });
  return new Response(JSON.stringify(items), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
