/**
 * 星级评价：ratings/<专题>.json 里按文章存 0.5–5 的分数（站长在网页上点星星时由浏览器提交）。
 * 构建时读进来，列表和文章页直接显示；没评过的是 0。
 */
import fs from 'node:fs';
import path from 'node:path';

const cache = new Map<string, Record<string, number>>();
const load = (topic: string) => {
  if (!cache.has(topic)) {
    const file = path.join(process.cwd(), 'ratings', `${topic}.json`);
    let ratings: Record<string, number> = {};
    if (fs.existsSync(file)) {
      try { ratings = JSON.parse(fs.readFileSync(file, 'utf8')).ratings ?? {}; }
      catch (e) { throw new Error(`ratings/${topic}.json 不是合法的 JSON：${e}`); }
    }
    cache.set(topic, ratings);
  }
  return cache.get(topic)!;
};

/** id 是「专题/文章」。返回 0–5，步长 0.5。 */
export const ratingOf = (id: string) => {
  const [topic, slug] = id.split('/');
  const v = Number(load(topic)[slug]) || 0;
  return Math.min(5, Math.max(0, Math.round(v * 2) / 2));
};

/** 站长自己加的标签（同一个文件里的 tags 字段） */
export const myTagsOf = (id: string): string[] => {
  const [topic, slug] = id.split('/');
  if (!cache.has(topic)) ratingOf(id);
  const file = path.join(process.cwd(), 'ratings', `${topic}.json`);
  if (!tagCache.has(topic)) {
    let tags: Record<string, string[]> = {};
    if (fs.existsSync(file)) tags = JSON.parse(fs.readFileSync(file, 'utf8')).tags ?? {};
    tagCache.set(topic, tags);
  }
  return (tagCache.get(topic)![slug] ?? []).filter((t) => typeof t === 'string' && t.trim());
};
const tagCache = new Map<string, Record<string, string[]>>();
