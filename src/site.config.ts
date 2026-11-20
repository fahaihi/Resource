/**
 * 站点总配置 —— 改站点信息、留言、统计都只动这一个文件。
 */
export const site = {
  /** 站点名（中英） */
  title: { en: 'Resources', zh: '资源' },
  tagline: {
    en: 'Surveys, tech-report walkthroughs, paper notes, blog posts and slides — shared openly.',
    zh: '调研、技术报告系列解读、论文解读、博客与幻灯片，全部公开分享。',
  },
  author: { en: 'Sun Hui', zh: '孙辉' },
  /** 个人主页地址，顶栏"主页"链接指向这里 */
  homepage: 'https://huisun.top/',
  /** 本仓库地址，用于页脚链接 */
  repo: 'https://github.com/fahaihi/Resource',

  /**
   * 留言：giscus（https://giscus.app）
   * 在 giscus.app 填入仓库后会生成 repoId 和 categoryId，填到下面即可启用。
   * repoId 为空时页面不显示留言区。
   */
  giscus: {
    repo: 'fahaihi/Resource',
    repoId: '',
    category: 'Announcements',
    categoryId: '',
  },

  /**
   * 访问统计：GoatCounter（https://www.goatcounter.com）
   * code 是注册时选的子域名，例如注册了 huisun.goatcounter.com 就填 'huisun'。
   * 为空时不加载统计脚本。
   * showViews 需要在 GoatCounter 后台 Settings 里勾选
   * "Allow adding visitor counts on your website" 才会显示数字。
   */
  goatcounter: {
    code: '',
    showViews: true,
  },
} as const;
