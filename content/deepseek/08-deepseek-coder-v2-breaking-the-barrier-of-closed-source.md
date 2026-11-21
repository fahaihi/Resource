---
title: "DeepSeek-Coder-V2: Breaking the Barrier of Closed-Source Models in Code Intelligence"
type: report
order: 8
summary: "Coder-V2's value is not a new method but a reproducible recipe: start from an intermediate checkpoint of a general MoE base model and continue training on code."
summaryZh: Coder-V2 的价值不在新方法，而在一条可复制的配方：拿一个通用 MoE 基座的中间 checkpoint…
date: 2026-10-18
lang: zh
tags:
  - 代码
paper:
  title: "DeepSeek-Coder-V2: Breaking the Barrier of Closed-Source Models in Code Intelligence"
  authors: Qihao Zhu, Daya Guo, Zhihong Shao et al.
  venue: arXiv 预印本（技术报告） · 2024
  url: https://arxiv.org/abs/2406.11931
---

> [!note] 系列位置 8 / 36
> 继承 P03 Coder 的数据规则、P04 的召回管线与 GRPO、P06 V2 的架构与中间 checkpoint；后继为 P19 CodeI/O

> [!abstract] 快速导读
> **问题**：P03 DeepSeek-Coder 从零训练，最大 33B，与 GPT-4 系列在代码上差距明显；P06 DeepSeek-V2 通用能力强，但代码弱于 Mixtral 8x22B。能否把两者结合，得到一个代码能力接近闭源模型的开源模型？
>
> **做法**：不从零训练，而是从 V2 的一个中间 checkpoint（已训 4.2T token）出发，再继续预训练 6T token，数据配比为 60% 代码、10% 数学、30% 自然语言。代码语料用 P03 的过滤规则加 P04 的 fastText 召回管线重建，共 1,170B token、覆盖 338 种语言。架构完全沿用 V2（236B 总参、21B 激活）和 V2-Lite（16B / 2.4B）。上下文用 YaRN 扩到 128K。对齐阶段先做 SFT，再用 GRPO 做 RL；代码奖励**不直接用测试通过与否，而是用编译器反馈训练的奖励模型**。
>
> **结论**：Instruct 版在 HumanEval 上 90.2%，MBPP+ 76.2%，多语言平均 75.3%（GPT-4o 76.4%）；LiveCodeBench 43.4%，与 GPT-4o 持平；Aider 73.7%，是表中最高；MATH 75.7%。但 SWE-Bench 只有 12.7%（GPT-4o 26.7%），作者承认指令遵循能力明显落后。
>
> **可信度提醒**：标题说"打破闭源壁垒"，但 GPT-4o 在多数基准上仍领先，"打破"只在平均分和少数基准上成立。236B 没有报告继续预训练前后的 base 代码分数，无法单独量化"继续预训练 6T"的收益。HumanEval / MBPP 没有说明去污染。奖励模型优于编译器信号的证据只有一张内部测试集、单次运行的曲线。正文还有几处文字错误（例如把 CRUXEval-I/O 的任务方向写反）。

> [!summary] 一句话结论
> Coder-V2 的价值不在新方法，而在一条可复制的配方：拿一个通用 MoE 基座的中间 checkpoint，用 60/10/30 的代码–数学–文本配比继续预训练 6T token，再用 SFT + GRPO 对齐，就能把代码和数学推到当时 GPT-4 级别，代价是知识类基准下降、指令遵循仍弱。对 code reasoning 最有用的两条经验是：继续预训练时保留足量通用文本防遗忘；测试覆盖不足时，直接用 0/1 通过信号做 RL 可能不如训练一个奖励模型。

## 1. 研究背景与动机

**两条已有路线各有短板。** P03 DeepSeek-Coder 是专用代码模型，2T token 从零训练（87% 代码），最大 33B，代码能力在开源里领先，但离 GPT-4 Turbo 仍有距离。P06 DeepSeek-V2 是 236B 的通用 MoE，推理成本低，但代码只与中等规模模型相当。P03 的 v1.5 实验已经给出线索：从通用基座继续预训练代码，能换来更好的数学和通用能力，代码只略降（PDF p. 1–2）。

**本文的选择。** 作者把这条线索放大：从 V2 的中间 checkpoint 出发继续预训练，让模型同时拿到 V2 的通用能力和新代码语料的代码能力。作者声称这是第一个在代码上达到 GPT-4 Turbo 水平的开源模型（PDF p. 2）。

## 2. 研究问题与核心主张

### 研究问题

1. 在一个已部分训练的通用 MoE 上继续预训练代码和数学，能否把代码能力推到闭源模型的水平，同时不明显损伤通用能力？
2. 新代码语料（338 种语言、1,170B token）比 P03 的语料好多少？
3. 代码 RL 的奖励应当直接用测试结果，还是用奖励模型？

### 核心主张

- **论文陈述**：DeepSeek-Coder-V2 在代码与数学基准上达到 GPT-4 Turbo、Claude 3 Opus、Gemini 1.5 Pro 的水平（PDF p. 1–2、15）。
- **论文陈述**：新代码语料在 1B 模型上，比 P03 语料在 HumanEval 和 MBPP 上分别提升 6.7 和 9.4 分（PDF p. 2）。
- **论文陈述**：用编译器数据训练的奖励模型做 RL 信号，明显优于直接用编译器的 0/1 信号（PDF p. 6–7）。
- **论文陈述**：通用语言能力与 DeepSeek-V2 相当，推理类基准还更强（PDF p. 2、14）。

## 3. 核心概念与方法机制

| 概念 | 含义 |
|---|---|
| 继续预训练（continued pre-training） | 不从随机初始化开始，而是在已有模型的 checkpoint 上换数据配比接着训练 |
| 中间 checkpoint | DeepSeek-V2 训练到 4.2T token 时的模型，不是训完 8.1T 的最终基座 |
| FIM / PSM | Fill-In-the-Middle：把文档切成前缀、后缀、中间三段，按 Prefix–Suffix–Middle 顺序拼接，训练模型补全中间 |
| YaRN | 修改 RoPE 频率的长度外推方法，配合少量长文本训练扩展上下文 |
| GRPO | P04 提出的 RL 算法，用同一 prompt 下一组回答的平均奖励做基线，不需要价值模型 |
| #TP / #AP | 表中的总参数 / 激活参数 |

### 3.1 数据：60% 代码、10% 数学、30% 文本

预训练新增的 6T token 按 60% 代码、10% 数学、30% 自然语言配比（PDF p. 2–4）。各部分来源：

- **GitHub 代码**：2023 年 11 月之前创建的公开仓库，用 P03 的规则过滤（平均行长超过 100 或最长行超过 1000 的文件丢弃；字母字符少于 25% 的丢弃；HTML 可见文本至少占 20% 且不少于 100 字符；JSON/YAML 只留 50–5000 字符的文件），去重后得到 821B 代码（338 种语言）加 185B 代码相关文本（markdown、issue 等）。
- **网页代码与数学**：沿用 P04 DeepSeekMath 的流程。以 StackOverflow、PyTorch 文档、StackExchange 等为种子训练 fastText 分类器，从 Common Crawl 召回代码和数学网页；若某个域名下超过 10% 的页面被召回，就把整个域名标为相关域，再人工标注 URL 补充种子。换成 V2 的 BPE 分词器后召回率明显提高。迭代 3 轮，得到 70B 代码网页 token 和 221B 数学 token（约为 P04 的 120B 的两倍）。
- **GitHub 二次召回**：用同一套流程、以人工挑选的高质量代码为种子，在 GitHub 上再迭代 2 轮，召回 94B 代码。
- **自然语言**：直接从 V2 的语料中采样。

这一步的设计逻辑是：代码占 60%，主要提升代码能力；数学占 10%，延续 P04"代码和数学互相促进"的观察；保留 30% 通用文本，是为了不把 V2 的通用能力训丢。作者没有做配比消融，60/10/30 是给定值。

**语料质量的消融。** 作者用 1B 模型比较新旧语料，结果见 Table 1。

![Table 1：新旧代码语料在 1B 模型上的对比](./assets/P08/table-01-corpus-ablation.webp)

*图源：论文 Table 1，PDF p. 4；裁切了表及表注。*

第一行用 P03 的旧语料训 1T token，第二、三行用新语料训 1T 和 2T token。**同样 1T token**，新语料把 HumanEval（Python）从 30.5% 提到 36.0%，MBPP 从 44.6% 提到 49.0%，八种语言平均从 26.7% 提到 31.2%（PDF p. 4）。摘要和引言里的"提升 6.7 和 9.4 分"是拿 2T 新语料和 1T 旧语料比，混进了多训一倍 token 的效果；等量对比的提升是 5.5 和 4.4 分。另外，Bash 在等量对比下反而从 9.5% 降到 6.3%，JS 从 1T 到 2T 也从 38.5% 降到 32.9%，说明新语料不是在所有语言上都更好。

### 3.2 训练：沿用 V2，只改了一处归一化

模型架构和超参数都沿用 V2 和 V2-Lite（PDF p. 4–5）。几处值得注意的细节：

- **FIM 只给 16B。** Lite 版用"下一 token 预测 + FIM"两个目标，FIM 采用 PSM 模式、以 50% 的概率在文档级别施加；236B 只用下一 token 预测。论文没有解释为什么大模型不做 FIM，所以后面的 FIM 评测也只有 Lite 版。
- **训练不稳定。** 作者遇到训练不稳定和梯度尖峰，归因于"exponential normalization technique"，于是换回"conventional normalization"（PDF p. 5）。这两个说法论文都没有定义，也没有说明它们对应 V2 架构里的哪个组件。原因、机制和换回后的效果都没有交代，只能当作一条未解释的工程记录。
- **优化器和调度。** AdamW（β₁=0.9、β₂=0.95、weight decay 0.1），cosine 衰减，2000 步 warmup，衰减到初值的 10%；batch size 和学习率按 V2 设置。
- **总 token 数。** 中间 checkpoint 已训 4.2T，加上 6T，共 10.2T。V2 最终基座训了 8.1T，所以 Coder-V2 实际上"少看了 3.9T 通用数据、多看了 6T 代码为主的数据"。这一点在第 5.6 节解释知识类基准下降时很关键。

### 3.3 长上下文：两阶段扩到 128K

YaRN 参数与 V2 相同（s=40、α=1、β=32）。第一阶段在 32K 长度上训 1000 步（batch 1152），第二阶段在 128K 长度上训 1000 步（batch 288），训练时对长文本上采样（PDF p. 5–6）。Figure 2 的大海捞针（NIAH）测试在 128K 以内全部通过。NIAH 只检验检索，不检验长上下文下的代码推理；仓库级的长上下文能力要看 Table 5 的 RepoBench，而那里只评测了 Lite 版。

### 3.4 对齐：小规模 SFT + 用奖励模型做 GRPO

**SFT。** 指令数据包括 20k 代码和 30k 数学指令（取自 DeepSeek-Coder 和 DeepSeekMath），以及从 V2 指令数据中采样的通用数据，合计 300M token。cosine 调度，100 步 warmup，学习率 5e-6，batch 1M token，共训 1B token（PDF p. 6）。

**RL 的奖励设计是本文唯一的方法层面的选择**，值得展开。RL prompt 约 40k 条，来自代码和数学，每条代码 prompt 都配有测试用例（PDF p. 6）。

- 数学：偏好数据直接用标准答案判定。
- 代码：编译器本可以给出 0/1 信号（是否通过全部测试）。但作者认为很多题目的测试用例少、覆盖不全，0/1 信号有噪声。所以他们用编译器结果作为标签训练一个奖励模型，RL 时由奖励模型打分（PDF p. 6）。

作者的理由可以拆成一条因果链：测试用例少 → 错误解也能通过（假阳性），或正确解因边界测试出错而被判错 → 0/1 奖励有噪声 → 策略学到"刚好过测试"的写法。奖励模型从大量编译器标签中学到的是"什么样的代码通常正确"，可以在个别测试缺失时平滑掉部分噪声。这条链是作者的论证，**论文没有直接测量**假阳性比例，也没有检验奖励模型是否被策略利用（reward hacking）。

Figure 3 是唯一的证据。

![Figure 3：编译器信号 vs 奖励模型信号做 RL](./assets/P08/figure-03-rm-vs-compiler.webp)

*图源：论文 Figure 3，PDF p. 7；裁切了图及图注。*

两个子图分别是内部的 LeetCode 和 LeetCode-zh 测试集，横轴是 RL 步数（100–600），纵轴是 Pass@1；水平线是 SFT 模型。奖励模型信号（上方曲线）在两个测试集上都高于编译器信号，LeetCode 上大致在 0.17–0.22，编译器信号在 0.13–0.16，与 SFT 基线相差不大（PDF p. 7）。两条曲线波动都很大，相邻 checkpoint 可以差 3–4 个点。

这张图能说明"在作者的设置下，RM 信号带来的提升比 0/1 信号大"，但不能说明更多：测试集是内部的，只有一次运行；没有说明 RM 和策略是否同源、RM 训练数据的规模；编译器信号几乎没有让模型超过 SFT，这本身反常，可能与这批 prompt 的测试质量有关，而论文没有分析。RL 算法用的是 GRPO，与 V2 相同（PDF p. 7）。

这里和后续论文形成对照：P17 DeepSeek-R1 改用规则奖励（直接看答案和测试），理由是神经奖励模型在大规模 RL 中容易被利用。本文的结论"RM 优于 0/1"和 R1 的结论方向相反，两者的差别可能来自 RL 的规模、测试用例的质量和 prompt 分布，读 P17 时要对照。

## 4. 实验设计与评测协议

| 项目 | 设置 |
|---|---|
| 模型 | Coder-V2（236B / 21B 激活）、Coder-V2-Lite（16B / 2.4B 激活）；均有 Base 和 Instruct 两版 |
| 预训练 | 从 V2 中间 checkpoint（4.2T）继续 6T token，合计 10.2T；60% 代码 / 10% 数学 / 30% 文本 |
| 长上下文 | YaRN，32K × 1000 步 → 128K × 1000 步 |
| 对齐 | SFT 300M token 数据集（训 1B token）；GRPO，约 40k prompt，代码奖励来自 RM |
| 代码生成 | HumanEval（扩展到 Python 以外 15 种语言）、MBPP+；贪心解码，基线用同一脚本重跑 |
| 竞赛 | LiveCodeBench 2023-12-01 至 2024-06-01 子集（226 题）、USACO（307 题） |
| 补全 | RepoBench v1.1（只用 12 月数据防泄漏）、单行 FIM（只评 Lite Base） |
| 修复 | Defects4J（238 个单方法 bug）、SWE-Bench、Aider（133 题，whole 格式） |
| 理解与数学 | CRUXEval-I/O-COT；GSM8K、MATH、AIME 2024（30 题）、Math Odyssey（零样本 CoT，贪心） |
| 通用 | BBH、MMLU、ARC、TriviaQA、NQ、AGIEval、CLUEWSC、C-Eval、CMMLU；Arena-Hard、AlpacaEval 2.0、MT-Bench、AlignBench |

*表源：论文 §2–§4，PDF p. 2–14；表格由读者整理。*

**为什么这样设计。** 评测覆盖面很宽，从函数级生成、竞赛、补全、修复到代码理解，目的是证明"全面接近闭源"。基线全部用同一套脚本重跑，HumanEval 系列的对比因此可比。时间切分只用在两个基准上：训练数据截止到 2023 年 11 月，所以 LiveCodeBench 取 12 月之后的题，RepoBench 只用 12 月的数据。其余基准（HumanEval、MBPP、Defects4J 等）没有说明去污染。

## 5. 主要发现

| # | 发现 | 证据 | 强度 |
|---|---|---|---|
| 1 | 函数级代码生成接近 GPT-4o：多语言平均 75.3%（GPT-4o 76.4%），HumanEval Python 90.2% | Table 3 | 中：基线同脚本重跑；未说明去污染，单次贪心 |
| 2 | 竞赛题与 GPT-4o 持平（LCB 43.4%），但 Medium/Hard 落后 GPT-4 Turbo，USACO 落后 GPT-4o | Table 4 | 中：时间切分可信；Hard 只有 57 题 |
| 3 | 修复任务分化：Aider 最高（73.7%），SWE-Bench 只有 12.7%，约为 GPT-4o 的一半 | Table 7 | 中：作者承认 SWE-Bench 差距 |
| 4 | 代码理解（CRUXEval）与数学明显落后 GPT-4o 或相当 | Table 8、9 | 中：AIME 只有 30 题 |
| 5 | 推理类通用基准上升，知识类下降 | Table 10 | 中：Chat 与 Instruct 的对齐流程不同 |
| 6 | Lite 版（2.4B 激活）在生成上超过 33B dense 的 DS-Coder，补全与 FIM 与之持平 | Table 3、5、6 | 中 |

### 5.1 函数级生成：平均分接近，Python 和多语言领先开源

![Table 3：HumanEval 多语言与 MBPP+](./assets/P08/table-03-humaneval-mbpp.webp)

*图源：论文 Table 3，PDF p. 8；裁切了表及表注。*

表分上下两半，上半是 Python 到 Bash 的八种语言，下半是 Swift 到 Racket 的六种语言加 MBPP+ 和总平均。粗体是每列最高分。Coder-V2-Instruct 平均 75.3%，排在 GPT-4o（76.4%）之后，高于 GPT-4 Turbo（72.3%）。它只在 D 一列（64.1%）高于所有闭源模型，Python 90.2% 次于 GPT-4o 的 91.0%（PDF p. 8–9）。

正文说它"在 Java 和 PHP 上最高"，但表里 GPT-4-1106 的 Java 也是 82.3%，GPT-4o 的 PHP 也是 79.5%，这两项是**并列**而不是领先。Lite 版平均 65.6%，高于 33B 的 DS-Coder-instruct（61.9%），这说明 2.4B 激活的 MoE 在函数级生成上已经超过上一代最大的 dense 代码模型（PDF p. 9）。

### 5.2 竞赛编程：总分持平，难题仍落后

![Table 4：LiveCodeBench 与 USACO](./assets/P08/table-04-lcb-usaco.webp)

*图源：论文 Table 4，PDF p. 9；裁切了表及表注。*

LiveCodeBench 按难度分为 Easy（82 题）、Medium（87 题）、Hard（57 题）。Coder-V2 总分 43.4%，与 GPT-4o 相同，低于 GPT-4 Turbo 的 45.7%（PDF p. 9）。拆开看，它在 Easy 上与 GPT-4 Turbo 同为 84.1%，但 Medium 落后 5.5 分、Hard 落后 0.8 分；与 GPT-4o 打平主要靠 Medium 更高（29.9% 对 27.5%），而 Easy 低 3.3 分。USACO 上 12.1%，GPT-4o 是 18.8%。

Hard 只有 57 题，5.3% 对应 3 题，6.1% 对应约 3.5 题，这一档的差别没有统计意义（读者计算）。总的来看，Coder-V2 在竞赛题上处于 GPT-4 系列的区间内，但没有超过；作者正文的"并列最高"措辞准确，"打破壁垒"则说过了头。

### 5.3 代码修复：Aider 与 SWE-Bench 的分化

![Table 7：修复类基准](./assets/P08/table-07-repair.webp)

*图源：论文 Table 7，PDF p. 12；裁切了表及表注。*

三个修复基准的结果方向不一致（PDF p. 12）：

- **Aider**（133 道编辑任务）：73.7%，表中最高，GPT-4o 是 72.9%。
- **Defects4J**（238 个单方法 bug）：21.0%，低于 GPT-4o 的 26.1%。
- **SWE-Bench**（真实 GitHub issue）：12.7%，GPT-4o 26.7%，GPT-4 Turbo 18.3%。Lite 版是 0.0%，和 33B 的 DS-Coder 一样。

Aider 和 SWE-Bench 的差别在于任务形态：Aider 给出要改的文件，模型只需输出改好的完整文件；SWE-Bench 需要在仓库中定位问题、理解 issue、跨文件修改，更依赖长程规划和指令遵循。作者在结论中正是把 SWE-Bench 的差距归因于指令遵循能力不足（PDF p. 15）。这条结论有用：**函数级和单文件级的代码能力已接近闭源，仓库级 agent 能力还差得远**。这也是 P27 V3.2 之后转向大规模 agent RL 的背景。正文这段把模型名误写成"DeepSeek-Coder-Instruct"，指的应是 Coder-V2-Instruct。

### 5.4 代码理解与数学

![Table 8：CRUXEval](./assets/P08/table-08-cruxeval.webp)

*图源：论文 Table 8，PDF p. 13；裁切了表及表注。*

CRUXEval 给出一个 Python 函数，要求预测执行结果。Coder-V2 在 I-COT 上 70.0%，O-COT 上 75.1%；GPT-4o 分别是 77.4% 和 88.7%（PDF p. 12–13）。这是全文与闭源差距最大的一项。作者把差距归因于激活参数只有 21B，但没有做任何实验来检验这个解释。

正文对任务的描述有误：论文说 CRUXEval-I 是"根据输入预测输出"、CRUXEval-O 是"根据输出预测输入"。CRUXEval 原始定义正好相反：I 是给定输出预测输入，O 是给定输入预测输出。表中数字本身应以列名为准。

这一项对 code reasoning 特别重要：CRUXEval 测的是"在脑中执行代码"的能力，而 Coder-V2 在这一项上落后最多。后续的 P19 CodeI/O 正是把代码执行的输入/输出预测做成训练数据，可以看作对这个短板的直接回应（读者推断）。

![Table 9：数学推理](./assets/P08/table-09-math.webp)

*图源：论文 Table 9，PDF p. 13；裁切了表及表注。*

数学上，GSM8K 94.9%、MATH 75.7%，与 GPT-4o（95.8%、76.6%）相当；Math Odyssey 53.7% 略高于 GPT-4o（PDF p. 13）。AIME 2024 贪心解 4/30，maj@64 为 5/30，表中最高。但 AIME 只有 30 题，4/30 和 2/30 的差别是两道题，不能据此说"数学推理超过 GPT-4o"。所有结果都是零样本 CoT、贪心解码。

### 5.5 补全与 FIM：只评了 Lite 版

RepoBench v1.1 只用 2023 年 12 月的数据以防泄漏，评测 Python 和 Java 在 2k–16k 上下文下的补全。Coder-V2-Lite-Base 的 Python 平均 38.9%，与 33B 的 DS-Coder-Base（39.1%）相当，但低于 Codestral（46.1%）；Java 平均 43.3%，与 6.7B 的 DS-Coder-Base 相同（Table 5，PDF p. 10）。正文写"与 7B 相当"，实际表中是 6.7B。

单行 FIM 的首行精确匹配：Lite-Base 平均 86.4%，与 33B DS-Coder 相同，7B DS-Coder 是 86.1%（Table 6，PDF p. 11）。也就是说，在补全类任务上，Coder-V2-Lite 只做到了"与上一代持平"，没有像生成任务那样领先。236B 没有做 FIM 训练，也没有参加补全评测。

### 5.6 通用能力：推理升，知识降

![Table 10：与 DeepSeek-V2 Chat 的通用能力对比](./assets/P08/table-10-general.webp)

*图源：论文 Table 10，PDF p. 14；裁切了表及表注。*

表的四列依次是 V2-Lite Chat、Coder-V2-Lite Instruct、V2 Chat、Coder-V2 Instruct，第三行是训练 token 数。236B 组的变化（PDF p. 14）：

- **推理类上升**：BBH 79.7 → 83.9，MMLU 78.1 → 79.2，Arena-Hard 41.6 → 65.0。
- **知识类下降**：TriviaQA 86.7 → 82.3，NQ 53.4 → 47.5。
- **对话类略降**：AlpacaEval、MT-Bench、AlignBench 都略低于 V2 Chat。

作者的解释是：知识类下降因为预训练里网页数据少，对话类下降因为 V2 Chat 有更完整的通用对齐阶段。这个解释与第 3.2 节的 token 账一致：Coder-V2 比 V2 最终基座少看了 3.9T 通用数据。Arena-Hard 的大幅上升，部分可能来自该基准中代码、数学和推理题的比例较高，作者也是这么解释的。

有两点论文没有讨论。第一，Lite 组的 AGIEval 从 42.8 降到 28.7，降了 14 分，降幅比任何知识类基准都大，作者没有提。第二，这张表比较的是 Chat 和 Instruct 两个**对齐后**的模型，对齐数据和流程都不同，因此不能把差异全部归给继续预训练。论文没有给出 V2 base 与 Coder-V2 base 在相同基准上的对比，"继续预训练对通用能力的影响"本身没有被干净地测量。所以"通用能力与 V2 相当"这条主张只对了一半：推理确实没丢，知识确实丢了。

## 6. 贡献与创新

- **此前**：开源代码模型（P03、StarCoder2、CodeLlama）都是从零训练或在 dense 基座上继续训练，最大几十 B，代码能力与 GPT-4 系列有明显差距；P06 V2 通用能力强，代码偏弱。
- **本文**：
  1. 第一次在 236B 级别的 MoE 上，从通用基座的中间 checkpoint 继续预训练 6T 代码与数学数据，开源模型的代码能力首次接近 GPT-4 Turbo 和 GPT-4o；
  2. 用 P03 的过滤规则加 P04 的召回管线重建代码语料，语言从 86 种扩到 338 种，并用 1B 模型做了等量 token 的语料对比；
  3. 在代码 RL 中用编译器标签训练奖励模型，替代直接的 0/1 测试信号，并给出一组对比曲线；
  4. 发布 2.4B 激活的 Lite 版，在函数级生成上超过 33B dense 的上一代。
- **代价**：知识类基准下降；指令遵循和仓库级任务（SWE-Bench）明显落后；236B 不支持 FIM；代码理解（CRUXEval）与闭源差距最大。

## 7. 可信度评估

### 论证依赖的未检验假设

- 继续预训练的收益可以从对齐后的 Instruct 模型的分数里读出来。实际上 236B 没有公布 base 版的代码分数，无法拆分"继续预训练"和"SFT + RL"各贡献多少。作为参照，P06 报告的 V2 base 在 HumanEval 和 MBPP 上是 48.8% 和 66.6%，但那是 base 对 instruct，不可比。
- HumanEval、MBPP、Defects4J 等经典基准没有被训练数据污染。论文只对 LCB 和 RepoBench 做了时间切分，GitHub 语料截止到 2023 年 11 月，经典基准的题目和解答在此之前早已公开。
- 奖励模型在 RL 中不会被策略利用。Figure 3 只显示 600 步内的曲线，更长时间的 RL 是否会出现 reward hacking 没有检验。

### 作者承认的局限

- 与 GPT-4 Turbo 等最先进模型相比，指令遵循能力还有明显差距，导致 SWE-Bench 等复杂场景表现差（PDF p. 15）。
- 知识类基准下降，原因是预训练中网页数据较少（PDF p. 14）。

### 读者识别的局限

- **"超过闭源"的表述偏强**：正文把并列（Java、PHP、LCB）写成最高；GPT-4o 在多数基准上仍领先；CRUXEval-O 差 13.6 分，SWE-Bench 差 14 分。
- **语料消融的引用口径**：摘要和引言的"+6.7 / +9.4"混入了训练 token 翻倍的效果，等量对比是 +5.5 / +4.4。
- **RM vs 0/1 证据薄弱**：内部测试集、单次运行、曲线波动大；编译器信号几乎没超过 SFT 基线，这个反常现象没有被分析。
- **训练细节缺失**："exponential normalization"未定义，换回后效果未报告；236B 为什么不做 FIM 没有解释；60/10/30 配比没有消融。
- **文字错误**：CRUXEval-I/O 的任务定义写反；Table 7 的讨论把模型名写成"DeepSeek-Coder-Instruct"；RepoBench 正文说"7B"而表中是 6.7B。
- **统计**：所有结果都是单次贪心解码，没有误差估计；AIME（30 题）、LCB Hard（57 题）样本很小。
- **作者与 P03、P04 同属一个团队**，评测基线由作者自行重跑，虽然统一了脚本，但闭源模型的 prompt 适配没有说明。

### 总体裁定

作为技术报告，本文给出的工程结论是可信的：从通用 MoE 的中间 checkpoint 继续预训练大量代码与数学数据，加上标准对齐，能让开源模型在函数级代码生成和数学上进入 GPT-4 系列的区间。基线统一重跑、LCB 做了时间切分，这些做法让主要对比有一定可比性。但"打破闭源壁垒"只在平均分上成立；继续预训练的单独收益、RM 优于 0/1 信号的一般性、通用能力"相当"这三条主张，证据都不完整。最值得带走的不是排行榜分数，而是 SWE-Bench 与 CRUXEval 上的差距：它们准确指出了下一阶段要补的两块——仓库级 agent 能力和代码执行推理。

## 8. 可复用知识

### 可引用的观点

- 在 1B 模型、等量 1T token 下，用 P04 式 fastText 召回重建的代码语料，HumanEval 从 30.5% 提到 36.0%，MBPP 从 44.6% 提到 49.0%（PDF p. 4）。
- 从 236B MoE 通用基座的 4.2T 中间 checkpoint 继续预训练 6T 代码为主的数据后，推理类基准上升（BBH +4.2），知识类下降（TriviaQA −4.4、NQ −5.9），对比对象为对齐后的 V2 Chat（PDF p. 14）。
- 作者在代码 RL 中观察到，用编译器标签训练的奖励模型比直接的 0/1 测试信号效果更好，理由是测试用例覆盖不足（PDF p. 6–7）。
- 截至 2024 年 6 月，开源模型在函数级代码生成上已接近 GPT-4o（HumanEval 多语言平均 75.3% 对 76.4%），但在 SWE-Bench 上仍只有约一半（12.7% 对 26.7%）（PDF p. 8、12）。

### 可复用的方法与工具

- **继续预训练配方**：从通用基座的中间 checkpoint（而不是最终 checkpoint）出发，60% 代码 / 10% 数学 / 30% 通用文本。从中间 checkpoint 开始，学习率调度还没走完，继续训练时不用重新 warmup 到高学习率（读者推断，论文没有说明选中间 checkpoint 的理由）。
- **语料对比的 1B 消融**：用小模型、等量 token 对比新旧语料；读结果时注意区分"数据更好"和"数据更多"。
- **代码 RL 的奖励选择**：测试用例少时，考虑用编译器结果训练奖励模型，而不是直接用 0/1。要同时监控 RM 分数和真实测试通过率，防止 reward hacking。
- **两阶段长上下文扩展**：YaRN 加 32K、128K 各 1000 步，长文本上采样。

## 10. 关键原文

> "DeepSeek-Coder-V2 is further pre-trained from an intermediate checkpoint of DeepSeek-V2 with additional 6 trillion tokens." (PDF p. 1)

译：DeepSeek-Coder-V2 从 DeepSeek-V2 的一个中间 checkpoint 出发，又继续预训练了 6 万亿 token。

> "some code prompts may have a limited number of test cases, and do not provide full coverage, and hence directly using 0-1 feedback from the compiler may be noisy and sub-optimal." (PDF p. 6)

译：有些代码 prompt 的测试用例数量有限，覆盖不全，所以直接用编译器的 0/1 反馈可能有噪声，效果也不是最优。

> "we encountered instability during training and spikes in gradient values, which we attributed to the exponential normalization technique. To address this, we reverted to the conventional normalization method." (PDF p. 5)

译：我们在训练中遇到了不稳定和梯度尖峰，并将其归因于 exponential normalization 技术。为此，我们换回了常规的归一化方法。

> "we find that there is still a significant gap in instruction-following capabilities compared to current state-of-the-art models like GPT-4 Turbo. This gap leads to poor performance in complex scenarios and tasks such as those in SWEbench." (PDF p. 15)

译：我们发现，与 GPT-4 Turbo 等当前最先进的模型相比，指令遵循能力仍有明显差距，这导致模型在 SWE-bench 这类复杂场景和任务上表现较差。

## 11. 核验记录

- **阅读范围**：arXiv 2406.11931v1（2024-06-17），共 19 页，正文 §1–§5 和附录 A（338 种语言列表）都已阅读。
- **页码约定**：印刷页码等于 PDF 页码，统一标注为 `PDF p. N`。§10 的四条引文都在抽取文本中逐字核对过原句和页码。
- **数值读取**：Table 1、3、4、7、8、9、10 的数值来自抽取文本，并与渲染页面逐项核对；Table 5、6 只在正文中引用了平均值，没有嵌入图片。Figure 3 的曲线数值是读图估计，只引用了大致范围。
- **读者计算**：等量 token 的语料提升（+5.5 / +4.4）、LCB Hard 的题数换算、Table 10 的各项差值、236B 少看 3.9T 通用数据，均由读者根据论文数字算出。
- **对照检查**：CRUXEval 任务方向按 CRUXEval 原论文的定义判断；V2 base 的 HumanEval/MBPP 分数取自 P06 笔记。"exponential normalization"在本文中没有定义，读者未能确定它对应的具体组件。
- **未嵌入的图表**：Figure 1（首页条形图，数字在各表中都有）、Figure 2（NIAH 热力图，全部通过，信息量低）、Table 2（超参数汇总）、Table 5（RepoBench）、Table 6（FIM），均以文字说明。
