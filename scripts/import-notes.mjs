#!/usr/bin/env node
/**
 * 把 Obsidian 里的论文精读合集导入本站。
 *
 *   node scripts/import-notes.mjs <Obsidian 库里的 paper-reading 目录> [专题名 ...]
 *   例：npm run import -- ~/vault/paper-reading          导入下面 COLLECTIONS 里的全部合集
 *       npm run import -- ~/vault/paper-reading qwen rl  只导入 qwen 和 rl
 *
 * 做的事：
 *   - 合集文件夹里的 `<日期>-<编号>-<标题>.md` → content/<专题>/<编号>-<标题>.md
 *   - 笔记的 frontmatter 换成本站字段（标题、原文信息、系列编号等）
 *   - [[双链]] 换成站内链接（指向没导入的笔记时只保留文字）
 *   - 图片转成 WebP 放到 content/<专题>/assets/
 *   - 去掉 DROP_SECTIONS 里列出的章节（二级或三级标题）
 *   - 从「一句话结论」提示框取第一句作为中文摘要，英文摘要取自 scripts/summaries-en.json
 *
 * Obsidian 是源头：重新运行会覆盖 content/<专题>/ 下带编号的文章和 assets/，
 * 所以修改内容请改 Obsidian 里的笔记再重新导入。不带编号的文件（如 topic.md）不会被动。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, stringify } from 'yaml';
import sharp from 'sharp';

/** 要导入的合集。新增合集：在这里加一行，并在 content/<topic>/ 下放好 topic.md。 */
const COLLECTIONS = [
  {
    topic: 'qwen',          // 导入到 content/qwen/
    folder: 'Qwen专项',      // 合集文件夹名的结尾（前面的日期不用写）
    type: 'report',         // 文章类型，见 README
    overviews: {            // 总览报告（编号 00、00b…）的英文标题
      '00': 'Qwen Series: Evolution and Timeline',
    },
    overviewSummaries: {    // 总览报告的一句话摘要（单篇文章的摘要是自动提取的，总览要手写）
      '00': 'Qwen 专项 33 篇的总览：按五类分组，逐篇记录核心贡献与继承关系的时间线，以及跨篇总结。',
    },
  },
  {
    topic: 'deepseek',
    folder: 'DeepSeek专项',
    type: 'report',
    overviews: {
      '00': 'DeepSeek Series: Evolution and Timeline',
      '00b': 'DeepSeek Series: Summary by Research Line',
    },
    overviewSummaries: {
      '00': 'DeepSeek 专项 36 篇的总览：时间线、全量清单与分类、各条技术线，以及只有代码没有论文的开源事件。',
      '00b': '按监督微调、强化学习、中期训练、基础架构四条线重新梳理 DeepSeek 专项，并总结跨线的共同模式和可执行清单。',
    },
  },
  {
    topic: 'kimi',
    folder: 'Kimi专项',
    type: 'report',
    overviews: { '00': 'Kimi Series: Evolution and Timeline' },
    overviewSummaries: { '00': 'Kimi 专项 16 篇的总览：一条旗舰主干加五条支线，逐篇记录核心贡献与继承关系的时间线，以及跨篇总结。' },
    replacements: [['进度见 进度清单。', ''], ['### 3.6 给后来读的人的顺序建议', '### 3.5 给后来读的人的顺序建议']],
  },
  {
    topic: 'rl',
    folder: 'RL基础算法专项',
    type: 'paper',
    overviews: { '00': 'RL Algorithms for LLMs: Evolution and Timeline' },
    overviewSummaries: { '00': 'RL 基础算法专项 39 篇的总览：按八类分组，并按时间线串起从经典策略梯度到大模型推理强化学习的演进。' },
    pdfs: {                 // 原文不在 arXiv 时，右侧对照阅读用的地址（必须是允许被内嵌的页面）
      '01': 'https://people.cs.umass.edu/~barto/courses/cs687/williams92simple.pdf',
      '36': 'https://thinkingmachines.ai/blog/on-policy-distillation/',
    },
  },
  {
    topic: 'rsi',
    folder: '递归自我改进RSI综述',
    type: 'paper',
    overviews: { '00': 'RSI Surveys: Evolution and Comparison' },
    overviewSummaries: { '00': '7 篇递归自我改进综述的横向比较：统一术语、演进时间线、对比矩阵、评测可比性审计，以及一致、冲突与证据缺口。' },
  },
  {
    topic: 'code-rsi',
    folder: 'Code-RSI专题',
    type: 'paper',
    overviews: { '00': 'Code RSI: Evolution and Timeline' },
    overviewSummaries: { '00': 'Code RSI 专题 38 篇的总览：按改权重的 Reasoning 线和改 harness 的 Agent 线分组，逐篇记录核心贡献与继承关系的时间线，以及跨篇总结。' },
    replacements: [
      ['进度见 进度清单。', ''],
      ['### 3.10 没有答案的问题', '### 3.9 没有答案的问题'],   // 3.9「与我的研究的连接」不公开，后一节顺延
    ],
  },
  {
    topic: 'benchmark',
    folder: 'Benchmark专题',
    type: 'paper',
    overviews: { '00': 'LLM Benchmarks: Overview and Comparison' },
    overviewSummaries: { '00': 'Benchmark 专题 56 篇的总览：按十类分组逐篇记录每个基准测什么、现在被打到多少分、有哪些已知问题，并按类别给出跨篇总结。' },
    replacements: [         // 公开前改写的措辞：[原文, 改成]，逐条在正文里做文字替换
      ['一张内部模型评测总表', '一张模型评测总表'],
      ['进度见 进度清单。', ''],
      ['内部跑这四列时', '自己跑这四列时'],
      ['内部评测很可能', '总表的评测很可能'],
      ['内部总表列名', '总表列名'],
      ['如果内部脚本', '如果评测脚本'],
      ['如果内部评测机器更快', '如果评测机器更快'],
      ['如果内部用的不是', '如果总表用的不是'],
      ['同一套内部工具和框架', '同一套工具和框架'],
      ['内部评测如果能控制工具', '自己评测时如果能控制工具'],
      ['应当是内部自己跑的', '应当是制表方自己跑的'],
      ['内部不可能大量重复测', '也不可能大量重复测'],
      ['内部自测和官网不能混排', '自测和官网不能混排'],
      ['内部只能跑公开 300 题', '自己跑只能用公开 300 题'],
      ['内部自测只能用公开的 300 题', '自测只能用公开的 300 题'],
      ['内部如果换了别的判分模型', '如果换了别的判分模型'],
      ['内部沙箱如果断网', '沙箱如果断网'],
      ['内部自己跑的只可能是公开题', '自己跑的只可能是公开题'],
      ['内部如果自己跑', '如果自己跑'],
    ],
  },
  {
    topic: 'code-parallel',
    folder: '串行转并行专题',
    type: 'paper',
    overviews: { '00': 'Code Parallel: Evolution and Timeline' },
    overviewSummaries: { '00': 'Code Parallel 专题 31 篇的总览：大模型把串行代码改写成 OpenMP、MPI、CUDA、SIMD 等并行代码的综述、基准和方法，按八类分组，逐篇记录核心贡献的时间线，以及跨篇总结。' },
    replacements: [
      ['逐篇进度见 进度清单。', ''],
      ['## 5. 备选\n\n见 进度清单 末尾的备选表。', ''],
    ],
    dropLinesWith: ['用户提到的并行模型'],   // 含这些文字的整行不公开（连同它前面的空引用行）
    pdfs: { '02': 'https://proceedings.mlr.press/v162/wen22b/wen22b.pdf' },
  },
  {
    topic: 'opd',
    folder: 'OPD专题',
    type: 'paper',
    overviews: { '00': 'On-Policy Distillation: Evolution and Timeline' },
    overviewSummaries: { '00': 'OPD 专题 44 篇的总览：按七类分组，逐篇记录核心贡献与继承关系的时间线，以及「学生在谁的状态上学、信号从哪来、要教师的什么、对照是否公平」四个固定问题的跨篇总结。' },
    replacements: [
      ['逐篇进度见 进度清单。', ''],
      // 3.6「读完之后还想做的事」不公开，后一节顺延
      ['单独写在 §3.7，§3.1 到 §3.6 保持', '单独写在 §3.6，§3.1 到 §3.5 保持'],
      ['### 3.7 补读五篇之后的修正', '### 3.6 补读五篇之后的修正'],
      ['修正见 3.7。', '修正见 3.6。'],
      ['结论见 3.7。', '结论见 3.6。'],
    ],
    pdfs: { '37': 'https://microsoft.ai/pdf/mai-thinking-1.pdf' },
  },
  {
    topic: 'token-efficiency',
    folder: 'Token效率专题',
    type: 'paper',
    overviews: { '00': 'Token Efficiency: Evolution and Timeline' },
    overviewSummaries: { '00': 'Token 效率专题 39 篇的总览：推理模型怎么在准确率不降的前提下把思考和答案写短，按七类分组，逐篇记录核心贡献的时间线，以及跨篇总结。' },
    replacements: [
      ['逐篇进度见 进度清单。', ''],
      ['## 5. 备选\n\n见 进度清单 末尾。', ''],
      // 3.8「读完之后还想做的事」不公开，后一节顺延
      ['修正写在 §3.9。', '修正写在 §3.8。'],
      ['### 3.9 补读四篇之后的修正', '### 3.8 补读四篇之后的修正'],
    ],
  },
  {
    topic: 'reasoning-analysis',
    folder: '推理分析专题',
    type: 'paper',
    overviews: { '00': 'Reasoning Analysis: Evolution and Timeline' },
    overviewSummaries: { '00': '推理分析专题 53 篇的总览：把模型的思考过程摊开来看的分析论文，按五组分类，逐篇记录核心发现的时间线，以及跨篇总结。' },
    replacements: [
      ['逐篇进度见 进度清单。', ''],
      ['## 5. 备选\n\n见 进度清单 末尾。', ''],
      // Token 效率专题公开版里 3.9 顺延成了 3.8
      ['§3.9 的「答错的回答为什么长」', '§3.8 的「答错的回答为什么长」'],
      // 各篇核验记录里提到的进度清单本身不公开，正文里只叫「清单」
      ['进度清单', '清单'],
    ],
  },
  {
    // 没有合集文件夹的专题：把 paper-reading 根目录下的单篇笔记按编号收进来。
    // standalone 的键是系列编号，值是笔记文件名（不带日期和 .md）；图片在同名的 -assets 文件夹里。
    topic: 'minimax',
    type: 'report',
    standalone: {
      '01': 'MiniMax-M4-Scaling-Model-Intelligence-Under-Compute-Constraints',
    },
  },
];

/**
 * 英文摘要：scripts/summaries-en.json，按「专题/编号」存一条 { zh, en }。
 * zh 是写英文时对应的中文摘要；笔记改动后中文摘要变了，这里的英文就不再使用，并在导入时提示需要更新。
 */
const SUMMARIES_EN = JSON.parse(fs.readFileSync(new URL('./summaries-en.json', import.meta.url), 'utf8'));

/** 不公开的章节（按二级标题里的文字匹配）。想公开就从这里删掉。 */
const DROP_SECTIONS = ['与我的研究的连接', '对我的研究最有用', '后续行动', '读完之后还想做的事'];

/** 不导入的文件 */
const SKIP_FILES = ['进度清单.md'];

/** 图片最大宽度（像素）与 WebP 质量 */
const IMG_MAX_WIDTH = 1800;
const IMG_QUALITY = 82;

// ---------------------------------------------------------------------------

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [vaultArg, ...only] = process.argv.slice(2);
if (!vaultArg) {
  console.error('用法：node scripts/import-notes.mjs <paper-reading 目录> [专题名 ...]');
  process.exit(1);
}
const vault = path.resolve(vaultArg.replace(/^~(?=\/)/, process.env.HOME ?? '~'));
if (!fs.existsSync(vault)) {
  console.error(`找不到目录：${vault}`);
  process.exit(1);
}

const NOTE_RE = /^\d{4}-\d{2}-\d{2}-(\d{2}[a-z]?)-(.+)\.md$/;
const GENERATED_RE = /^\d{2}[a-z]?-.+\.md$/;

const slugify = (s) => {
  const words = s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  let out = '';
  for (const w of words) {
    if (out && (out + '-' + w).length > 56) break;
    out = out ? `${out}-${w}` : w;
  }
  return out;
};

const splitFrontmatter = (raw) => {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  return m ? { data: parse(m[1]) ?? {}, body: raw.slice(m[0].length) } : { data: {}, body: raw };
};

const isUrl = (s) => typeof s === 'string' && /^https?:\/\/\S+$/.test(s);

/** 第一步：扫描所有合集，建立「笔记文件名 → 站内位置」的对照表，供双链解析用。 */
const jobs = [];
const linkMap = new Map();
for (const col of COLLECTIONS) {
  if (col.standalone) {
    const notes = [];
    for (const [num, name] of Object.entries(col.standalone)) {
      const file = fs.readdirSync(vault).find((f) => /^\d{4}-\d{2}-\d{2}-/.test(f) && f.slice(11) === `${name}.md`);
      if (!file) { console.warn(`${col.topic}: 找不到笔记 ${name}`); continue; }
      const slug = `${num}-${slugify(name)}`;
      notes.push({ file, num, slug, isOverview: false });
      linkMap.set(file.replace(/\.md$/, ''), { topic: col.topic, slug });
    }
    jobs.push({ col, src: vault, notes });
    continue;
  }
  const dirName = fs.readdirSync(vault).find((d) => d.endsWith(col.folder) && fs.statSync(path.join(vault, d)).isDirectory());
  if (!dirName) {
    console.warn(`跳过 ${col.topic}：在 ${vault} 下找不到以「${col.folder}」结尾的文件夹`);
    continue;
  }
  const src = path.join(vault, dirName);
  const notes = [];
  for (const file of fs.readdirSync(src).sort()) {
    const m = file.match(NOTE_RE);
    if (!m || SKIP_FILES.includes(file)) continue;
    const [, num, rest] = m;
    const isOverview = !/^\d+$/.test(num) || Number(num) === 0;
    const slug = isOverview
      ? `${num}-${slugify(col.overviews?.[num] ?? 'overview').replace(new RegExp(`^${col.topic}-series-`), '') || 'overview'}`
      : `${num}-${slugify(rest)}`;
    notes.push({ file, num, slug, isOverview });
    linkMap.set(file.replace(/\.md$/, ''), { topic: col.topic, slug });
  }
  jobs.push({ col, src, notes });
}

const selected = jobs.filter((j) => only.length === 0 || only.includes(j.col.topic));

/** [[目标|文字]] → 站内相对链接；目标没导入就只留文字。 */
const convertWikilinks = (body, selfTopic) =>
  body.replace(/(!?)\[\[([^\]\n]+?)\]\]/g, (all, bang, inner) => {
    if (bang) return all;
    const [target, label] = inner.split(/\\?\|/);
    const name = target.split('#')[0].trim();
    const text = (label ?? name).trim();
    const hit = linkMap.get(name);
    if (!hit) return text;
    const href = hit.topic === selfTopic ? `../${hit.slug}/` : `../../${hit.topic}/${hit.slug}/`;
    return `[${text}](${href})`;
  });

/**
 * 美元金额（"$7,200 not $6,000"）里成对的 $ 会被当成公式定界符，这里给它们加上反斜杠。
 * 只处理"$ 后面紧跟数字、到下一个 $ 之前没有任何公式写法"的情况，真正的公式不动。
 */
const escapeCurrency = (body) => {
  let inFence = false;
  return body.split('\n').map((line) => {
    if (/^(?:> ?)*\s*(```|~~~)/.test(line)) inFence = !inFence;
    if (inFence || !line.includes('$')) return line;
    return line.replace(/(?<![\\$\w])\$(?=\d)([^$\n]*)/g, (all, rest, at, whole) => {
      const closed = whole[at + all.length] === '$';
      const mathy = /[\\^_=+<>{}|]/.test(rest);
      const prose = /[一-鿿　，。；、"”]|[A-Za-z]{3,}|\s$/.test(rest);
      return !mathy && (!closed || prose) ? `\\$${rest}` : all;
    });
  }).join('\n');
};

/** 去掉 DROP_SECTIONS 里的章节（二级或三级标题，到下一个同级或更高级的标题为止）。 */
const dropSections = (body) => {
  const out = [];
  let dropLevel = 0, inFence = false;
  for (const line of body.split('\n')) {
    if (/^(```|~~~)/.test(line)) inFence = !inFence;
    const level = inFence ? 0 : (line.match(/^(#{2,3}) /)?.[1].length ?? 0);
    if (level && (!dropLevel || level <= dropLevel)) dropLevel = DROP_SECTIONS.some((s) => line.includes(s)) ? level : 0;
    if (!dropLevel) out.push(line);
  }
  return out.join('\n');
};

const stripH1 = (body) => {
  const lines = body.split('\n');
  const i = lines.findIndex((l) => l.trim() !== '');
  if (i >= 0 && /^# /.test(lines[i])) lines.splice(i, 1);
  return lines.join('\n').replace(/^\n+/, '');
};

const formatAuthors = (authors) => {
  const list = (Array.isArray(authors) ? authors : [authors]).filter((a) => typeof a === 'string' && a.trim());
  if (list.length === 0) return undefined;
  return list.length > 4 ? `${list.slice(0, 3).join(', ')} et al.` : list.join(', ');
};

/** 摘要最长字数（列表、搜索结果和分享卡片里显示） */
const SUMMARY_MAX = 90;

/**
 * 从正文里取一句话摘要：优先用「一句话结论」提示框的第一句，
 * 没有就用「快速导读」里「问题」那一段的第一句。都没有则不写摘要。
 */
const extractSummary = (body) => {
  const callout = (title) => {
    const m = body.match(new RegExp(`^> \\[![a-zA-Z]+\\][^\\n]*${title}[^\\n]*\\n((?:>.*\\n?)+)`, 'm'));
    return m ? m[1].replace(/^> ?/gm, '') : '';
  };
  // 第一句太短（如"本文最有价值的是两件事。"）说明不了内容，就连下一句一起取
  const firstSentence = (t) => {
    const one = (t.match(/^[^。！？]+[。！？]/) ?? [t])[0];
    if (one.length >= 24) return one;
    return (t.match(/^[^。！？]+[。！？][^。！？]+[。！？]/) ?? [one])[0];
  };
  const problem = (callout('快速导读').match(/\*\*问题\*\*[：:]\s*([^\n]+)/) ?? [])[1] ?? '';
  // 开头交代作者单位的一句（"这篇来自 A、B 和 C，……。"）不当摘要，从下一句取
  let text = callout('一句话结论').replace(/\s*\n\s*/g, '').replace(/^这篇(?:来自|出自)[^。]*。(?=.)/, '');
  // 第一句里带公式的不适合当摘要，改用「问题」那一段
  if (!text || /[$\\]/.test(firstSentence(text))) text = problem || text;
  text = text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')   // 链接只留文字
    .replace(/\*\*|`|\$/g, '')
    .replace(/\s*\n\s*/g, '')
    .trim();
  if (!text) return undefined;
  const first = firstSentence(text);
  if (/[\\]/.test(first)) return undefined;
  if (first.length <= SUMMARY_MAX) return first;
  // 太长就在最后一个逗号、分号处截断
  const cut = first.slice(0, SUMMARY_MAX);
  const at = Math.max(cut.lastIndexOf('，'), cut.lastIndexOf('；'), cut.lastIndexOf('、'));
  return (at > SUMMARY_MAX * 0.5 ? cut.slice(0, at) : cut) + '…';
};

/** 笔记 frontmatter → 本站 frontmatter */
const buildFrontmatter = (data, note, col, body) => {
  const date = String(data.date_read ?? data.updated ?? '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`${note.file}: 缺少 date_read`);
  const fm = {};
  if (note.isOverview) {
    fm.title = col.overviews?.[note.num] ?? data.title;
    fm.titleZh = data.title;
    fm.type = 'survey';
    fm.order = Number(note.num.replace(/\D/g, '')) + (/[a-z]$/.test(note.num) ? 0.5 : 0) - 1; // 排在 01 之前
  } else {
    fm.title = data.title;
    fm.type = col.type;
    fm.order = Number(note.num);
  }
  const summaryZh = note.isOverview ? col.overviewSummaries?.[note.num] : extractSummary(body);
  if (summaryZh) {
    const en = SUMMARIES_EN[`${col.topic}/${note.num}`];
    if (en?.zh === summaryZh) {
      fm.summary = en.en;
      fm.summaryZh = summaryZh;
    } else {
      fm.summary = summaryZh; // 没有对应的英文摘要：中英文界面都显示中文
      staleSummaries.push(`${col.topic}/${note.num}`);
    }
  }
  fm.date = date;
  if (data.updated && String(data.updated).slice(0, 10) !== date) fm.updated = String(data.updated).slice(0, 10);
  fm.lang = 'zh';
  // 分类标签：取 zotero/<合集>/<分类> 里与本合集同名的那一个
  const prefix = `zotero/${(col.folder ?? col.topic).replace(/专[项题]$/, '')}/`;
  fm.tags = (data.tags ?? []).filter((t) => typeof t === 'string' && t.startsWith(prefix)).map((t) => t.slice(prefix.length));
  if (!note.isOverview) {
    const url = isUrl(data.source) ? data.source : data.arxiv ? `https://arxiv.org/abs/${data.arxiv}` : undefined;
    const venue = [data.venue, data.year && !String(data.venue ?? '').includes(String(data.year)) ? data.year : null]
      .filter(Boolean).join(' · ');
    fm.paper = { title: data.title };
    const authors = formatAuthors(data.authors);
    if (authors) fm.paper.authors = authors;
    if (venue) fm.paper.venue = venue;
    if (url) fm.paper.url = url;
    if (col.pdfs?.[note.num]) fm.paper.pdf = col.pdfs[note.num];
  }
  return fm;
};

/** 笔记里的 sequence 字段（"14 / 33（上接…）"）放到正文最前面。 */
const sequenceNote = (data) => {
  const seq = typeof data.sequence === 'string' ? data.sequence.trim() : '';
  const m = seq.match(/^(\d+\s*\/\s*\d+)\s*[（(]([\s\S]*)[）)]$/);
  if (!m) return '';
  return `> [!note] 系列位置 ${m[1].replace(/\s+/g, ' ')}\n> ${m[2].trim().replace(/\n/g, '\n> ')}\n\n`;
};

/** 图片在站内的相对路径：换成 .webp；单篇笔记的「<笔记名>-assets/」统一放到 assets/ 下 */
const destRel = (rel) => rel.replace(/^[^/]+-assets\//, 'assets/').replace(/\.(png|jpe?g)$/i, '.webp');

const staleSummaries = [];
let totalNotes = 0, totalImages = 0, bytesIn = 0, bytesOut = 0;

for (const { col, src, notes } of selected) {
  const dest = path.join(root, 'content', col.topic);
  if (!fs.existsSync(path.join(dest, 'topic.md'))) {
    console.warn(`跳过 ${col.topic}：先在 content/${col.topic}/ 下建好 topic.md`);
    continue;
  }
  // 清掉上次导入的结果
  for (const f of fs.readdirSync(dest)) if (GENERATED_RE.test(f)) fs.rmSync(path.join(dest, f));
  fs.rmSync(path.join(dest, 'assets'), { recursive: true, force: true });

  const images = new Set();
  for (const note of notes) {
    const { data, body: rawBody } = splitFrontmatter(fs.readFileSync(path.join(src, note.file), 'utf8'));
    let body = stripH1(rawBody);
    body = dropSections(body);
    body = convertWikilinks(body, col.topic);
    for (const [from, to] of col.replacements ?? []) body = body.split(from).join(to);
    if (col.dropLinesWith?.length) {
      const kept = [];
      for (const line of body.split('\n')) {
        if (col.dropLinesWith.some((s) => line.includes(s))) { if (/^>\s*$/.test(kept.at(-1) ?? '')) kept.pop(); continue; }
        kept.push(line);
      }
      body = kept.join('\n');
    }
    body = escapeCurrency(body);
    // 图片：记下要转换的文件，并把链接改成 .webp
    body = body.replace(/(!\[[^\]]*\]\()(<?)([^)>\s]+\.(?:png|jpe?g))(>?)/gi, (all, pre, lt, p, gt) => {
      if (/^https?:/.test(p)) return all;
      const rel = decodeURIComponent(p).replace(/^\.\//, '');
      if (!fs.existsSync(path.join(src, rel))) {
        console.warn(`  ${note.file}: 找不到图片 ${rel}`);
        return all;
      }
      images.add(rel);
      return `${pre}${lt}./${destRel(rel)}${gt}`;
    });
    const fm = buildFrontmatter(data, note, col, body);
    const out = `---\n${stringify(fm, { lineWidth: 0 })}---\n\n${sequenceNote(data)}${body.trimEnd()}\n`;
    fs.writeFileSync(path.join(dest, `${note.slug}.md`), out);
    totalNotes++;
  }

  // 转换图片（并发 8）
  const queue = [...images];
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let rel; (rel = queue.pop()); ) {
      const from = path.join(src, rel);
      const to = path.join(dest, destRel(rel));
      fs.mkdirSync(path.dirname(to), { recursive: true });
      await sharp(from).resize({ width: IMG_MAX_WIDTH, withoutEnlargement: true }).webp({ quality: IMG_QUALITY }).toFile(to);
      bytesIn += fs.statSync(from).size;
      bytesOut += fs.statSync(to).size;
    }
  }));
  totalImages += images.size;
  console.log(`${col.topic}: ${notes.length} 篇，${images.size} 张图`);
}

const mb = (n) => (n / 1048576).toFixed(1) + ' MB';
console.log(`完成：${totalNotes} 篇笔记，${totalImages} 张图（${mb(bytesIn)} → ${mb(bytesOut)}）`);
if (staleSummaries.length) {
  console.log(`以下 ${staleSummaries.length} 篇没有可用的英文摘要（新增，或中文摘要已变），需要更新 scripts/summaries-en.json：\n  ${staleSummaries.join(' ')}`);
}
