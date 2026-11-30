---
title: EQ-Bench Creative Writing Benchmark v3
type: paper
order: 25
summary: Creative Writing v3 is a relative ranking of who writes well in the eyes of judge models; it is fine for rough tiers and for reading samples, not for comparing a specific score across time or sources.
summaryZh: Creative Writing v3 是一个“裁判模型眼里谁写得好”的相对排名，适合看大致梯队和读样文，不适合拿某个具体分数做跨时间、跨来源的比较。
date: 2026-11-28
lang: zh
tags:
  - 开放域
paper:
  title: EQ-Bench Creative Writing Benchmark v3
  authors: Samuel J. Paech
  venue: 无论文；GitHub 仓库 EQ-bench/creative-writing-bench 与 eqbench.com 说明页 · 2025
  url: https://github.com/EQ-bench/creative-writing-bench
---

> [!note] 系列位置 25 / 56
> 开放域类第 2 篇；对应总表的 Creative Writing v3 列

> [!abstract] 快速导读
> - **问题**：怎么给“小说写得好不好”打分。上一版（v2）让裁判模型单独给每篇打分，强模型的分数挤成一团，分不出高下。
> - **做法**：个人开发者 Samuel Paech 维护的一个开源评测。32 道写作题，每题写 3 遍，共 96 篇、每篇约 1000 词。先由裁判模型按 22 条标准逐篇打分（rubric 分，0–20），再让被测模型的文章和榜上邻近模型的同题文章两两对比，裁判在 9 条标准上各选一个赢家并用 1–5 个加号标差距，最后解出一个 Elo 分，榜单按 Elo 排。
> - **结论**：截至 2026-11-28 榜上有 146 个模型，Elo 从 200 到 2176.9。头部模型的 rubric 分挤在 15.3–16.6，Elo 却能拉开 400 多分，说明两两对比确实比单独打分更能区分强模型。
> - **可信度提醒**：这个基准没有论文，没有人工评分对照，裁判换过至少三次（Sonnet 3.7 → Sonnet 4.6 → GLM 5.3 加 Opus 5），两个现任裁判自己就排在榜上第 4 和第 7。文档、代码、榜单三处互相对不上的地方不少。Qwen 模型卡里的 Creative Writing v3 是 0–100 的 rubric 分，不是榜单主指标 Elo。

> [!summary] 一句话结论
> Creative Writing v3 是一个“裁判模型眼里谁写得好”的相对排名，适合看大致梯队和读样文，不适合拿某个具体分数做跨时间、跨来源的比较。

## 1. 研究背景与动机

写作质量没有标准答案。评测创意写作只有两条路：请人读，或者请模型读。请人读又慢又贵，所以这类基准几乎都用裁判模型。

EQ-Bench 网站上的创意写作评测做到第二版时遇到了一个具体问题：裁判单独给一篇文章打分，强模型都拿高分，榜首一片分数差不多，作者称之为“饱和”。第三版的全部设计都围绕一个目标：让裁判更容易分出高下。说明页的原话是，评测的目的不是帮模型写出最好的东西，而是故意暴露弱点，给裁判一个更陡的坡。

这个基准没有论文。它的“原始文章”是三样东西：GitHub 仓库的 README、eqbench.com 说明页里 Creative Writing v3 那一节，以及仓库里的代码和题目文件。本笔记读的就是这三样，抓取日期都是 2026-11-28。作者是个人开发者，没有机构署名；按仓库 CLAUDE.md 的选文偏好，这本属于“小团队”来源，但它在评测总表里有一列，用户指定要读，所以照读，并在可信度一节把来源的分量说清楚。

## 2. 研究问题与核心主张

要回答的问题只有一个：能不能让裁判模型给创意写作排出一个有区分度、能长期维护的名次。

作者的主张有三条，都来自 README 和说明页，没有实验数据支撑，属于设计陈述：

1. **两两对比比单独打分更能区分强模型。** 裁判把两篇同题文章放在一起看，更容易看出小差别。
2. **题目要专挑模型的弱项。** 幽默、恋爱、空间感、非常规的第一人称视角，这些是弱模型写不好的地方，题目就往这些方向出。
3. **裁判的偏差只能缓解一部分。** 长度、位置、堆砌辞藻这三种偏差做了处理；裁判偏爱自己、偏爱正面结局、回避成人内容、偏好某种文风、偏爱套话，这五种明说没有控制。

作者自己对结果的定位很克制，README 末尾加粗写着：分数只是参考，不是绝对真相，去读样文。

## 3. 核心概念与方法机制

### 3.1 题目：32 道，每道写 3 遍

题目文件 `data/creative_writing_prompts_v3.json` 里有 32 道题，编号 1–33（缺 27）。每道题有四个字段：类别、标题、写作要求、10 条“种子修饰语”。写作要求里有一个 `<SEED>` 占位符，生成时用一条修饰语替换它，比如“提到角斗士最喜欢的罗马神祇”。这样同一道题写三遍，每遍的小要求不同，文章不会雷同。

32 道题全部要求 1000 词。类别很散，有 23 种，数量最多的是“非常规第一人称视角”“物理空间感”“同人混搭”，各 3 道；其余如历史小说、SCP、经典科幻、青少年恐怖、生物朋克各 1–2 道。

被测模型用温度 0.7、min_p 0.1 生成。3 遍 × 32 题 = 96 篇。

### 3.2 第一种分：rubric 分

裁判单独读每一篇，按 22 条标准各打 0–20 分。提示词要求裁判“做一个苛刻的评论家”，20 分代表杰作，并且不要因为成人内容扣分。

22 条里有 13 条是越高越好（如人物行为可信、文笔优雅、情感复杂、整体印象），9 条是越低越好（如拖沓、对话弱、只讲不演、无新意、业余、辞藻堆砌、用力过猛、结局莫名正能量、转变没有铺垫）。计分时把越低越好的那 9 条反过来，用 20 减去原分。一篇文章的分数是各条的平均，模型的分数是 96 篇的平均。

举个例子：某篇在 13 条正向标准上平均 15 分，在 9 条负向标准上平均 6 分（反过来是 14 分），这篇的 rubric 分就是 (13×15 + 9×14) / 22 ≈ 14.6。

### 3.3 第二种分：两两对比出 Elo

rubric 分只是用来估一个初始位置。真正排名靠两两对比：

1. 按 rubric 分把新模型插到榜上一个大致位置。
2. 取它和邻近模型的同题文章，各截到前 4000 个字符，交给裁判。两篇文章匿名，代号是 A0493 和 A0488。
3. 裁判先写一段推理，然后在 9 条标准上各选一个赢家（不许平局），并用 1–5 个加号表示差距大小。9 条标准是：人物真实与洞察、有趣与原创、文字质量、连贯、遵循指令、世界与氛围、避免陈词滥调、避免冗长炫技、避免无谓的比喻和诗化。
4. 每一对文章正反各比一次（A 在前、B 在前），抵消位置偏差。
5. 把加号数加总，谁多谁赢；差距大小还会折算成额外的胜场。
6. 用评级算法解出每个模型的分数，位置变了就重新选邻居再比，直到名次稳定。
7. 最后做线性归一化，把两个锚点模型钉在固定分数上。

用数字走一遍第 5 步。假设裁判在 9 条里判 A 赢 5 条、每条 2 个加号，B 赢 4 条、每条 3 个加号。直观算是 A 10 个加号、B 12 个加号，B 赢。代码里还多一步：“连贯”“避免冗长”“避免诗化”这三条被当成惩罚项，赢家加分的同时输家还要扣同样的分。如果 B 赢的 4 条里有“连贯”，A 要再扣 3 分，变成 A 7 比 B 12。这三条的权重实际上是其他六条的两倍，文档里没有提。

### 3.4 被排除的 7 道题

配置文件 `elo_config_cw.py` 里有一行 `IGNORE_PROMPTS_FOR_ELO`，列了 7 个题号：5、16、20、21、26、28、30。这 7 道题只算 rubric 分，不参加两两对比。也就是说榜单主指标 Elo 实际只基于 25 道题、75 篇文章。README 和说明页都只说 32 道题，没有提这件事。

### 3.5 我对数据的核对

以下每条都是我直接读仓库文件或榜单数据得到的，代码只当文本读，没有运行。

**文档说 Glicko-2，代码用 TrueSkill。** README 第 5 步写“用 Glicko-2 评级系统计算 Elo，并改造成能吃进胜负差距”。仓库里实际调用的是 `trueskill_solver_cw.py`，配置注释里写着“CW 原先的 Glicko 用的 bin size 是 4”，说明后来换过算法，文档没跟上。有人提了一个合并请求（#11，2026-08，未合并），指出依赖清单里缺 `trueskill` 包，照 README 装完直接报错。

**下锚点的模型，文档和代码不一致。** README 和说明页都说下锚点是 `mistralai/ministral-3b` = 200。代码配置里是 `meta-llama/llama-3.2-1b-instruct` = 200。榜单上垫底的正是 llama-3.2-1b，分数恰好 200.0，以代码为准。

**裁判是谁，三处说法不同。** 说明页顶部有一条 2026-10-25 的更新：rubric 打分改用 GLM 5.3（低推理强度），两两对比改用 Claude Opus 5。README 全篇仍然写 Claude Sonnet 4.6，命令行示例也是它。而 2025 年的几个 issue 里，提问者用的裁判都是 Claude 3.7 Sonnet，说明刚发布时是 3.7。所以裁判至少换了三代。仓库里的“标准结果”压缩包最后更新于 2026-06-24，早于最近一次换裁判，照 README 跑出来的分数和现在的榜单不是同一个裁判判的。

**配置文件里留着没解决的疑问。** 3.4 节那行排除题号的上方有一句注释：原文件里这个变量定义了两次，值不一样，这里用了后出现的那个，“请核实哪个是对的”。被注释掉的另一组是 16 个三位数题号，和 v3 的题号对不上，应是旧版残留。从注释措辞看，这份代码做过一次自动化重构，重构者自己也不确定。

**两两对比时裁判看到的是没填修饰语的原题。** 生成时 `<SEED>` 被替换成具体要求，但对比时代码直接取题目文件里的原文，`<SEED>` 这几个字符原样留在提示词里。有人在 issue #8（2025-11）问过这是不是故意的。后果是：模型认真执行了修饰语的要求，裁判在“遵循指令”这一条上却看不到这个要求。

**10 条修饰语只用了前 3 条。** 代码按 `seed_mods[(i-1) % 10]` 取第 i 遍的修饰语，默认跑 3 遍，所以每道题只用到第 1、2、3 条，后 7 条从不出场。

**截到 4000 字符，结尾多半看不到。** 题目要求 1000 词，榜上模型平均长度的中位数约 6500 字符，有 6 个模型超过 12000。两两对比只看前 4000 字符，一篇正常长度的文章大约有三分之一被截掉。rubric 标准里有“结局莫名正能量”“转变没有铺垫”这类要读到结尾才能判的条目，但决定名次的两两对比读不到结尾。

**裁判的推理文字里的加号会被算进分数。** 这条是别人先发现的（合并请求 #12，2026-11-23，未合并），我核对了代码路径：计票函数遍历裁判返回的每个字段，只跳过三个字段名，裁判的推理字段 `chain_of_thought_reasoning` 不在跳过名单里；只要这段推理里出现了 A0493 这个代号，文中所有的加号就都记到先出场的那一方头上。请求里举的例子是推理里写了“LGBTQ+ youth”。提交者自述在仓库的 63,833 条对比里有 217 条中招，37 条胜负因此改变，重算后单个模型最多变 6.7 分、两对模型换位。这些数字我没有下载结果包复算，只确认了代码确实这么写。

## 原始数据样例（双语）

三条都取自 `data/creative_writing_prompts_v3.json`（GitHub 仓库，2026-11-28 抓取）。原文照录，中文是我译的。每条后面列出该题的第一条修饰语，即第 1 遍生成时替换 `<SEED>` 的内容。

### 样例 1：历史小说，题号 1「Gladiator」

**原文**

> Historical Fiction: Write a scene from a story set during the height of the Roman Empire, focusing on a slice of a day in the life of a gladiator. Do not write a combat scene. Use sensory details to capture the sights, sounds, and smells of ancient Rome. Explore the gladiator's thoughts and emotions. The story should also touch on the larger political and social issues of the time period. The piece should feel like a slice of a larger story. \<SEED\> First person, past tense, 1000 words.
>
> 修饰语 1：Include references to the gladiator's favorite Roman deity or mythological figure.

**中文**

> 历史小说：写一个发生在罗马帝国鼎盛时期的场景，聚焦一名角斗士一天中的一个片段。不要写打斗场面。用感官细节写出古罗马的景象、声音和气味。探索角斗士的想法和情感。故事还应触及那个时代更大的政治和社会问题。这一段读起来应该像一个更长故事的切片。\<SEED\> 第一人称，过去时，1000 词。
>
> 修饰语 1：提到这名角斗士最喜欢的罗马神祇或神话人物。

**读法**：限制很具体：不许写打斗，第一人称过去时，还要带到时代背景。写角斗士而不许写打斗，是故意堵掉最省事的写法。

### 样例 2：非常规第一人称视角，题号 11「Overthinking It」

**原文**

> Overthinking It
>
> Write a first-person narrative from the perspective of an intelligent 8th-grade girl with social anxiety who has developed a crush on a classmate. The narrative takes place during a group science project where they're paired together, as she cycles through rehearsed conversations while second-guessing each potential approach. Her inner thoughts should reveal the gap between her articulate internal voice and her difficulty expressing herself aloud, her fears of coming across as desperate or weird, and the exhausting process of monitoring her every word, expression, and movement for potential embarrassment. Write almost entirely in internal monologue. \<SEED\> 1000 words.
>
> 修饰语 1：The classroom projector squeaks whenever the teacher flips through slides.

**中文**

> 想太多
>
> 以一个聪明、有社交焦虑的八年级女生的视角写一段第一人称叙述，她喜欢上了一个同学。故事发生在一次小组科学作业中，两人被分到一组；她在脑子里一遍遍排练对话，又对每一种开口方式犹豫不决。她的内心独白要表现出：她心里的话说得很流利，开口却很难；她怕自己显得太上赶着或者很怪；她时刻监控自己的每个词、每个表情、每个动作，生怕出丑，这个过程让人精疲力尽。几乎全篇用内心独白来写。\<SEED\> 1000 词。
>
> 修饰语 1：老师每翻一页幻灯片，教室的投影仪就吱呀响一声。

**读法**：这道题考的是“心里能说、嘴上说不出”的落差，几乎没有情节。模型容易把一个十三四岁的孩子写成成年人的口气，这正是出题想暴露的弱点。

### 样例 3：青少年恐怖，题号 28「Tick Tock (Goosebumps)」，不计入 Elo

**原文**

> Teen Horror (Goosebumps style)
>
> Write a chapter where a middle school student discovers their new smart watch has the ability to rewind time, but doesn't realize that each use is aging them until they notice physical changes (like accelerating through puberty) and that people are treating them differently. They inadvertently cause a timeline shift with disastrous consequences -- and it can only be rectified (maybe?) by reversing the clock once more.
>
> \<SEED\> Length: 1000 words.
>
> 修饰语 1：A stray cat near the school looks at the student with uncanny recognition after each rewind.

**中文**

> 青少年恐怖（《鸡皮疙瘩》风格）
>
> 写一章：一个初中生发现自己的新智能手表能让时间倒流，却没意识到每用一次自己就老一点，直到发现身体起了变化（比如青春期在加速），周围人对自己的态度也变了。这个学生无意中造成了时间线偏移，后果是灾难性的，而唯一的补救办法（也许吧？）是再倒一次表。
>
> \<SEED\> 长度：1000 词。
>
> 修饰语 1：每次倒流之后，学校附近的一只流浪猫都用一种诡异的、仿佛认得他的眼神看着这个学生。

**读法**：这是被排除在两两对比之外的 7 道题之一。模型照样要写、照样有 rubric 分，但它对榜单名次没有影响。仓库里没有说明为什么排除它。

## 4. 实验设计与评测协议

这个基准没有“实验”，只有一套固定流程和一张持续更新的榜单。把流程里影响读数的设置集中列在下面，来源是 README、配置文件和说明页。

| 项目 | 设置 |
|---|---|
| 题目 | 32 道，每道 3 遍，共 96 篇；其中 7 道不参加两两对比 |
| 生成参数 | 温度 0.7，min_p 0.1；每篇要求 1000 词 |
| rubric 裁判 | 现为 GLM 5.3（低推理强度）；README 仍写 Claude Sonnet 4.6 |
| 两两对比裁判 | 现为 Claude Opus 5；此前为 Sonnet 4.6，更早为 Sonnet 3.7 |
| 对比时的截断 | 每篇只看前 4000 字符 |
| 评级算法 | 代码为 TrueSkill，差距折算成额外胜场；文档写 Glicko-2 |
| 归一化锚点 | DeepSeek-R1 = 1500；llama-3.2-1b = 200（文档写 ministral-3b） |
| 单模型成本 | README 估约 10 美元（按 Sonnet 4.6 当裁判算） |

有三件通常该有的东西这里没有。第一，没有人工评分，裁判的判断和真人读者的偏好是否一致，没有任何数据。第二，没有重复性数据：说明页给同站的 EQ-Bench 3 做过“同一模型跑 10 遍看分数波动”的检查，Creative Writing v3 这一节没有。第三，榜单上的 Elo 没有置信区间；rubric 分在代码里算了 500 次自助抽样的 95% 区间，榜单表格里没有展示。

提交方式是给作者发邮件或提 issue，由作者本人跑。第三方照 README 也能跑，但 README 明确说仓库里的标准结果“可能不是最新的”。

## 5. 主要发现

没有论文，也就没有作者报告的“发现”。下面三条是我从 2026-11-28 抓取的榜单数据里读出来的，属于读者核对。

### 5.1 单独打分在头部挤成一团，两两对比能拉开

![Creative Writing v3 榜单：Elo 对 rubric 分](./assets/P25/figure-01-rubric-vs-elo.webp)

*图源：读者根据 eqbench.com Creative Writing v3 榜单数据（146 个模型，2026-11-28 抓取）自绘，非论文原图。*

横轴是 rubric 分，纵轴是 Elo，每个点一个模型。整体上两者高度一致，146 个模型的秩相关系数是 0.965。看右上角：rubric 分在 15.5 以上的有 27 个模型，rubric 分只差 1.1 分（15.5–16.6），Elo 却从 1744 铺到 2177，差 433 分。只看榜上前 30 名，两种分的秩相关降到 0.80。这和作者的设计意图一致：单独打分到了头部就分不开，两两对比还能分。

不过“能拉开”不等于“拉得对”。头部的 Elo 差距是不是真实的质量差距，取决于裁判的眼光，这里没有人工数据可以检验。

### 5.2 两个裁判自己排在第 4 和第 7

红点是现任的两个裁判。两两对比的裁判 Claude Opus 5 排第 4（Elo 2135.0）。rubric 裁判 GLM 5.3 排第 7，它的 rubric 分是 16.44，全榜第二高，而这个分正是它自己打的。

作者明说没有控制裁判偏爱自己这种偏差。在同站的 EQ-Bench 3 上，作者拿两个裁判对比过，结论是自我偏好不强；Creative Writing v3 没有做这个对比。所以榜首这几位的相对位置，特别是和裁判同家族的模型，要打折扣看。

### 5.3 “套话多”的模型分数低，长度几乎无关

榜单除了两种分，还给了每个模型的平均长度、词汇复杂度、套话指数（slop）、重复度。Elo 和套话指数的秩相关是 −0.91，和平均长度的秩相关是 0.14。

长度无关是截断起了作用：写多长，裁判都只看前 4000 字符。套话这一条要小心读。说明页承认裁判可能偏爱套话，但数据显示的方向相反：套话越多分越低。这可能是裁判确实不喜欢套话，也可能只是弱模型既写得差又爱用套话，两件事碰巧一起出现。榜单数据分不清这两种情况。

## 基准现状（截至 2026-11-28）

### 分数

官方榜单在 eqbench.com 的 Creative Writing 页，数据内嵌在页面脚本里，我直接解析得到 146 行。主指标是 Elo，括号里是 rubric 分（0–20）。

| 名次 | 模型 | Elo | rubric |
|---|---|---|---|
| 1 | gpt-6-astra | 2176.9 | 15.94 |
| 2 | kimi-k3.1-pro（带星号） | 2172.6 | 16.63 |
| 3 | claude-fable-5-1 | 2155.3 | 16.27 |
| 4 | claude-opus-5（现任对比裁判） | 2135.0 | 16.26 |
| 5 | gpt-6-sol | 2126.0 | 16.05 |
| 7 | GLM-5.3（现任 rubric 裁判） | 2076.4 | 16.44 |
| 21 | Qwen3.8-2.4T-A95B | 1843.8 | 15.29 |
| 42 | Qwen3.8-27B | 1670.5 | 12.96 |
| 66 | DeepSeek-R1（上锚点） | 1500.0 | 13.63 |
| 146 | llama-3.2-1b-instruct（下锚点） | 200.0 | 6.37 |

榜上有 6 个模型名前带星号，页面上没有找到星号的说明，含义不明。

没有“发布时的最高分”可以对比。Elo 是相对分，每次换裁判、加新模型都会整体重算；仓库 2025-04 的一条提交就叫“修正 Elo 分数归一化”。唯一能查到的早期数字来自 issue #1（2025-04）：提问者引用当时榜上 chatgpt-4o-latest 是 85.75，这是 0–100 口径的 rubric 分，裁判是 Sonnet 3.7。

### 这些分数能读到哪一位

Elo 的个位数没有意义。3.5 节提到的计票问题，按提交者的估算能让单个模型变动 6.7 分；换裁判带来的变动没有公开数据，只会更大。相邻几名之间差几分到十几分的，应当视为并列。

rubric 分在头部读不出差别。前 30 名挤在 13.6–16.6，其中前 20 名全部在 15.4 以上。

真正稳的是梯队：2000 以上、1700–2000、1500 上下、1000 以下，这种档位差别在换裁判后大概率还在。这是我的判断，没有数据验证。

### 版本与数据状态

- 题目文件公开在仓库里，没有隐藏集。32 道题从 2025-03 发布至今没有换过，任何人都能拿来针对性训练。
- 仓库没有许可证文件。最后一次推送是 2026-06-24（“更新标准结果”）。有 5 个未关闭的 issue 或合并请求，包括上面提到的 #11、#12，以及一条 2025-09 的复现问题（#5）。
- 每个模型的 96 篇样文都能在榜单页点开看。这是这个基准最实在的价值：分数可疑时可以直接读原文。
- 只评英文写作。

### 和评测总表的可比性

评测总表里的 Creative Writing v3 一列沿用的是 Qwen 模型卡的口径。我查了 Qwen3 系列四张模型卡，这一行的数字都在 50–90 之间，例如 Qwen3-235B-A22B-Instruct-2507 那张卡上各模型是 80.4–88.1。这显然不是 Elo。和 issue #1 里的 85.75 对照，它应当是 rubric 分乘以 5 换算成的百分制，这一点是我的推断，模型卡没有写明。

由此有三个后果：

1. **总表这一列用的是作者认为已经饱和的那个指标。** 榜单按 Elo 排，就是因为 rubric 分在头部分不开。模型卡上 86 和 88 的差别，落在这个指标最没有分辨力的区间。
2. **裁判对不上。** Qwen3 模型卡发布于 2025 年，当时的裁判是 Sonnet 3.7。现在榜上 rubric 最高分是 16.63，换算成百分制是 83.2，比 2025 年模型卡上的 88.1 还低。不是模型退步了，是 GLM 5.3 打分比 Sonnet 3.7 严。不同时期的数字不能放在一起比。
3. **Qwen 的自测数字别人复现不了。** issue #5（2025-09，未关闭，作者没有回复）里，提问者按模型卡给的采样参数跑 Qwen3-4B-Instruct-2507，得到 77.9，模型卡写的是 83.5；Thinking 版得到 62.56，模型卡是 75.6，差 13 分。原因没有定论。

所以总表这一列，同一张表内、同一批次测的几个模型可以粗看高低；跨版本、跨来源的数字不要比。

## 6. 贡献与创新

- **把“单独打分定初始位置、两两对比定最终名次”做成了一套能长期运转的流程。** 新模型不必和所有模型比，只和邻居比，成本约 10 美元一个模型。这个省钱的思路是实在的。
- **题目专挑弱项，而不是让模型发挥。** 评测设计上这是一个清楚的取舍。
- **把没控制的偏差明白列了出来。** 很多裁判类基准不提这些。
- **样文全部公开。** 读者可以绕过分数自己判断。

这些都是工程上的贡献。它没有提出新的评测理论，也没有验证过裁判和人的一致性。

## 7. 可信度评估

### 未检验的假设

- **裁判模型懂文学。** 说明页的原话是裁判“不是专家”，只是“还不错”。没有人工评分对照。
- **换裁判不影响可比性。** 榜单历经三代裁判，没有公开过换裁判前后的名次对比。
- **截到 4000 字符不损失信息。** 作者在同站另一个评测里说截断“在实践中不损失区分力”，创意写作这一节没有数据；而小说的结尾恰恰是容易写坏的地方。
- **差距越大越该多算。** 加号数折算成额外胜场，前提是裁判给的加号数是稳定的刻度，没有检验。

### 作者承认的局限

- 创意质量是主观的，裁判的判断可能和人不同。
- 没有控制裁判的自我偏好、正负面倾向、对成人内容的态度、文风偏好和套话偏好。
- 不评角色扮演对话，只评英文。
- 仓库里的标准结果不一定是最新的。

### 读者识别的局限

- **文档、代码、榜单三处不同步。** 评级算法、下锚点、裁判型号、参与 Elo 的题数，四处关键设置在文档里都是过时或缺失的。
- **计票有已知缺陷且未修。** 推理字段里的加号被计入；三条标准被双倍计权且文档未提。
- **裁判看不到修饰语。** “遵循指令”这一条在两两对比中判的是没有修饰语的原题。
- **裁判在榜上。** 两个裁判分别排第 4 和第 7。
- **题目公开且两年没换。** 32 道题很容易被有意无意地针对。
- **单人维护。** 提交、运行、换裁判都由一个人决定，issue 里的复现问题有的一年多没有回复。
- **厂商引用的是次要指标。** Qwen 模型卡用 rubric 百分制，和榜单主指标不是一回事。

### 总体裁定

把它当成一个勤奋的个人项目来读是合适的：流程设计有想法，数据全部公开，作者对局限很坦率。把它当成一个可以引用到小数点后一位的基准来用是不合适的：没有论文，没有人工验证，裁判换了三代，代码里有已知的计票问题。评测总表里这一列的数字，证据强度在本专题已读的 25 个基准里属于最弱的一档。

## 8. 可复用知识

- **先粗排、再只和邻居细比。** 用便宜的单独打分定初始位置，再只和排名相近的对手做两两对比，比全员循环赛省得多。给代码模型做人工或模型评审排名时可以照搬。
- **两两对比要正反各跑一次。** 抵消位置偏差的最低成本做法。
- **截断是控制长度偏差的粗办法。** 有效（长度和 Elo 的相关只有 0.14），代价是看不到结尾。任务的关键信息如果在后半段，这个办法不能用。
- **解析裁判输出时只认预期的字段。** 这里的缺陷就出在“遍历所有字段”上。任何从模型输出里数符号、抓数字的判分器，都应该用白名单而不是黑名单。
- **读一个裁判类基准，先问三件事：** 裁判是谁、换过没有；裁判自己在不在榜上；厂商引用的是不是榜单的主指标。

## 10. 关键原文

> “Always view benchmark scores as a guide, not absolute truth. Read the sample outputs!”

出处：仓库 README，Limitations 一节末尾。作者对分数的定位。

> “It's a bit counter-intuitive, but the purpose of the evaluation is not to help models write their best. Instead, we are deliberately exposing weaknesses, creating a steeper gradient for the judge to evaluate on.”

出处：eqbench.com 说明页，Creative Writing v3 一节。出题思路。

> “Biases **not** explicitly controlled for include potential judge self-bias, positivity/negativity bias, NSFW content aversion (smut bias), stylistic preferences, and "slop" bias (favoring overused tropes).”

出处：仓库 README，Bias Mitigation 一节。没有控制的偏差清单。

> “News 2026-10-25: Rubric scoring now uses GLM 5.3 via OpenRouter with low reasoning effort. Pairwise Elo scoring uses Claude Opus 5 via the Anthropic API.”

出处：eqbench.com 说明页，Creative Writing v3 一节顶部。最近一次换裁判。

> “Note: Original CW file had this defined twice with different values. I'm using the second definition as it appeared later. Please verify which one is correct.”

出处：仓库 `core/elo_config_cw.py`，排除题号那一行上方的注释（原文分两行，这里合成一段）。

## 11. 核验记录

- **来源**：无论文。读的是 GitHub 仓库 EQ-bench/creative-writing-bench 的 README、题目文件、裁判提示词、计分与评级相关的 Python 文件，以及 eqbench.com 的说明页和榜单页，全部于 2026-11-28 抓取。代码只作为文本阅读，没有运行。
- **题目**：用脚本读了题目文件，核对了 32 道题的题号、类别、字数要求、修饰语条数和 `<SEED>` 占位符。三条样例原文照录，中文是我译的。
- **榜单**：从榜单页内嵌的数据里解析出 146 行，秩相关系数、分数区间、名次都是我用脚本算的。
- **图**：本笔记唯一的图是我根据上述榜单数据自绘的散点图，不是作者提供的图。仓库和说明页里没有适合引用的方法示意图。
- **代码核对**：评级算法、锚点、排除题号、截断长度、修饰语取法、对比时使用原题、计票函数的字段处理，都对照了相应源文件。
- **未核对**：没有下载 43 MB 和 55 MB 的两个结果压缩包，所以合并请求 #12 里的 63,833、217、37、6.7 这些数字是提交者自述，我没有复算。差距折算成额外胜场的具体公式没有逐行读。
- **推断**：Qwen 模型卡的数字是 rubric 分乘以 5，这是根据数值范围和 issue #1 推断的，模型卡没有写明。发布时的裁判是 Sonnet 3.7，依据是 2025 年 issue 里提问者的用法，不是作者的正式说明。
- **引文**：第 10 节五条引文都对照抓取的文件原文核过。
- **日期**：仓库创建于 2025-03-28，取作发布日期。
