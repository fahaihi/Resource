/** 站点部署在 /Resource/ 子路径下，所有站内链接都经过这里拼接。 */
const base = import.meta.env.BASE_URL.replace(/\/$/, '');

export const url = (path = '/') => `${base}/${path.replace(/^\//, '')}`;
export const sectionUrl = (sectionId: string) => url(`#${sectionId}`);
export const topicUrl = (topicId: string) => url(`${topicId}/`);
export const postUrl = (postId: string) => url(`${postId}/`);
export const fileUrl = (path: string) => url(`files/${path.replace(/^\//, '')}`);

export const fmtDate = (d: Date) => d.toISOString().slice(0, 10);

/**
 * 原文 PDF 的可内嵌地址（文章页右侧的对照阅读用）。
 * arXiv 的摘要页会换成 PDF 地址；GitHub 仓库里的 PDF 换成 jsDelivr 的镜像地址（GitHub 自己禁止内嵌）；
 * 其他站点多数禁止被内嵌，只放行下面列出的。
 * 想手动指定就在文章 frontmatter 的 paper.pdf 里填 PDF 地址。
 */
const EMBEDDABLE_PDF_HOSTS = ['storage.googleapis.com'];
export const paperPdfUrl = (paper?: { url?: string; pdf?: string }) => {
  if (paper?.pdf) return paper.pdf;
  const u = paper?.url;
  if (!u) return undefined;
  const arxiv = u.match(/^https?:\/\/arxiv\.org\/(?:abs|pdf)\/([^?#]+?)(?:\.pdf)?$/);
  if (arxiv) return `https://arxiv.org/pdf/${arxiv[1]}`;
  const gh = u.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+\.pdf)$/i);
  if (gh) return `https://cdn.jsdelivr.net/gh/${gh[1]}/${gh[2]}@${gh[3]}/${gh[4]}`;
  if (/\.pdf$/i.test(u) && EMBEDDABLE_PDF_HOSTS.includes(new URL(u).hostname)) return u;
  return undefined;
};
