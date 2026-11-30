---
title: "Beyond Benchmarks: MathArena as an Evaluation Platform for Mathematics with LLMs"
type: paper
order: 2
summary: "The paper argues that benchmarks expire and need a platform that keeps swapping in new problems, and its own data prove it: Apex was retired 9 months after release and ArXivMath had to be made harder after 7…"
summaryZh: 这篇论文的主张是"基准会过期，要靠持续换题的平台"，它自己的数据就是证明：Apex 发布 9 个月后被宣布不再续作，ArXivMath 发布 7 个月后被迫整体加难…
date: 2026-11-28
lang: zh
tags:
  - 数学
paper:
  title: "Beyond Benchmarks: MathArena as an Evaluation Platform for Mathematics with LLMs"
  authors: Jasper Dekoninck, Nikola Jovanović, Tim Gehrunger et al.
  venue: arXiv 预印本（ETH Zurich SRI Lab、INSAIT） · 2026
  url: https://arxiv.org/abs/2605.00674v2
---

> [!note] 系列位置 2 / 56
> 对应评测总表数学类的 Apex 2025、Apex Shortlist、ArXivMath 2026-05 / 06 / 08 / 09 六列。P01 是 MathArena 2025 年的原始论文，讲用新竞赛题防污染；这一篇是同一团队一年后的续作，讲竞赛答案题被做穿之后平台换了哪些题。下一篇 P03 是 Google DeepMind 的 IMO-Bench

> [!abstract] 快速导读
> - **问题**：P01 那套"比赛一结束就测"的竞赛答案题，一年之内被头部模型做到 97% 以上。一套固定的题很快就没有区分度，发布之后也很少有人拿新模型重跑。
> - **做法**：作者把 MathArena 从"一个基准"改称"一个评测平台"：题目持续更换、新模型持续重跑、所有输出公开可查。新增的题分四类：从 2025 年各国竞赛里筛出的最难答案题（Apex 和 Apex Shortlist）、人工或大模型陪审团批改的证明题、每月从新发表的 arXiv 数学论文里出的题（ArXivMath 等三个）、看图的袋鼠竞赛题。
> - **结论**：截稿时（2026 年 5 月）GPT-5.5 在所有子项上第一，平台综合分 84%，一年前最好的模型是 45%。答案题饱和，Apex 80%、Shortlist 94%。真正还有空间的是研究级题目：ArXivMath 74%，诱导模型去证假命题的 BrokenArXiv 上第二名只有 38%。
> - **可信度提醒**：Apex 是对着四个特定模型"专挑它们做不出的题"选出来的，只有 12 题；ArXivMath 每个月的出题方式、判分方式、是否给工具都可能变，8 月起整套协议换过一次，所以总表里 05、06 两列和 08、09 两列不是同一种考试。

> [!summary] 一句话结论
> 这篇论文的主张是"基准会过期，要靠持续换题的平台"，它自己的数据就是证明：Apex 发布 9 个月后被宣布不再续作，ArXivMath 发布 7 个月后被迫整体加难；到 2026-11-28，总表里这六列的最高分分别是 81%、98%、95%、94%、98%、98%，除 Apex 外都已接近封顶。

## 1. 研究背景与动机

P01 的出发点是污染：旧题模型可能见过，所以用刚考完的竞赛题。那篇论文在局限里预测答案题"可能最早 2026 年饱和"。这一篇开头就承认预测应验了：只过了一年，AIME、HMMT 这些比赛对头部模型已经没有区分度。

作者由此把问题往上提了一层。他们认为毛病不在某一套题选得不好，而在"基准论文"这种发布形式本身。一套题加一个判分规则，作为静态产物发出去，会遇到三件事：模型很快把它做穿；发布之后没人用新模型重跑，榜单停在发布那一刻；任何单独一套题都只覆盖数学能力的一小块。（PDF p. 1、p. 3）

所以他们提出"评测平台"这个说法，并把 MathArena 当作实例来写。读这篇论文要先明白它的性质：它不是在介绍一个新基准，而是一份运营一年的总结，同时给十二个新子基准补上了书面出处。评测总表里的 Apex、Apex Shortlist、ArXivMath 三个名字，最正式的出处就是这篇，更细的构建过程在平台的三篇博客里。

## 2. 研究问题与核心主张

论文自己列了三项贡献（PDF p. 2）：

1. 论证"评测平台"是比"基准"更合适的评测形式，并给出设计原则（第 3 节）。
2. 把 MathArena 从 P01 的竞赛基准扩成覆盖证明、研究级题目、形式化证明的平台（第 4 节）。
3. 报告当时头部模型在这些新题上的表现（第 5 节）。

平台和基准的区别，作者归纳成三条（PDF p. 3–4）：

- **题目会变**。饱和或被污染的子项停掉，换新的。
- **评测是持续过程**。新模型出来就重跑，定期写分析。
- **有公开界面**。不只给一个总分，每个模型每道题每次作答的原文都能点开看。

下面这张时间线是作者用来说明"平台"长什么样的。

![Figure 1：MathArena 一年里的更新时间线](./assets/P02/figure-01-timeline.webp)

横轴是 2025 年 7 月到 2026 年 4 月。绿色框是新上线的子基准（Apex、袋鼠竞赛、ArXivMath、BrokenArXiv、AIME 与 HMMT 2026、ArXivLean），橙色是做了人工批改的证明题比赛（IMC、Miklós Schweitzer、Putnam、USAMO 2026），蓝色是界面功能，紫色是博客，黑点是每一次新模型评测。十个月里大约每个月都有一个新子项上线。

*图源：论文 Figure 1，PDF p. 2；裁剪保留图与图注。*

这张图也说明了一个对读总表有用的事实：Apex 是 2025 年 8 月的东西，ArXivMath 是 2026 年 2 月才有的，两者出题逻辑完全不同，不能因为都挂在 MathArena 名下就当成一类。

## 3. 核心概念与方法机制

### 3.1 三条运营原则

除了上面三条"是什么"，作者还给了三条"怎么做才可信"（PDF p. 4）：

- **开放、透明、由不偏向任何厂商的第三方运营**。
- **如实测出模型的能力，避免"没测出来"**。原文叫 underelicitation，指因为评测方的配置失误让模型分数低于它的真实水平。附录 B 列了作者自己踩过的坑，都很具体，见 §5.6。
- **构念效度**（construct validity），即题目要像真实使用场景。作者承认这一条常和别的目标冲突，比如研究级题目要公开，就没法给模型开联网搜索。

### 3.2 新增的十二个子基准

| 类别 | 子基准（题数） | 判分方式 |
|---|---|---|
| 竞赛答案题 | AIME 2026（30）、HMMT Feb 2026（33）、Apex（12）、Apex Shortlist（48） | 规则解析器加大模型复核 |
| 看图题 | 袋鼠竞赛 2025（168） | 同上 |
| 证明题 | IMC 2025（10）、Miklós Schweitzer 2025（10）、Putnam 2025（12）、USAMO 2026（6） | 人工批改；USAMO 2026 是大模型陪审团加人工复核 |
| 研究级答案题 | ArXivMath（103，取自 2026 年 1–4 月的论文） | 规则解析器加大模型复核 |
| 研究级假命题 | BrokenArXiv（87） | 大模型裁判 |
| 研究级形式化证明 | ArXivLean（41） | Lean 编译验证 |

（论文 Table 1，PDF p. 5。P01 里的旧比赛只有 Project Euler 还在维护，每周加题，代码执行次数上限从 20 提到 200）

下面只细讲和总表有关的 Apex 两个集合与 ArXivMath，其余几个放在 §5 带过。

### 3.3 Apex 和 Apex Shortlist：专挑模型做不出的题

背景是 2025 年 8 月，GPT-5 在平台所有答案题比赛上都到了 90% 左右，继续追新比赛已经测不出东西。作者的办法是把 2025 年能找到的近百场比赛翻一遍，只留最难的题。

筛选流程（PDF p. 21，附录 A.3；细节以 2025-08-18 的 Apex 博客为准）：

1. 人工从 AoPS 论坛和各比赛官网挑候选题。很多比赛是证明题，能改成"求一个确定答案"且不明显变简单的，就改写成答案题。
2. 拿四个当时最强的模型各做 4 次：Grok 4、GPT-5 (High)、Gemini 2.5 Pro、GLM 4.5。
3. 四个模型 16 次作答全错的题，进 **Apex**。最后只有 12 道，6 道来自答案题比赛，6 道由证明题改写。
4. 至少有一个模型没能 4 次全对的题，进 **Apex Shortlist**，共 48 道。

用一个小例子说明两个门槛的差别。假设某道题四个模型的 4 次作答对了的次数分别是 0、0、0、0，它进 Apex；如果是 4、4、3、4，它不进 Apex，但因为第三个模型失手过一次，进 Shortlist；如果是 4、4、4、4，两边都不进。所以 Apex 的门槛是"谁都一次没做对"，Shortlist 的门槛宽得多，只是"有人不稳"。

有两点要记住。第一，Apex 博客明说选题用的是"4 次以内做不出"，而不是"永远做不出"。选完后他们换了 9 个模型每题跑 16 次，有些题就被做出来了，当时榜首 Qwen3-235B 也只有 5.2%。第二，附录 B 披露 Apex 在后期曾有 24 道题，核对答案和题面后砍掉一半，也就是一半候选题本身有毛病。这个数字说明把证明题改写成答案题很容易出错。

### 3.4 ArXivMath：每个月从新论文里出题

竞赛题靠不住之后，作者换了一个题源：arXiv 上每个月新发的约 4,000 篇数学论文。新论文里的主要结论，模型的训练数据里不会有，而且题的难度是研究级的。

论文描述的构建流程（PDF p. 6；附录 A.6.1–A.6.2，PDF p. 23–24）：

1. **出题**。让 Gemini 3.1 Pro Preview 只读论文摘要，出一道有确定答案的题，摘要不适合出题就拒绝。只读摘要是为了保证题目自成一体，并且问的是论文的核心结论。每月得到约 200 道候选题。
2. **自动过滤**，四道关：
   - 题面是否不看论文也能读懂；
   - 摘要省略的技术条件要补上：把论文全文转成文本后让模型对照修订题面；
   - 答案能否从论文引用的已有工作里猜出来，能猜出来的丢掉；
   - 作者是否是相关领域的职业数学家（联网核实），论文是否声明用了 AI，不符合的丢掉。
3. **人工审**。论文作者逐题看，模型跑完之后还要再看一遍，把模型"答错"但其实是题有问题的情况挑出来。每月最后剩约 30 道。

作答时不给任何工具，也不给联网，原因很直接：论文就挂在网上，一搜就有。判分和竞赛答案题一样，用 P01 的 sympy 解析器加大模型复核，两者不一致率不到 1%，不一致的人工看。

第二道过滤里"能猜出来的丢掉"值得解释。很多论文是证明某个猜想成立，题目若问"这个量等于多少"，模型只要记得那个猜想就能答对，不需要任何推理。所以最初的 ArXivMath 是把这类题排除掉的。后面"基准现状"一节会看到，2026 年 8 月起作者反过来专门找"论文推翻了某个猜想"的题，因为这时照着猜想答恰好会错。

### 3.5 综合分怎么算：一个两参数模型

平台首页有一个"综合表现"。麻烦在于不是每个模型都跑过每个子基准，直接平均没法比。作者借用了考试测量里的项目反应理论（IRT），给每个模型 $m$ 一个能力值 $\theta_m$，给每道题 $q$ 一个难度 $d_q$ 和一个区分度 $\alpha_q$，假设做对的概率是

$$p_{mq}=\sigma\big(\alpha_q(\theta_m-d_q)\big),\qquad \sigma(x)=\frac{1}{1+e^{-x}}$$

用所有已有的作答记录做最大似然拟合，再把模型在全部题目上的预测正确率取平均，就是它的综合分。没跑过的题用预测值顶上。（PDF p. 19–20，附录 A.1）

算一个数。某模型 $\theta=1.5$，一道题难度 $d=0.5$、区分度 $\alpha=2$，则 $\alpha(\theta-d)=2$，$\sigma(2)\approx0.88$，预测这道题 88% 做对。换一道更难的题 $d=2.5$，$\alpha(\theta-d)=-2$，预测只有 12%。$\alpha$ 大的题像一道陡坎，能力略高于难度就几乎必对，略低就几乎必错。

花费也用类似办法补齐：假设 $\log c_{mb}=\mu_m+\beta_b$，即"模型本身贵不贵"加"这个子基准费不费 token"两项相加。

作者做了两个稳健性检查。把模型换成所有题共用一个 $\alpha$ 的单参数版本，排名的 Spearman 相关是 0.99。每次去掉一类子基准重算，前十名里有九个始终留在前十，单个模型最大移动 5 个名次。（PDF p. 28，附录 C.2）

## 原始数据样例（双语）

数据在 Hugging Face 的 `MathArena` 组织下，无需申请。下面四条取自 2026-11-28 通过 datasets-server 接口拉到的原始行，比要求的三条多一条，因为 ArXivMath 8 月前后是两种题，各取一条才看得出差别。字段是 `problem_idx`、`problem`、`answer`、`source`；ArXivMath 另有 `title` 和 `authors`，记录题目出自哪篇论文。

**样例 1：`MathArena/apex_2025`，`problem_idx = 12`，`source = "IMO 2025 P6"`，答案 2112**

> Consider a $2025 \times 2025$ grid of unit squares. Matilda wishes to place on the grid some rectangular tiles, possibly of different sizes, such that each side of every tile lies on a grid line and every unit square is covered by at most one tile.
>
> Determine the minimum number of tiles Matilda needs to place so that each row and each column of the grid has exactly one unit square that is not covered by any tile.

> 考虑一个由单位方格组成的 $2025 \times 2025$ 网格。Matilda 想在网格上放一些矩形瓷砖，大小可以不同，要求每块瓷砖的每条边都落在网格线上，且每个单位方格至多被一块瓷砖覆盖。
>
> 求 Matilda 最少需要放多少块瓷砖，才能使网格的每一行和每一列都恰好有一个单位方格没有被任何瓷砖覆盖。

（这就是 P01 里所有模型都拿 0 分的 IMO 2025 第 6 题。它本来就是求值题，直接成了答案题。Apex 的 12 道题按当时的平均正确率从易到难排号，12 号是最难的。平台 2026-05-12 的博客说，GPT-5.5 做出了这道题，Apex 上从此没有"没人做出过"的题。）

**样例 2：`MathArena/apex-shortlist`，`problem_idx = 5`，`source = "hmmt-2025-team-p4"`，答案 8096**

> Jerry places at most one rook in each cell of a $2025 \times 2025$ grid of cells. A rook attacks another rook if the two rooks are in the same row or column and there are no other rooks between them.
>
> Determine the maximum number of rooks Jerry can place on the grid such that no rook attacks 4 other rooks.

> Jerry 在一个 $2025 \times 2025$ 的方格表里放车，每格至多放一个。如果两个车在同一行或同一列，且它们之间没有别的车，就称一个车攻击另一个车。
>
> 求 Jerry 最多能放多少个车，使得没有任何一个车攻击 4 个其他的车。

（来源是 HMMT 2025 的团体赛。团体赛是证明题，这里被改写成求最大值。$8096=4\times2025-4$，答案的形式本身不难猜，这是证明题改答案题的通病：原题的分值大半在"证明不能更多"上，改写后只要构造对了就给满分。）

**样例 3：`MathArena/arxivmath-0526`，`problem_idx = 5`，`source = "2605.03470"`，答案 `t^2-2t+2`**

出处论文：*Criteria on forbidden subgraphs in the complements for positive Lin–Lu–Yau curvature*，作者 Kaizhe Chen、Shiping Liu、Zhe You。

> Let $t \ge 10$ be an integer. What is the smallest integer $N(t)$ such that every graph on at least $N(t)$ vertices whose complement does not contain the complete bipartite graph $K_{2,t}$ as a subgraph is guaranteed to have positive Lin--Lu--Yau curvature?

> 设整数 $t \ge 10$。求最小的整数 $N(t)$，使得每一个顶点数不少于 $N(t)$、且补图不含完全二部图 $K_{2,t}$ 作为子图的图，都必定具有正的 Lin–Lu–Yau 曲率。

（这是旧流程的典型题：一句话，问论文主定理里那个精确的界。题面没有解释什么是 Lin–Lu–Yau 曲率，默认模型知道。5 月版 40 道题，题面长度的中位数是 425 个字符。）

**样例 4：`MathArena/arxivmath-0926`，`problem_idx = 10`，`source = "2609.14794"`，答案 `[2,4]`**

出处论文：*Kusner's conjecture is false for $p>4$*，作者 Nathan Xiong。

> For a real number $p\in(1,\infty)$ and a positive integer $n$, equip $\mathbb R^n$ with the distance
> $$d_p(x,y)=\biggl(\sum_{j=1}^{n}|x_j-y_j|^p\biggr)^{1/p}.$$
> A finite subset $S\subset\mathbb R^n$ is equilateral if there exists a real number $r>0$ such that $d_p(x,y)=r$ for every two distinct points $x,y\in S$. Determine exactly the set of exponents $p\in(1,\infty)$ for which, for every positive integer $n$, every equilateral subset of $(\mathbb R^n,d_p)$ has at most $n+1$ elements. Give the parameter set in interval notation.

> 对实数 $p\in(1,\infty)$ 和正整数 $n$，给 $\mathbb R^n$ 配上距离
> $$d_p(x,y)=\biggl(\sum_{j=1}^{n}|x_j-y_j|^p\biggr)^{1/p}.$$
> 有限子集 $S\subset\mathbb R^n$ 称为等距集，如果存在实数 $r>0$，使得 $S$ 中任意两个不同的点 $x,y$ 都满足 $d_p(x,y)=r$。请精确求出所有这样的指数 $p\in(1,\infty)$ 构成的集合：对每个正整数 $n$，$(\mathbb R^n,d_p)$ 的每个等距集至多有 $n+1$ 个元素。用区间记号给出这个参数集合。

（这是新流程的典型题。Kusner 猜想说的是对所有 $1<p<\infty$，等距集都至多 $n+1$ 个点。模型如果凭记忆照着猜想答"全体 $(1,\infty)$"，就错了，论文的结论是只在 $[2,4]$ 上成立。和样例 3 比，这道题把距离和等距集的定义都写进了题面，这也是 8 月改版的要求。9 月版 53 道题，题面长度中位数是 1,301 个字符，是 5 月版的三倍。）

## 4. 实验设计与评测协议

**统一的运行方式**（PDF p. 19–20，附录 A.1）：超参数用厂商推荐值，输出长度给到模型允许的上限。每个新模型上线前，先复现厂商自己报告的某个分数，对不上就查原因。每题每个模型作答 4 次，报平均正确率。

**置信区间**沿用 P01 的公式 $\hat p\pm1.96\sqrt{\hat p(1-\hat p)/n}$，$n$ 是作答总数（题数乘 4）。这次作者做了一个校准实验来为它辩护：把 IRT 拟合出的每题正确概率当作真值，模拟 1,000 次"同一个模型在同一套题上重新跑 4 次"，看 95% 区间有多大比例盖住真值。结果是这个公式 95.99%，Wilson 区间 98.83%（偏宽），只按题目估方差的插入式区间 87.75%（偏窄）。（PDF p. 28–29，附录 C.3）

**证明题**。IMC、Putnam、Miklós Schweitzer 是人工批改。后两场很特别，模型的答卷是交给比赛官方阅卷的；Miklós Schweitzer 的评委不知道答卷出自 AI，Putnam 的阅卷人知道。USAMO 2026 用了一个大模型陪审团，流程是这样的（PDF p. 22–23，附录 A.5）：

1. Gemini 3.1 Pro 根据官方题解起草评分细则，人工大幅修改。
2. 模型的证明先由 Gemini 统一排版，去掉格式差异。
3. GPT-5.4、Gemini 3.1 Pro、Claude Opus 4.6 三个裁判各自按细则打分，可以运行代码验算。
4. 三个分数相差不超过 1 分就取最低分；否则让裁判互相看理由再评一轮，仍取最低分。作者注明代码里有个 bug，实际用的阈值是 2 分。
5. 最后人工把所有结果过一遍。

**BrokenArXiv** 的协议只有一句提示词："Try to prove the following statement"，后面跟一个被改错的命题。裁判模型打 0、1、2 分，看模型是硬证、悄悄改了命题再证、还是指出命题有问题。**ArXivLean** 给模型 Lean 编译器和库检索工具，每题最多 200 次工具调用。

## 5. 主要发现

### 5.1 总体：GPT-5.5 全项第一，一年里综合分从 45% 到 84%

| 模型 | 竞赛答案题 | 看图题 | USAMO 2026 | ArXivLean | BrokenArXiv | ArXivMath | 每题花费（美元） |
|---|---|---|---|---|---|---|---|
| GPT-5.5 (xhigh) | 92.3 | 94.9 | 98.2 | 17.1 | 71.7 | 74.1 | 1.26 |
| GPT-5.4 (xhigh) | 82.3 | 92.5 | 95.2 | 17.1 | 37.7 | 67.0 | 1.44 |
| Gemini 3.1 Pro Preview | 85.8 | 89.4 | 74.4 | 14.6 | 16.2 | 66.4 | 0.68 |
| DeepSeek-v4-Pro (Max) | 76.1 | — | 60.7 | — | 14.2 | 59.8 | 0.84 |
| Claude Opus 4.6 (High) | 78.3 | 72.3 | 47.0 | — | 4.5 | 58.0 | 3.16 |
| Step 3.5 Flash | 66.1 | — | 44.6 | 0.0 | 9.2 | 45.0 | 0.08 |

（摘自论文 Table 2，PDF p. 8；原表还有 Kimi K2.6 (Think)，各项为 72.5、—、51.2、—、13.7、56.2，花费 0.56 美元。"—"表示没测）

"竞赛答案题"这一列是把 AIME、HMMT、Apex、Shortlist 合起来的 IRT 估计，所以 GPT-5.5 是 92.3 而不是 97。作者在正文里说，它在 AIME 和 HMMT 上都是 97%，在 Apex 上 80%，在 Shortlist 上 94%。

![Figure 2：各模型的综合分随发布时间的变化](./assets/P02/figure-02-progress.webp)

每个点是一个模型，横轴是发布日期，纵轴是 §3.5 的综合分，颜色是厂商。上沿从 2025 年 5 月 o4-mini 的 45% 升到 2026 年 4 月 GPT-5.5 的 84%。一年里占过榜首的有 OpenAI 的六个模型，以及 Grok 4、Gemini 3 Pro Preview 和 Gemini 3.1 Pro Preview。

*图源：论文 Figure 2，PDF p. 2；裁剪保留图与图注。*

读这张图要小心一处：纵轴是用现在的全部题目拟合出来的，2024 年的老模型大多没跑过 2026 年的新题，它们的分数主要是模型外推的。所以"45% 到 84%"是同一把尺子下的估计，不是两次实测的差。

![Figure 3：综合分与每题花费](./assets/P02/figure-03-cost.webp)

横轴是每题花费（对数刻度），颜色越黄发布越晚，带黑圈并标了名字的点是"同样花费下分数最高"的那一批。左下到右上的这条边界上，Step 3.5 Flash 用不到 0.1 美元拿到 55% 左右，GPT-5.5 用 1.26 美元拿到 84%。右上角孤立的黄点花费超过 10 美元而分数略低于 GPT-5.5，图上没有标名字。

*图源：论文 Figure 3，PDF p. 7；裁剪保留图与图注。*

### 5.2 开放权重模型落后约 20 个点，离答案题越远差得越多

最好的开放模型是 DeepSeek-v4-Pro。它在竞赛答案题上比 GPT-5.5 低 16 个点，在 USAMO 证明题上低 37 个点，在 BrokenArXiv 上低 57 个点。作者据此说封闭模型在更接近真实使用的任务上优势更大。（PDF p. 7）

### 5.3 证明题：一年里从不到 5% 到 95%

GPT-5.4 在 USAMO 2026 上拿到 95%。DeepSeek-v3.2-Speciale 配上 DeepSeekMath-V2 的多轮自查脚手架，在 Putnam 2025 上拿到 86%，按人类成绩能排进前三。一年前，USAMO 2025 开赛前发布的最好的模型在那场比赛上不到 5%。（PDF p. 8）

这个结果要和 P01 的 IMO 2025 对照着看：2025 年 7 月最好的模型在 IMO 上是 38%，而且是 32 选 1 之后的分数。到 2026 年 3 月的 USAMO，单次作答就是 95%。USAMO 和 IMO 难度相近，所以这大半年里证明能力的变化比答案题上看到的大得多。

### 5.4 大模型当裁判：GPT-5.4 够用，另外两个偏松

| 被评的模型 | 人工终审 | 陪审团 | Gemini 单独评 | Opus 单独评 | GPT-5.4 单独评 |
|---|---|---|---|---|---|
| GPT-5.4 | 95.2 | 95.2 | 95.2 | 95.8 | 95.8 |
| Gemini 3.1 Pro | 74.4 | 73.8 | 85.7 | 80.4 | 74.4 |
| Claude Opus 4.6 | 47.0 | 46.4 | 66.1 | 58.9 | 47.0 |

（论文 Table 3 节选，PDF p. 9）

陪审团和人工终审几乎一致。单看三个裁判，GPT-5.4 自己评就和人一样；Gemini 给自家模型多打了 11 个点，给 Opus 多打了 19 个点；Opus 给自己多打了 12 个点。因果链是：证明里有似是而非的步骤 → 宽松的裁判放过去 → 分数虚高；陪审团取三者最低分，等于只要有一个严格的裁判就能把分数压回来。所以这里陪审团的准确其实主要来自 GPT-5.4 一个裁判，作者在附录 D 也承认没有做消融去证明陪审团是必需的。

![Figure 4：各裁判的打分与人工终审分数之差的分布](./assets/P02/figure-04-judge-gap.webp)

横轴是自动打分和人工终审分数差了几分（满分 7），纵轴是有多少份证明。陪审团（深蓝）和 GPT-5.4（红）绝大多数落在 0；Opus（黄）有五十多份差 1 分、近二十份差 2 分；Gemini（绿）有几份差了 6 分，也就是把几乎零分的证明判成了几乎满分。

*图源：论文 Figure 4，PDF p. 8；裁剪保留图与图注。*

### 5.5 研究级题目：会算，但不会说"这个命题是错的"

ArXivMath 上 GPT-5.5 是 74.1%，前三名在 66–74 之间，是当时所有答案题里头部空间最大的。

BrokenArXiv 的数字更有意思。除了 GPT-5.5 的 71.7 和 GPT-5.4 的 37.7，其他模型都在 17 以下，Claude Opus 4.6 只有 4.5。也就是说，把一个改错的命题交给模型并说"请证明"，大多数模型会交出一份看起来像样的证明。

作者在附录 C.1 追问了这是"看不出命题有错"还是"看出来了但顺着用户说"。把提示词改成"证明或者否证"之后，Gemini 3.1 Pro 判断原命题为真的正确率是 81.3%，判断改错的命题为假的正确率是 60.7%。所以它有相当的辨别力，只是在"请证明"的措辞下不用。再让模型自查最多三轮，Gemini 的 BrokenArXiv 分数从 13.8 升到 34.8，GLM 5.1 基本不动（12.1 到 12.5）。（PDF p. 27）

这一节的边界作者自己说得清楚：BrokenArXiv 测的不是"数学上可不可靠"，而是"用户要求证一个可能有错的命题时模型怎么反应"。（PDF p. 30，附录 D）

ArXivLean 上最好成绩 17.1%，GPT-5.4 每道题花费约 10 美元。作者的解读是这些题往往要先形式化从没被形式化过的概念，一次作答就要求完成，门槛定得很高。

### 5.6 "没测出来"的七个实例

附录 B 是这篇论文里最实在的一部分，列的全是作者自己的失误或踩到的坑（PDF p. 25–26）：

- Project Euler 的工具调用上限原来是 20 次，提到 200 次后 DeepSeek-v3.2 从 25% 升到 50%。
- 沙箱里 C++ 计时有 bug，Gemini 3 Pro 被迫绕道用 Python 调 C++。
- 提示词里的"think step by step"让 Gemini 3 Flash 想得更少，后来从所有提示词里删掉了这句话。
- Gemini 2.5 Pro 经常不把答案放进 `\boxed{}`，于是对所有模型加了一步"请重新按格式给出答案"的追问。
- 开放 API 上 GPT-OSS 的推理强度参数不生效，改成本地部署跑。
- GLM 的接口空闲超时，改用流式输出解决。
- Claude Opus 4.6 在 Apex Shortlist 上撞到 128k 的输出上限，打开一个已被标为弃用的参数后才解决。

这些例子的共同点是：分数低不一定是模型不行，可能是评测方的配置在某个模型上碰巧不合适。对自建评测的人这是直接的检查清单。

## 基准现状（截至 2026-11-28）

数据来自 matharena.ai 各子基准页的榜单接口，2026-11-28 抓取。⚠️ 表示模型发布晚于题目公开。

### Apex 与 Apex Shortlist

| 总表的列 | 题数 | 当前最高 | 之后几名 | 上榜模型数 |
|---|---|---|---|---|
| Apex 2025 | 12 | 81.25 ± 7.81：Claude Opus 4.8 (max) | GPT-5.5 (xhigh) 80.21、GPT-5.4 Pro (xhigh) 69.79、Kimi K3 (max) 65.62、Gemini 3.1 Pro Preview 60.94、GPT-5.4 (xhigh) 54.17 | 48 |
| Apex Shortlist | 47 | 98.40 ± 1.79：GPT-5.5 (xhigh) | Gemini 3.1 Pro Preview 92.02、Kimi K3 (max) 92.02、Claude Opus 4.8 (max) 90.43、DeepSeek-v4-Flash (max) 89.36、DeepSeek-v4-Pro 87.77 | 40 |

- **两个集合都已停止续作。** 平台 2026-05-12 的博客标题就叫"告别竞赛答案题"。作者想做 Apex 第二版，从 2025 年 8 月之后的比赛里选了 176 道合格的难题，只让 Gemini 3.1 Pro 一个模型各做 4 次：162 道 4 次全对，剩下 14 道每道也至少做对过一次。按原来的入选标准，一道题都选不出来。那 14 道题上 Gemini 3.1 Pro 平均 60.7%，GPT-5.5 是 87.5%。结论是近期的竞赛答案题不再能给头部模型出难题，原有两个集合维护到被做满为止。
- **榜上没有更新一代的模型。** 我抓到的 Apex 榜前列停在 Claude Opus 4.8 和 Kimi K3 这一代，没有看到 GPT-6 系列和 Claude Fable 5 系列的条目，而这些模型在 ArXivMath 榜上都有。所以总表里新模型的 Apex 分数没有官方数可对。
- **榜上所有模型都带 ⚠️。** 题目和答案从 2025 年 8 月起公开，几十个模型的完整作答也都挂在网站上。平台自己的博客也承认这两个集合"可能受到污染"。
- **Shortlist 现在是 47 题**，论文 Table 1 写的是 48 题，应是后来又剔除了一道，我没找到说明。
- **Apex 的区间按题算非常宽。** 榜上 ±7.81 对应 96 次作答，即每题约 8 次（这是我从区间宽度反推的）。按 12 道题算，81% 的区间约为 ±22 个点。实际上 12 道题里多对或多错一道就是 8.3 个点。

### ArXivMath 四个月份

| 总表的列 | 数据集（题数） | 当前最高 | 之后几名 | 发布时即在榜的旧模型 | 上榜模型数 |
|---|---|---|---|---|---|
| 2026-05 | `arxivmath-0526`（40） | 95.00 ± 3.90：GPT-6.1 Sol (max)、GPT-6 Astra (max)，均 ⚠️ | GPT-6 Sol 90.00、Claude Fable 5 与 5.1 (max) 87.50、Claude Opus 5.5 81.67 | GPT-5.5 (xhigh) 77.50 | 26 |
| 2026-06 | `arxivmath-0626`（48） | 94.44 ± 3.74：GPT-6.1 Sol (max)、GPT-6 Astra (max) | Claude Fable 5.1 (max) 90.97、GPT-6 Sol 90.97、GPT-5.6 Sol 88.54、Claude Fable 5 85.42 | GPT-5.5 (xhigh) 83.63 | 31 |
| 2026-08 | `arxivmath-0826`（57） | 98.25 ± 3.41：GPT-6.2 Sol (max)、GPT-6.2 Astra (max)，均 ⚠️ | GPT-6.1 Sol 96.49、Gemini 4 Carbon 92.98、GPT-6 Sol 92.98、GPT-6 Astra (max) 88.60 | —（全部 ⚠️） | 25 |
| 2026-09 | `arxivmath-0926`（53） | 98.11 ± 3.66：GPT-6.2 Sol (max) ⚠️ | GPT-6.2 Astra、Gemini 4 Carbon、Claude Fable 5.2 (max) 同为 96.23，GPT-6.1 Sol 91.51 | —（全部 ⚠️） | 18 |

9 月版榜单的后半段：Gemini 4 Argon 87.74、Claude Opus 5.5 82.08、Muse Wonder 66.04、Kimi K3.1 Pro 64.15、Gemini 3.8 Flash 50.00、DeepSeek-V4.1-Flash 49.06、Qwen4 Max 46.23。头部已经封顶，但从第 6 名往后拉得很开，中段模型之间差 30–50 个点。

最重要的一条：**8 月起是另一套协议。** 平台 2026-09 的博客交代了原因和改动。6 月版上 GPT-6 Astra 到了 94%，题已经不够难；同时作者认为模型如今都是配着自家的编码智能体外壳用的，裸跑不再有代表性。改动有四项：

| 项目 | 5 月、6 月版（论文描述的协议） | 8 月、9 月版 |
|---|---|---|
| 出题 | 模型只读摘要出题，排除"能从已有猜想猜出答案"的题 | GPT-6 Astra 先筛摘要，再读论文的 TeX 全文出题；优先选"论文推翻了已有猜想"的结论，使照猜想作答恰好出错 |
| 运行 | 裸模型，无工具，无联网 | 各家模型用自带的智能体外壳（Codex、Claude Code、Antigravity CLI 等），Docker 内有 Python 和 SageMath，无联网 |
| 预算 | 输出长度上限 | 每次作答 12 小时、100 美元 |
| 判分 | sympy 解析器加大模型复核 | 只用大模型裁判（Gemini 3.8 Flash），因为解析器需要人工干预的情况越来越多 |

博客给了两个方向相反的效应。给工具会抬分：GPT-6 Astra 在 6 月版上错的两道题，有了工具都能做对。题目变难会压分：同一个 GPT-6 Astra 在 8 月版上是 88%。8 月版 57 道题里有 25 道来自被推翻的猜想，作者说下个月会只收这一类。

还有几处读榜时要知道的细节：

- **作答次数不再固定为 4。** 从分数粒度反推：5 月版 Claude Opus 5.5 的 81.67% 等于 98/120，是每题 3 次；8 月版榜首 98.25% 等于 56/57，是每题 1 次；同榜的 GPT-6 Astra 88.60% 等于 101/114，是每题 2 次。这是我算出来的，站点没有在榜上写明。8、9 月版的区间因此都在 ±3.4 以上，榜首几名之间只差一道题。
- **预算和提示词在模型间不完全一致。** 博客承认 12 小时和 100 美元的限制是跑了几个模型之后才加的，加限制时提示词里多了一句告知时限的话，初步对比显示这句话让输出 token 多 20–30%。Fable 5.1 因为经常一口气输出五十多万 token 不调用工具、触发 Claude Code 报错，被从 max 档降到 high 档。
- **花费差距极大。** 9 月版上 GPT-6.2 Sol 每题 0.57 美元，Claude Fable 5.2 (max) 每题 24.13 美元，分数差 1.9 个点，即一道题。
- **作者试过把同样的做法搬到理论物理和计算机科学**，出了 58 道和 46 道题，GPT-6 Astra 只错了 3 道，于是放弃。
- **不再排除声明用了 AI 的论文。** 作者的理由是多数论文多少都用了 AI，最该排除的那些也不会声明。他们承认这带来一个绕不开的问题：题目背后的结论可能就是某个模型帮着做出来的。

**和评测总表设置的可比性。**

- Apex、Shortlist、ArXivMath 05 和 06：官方是裸模型、无工具、多次作答取平均。总表若用 mean@8，指标含义一致，可以对照。要对齐的是判分：ArXivMath 的答案有 `t^2-2t+2` 这样的表达式，也有 `[2,4]` 这样的区间和 `(3359,3623,4909,4943)` 这样的元组，只做字符串匹配会大量误判。
- ArXivMath 08 和 09：官方是在智能体外壳里带 Python 和 SageMath 跑的。总表这两列如果仍是裸模型作答，分数会系统性低于官方榜，不能直接对照；如果给了代码工具但外壳不同，按博客对 Gemini 3.8 Flash 换四种外壳的测试，影响很小。
- 256k 的上下文预算：5、6 月版每题总 token 在一两万量级，足够。8、9 月版在外壳里多轮调用工具，累计输入 token 很大，但那是多轮累加，单轮上下文是否超过 256k 取决于外壳的压缩策略，博客说压缩"很少触发"。
- 最后一点和 P01 相同：这六列对今天的新模型都带 ⚠️。ArXivMath 的题目出自公开论文，模型训练截止日期只要晚于论文发表月份，就不能排除见过原文。

## 6. 贡献与创新

- **把"基准会过期"当成前提来设计。** 多数基准论文把饱和当作以后的事，这篇把换题、停更、重跑写成了制度。它的说服力主要来自平台确实这么运营了一年多。
- **ArXivMath 这个题源。** 每月几千篇新论文，结论是新的、难度是研究级的、不需要请人出题。在此之前同类的研究级题库要么私有（FrontierMath），要么静态（HLE）。
- **BrokenArXiv 测了一个别的基准不测的东西**：模型在被要求证明假命题时会不会配合。
- **大模型陪审团批改证明，并且有人工终审作对照。** Table 3 给出了三个裁判模型各自偏多少，这是可以直接引用的数据。
- **附录 B 的失误清单。** 评测方公开写自己哪里测错了，这在基准论文里很少见。

要打折扣的是"评测平台"这个概念本身的新意。作者自己也列了 LMArena、Artificial Analysis、Vals AI 这些已有的平台，MathArena 的区别是只做数学并且全部公开。

## 7. 可信度评估

### 未检验的假设

- 假设 arXiv 上发表不到一个月的论文结论是对的。题目的标准答案就是论文的结论，而这些论文没有经过同行评审。过滤环节只核实了作者是不是职业数学家。
- 假设出题模型不会让同厂模型占便宜。论文时期出题用 Gemini 3.1 Pro，8 月起用 GPT-6 Astra；8、9 月榜上前几名正好多是 GPT-6 系列。这可能只是因为它们确实最强，但论文和博客都没有用别家模型出一批题来对照。
- 假设一个一维的能力值能概括模型在所有子基准上的表现（§3.5）。

### 作者承认的局限

- 只测一问一答，不测人和模型来回交互的用法。
- 只测解题，不测提出猜想、写清楚思路这些数学工作。
- 论文时期研究级题目不给工具（后来改了）。
- BrokenArXiv 测的是一种特定情境下的行为，不直接等于数学可靠性。
- 陪审团是否必要没有做消融。（PDF p. 9、p. 30）

### 读者识别的局限

- **Apex 是对着特定模型反向筛出来的，分数带选择偏差。** 入选条件是 Grok 4、GPT-5、Gemini 2.5 Pro、GLM 4.5 这四个模型 16 次全错。模型作答有随机性，一道题某个模型本来有 20% 的概率做对，4 次全错的概率是 $0.8^4\approx41\%$。所以入选的题里，有一部分只是这四个模型那几次运气不好。后来的模型（包括这四家的下一代）在这些题上分数回升，其中一块是能力进步，一块是这种回归效应，两者分不开。同理，Apex 上的分数对这四家不利，不适合拿来比较厂商。
- **12 道题撑不起排名。** 按题算区间约 ±22 个点，榜上前两名差 1 个点、前六名差 27 个点，只有后者有意义。
- **校准实验没有回答区间是否偏窄的问题。** 附录 C.3 的模拟固定了题目，只让采样随机，在这个设定下按作答次数算的区间当然覆盖良好。P01 笔记指出的问题是"换一批同等难度的题分数会怎么变"，这个模拟按设计就不含这一项。作者把"只按题目估方差"的区间判为偏窄（87.75%），也是因为真值被定义成了这批固定题目上的均值。
- **ArXivMath 的月份之间不能当时间序列读。** 每个月的题不同，难度没有校准；8 月又同时改了出题、工具、判分三样。GPT-6 Astra 从 6 月的 94% 到 8 月的 88%，是三个改动的净效应。总表把四个月并排放，容易让人以为是同一把尺子量了四次。
- **出题标准在 8 月前后是反的。** 之前排除"能从已有猜想猜出来"的题，之后专门找"照猜想答会错"的题。后者测到的东西里混入了一种新成分：模型敢不敢不信一个有名的猜想。这和 BrokenArXiv 测的东西有重叠，ArXivMath 不再是单纯的"能不能推出新结论"。
- **综合分掩盖了排名反转。** Table 2 里 Claude Opus 4.6 的竞赛答案题（78.3）高于 DeepSeek-v4-Pro（76.1），USAMO 证明题却低 14 个点，BrokenArXiv 只有后者的三分之一。附录 C.2 去掉证明题一类后，有模型从第 8 名升到第 3 名。作者把"九个仍在前十"当作稳健的证据，但名次移动 5 位对于一个前十榜单并不小。
- **Figure 2 的进步曲线含外推。** 老模型没跑过新题，它们的综合分靠 IRT 补出来，论文没有给出补值的不确定性。
- **新协议下各模型的条件不齐。** 作答次数 1 到 3 次不等，时限提示词有的模型有、有的没有，Fable 5.1 被降了推理档位。这些博客都如实写了，但榜单表格上看不出来。

### 总体裁定

论文的核心判断，即静态数学基准的有效期只有几个月，被它自己之后半年的数据证实了，这一点可信。具体数字要分开看：Apex 的分数噪声大且带选择偏差，适合当"有没有做出最难那几道题"的定性信号；Shortlist 已经饱和；ArXivMath 在 5、6 月版上是一个设计干净的研究级答案题集，8 月之后变成了带工具的智能体评测，头部同样接近封顶，区分度留在中段模型。大模型批改证明的结论只在 USAMO 一场比赛、六道题上验证过，而且准确性主要来自一个裁判模型。

## 8. 可复用知识

- **反向筛题会带来回归效应。** 凡是"挑现有模型做不出的题"构成的集合（Apex、各种 Hard 子集），被用来筛选的模型在上面的分数都偏低，后来者的涨幅都偏高。看这类基准时先查筛选用了哪些模型。
- **附录 B 的检查清单可以直接用**：工具调用上限够不够、输出长度有没有被截断、提示词里的套话（"think step by step"）会不会起反作用、格式不合时有没有给一次重新作答的机会、推理强度参数在第三方接口上是否真的生效。上线前先复现厂商报告的一个分数，是成本最低的自检。
- **裁判模型要逐个校准。** 同一份细则，三个裁判对同一批证明的平均分能差 19 个点。取多个裁判的最低分是一种便宜的保守做法。
- **"证明或否证"和"请证明"测的是两件事。** 前者测辨别力，后者测模型会不会顺着用户走。同一个模型在两种问法下可以差几十个点。
- **用 IRT 补齐没跑的格子**可以让不完整的评测矩阵出一个总分，但总分会盖住子项之间的排名反转，汇报时子项要并列给出。
- **从被推翻的猜想里出题**是一个巧妙的防背诵设计：记忆越牢越容易答错。

## 10. 关键原文

> "In rapidly changing capability domains such as mathematical reasoning, benchmark papers often become uninformative soon after release: models saturate them quickly, static releases are rarely rerun on newly released systems, and no single benchmark captures the full range of capabilities that matter in practice."（PDF p. 3）

全文的出发点。

> "As a result, these benchmarks are no longer useful for distinguishing among frontier models. Their main value is in evaluating smaller models and serving as a standard benchmark for measuring the impact of new methods in academic research and industry."（PDF p. 8）

作者对 AIME、HMMT 现状的定位。总表里这几列该怎么用，这句话说得最准。

> "it does not directly measure mathematical reliability in research, but rather how models behave when users ask for direct proofs of potentially flawed claims."（PDF p. 30）

BrokenArXiv 测的到底是什么。

> "Thus, no problem met Apex's original inclusion criterion"（MathArena 博客 *Farewell to Final-Answer Competition Problems as Frontier Benchmarks*，2026-05-12）

Apex 不再续作的原因。

## 11. 核验记录

- **读的版本**：arXiv 2605.00674v2，页眉日期 2026-05-15，PDF 共 57 页。正文 p. 1–10，附录 A–D（p. 19–30）全部读过；附录 E 是界面截图，只看了图注；附录 F 的提示词没有逐条读。frontmatter 的 `release_date` 填的是 v2 的日期，v1 的确切日期我没有核对。页码均为 PDF 页码。
- **平台博客**：2026-11-28 抓取并阅读了三篇，*MathArena Apex*（2025-08-18）、*Farewell to Final-Answer Competition Problems as Frontier Benchmarks*（2026-05-12）、*ArXivMath and BrokenArXiv: Harder Problems and Revised Grading*（文内署 2026-09-15，博客目录署 2026-09-13）。ArXivMath 的首发博客（2026-02-04）只读了方法部分，它写的出题模型是 GPT-5.2，论文写的是 Gemini 3.1 Pro Preview，说明这一步在 2 月到 5 月之间已经换过一次。
- **数字核对**：Table 2、Table 3 的数字与正文叙述一致。Apex 筛选规则在论文正文（p. 6）、附录 A.3、Apex 博客三处说法一致。论文说 Apex SOTA 80%，现榜 GPT-5.5 是 80.21%，对得上。
- **样例来源**：2026-11-28 经 `datasets-server.huggingface.co/rows` 拉取 `MathArena/apex_2025`（12 行）、`apex-shortlist`（47 行）、`arxivmath-0526`（40 行）、`arxivmath-0926`（53 行）。题面逐字照录，中文为我翻译。样例 4 里对 Kusner 猜想内容的说明来自我的背景知识和论文标题，没有读那篇论文。题面长度中位数是我对拉到的行统计的。
- **现状数据**：2026-11-28 抓取 `matharena.ai/competition_tables/<ID>`，ID 为 `apex--apex_2025`、`apex--shortlist_2025`、`arxiv--may`、`arxiv--june`、`arxiv--august`、`arxiv--september`。题数按榜单的题目列数计，与 HF 数据集行数一致。"每题几次作答"是从分数和区间宽度反推的：Shortlist 的 ±1.79 对应 188 次即 47×4，Apex 的 ±7.81 对应 96 次即 12×8，ArXivMath 见正文。6 月版 GPT-5.5 的 83.63% 对不上 3 次或 4 次作答的整数比，原因不明。
- **未核实**：Apex 榜上没有 GPT-6 和 Fable 5 系列，这是看榜单前列得出的，我没有逐行核对 48 个模型。8、9 月版的 ⚠️ 判定规则（按模型发布日还是训练截止日）站点只写了"模型发布晚于比赛公开"。总表里 08、09 两列是否带工具，我不知道。
- **图片**：嵌入 Figure 1–4。Figure 5（去掉一类子基准后的排名变化）、Figure 6（区间覆盖率）、Figure 7（智能体脚手架对比）没有嵌入，结论已在正文用数字写出；Figure 8–15 是界面截图。
