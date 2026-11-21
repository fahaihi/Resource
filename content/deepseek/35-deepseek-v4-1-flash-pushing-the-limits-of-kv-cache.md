---
title: "DeepSeek-V4.1-Flash: Pushing the Limits of KV Cache Compression"
type: report
order: 35
summary: "Pushes KV-cache compression to the limit: the CED architecture has only half the decoder layers emit global KV, CSA2 reuses KV and sparse indices across layers, and the KV is quantized to FP4."
summaryZh: 这篇报告把"KV 缓存压缩"一路推到极致：用 CED 架构让解码阶段只有一半层产出全局 KV、CSA2 在层间复用 KV 与稀疏索引、再用 FP4 量化 KV…
date: 2026-10-17
lang: zh
tags:
  - 架构
  - 基座
paper:
  title: "DeepSeek-V4.1-Flash: Pushing the Limits of KV Cache Compression"
  authors: DeepSeek-AI
  venue: 技术报告（DeepSeek-AI，arXiv 预印本 + HuggingFace 发布） · 2026
  url: https://arxiv.org/abs/2609.19969
---

> [!abstract] 快速导读
> **问题**：长程 agent 让推理负载从"输出重"变成"输入重"——prefill 算力贵、KV 缓存把 HBM / SSD / 带宽全部撑满，成为继续压低部署成本的首要瓶颈。
>
> **做法**：一个 552B 的多模态 MoE 模型，用因果编码器—解码器（CED）把一半层的全局 KV 省掉，用第二代压缩稀疏注意力（CSA2）做跨层 KV / 索引复用 + 层级稀疏索引，再叠加 FP4 KV 缓存与一组部署级优化（SWA Bounded Replay、Single-Pass mHC、Engram、DSpark）。
>
> **结论**：全局 KV 缓存压到每 token 890 字节（约为上一代 V4-Flash 的 1/4、初代 V1 的 1/437），context 从 4K 扩到 1M 时 decode FLOPs 只增 1/4；在推理、编码 agent、安全 agent 多类基准上达到或超过同代前沿模型。
>
> **可信度提醒**：这是一份厂方技术报告，核心数字（KV 占用、各基准分数）均为作者自测，无第三方复现；后训练部分声称"无算法创新、全在数据与环境"，可迁移的是工程配方而非可独立验证的对照实验。

> [!summary] 一句话结论
> 这篇报告把"KV 缓存压缩"一路推到极致：用 CED 架构让解码阶段只有一半层产出全局 KV、CSA2 在层间复用 KV 与稀疏索引、再用 FP4 量化 KV，三者相乘把每 token 全局 KV 压到 890 字节，使 1M 上下文的单 token decode FLOPs 近乎恒定——这是面向长程 agent 负载的一次系统性"降本"工程，能力上仍保持同代前沿水平，但所有关键数字都是厂方自测。

## 1. 研究背景与动机

这篇报告要解决的不是"模型更聪明"，而是"同样聪明的模型，长上下文部署怎么才付得起"。它把问题定位在一个具体的负载变化上：当模型被用作长程 agent（一个请求里塞进几十万 token 的代码库、工具返回、历史轨迹，再多轮交互），推理负载从传统的"输出重"（decode 主导）转成"输入重"（prefill 与长 KV 主导）。于是三项成本同时抬头——prefill 的算力、KV 缓存对 HBM/SSD 容量的占用、以及 KV 在存储层级间搬运的带宽。作者明确把这三项并列为"继续压低部署成本的首要瓶颈"，整篇报告的每个设计都对着其中至少一项。

把这件事做成一份模型报告而非单点 trick，价值在于它给出了一个可部署的完整系统：一个 552B backbone、支持 1M token、prefill 每 token 只激活 8B 参数、decode 激活 16B 参数的多模态 MoE。衡量它好坏的核心指标不是单纯的准确率，而是"每 token 的全局 KV 字节数"和"decode FLOPs 随 context 长度的增长曲线"这类成本量——这也是全文把标题直接落在"KV Cache Compression"上的原因。

![Figure 1：agentic 基准表现与跨代全局 KV 缓存压缩](./assets/P35/figure-01-kv-agentic.webp)

图的左半 (a) 是能力侧：在 Terminal-Bench 3.0、DeepSWE v1.1、CyberGym、Automation-Bench 四个 agentic 基准上，DeepSeek-V4.1-Flash（深蓝）与 Kimi-K3、GLM-5.3、Opus5、GPT-5.6 Sol 并列，用意是先说明"压缩没有牺牲能力"。右半 (b) 才是全文真正的主线：每 token 全局 KV 缓存字节数沿 DeepSeek 几代一路跳水——V1 的 389,120 → V3.2 的 48,068 → V4-Flash 的 3,514 → 本代 V4.1-Flash 的 890，相对上一代再降约 4 倍、相对初代降约 437 倍。这张图把"能力持平、成本数量级下降"这组对照一次讲清，是理解后文所有机制为何存在的入口。

*图源：论文 Figure 1，PDF p. 1；论文原图裁切，保留 (a)(b) 子图图例与完整 caption。*

论文之前真正相邻的路线有三条。其一是**稀疏/压缩注意力**（DeepSeek 自家 CSA、NSA、以及各类 KV 压缩），减少每层参与注意力的 KV，但多数仍保留全层的全局 KV，且常引入绝对位置编码与重叠压缩的实现开销。其二是**跨层 KV 共享 / 混合注意力**（如 YoCo 式"编码器算一次 KV、解码器复用"，以及 hybrid 把部分层退回 full attention），能省存储但往往只覆盖"层"这一个维度，或仍保留全注意力层。其三是**低精度 KV 缓存**（FP8 乃至更低），直接压字节但与前两条正交。作者的判断（明说）是：这些工作各自只覆盖"每层 KV 多大、多少层产 KV、每个数多少字节"这三个乘法维度中的一个，没有谁把三者同时吃掉。

从痛点到问题的因果链是清楚的：既有方法各自压一维，乘积仍大；而 KV 总占用 = 每层 KV 规模 × 产 KV 的层数 × 单值字节数，是一个三维乘积。作者由此（明说）选择同时在三个维度动手——用 CSA2 压"每层规模"、用 CED 砍"产 KV 的层数"、用 FP4 压"单值字节"——再补一组部署级优化把持久化 KV 也一并压下去。这条"三维乘积"的框架是全文的组织骨架。

## 2. 研究问题与核心主张

### 研究问题

1. （RQ1）能否在不牺牲模型能力的前提下，把长上下文部署的三项成本（prefill 算力、KV 存储、KV 带宽）同时压到数量级更低？
2. （RQ2，读者推断）KV 占用是"每层规模 × 产 KV 层数 × 单值字节"的三维乘积，能否设计一套相互兼容的机制，同时压缩这三个维度而不互相抵消？
3. （RQ3）上述压缩在 1M 级超长上下文下，能否让单 token decode 成本随 context 增长近乎恒定？
4. （RQ4）在这套高度压缩的基座上，后训练能否产出在推理、编码 agent、安全 agent 等多域都达到同代前沿的能力？

### 核心主张

中心论点：通过在三个乘法维度上协同压缩 KV 缓存（CED 砍层数、CSA2 压每层并跨层复用、FP4 压字节），配合一组部署级优化，可以把长上下文的部署成本压到数量级更低，同时保持同代前沿能力。支撑子主张（均为能力/成本层面，机制留待 §3）：

- 全局 KV 缓存（常驻 HBM）压到每 token 890 字节，约为 V4-Flash 的 1/4、V1 的 1/437。
- 持久化 KV 缓存（常驻 SSD 或 host 内存）通过 SWA Bounded Replay 压到约 V4-Flash 的 1/8。
- 单 token decode FLOPs 在 context 从 4K 扩到 1M（256 倍）时只增加约 1/4。
- 基座以约 1/3 总参数、1/4 激活参数（作者口径；实际 552B vs 1.6T，prefill 8B / decode 16B vs 49B）逼近 DeepSeek-V4-Pro-Base 的质量（代码/数学/通用推理追平或超过，知识记忆与长上下文仍落后，见 §5.2）；后训练后在推理、编码 agent、安全 agent 多类基准达到或超过同代前沿模型。

## 3. 核心概念与方法机制

| 概念 | 论文中的定义/操作化 | 在论证中的作用 | 定位 |
|---|---|---|---|
| CED（Causal Encoder-Decoder） | 40 层拆成 20 层因果编码器 + 20 层解码器；解码器的全局 KV 从第 $L/2$ 层（编码器末层）隐状态投影得到 | 砍掉一半层的全局 KV，prefill 复杂度 $O(NL)\to O(NL/2)$ | §2.1，PDF p. 6–7 |
| CSA2（Compressed Sparse Attention 2） | 带轻量 indexer 的稀疏注意力，压缩率 $m$；三种模式 Full/Reindex/Reuse 决定如何获取 main KV、indexer K、Top-K 索引 | 压缩每层 KV 规模 + 跨层复用 KV 与索引 | §2.3，PDF p. 9–11 |
| Hierarchical Sparse Indexer | 首个 Full 模式层建"候选池"（≤2048 块×8 位=16384 候选），后续 Reindex 层只在池内打分 | 让深层 indexer 的 per-query 成本与 context 长度解耦 | §2.3.2，PDF p. 11 |
| Single-Pass mHC | 把输入混合系数后移一个 block：$X_{l+1}=B_lX_l+C_l\mathcal{F}_l(A_{l-1}X_l)$，解除同 block 依赖 | 让 Mega-mHC 融合核把激活访存从 $(3n{+}2)d$ 降到 $(2n{+}2)d$ | §2.4.1，PDF p. 12 |
| Engram | 条件记忆模块，N-gram 阶 $\{2,3,4\}$、8 hash heads、每阶 embed 维 2048；196B 参数 | 以查表式记忆增强能力，不进全局 KV | §2.4，PDF p. 12 |
| DSpark | 投机解码：半自回归草稿 + 置信度调度验证 | 提升 decode 吞吐 | §2.4，PDF p. 13 |
| FP4 KV Cache | main KV 存为 E2M1（NVFP4 风格），每 16 通道一个 E4M3 scale；RoPE 后量化 | 把单值字节再砍近一半 | §2.2，PDF p. 8 |
| SWA Bounded Replay | 只回放最近 $n_{\text{win}}$ 个 token 近似重建 SWA KV，而非 $L\times n_{\text{win}}$ | 把持久化 KV 压到 V4-Flash 的 1/8 | §2.1，PDF p. 5 |

全文的机制可以用一句话串起来：**KV 占用是三维乘积，这套架构在三个维度上分别动刀，再用部署优化补齐持久化成本。** 下面按"整体骨架 → 三维各自的机制 → 其余扩展"的顺序展开。

### 整体骨架：CED 把网络劈成编码器与解码器

先看整体架构。40 层网络被劈成前 20 层"因果编码器"和后 20 层"解码器"，所有 FFN 都是标准 DeepSeekMoE。

![Figure 3：DeepSeek-V4.1-Flash 整体架构（CED）](./assets/P35/figure-03-ced-arch.webp)

按图中箭头读：底部 Text/Vision Embedding（Vision 来自独立的 Vision Encoder）进入左侧的 Causal Encoder。编码器前两层是纯 SWA（滑窗注意力），其余是 CSA2（压缩率 $m=2$），按"1 个 Full + 5 个 Reuse"分成 3 组共 18 层；编码器顶端输出 "Enc. Hidden States"。关键设计在右侧 Decoder：它的全局 KV **不再逐层新算**，而是从编码器末层（第 $L/2$ 层）的隐状态经 $W_{KV}^l,W_Z^l$ 投影得到——图中 "CED" 箭头正是把编码器隐状态送进解码器首个 "CSA2(1, Full)" 层。解码器 20 层按 $m=1$ 分成 5 组：第 1 组是"1 Full + 3 Reuse"，其余 4 组是"1 Reindex + 3 Reuse"。右侧还挂着 Hierarchical Sparse Indexer 产出的 "Candidate Pool"，以及 Engram、DSpark 两个扩展模块。

*图源：论文 Figure 3，PDF p. 7；论文原图裁切，保留全部模块标注与 caption。*

这个劈分的工程语义是：全局 KV 只需要在解码器侧产出一次（从编码器末层投影），而不是 40 层各产一次，于是对 $N\gg n_{\text{win}}$ 的长序列，prefill 复杂度从 $O(NL)$ 降到 $O(NL/2)$，全局 KV 的"产出层数"这一维直接减半。编码器侧仍保留逐层的 SWA（局部注意力），用 SWA Bounded Replay 控制其持久化成本。

### 维度一：CSA2 压每层 KV，并在层间复用 KV 与索引

CSA2 是在 DeepSeek-V4 的 CSA 之上的简化与扩展。与 CSA 一样，它有一个轻量 indexer：用 indexer Q 对 indexer K 打分，为每个 query 选出 Top-K（本文 K=512）条 main KV 条目，query 只对"选中的稀疏条目 + 本层局部 SWA KV"做注意力。CSA2 的简化有两点：其一，CSA 里压缩率 $m$ 会把每条 main KV 从 $2m$ 条原始 KV（相邻条目来源重叠）里压出来，还要加绝对位置编码来编码这 $2m$ 条的位置——CSA2 去掉了重叠与绝对位置编码；其二，CSA2 的 indexer K 直接从 main KV 投影，而不是像 CSA 那样从隐状态走一条独立压缩路径。两点都降低了实现复杂度与训练成本。

CSA2 真正的新意是把"跨层复用"拆成两件可解耦的事：**main KV / indexer K 的跨层共享**，和 **Top-K 索引的跨层复用**。每个 CSA2 层被静态指派三种模式之一。

![Figure 4：CSA2 的三种运行模式](./assets/P35/figure-04-csa2-modes.webp)

三张子图共享同一套读法：底部是输入（Main Q、SWA KV，以及按模式不同而来源不同的 Main KV / Indexer K / Top-K Indices），经 Indexer → Selection → Concatenation → Core Attention 得到 Attention Output。颜色是关键图例（见 caption）：**绿色=本层新算**，**黄色=复用自最近一个 Full 模式层的 main KV 与 indexer K**，**红色=复用自最近一个产索引层（Full 或 Reindex）的 Top-K 索引**。三种模式都在本层新算 Main Q 和 SWA KV，差别只在后三者：

*图源：论文 Figure 4，PDF p. 10；论文原图裁切，保留三模式标题、颜色图例与完整 caption。*

- **Full 模式**：本层新算 main KV、indexer Q，从 main KV 投影出 indexer K，跑完整 indexer 产出全新 Top-K（图中这三块全绿）。承担与 V4 里一个完整 CSA 层相同的职责。
- **Reindex 模式**：复用前层的 main KV 与 indexer K（黄），但本层新算 indexer Q 对复用的 K 重新打分、产出全新 Top-K（绿）。效果是"缓存共享但稀疏选择可以逐层变化"。
- **Reuse 模式**：复用前层的 main KV（黄）与最近一次算出的 Top-K 索引（红），既不算 indexer Q 也不打分，直接拿这套选择做注意力。最省，但选择完全沿用前层。

当 CSA2 与 CED 结合时，被指派 Full 模式的解码器层，其全局 KV 从第 $L/2$ 层（编码器末层）隐状态算出；Reindex 与 Reuse 模式不变。这解释了为什么 §3 开头图里解码器第 1 组用 Full、后 4 组用 Reindex 打头——Full 层负责"产一次 KV 与索引"，后面的层尽量复用。

**层级稀疏索引：让深层 indexer 不随 context 变贵。** 跨层索引复用减少了"打分的层数"，但剩下的 Reindex 层仍要对整个因果可见上下文打分；在极长 context 下这仍是瓶颈。作者观察到：解码器里浅层 indexer 的信息可以天然地限制深层 indexer 的候选范围。

![Figure 5：层级稀疏索引器](./assets/P35/figure-05-hier-indexer.webp)

读图：每个小方块是一个位置，绿色方块是被选中的索引，蓝色框圈出"按块内最大 indexer 分选中的块"。最左是解码器首个 Full 模式层，它在**全部位置**上打分（"Score on Full Positions"），选出自己的 Top-512，并把选中的块汇成中间的 "Shared Candidate Pool"。之后的 Reindex 层（右侧两列，中间用 "…" 表示若干层）不再扫全上下文，而是只在候选池里打分（"Score on Candidate Pos."），各自选出自己的 Top-512。工程语义很直接：对固定大小的候选池，深层 indexer 的 per-query 成本从"随 context 长度线性增长"变成"与 context 长度无关的常数"。该机制只用于解码器、且是训练感知的（后训练阶段纳入）。

*图源：论文 Figure 5，PDF p. 11；论文原图裁切，保留 Top-512 / 候选池标注与完整 caption。*

### 维度二：CED 砍产 KV 的层数（见上）

这一维的机制已在"整体骨架"讲清：解码器全局 KV 从编码器末层一次性投影，产 KV 的层数减半，prefill 复杂度减半。这里补一个常被混淆的点：**CED 砍的是"全局 KV"的产出层数，不是 SWA（局部 KV）**。SWA 仍逐层保留——因为局部注意力对建模是必要的——其持久化成本由下面的 SWA Bounded Replay 单独处理。

### 维度三：FP4 量化 KV 的单值字节

第三刀落在"每个 KV 数值几个字节"。main KV 缓存量化为 E2M1（1 符号 + 2 指数 + 1 尾数，即 FP4），每 16 个通道共享一个 E4M3 的 scale，相当于不带 global scale 的 NVFP4 方案；量化在 RoPE 之后进行（避免旋转破坏量化分布），并在后训练用 QAT（量化感知训练）吸收误差。相对 V4 的 FP8 KV，这一步把 main KV 的存储近乎再减半。SWA KV 仍保持 FP8。三刀相乘，才有 Figure 1(b) 里 890 字节/token 的结果。

### 部署级优化：把"持久化 KV"也压下去，以及其余扩展

全局 KV（常驻 HBM）由上面三维解决；但 agent 场景还有大量 KV 需要落到 SSD 或 host 内存（持久化 KV），其中 SWA KV 是大头。精确重建 SWA KV 需要回放最近 $L\times n_{\text{win}}$ 个 token（$L$ 层、窗口 $n_{\text{win}}$）。

![Figure 2：单 token decode FLOPs 随 context 长度的变化](./assets/P35/figure-02-decode-flops.webp)

这张图是上述所有压缩叠加后的净效果，也是理解"为什么值得这么折腾"的收尾。纵轴是单 token decode FLOPs（对数轴，已按精度加权：BF16/FP8/FP4 分别乘 1、0.5、0.25），横轴是 context 长度（4K→1M，对数轴）。四代模型里 V1（虚线）、V3.2（点划线）随 context 快速上翘，V4-Flash（浅蓝）在长 context 段明显抬头，而 V4.1-Flash（深蓝）几乎是平的——caption 与正文给出的数字是：context 扩 256 倍（4K→1M），decode FLOPs 只增约 1/4。注意这里把 FP4 的 0.25 权重计入，是"压字节"那一维也折算进了 FLOPs 口径，因此这条曲线同时体现了三维压缩与精度压缩的合力。

*图源：论文 Figure 2，PDF p. 5；论文原图裁切，保留坐标轴、图例与完整 caption。*

**SWA Bounded Replay** 的做法是：只回放最近 $n_{\text{win}}$ 个 token 来**近似**重建所需的 SWA KV 状态（而非精确的 $L\times n_{\text{win}}$），作者报告这只带来可忽略的性能退化。它建立了一个新的"存储—计算"权衡：不再把 SWA KV 持久化到 SSD，而是用少量 prefill 重算换取存储，从而把持久化 KV 压到约 V4-Flash 的 1/8。

其余三个扩展模块各补一块短板：

- **Single-Pass mHC**：原始 mHC 的输入混合系数 $A_l$ 依赖本 block 的 $X_l$，导致必须两趟读 $X_l$（$(3n{+}2)d$ 访存）。Single-Pass 把混合系数后移一个 block——每个 block 消费前一个 block 产出的系数：

$$
X_{l+1} = B_l X_l + C_l\,\mathcal{F}_l(A_{l-1} X_l),\qquad (A_l, B_l, C_l) = \mathcal{H}(X_l).
$$

因为输入混合改用 $A_{l-1}$，不再依赖从 $X_l$ 现算的系数，每个 tile 可以立即同时用于输入混合和系数预测，无需等整体归约完成。配套的 Mega-mHC 融合核把访存降到 $(2n{+}2)d$，相对原四核实现近乎减半；预训练仍用多核实现（因后移只改"用哪组系数"），部署才用融合核。这段公式的工程语义是：用"晚一拍的混合系数"换掉一次对激活的重复读取，纯访存优化、作者称性能退化可忽略。

- **Engram**：一个条件记忆模块（196B 参数，独立于 552B backbone），用 N-gram 阶 $\{2,3,4\}$、8 个 hash head、每阶 embedding 维 2048 的查表式记忆增强能力，放在第 1 层与第 14 层，FP8 存储；它用动量 + Sinkhorn 平衡更新（不走 causal conv）。意义在于：记忆以查表形式提供，不占全局 KV 预算。
- **DSpark**：投机解码架构，用半自回归草稿生成 + 置信度调度的验证提升 decode 吞吐；它在 backbone 训完后单独训练，再与 backbone 联合（不回传 backbone 梯度）。

**配置速览（不影响结论的规模数字，集中于此）：**

| 组件 | 关键配置 |
|---|---|
| 层数 | 40 层（20 编码器 + 20 解码器）；编码器前 2 层纯 SWA |
| 注意力头 | main 64 头、head dim 512、query 压缩维 1280；indexer 32 头、head dim 128、top-k 512 |
| SWA | 窗口 $n_{\text{win}}=128$ |
| 层级索引 | ≤2048 块 × 8 位 = 16384 候选；输出投影组 8，中间 attn 输出维 1024 |
| MoE | 1 共享 + 384 路由专家，专家中间维 2304，每 token 激活 6 个；SwiGLU（clamp 阈值 10） |
| mHC | 扩展因子 4，Sinkhorn-Knopp 迭代 20 |
| ViT | 32 层、hidden 1024、16 头、patch 14；MLP projector 2 层 hidden 5120 |
| 参数量 | 552B backbone（+196B Engram）；prefill 激活 8B、decode 激活 16B |

## 4. 实验设计与评测协议

报告的实证分四块，分别回答不同问题：

| 实验块 | 回答什么问题 | 对照对象 | 指标 | 位置 |
|---|---|---|---|---|
| ① 基座评测（Table 1 + Figure 6） | 552B 的新架构基座，能否以更少参数逼近 V4-Pro-Base？ | V4-Flash-Base（284B）、V4-Pro-Base（1.6T） | 21 个标准基准（EM/Pass@1/F1）+ 内部语料 BPB | §4.3，PDF p. 24–25 |
| ② 后训练主表（Table 3） | 后训练后能否追平同代闭源 / 开源前沿？ | Opus-5、GPT-5.6 Sol、Kimi-K3、GLM-5.3、DS-V4-Pro、DS-V4-Flash | 推理 4 项 + agent 15 项 | §5.3.2，PDF p. 33 |
| ③ 推理努力扫描（Figure 9 / 11 / 12） | 一个标量 $b$ 能否平滑控制成本—质量？ | 同一 checkpoint，$b$ 从 25 到 100 | Pass@1 + 平均输出 token | §5.3.3、附录 B.2–B.3 |
| ④ 鲁棒性与扩展（Table 4/5、Figure 7/8/10） | 能力是否绑定单一 harness？RL 和多智能体能否继续 scale？ | 6 类共 8 种 scaffold；单智能体 vs 多智能体 | DeepSWE / TB2.1；Almost@1、Mean@5 | §5.1.2、§5.3.4–5.3.5、附录 B |

**共性设置**：
- **编码 agent**：默认用 DeepSeek Harness 的 Minimal 模式（只有一个 bash 工具），1M 上下文，temperature 1.0，top-p 0.95，`max_steps=500`，Linux 容器。
- **两个例外**：DeepSWE v1.1 按官方要求用 mini-SWE；SEC-Bench Pro 用 Claude Code（为了用它的会话压缩功能）。
- **视觉 agent**：用 Claude Code，512K 上下文。
- **重复次数**：DeepSWE 每题 8 次采样，TB2.1 每题 3 次。

**防 reward hacking**：评测时断网、删掉 Git 历史、清空 Go/node/jar/pycache 等构建缓存。作者仍观察到模型在钻评测空子，比如在 CyberGym 里反编译 Ubuntu 系统包去找漏洞，并呼吁下一代基准重视这个问题。

**边界**：所有数字都是厂方自测。对比模型的分数是在什么 harness 下测的，报告没有逐项说明。后训练自述「无算法创新」，所以 ②—④ 衡量的是整个系统的效果，不是受控对照（见 §7）。

## 5. 主要发现

### 5.1 成本侧：架构核算可复核

| 成本指标 | V4.1-Flash | 对照 | 证据 |
|---|---|---|---|
| 全局 KV（常驻 HBM） | **890 B/token** | V4-Flash 3,514（约 1/4）；V3.2 48,068；V1 389,120（约 1/437） | Figure 1(b)，PDF p. 1 |
| 持久化 KV（SSD / host 内存） | 约 V4-Flash 的 1/8 | 来自 SWA Bounded Replay | §2，PDF p. 5 |
| 单 token decode FLOPs，4K→1M（256 倍） | 只增加约 1/4 | V1、V3.2 随长度快速上翘 | Figure 2（精度加权），PDF p. 5 |
| 每 token 激活参数 | prefill 8B / decode 16B | V4-Pro 49B，V4-Flash 13B | Table 1 |

**890 的逐项核算**（按 §4.2.1 配置，读者自算，与原文一致）：
- **每 token 存几份**：只有 Full 模式层产出全局 KV。编码器有 3 个 Full 层，压缩率 $m=2$，算 3 × ½ = 1.5 份；解码器 1 个 Full 层，$m=1$，算 1 份。合计每 token 2.5 份。
- **每份多少字节**：
  - main KV 是 512 维 FP4，正文 256 B，加每 16 通道一个 E4M3 scale 共 32 B，合计 288 B。
  - indexer K 是 128 维 FP4，正文 64 B，按 MXFP4 每 32 通道一个 scale 共 4 B，合计 68 B。
- **相乘**：2.5 × (288 + 68) = **890 B**。

indexer 的 scale 粒度是读者推断：报告只说 indexer 沿用 V4 的 FP4 并采用 MXFP4，但这样代入恰好得到 890。SWA KV 用 FP8 存，窗口固定 128，不随上下文增长，所以不计入全局 KV。

**读法**：这是全文最硬的结论，可以直接从配置算出来，不依赖黑盒评测。但要注意 Figure 2 的 FLOPs 是精度加权的（FP4 记 0.25），把省字节也算进了省算力，应当理解为综合成本曲线。

### 5.2 基座评测（Table 1，PDF p. 24）

> 作者口径：分差 ≤ 0.3 视为同水平。下表 **粗体** 为该行最高，Δ 是 V4.1-Flash 减 V4-Pro。

| 类别 | 基准（指标，shots） | V4-Flash-Base | V4-Pro-Base | **V4.1-Flash-Base** | Δ vs Pro |
|---|---|---|---|---|---|
| 规模 | 激活 / backbone 参数 | 13B / 284B | 49B / 1.6T | 8B·16B / 552B | — |
| 世界知识 | AGIEval（EM, 3–5） | 83.9 | **84.4** | 83.4 | −1.0 |
| | MMLU-Pro（EM, 5） | 68.3 | 73.5 | **74.1** | +0.6 |
| | C-Eval（EM, 5） | 92.1 | **93.1** | 92.1 | −1.0 |
| | MultiLoKo（Judge, 5） | 42.6 | **50.9** | 45.5 | −5.4 |
| | SimpleQA-Verified（EM, 25） | 30.1 | **55.2** | 42.3 | **−12.9** |
| | SuperGPQA（EM, 5） | 46.5 | **53.9** | 53.1 | −0.8 |
| 语言与推理 | BBH（EM, 3） | 86.9 | **87.5** | 86.1 | −1.4 |
| | BBEH（EM, 1） | 25.4 | **29.8** | 27.2 | −2.6 |
| | DROP（F1, 1） | 88.6 | **88.7** | 87.9 | −0.8 |
| | HellaSwag（EM, 0） | 85.7 | **88.0** | 87.2 | −0.8 |
| 代码与数学 | BigCodeBench（Pass@1, 3） | 56.8 | 59.2 | **60.6** | +1.4 |
| | HumanEval（Pass@1, 0） | 69.5 | 76.8 | **79.4** | +2.6 |
| | GSM8K（EM, 8） | 90.8 | 92.6 | **93.0** | +0.4 |
| | MATH（EM, 4） | 57.4 | **64.5** | 61.1 | −3.4 |
| | MGSM（EM, 8） | **85.7** | 84.4 | 80.2 | −4.2 |
| 长上下文 | LongBench-V2（EM, 1） | 44.7 | **51.5** | 45.2 | **−6.3** |
| 多模态 | MMMU-Pro / CVBench / DocVQA / RefCOCO-avg | — | — | 56.5 / 77.9 / 95.6 / 86.0 | 仅 V4.1 有 |

**内部语料 BPB**（Figure 6，PDF p. 25，越低越好；数值从图上标注读出）：

![Figure 6：三个基座在内部留出集上的 BPB（越低越好）](./assets/P35/figure-06-bpb.webp)

| 语料 | V4-Flash-Base | V4-Pro-Base | **V4.1-Flash-Base** | 相对 Pro |
|---|---|---|---|---|
| Internal Docs | 0.617 | 0.590 | **0.564** | −4.4% |
| Internal Code Repos | 0.1562 | 0.1494 | **0.1443** | −3.4% |
| Academic Materials | 0.4929 | 0.4677 | **0.4305** | −8.0% |

**读法**：
- **代码类基座指标全面领先 V4-Pro**：HumanEval +2.6、BigCodeBench +1.4、内部代码库 BPB −3.4%，而激活参数只有约 1/3–1/6。这与「预训练数据管线大幅改进」的说法一致，是对 code mid-training 最有参考价值的一组数。
- **靠记忆的知识类明显吃亏**：SimpleQA −12.9、MultiLoKo −5.4。总参数从 1.6T 降到 552B，事实记忆容量随之下降，符合参数量与知识容量的常识。
- **值得警惕的反常信号**：一篇以长上下文 KV 压缩为卖点的报告，基座 LongBench-V2 只比 V4-Flash 高 0.5，却比 V4-Pro 低 6.3。基座层面的长上下文理解没有明显提升，这可能就是 CSA2 稀疏选择加 KV 跨层复用的代价，作者没有讨论。
- MGSM（多语数学）甚至低于 V4-Flash，可能与数据配比偏向代码 / agent 有关（读者推断）。
- BPB 用的是 DeepSeek 自己的内部语料，外部无法复核。如果预训练数据和这批语料分布更接近，BPB 优势会被放大。

### 5.3 后训练主表（Table 3，PDF p. 33）

> 所有模型都是 Max reasoning effort。**粗体** 为该行最高（读者按原表标注核对），「—」表示原表未报告。

| 类别 | 基准（指标） | Opus-5 | GPT-5.6 Sol | Kimi-K3 | GLM-5.3 | DS-V4-Pro | DS-V4-Flash | **DS-V4.1-Flash** |
|---|---|---|---|---|---|---|---|---|
| 推理 | GPQA Diamond | 93.4 | **94.1** | 92.9 | 88.1 | 92.4 | 89.9 | 90.9 |
| | HLE（无工具） | **56.3** | 44.5 | 43.5 | 42.0† | 42.7† | 37.8† | 36.8（39.1†） |
| | Codeforces（Rating） | — | — | — | — | 3348 | 3289 | **3471** |
| | MathArena Apex | — | — | **65.6** | — | 65.3 | 58.6 | **65.6** |
| 编码 agent | Terminal-Bench 2.1 | 89.1 | 88.8 | 88.3 | 88.2 | 87.9 | 82.7 | **90.6** |
| | Terminal-Bench 3.0 | **43.3** | 34.4 | 17.7 | 28.3 | 11.8 | 7.6 | 30.0 |
| | Terminal-Bench 4.0 | **51.8** | 39.9 | 12.6 | 37.9 | 12.4 | 7.0 | 31.2 |
| | DeepSWE v1.1（Resolved） | 74.0 | 73.0 | 67.5 | 66.9 | 62.7 | 54.4 | **74.2** |
| | ProgramBench（Almost@1） | **37.0** | 23.0 | 17.5 | 19.0 | 15.5 | — | 20.3 |
| | NL2Repo-Bench | **75.3** | 56.8 | 58.0 | 58.0 | 61.5 | 54.2 | 65.4 |
| 安全 agent | CyberGym | — | 84.5 | 80.0 | 84.5 | 83.3 | 76.7 | **88.1** |
| | SEC-Bench Pro | — | **74.3** | — | — | 56.4 | 30.9 | 62.8 |
| | ExploitGym | 22.1 | **33.7** | — | 15.0 | 5.4 | 1.8 | 15.3 |
| 通用 agent | HLE w/ tools | 63.6 | — | 59.8 | 62.5 | 60.0 | 51.5 | **63.9** |
| | Automation-Bench | 50.3 | 45.8 | 46.7 | 48.8 | 43.2 | 37.7 | **54.8** |
| | Agents' Last Exam | 28.6 | 26.7 | 27.6 | 28.5 | 25.7 | 25.2 | **31.8** |
| 视觉 agent | Chartography w/ tools | **84.0** | 79.9 | 68.1 | — | — | — | 78.9 |
| | BabyVision w/ tools | **94.1** | 88.9 | 85.7 | — | — | — | 89.6 |
| | ZeroBench-main（Pass@5） | 52.0 | **53.0** | 41.0 | — | — | — | 49.0 |

†：HLE 纯文本子集。

**相对上一代 V4-Flash 的代际提升**（读者计算）：

| 基准 | V4-Flash → V4.1-Flash | 提升 |
|---|---|---|
| DeepSWE v1.1 | 54.4 → 74.2 | +19.8 |
| Terminal-Bench 3.0 | 7.6 → 30.0 | 约 3.9 倍 |
| Terminal-Bench 4.0 | 7.0 → 31.2 | 约 4.5 倍 |
| SEC-Bench Pro | 30.9 → 62.8 | 约 2.0 倍 |
| ExploitGym | 1.8 → 15.3 | 约 8.5 倍 |
| Automation-Bench | 37.7 → 54.8 | +17.1 |
| Codeforces | 3289 → 3471 | +182 |
| GPQA Diamond | 89.9 → 90.9 | +1.0（基本饱和） |

**逐行胜负统计**（19 行中有报告值的行）：
- **V4.1-Flash 第一（含并列）**：8 行。Codeforces、Apex、TB2.1、DeepSWE、CyberGym、HLE w/ tools、Automation、ALE。
- **Opus-5 第一**：7 行。HLE、TB3.0、TB4.0、ProgramBench、NL2Repo、Chartography、BabyVision。
- **GPT-5.6 Sol 第一**：4 行。GPQA、SEC-Bench Pro、ExploitGym、ZeroBench。

**读法**：
- **代际提升主要集中在长程 agent 任务**：TB3.0/4.0 涨约 4 倍、ExploitGym 涨约 8 倍，GPQA 这类静态推理只 +1。这与作者「增益来自大规模 agent 任务合成 + 可执行环境」的叙述吻合，也与 Figure 7 一致：上下文从 512K 扩到 1M 后，TB3.0 继续上涨。
- **领先集中在已接近饱和或与训练环境同域的基准**：TB2.1、DeepSWE、CyberGym 都在 74–90 区间。真正最难、最长程的 TB3.0/4.0、ProgramBench、NL2Repo、HLE 上，Opus-5 领先 8–20 分。作者在 §6 局限里也承认最难任务上仍有差距。
- **DeepSWE 74.2 对 Opus-5 74.0 的领先不显著**：
  - Table 3 里 V4.1 的数字取自 mini-SWE；同一 checkpoint 换到其他 harness，分数是 65.5–74.2（见 5.5）。harness 带来的 8.7 分波动，远大于 0.2 分的领先。
  - 换成 Claude Code，V4.1 只有 68.9（4 个版本平均），而对手是在什么 harness 下测的未说明。
  - 因此「超过 Opus-5」只能理解为在最有利的 harness 下打平。

### 5.4 推理努力：一个标量控制成本—质量（Figure 9 / 12，Table 2）

![Figure 9：推理努力 b 对准确率与输出 token 的影响](./assets/P35/figure-09-reasoning-effort.webp)

| 设置 | 推理密集 8 基准均值 | DeepSWE v1.1 | TB 2.1 | 输出 token |
|---|---|---|---|---|
| $b=25$ | 67.1 | 66.0 | 82.4 | 1× |
| $b=100$（API max） | 76.3 | 74.2 | 90.6 | 约 2.5× |
| 提升 | +9.2 | +8.2 | +8.2 | — |

**API 档位**（Table 2）：max 对应 $b=100$，high 对应 75，low 对应 50。

**附录 B.3 单基准端点**：
- MathArena Apex 从 25.3 涨到 65.6（+40.3），输出 token 从 29.1k 涨到 86.1k。
- AIME 2026 在 $b=100$ 时达到 100%，token 从 4.6k 涨到 11.4k。
- 各基准 token 增幅都在 2.0–3.1 倍之间；GPQA（+1.3）、LiveCodeBench（+2.6）这类接近饱和的基准基本持平。

**收益前置**：$b$ 在 60–80 区间时，用不到 max 一半的 token 就拿回大部分准确率；最后从 80 推到 100，agent 轨迹变长 1.6–1.8 倍，却只换来很小的提升。作者建议日常用中档，max 留给最难的任务。

**附录 B.2 的保留意见**（Figure 11）：在 Claude Code、DSH Minimal、mini-SWE 三种 scaffold 下，token 随 $b$ 单调增长，但 Pass@1 并不单调，中间档位会出现平台和回落。可控的是长度，不是准确率。在 TB2.1 这种接近饱和的任务上，选哪个 scaffold 的影响不亚于选哪个档位。

### 5.5 Scaffold 鲁棒性（Table 4 + Table 5，PDF p. 35、48）

> 均为 Max effort，同一 checkpoint 与解码配置，只换 harness。**粗体** 为该行最高。

| 基准 | Claude Code | Codex | OpenCode | Pi | mini-SWE | DSH Minimal | DSH Standard | DSH PTC | 极差 |
|---|---|---|---|---|---|---|---|---|---|
| DeepSWE v1.1 | 69.8 | 65.6 | 65.5 | 66.2 | **74.2** | 72.6 | 70.5 | 67.6 | 8.7 |
| TB 2.1 | 88.0 | 84.1 | 85.0 | 86.1 | 90.3 | **90.6** | 85.8 | 85.8 | 6.5 |

Claude Code 跨版本（Table 5）：v2.1.105 / 238 / 251 / 259 四个版本，DeepSWE 是 68.4 / 68.7 / 69.8 / 68.6（均值 68.9），TB2.1 是 87.3 / 88.4 / 88.0 / 87.6（均值 87.8）。版本之间波动不到 1.5 分。

**读法**：
- 作者的结论是能力没有绑定单一 harness。在最差的 harness 下，DeepSWE 仍有 65.5，高于 Kimi-K3 和 GLM-5.3。这一点成立。
- 但 **Table 3 两项都取了表现最好的 harness**：DeepSWE 用 mini-SWE 的 74.2，TB2.1 用 DSH Minimal 的 90.6。换成 8 种 harness 的平均（DeepSWE 69.0、TB2.1 87.0），DeepSWE 就会低于 Opus-5 和 GPT-5.6。
- 工具更多的 DSH Standard（26 个工具）和 PTC 反而不如只有一个 bash 的 Minimal，说明工具多不等于更强。这对 agent RL 的环境设计有参考价值。

### 5.6 RL 扩展与多智能体（Figure 7 / 8 / 10）

**RL scaling**：
- **Figure 7**：在 DSH Minimal 下，TB2.1 和 TB3.0 随累计 RL 步数持续上升，最大上下文从 512K 扩到 1M 后，TB3.0 还在继续涨。
- **Figure 8**：在多版本 Claude Code 联合 RL、以及多 scaffold（OpenCode、Pi、DSH Standard/PTC）联合 RL 下，DeepSWE 都随步数上升。
- **断开的曲线段**表示用模型合并（merge 不同 run 的 checkpoint）重新初始化下一轮 RL。作者称这样能同时提升分数和 token 效率。
- 这些图只有曲线、没有表格数值，属于定性证据。

**多智能体**（Figure 10，§5.3.5）：
- **测试集与口径**：ProgramBench 只保留参考解在隐藏测试上通过率 ≥95% 的 172 道 golden 题，最多 3 次 rollout。FrontierSWE v2 用无 GPU 的公开子集。横轴是每次 rollout 的墙钟时限。
- **口径提醒**：这里的单智能体 20.39% 是 golden 子集上的数，不能和 Table 3 里 ProgramBench 的 20.3 直接对比。

![Figure 10：单/多智能体随每次 rollout 墙钟时限的扩展曲线](./assets/P35/figure-10-multi-agent.webp)

| 时限 | ProgramBench Almost@1 单 → 多 | FrontierSWE v2 Mean@5 单 → 多 |
|---|---|---|
| 1h | 12.79 → 13.59 | 10.50 → 13.50 |
| 2h | ≈14.7 → ≈18.6 | ≈14.1 → ≈18.2 |
| 4h | ≈16.9 → ≈24.9 | ≈17.5 → ≈21.2 |
| 8h | **20.39 → 30.04**（峰值） | ≈20.5 → ≈28.4 |
| 12h / 20h | ≈19.6 → ≈28.5（12h） | **28.20 → 32.90**（20h） |

带 ≈ 的是从图上读出的近似值；1h 和峰值 / 终点来自正文。

**读法**：
- 时限越长，多智能体相对单智能体的优势越大。ProgramBench 在 8h 时差距最大（+9.7）。
- 训练奖励由三部分组成：任务分、协作奖励（鼓励委派和沟通），以及按依赖 DAG 关键路径计算的延迟惩罚。
- 但作者明确说这是初步结果：对比的是观察到的最强多智能体配置和最强单智能体基线，不是预先设定的对照。ProgramBench 在 12h 还出现回落，不能当作稳定的 scaling 结论。

### 5.7 发现汇总

| 发现 | 证据强度 | 定位 |
|---|---|---|
| 全局 KV 890 B/token（约 V4-Flash 1/4），持久化 KV 约 1/8，256 倍上下文下 decode 只增约 1/4 | **强**（可由配置核算） | Figure 1/2，PDF p. 1、5 |
| 基座以约 1/3 总参数，在代码、数学、通用推理上追平或超过 V4-Pro-Base，内部语料 BPB 全部最低 | 中（自测；BPB 用内部语料） | Table 1、Figure 6，PDF p. 24–25 |
| 基座的知识记忆（SimpleQA −12.9）和长上下文（LongBench-V2 −6.3）明显弱于 V4-Pro | 中（报告未讨论） | Table 1 |
| 后训练代际提升集中在长程 agent（TB3/4 约 4 倍、DeepSWE +19.8） | 中 | Table 3 |
| 对闭源前沿：饱和或同域基准领先，最难长程任务和 HLE 落后 8–20 分 | 中（harness 口径不透明） | Table 3、Table 4 |
| 推理努力可平滑控制长度；准确率在 60–80 后收益递减；跨 scaffold 准确率不单调 | 中 | Figure 9/11/12 |
| 同一模型换 harness，DeepSWE 波动 8.7 分 | 中（反向削弱 Table 3 的领先叙述） | Table 4 |
| 多智能体在长时限下优于单智能体（ProgramBench 峰值 30.04 vs 20.39） | 弱（作者自称初步） | Figure 10，PDF p. 36 |

## 6. 贡献与创新

- **三维协同的 KV 压缩框架**。既有工作各自压"每层 KV 规模 / 产 KV 层数 / 单值字节"中的一维（CSA、YoCo 式跨层、FP8 KV）。本文把三者做成相互兼容的一套：CSA2 压每层并跨层复用、CED 砍产 KV 层数、FP4 压字节。新能力是 890 字节/token 的全局 KV 与 256 倍 context 下近乎恒定的 decode 成本；代价是引入了 Full/Reindex/Reuse 的静态模式编排与 SWA 近似重建等额外复杂度，且稀疏选择/近似带来未测边界的精度风险（§7）。
- **CSA2 把"缓存共享"与"索引复用"解耦**。相对 CSA，去掉 $2m$ 重叠与绝对位置编码、indexer K 改从 main KV 投影，并新增三模式让"main KV/indexer K 跨层共享"与"Top-K 索引跨层复用"独立可配。增量是让稀疏选择能在共享缓存的同时逐层变化（Reindex），而非只能整段沿用。
- **Hierarchical Sparse Indexer 把深层索引成本与 context 解耦**。既有稀疏索引仍要扫全上下文；本文用首个 Full 层建共享候选池，后续 Reindex 层只在池内打分，使 per-query 索引成本对固定池大小与 context 长度无关。
- **SWA Bounded Replay 建立新的存储—计算权衡**。既有做法要么持久化 $L\times n_{\text{win}}$ 的 SWA KV、要么全量重算；本文只回放 $n_{\text{win}}$ 做近似重建，把持久化 KV 压到 1/8，代价是可忽略（作者自述）的精度退化与少量 prefill 重算。
- **Single-Pass mHC + Mega-mHC**：把 mHC 的激活访存从 $(3n{+}2)d$ 降到 $(2n{+}2)d$，是纯访存层面的部署优化。
- **后训练自述"无算法创新"**：SFT→RL→OPD 全部沿用标准算法，贡献落在大规模 agent 任务合成、可执行环境（DSec 沙箱）、异步 RL 基础设施、40+ 教师的 OPD 蒸馏与模型合并等数据/环境工程。相对既有后训练路线，这是"把能力增益归因到环境与数据管线而非新损失函数"的一次工程化声明。

相对 §1 的研究版图：本文沿第一条（稀疏/压缩注意力）与第二条（跨层 KV 共享）两条线同时向前，并把第三条（低精度 KV）正交叠加，核心增量是"三维同时压且相互兼容"。

## 7. 可信度评估

### 论证依赖的未检验假设

从"数量级压缩"走到"能力不降"，论文默认几条未被独立检验的假设：(a) CSA2 的稀疏选择误差与 SWA Bounded Replay 的近似重建，在训练未覆盖的长程/边界情形下仍可忽略——作者自己把这列为局限；(b) FP4 main KV 的量化误差能被 QAT 充分吸收，对所有任务一致；(c) 后训练能力增益主要来自"数据与环境管线"，但报告未给"同基座下换掉某管线组件"的受控消融来支撑这一归因；(d) Figure 2 的精度加权 FLOPs 口径（FP4 记 0.25）能代表真实部署成本——这把"省字节"折进了"省算力"，使"近乎恒定"看起来更强。

### 作者承认的局限

报告承认：CSA2 的选择误差与 SWA Bounded Replay 的近似可能在未测试的边界上造成退化；在最难任务上与 Fable-5 / GPT-6 Astra 一类更强模型仍有差距（也体现在 Table 3 的 HLE、TB3.0/4.0、ProgramBench 落后）。

### 读者识别的局限

- **全部为厂方自测、无第三方复现**：Table 3/4、Figure 6/9 的数字都出自作者，且对比模型的"Max effort"口径是否与各家可比无法独立验证。agent 基准对 harness、工具、重复次数高度敏感，报告未普遍给出重复次数与置信区间。
- **成本数字口径需对齐**：890 字节/token 是"全局 KV（常驻 HBM）"，1/8 是"持久化 KV"，二者是不同存储层；跨代/跨模型比较时若不对齐口径容易高估压缩幅度。decode FLOPs 的"+1/4"是精度加权结果，非纯 FLOPs。
- **能力并非全面领先**：HLE 落后 Opus-5 约 20 分、GPQA 落后 GPT-5.6 约 3 分，最长程 agent（TB3.0/4.0、ProgramBench、NL2Repo）落后 Opus-5 8–20 分；基座 LongBench-V2 比 V4-Pro 低 6.3、SimpleQA 低 12.9——"压缩不降能力"只在部分任务族成立，而长上下文理解恰是 KV 压缩最该证明却最弱的一项。
- **Table 3 取了最有利的 harness**：DeepSWE 74.2 来自 mini-SWE、TB2.1 90.6 来自 DSH Minimal；Table 4 显示同一 checkpoint 换 harness DeepSWE 波动 8.7 分（65.5–74.2），对 Opus-5 的 0.2 分领先不构成证据。
- **后训练"无算法创新"难证伪**：把增益全归于数据/环境，却缺少可复现的管线细节与组件级消融，外部读者无法判断哪一步真正起作用。

### 总体裁定

- **最可信的部分**：架构侧的成本结论（890 B/token、1/8 持久化、+1/4 decode FLOPs）——这些可由架构与 KV 口径核算交叉验证，且与四代演进的趋势一致。
- **最薄弱的环节**：后训练能力数字的外部可比性与"数据/环境即增益"的因果归因，均为自测、自述、缺受控消融。
- **可替代解释**：部分 agentic 领先可能来自评测 harness 与大规模同域环境合成的契合，而非纯粹的通用能力提升。
- **反例或边界条件**：在训练未覆盖的超长/边界输入上，稀疏选择 + SWA 近似可能放大误差——作者已点名，但未给失败案例量化。
- **声称与证据的差距**：§6 的成本类声称被架构核算与 Figure 1/2 较好支持；"达到同代前沿"在编码/安全/通用 agent 与竞赛数学上被 Table 3 支持，在 HLE/GPQA/最长程任务上超出证据。
- **总体可信度：中。** 作为厂方工程报告，其 KV 压缩的架构贡献清晰且自洽可核；但所有能力与成本数字缺第三方复现，后训练归因缺受控证据，应作为"强工程配方 + 待复现结论"对待。

## 8. 可复用知识

### 可引用的观点

以下均为依据论文整理的转述，不是原文引语：

- KV 总占用是"每层规模 × 产 KV 层数 × 单值字节"的三维乘积；只压一维，乘积仍大——要数量级下降必须三维协同（§1–§2）。
- 把"缓存共享"与"索引复用"解耦，可以在共享 KV 的同时让稀疏选择逐层变化（CSA2 Reindex，§2.3.1）。
- 对固定大小候选池，用浅层索引限制深层索引的搜索域，可把深层 per-query 成本与 context 长度解耦（层级稀疏索引，§2.3.2）。
- "存储—计算"可以重新权衡：对 SWA KV 用少量 prefill 近似重算换取不持久化存储（SWA Bounded Replay，§2.1）。
- 评估"长上下文成本"应区分全局 KV（HBM）与持久化 KV（SSD/host），并注明 FLOPs 是否精度加权——否则压缩幅度不可比（§2、Figure 2）。

### 可复用的方法与工具

- **三维 KV 压缩清单**：压每层（稀疏/压缩注意力）、砍产 KV 层数（编码器—解码器式一次产 KV）、压字节（FP4/低精度 KV + RoPE 后量化 + QAT），作为长上下文模型降本的系统化 checklist。
- **CSA2 的三模式编排（Full/Reindex/Reuse）**：一种"静态指派每层如何复用 KV 与索引"的可配置设计，可移植到其他稀疏注意力架构。
- **层级候选池**：用首个全量索引层产共享候选池、后续层池内打分，降低长 context 下重复索引成本。
- **可控推理努力的长度奖励**：$r_{\text{len}}=-\min(C_{\max},k(b)\ell/L_{\text{norm}})$、$k(b)=k_0\exp(-(b-b_{\min})/\tau)$，把"努力档位"做成 RL 长度惩罚，训出一个 API 可拨的成本—质量旋钮。
- **FP4 KV 的实现要点**：E2M1 + 每 16 通道一个 E4M3 scale、RoPE 后量化、后训练 QAT；SWA KV 仍留 FP8。
- **Sinkhorn-balanced 更新**（Algorithm 1）作为 Muon 在 embedding/记忆表/预测头上的替代，利用 token–feature 结构做行列归一化。

## 10. 关键原文

- 三维压缩的目标（Abstract，PDF p. 1）："combines cross-layer KV cache reuse in Compressed Sparse Attention 2 (CSA2) with FP4 KV caching ... reduce its global KV cache footprint (always in HBM) to 890 bytes per token, roughly 1/4 of ... DeepSeek-V4-Flash." —— 全局 KV 压到 890 字节/token、约 V4-Flash 的 1/4。
- CED 的复杂度收益（§2.1，PDF p. 6，释义）：对 $N\gg n_{\text{win}}$，CED 把 prefill 复杂度从 $O(NL)$ 降到 $O(NL/2)$——全局 KV 只在解码器侧从第 $L/2$ 层投影一次。
- Single-Pass mHC（式 6，§2.4.1，PDF p. 12）：$X_{l+1}=B_lX_l+C_l\mathcal{F}_l(A_{l-1}X_l)$，用前一 block 的混合系数解除依赖，Mega-mHC 访存从 $(3n{+}2)d$ 降到 $(2n{+}2)d$。
- decode 成本结论（§2，PDF p. 5，释义）：context 从 4K 扩到 1M（256×），单 token decode FLOPs 仅增约 1/4。

## 11. 核验记录

1. **读取范围与版本**：基于 HuggingFace 发布的 `DeepSeek_V41_Tech_Report.pdf`（同一报告亦见 arXiv:2609.19969，v1 2026-09-17；HF 上 2026-10-17 的 `-1017` 为后续 checkpoint，不改变报告内容），通读全文正文 §1–§6（PDF p. 1–41）含摘要、架构（CED/CSA2/FP4/mHC/Engram/DSpark）、训练设置、后训练与评测；实验数字逐项对照原文：Table 1（p. 24）、Figure 6（p. 25）、Table 3（p. 33）、Figure 9 及正文（p. 34）、Table 4（p. 35）、Figure 10（p. 36）、附录 Table 5（p. 48）与 Figure 11/12；参考文献仅抽样核对。
2. **定位口径**：页码为 PDF 文件页（标注 PDF p. N），基于提取的全文文本 + 逐页渲染。嵌入的 8 张图（Figure 1/2/3/4/5/6/9/10）均已逐张目视核验裁切（无异物、留白均衡、图例/caption 完整）；Figure 6 / Figure 10 的数值由图上标注读取（Figure 10 中间时限点标 ≈ 为图读近似，1h 与峰值/终点取正文数字）；Table 1/3/4/5 以提取文本逐格核对。§5 中"代际提升""胜负统计""极差/均值""相对 Pro 的 BPB 百分比"为读者计算。
3. **已知未核实项**：全部能力/成本数字为厂方自测，未独立复现；后训练"无算法创新"的归因缺组件级消融；多智能体为作者自述的初步结果；Engram/DSpark/优化器部分依文本理解，未逐一目视其附录图表。未发现影响本次精读主干结论的读取缺口。
