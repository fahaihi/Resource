---
title: "JanusFlow: Harmonizing Autoregression and Rectified Flow for Unified Multimodal Understanding and Generation"
type: report
order: 14
summary: JanusFlow shows rectified flow can live inside an autoregressive LLM without changing its structure, using only two light latent-space encoder/decoders, with generation on par with or slightly better than Janus.
summaryZh: JanusFlow 证明了"不改 LLM 结构、只加两个轻量的潜空间编解码器"就能把 rectified flow 放进自回归 LLM，生成指标与 Janus 相当或略好…
date: 2026-10-18
lang: zh
tags:
  - 多模态
paper:
  title: "JanusFlow: Harmonizing Autoregression and Rectified Flow for Unified Multimodal Understanding and Generation"
  authors: Yiyang Ma, Xingchao Liu, Xiaokang Chen et al.
  venue: arXiv 预印本 · 2024
  url: https://arxiv.org/abs/2411.07975
---

> [!note] 系列位置 14 / 36
> 承接 P13 Janus 的解耦编码与数据，理解端仍是 P05 的 SigLIP，基座是 P01 DeepSeek-LLM 1.3B 的增强版；生成端从 VQ 自回归换成 rectified flow。后继 P18 Janus-Pro 回到 VQ 自回归路线做规模扩展

> [!abstract] 快速导读
> **问题**：P13 Janus 证明了统一多模态模型里"理解和生成各用一个视觉编码器"更好，但它的生成仍是把图像切成离散 token、一个个预测，画质受限于 tokenizer。扩散类方法画质更好，过去要么外接一个扩散模型，要么需要改造 LLM 的结构和注意力。
>
> **做法**：JanusFlow 保留 Janus 的解耦思路，把生成端换成 rectified flow（一种"从噪声沿直线流向图像"的生成方法）。LLM 不改结构：理解时照常自回归生成文字；生成时把带噪的图像潜变量送进 LLM，让它输出"往哪个方向走"的速度，反复迭代把噪声推成图像。另外加了一个表示对齐正则：让 LLM 中间层在处理带噪图像时的特征，去贴近理解编码器对干净图像的语义特征。
>
> **结论**：1.3B 模型在组合指令遵循评测 GenEval 上得 0.63（Janus 0.61），在美学图像集上的 FID 为 9.51（Janus 10.10）。理解上，两个选择题类基准比 Janus 高 5–7 分。消融显示表示对齐让 FID 降约 2.2，理解编码器用语义编码器比用 VAE 特征高 10 分以上。
>
> **可信度提醒**：理解分数的提升有混杂——JanusFlow 换了一个"在更多文本上训练过"的增强版 1.3B 基座，作者脚注说这个基座本身就在 MMBench 和 SEED 上更好，而这恰好是提升最大的两项。另外两个偏知识与开放回答的基准反而下降。全部单次运行。附录显示 256 分辨率的模型在 GenEval 和 DPG 上反而好于正式发布的 384 版本。

> [!summary] 一句话结论
> JanusFlow 证明了"不改 LLM 结构、只加两个轻量的潜空间编解码器"就能把 rectified flow 放进自回归 LLM，生成指标与 Janus 相当或略好；它真正有证据支撑的贡献是两条消融：表示对齐能加速并改善生成，理解端必须用语义编码器。理解分数的大幅提升主要不能归功于新方法，因为基座也换了。

## 1. 研究背景与动机

**生成的两条路线。** 图像生成主流有两条：自回归（把图切成离散 token 逐个预测，P13 Janus 用的 LlamaGen VQ tokenizer 就是这条）和扩散/流模型（从噪声出发，多步去噪得到图像，如 Stable Diffusion 3）。Rectified flow 是后者的一个变体：在噪声 $z_0$ 和真实图像 $x$ 之间连一条直线，训练网络预测沿这条直线的速度 $x-z_0$，生成时从噪声出发用欧拉法一步步积分。路径越直，需要的步数越少。本文第二作者 Xingchao Liu 就是 rectified flow 的提出者（PDF p. 1–3）。

**统一模型里的扩散。** 把扩散放进 LLM 的已有做法，要么 LLM 只输出条件、由外部扩散模型画图（Emu、SEED-X 等），要么像 Transfusion、Show-o 那样在一个 Transformer 里同时做语言建模和扩散，但需要专门的注意力掩码（图像内部双向、文本因果）或共用一个视觉编码器。作者的出发点是：rectified flow 可以直接在 LLM 框架里训练，不需要复杂的结构改动（PDF p. 1–3）。

**作者与时间。** 一作 Yiyang Ma（北大、DeepSeek 实习），Xingchao Liu、Xiaokang Chen、Wen Liu 共同贡献，通讯作者 Chong Ruan。Xiaokang Chen、Chengyue Wu 等是 P13 Janus 的作者，Zhenda Xie、Xingkai Yu 来自 DeepSeek-VL/V2 团队。2024 年 11 月 12 日上传 arXiv，距 Janus 不到一个月。作者行把 Chengyue 拼作 "Chenyue"。

## 2. 研究问题与核心主张

### 研究问题

1. 能否在不修改 LLM 结构的前提下，把 rectified flow 作为生成方法放进自回归 LLM？
2. 在这种框架里，Janus 的"理解与生成解耦编码"是否仍然必要？
3. 能否利用理解编码器的语义特征，反过来帮助生成训练？

### 核心主张

- **论文陈述**：rectified flow 可以直接在 LLM 框架内训练，不需要复杂的结构修改（PDF p. 1）。
- **论文陈述**：解耦理解和生成的视觉编码器能化解任务冲突，提升性能（PDF p. 3、11–12）。
- **论文陈述**：解耦设计使表示对齐正则成为可能，这一正则提升了生成质量（PDF p. 3、7、12）。
- **论文陈述**：JanusFlow 在 1.3B 规模上达到同类最佳的生成 FID，并在理解基准上超过同尺寸统一模型和部分更大的专用模型（PDF p. 9–11）。

## 3. 核心概念与方法机制

| 概念 | 含义 |
|---|---|
| Rectified flow | 在噪声 $z_0$ 与图像 $x$ 之间取直线插值 $z_t=tx+(1-t)z_0$，网络预测速度 $v\approx x-z_0$ |
| 潜空间 | 生成在 SDXL-VAE 的潜空间里做，VAE 冻结，负责图像与潜变量互转 |
| $g_{enc}$ / $g_{dec}$ | 生成用的轻量编码器和解码器（各含 2 个 ConvNeXt 块），合计约 70M 参数，从零训练 |
| $f_{enc}$ | 理解编码器 SigLIP-Large-Patch/16，约 300M 参数 |
| 表示对齐（REPA） | 让 LLM 第 6 层对带噪潜变量的特征，经 MLP 后贴近 SigLIP 对干净图像的特征 |
| CFG | 生成时 $v=w\,v_c+(1-w)\,v_u$，$v_c$、$v_u$ 为有/无文字条件的速度，默认 $w=2$ |

### 3.1 架构：一个 LLM，两套视觉接口

![Figure 2：JanusFlow 架构](./assets/P14/figure-02-architecture.webp)

*图源：论文 Figure 2，PDF p. 4；裁切了图及图注。*

图左（a）是理解：图像经理解编码器（SigLIP + 线性层）变成特征序列，前后加上 |BOI|、|EOI| 标记，和文字指令一起送进 LLM，LLM 用原有的文本头逐个生成回答。图右（b）是生成：文字提示进 LLM，后面接一段图像位置；这些位置的输入是带噪潜变量 $z_t$ 经生成编码器（ConvNeXt）得到的特征，再加时间 $t$ 的嵌入；LLM 在这些位置的输出经生成解码器变成速度 $v$，用 $z_{t+dt}=z_t+v\,dt$ 更新潜变量；虚线框表示这一过程重复执行，直到 $t=1$，最后由 VAE 解码成图像。图注说明图中省略了 VAE 编码器、$g_{enc}$ 到 $g_{dec}$ 的长跳连，以及 $f_{enc}$ 后的线性层（PDF p. 4）。

几个具体选择（PDF p. 5、8）：

- **生成编码器**：VAE 潜变量先做 2×2 的 patchify，再过两个 ConvNeXt 块和一个线性层；解码器是两个 ConvNeXt 块、pixel-shuffle 上采样和线性层。两者之间有一条长跳连，让潜变量的局部细节不必全部穿过 LLM。
- **注意力**：整个序列就用普通的因果注意力。作者说初步实验中其他掩码方案没有带来收益——这一点与 Transfusion 让图像内部双向注意力的做法不同。
- **基座**：DeepSeek-LLM 1.3B 的"增强版"（24 层、序列长度 4096）。脚注说这一版在更多文本上训练，在 MMBench、SEED 这类选择题基准上比 Janus 用的版本更好，对视觉生成影响很小（PDF p. 8）。这个选择对理解结果的解读很关键，见 §5.3。

**为什么 LLM 不用改（读者推断）。** Rectified flow 的训练目标是对每个位置做一个回归，网络结构只要能把带噪输入映射到速度输出即可。自回归 LLM 本来就是"输入序列 → 每个位置一个输出"的结构，换一个输出头、改用 MSE 损失就能当速度预测网络用。代价是：每一步去噪都要让 LLM 前向一次图像部分（30 步就是 30 次），而且因果注意力下前面的图像 patch 看不到后面的 patch，只能靠多步迭代和 ConvNeXt 的局部感受野补足全局一致性。作者没有讨论推理速度。

### 3.2 训练目标：三种损失

**理解（自回归）**：标准交叉熵，只在回答 token 上计算（PDF p. 6）。

**生成（rectified flow）**：$\mathcal{L}_{RF}=\mathbb{E}\,\|v_\theta(z_t,t\mid x^{con})-(x^{res}-z_0)\|^2$。时间 $t$ 按 SD3 的做法从 logit-normal 分布采样，使中间时刻被采到得更多；训练时随机丢掉 10% 的文字提示，让模型同时学会无条件生成，以支持 CFG（PDF p. 6–7）。

**表示对齐**：$\mathcal{L}_{REPA}=-\text{sim}\big(\text{stop\_grad}(f_{enc}(x^{res})),\,h_\varphi(q_\theta(z_t))\big)$。$q_\theta(z_t)$ 是 LLM 第 6 层对带噪潜变量的特征，$h_\varphi$ 是三层 MLP，sim 是逐位置余弦相似度的平均。为了逐位置对齐，生成端的特征网格大小设得和 SigLIP 的网格一致。SigLIP 一侧做了 stop-gradient，正则只更新 LLM 前 6 层和 MLP，不会把理解编码器往生成方向拉（PDF p. 7）。

理解数据只用自回归损失，生成数据用 $\mathcal{L}_{RF}+\mathcal{L}_{REPA}$，论文没有给出两项的权重。

**表示对齐在做什么（读者推断）。** 这个想法来自 REPA（文献 [99]）：扩散 Transformer 的中间特征如果与一个预训练视觉编码器的特征对齐，训练会更快、生成更好。直觉是，去噪网络要从带噪输入里"认出这是什么"，早期层若被引导去提取语义，后面的层就能专注于补细节。JanusFlow 的特别之处在于对齐目标正好是模型自己的理解编码器——作者说这是"解耦设计使之成为可能"：如果像 Transfusion 那样共用一个 VAE 编码器，就没有现成的语义教师可对齐。

### 3.3 三阶段训练

![Figure 3：三阶段训练与冻结设置](./assets/P14/figure-03-training-stages.webp)

*图源：论文 Figure 3，PDF p. 6；裁切了图及图注。*

火焰表示训练，雪花表示冻结。阶段一只训随机初始化的部分（理解端的线性层、生成编码器和解码器），LLM 和文本头冻结，目的是让新模块先与 LLM 对上。阶段二是统一预训练，LLM 和文本头解冻，SigLIP 仍冻结。阶段三是监督微调，SigLIP 也解冻。VAE 编码器在三个阶段都冻结（PDF p. 5–6）。

阶段二的数据比例有一个前后变化：前 10k 步按理解:生成:文本 = 30:50:20，作者说是为了先建立理解能力；之后改成 14:80:6，大幅提高生成比例，因为扩散类模型需要更多数据才能收敛（PDF p. 6）。注意 P13 Janus 的比例写法是"理解:文本:生成"，与本文顺序不同。

## 4. 实验设计与评测协议

| 项目 | 设置 |
|---|---|
| 规模与分辨率 | 增强版 DeepSeek-LLM 1.3B；图像 384×384；每个模型约 1,600 个 A100 GPU-日 |
| 阶段一 | 学习率 1e-4，warm-up 2,000 步，10k 步，batch 512，理解:生成:文本 = 50:50:0 |
| 阶段二 | 学习率 1e-4，380k 步，batch 512，前 10k 步 30:50:20、之后 14:80:6 |
| 阶段三 | 学习率 2e-5，warm-up 1,000 步，26k 步，batch 256，21:70:9 |
| 优化 | AdamW（0.9, 0.95），常数学习率，weight decay 0，梯度裁剪 1.0；EMA 0.99；HAI-LLM 框架，序列打包到 4,096 |
| 数据 | 沿用 Janus：理解数据同 Janus；生成数据为开源数据 + 200 万内部图像，全部重新机器标注，[16, 79] 按宽高比与美学分过滤到约 20%，25% 只保留单句描述；阶段三文本数据来自 LLaVA-OneVision |
| 生成评测 | GenEval、DPG-Bench、MJHQ FID-30k（GigaGAN 实现，$w=2$、30 步） |
| 理解评测 | POPE、MME、MMBench、SEED、VQAv2、GQA、MMMU、MM-Vet |

*表源：论文 §4.1–4.2、Table 1，PDF p. 7–9；表格由读者整理。*

**为什么这样设计。** 论证结构与 Janus 相同：先在生成和理解两类基准上与已有模型比较（Table 2–5），再用六组消融拆开三个设计选择（表示对齐、解耦编码、联合训练）。与 Janus 相比，最大的配方变化是生成数据比例大幅提高（阶段二 80%，Janus 是 50%）和训练步数加倍（阶段二 380k，Janus 180k），这与 rectified flow 比 VQ 自回归需要更多训练的说法一致（PDF p. 6）。

需要注意的口径：主表全部是单次运行；Table 6 的消融在 256 分辨率、50k 步上做，FID 是 10k 张图、$w=7.5$，与主结果的 384 分辨率、30k 张图、$w=2$ 都不同，两者的 FID 数值不能直接比较。

## 5. 主要发现

| # | 发现 | 证据 | 强度 |
|---|---|---|---|
| 1 | GenEval 0.63、DPG 80.09，与 Janus 和同期扩散模型相当 | Table 2–3 | 中：单次、对 Janus 仅 +0.02 |
| 2 | MJHQ FID 9.51，1.3B 统一模型中最低，但不如 7B 的 VILA-U | Table 4 | 中 |
| 3 | 理解比 Janus 高，MMB +5.5、SEED +6.8；但 MMMU、MM-Vet 下降，且基座换了 | Table 5、脚注 1 | 弱：混杂 |
| 4 | 表示对齐：FID −2.2、CLIP +1.5，早期收敛更快 | Table 6 A/F、附录 Figure 4 | 中：单次，但全程一致 |
| 5 | 理解端用 SigLIP 比用 VAE 特征高 9–14 分；共用与分开 VAE 编码器差别不大 | Table 6 B/C/F | 强：差距大 |
| 6 | 256 分辨率在 GenEval、DPG 上反而好于 384 | 附录 Table 1–3 | 中：一组对照 |

### 5.1 生成：组合指令遵循与画质

![Table 2：GenEval 对比](./assets/P14/table-02-geneval.webp)

*图源：论文 Table 2，PDF p. 9；裁切了表及表注。*

GenEval 用检测器检查生成图是否满足提示里的组合要求，越高越好。JanusFlow 总分 0.63，高于 Janus（0.61）、SDXL（0.55）、Show-o（0.53），低于 DALL-E 3（0.67）。和 Janus 逐项比：计数 0.30→0.45、位置 0.46→0.53 改善明显，两个物体 0.68→0.59 下降，其余基本持平。P13 笔记里指出的 Janus 计数弱项在这里有改善，但两个物体变差，总分只多 0.02（PDF p. 9）。单次运行下，这个总分差距不足以说明 rectified flow 比 VQ 自回归在指令遵循上更强；子项此消彼长更像是两种生成方式各有偏差（读者推断）。

![Table 3：DPG-Bench 对比](./assets/P14/table-03-dpg.webp)

*图源：论文 Table 3，PDF p. 10；裁切了表及表注。*

DPG-Bench 用更长、更密的提示测语义对齐。JanusFlow 总分 80.09，高于 SDXL（74.65）和 Hunyuan-DiT（78.87），略低于 PixArt-Σ（80.54）和 Emu3-Gen（80.60）。这张表里没有 Janus，无法与前作直接比较。作者用"超过所有 1.3B 方法"概括，表中同尺寸的对照实际很少（PDF p. 10）。

![Table 4：MJHQ FID-30k 对比](./assets/P14/table-04-fid.webp)

*图源：论文 Table 4，PDF p. 10；裁切了表及表注。*

MJHQ FID 衡量生成图像与一个高美学参考集的分布距离，越低越好。JanusFlow 9.51，低于 Janus（10.10）、Show-o（15.18）、LWM（17.77）和 256 分辨率的 VILA-U（12.81），高于 384 分辨率的 7B VILA-U（7.69）。作者据此说"rectified flow 能比 Janus 这类自回归模型提升生成质量"（PDF p. 10）。这个结论方向成立，但 JanusFlow 与 Janus 之间不只是生成方法不同：生成数据比例、训练步数、基座版本、数据重新标注都变了，0.6 的 FID 差距无法单独归给 rectified flow。

### 5.2 CFG 与采样步数

![附录 Figure 1：CFG 系数与采样步数的影响](./assets/P14/appendix-figure-01-cfg-steps.webp)

*图源：论文附录 Figure 1，PDF p. 22；裁切了图及图注。*

左图固定 30 步、改变 CFG 系数 $w$：FID（越低越好）从 $w=1$ 的约 13.7 降到 $w\approx2$ 的约 9.5，之后回升，$w=9$ 时约 12.3；CLIP 相似度（越高越好）随 $w$ 单调上升，从约 24.0 到约 27.8。右图固定 $w=2$、改变步数：FID 从 22 步的 9.72 降到 40–45 步的 9.40 左右，50 步略回升；CLIP 几乎不变（PDF p. 22）。

这组曲线说明两件事。第一，FID 与 CLIP 对 $w$ 的偏好相反：$w$ 越大，图越贴提示，但分布越偏离真实图像；主结果选 $w=2$ 是在 FID 最优点上报告，而 Table 6 消融用的 $w=7.5$ 则偏向 CLIP。第二，30 步之后 FID 只再降约 0.1，说明 rectified flow 路径足够直，30 步已接近饱和——这对一个每步都要跑一次 LLM 的模型很重要。

### 5.3 理解：提升最大的两项恰是基座改进的两项

![Table 5：多模态理解基准对比](./assets/P14/table-05-understanding.webp)

*图源：论文 Table 5，PDF p. 11；裁切了表及表注。*

表分两块，上面是只做理解的模型，下面是统一模型，JanusFlow 在最后一行。与 Janus 逐项比：POPE 87.0→88.0、MMB 69.4→74.9、SEED 63.7→70.5、VQAv2 77.3→79.8、GQA 59.1→60.3，但 MME 1338.0→1333.1、MMMU 30.5→29.3、MM-Vet 34.3→30.9 下降（PDF p. 11）。

**这里的混杂需要单独说清楚。** 理解端的结构与 Janus 完全相同（SigLIP + 适配器），JanusFlow 在理解上没有新方法。变化的是：基座换成了在更多文本上训练的增强版，阶段二的理解数据比例从 Janus 的 20% 降到 14%，训练步数加倍。而作者在脚注 1 中自己写明，这个增强版基座"在 MMBench 和 SEED Bench 等选择题基准上表现更好"（PDF p. 8）——提升最大的两项（+5.5、+6.8）正是这两个基准。MMMU 和 MM-Vet 这两个更依赖知识和开放式回答的基准反而下降。因此，理解分数的提升最合理的解释是基座更换，而不是 rectified flow 或训练配方带来的协同；正文没有提这一混杂（读者推断，依据作者脚注）。

与只做理解的 7B LLaVA-v1.5 比，JanusFlow 在 POPE、MMB、SEED、VQAv2 上更高，在 MME、GQA、MMMU、MM-Vet 上更低；"超过 LLaVA-v1.5"仍只对部分基准成立。

### 5.4 消融：表示对齐、解耦编码与联合训练

![Table 6：消融实验](./assets/P14/table-06-ablation.webp)

*图源：论文 Table 6，PDF p. 12；裁切了表及表注。*

六组实验都在 256 分辨率上训 50k 步；只训理解（D）和只训生成（E）的步数按联合训练中两类数据的比例折算（13k + 37k = 50k）。消融的理解编码器是在 256 分辨率上预训练的 SigLIP-L/16（PDF p. 11–12）。

**A→F：表示对齐。** 去掉表示对齐（A），FID 19.84、CLIP 24.94；加上（F），17.61、26.40，FID 降 2.2、CLIP 升 1.5。理解分数也有小幅变化（POPE 82.40→84.73），但这不是正则的直接目标。

![附录 Figure 4：有无表示对齐的训练曲线](./assets/P14/appendix-figure-04-repa-curve.webp)

*图源：论文附录 Figure 4，PDF p. 24；裁切了图及图注。*

实线是 FID（越低越好），虚线是 CLIP。两组的差距从训练初期就存在：2k 步时无对齐约 100、有对齐约 79；10k 步左右约 49 对 41；最终约 19.8 对 17.6，与 Table 6 的 A、F 一致。CLIP 的差距（最终约 24.9 对 26.4）全程保持（PDF p. 24）。这条曲线比单个终点数字更有说服力：差距在整个训练中方向一致，早期最大，说明对齐的主要作用是加速收敛，到 50k 步时差距收窄但仍在。不过它仍是单次运行，而且只训到 50k 步，正式模型训练了 41 万步以上，更长训练下差距是否继续缩小，论文没有数据。图的纵轴标注为 "MJHQ FID-30k"，而 Table 6 写的是 FID-10k，两处口径不一致。

**B、C、F：理解端用什么编码器。** B 仿照 Transfusion，理解和生成共用 VAE + ConvNeXt 编码器；C 两边结构相同、各自独立训练；F 是理解用 SigLIP。结果：

- B 对 C：理解分数接近（POPE 78.13 对 75.30、VQAv2 53.94 对 55.41、GQA 44.04 对 44.44），生成也接近（FID 18.05 对 17.53）。单纯把编码器拆成两个、但都不是语义编码器，几乎没有帮助。
- C 对 F：理解端换成 SigLIP 后，POPE +9.4、VQAv2 +13.8、GQA +10.4，生成基本不变（FID 17.53 对 17.61）。

作者把 B、C、F 一起解读为"分开视觉编码器的优势"（PDF p. 11–12）。但从数字看，B→C（只分开）几乎没有收益，收益几乎全部来自 C→F（换成预训练语义编码器）。作者在同一段里也写了"C 和 F 的优异结果凸显了使用预训练语义视觉编码器的好处"。更准确的结论是：**理解端需要预训练的语义编码器；"解耦"的意义在于让理解端能用语义编码器、同时让生成端保留 VAE 潜空间**，而不是"两个编码器"本身带来收益（读者推断）。这与 P13 Janus 的 A→B→C 结论一致，那里同样是"有无语义"贡献了大部分差距。

**D、E、F：联合训练的代价。** 理解上，F 与只训理解的 D 基本持平（POPE 84.73 对 85.03、VQAv2 69.20 对 69.10、GQA 54.83 对 54.23）。生成上，F 的 FID 17.61 比只训生成的 E（16.69）差 0.92，CLIP 26.40 对 26.89 也略低。作者说联合训练"在可接受的范围内"保持了生成能力（PDF p. 12）。与 Janus 的 D/E/F（联合训练生成反而略好）不同，这里联合训练在生成上有一个小而一致的代价；但两者都是单次运行，差距不到 1 分。还要注意，D、E 的步数是按比例折算的，D 只训了 13k 步、E 只训了 37k 步，而 F 的 50k 步对两种任务都起作用，比较的是"同样总步数下分开训两个模型"与"一个模型联合训练"。

### 5.5 分辨率：低分辨率模型在语义类生成基准上更好

![附录 Table 1–3：256 与 384 分辨率对比](./assets/P14/appendix-table-01-03-256-vs-384.webp)

*图源：论文附录 Table 1–3，PDF p. 21；裁切了三张表及表注。*

附录给了一个同配方的 256 分辨率模型。理解上 384 全面更好（MMB 71.9→74.9、POPE 85.3→88.0），MJHQ FID 也更好（12.70→9.51）。但 GenEval 上 256 是 0.70、384 只有 0.63，差距主要在两个物体（0.73 对 0.59）、计数（0.54 对 0.45）、位置（0.63 对 0.53）和颜色绑定（0.53 对 0.42）；DPG 上 256 是 81.23、384 是 80.09（PDF p. 21）。

作者的解释是：低分辨率图像视觉复杂度更低，模型对它们的控制更好，因而语义操控更精确。这个解释没有验证。另一种可能是 GenEval 的检测器在低分辨率图上判定更宽松，或者 384 模型的训练不够充分（读者推断）。无论原因，这组结果说明：**"画质"（FID）和"指令遵循"（GenEval、DPG）在分辨率上存在取舍**；如果只看 GenEval，正式发布的 384 模型并不是这条配方下最好的。正文主表只报告了 384 的结果。

### 5.6 定性结果

论文 Figure 4 展示生成样例，Figure 5 比较 JanusFlow 与其他模型的理解回答，附录 Figure 2–3 有更多样例，其中一个是根据图表生成 Python 绘图代码（PDF p. 12–13、22–23）。这些是挑选的样例，不构成定量证据，本笔记没有嵌入。Figure 5 中把模型名拼作 "JaunsFlow"。

## 6. 贡献与创新

- **此前**：统一模型里的扩散生成要么外接扩散模型，要么在单个 Transformer 内改注意力掩码、共用 VAE 编码器（Transfusion、Show-o）；P13 Janus 用解耦编码改善了理解，但生成仍是 VQ 自回归。
- **本文**：
  1. 在不改 LLM 结构、只用因果注意力的前提下，把 rectified flow 接进自回归 LLM：VAE 潜空间 + 约 70M 的 ConvNeXt 编解码器 + 长跳连。
  2. 把 REPA 式表示对齐用到统一模型里，以模型自己的理解编码器为教师，对齐 LLM 第 6 层特征。
  3. 用消融说明，在扩散生成的统一模型里，理解端仍需要预训练语义编码器。
- **代价**：生成每张图要跑约 30 次 LLM 前向（每次只算图像部分加上下文），推理成本远高于一次前向；文中没有报告推理耗时。生成画质受限于 SDXL-VAE 和 384 分辨率；理解能力的提升主要来自基座而非方法。

## 7. 可信度评估

### 论证依赖的未检验假设

- **rectified flow 带来生成提升**：与 Janus 相比同时改了生成方法、数据比例、训练步数、标注和基座，没有"其他都相同、只换生成方法"的对照。
- **表示对齐的收益在长训练下保持**：消融只到 50k 步、256 分辨率，正式模型训练了 41 万多步、384 分辨率。
- **因果注意力足够**：作者只说初步实验中其他掩码无收益，没有给数据。

### 作者承认的局限

- 论文没有局限性章节。附录对 256 分辨率在 GenEval 上更好的现象给了一个解释，但没有把它作为局限讨论。

### 读者识别的局限

- **理解结果的基座混杂**：提升最大的 MMB、SEED 正是作者脚注说增强版基座更好的两项，MMMU、MM-Vet 下降；正文把理解提升放在主结果里报告，没有提这一点。
- **单次运行、无方差**：GenEval 对 Janus 的 +0.02、消融中 1 分以内的差距无法判断方向。
- **消融口径与主结果不同**：256 分辨率、50k 步、FID-10k、$w=7.5$；附录 Figure 4 的纵轴又写 FID-30k。
- **"分开编码器"的解读偏宽**：B→C 几乎无收益，收益来自换成语义编码器。
- **发布模型在 GenEval 上不是最优**：256 版本 0.70 高于 384 版本 0.63。
- **推理成本未报告**：多步去噪 × LLM 前向的耗时没有与 Janus 比较。
- **文字错误**：作者名 "Chenyue"、Figure 5 的 "JaunsFlow"、消融段的 "e efficacy"。

### 总体裁定

"rectified flow 可以不改结构地放进 LLM"是一个可复现的工程结论，生成指标与 Janus 相当或略好，证据中等。两条消融结论较扎实：表示对齐在整个训练过程中一致地改善生成（中），理解端需要语义编码器（强，差距 10 分以上）。理解分数的大幅提升应视为基座更换的结果，不能作为方法的贡献。值得注意的是，后继的 P18 Janus-Pro 回到了 VQ 自回归生成，而不是沿着 JanusFlow 的 rectified flow 路线扩展（需在 P18 核对作者是否给出理由）。

## 8. 可复用知识

### 可引用的观点

- 不修改 LLM 结构、只用因果注意力，加约 70M 参数的潜空间编解码器，就能让 1.3B LLM 做 rectified flow 生成，MJHQ FID 9.51（PDF p. 5、10）。
- 统一模型中，把 LLM 第 6 层对带噪潜变量的特征对齐到理解编码器（SigLIP）对干净图像的特征，256 分辨率 50k 步时 FID 19.84→17.61（PDF p. 12）。
- 统一模型的理解端，用 SigLIP 比用 VAE + ConvNeXt 编码器在 POPE、VQAv2、GQA 上高 9–14 分；共用与分开 VAE 编码器差别不大（PDF p. 12）。
- 同一配方下，256 分辨率模型的 GenEval（0.70）高于 384 分辨率（0.63），FID 则相反（12.70 对 9.51）（PDF p. 21）。

### 可复用的方法与工具

- **用 LLM 做回归型生成目标**：只要输出是逐位置的连续量，就可以在 LLM 上加一个轻量输出头、用 MSE 训练，不必改主干。
- **中间层特征对齐到冻结教师**：选一个浅层（这里是第 6 层），经小 MLP 投影后与冻结的预训练编码器特征算余弦相似度，教师侧 stop-gradient。对加速早期收敛最有效。
- **分阶段的数据比例**：统一预训练先用较高的理解比例建立能力（前 10k 步），再大幅提高需要更多数据才能收敛的任务（生成）的比例。
- **按比例折算的单任务对照**：联合训练与单任务训练比较时，把单任务的步数设为联合训练中该任务的数据占比 × 总步数，使"每种任务见过的数据量"相同。
- **混杂识别**：当结果提升正好落在"另一个改动已知会提升"的指标上，而其他指标下降时，应先怀疑那个改动。

## 10. 关键原文

> "rectified flow can be straightforwardly trained within the large language model framework, eliminating the need for complex architectural modifications" (PDF p. 1)

译：rectified flow 可以直接在大语言模型框架内训练，不需要复杂的结构修改。

> "we found that causal attention suffices, as our preliminary experiments showed no performance benefits from alternative masking schemes" (PDF p. 5)

译：我们发现因果注意力就够了，初步实验显示其他掩码方案没有带来性能收益。

> "This version, trained on an expanded text corpus compared to the one in Janus [93], has been demonstrated to possess better performance on multiple-choice benchmarks (e.g., MMBench [62] and SEED Bench [46])." (PDF p. 8)

译：这一版本相比 Janus 中使用的版本在更大的文本语料上训练，已被证明在选择题类基准（如 MMBench 和 SEED Bench）上表现更好。

> "the superior results in Exp. C and F highlight the benefits of leveraging pre-trained semantic visual encoders for multimodal understanding tasks" (PDF p. 12)

译：实验 C 和 F 的优异结果凸显了在多模态理解任务中使用预训练语义视觉编码器的好处。

## 11. 核验记录

- **阅读范围**：arXiv 2411.07975v1（2024-11-12），正文 §1–§5 和附录 A–C 都已阅读，附录中的定性样例只浏览了文字。
- **页码约定**：本 PDF 的印刷页码等于 PDF 页码，统一标注为 `PDF p. N`。§10 的四条引文都在抽取文本中逐字核对过。
- **数值读取**：Table 1–6 和附录 Table 1–3 的数值来自抽取文本，并与裁切图对照。附录 Figure 1 的 FID/CLIP 曲线值中，右图各步数的 FID 读自图中标注，左图和附录 Figure 4 的曲线值为读图估计。
- **读者计算与分析**：与 Janus 的逐项差值、理解提升与基座脚注的对应关系、B→C 与 C→F 的收益拆分、D/E 步数折算方式的含义、256 与 384 的取舍、30 步后 FID 的边际收益，均为读者根据论文得出。
- **口径**：数据比例按本文的"理解:生成:文本"顺序记录，与 Janus 的"理解:文本:生成"不同；Table 6 的 FID 为 10k 张、$w=7.5$，附录 Figure 4 纵轴写 30k。
- **未嵌入的图表**：Figure 1（雷达图与样例，结论已由主表覆盖）、Table 1（超参，已整理进 §4 表）、Figure 4–5 与附录 Figure 2–3（定性样例，见 5.6 节说明）。
