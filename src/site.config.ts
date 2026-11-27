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
  /** 首页顶部的提示条（带警告标记）。留空字符串则不显示。 */
  notice: {
    en: "These are technical reports, paper notes and other resources I have collected and organized myself. For convenience, most of the write-ups were produced by an LLM pipeline. For reference only. Most notes are written in Chinese. If you are interested in any of these series (we share the same topics), please contact me and I will send you the latest updates.",
    zh: "这是我自己收集整理的一些技术报告、论文解读和其他资源。为了方便，多数为大模型流水线解读。仅供参考。如果对任何系列感兴趣（我们有相同的 topic），请联系我，我将给出最新更新。",
  },
  /** 提示条末尾"联系我"链接指向的地址（与主页上的邮箱一致）。留空则不显示链接。 */
  contact: "mailto:AspoSweet@gmail.com",
  /** 页脚的版权说明，后面会自动跟一个"联系我"链接（指向上面的 contact）。留空字符串则不显示。 */
  credits: {
    en: 'Figures reproduced from papers belong to their authors, and logos belong to their respective owners; they are used here for commentary only. Removal requests:',
    zh: '文中引用的论文图片版权归原作者所有，各公司标志归其所有者所有，仅用于解读说明。如需撤下：',
  },
  author: { en: 'Sun Hui', zh: '孙辉' },
  /**
   * 首页的并列栏目，按这里的顺序从上到下显示，顶栏也会自动出现对应入口。
   * 每个专题在自己的 topic.md 里用 section: <id> 指定归到哪一栏。
   * 新增栏目：在这里加一行即可。
   */
  sections: [
    { id: 'reports', title: { en: 'Industry Tech Reports', zh: '大厂技术报告' } },
    { id: 'papers', title: { en: 'Paper Notes', zh: '论文解读' } },
  ],

  /**
   * 文章页右侧的原文 PDF 对照栏，读者第一次打开文章时是否默认展开。
   * false = 默认收起，屏幕右边缘留一个"对照原文"按钮；读者自己开关后以读者的选择为准。
   */
  pdfSplitDefault: false,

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
    repoId: 'R_kgDOV9pdsg',
    category: 'Announcements',
    categoryId: 'DIC_kwDOV9pdss4DMEcV',
  },

  /**
   * 访问统计：GoatCounter（https://www.goatcounter.com）
   * code 是注册时选的子域名，例如注册了 huisun.goatcounter.com 就填 'huisun'。
   * 为空时不加载统计脚本。
   * showViews 需要在 GoatCounter 后台 Settings 里勾选
   * "Allow adding visitor counts on your website" 才会显示数字。
   */
  goatcounter: {
    code: 'huisun',
    showViews: true,
  },
} as const;
