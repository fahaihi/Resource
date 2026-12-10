/**
 * 界面文案（中英）。页面里所有固定文字都在这里，改措辞不用翻组件。
 * 用法：<T {...ui.archive} />
 */
export const ui = {
  homepage: { en: 'Homepage', zh: '主页' },
  contact: { en: "Contact me", zh: "联系我" },
  archive: { en: 'All posts', zh: '全部文章' },
  visitors: { en: 'Visitor map', zh: '访客地图' },
  visitorsEmpty: { en: 'No data yet.', zh: '暂无数据。' },
  visitorsNote: { en: 'Country/region level only; no IP addresses are stored. Counts cover huisun.top as a whole and refresh once a day.', zh: '只统计到国家/地区，不保存 IP。数字是 huisun.top 全站的访问量，每天更新一次。' },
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
  search: { en: 'Search', zh: '搜索' },
  searchHint: { en: 'Search titles and full text', zh: '搜索标题和全文' },
  recent: { en: 'Recently updated', zh: '最近更新' },
  menu: { en: 'Menu', zh: '菜单' },
  backToTop: { en: 'Back to top', zh: '回到顶部' },
  groupBy: { en: 'Group by', zh: '分组' },
  seriesOrder: { en: 'Series order', zh: '系列顺序' },
  byCategory: { en: 'Category', zh: '分类' },
  byYear: { en: 'Year', zh: '年份' },
  otherGroup: { en: 'Overview & other', zh: '总览及其他' },
  noPosts: { en: 'Nothing here yet.', zh: '暂无内容。' },
  paper: { en: 'Paper', zh: '论文' },
  code: { en: 'Code', zh: '代码' },
  download: { en: 'Download PDF', zh: '下载 PDF' },
  sideBySide: { en: 'Read with PDF', zh: '对照原文' },
  openPdf: { en: 'Open in new tab', zh: '新标签页打开' },
  close: { en: 'Close', zh: '关闭' },
  resize: { en: 'Drag to resize', zh: '拖动调整宽度' },
  notFound: { en: 'Page not found', zh: '页面不存在' },
  backHome: { en: 'Back to home', zh: '返回首页' },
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
