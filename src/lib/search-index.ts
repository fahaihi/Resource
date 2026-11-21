/**
 * 站内搜索的索引数据。分成两个文件，先快后全：
 *   search-lite.json  标题、专题、标签、摘要（几十 KB，搜索框一打开就下载，立刻能搜标题）
 *   search.json       再加上正文纯文字（压缩后约 1.4 MB，随后在后台下载，下载完自动补上正文命中的结果）
 * 两个文件里文章的顺序一致，前端按位置把正文合并进去（components/Search.astro）。
 */
import { getPosts, getTopics, topicOf } from './content';
import { postUrl } from './url';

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

export async function searchIndex(withBody: boolean) {
  const topics = await getTopics();
  const posts = await getPosts();
  const items = posts.map((p) => {
    const topic = topics.find((t) => t.id === topicOf(p))?.data;
    return withBody
      ? { u: postUrl(p.id), b: plain(p.body ?? '') }
      : {
          u: postUrl(p.id),
          t: p.data.title,
          z: p.data.titleZh,
          p: topic?.title,
          pz: topic?.titleZh,
          g: p.data.tags.join(' '),
          s: p.data.summary,                       // 英文界面显示的摘要
          sz: p.data.summaryZh ?? p.data.summary,  // 中文界面显示的摘要
        };
  });
  return new Response(JSON.stringify(items), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
