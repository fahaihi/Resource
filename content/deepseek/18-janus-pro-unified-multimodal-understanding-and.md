---
title: "Janus-Pro: Unified Multimodal Understanding and Generation with Data and Model Scaling"
type: report
order: 18
summary: Janus-Pro shows a decoupled-encoding VQ autoregressive model can beat dedicated diffusion models on instruction-following generation with cleaner data and a larger base — but it is an engineering report without ablations.
summaryZh: Janus-Pro 证明解耦编码的 VQ 自回归统一模型可以靠"更干净的生成数据 + 更大的基座"把指令遵循型生成指标推到超过专用扩散模型的水平；但这是一份不含消融的工程报告…
date: 2026-10-19
lang: zh
tags:
  - 多模态
paper:
  title: "Janus-Pro: Unified Multimodal Understanding and Generation with Data and Model Scaling"
  authors: Xiaokang Chen, Zhiyu Wu, Xingchao Liu et al.
  venue: arXiv 预印本 · 2025
  url: https://arxiv.org/abs/2501.17811
---

> [!note] 系列位置 18 / 36
> P13 Janus 的直接升级版：架构不变，仍是理解用 SigLIP、生成用 VQ 自回归；改的是训练阶段分工、数据（理解数据取自 P15 VL2，生成加入 7,200 万条合成美学数据）和规模（基座扩到 P01 的 DeepSeek-LLM 7B）。没有沿用 P14 JanusFlow 的 rectified flow 路线，文中也没有解释原因

> [!abstract] 快速导读
> **问题**：P13 Janus 只在 1B 级规模验证过，数据少、容量小。它在短提示词上生成效果差，生成质量也不稳定。
>
> **做法**：架构保持不变，改了三件事。训练策略上，第一阶段加长，第二阶段去掉 ImageNet；数据上，理解侧加约 9,000 万条（来自 VL2），生成侧加约 7,200 万条合成美学数据；规模上，从 1.5B 扩到 7B。
>
> **结论**：7B 版本的 MMBench 从 69.4 升到 79.2，GenEval 从 0.61 升到 0.80，DPG-Bench 从 79.68 升到 84.19。后两项都超过 DALL-E 3 和 SD3-Medium。
>
> **可信度提醒**：全文没有任何消融。三项改动同时发生，各自贡献无法拆分。"训练策略更优"只有一句"进一步实验发现"。7B 在 DPG-Bench 上只比 SD3-Medium 高 0.11。合成数据的来源模型没有说明。
>
> **读者对照**：同为 1.5B 时，Janus-Pro-1B 已把 GenEval 从 0.61 提到 0.73，说明大部分生成收益来自数据和训练策略，而不是模型变大。

> [!summary] 一句话结论
> Janus-Pro 证明解耦编码的 VQ 自回归统一模型可以靠"更干净的生成数据 + 更大的基座"把指令遵循型生成指标推到超过专用扩散模型的水平；但这是一份不含消融的工程报告，哪项改动起了多大作用要靠读者自己从 1B 与 Janus 的对比中推断。

## 1. 研究背景与动机

统一多模态模型希望用一个模型同时做"看图回答"和"按文字生成图片"。多数此类方法让两类任务共用一个视觉编码器。可是理解任务需要高层语义特征，生成任务需要能还原像素细节的离散编码，共用编码器会拖累理解表现。P13 Janus 的做法是把两类任务的视觉编码拆开，理解走 SigLIP，生成走 VQ tokenizer，中间共用一个自回归 Transformer（PDF p. 2）。

Janus 只在 1B 级模型上做过验证。作者承认它有两个问题：一是短提示词下生成质量差，二是生成结果不稳定。他们把原因归为训练数据有限、模型容量偏小（PDF p. 2）。

在专项脉络里，P14 JanusFlow 曾把生成端换成 rectified flow。Janus-Pro 并没有延续 JanusFlow 的路线，而是回到 Janus 的 VQ 自回归生成，把数据量和模型规模都做大。论文只在引言的相关工作引用里列了 JanusFlow，没有说明为什么不沿它的方向扩展（PDF p. 2）。

## 2. 研究问题与核心主张

### 研究问题

1. 解耦编码的统一模型在数据和规模扩大后，理解与生成能否同时变强？
2. Janus 原有的三阶段训练有哪些低效环节，怎样调整？
3. 对短提示词和生成稳定性，问题出在模型上还是出在数据上？

### 核心主张

- **论文陈述**：调整训练策略后，第二阶段对文生图数据的利用更高效，训练效率和整体性能都更好（PDF p. 4）。
- **论文陈述**：真实生成数据噪声大，导致生成不稳定。加入合成美学数据后，模型收敛更快，输出更稳定、美感更好（PDF p. 4）。
- **论文陈述**：换成更大的 LLM 后，理解和生成两类 loss 都收敛得更快，说明这条路线可扩展（PDF p. 4）。
- **论文陈述**：Janus-Pro-7B 在 GenEval（0.80）和 DPG-Bench（84.19）上超过所有对比方法，包括 DALL-E 3 和 SD3-Medium（PDF p. 7）。
- **读者推断**：上面前三条主张都只有文字描述，没有给出曲线或数字。可以核对的只有最后一条，它依赖的是最终模型的基准分数。

## 3. 核心概念与方法机制

| 概念 | 本文含义 | 与此前工作的关系 |
|---|---|---|
| 解耦视觉编码 | 理解用 SigLIP-Large-Patch16-384 提特征，生成用 VQ tokenizer 把图转成离散 ID，各接一个两层 MLP 适配器 | 与 P13 完全相同 |
| VQ tokenizer | 码本大小 16,384，下采样 16 倍，384×384 图像对应 24×24=576 个 token | 来自 LlamaGen，P13 同款 |
| 三阶段训练 | 一：只训适配器和图像头；二：统一预训练（编码器以外全训）；三：SFT（理解编码器也解冻） | 结构沿用 P13，本文改了阶段内容与配比 |
| 合成美学数据 | 约 7,200 万条，提示词取自公开集合（如 Midjourney 提示词数据集），使预训练阶段真实与合成之比为 1:1 | 新增 |
| 数据配比 | 理解 : 纯文本 : 生成，三个阶段分别为 1:0:3、2:3:5、5:1:4 | SFT 阶段从 P13 的 7:3:10 改为 5:1:4 |

### 3.1 架构：与 Janus 完全相同

下图是 Janus-Pro 的整体结构。左半边是理解：图像经理解编码器（SigLIP）、问题经文本分词器，一起进入自回归 Transformer，输出文字回答。右半边是生成：文字指令经文本分词器，图像经生成编码器（VQ tokenizer）变成离散 ID，Transformer 逐个预测图像 token，再由图像解码器还原成图片。

![Figure 3：Janus-Pro 的架构](./assets/P18/figure-03-architecture.webp)

*图源：论文 Figure 3，PDF p. 3；裁切了图与完整图注。*

两个编码器的输出都被摊平成一维序列，经各自的适配器映射到 LLM 的输入空间后拼接。除了 LLM 自带的文字预测头，生成任务还有一个随机初始化的图像预测头。整个模型只有一个目标：预测下一个 token（PDF p. 3）。作者明确说这一架构"与 Janus 相同"，所以本文的所有提升都来自训练、数据和规模。

### 3.2 训练策略：把"学像素依赖"挪到第一阶段

P13 Janus 的第二阶段借鉴 PixArt，把文生图训练分成两部分：先用 ImageNet 类别名当提示词，学习像素之间的依赖关系；再用普通文生图数据训练。其中 ImageNet 部分占文生图步数的 66.67%。作者说进一步实验发现这种安排不是最优的，而且计算效率很低（PDF p. 3–4）。

本文做了两处改动（PDF p. 4）：

- **加长第一阶段**。在 LLM 冻结、只训适配器和图像头的阶段，就用 ImageNet 训练足够多的步数。作者发现即使 LLM 参数不动，模型也能学会像素依赖，并按类别名生成合理的图。
- **第二阶段专注训练**。去掉 ImageNet，直接用普通文生图数据，让模型学会按详细描述生成图片。

第三阶段 SFT 的配比从 7:3:10 调为 5:1:4，生成数据的比例略降（50% → 40%）。作者说这样能保持生成能力，同时提升理解（PDF p. 4）。

这三处改动都没有给出对照数字。"进一步实验发现"背后的实验既没有表格也没有曲线。

### 3.3 数据扩展：理解数据借自 VL2，生成数据换成合成

**理解侧**：第二阶段加入约 9,000 万条样本，参照 P15 DeepSeek-VL2，包括图像描述（如 YFCC）以及表格、图表、文档理解（如 Docmatix）。第三阶段也加入 VL2 的数据，包括表情包理解、中文对话等（PDF p. 4）。

**生成侧**：作者认为 Janus 用的真实数据质量差、噪声大，这是生成不稳定、美感差的原因。本文加入约 7,200 万条合成美学数据，使统一预训练阶段的真实与合成数据为 1:1。合成数据的提示词来自公开集合，引用的是一个 Midjourney 提示词数据集（PDF p. 4, 12）。

论文没有说明合成图片是用哪个模型生成的。如果来源是商用或开源的扩散模型，那么 Janus-Pro 的生成能力有一部分是从这些模型蒸馏而来的。作者也没有分析合成数据的提示词分布与 GenEval、DPG-Bench 提示词分布的重合程度（读者推断）。

### 3.4 规模扩展与训练配置

![Table 1–2：架构配置与训练超参数](./assets/P18/table-01-02-config.webp)

*图源：论文 Table 1、Table 2，PDF p. 5；裁切了两张表与表题。*

上表中，1B 与 7B 只在 LLM 规模上不同：嵌入维度 2048→4096、注意力头 16→32、层数 24→30，词表都是 100K，上下文都是 4096。基座分别是 P01 的 DeepSeek-LLM 1.5B 和 7B。第二阶段名义 360K 步，实际在 270K 步提前停止。7B 的 SFT 只训 40K 步，是 1B（80K）的一半，作者没有解释这个差别（PDF p. 5）。

图像统一为 384×384。理解数据长边缩放、短边用灰色填充；生成数据短边缩放、长边裁切。所有数据类型按配比混在每一个训练步中，并做序列打包。1.5B 模型在 16 个节点上训练约 9 天，7B 在 32 个节点上训练约 14 天，每节点 8 张 A100（40GB）（PDF p. 5）。读者折算约为 2.8 万和 8.6 万 A100 GPU 小时。

"更大的模型收敛更快"只是文字描述，正文没有给出 loss 曲线。

## 4. 实验设计与评测协议

| 维度 | 设置 |
|---|---|
| 模型 | Janus-Pro-1B（DeepSeek-LLM 1.5B）、Janus-Pro-7B（DeepSeek-LLM 7B） |
| 理解评测 | GQA、POPE、MME、SEED、MMBench、MM-Vet、MMMU |
| 生成评测 | GenEval（组合指令遵循，用检测器判定）、DPG-Bench（1,065 条长而密的提示） |
| 基线 | 只做理解的模型（LLaVA 系列、MobileVLM、Qwen-VL-Chat、Emu3-Chat 等）；统一模型（Show-o、VILA-U、TokenFlow-XL、ILLUME、MetaMorph 等）；只做生成的模型（SDXL、DALL-E 3、SD3-Medium 等） |
| 分辨率 | 输入和输出都是 384×384 |
| 统计 | 单次训练、单组数字，无方差 |

*表源：论文 §3.1–3.2（PDF p. 5–6）；表格由读者整理。*

**为什么这样设计**：作者要证明的是"同一个模型在两类任务上都不输专用模型"，所以理解表和生成表都把统一模型与专用模型放在一起比较。GenEval 和 DPG-Bench 测的是生成图是否满足提示中的物体、数量、颜色、位置等要求，不测画质（FID）。这与本文强调"指令遵循"的定位一致。但 P13 和 P14 都报告过 MJHQ FID，本文没有报告，所以画质的提升只有 Figure 2、Figure 4 的样例可看。

## 5. 主要发现

| 发现 | 关键数字 | 位置 |
|---|---|---|
| 理解大幅提升 | 7B MMBench 79.2（Janus 69.4）、MM-Vet 50.0（34.3） | Table 3 |
| 同尺寸也有大提升 | 1B 的 MMBench 75.5、GenEval 0.73 | Table 3–4 |
| 生成指令遵循领先 | GenEval 0.80，超过 SD3-Medium 0.74、DALL-E 3 0.67 | Table 4 |
| 位置与计数显著改善 | 位置 0.46→0.79，计数 0.30→0.59 | Table 4 |
| DPG-Bench 领先幅度很小 | 84.19 对 SD3-Medium 84.08 | Table 5 |
| 部分指标没有提升 | 1B 的 POPE 86.2 低于 Janus 87.0；7B 的 GQA 62.0 低于 TokenFlow-XL 62.7 | Table 3 |

### 5.1 总览：两类任务同时上升

Figure 1 是作者给的总览。左图横轴是 LLM 参数量，纵轴是四个理解基准的平均分（POPE、MME-Perception 除以 20、GQA、MMMU）。Janus-Pro-1B 和 7B（红星）位于同尺寸模型上方。右图是两个生成基准的柱状图，Janus-Pro-7B 在两项上都是最高。

![Figure 1：理解与生成的总览](./assets/P18/figure-01-overview.webp)

*图源：论文 Figure 1，PDF p. 1；裁切了两个子图与完整图注。*

左图的平均分只选了四个基准，不含 MMBench 和 SEED。读者按 Table 3 复算：Janus 约 60.9，Janus-Pro-1B 约 63.5，7B 约 67.2。从 Janus 到 1B 提升约 2.6 分，从 1B 到 7B 提升约 3.7 分。在这四个基准上，规模的贡献略大于数据与训练策略。但在下面的 MMBench 和生成指标上，情况相反。

### 5.2 理解：同尺寸的数据收益大于规模收益

![Table 3：多模态理解基准对比](./assets/P18/table-03-understanding.webp)

*图源：论文 Table 3，PDF p. 6；裁切了表与表题。*

表分上下两块，上面是只做理解的模型，下面是统一模型，最后三行依次是 Janus、Janus-Pro-1B、Janus-Pro-7B。读这张表最有用的方式是看这三行的逐项变化（PDF p. 6）。

- **Janus → Janus-Pro-1B**（同为 1.5B 基座，读者计算差值）：MMBench +6.1、SEED +4.6、MMMU +5.8、MM-Vet +5.5、MME +106；GQA +0.2 基本不变；POPE −0.8。
- **1B → 7B**：MMBench +3.7、SEED +3.8、MMMU +4.7、MM-Vet +10.2、MME +123、GQA +2.7、POPE +1.2。

在 MMBench、SEED 这类选择题基准上，同尺寸换数据的收益与扩大规模的收益相当甚至更大。理解数据大量来自 VL2，包括图表、文档和对话数据，这与提升最大的项目一致。MM-Vet 是开放式回答，规模的作用最大（+10.2）。

作者说 Janus-Pro"整体最佳"，并且 7B 在除 GQA 外的所有基准上超过 13B 的 TokenFlow-XL。表中可以核实这一点。不过与只做理解的 7B LLaVA-v1.5 相比，Janus-Pro-7B 的 GQA 正好相同（62.0），POPE 只高 1.5；统一模型 ILLUME 的 POPE（88.5）也高于 Janus-Pro-7B（87.4）。MetaMorph 只报告了 MMBench 和 SEED，ILLUME 缺 GQA，所以"整体最佳"是在不完整的对比列上得出的。

### 5.3 生成：GenEval 的提升主要在位置、计数和颜色属性

![Table 4：GenEval 对比](./assets/P18/table-04-geneval.webp)

*图源：论文 Table 4，PDF p. 7；裁切了表与表题。*

GenEval 用目标检测器检查生成图是否满足提示中的组合要求，六个子项都是越高越好。Janus-Pro-7B 总分 0.80，比 SD3-Medium 高 0.06，比 DALL-E 3 高 0.13（PDF p. 7）。

与 Janus 逐项比较（读者计算）：位置 0.46→0.79（+0.33），颜色属性 0.42→0.66（+0.24），两个物体 0.68→0.89（+0.21），计数 0.30→0.59（+0.29），单物体和颜色基本已到上限。P13 笔记指出的计数短板改善明显，但 0.59 仍低于 SD3-Medium 的 0.72，两个物体 0.89 也低于 SD3 的 0.94。7B 的领先主要来自位置（0.79 对 0.33）和颜色属性（0.66 对 0.60）。

同尺寸的 Janus-Pro-1B 已达到 0.73，比 Janus 高 0.12；1B→7B 再加 0.07。这说明 GenEval 的大部分提升来自数据和训练策略。合成数据的作用是否主导，论文没有拆分，因为同一步里还改了第二阶段的 ImageNet 去除和配比。

### 5.4 DPG-Bench：领先幅度在噪声范围内

![Table 5：DPG-Bench 对比](./assets/P18/table-05-dpg.webp)

*图源：论文 Table 5，PDF p. 7；裁切了表与表题。*

DPG-Bench 测长提示下的语义对齐。Janus-Pro-7B 总分 84.19，作者说"超过所有其他方法"（PDF p. 7）。但它只比 SD3-Medium（84.08）高 0.11，比 1B（82.63）高 1.56。分项上，7B 的 Global（86.90）低于 1B（87.58），Entity（88.90）低于 SD3-Medium（91.01），Global 也低于 DALL-E 3（90.97）。在单次运行、没有方差的情况下，0.11 分的差距不足以支持"超过"的说法，更准确的描述是"与 SD3-Medium 持平"。

同尺寸对比仍然清楚：Janus → Janus-Pro-1B 从 79.68 升到 82.63，提升 2.95；1B→7B 只再多 1.56。

### 5.5 定性对比：短提示与简单文字

![Figure 2：Janus 与 Janus-Pro-7B 的生成对比](./assets/P18/figure-02-janus-vs-pro.webp)

*图源：论文 Figure 2，PDF p. 2；裁切了图与完整图注。*

每组左边是 Janus，右边是 Janus-Pro-7B，提示词写在下方。上排三组是短提示，如"一个美丽女孩的脸""木桌上一杯冒热气的咖啡"，Janus 的结果细节少、构图不稳，Janus-Pro 的结果更接近真实照片。下排中间一组要求黑板上写"Hello"，Janus 写成乱码，Janus-Pro 写对了。作者据此说 Janus-Pro 在短提示上更稳定、细节更丰富，并能生成简单文字（PDF p. 2）。

这些都是挑选过的样例，没有量化指标，例如文字渲染准确率或人工偏好评分。"短提示更稳定"正是作者认为由合成美学数据解决的问题。但合成数据本身多为 Midjourney 风格的提示，短提示的改善可能部分来自提示分布向这类数据靠拢（读者推断）。

## 6. 贡献与创新

1. **工程证据**：解耦编码 + VQ 自回归的统一模型扩到 7B 后，指令遵循型生成指标超过 SD3-Medium 和 DALL-E 3，理解指标超过同尺寸统一模型。这是本文最被引用的结论，证据是 Table 3–5。
2. **训练流程调整**：把"按类别名学像素依赖"从第二阶段移到第一阶段，LLM 冻结时也能完成。这是一个降低训练成本的具体做法，但没有给出节省了多少计算。
3. **合成数据替代噪声真实数据**：生成侧用合成美学数据与真实数据 1:1 混合，并称收敛更快、更稳定。
4. **开源 1B 与 7B 权重**。

声称与证据的差距：标题强调"数据与模型扩展"，但论文没有给出任何把两者分开的实验。读者只能用 Janus 与 Janus-Pro-1B 的对比，粗略估计数据加训练策略的总贡献。训练策略和合成数据各自的作用完全无法判断。

## 7. 可信度评估

### 论证依赖的未检验假设

- **"真实数据噪声是生成不稳定的主因"**。证据只有"收敛更快、更稳定"的文字描述，没有给出合成数据比例的对照。
- **"第二阶段去掉 ImageNet 更高效"**。依据是"进一步实验发现"，没有数字。
- **"规模带来可扩展性"**。只有两个规模点，没有 loss 曲线。

### 作者承认的局限

- 理解输入只有 384×384，影响 OCR 等细粒度任务（PDF p. 9）。
- 生成分辨率低，加上 VQ tokenizer 的重建损失，图像语义丰富但细节不足，例如小的人脸区域。作者认为提高分辨率可以缓解（PDF p. 9）。

### 读者识别的局限

- **零消融**：训练策略、理解数据、生成数据、规模四项改动没有一项单独做过实验。
- **合成数据来源不明**：没有说明合成图片由哪个模型生成。如果来自其他文生图模型，与 DALL-E 3、SD3 的比较就带有蒸馏成分。
- **生成评测只测指令遵循**：没有 FID 等画质指标，P13、P14 报告过的 MJHQ FID 在本文中消失了。
- **DPG-Bench 的"超过"不成立**：0.11 分、单次运行。
- **口径不一致**：P13 Janus 原文写基座是 1.3B，本文表中写 Janus 为 1.5B，与 Janus-Pro-1B 相同。可能是计入嵌入参数的口径差异，作者未说明。
- **7B 的 SFT 步数减半**：40K 对 80K，未解释，也未说明是否按验证结果选择了检查点。
- **引言笔误**：把"visual encoding decoupling"写成"visual encoding decoding"（PDF p. 2）。

### 总体裁定

"Janus-Pro-7B 在 GenEval 和理解基准上明显强于 Janus 和同尺寸统一模型"证据较强，表中数字清楚，差距大。"超过 SD3-Medium 与 DALL-E 3"在 GenEval 上成立（差 0.06–0.13），在 DPG-Bench 上只能算持平。关于"为什么变强"的三条机制主张（训练策略、合成数据、规模）证据都很弱，只有文字描述。

## 8. 可复用知识

### 可引用的观点

- 解耦编码的 VQ 自回归统一模型在 7B 时 GenEval 达到 0.80，高于 SD3-Medium 的 0.74（Table 4）。
- 同为 1.5B 基座时，换数据与训练策略就把 GenEval 从 0.61 提到 0.73、MMBench 从 69.4 提到 75.5（Table 3–4，读者对比）。
- 冻结 LLM、只训适配器和图像头，就能学会按类别名生成合理图像（PDF p. 4，作者陈述）。
- 作者认为生成质量受限于 384 分辨率和 VQ 重建损失（PDF p. 9）。

### 可复用的方法与工具

- **课程前移**：把"低层依赖学习"（这里是像素依赖）放到冻结主干、只训适配器的阶段完成，后续阶段只用目标数据。
- **合成数据与真实数据 1:1 混合**：合成数据用于提高稳定性和收敛速度，真实数据保留分布多样性。
- **多任务 SFT 配比调整**：降低占比最大的任务（生成）的比例，换取其他任务（理解）的提升，同时监控被降低的任务是否退化。
- **单步内混合多种数据**：每个训练步按配比同时包含理解、纯文本和生成样本，而不是按任务交替。

## 10. 关键原文

> "In Stage II, Janus divides the training for text-to-image capabilities into two parts following PixArt... During implementation, 66.67% of the text-to-image training steps in Stage II are allocated to the first part. However, through further experimentation, we find that this strategy is suboptimal and lead to significant computational inefficiency."（PDF p. 3–4）

译：在第二阶段，Janus 参照 PixArt 把文生图训练分成两部分……实现中，第二阶段 66.67% 的文生图训练步数分给了第一部分。但进一步实验发现，这种策略不是最优的，还导致了显著的计算低效。

> "We observe that the real-world data used in the previous version of Janus lacks quality and contains significant noise, which often leads to instability in text-to-image generation, resulting in aesthetically poor outputs."（PDF p. 4）

译：我们观察到，Janus 前一版本使用的真实数据质量不高、噪声很大，常常导致文生图不稳定，输出缺乏美感。

> "For text-to-image generation, the low resolution, combined with reconstruction losses introduced by the vision tokenizer, results in images that, while rich in semantic content, still lack fine details."（PDF p. 9）

译：对于文生图，低分辨率加上视觉 tokenizer 带来的重建损失，使生成的图像虽然语义丰富，但仍缺少细节。

## 11. 核验记录

- **阅读范围**：arXiv 2501.17811v1（13 页），正文 §1–§4 和参考文献全部阅读。
- **页码约定**：印刷页码与 PDF 页码一致，统一标为 `PDF p. N`。§10 三条引文都在抽取文本中逐字核对过；第一条中间有省略，已用省略号标出。
- **数值读取**：Table 1–5 的数值来自抽取文本，并与裁切图对照过。
- **读者计算与分析**：以下内容由读者根据论文数据整理：
  - Janus、Janus-Pro-1B、Janus-Pro-7B 之间的逐项差值；
  - Figure 1a 四基准平均分的复算（MME-P 除以 20）；
  - GPU 小时折算（16×8×216 h ≈ 2.8 万，32×8×336 h ≈ 8.6 万）；
  - SFT 生成数据比例 50%→40%。
- **口径**：Janus 基座在 P13 原文为 1.3B，本文 Table 3 写 1.5B。
- **未与前作比较的项**：本文没有回答为什么不沿用 P14 JanusFlow 的 rectified flow 路线。JanusFlow 只出现在引言的引用列表中（[30]）。
- **未嵌入的图表**：Figure 4（Janus-Pro-7B 的理解与生成定性样例，PDF p. 8）。它属于挑选过的展示样例，结论已在 5.5 节通过 Figure 2 说明。
