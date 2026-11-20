/**
 * 内容结构定义。content/ 下每个文件夹是一个专题（首页的一张卡片）：
 *
 *   content/<专题>/topic.md   专题卡片的信息
 *   content/<专题>/<文章>.md  该专题下的文章
 *
 * 字段写错或漏写，构建时会在这里报错并指出是哪个文件。
 */
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { site } from './site.config';

const sectionIds = site.sections.map((s) => s.id) as [string, ...string[]];

export const postTypes = ['survey', 'report', 'paper', 'blog', 'slides', 'poster'] as const;

const topics = defineCollection({
  loader: glob({
    base: './content',
    pattern: '*/topic.md',
    generateId: ({ entry }) => entry.split('/')[0],
  }),
  schema: z.object({
    title: z.string(),
    titleZh: z.string().optional(),
    description: z.string(),
    descriptionZh: z.string().optional(),
    /** 归到首页哪一栏，取值见 site.config.ts 的 sections */
    section: z.enum(sectionIds).default(sectionIds[0]),
    /** 卡片左上角的短标记，如 "RSI" */
    mark: z.string().optional(),
    /** 首页卡片排序，数字小的在前 */
    order: z.number().default(100),
    /** planned = 只显示"即将推出"卡片，不可点击 */
    status: z.enum(['active', 'planned']).default('active'),
  }),
});

const posts = defineCollection({
  loader: glob({
    base: './content',
    pattern: ['*/*.md', '!*/topic.md'],
    generateId: ({ entry }) => entry.replace(/\.md$/, ''),
  }),
  schema: z.object({
    title: z.string(),
    titleZh: z.string().optional(),
    summary: z.string().optional(),
    summaryZh: z.string().optional(),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    type: z.enum(postTypes).default('blog'),
    /** 正文语言 */
    lang: z.enum(['zh', 'en']).default('zh'),
    tags: z.array(z.string()).default([]),
    /** 专题内排序（系列第几篇）；不填则按日期 */
    order: z.number().optional(),
    /** true = 草稿，不会发布到线上 */
    draft: z.boolean().default(false),
    /** 论文/技术报告解读可填，页面顶部显示原文信息 */
    paper: z
      .object({
        title: z.string(),
        authors: z.string().optional(),
        venue: z.string().optional(),
        url: z.string().url().optional(),
        /** 原文 PDF 地址，用于右侧对照阅读；arXiv 论文不用填 */
        pdf: z.string().url().optional(),
        code: z.string().url().optional(),
      })
      .optional(),
    /** 幻灯片/海报：PDF 放在 public/files/ 下，这里填相对路径，如 "rsi/talk.pdf" */
    pdf: z.string().optional(),
  }),
});

export const collections = { topics, posts };
