/** 读取专题与文章的统一入口。页面只调这里的函数，不直接碰集合。 */
import { getCollection, type CollectionEntry } from 'astro:content';
import { site } from '../site.config';

export type Topic = CollectionEntry<'topics'>;
export type Post = CollectionEntry<'posts'>;

/** 文章所属专题 = 所在文件夹名 */
export const topicOf = (post: Post) => post.id.split('/')[0];
export const slugOf = (post: Post) => post.id.split('/').slice(1).join('/');

export const lastTouched = (post: Post) => post.data.updated ?? post.data.date;

/** 专题所属栏目（site.config.ts 的 sections 之一） */
export const sectionOf = (topic: Topic) => site.sections.find((s) => s.id === topic.data.section) ?? site.sections[0];

export async function getTopics(): Promise<Topic[]> {
  const topics = await getCollection('topics');
  return topics.sort((a, b) => a.data.order - b.data.order || a.id.localeCompare(b.id));
}

/** 所有已发布文章，新的在前。本地预览时草稿也会显示。 */
export async function getPosts(): Promise<Post[]> {
  const posts = await getCollection('posts', ({ data }) => import.meta.env.DEV || !data.draft);
  return posts.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

/** 某专题下的文章：有 order 的按 order 升序排前面（系列顺序），其余按日期新到旧。 */
export async function getTopicPosts(topicId: string): Promise<Post[]> {
  const posts = (await getPosts()).filter((p) => topicOf(p) === topicId);
  return posts.sort((a, b) => {
    const ao = a.data.order, bo = b.data.order;
    if (ao !== undefined && bo !== undefined) return ao - bo;
    if (ao !== undefined) return -1;
    if (bo !== undefined) return 1;
    return b.data.date.valueOf() - a.data.date.valueOf();
  });
}
