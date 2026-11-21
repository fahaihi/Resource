---
title: "DeepSeek-VL: Towards Real-World Vision-Language Understanding"
type: report
order: 5
summary: DeepSeek-VL's main lesson is not a new module but a recipe for adding vision to a language model without damaging language, including a SAM high-resolution branch fixed at 576 tokens.
summaryZh: DeepSeek-VL 的核心经验不是某个新模块，而是一套"在语言模型上加视觉、但别把语言弄坏"的配方：高分辨率靠 SAM 分支但固定 576 token…
date: 2026-10-18
lang: zh
tags:
  - 多模态
paper:
  title: "DeepSeek-VL: Towards Real-World Vision-Language Understanding"
  authors: Haoyu Lu, Wen Liu, Bo Zhang et al.
  venue: arXiv 预印本（DeepSeek-AI 技术报告） · 2024
  url: https://arxiv.org/abs/2403.05525
---

> [!note] 系列位置 5 / 36
> 以 P01 DeepSeek LLM 为语言骨干；后继为 P13 Janus 与 P15 VL2

> [!abstract] 快速导读
> **问题**：2024 年初的开源视觉语言模型（VLM）在榜单上追得很近，但真实使用体验和 GPT-4V 差距明显。作者把原因归为四点：预训练不足、SFT 数据偏学术集、输入分辨率低（336/448），以及多模态训练会损伤语言能力。
>
> **做法**：在 DeepSeek LLM（1B / 7B）上接一个混合视觉编码器——SigLIP-L 看 384×384 的语义，SAM-B 看 1024×1024 的细节——两路特征在通道维拼接后仍只占 576 个视觉 token。训练分三段：先只训 adaptor，再联合预训练 LLM（**文本数据占 70%**，并从纯文本逐步"预热"到目标配比），最后做 SFT。SFT 数据按一套从真实 GPT-4V/Gemini 用例归纳的分类体系挑选。
>
> **结论**：7B 在通用理解榜单（如 MMBench、SEED）上领先同尺寸开源模型；语言基准大体持平 DeepSeek-LLM-7B-Chat，但 GSM8K 掉了 8 分。1.3B 上的消融显示：纯多模态预训练会让语言 PPL 持续变差，加入文本可以止住；只加大 stage 1 的数据没有用。
>
> **可信度提醒**：几乎所有设计消融都做在 **只用 SigLIP 的 1B 模型**上，单次运行、曲线噪声大，而最终 7B 用的是 SigLIP+SAM；"7:3"配比本身没有在 30% 多模态这一点直接实验过，Figure 4 的图注还把比例写反了。真实场景优势主要靠自建的 100 题人工评测和 GPT-4V 裁判，证据偏弱。

> [!summary] 一句话结论
> DeepSeek-VL 的核心经验不是某个新模块，而是一套"在语言模型上加视觉、但别把语言弄坏"的配方：高分辨率靠 SAM 分支但固定 576 token，语言能力靠 70% 文本数据和配比预热来保住，小模型消融靠选项 PPL 评测来去噪。

## 1. 研究背景与动机

**开源与闭源的差距在真实场景。** 作者承认开源 VLM 在 benchmark 上进步很快，但认为真实使用体验与 GPT-4V、Gemini 仍有明显差距（PDF p. 3）。

**四个归因。** 一是多数开源方案把算力花在指令微调上，预训练不充分；二是 SFT 常把学术数据集拼在一起，刷榜有效但不贴近真实用法；三是视觉编码器多为 336 或 448 分辨率，难以处理 OCR 和小物体；四是已有做多模态预训练的工作忽视了语言能力的保持，训练越久语言退化越明显（PDF p. 3）。

**DeepSeek 的出发点。** 这是 DeepSeek 第一份多模态报告，语言骨干直接取自 P01 DeepSeek LLM 的中间 checkpoint：1B 版训练过约 500B 文本 token，7B 版约 2T（PDF p. 11）。它的定位是"通用助手"，同时要求语言能力不掉，这一点决定了后面大部分设计。

**与本专项主线的关系。** 本文的视觉编码与 adaptor 设计在后续被 P15 VL2 的动态切片替换，但"文本数据保底 + 分阶段训练"的思路一直延续；结尾已预告要用 MoE 扩大规模（PDF p. 23），对应 P15。

## 2. 研究问题与核心主张

### 研究问题

1. 在固定的视觉 token 预算下，怎样让模型同时拿到高层语义和 1024 分辨率的细节？
2. 在已训练好的 LLM 上做多模态预训练，怎样避免语言能力退化？
3. 小模型上的消融结论能否可靠地指导 7B？

### 核心主张

- **论文陈述**：SigLIP-L（384）+ SAM-B（1024）的混合编码器能把 1024×1024 图像压成 576 个 token（PDF p. 5、10）。
- **论文陈述**：语言数据至少占 70% 才能保住语言知识；配比"预热"（从纯文本逐步降到目标配比）进一步减轻早期语言退化（PDF p. 5、21）。
- **论文陈述**：对 1B 模型，把评测从生成式改成选项 PPL，并在预训练中混入少量 SFT 数据，可以让小模型的实验信号稳定（PDF p. 5、14）。
- **论文陈述**：DeepSeek-VL-7B 在同尺寸开源模型中领先多数基准，语言能力基本保持（PDF p. 16、18）。

## 3. 核心概念与方法机制

| 概念 | 含义 |
|---|---|
| Hybrid Vision Encoder | SigLIP-L（384×384，语义）与 SAM-B（1024×1024，低层细节）两路编码器并联 |
| VL Adaptor（Hybrid MLP） | 两路特征各过一层 MLP，按通道拼接后再过一层 MLP，映射到 LLM 输入空间 |
| Joint VL Pretraining | stage 2：冻结视觉编码器，同时训练 LLM 和 adaptor，混入大量纯文本 |
| Modality warm-up | 语言数据占比从 1 开始，逐步降到目标值（如 0.7） |
| Modality group training | 每个 global step 只取一种模态的 batch，避免文本样本等待图像样本 |
| MCPPL | Multi-choice PPL：把所有选项都输入，比较各选项位置的 PPL 选答案 |

### 混合视觉编码器：在 576 个 token 里放进 1024 分辨率

CLIP 家族编码器（包括 SigLIP）擅长语义，但有"CLIP-blind pairs"问题——视觉上不同的图被编成相近的向量，而且输入分辨率低，做密集 OCR 和视觉定位吃力（PDF p. 10）。作者因此加了一个纯视觉自监督的 SAM-B（ViTDet 结构）专门看细节，保留 SigLIP-L 看语义。

两路特征的形状对齐过程如下（PDF p. 10）：

| 步骤 | SAM-B 分支 | SigLIP-L 分支 |
|---|---|---|
| 输入 | 缩放到 1024×1024 | 384×384 |
| 编码输出 | 64×64×256 特征图 | 576×1024（24×24 个 patch） |
| 对齐 | 插值到 96×96×256 → 两层 stride-2 卷积 → 24×24×1024 → reshape 成 576×1024 | — |
| 融合 | 按通道拼接：576 个 token，每个 2048 维 | |

*表源：论文 §3.1，PDF p. 10；表格由读者整理。*

**最小算例：为什么正好是 576。** SigLIP-L 在 384×384 输入上按 16 像素切 patch，得到 $24\times24=576$ 个 token（patch 大小为读者按形状反推）。SAM-B 的 64×64 特征图若直接展平是 4096 个 token；作者先插值到 96×96，再经两次步长 2 的卷积（$96\to48\to24$），空间尺寸正好变成 24×24，与 SigLIP 一一对齐，通道从 256 升到 1024。于是两路可以在通道维拼接（$1024+1024=2048$），token 数不增加。代价是 SAM 分支的空间信息被压了 $(64/24)^2\approx7$ 倍；好处是高分辨率信息进入了每个 token，而序列长度不变，适合多轮对话和图文交错输入（PDF p. 5）。

adaptor 用的是"混合 MLP"：两路先各自过一层 MLP，拼接后再共同过一层（PDF p. 10）。§5.4 会看到，这个选择与"共享 MLP""分离 MLP"以及"按序列拼接"相比差距都在 1.7 分以内。

### 三阶段训练

下面这张图把三个阶段里哪些模块冻结、哪些可训（雪花表示冻结，火焰表示训练）以及各阶段数据画在一起。

![Figure 3：三阶段训练管线](./assets/P05/figure-03-training-stages.webp)

从左到右读：stage 1 只训 adaptor，数据是 125 万条 ShareGPT4V 图文描述和 250 万条文档 OCR 渲染对；stage 2 冻结视觉编码器、放开 LLM，数据是图文交错数据加纯文本序列；stage 3 是 SFT，训练 LLM、adaptor 和 SigLIP-L。整个训练只在文本部分计算 next-token 损失。图注没写出的一个细节是：**SAM-B 在 stage 3 仍然冻结，原因是显存不够**（PDF p. 12、15）。

*图源：论文 Figure 3，PDF p. 12；裁切了图及图注。*

### 数据：预训练 70% 是文本，SFT 近一半是文本

预训练数据（Table 1，PDF p. 7）的配比如下：图文交错 13.1%、图像描述 11.1%、表格与图表 2.1%、Web Code 0.4%、场景文字 OCR 1.2%、文档 OCR 2.1%，**纯文本 70.0%**（就是 DeepSeek-LLM 的 2T 文本语料）。

几类自建数据值得记下（PDF p. 6–7）：

- **Web Code**：从 The Stack 中约 146 万个 Jupyter notebook 里提取图表及其前面的代码，得到 200 万对"图像–代码"，再筛出单图且代码至少 5 行的 110 万条；另用 Websight 做 UI 反向渲染。
- **文档 OCR**：用 Nougat 工具把 140 万篇 arXiv 论文渲染成图文对；另外清洗了 86 万本英文、18 万本中文电子书和数百万道 K-12 试题，用 HTML 渲染工具转成图文对。

SFT 数据（Table 2，PDF p. 8）：自建的分类体系数据 10.5%、通用多模态（ShareGPT4V 等 GPT-4V 蒸馏集）35.5%、表格图表 4.1%、Web Code 2.0%、**纯文本 SFT 47.9%**。自建部分的做法是：从网上收集 GPT-4V 和 Gemini 的真实测试用例，归纳成一套分类体系（识别、转换、分析、常识推理、逻辑推理、评价、多图、安全，Table 3，PDF p. 9），再按体系为每张图挑选 prompt；同一套体系也用来构造人工评测集（PDF p. 8）。

### 训练基础设施

视觉编码器加文本 embedding 被当成流水线并行的第一层。这一层结构复杂、不适合张量并行，但计算量小，于是在所有张量并行 rank 上重复计算视觉编码器的前向；同时重新划分流水线各段的层数来平衡负载（PDF p. 15）。7B 在 64 台 8×A100 机器上训了 5 天，1B 在 16 台上训了 7 天（PDF p. 15）。

## 4. 实验设计与评测协议

| 项目 | 设置 |
|---|---|
| 模型 | DeepSeek-VL-1B（仅 SigLIP）、DeepSeek-VL-7B（SigLIP+SAM）（Table 4，PDF p. 16） |
| stage 1 | lr 1e-3，15000 步，batch 256，序列 512 |
| stage 2（7B） | lr 4.2e-5，42000 步，batch 2304，序列 4096，sequence packing |
| stage 2（1B） | lr 3e-5，96000 步，batch 1024，序列 4096 |
| stage 3 | lr 2e-5，10000 步，batch 256，序列 4096 |
| 优化器 | AdamW（β1=0.9，β2=0.95），weight decay 0，梯度裁剪 1.0 |
| 多模态评测 | MMMU、CMMMU、MMBench、MMBench-CN、SEED、OCRBench、POPE、MathVista、MM-Vet；生成式评测 + 贪心解码（PDF p. 16） |
| 语言评测 | HellaSwag、MMLU（选项 PPL）；GSM8K、AGIEval（生成式）；MBPP；Pile-test（PDF p. 17–18） |
| 人工评测 | 自建 100 题、7 类；另用 GPT-4V 做两两比较裁判（99 题）（PDF p. 18–19） |
| 消融模型 | 主要是 1B（1.3B）；stage 2 消融多在多模态:语言 = 60%:40% 下进行 |

*表源：论文 Table 4 与 §4，PDF p. 16–19；表格由读者整理。*

**为什么这样设计。** stage 2 学习率（4.2e-5）是 P01 DeepSeek LLM 7B 预训练学习率（4.2e-4）的十分之一，batch 同为 2304（读者对照 P01 得出）——这是"在已训好的 LLM 上继续训练"的典型做法：沿用原 batch，降低学习率以减少遗忘。消融放在 1B 上是出于成本；作者也明说，1B 的生成式指标在 stage 2 剧烈波动，难以监控训练，原因是模型容量小、预训练数据中没有 SFT 数据，导致"知道答案也生成不出正确格式"。为此他们改用 MCPPL 评测，并在预训练中混入少量 SFT 数据（PDF p. 13–14）。

## 5. 主要发现

| # | 发现 | 证据 | 强度 |
|---|---|---|---|
| 1 | 纯多模态的 stage 2 会持续损伤语言能力，加入文本可止住 | Figure 4（1B，6 条曲线） | 中：Pile PPL 趋势清楚，MMLU/HellaSwag 噪声大 |
| 2 | 只加大 stage 1 数据量无益 | Table 8 | 中：单次运行，平均分 57.5→55.6 |
| 3 | stage 2 联合预训练贡献最大，stage 1 有小幅增益 | Table 9 | 中：+4.3 / +0.7 平均分 |
| 4 | 模态分组提速 20% 且不掉点；配比预热主要改善训练早期的语言 PPL | Figure 8、9 | 弱–中：60:40 配比下单次运行 |
| 5 | SigLIP+SAM 的训练损失最低；混合 MLP adaptor 略优 | Figure 10、Table 10 | 弱：只有训练损失；Table 10 差距 ≤1.7 |
| 6 | 7B 在通用理解榜单领先同尺寸开源模型，语言基本持平但 GSM8K −8 | Table 5、7 | 中：公开基准，但对比对象设置不一 |

### 5.1 多模态与语言的配比：语言退化的因果链

Figure 4 是本文最关键的一张图：1B 模型在 stage 2 用 5 种多模态:语言配比训练，上两行四个面板是多模态与 MMLU，最后两个是 HellaSwag 和 Pile-test。颜色从浅橙（10%:90%）到深紫（100%:0%）依次加深；Pile-test 纵轴是 PPL，越低越好。

![Figure 4：不同模态配比下的 stage 2 曲线](./assets/P05/figure-04-modality-ratio.webp)

*图源：论文 Figure 4，PDF p. 14；裁切了图及图注。*

先看语言侧。Pile-test 面板里，100%:0%（深紫）的 PPL 从约 2.16 一路升到约 2.245，没有收敛迹象；其余四条都停在 2.14–2.17 之间，并按文本比例从低到高整齐排序。MMLU 与 HellaSwag 的纵轴范围很窄（MMLU 约 0.31–0.33），曲线来回交叉，只能大致看出 100%:0% 在后段偏低。再看多模态侧：60%、75%、100% 三条在 SeedBench、MMBench 上几乎重合（SeedBench 末段约 43），25%（第二浅的橙色）明显落后（约 38），10% 基本没涨（约 30）。

作者给出的机制解释（PDF p. 13）分两层：多模态语料大多过于简单，与语言数据的复杂度和分布差距大；两种模态在训练中存在竞争，导致 LLM 出现灾难性遗忘。因此链条是：**只喂简单的图文数据 → 梯度只朝多模态分布更新 → 语言分布上的 PPL 单调变差（遗忘）→ 混入原预训练文本，相当于持续回放原分布，切断这一漂移**。但这两个原因作者都没有单独验证（比如用"复杂多模态数据"替换来区分"数据太简单"和"模态竞争"），属于假说。

还有两个要注意的地方：

- **"7:3"没有被直接测过。** 最终选的是"语言:多模态 ≈ 7:3"（PDF p. 13），即 30% 多模态；实验里最接近的是 25%:75%，而它在多模态指标上明显落后于 60% 以上的三条。所以选 7:3 是"偏向保语言"的取舍，并非曲线上的最优点。另外，这些曲线是 MCPPL 指标，经过 stage 3 SFT 后差距可能缩小，但论文没有给出不同配比在 SFT 之后的对比。
- **图注写反了。** Figure 4 图注说"suitable ratio (multimodal:language=70%:30%)"，与正文"language to multimodal ... 7:3"和 Table 1 的"文本 70%"矛盾，应以正文和 Table 1 为准。

### 5.2 只训 adaptor 时，加数据没用

stage 1 只有一个两层 MLP 可训，作者问"数据 scaling 在这个阶段是否有效"。Table 8 和 Table 9 都是"跳过某些阶段后直接做 SFT"的对比，放在一起看：

![Table 8 与 Table 9：stage 1 数据量与各阶段贡献](./assets/P05/table-08-09-stage-ablation.webp)

*图源：论文 Table 8、Table 9，PDF p. 20；裁切了两张表及表注。*

Table 8：stage 1 从 2K 步加到 80K 步，平均分从 57.5 降到 55.1–55.6，没有一项指标单调上升。作者的解释是 adaptor 容量太小，装不下多模态任务所需的知识（PDF p. 19–20）。Table 9：只做 stage 1+3 是 57.4；做 stage 2+3 是 61.7；三段都做是 62.4。也就是说，真正的增益来自放开 LLM 的联合预训练（+4.3），stage 1 只在 stage 2 之上再加 0.7。Table 9 全流程一行的 MMC/SEED/POPE/MMMU 与 Table 6 中 DeepSeek-VL-1.3B 的数值一致（读者对照），说明这组消融就是在 1.3B 发布模型的配置上做的。

### 5.3 模态分组与配比预热

这两项都在多模态:语言 = 60%:40% 下测试，图中灰线是对照组，红/橙线是加入该策略后。

**模态分组**是工程问题：一个 batch 里同时有文本和图文样本时，反传要等最慢的图文样本，纯文本样本白白等待。改成每个 global step 只取一种模态后，训练效率提升 20%（PDF p. 20–21）。

![Figure 8：模态分组](./assets/P05/figure-08-modality-group.webp)

Figure 8 中，分组后 Pile-test PPL 全程低于不分组（末端约 2.166 对 2.169），MMBench 两条曲线交织。差距在 PPL 第三位小数上，而且只有一次运行，"不掉点"可以接受，"在语言上一致更优"则说得偏强。

*图源：论文 Figure 8，PDF p. 20；裁切了图及图注。*

**配比预热**：语言数据占比从 1 开始，逐步降到目标值（PDF p. 21）。作者的动机是"从一开始就按固定比例混入多模态数据会让模型不稳定"。

![Figure 9：配比预热](./assets/P05/figure-09-modality-warmup.webp)

Figure 9 中，预热的好处集中在训练早期：前 2000 步的 Pile-test PPL 约 2.142，不预热约 2.149；到 16000 步两条线基本重合（约 2.164），MMBench 也无明显差别。所以更准确的说法是"预热避免了早期的语言 PPL 跳变，最终收益很小"。论文没有说明预热持续多少步、按什么曲线下降。

*图源：论文 Figure 9，PDF p. 21；裁切了图及图注。*

### 5.4 视觉编码器与 adaptor 选择

![Figure 10 与 Table 10：编码器训练损失与 adaptor 结构](./assets/P05/figure-10-table-10-encoder-adaptor.webp)

*图源：论文 Figure 10 与 Table 10，PDF p. 22；裁切了图、表及其注释。*

上图是 stage 2 前 8000 步的训练损失：SigLIP+SAM（蓝线）明显最低（末段约 1.8，其余约 1.95），CLIP、SigLIP、SigLIP+DINO 三条几乎重合。这只说明加入高分辨率 SAM 分支后文本 token 更容易预测——训练数据里有大量 OCR 和文档渲染，这类数据最依赖分辨率——并不等于下游任务更好；编码器对比没有给出任何下游评测（PDF p. 21–22）。另外，Table 4 显示 1B 发布模型只用 SigLIP，SAM 只用在 7B 上，论文没有解释原因。

下表是 adaptor 结构对比（PDF p. 22）。"按序列拼接"为了保持 token 数，需要先沿宽或高方向池化；"按通道拼接"则分为混合、共享、分离三种 MLP。混合 MLP 平均 55.9，最高；但与第二名 Token Pooling-W（55.5）只差 0.4，与最差的 Pooling-H（54.2）也只差 1.7，而且各列最优分散在不同方案上。作者的解释（分离 MLP 能适配各自的特征分布，共享 MLP 有利于融合，混合兼得两者）是事后解释，没有单独验证。

### 5.5 7B 主结果：领先同尺寸，但不是全面领先

![Table 5：与闭源及开源模型对比](./assets/P05/table-05-main-7b.webp)

DeepSeek-VL-7B 在 MMB（73.2）、MMC（72.8）、SEED（70.4）、POPE（88.1）、MathV（36.1）上是同尺寸开源模型中最高的，SEED 已接近 GPT-4V（71.6）。但几项要分开看：MMMU 36.6 低于 Yi-VL 的 37.8；MM-Vet 41.5 低于 CogVLM（54.5）、Qwen-VL-Chat（47.3）和 LLaVA-Next-7B（43.9）；OCRBench 456，与 GPT-4V 的 659 差距很大；MathVista 36.1 对 47.8 也落后不少。MMB/MMC 用的是 dev 集，因为官方 test 下载链接失效。1.3B 版本（Table 6）在 MMB 上达到 64.6，高于 2.7B 的 MobileVLM V2（63.2）（PDF p. 16–17）。

*图源：论文 Table 5，PDF p. 17；裁切了表及表注。*

### 5.6 语言能力：大体保住，数学掉了

![Table 7：语言基准](./assets/P05/table-07-language.webp)

与同为 Chat 版本的 DeepSeek-LLM-7B 相比，DeepSeek-VL-7B 的 HellaSwag 持平（68.4 对 68.5），**MBPP 完全相同（35.2）**，MMLU 和 AGIEval 反而更高（52.4 对 49.4，27.8 对 19.3），**GSM8K 从 63.0 降到 55.0**。作者把 GSM8K 的下降归因于模态竞争和 7B 容量有限，并推测更大的模型可以缓解（PDF p. 18），但没有实验。读者补充两点：一是两边 SFT 数据并不相同（VL 的 SFT 只有 47.9% 是文本），MMLU/AGIEval 的提升不一定来自"多模态训练帮助语言"，也可能来自 SFT 配比或学术图表数据；二是 VL 的骨干是 DeepSeek-LLM 的"中间 checkpoint"（PDF p. 11），与对照组的起点不完全相同。

*图源：论文 Table 7，PDF p. 18；裁切了表及表注。*

### 5.7 人工评测与 GPT-4V 裁判

自建评测集 100 题、7 类，类别与 SFT 分类体系相同；图片来自免版权图库和研究者自己拍摄。作者称 DeepSeek-VL-7B 在识别、转换、常识推理上接近 GPT-4V，而所有开源模型在逻辑推理上都远落后（Figure 6，PDF p. 18–19）。GPT-4V 作裁判的两两比较（99 题）中，DeepSeek-VL 对开源模型的胜率超过 60%（Figure 7，PDF p. 19）。这部分证据较弱：评测集分类与自家 SFT 体系完全一致，相当于"按训练分布出题"；题量小，没有给出评分者人数和一致性；GPT-4V 既当选手又当裁判。

## 6. 贡献与创新

- **此前**：开源 VLM（LLaVA 系列等）多为"冻结或轻训 LLM + 低分辨率 CLIP + 大量 SFT"；做联合预训练的工作（VILA 等）往往不处理语言退化。
- **本文**：
  1. 一个固定 576 token 的 SigLIP+SAM 混合编码器，把高分辨率细节塞进通道维；
  2. 一组保语言能力的训练经验：70% 文本、配比预热、模态分组，以及"stage 1 加数据无用"的负结果；
  3. 一套小模型实验方法：MCPPL 评测 + 预训练中混入少量 SFT；
  4. 按真实用例分类体系构造 SFT 与评测数据。
- **代价**：576 token 对 1024 图像意味着 SAM 特征被大幅下采样，OCRBench 仍远落后 GPT-4V；SAM 在 SFT 阶段冻结；固定分辨率无法处理极端长宽比——这些正是 P15 VL2 改用动态切片的动机（读者推断）。

## 7. 可信度评估

### 论证依赖的未检验假设

- 1B（仅 SigLIP）上的配比、预热、分组结论可以迁移到 7B（SigLIP+SAM）。作者只说"大部分结论可以通过 SFT 迁移到 7B（如编码器设计）"（PDF p. 13），没有给出 7B 上的配比实验。
- MCPPL 指标的排序与 SFT 后的生成式指标一致。这是小模型监控方法成立的前提，但没有报告二者的相关性。
- 训练损失更低的编码器在下游也更好（Figure 10）。

### 作者承认的局限

- 7B 在 GSM8K 上下降，说明模态竞争仍然存在（PDF p. 18）。
- 在逻辑推理和 MathVista 上与 GPT-4V 差距明显，作者归因于基座规模（PDF p. 16、18）。
- SAM-B 因显存限制在 SFT 阶段冻结（PDF p. 15）。

### 读者识别的局限

- 所有消融均为单次运行，没有误差条；Figure 8、9 的差距在 PPL 第三位小数，噪声与效果难以区分。
- 最终选定的 30% 多模态配比在实验中没有直接对应的曲线；Figure 4 图注比例与正文相反。
- 人工评测用的分类体系与 SFT 数据相同，存在"按训练分布出题"的偏差；GPT-4V 裁判比较对象中包含 GPT-4V 本身。
- 语言对比中 VL 与 LLM 的 SFT 数据和起始 checkpoint 都不同，MMLU/AGIEval 的提升不能归因于多模态训练。

### 总体裁定

作为一份工程报告，本文的价值在于训练配方和负结果（stage 1 加数据无用、纯多模态训练导致遗忘），这些有可读的曲线支撑，可信度中等。"真实场景领先"的主张主要依赖自建评测，证据偏弱。各项设计选择（7:3、混合 MLP、预热）是合理的工程取舍，但统计上没有被区分出来。

## 8. 可复用知识

### 可引用的观点

- 在已训练好的 LLM 上加入新分布（这里是图文）时，大比例回放原预训练文本（本文为 70%）可以止住语言 PPL 的持续上升（PDF p. 5、13–14）。
- 只训练小 adaptor 的对齐阶段存在容量上限，单纯加数据不会带来收益（PDF p. 12、20）。
- 小模型的生成式指标在预训练期间会剧烈波动；改用选项 PPL，并在预训练中混入少量指令数据，可以得到稳定的监控信号（PDF p. 13–14）。

### 可复用的方法与工具

- **固定 token 预算的双分辨率融合**：高分辨率分支经插值和步长卷积对齐到低分辨率网格，再在通道维拼接。
- **模态分组 batch**：每个 step 只取一种数据类型，消除"快样本等慢样本"，本文提速 20%。
- **配比预热**：新数据占比从 0 逐步升到目标值。
- **从 Jupyter notebook 挖"图表–生成代码"对**：146 万个 notebook → 200 万对 → 按"单图、代码至少 5 行"筛到 110 万。

## 10. 关键原文

> "Our research reveals that maintaining a significant proportion of language data—specifically, at least 70%—is essential to preserve the integrity of language knowledge within the model." (PDF p. 5)

译：研究表明，语言数据必须保持较高比例（至少 70%），才能保住模型内的语言知识。

> "our hybrid approach efficiently condenses a 1024×1024 resolution image (which suffices in most use cases) into 576 tokens." (PDF p. 5)

译：混合编码方案把一张 1024×1024 的图像（足以覆盖大多数用例）压缩成 576 个 token。

> "The results demonstrate that expanding the data scale at this stage does not provide benefits and may even lead to inferior performance." (PDF p. 12)

译：结果表明，在这一阶段（只训练 adaptor）扩大数据规模没有收益，甚至可能更差。

> "Initially, we set the language data ratio to 1, and then gradually decrease it to the target ratio for the final model training (e.g., 0.7)." (PDF p. 21)

译：一开始把语言数据占比设为 1，再逐步降到最终训练的目标配比（如 0.7）。

> "SAM-B remains frozen due to the limited GPU memory." (PDF p. 15)

译：由于显存有限，SAM-B 在 SFT 阶段保持冻结。

## 11. 核验记录

- **阅读范围**：arXiv 2403.05525v2（v1 发布于 2024-03-08），共 33 页。完整阅读了正文 §1–§5；附录 A（Figure 11–14，可视化样例）只浏览了图注，未逐例分析。
- **页码约定**：本 PDF 的印刷页码等于 PDF 页码，统一标注为 `PDF p. N`。§10 的五条引文都在抽取文本中逐字核对过原句和页码。
- **数值读取**：Table 1、2、4、5、6、7、8、9、10 的数值来自抽取文本，已逐项核对。Figure 4、8、9、10 中的具体数值（如 Pile-test PPL 约 2.245、约 2.164，SeedBench 约 43，损失约 1.8）是读图估计；Figure 4 的颜色顺序按图例从浅到深核对过。
- **读者补充**：§3 的 576 token 算例中，SigLIP 的 16 像素 patch 大小是按形状反推的；stage 2 学习率与 P01 的对照、Table 9 与 Table 6 的对应关系、Figure 4 图注比例写反的判断，均为读者对照得出。
- **未覆盖**：Figure 1、2、5 与附录可视化样例只是定性展示，没有嵌入；Figure 6（人工评测柱状图）和 Figure 7（GPT-4V 裁判胜率）以正文描述代替，没有嵌入，因为二者的证据强度较弱，§5.7 已说明。
