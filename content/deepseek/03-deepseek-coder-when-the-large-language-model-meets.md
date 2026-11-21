---
title: "DeepSeek-Coder: When the Large Language Model Meets Programming - The Rise of Code Intelligence"
type: report
order: 3
summary: "DeepSeek-Coder is a data-engineering and training-recipe report: repository-level concatenation, 50% FIM, 16K context, and a clear lead over baselines the authors re-ran."
summaryZh: DeepSeek-Coder 是一份"数据工程 + 训练配方"报告：仓库级拼接、FIM 50%、16K 上下文、作者重跑基线后的全面领先。
date: 2026-10-17
lang: zh
tags:
  - 代码
paper:
  title: "DeepSeek-Coder: When the Large Language Model Meets Programming - The Rise of Code Intelligence"
  authors: Daya Guo, Qihao Zhu, Dejian Yang et al.
  venue: arXiv 预印本（DeepSeek-AI，合作单位：北京大学） · 2024
  url: https://arxiv.org/abs/2401.14196
---

> [!note] 系列位置 3 / 36
> 沿用 P01 的架构与 scaling law，是代码支线 Coder → Coder-V2 → CodeI/O 的起点

> [!abstract] 快速导读
> **问题**：2023 年底，最强的代码模型（Codex、GPT-3.5/4）是闭源的；开源的 StarCoder、CodeLlama 与之差距明显，而且大多以单个文件为训练单位，学不到跨文件的项目结构。
>
> **做法**：从零训练 1.3B / 6.7B / 33B 三个代码模型，2T token、87 种语言。数据上把同一仓库里的文件**按依赖关系拓扑排序后拼成一个样本**，并在仓库级做去重；训练目标是 next-token prediction 加 50% 的 FIM（填空）；上下文扩到 16K。之后用约 2B token 指令数据做 SFT，另外从 DeepSeek-LLM-7B 继续预训练出 v1.5。
>
> **结论**：33B Base 在多语言 HumanEval 和 MBPP 上比 CodeLlama-34B 高约 9 和 11 分，6.7B 就已超过 CodeLlama-34B；33B Instruct 在 HumanEval 上超过 GPT-3.5-Turbo，在新出的 LeetCode 周赛题上也领先 GPT-3.5，但与 GPT-4 仍差一大截。
>
> **可信度提醒**：基线大多由作者重跑。标题级的"仓库级预训练"只有一组消融（6.7B、单次运行），收益是 0.1–1.75 EM，Python 上几乎为零。FIM 比例的结论来自 1.3B、Python 子集的实验。文中还有几处数字或表述不一致（见 §7）。

> [!summary] 一句话结论
> DeepSeek-Coder 是一份"数据工程 + 训练配方"报告：仓库级拼接、FIM 50%、16K 上下文、作者重跑基线后的全面领先。真正被后续系列继承、也最值得记住的，是两条经验结论：**FIM 与左到右生成之间存在权衡**（FIM 比例越高，HumanEval 越低）；以及 §5 v1.5 实验给出的**"代码模型应建立在强通用基座上"**——从 DeepSeek-LLM-7B 继续预训练的 v1.5，代码分数只降约 1.5 分，数学和推理大幅提升。P08 Coder-V2 正是沿这条路线走的。

## 1. 研究背景与动机

**领域原来卡在哪里。** 代码生成的上限由闭源模型决定（Codex、GPT-3.5、GPT-4），开源社区主要有 StarCoder（15B/16B）和 CodeLlama（7B–34B）。作者认为闭源限制了研究，开源模型在能力上又明显落后（PDF p. 1–2）。

**现有方法缺什么。** 当时的代码预训练语料以**文件**为单位：同一个项目里的文件被打散、各自去重、各自成为样本。这样模型看不到"一个文件调用另一个文件里定义的函数"这种跨文件结构，而真实的代码补全恰恰需要它。另外，去重在文件级做，会把一个仓库拆碎，破坏项目结构（PDF p. 2、p. 4–5）。

**为什么在这个时间点。** DeepSeek 刚在 P01 中验证了自己的基座配方（LLaMA 式架构、超参数 scaling law、多阶段学习率）。把同一套配方用到代码上、并把语料单位从文件改为仓库，是自然的下一步。CrossCodeEval 这类跨文件补全基准也刚出现，可以检验仓库级数据的价值（PDF p. 2、p. 14）。

**本文的切入点。** 不改架构（与 DeepSeek LLM 相同），只在数据和训练目标上做文章：仓库级依赖排序与去重、FIM 比例的消融、16K 长上下文。最后再加一组"从通用基座继续预训练"的对照（v1.5），回答"代码模型该从零训练还是从通用模型出发"（PDF p. 2、p. 15–16）。

## 2. 研究问题与核心主张

### 研究问题

1. 按仓库组织、按依赖排序的代码语料，能否提升跨文件补全能力？
2. FIM 训练应该占多大比例，用哪种实现方式？
3. 从零训练的代码模型能否在代码生成、补全、数学推理上超过 CodeLlama，并接近 GPT-3.5？
4. 从通用 LLM 继续预训练的代码模型，与从零训练相比如何取舍？

### 核心主张

- **性能**：33B Base 在开源代码模型中最强，6.7B 已超过 CodeLlama-34B；33B Instruct 超过 GPT-3.5-Turbo（PDF p. 2、p. 11）。
- **仓库级预训练有效**：去掉仓库级预训练后，CrossCodeEval 上各语言都下降（PDF p. 14）。
- **FIM 有权衡**：100% FIM 的填空能力最强但生成能力最差，选 50% PSM 作为折中（PDF p. 7–8）。
- **通用基座优先**：v1.5 在基本保持代码能力的同时显著提升数学和自然语言能力，作者据此认为最有效的代码模型应建立在强通用 LLM 之上（PDF p. 15–17）。

## 3. 核心概念与方法机制

| 概念 | 含义 | 在本文中的作用 |
|---|---|---|
| 仓库级样本 | 同一仓库内有依赖关系的文件，按拓扑序拼成一条训练序列 | 让模型在预训练时看到跨文件上下文 |
| 依赖解析 | 用正则抽取 import / using / include，构建文件依赖图 | 决定文件的拼接顺序 |
| 仓库级去重 | 把拼好的仓库整体当作一个样本做近重复去重 | 避免文件级去重拆碎仓库 |
| FIM（Fill-in-the-Middle） | 把文档切成前缀、中间、后缀，训练模型在给定前后缀时生成中间 | 支持编辑器里的光标处补全 |
| PSM / SPM | FIM 的两种排列：前缀-后缀-中间 / 后缀-前缀-中间 | 本文用 PSM |
| MSP | 掩码片段预测（类 T5），作为 FIM 的对照 | 消融中效果最差 |
| 线性 RoPE 缩放 | 把位置索引按比例压缩，配合增大 base | 把上下文从 4K 扩到 16K |

### 数据流水线：从 GitHub 到 798 GB 仓库级语料

Figure 2 是整份数据工程的地图，后面的每一步都对应图上的一个方框。

![Figure 2：DeepSeek-Coder 训练数据的构建流程](./assets/P03/figure-02-data-pipeline.webp)

从左往右读：先爬取 2023 年 2 月之前创建的 GitHub 公开仓库，经过规则过滤，再做依赖解析和仓库级去重，最后用编译器和质量模型筛掉低质量代码。这条流水线最终产出 87 种语言、798 GB、6.03 亿个文件的代码数据（PDF p. 3–5）。整体训练数据是 87% 代码、10% 与代码相关的英文自然语言（GitHub Markdown、StackExchange）、3% 中文非代码语料（PDF p. 3）。

*图源：论文 Figure 2，PDF p. 3；裁切了图及图注。*

**规则过滤**沿用 StarCoder 的做法：平均行长不超过 100、最大行长不超过 1000 个字符；字母字符占比至少 25%；去掉 `<?xml version=` 开头的文件（XSLT 除外）；HTML 要求可见文本占 20% 以上且不少于 100 字符；JSON/YAML 只保留 50–5000 字符的文件。这一步只保留了原始数据的 32.8%（PDF p. 3–4）。

**质量筛选与去污染**：用编译器、质量模型和启发式规则去掉语法错误、可读性差、模块化程度低的代码。去污染覆盖 HumanEval、MBPP、GSM8K、MATH 四个基准：文件与测试数据有任何 10-gram 相同就删除；测试数据中 3–10 gram 的短字符串用精确匹配（PDF p. 5）。注意这里只列了四个基准，DS-1000、CrossCodeEval 等其余评测是否去污染，论文没有说明。

### 依赖解析：带环的拓扑排序

这是全文唯一的算法贡献。目标是让被依赖的文件出现在依赖它的文件之前，这样模型读到调用处时，定义已经在上下文中。

![Algorithm 1：仓库内文件依赖分析的拓扑排序](./assets/P03/algorithm-01-topological-sort.webp)

算法先用正则抽取每个文件引用了哪些文件（Python 的 import、C# 的 using、C 的 include），如果文件 A 依赖文件 B，就连一条 B→A 的边并给 A 的入度加一。然后对图的每个连通子图做拓扑排序。关键的改动在排序那一步：标准拓扑排序每次只能取入度为 0 的节点，遇到循环依赖就卡住；Algorithm 1 改为每次取**入度最小**的节点，所以能处理环（PDF p. 4–5）。排好序的每个子图拼成一个样本，每个文件前面加一行注释写明文件路径。

*图源：论文 Algorithm 1，PDF p. 4；裁切了算法框。*

**最小算例。** 设仓库里有四个文件：`utils.py`（不依赖别人）、`model.py` import utils、`train.py` import model 和 utils、`cli.py` import train。依赖图的边是 utils→model、utils→train、model→train、train→cli，入度分别为 0、1、2、1。按算法：先取 utils（入度 0），删边后 model 入度变 0、train 变 1；取 model，train 变 0；取 train，cli 变 0；取 cli。拼出的样本顺序是

```
# utils.py
...
# model.py
...
# train.py
...
# cli.py
...
```

如果再加一条 utils import cli 形成环，所有节点入度都不为 0，标准算法无法开始；Algorithm 1 会先取入度最小的那个节点，把环"剪开"后继续。（读者构造的例子，规则来自 PDF p. 4–5。）

**仓库级去重**紧接其后：把拼好的整个仓库当作一个样本做近重复检测，而不是逐文件去重，这样不会因为某个常见文件（如 LICENSE 附带的样板代码）重复就把仓库拆散（PDF p. 5）。

### FIM：比例与实现方式的消融

FIM 的格式是把一篇文档随机切成三段，按 PSM 顺序排列：

$$\texttt{<｜fim\_start｜>}f_{pre}\texttt{<｜fim\_hole｜>}f_{suf}\texttt{<｜fim\_end｜>}f_{middle}\texttt{<|eos\_token|>}$$

模型读完前缀和后缀后生成中间段。问题是 FIM 样本占多大比例。作者用 1.3B 模型在 Python 子集上比较了四种配置：fim_0（不做 FIM）、fim_0.5（50% PSM）、fim_1.0（100% PSM）、msp_0.5（50% 掩码片段预测）。

![Figure 3：FIM 训练策略对 HumanFIM、HumanEval、MBPP 的影响](./assets/P03/figure-03-fim-ablation.webp)

三个子图的横轴都是训练步数（约 9000 步），纵轴分别是 HumanFIM（填空）、HumanEval 和 MBPP（左到右生成）的通过率。HumanFIM 上，fim_1.0（蓝）最高，峰值约 0.66 后回落到约 0.60；fim_0.5（红）最终约 0.62；msp_0.5 只有约 0.41。但到了 HumanEval 和 MBPP，顺序反过来：fim_1.0 最低（约 0.15 和 0.18），fim_0 最高（HumanEval 约 0.19），fim_0.5 介于两者之间（约 0.16）。作者据此说 FIM 与代码生成能力之间存在权衡，选择 50% PSM 作为折中，并且在打包之前、在文档级做 FIM（PDF p. 7–8）。

*图源：论文 Figure 3，PDF p. 7；裁切了图及图注。*

这个结论的范围要看清：它来自 1.3B 模型、Python 子集、单次运行，HumanEval 的绝对值只有 0.15–0.19，fim_0 与 fim_0.5 的差距约 3 分。在 33B、多语言、2T token 的正式训练中，50% FIM 对生成能力的代价有多大，论文没有再测。

### 架构、超参数与长上下文

架构与 DeepSeek LLM（P01）相同：SwiGLU、RoPE、Pre-Norm；33B 用 GQA（组大小 8）；FlashAttention v2；BPE 分词器，词表 32,000（PDF p. 8）。优化器为 AdamW（$\beta_1=0.9$、$\beta_2=0.95$），**batch size 和学习率按 DeepSeek LLM 的 scaling law 设定**，学习率分三阶段，2000 步预热，每阶段乘以 $\sqrt{1/10}$，最终为初始值的 10%（PDF p. 8）。

| | 1.3B | 6.7B | 33B |
|---|---|---|---|
| 隐层维度 | 2048 | 4096 | 7168 |
| FFN 中间维度 | 5504 | 11008 | 19200 |
| 层数 | 24 | 32 | 62 |
| 注意力头数 | 16 | 32 | 56（GQA 8） |
| batch size | 1024 | 2304 | 3840 |
| 最大学习率 | 5.3e-4 | 4.2e-4 | 3.5e-4 |

*表源：论文 Table 2，PDF p. 9。*

6.7B 的 batch 和学习率与 P01 的 DeepSeek 7B（2304、4.2e-4）完全相同，印证了"沿用 P01 的 scaling law"这一说法。

**长上下文**（§3.6）：RoPE 线性缩放因子从 1 改为 4，base 从 10000 改为 100000，再用 batch 512、序列长度 16K 额外训练 1000 步，学习率沿用最后阶段。作者说理论上能处理 64K，但在 16K 以内最可靠（PDF p. 9）。1000 步、约 8B token 的扩展预算很小，论文没有给出 16K 以上的检索或补全测试。

**指令微调**（§3.7）：Alpaca 格式，用 `<|EOT|>` 分隔每轮对话；cosine 调度，100 步预热，学习率 1e-5，batch 4M token，共 2B token（PDF p. 9）。SFT 数据的来源和构成论文没有给出。

## 4. 实验设计与评测协议

| 能力 | 基准 | 设置 | 用途 |
|---|---|---|---|
| 多语言生成 | HumanEval（8 种语言）、MBPP | 贪心解码，0-shot / few-shot | 主结果 |
| 库调用 | DS-1000（7 个 Python 库） | 补全模式 | 实际数据科学场景 |
| 竞赛编程 | LeetCode Contest（自建 180 题） | 2023-07 到 2024-01 的周赛，每题 100 个测试 | 训练截止之后的 held-out 评测 |
| 单行填空 | HumanEval 单行 FIM（Python/Java/JS） | 行级精确匹配 | 编辑器补全 |
| 跨文件补全 | CrossCodeEval（Py/Java/TS/C#） | 最大序列 2048、输出 50、BM25 检索 512 token 跨文件上下文 | 检验仓库级预训练 |
| 程序辅助数学 | PAL：GSM8K、MATH 等 7 个基准 | 生成 Python 程序求解 | 代码作为推理工具 |

*表源：PDF p. 10–15。*

**为什么这样设计。** 前两项是代码模型的常规比较；LeetCode Contest 是作者自建的 held-out 集，题目全部晚于训练数据截止时间（2023 年 2 月），用来回应"刷榜"的质疑，这与 P01 中用 LeetCode 周赛做 held-out 的思路一致。CrossCodeEval 的仓库创建于 2023 年 3–6 月，同样晚于数据截止时间，所以它既是跨文件能力的测试，也是污染较少的测试，是检验"仓库级预训练"最合适的基准（PDF p. 14）。需要注意，基线是作者用同一脚本和环境重跑的（"re-implemented the baseline results"），不是引用原论文的数字（PDF p. 11、p. 16）。

## 5. 主要发现

| # | 发现 | 证据 | 强度 |
|---|---|---|---|
| F1 | 33B Base 在多语言 HumanEval / MBPP 上领先 CodeLlama-34B，6.7B 即可超越 | Table 3，PDF p. 11 | 中：作者重跑基线 |
| F2 | 33B Instruct 超过 GPT-3.5，但与 GPT-4 差距明显；held-out LeetCode 上同样如此 | Table 3、Table 5，PDF p. 11–13 | 中：自建集，作者承认可能有污染 |
| F3 | FIM 补全在 Java/JS 上领先，Python 上不如 CodeLlama | Table 6，PDF p. 13 | 中弱：Mean 列与算术平均不符 |
| F4 | 仓库级预训练提升跨文件补全，但幅度很小 | Table 7，PDF p. 14 | 弱：单次消融，Python 几乎为零 |
| F5 | 程序辅助数学推理领先 CodeLlama-34B | Table 8，PDF p. 15 | 中 |
| F6 | 从通用基座继续预训练：代码小降、数学和推理大涨 | Table 10–11，PDF p. 16 | 中：只有 7B 一个规模 |

### 5.1 多语言 HumanEval 与 MBPP：开源领先，与 GPT-4 仍有差距

Table 3 是论文的主结果。所有模型都用贪心解码，基线由作者重跑（PDF p. 10–11）。

| 模型 | HumanEval Python | HumanEval 8 语言平均 | MBPP |
|---|---|---|---|
| CodeLlama-Base 34B | 48.2 | 41.0 | 55.2 |
| DeepSeek-Coder-Base 1.3B | 34.8 | 28.3 | 46.2 |
| DeepSeek-Coder-Base 6.7B | 49.4 | 44.7 | 60.6 |
| DeepSeek-Coder-Base 33B | **56.1** | **50.3** | **66.0** |
| GPT-3.5-Turbo | 76.2 | 64.9 | 70.8 |
| GPT-4 | **84.1** | **76.5** | **80.0** |
| DeepSeek-Coder-Instruct 1.3B | 65.2 | 48.4 | 49.4 |
| DeepSeek-Coder-Instruct 6.7B | 78.6 | 66.1 | 65.4 |
| DeepSeek-Coder-Instruct 33B | 79.3 | 69.2 | 70.0 |

*表源：论文 Table 3，PDF p. 11；节选。*

Base 层面，33B 比 CodeLlama-34B 的 8 语言平均高 9.3 分、MBPP 高 10.8 分，即摘要里的"9% 和 11%"；6.7B 已经超过 CodeLlama-34B（44.7 vs 41.0，60.6 vs 55.2）。Instruct 层面，33B 在 HumanEval 上超过 GPT-3.5，但 MBPP（70.0）略低于 GPT-3.5（70.8），与 GPT-4 在两项上都差 7–10 分。

一个值得注意的细节：SFT 对 HumanEval 的提升远大于对 MBPP 的提升。1.3B 的 HumanEval 平均从 28.3 升到 48.4，MBPP 只从 46.2 升到 49.4；33B 的 MBPP 从 66.0 升到 70.0。读者推断：HumanEval 是函数签名 + docstring 的补全格式，SFT 后模型更擅长理解自然语言指令；MBPP 本身就是自然语言描述，Base 的 few-shot 已能处理，SFT 的增益主要是"格式"而非能力，这与 P01"SFT 学到的是格式"的观点一致，但论文没有做这方面的分析。

DS-1000（Table 4，PDF p. 12）的格局相同：33B Base 平均 40.2，CodeLlama-34B 为 34.3，6.7B 为 30.5；1.3B 只有 16.2，低于所有基线。七个库中 Pandas 最低（25.8），Matplotlib 最高（56.1）。

### 5.2 LeetCode Contest：held-out 题目上的真实差距

为了检验训练截止后的能力，作者收集了 2023 年 7 月到 2024 年 1 月的 180 道 LeetCode 周赛题（简单 45、中等 91、困难 44），每题 100 个测试用例，并在 GitHub 公开（PDF p. 12）。

![Table 5：LeetCode Contest 基准上的表现](./assets/P03/table-05-leetcode.webp)

表中按难度分三列加总分。33B Instruct 总分 27.8，高于 GPT-3.5-Turbo（23.3）和所有开源模型（Phind-CodeLlama-V2 13.3、CodeLlama-Instruct 34B 9.4），但只有 GPT-4-Turbo（40.6）的约三分之二。困难题上差距最明显：33B 只有 9.1，GPT-4-Turbo 为 25.0。带 "+CoT" 的行是在 prompt 里加了一句"先写分步提纲，再写代码"（PDF p. 12–13）。

*图源：论文 Table 5，PDF p. 13；裁切了表及表注。*

**CoT 的效果并不一致。** 33B 加 CoT 后总分从 27.8 升到 28.9，中等题从 22.0 升到 25.3、困难题从 9.1 升到 11.4，但简单题反而从 57.8 降到 53.3。6.7B 的总分从 19.4 升到 21.1，困难题却从 9.1 降到 4.5；1.3B 完全不变（7.2）。作者只说 CoT 对较难的题有帮助（PDF p. 13）。在 44 道困难题上，9.1% 对应 4 题、4.5% 对应 2 题、11.4% 对应 5 题，这样的差异在单次贪心解码下很可能落在噪声范围内（读者按题数换算）。

**作者承认的污染风险**：GPT-4-Turbo 和 DeepSeek-Coder 在 7–8 月的题目上得分更高，作者认为不能完全排除数据污染（PDF p. 13）。这对 DeepSeek-Coder 而言有些奇怪，因为它的代码数据截止于 2023 年 2 月；读者推断，可能的来源是 SFT 数据或网页文本，或者只是 7–8 月的题目本身较简单，论文没有区分。

### 5.3 FIM 单行填空：Java/JS 领先，Python 落后

| 模型 | Python | Java | JavaScript | 平均（论文报告） |
|---|---|---|---|---|
| SantaCoder 1.1B | 44.0 | 62.0 | 74.0 | 69.0 |
| StarCoder 16B | 62.0 | 73.0 | 74.0 | 69.7 |
| CodeLlama-Base 7B | 67.6 | 74.3 | 80.2 | 69.7 |
| CodeLlama-Base 13B | **68.3** | 77.6 | 80.7 | 75.5 |
| DeepSeek-Coder-Base 1.3B | 57.4 | 82.2 | 71.7 | 70.4 |
| DeepSeek-Coder-Base 6.7B | 66.6 | **88.1** | 79.7 | 80.7 |
| DeepSeek-Coder-Base 33B | 65.4 | 86.6 | **82.5** | **81.2** |

*表源：论文 Table 6，PDF p. 13；表中模型规模写作"1B / 7B"，此处按正文统一为 1.3B / 6.7B。*

DeepSeek-Coder 的优势集中在 Java（领先 CodeLlama-13B 约 10 分），Python 上三个规模都低于 CodeLlama-7B 和 13B。作者据此说 1.3B 能超过更大的模型，并推荐用 6.7B 做补全工具，因为它在效率和准确率之间平衡最好（PDF p. 13–14）。

**读者复算发现 Mean 列有问题。** 对三门语言取算术平均：SantaCoder 应为 60.0（报告 69.0），CodeLlama-7B 应为 74.0（报告 69.7），DeepSeek-Coder 6.7B 应为 78.1（报告 80.7），33B 应为 78.2（报告 81.2）；StarCoder、CodeLlama-13B、1.3B 的报告值则与算术平均一致。论文没有说明 Mean 是否按题数加权。如果用算术平均，DeepSeek-Coder 33B 仍然第一，但与 CodeLlama-13B 的差距从 5.7 分缩小到 2.7 分。

### 5.4 跨文件补全：仓库级预训练的唯一直接证据

CrossCodeEval 是检验"仓库级预训练"最直接的地方，也是全文唯一的仓库级消融。

![Table 7：CrossCodeEval 跨文件补全结果](./assets/P03/table-07-crosscodeeval.webp)

表中每种语言报告 EM（精确匹配）和 ES（编辑相似度）两个指标。"+ Retrieval" 表示用 BM25 检索 512 token 的跨文件上下文放进 prompt；最后一行 "w/o Repo Pre-training" 是同为 6.7B、但不做仓库级拼接的模型。在检索设置下，DeepSeek-Coder 6.7B 全面超过 CodeLlama-7B（Python EM 16.14 vs 13.02，C# 16.23 vs 13.19），也超过 StarCoder 15B（PDF p. 14）。

*图源：论文 Table 7，PDF p. 14；裁切了表及表注。*

关键的对比是最后两行：

| EM | Python | Java | TypeScript | C# |
|---|---|---|---|---|
| 6.7B + Retrieval | 16.14 | 17.72 | 14.03 | 16.23 |
| w/o Repo Pre-training | 16.02 | 16.64 | 13.23 | 14.48 |
| 差值 | +0.12 | +1.08 | +0.80 | +1.75 |

*表源：论文 Table 7，PDF p. 14；差值为读者计算。*

作者说这"表明了仓库级预训练的有效性"（PDF p. 14）。但幅度很小：Python 只有 0.12 EM，而且 Python 的 ES 在去掉仓库级预训练后反而略高（66.65 vs 66.51）。论文没有交代 w/o 模型的训练细节（是否同样 2T token、同样数据，只是改成文件级排列？），也没有多次运行。读者推断：Python 的 import 关系最规范，理应是依赖排序最受益的语言，它几乎没有提升，说明在有 BM25 检索提供跨文件上下文时，预训练阶段的仓库级排列能补充的信息有限；收益最大的 C# 则可能与 `using` 解析覆盖的依赖类型有关。这些都是推测，论文没有分析。

整体看，"仓库级预训练"作为标题级卖点，证据是全文最薄弱的部分之一。

### 5.5 程序辅助数学推理

PAL 设置下，模型把数学题写成 Python 程序并执行。7 个基准（GSM8K、MATH、GSM-Hard、SVAMP、TabMWP、ASDiv、MAWPS）上，33B Base 平均 65.8，CodeLlama-34B 为 62.0；GSM8K 60.7 vs 58.2，MATH 29.1 vs 21.2；6.7B 平均 54.7（PDF p. 15）。代码预训练确实带来了"用程序做推理"的能力，这是 P04 DeepSeekMath 从 DeepSeek-Coder 出发做数学继续预训练的伏笔。

一个异常：1.3B 的 MATH（16.8）高于 GSM8K（14.6），通常 MATH 远难于 GSM8K。论文没有解释，可能与 PAL 在 MATH 上的题型分布或小模型的随机性有关。

### 5.6 v1.5：从通用基座继续预训练

§5 补充了一组实验：从 DeepSeek-LLM-7B Base（P01）出发，用 2T token 继续预训练，只用 next-token prediction（不做 FIM），上下文 4K，得到 DeepSeek-Coder-v1.5 6.9B（PDF p. 15）。数据配比是代码 70%、Markdown 与 StackExchange 10%、与代码相关的自然语言 7%、与数学相关的自然语言 7%、中英双语自然语言 6%（Table 9，PDF p. 15）。

| 基准 | Coder-Base 6.7B（从零） | Coder-Base v1.5 6.9B（继续预训练） | 变化 |
|---|---|---|---|
| HumanEval | 44.7 | 43.2 | −1.5 |
| MBPP | 60.6 | 60.4 | −0.2 |
| GSM8K | 43.2 | 62.4 | +19.2 |
| MATH | 19.2 | 24.7 | +5.5 |
| MMLU | 36.6 | 49.1 | +12.5 |
| BBH | 44.3 | 55.2 | +10.9 |
| HellaSwag | 53.8 | 69.9 | +16.1 |
| ARC-Challenge | 32.5 | 47.2 | +14.7 |

*表源：论文 Table 10，PDF p. 16；变化列为读者计算。*

Instruct 版本的格局相同：HumanEval 66.1 → 64.1、MBPP 65.4 → 64.6，GSM8K 62.8 → 72.6、MATH 28.6 → 34.1、MMLU 37.2 → 49.5（PDF p. 16）。代码能力只轻微下降，数学、推理和常识能力大幅提升。作者的结论是"最有效的代码 LLM 是建立在强通用 LLM 之上的"（PDF p. 17）。

需要注意两个混杂因素：v1.5 的总训练量是 4T token（P01 的 2T + 继续预训练 2T），而 6.7B 只有 2T；v1.5 的继续预训练数据中加入了 7% 数学自然语言，这本身就可能带来 GSM8K 和 MATH 的提升。所以这组对比说明的是"通用基座 + 代码继续预训练"这条**整体路线**更好，而不是单独证明了"通用基座"这一个变量的作用。另外，v1.5 没有做 FIM、上下文只有 4K，所以它在补全工具场景下并不能直接替代 6.7B。

## 6. 贡献与创新

- **仓库级依赖排序的代码语料**。此前代码语料以文件为单位；本文用"取入度最小节点"的拓扑排序把同一仓库的文件按依赖顺序拼接，并在仓库级去重。效果是跨文件补全上有 0.1–1.75 EM 的提升。代价是只能处理 import 关系可被正则识别的语言，而且收益证据很弱。
- **FIM 比例的系统消融**。此前 Bavarian et al.（2022）的原论文认为 FIM 对左到右能力几乎没有代价（"FIM-for-free"，读者补充的背景，本文没有引述这一说法）；本文在 1.3B 上观察到 FIM 比例越高、HumanEval 越低，选 50% PSM 作为折中，并显示 MSP 明显不如 PSM。这是后续代码模型设置 FIM 比例的一个常用参考。代价是只在小模型、Python 子集上验证。
- **开源的强代码模型系列**。1.3B–33B 全系列开源，许可证允许商用，33B 在当时开源代码模型中最强。代价是基线由作者重跑，与原论文数字不完全可比。
- **"通用基座优先"的经验证据**。v1.5 给出了一组从同一团队、同一评测体系出发的对照，显示继续预训练路线在几乎不损失代码能力的前提下大幅提升推理能力。这条结论直接决定了 P08 Coder-V2 从 DeepSeek-V2 继续预训练的路线。代价是对照中混入了训练总量和数学数据的差异。
- **held-out LeetCode Contest 基准**。180 道训练截止后的周赛题，带 100 个测试用例并公开，延续了 P01 的 held-out 评测思路。

## 7. 可信度评估

### 论证依赖的未检验假设

- 正则抽取的 import 关系能反映真实的跨文件依赖，拓扑序拼接对模型有用。
- 1.3B、Python 子集上观察到的 FIM 权衡，在 33B、多语言、2T token 上依然成立，50% 是合适的折中点。
- 10-gram 去污染足以排除 HumanEval、MBPP 等基准的泄漏，其余基准无需去污染。
- v1.5 与 6.7B 的差异主要来自"通用基座"，而不是训练总量和数学数据。

### 作者承认的局限

- LeetCode Contest 上不能完全排除数据污染（PDF p. 13）。
- 长上下文在理论上可到 64K，但 16K 以内最可靠（PDF p. 9）。
- FIM 与代码补全能力存在权衡（PDF p. 7–8）。

### 读者识别的局限

- **仓库级预训练证据弱**：只有一组 6.7B 的单次消融，Python EM 只多 0.12、ES 反而略低；w/o 模型的训练设置没有说明。
- **基线由作者重跑**：Table 3 等主表中的基线分数来自作者的评测框架，与各模型原论文数字可能不同。
- **Table 6 的 Mean 列与算术平均不符**：四行偏差 2.6–9 分，论文没有说明计算方式（见 §5.3）。
- **文本内的不一致**：正文介绍 Figure 4 时称"DeepSeek-Coder-Instruct 34B"，实际模型是 33B（PDF p. 9）；结论段说 v1.5 继续预训练用了"2 billion tokens"，而 §5 写的是"2 trillion tokens"（PDF p. 15–16）。按上下文，2T 是正确的。
- **CoT 增益不稳定**：6.7B 困难题从 9.1 降到 4.5，33B 简单题下降，样本量小且单次解码。
- **SFT 数据不透明**：2B token 指令数据的来源、构成、是否去污染都没有给出。
- **去污染范围有限**：只覆盖 HumanEval、MBPP、GSM8K、MATH 四个基准。
- **长上下文没有评测**：16K 扩展只训练了 1000 步，正文没有任何长上下文基准的结果。

### 总体裁定

- **最可信的部分**：主结果的大方向（33B 在开源代码模型中领先）、FIM 权衡的定性结论，以及 v1.5 对照显示的"代码小降、推理大涨"。
- **最薄弱的部分**：仓库级预训练的收益，这是标题级卖点，但证据只是一组很小的消融差值。
- **替代解释**：主结果的领先可能主要来自数据规模和质量筛选（2T token、87% 代码、严格过滤），而不是仓库级排列；论文没有做能区分这两者的消融。
- **适用边界**：dense Transformer、2T token 从零训练、16K 以内的上下文；FIM 比例结论只在 1.3B 上验证。
- **总体可信度**：中等。作为一份开源模型的技术报告，模型能力的证据充分；但方法层面的因果主张（仓库级预训练、FIM 比例）证据偏弱。

## 8. 可复用知识

### 可引用的观点

- FIM 与左到右生成存在权衡：100% FIM 填空最强、生成最差；50% PSM 是折中（PDF p. 7–8，1.3B 实验）。
- PSM 形式的 FIM 明显优于类 T5 的掩码片段预测（HumanFIM 约 0.62 vs 0.41，PDF p. 7）。
- 从通用 LLM 继续预训练的代码模型，代码能力与从零训练相当，数学和推理能力强得多（PDF p. 16）。
- 传统基准上的领先在 held-out 竞赛题上会缩小：33B Instruct HumanEval 只比 GPT-4 低 5 分，LeetCode Contest 上低 13 分（PDF p. 11、p. 13）。
- 在有检索提供跨文件上下文时，仓库级预训练的边际收益很小（PDF p. 14，读者推断）。

### 可复用的方法与工具

- **取入度最小节点的拓扑排序**（Algorithm 1）：可直接用于构造仓库级代码样本，能处理循环依赖。
- **仓库级近重复去重**：把拼接后的仓库当作一个样本去重，保留项目结构。
- **StarCoder 式规则过滤的具体阈值**：行长、字母占比、HTML/JSON/YAML 的长度要求（PDF p. 3–4）。
- **10-gram + 短串精确匹配的去污染规则**（PDF p. 5）。
- **线性 RoPE 缩放 ×4 + base 100000 + 1000 步**的低成本上下文扩展配方（PDF p. 9）。
- **LeetCode Contest 基准**：180 题、每题 100 测试，github.com/deepseek-ai/DeepSeek-Coder。
- **开源权重**：1.3B / 6.7B / 33B 的 Base 与 Instruct，以及 v1.5 7B。

## 10. 关键原文

- "This indicates a trade-off between FIM and code completion abilities."（PDF p. 7–8）：这表明 FIM 能力与代码补全（左到右生成）能力之间存在权衡。
- "selects nodes with minimal in-degrees, which allows it to handle cycles within the graph"（PDF p. 5）：算法选取入度最小的节点，因此能处理图中的环。
- "We perform deduplication at the repository level of code, rather than at the file level"（PDF p. 5）：在仓库级而不是文件级做去重。
- "the model delivers its most reliable outputs within a 16K token range"（PDF p. 9）：模型在 16K token 以内的输出最可靠。
- "the possibility of data contamination cannot be entirely ruled out"（PDF p. 13）：不能完全排除数据污染的可能。
- "the most effective code-focused Large Language Models (LLMs) are those built upon robust general LLMs"（PDF p. 17）：最有效的代码 LLM 是建立在强通用 LLM 之上的。

## 11. 核验记录

- **阅读范围**：arXiv 2401.14196v2（2024-01-26 版本），共 23 页。完整阅读了正文 §1–§6 和附录 Figure 5–7。参考文献只核对了 StarCoder、CodeLlama、CrossCodeEval、Bavarian et al.（FIM）等与论证相关的条目。
- **页码约定**：本 PDF 的印刷页码等于 PDF 页码，统一标注为 `PDF p. N`。§10 的六条引文都在抽取文本中逐字核对过原句和页码；第一条在 p. 7 末尾到 p. 8 开头跨页。
- **复算**：Table 6 各行的算术平均、Table 7 的 EM 差值、Table 10 的变化列、LeetCode 困难题的题数换算，均由读者计算，论文没有直接给出。
- **数值读取**：Figure 3 中的具体数值（如 0.66、0.62、0.41、0.15–0.19）是读图估计。
- **release_date**：取 arXiv v1 提交日期 2024-01-25；本次阅读的是 v2（2024-01-26）。
- **未覆盖**：附录 Figure 7（8 项指标随 2T token 的训练曲线，验证集为训练语料中抽取的 8000 个文件）只看了趋势，没有逐点读取；Figure 4–6 的生成示例只浏览。
