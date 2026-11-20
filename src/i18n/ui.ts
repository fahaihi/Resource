/**
 * 界面文案（中英）。页面里所有固定文字都在这里，改措辞不用翻组件。
 * 用法：<T {...ui.latest} />
 */
export const ui = {
  homepage: { en: 'Homepage', zh: '主页' },
  topics: { en: 'Topics', zh: '专题' },
  archive: { en: 'All posts', zh: '全部文章' },
  latest: { en: 'Latest', zh: '最新' },
  langButton: { en: '中文', zh: 'EN' },
  comingSoon: { en: 'Coming soon', zh: '即将推出' },
  post: { en: 'post', zh: '篇' },
  posts: { en: 'posts', zh: '篇' },
  updated: { en: 'Updated', zh: '更新于' },
  published: { en: 'Published', zh: '发布于' },
  views: { en: 'views', zh: '次阅读' },
  totalViews: { en: 'Total visits', zh: '总访问量' },
  onThisPage: { en: 'On this page', zh: '本页目录' },
  prev: { en: 'Previous', zh: '上一篇' },
  next: { en: 'Next', zh: '下一篇' },
  comments: { en: 'Discussion', zh: '留言讨论' },
  all: { en: 'All', zh: '全部' },
  noPosts: { en: 'Nothing here yet.', zh: '暂无内容。' },
  paper: { en: 'Paper', zh: '论文' },
  code: { en: 'Code', zh: '代码' },
  download: { en: 'Download PDF', zh: '下载 PDF' },
  notFound: { en: 'Page not found', zh: '页面不存在' },
  backHome: { en: 'Back to all topics', zh: '返回专题列表' },
  source: { en: 'Source', zh: '源码' },
} as const;

/** 文章类型及其显示名。新增类型：这里加一行，再到 content.config.ts 的 postTypes 加同名项。 */
export const typeLabels = {
  survey: { en: 'Survey', zh: '调研' },
  report: { en: 'Tech report', zh: '技术报告解读' },
  paper: { en: 'Paper notes', zh: '论文解读' },
  blog: { en: 'Blog', zh: '博客' },
  slides: { en: 'Slides', zh: '幻灯片' },
  poster: { en: 'Poster', zh: '海报' },
} as const;

export type PostType = keyof typeof typeLabels;
