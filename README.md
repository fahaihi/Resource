# Resource

公开资源站：调研、技术报告系列解读、论文解读、博客、幻灯片与海报。

- 线上地址：<https://huisun.top/Resource/>
- 界面默认英文，可切换中文（与主页 huisun.top 共用语言偏好）
- push 到 `main` 后由 GitHub Actions 自动构建发布

## 目录结构

```
content/                 ← 所有内容都在这里，日常只动这个目录
  rsi/                   ← 一个文件夹 = 一个专题 = 首页一张卡片
    topic.md             ← 卡片信息（标题、简介、排序）
    logo.png             ← 卡片顶部的标志（可选）
    survey-2026-11.md    ← 该专题下的一篇文章
public/files/            ← 幻灯片、海报等 PDF 附件
scripts/import-notes.mjs ← 从 Obsidian 导入精读合集
src/
  site.config.ts         ← 站点配置：留言、统计、主页地址、首页提示、页脚版权说明
  content.config.ts      ← 内容字段定义（frontmatter 能写哪些字段）
  i18n/ui.ts             ← 界面文案（中英）和文章类型名称
  styles/tokens.css      ← 配色、字体
  styles/global.css      ← 通用样式（顶栏、卡片、列表）
  styles/post.css        ← 文章页样式
  components/            ← 页面部件，一个文件一个部件
  layouts/Base.astro     ← 所有页面共用的外壳
  pages/                 ← 页面：首页、专题页、文章页、全部文章、RSS
  lib/                   ← 读取内容、拼接链接等工具函数
astro.config.mjs         ← 构建配置（发布地址、Markdown 插件）
.github/workflows/deploy.yml  ← 自动发布流程
```

## 常见操作

### 新增一个专题（首页多一张卡片）

新建文件夹 `content/<专题名>/`，在里面放 `topic.md`：

```md
---
title: Qwen Technical Reports          # 英文标题（默认显示）
titleZh: Qwen 系列技术报告解读          # 中文标题
description: A version-by-version walkthrough of the Qwen technical reports.
descriptionZh: 逐版本解读 Qwen 系列技术报告。
section: reports                       # 归到首页哪一栏：reports 大厂技术报告 | papers 论文解读
mark: QWEN                             # 卡片左上角的短标记
order: 2                               # 首页排序，小的在前
status: planned                        # planned = 只显示"即将推出"；有文章后删掉这行
---

这里可以写一段专题介绍，会显示在专题页顶部（可留空）。
```

卡片顶部的图：在专题文件夹里放 `logo.png` 或 `logo.svg`（官方标志，会居中显示在白底上）；想用整幅图片就放 `cover.png` 或 `cover.jpg`；都不放则显示 `mark` 的文字。

文件夹名就是网址的一部分：`content/qwen/` → `huisun.top/Resource/qwen/`。

### 新增一篇文章

在对应专题文件夹里放一个 `.md` 文件，文件名用英文，它就是网址：

```md
---
title: "Qwen2.5 Technical Report, Explained"   # 英文标题
titleZh: "Qwen2.5 技术报告解读"                  # 中文标题（可选）
summary: "One-line English summary."            # 可选
summaryZh: "一句话中文摘要。"                     # 可选
date: 2026-12-01
type: report        # survey 调研 | report 技术报告解读 | paper 论文解读 | blog 博客 | slides 幻灯片 | poster 海报
lang: zh            # 正文语言：zh 或 en
tags: [Qwen, LLM]
order: 2            # 系列第几篇（可选）；填了就按它排并显示序号，不填按日期
draft: true         # 草稿不会发布，写完删掉这行
paper:              # 可选：解读的原文信息，显示在文章顶部
  title: "Qwen2.5 Technical Report"
  authors: "Qwen Team"
  venue: "arXiv 2024"
  url: "https://arxiv.org/abs/2412.15115"
  code: "https://github.com/QwenLM/Qwen2.5"
---

正文从这里开始，用标准 Markdown。
```

正文支持表格、代码高亮、公式（`$行内$` 和 `$$独立$$`）、图片。段落内的单个换行会保留，与 Obsidian 的显示一致。图片放在文章旁边，用相对路径引用：`![说明](./img/fig1.png)`。Obsidian 的提示框（`> [!summary] 标题`）和 ```` ```mermaid ```` 图也能直接显示。

### 原文 PDF 对照阅读

文章 frontmatter 的 `paper.url` 是 arXiv 链接时，文章页可以在右侧并排显示原文 PDF，左边是解读，中间的分隔条可以拖动（双击恢复一半一半）。默认收起，屏幕右边缘有“对照原文”按钮，读者打开后浏览器会记住；想改成默认展开，把 `src/site.config.ts` 的 `pdfSplitDefault` 改成 `true`。只在宽屏上启用，对照时文章目录收进左下角的按钮里。

- GitHub 仓库里的 PDF（`github.com/.../blob/.../x.pdf`）会自动换成 jsDelivr 的镜像地址来显示。
- 其他非 arXiv 的原文：在 `paper.pdf` 里填一个允许被内嵌的地址（PDF 或网页都行）。从 Obsidian 导入的文章在 `scripts/import-notes.mjs` 的 `pdfs` 里按编号填。多数网站禁止被内嵌，填了也可能显示不出来，这时把 PDF 放到 `public/files/` 再填本站地址（注意版权）。
- 相关代码：`src/components/PdfSplit.astro`、`src/lib/url.ts` 里的 `paperPdfUrl`。

### 从 Obsidian 导入精读合集

各专题里带编号的文章是从 Obsidian 的 `paper-reading` 目录导入的，Obsidian 是源头：

```bash
npm run import -- <Obsidian 库>/paper-reading          # 导入全部合集
npm run import -- <Obsidian 库>/paper-reading qwen rl  # 只导入指定专题
```

- 重新导入会覆盖 `content/<专题>/` 下带编号的文章和 `assets/`，所以要改内容请改 Obsidian 里的笔记再导入；`topic.md`、`logo.png` 和不带编号的文章不会被动。
- 笔记里的"与我的研究的连接""后续行动"两节默认不公开，进度清单也不导入。要调整，改 `scripts/import-notes.mjs` 开头的 `DROP_SECTIONS` 和 `SKIP_FILES`。
- 某个合集公开前要改写的措辞（比如去掉"内部"字样），写在该合集的 `replacements` 里，每条是 `[原文, 改成]`。
- 正文里的美元金额（`$7,200 not $6,000`）导入时会自动转义，避免成对的 `$` 被当成公式。
- 新增一个合集：在脚本开头的 `COLLECTIONS` 里加一项，并先建好对应的 `content/<专题>/topic.md`。
- 没有合集文件夹的专题（如 MiniMax）：在 `COLLECTIONS` 里用 `standalone` 列出 `paper-reading` 根目录下的单篇笔记，键是系列编号，值是笔记文件名（不带日期和 `.md`）。
- 某一行不想公开（比如写给自己的备注）：在该合集的 `dropLinesWith` 里填这一行里的一段文字，含它的整行会被去掉。
- 中文摘要自动取“一句话结论”提示框的第一句（带公式时改用“快速导读”里“问题”一段的第一句），显示在列表、搜索结果和分享卡片里。
- 英文摘要在 `scripts/summaries-en.json` 里，按“专题/编号”一条，英文界面显示它。新增笔记或某篇的中文摘要变了，导入结束时会列出需要补英文的编号；没补的那几篇英文界面照旧显示中文摘要。总览报告（编号 00）的摘要写在 `COLLECTIONS` 的 `overviewSummaries` 里。
- 图片会转成 WebP 并限制最大宽度，双链会换成站内链接（指向未导入笔记的只保留文字）。

### 发布幻灯片或海报

把 PDF 放到 `public/files/<专题名>/talk.pdf`，文章 frontmatter 里加：

```yaml
type: slides
pdf: <专题名>/talk.pdf
```

页面会内嵌 PDF 预览并提供下载按钮，正文可以写几句说明。

### 首页栏目

首页由并列的栏目组成（现在是"大厂技术报告"和"论文解读"），每栏下面是该栏的专题卡片。卡片下面的“最近更新”列出最近改动的 6 篇，每个专题最多 3 篇，数量在 `src/pages/index.astro` 开头改。栏目在 `src/site.config.ts` 的 `sections` 里定义，增删改名都在那里；顶栏入口会跟着变。专题用 `topic.md` 里的 `section` 字段决定归到哪一栏。

### 搜索与筛选

- 顶栏的搜索按钮（或按 `/`、`Ctrl/⌘+K`）搜索所有文章的标题、标签、摘要和正文；多个词用空格隔开表示都要包含。网址加 `?q=关键词` 可以直接打开搜索结果。索引在构建时生成，不需要额外服务；分成标题摘要和正文两个文件，前者很小、打开搜索框就能搜，正文随后在后台加载（`src/lib/search-index.ts`）。
- 专题页顶部的按钮按文章的 `tags` 筛选；“全部文章”页按类型筛选。
- 专题页的“分组”可以把列表按分类（文章的第一个标签）或原文年份（取自 `paper.venue` 里的年份）分段显示，默认是系列顺序。

### 阅读辅助

文章页里：点图片放大（再点或按 Esc 关闭）；鼠标移到二、三级标题上会出现 `#`，点一下复制该小节的链接；代码块右上角有复制按钮。代码在 `src/components/ProseExtras.astro`。顶栏的调色板按钮可以换阅读背景色（白、米黄、豆沙绿、浅灰、夜间），默认白色，浏览器会记住；右侧对照的原文 PDF 会盖一层同色滤层一起变（`src/components/Paper.astro`，配色在 `tokens.css` 的 `[data-paper]`）。页面顶部有阅读进度条，滚过一屏后右下角出现回到顶部按钮（`src/components/ScrollAids.astro`）。

### 站点地图与分享图

- `sitemap.xml` 在构建时自动生成（`src/pages/sitemap.xml.ts`），地址是 `huisun.top/Resource/sitemap.xml`。`robots.txt` 只在域名根目录生效，要放在主页仓库 `fahaihi.github.io` 里，可加一行 `Sitemap: https://huisun.top/Resource/sitemap.xml`。
- 链接分享到社交平台时显示的图是 `public/og.png`。改了站名或配色后运行 `npm run og` 重新生成（`scripts/make-og-image.mjs`）。

### 改界面文字、配色

- 文字：`src/i18n/ui.ts`
- 配色和字体：`src/styles/tokens.css`
- 顶栏导航项：`src/components/Header.astro` 里的 `nav` 数组（手机上和打开原文对照栏时，导航收进右上角的菜单按钮）

## 启用留言（giscus）

1. 仓库 Settings → General → Features，勾选 **Discussions**。
2. 安装 giscus 应用：<https://github.com/apps/giscus>，授权给本仓库。
3. 打开 <https://giscus.app>，填入 `fahaihi/Resource`，分类选 `Announcements`，页面会生成 `data-repo-id` 和 `data-category-id`。
4. 把这两个值填到 `src/site.config.ts` 的 `giscus.repoId` 和 `giscus.categoryId`，push。

## 启用访问统计（GoatCounter）

1. 在 <https://www.goatcounter.com> 注册，选一个子域名（如 `huisun`）。
2. 把子域名填到 `src/site.config.ts` 的 `goatcounter.code`，push。
3. 要在页面上显示阅读数：GoatCounter 后台 Settings 勾选 **Allow adding visitor counts on your website**。

## 访客地图

页脚右侧有一张小世界地图，按国家/地区的访问量着色，鼠标悬停显示来自多少个国家/地区。GoatCounter 不保存 IP，只有国家/地区。

- 发布时 `scripts/fetch-visitors.mjs` 用 GoatCounter 的 API 拉数据，写到 `src/data/visitors.json`（不进仓库）；`src/lib/visitors.ts` 算出形状和深浅，`src/pages/visitors-map.svg.ts` 输出图片。每天北京时间凌晨 3 点多自动重新发布一次来刷新。
- 配置（只做一次）：GoatCounter 后台右上角 → API → 新建 token，权限只勾 Read statistics；再到本仓库 Settings → Secrets and variables → Actions → New repository secret，名字填 `GOATCOUNTER_TOKEN`，值粘贴 token。没配时页脚不显示地图。
- 数字是整个 GoatCounter 账号（主页加本站）的访问量。

## 划线批注

每篇文章都可以高亮文字、插入批注。批注所有人可见，只有站长能写。

- 数据存在仓库里：`annotations/<专题>/<文章>.json`，每篇一个文件。构建时内嵌进页面，访客直接看到。
- 站长在网页上保存时，浏览器直接调 GitHub API 往 `main` 提交一次（提交信息 `notes: <专题>/<文章>`），随后自动重新部署，别人约 1–2 分钟后能看到。
- 定位靠「原文片段 + 前后文」，文章改动后找不到位置的批注会在列表里标出，不会丢。

**第一次使用（只做一次）**

1. 打开 <https://github.com/settings/personal-access-tokens/new>，建一个 fine-grained token：Repository access 只选 `fahaihi/Resource`，Permissions 里 Contents 设为 Read and write，其余不动。
2. 在任意文章页点右下角铅笔按钮（或文末的 Annotations 链接）→ 站长登录 → 粘贴 token。

3. 在同一个面板里点「设置密码」，设一个至少 12 位的密码。

之后换浏览器不用再碰 token：站长登录 → 输密码 → 解锁。

原理：token 用密码加密（PBKDF2 60 万轮 + AES-256-GCM）后存进 `annotations/_key.json`。这个文件是公开的，安全性全靠密码强度，所以密码要长，且不要和别处的相同。token 本身的权限只有这一个仓库的内容读写。想作废时到 GitHub 删掉该 token，再重新生成、重新设密码即可。明文 token 只存在各浏览器的 localStorage 里。

**用法**：选中文字 → 点颜色圆点高亮，或点「批注」写一段话。点已有高亮可改色、改批注、删除。

**注意**：批注会直接往 `main` 提交，本地推送前先 `git pull --rebase`。

## 星级评价与自加标签

每篇文章标题下有五颗星和一组自己加的标签，专题页和「全部文章」的列表里也显示。所有人可见，只有站长能改，登录方式和划线批注相同（同一个 token / 密码）。

- **评分**：登录后在文章页点星星，点哪里就是几星，点一颗星的左半边是半星；再点一次同样的分数是取消。没评过的是淡灰色，评过的是黄色。
- **标签**：星星右边的「+ 标签」，输入框里用逗号隔开，回车保存、Esc 取消；删标签就是把它从输入框里删掉。自己加的标签是黄色的，和文章自带的分类标签（`#xxx`）区分开。
- **筛选**：专题页列表上方有一行星级筛选（全部 / ★5 / ★4+ / ★3+ / 未评），可以和标签筛选叠加；自己加的标签也会出现在标签筛选里（要等部署完成）。访客只有在该页有评过分的文章时才看到星级筛选。
- 数据存在 `ratings/<专题>.json`：`{ ratings: { 文章: 4.5 }, tags: { 文章: ["标签"] } }`。每次改动往 `main` 提交一次（`rating: …` / `tags: …`），一两分钟后别人看到；站长自己打开页面时直接读仓库里的最新值。
- 代码：`src/components/Stars.astro`、`MyTags.astro`、`Ratings.astro`（读写）、`src/lib/ratings.ts`（构建时读取）。

## 问 AI

文章页里选中一段文字，直接向大模型提问。只有站长能用，访客看不到入口。

- 没有后端：浏览器拿你自己的 API 密钥直接调用模型接口。接口用 OpenAI 兼容格式，Gemini、DeepSeek、Kimi 都能接，其他兼容的服务填自定义地址。
- 每次提问会把整篇文章作为背景发给模型，选中的片段单独标出，可以连续追问。
- 回答下面有「存为批注」，点了才存，存了所有读者可见，批注里会标明是 AI 回答和所用模型。对同一处连续追问时，每一轮回答下面都有这个按钮：第一次点是新建批注，之后点的几轮接在同一条批注后面，用分隔线隔开。

**配置（只做一次）**

1. 先按上一节登录。右下角会多一个星形悬浮球，点开就是设置。
2. 选服务商，粘贴密钥（Gemini 的在 <https://aistudio.google.com/apikey> 生成），点「获取模型列表」，选一个默认模型。
3. 最下面填批注密码，密钥会和 token 一起加密存进 `annotations/_key.json`，换浏览器输一次密码两样都解锁。不填就只存在当前浏览器。

**asposweet（本机转发）**：服务商里的 asposweet 指向 `http://localhost:8787/v1`，是给「接口不允许网页直接调用」的情况用的：在自己电脑上跑一个小转发程序，把网页的请求转给真正的接口，地址和密钥都只留在本机，不进这个仓库。转发程序不在本仓库里；没启动时选它会提示连不上。密钥一栏随便填（默认 `local`），不要对它填批注密码做同步。用 asposweet 时对话窗口顶部多一个 🌐 开关：打开后模型可以联网搜索，回答里会标出搜索词和引用的网页；其他服务商没有这个开关。

**用法**：选中文字 → 工具条点「问 AI」→ 点「解释 / 举例 / 找问题」或自己输入问题。不选文字也可以直接点悬浮球就整篇文章提问。对话窗口顶部可以切换模型、开新对话。窗口可以拖着标题栏移动，位置会记住；双击标题栏回到默认位置。

**注意**：Gemini 接口在中国大陆需要代理；没有代理时在设置里换成能直连的服务商。对话不保存，刷新页面就没了，要留的回答请存为批注。

## 本地预览

需要 Node.js 22 以上。

```bash
npm install
npm run dev      # http://localhost:4321/Resource/ ，草稿也会显示
npm run build    # 构建到 dist/，同时检查所有文章的字段
```
