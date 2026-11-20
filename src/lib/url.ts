/** 站点部署在 /Resource/ 子路径下，所有站内链接都经过这里拼接。 */
const base = import.meta.env.BASE_URL.replace(/\/$/, '');

export const url = (path = '/') => `${base}/${path.replace(/^\//, '')}`;
export const sectionUrl = (sectionId: string) => url(`#${sectionId}`);
export const topicUrl = (topicId: string) => url(`${topicId}/`);
export const postUrl = (postId: string) => url(`${postId}/`);
export const fileUrl = (path: string) => url(`files/${path.replace(/^\//, '')}`);

export const fmtDate = (d: Date) => d.toISOString().slice(0, 10);
