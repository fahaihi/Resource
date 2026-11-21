---
title: "DeepSeek-V2: A Strong, Economical, and Efficient Mixture-of-Experts Language Model"
type: report
order: 6
summary: "DeepSeek-V2's core contribution is MLA: low-rank latent vectors replace the full K/V cache, and a small shared RoPE key sidesteps RoPE breaking matrix absorption."
summaryZh: DeepSeek-V2 的核心贡献是 MLA：用低秩潜向量代替完整的 K/V 缓存，用一个共享的小 RoPE key 绕开"RoPE 破坏矩阵吸收"的问题…
date: 2026-10-18
lang: zh
tags:
  - 基座
  - 架构
paper:
  title: "DeepSeek-V2: A Strong, Economical, and Efficient Mixture-of-Experts Language Model"
  authors: DeepSeek-AI
  venue: arXiv 预印本（DeepSeek-AI 技术报告） · 2024
  url: https://arxiv.org/abs/2405.04434
---

> [!note] 系列位置 6 / 36
> 架构继承 P01 的 KV 约束与 P02 的 DeepSeekMoE、RL 继承 P04 的 GRPO；后继为 P08 Coder-V2、P15 VL2、P16 V3、P20 NSA

> [!abstract] 快速导读
> **问题**：P01 的 67B dense 模型训练贵，推理时 KV 缓存大，限制了 batch 和上下文长度。GQA、MQA 虽然能压 KV 缓存，但在作者的实验里明显掉点。
>
> **做法**：注意力换成 **MLA**（Multi-head Latent Attention）：把 key 和 value 联合压成一个 512 维的潜向量，推理时只缓存它，再加一个 64 维、所有头共享的 RoPE key（"解耦 RoPE"）。FFN 沿用 P02 的 DeepSeekMoE，并加上设备受限路由和三级负载均衡损失。模型共 236B 参数、每 token 激活 21B，在 8.1T token 上预训练，用 YaRN 扩到 128K，然后做 150 万条 SFT 和两阶段 GRPO。
>
> **结论**：相比 DeepSeek 67B，训练每万亿 token 的 GPU 小时减少 42.5%，部署时 KV 缓存减少 93.3%，最大生成吞吐提高到 5.76 倍。基座 MMLU 78.5，与 LLaMA3 70B（78.9）持平；Chat（RL）在 AlpacaEval 2.0 LC 上达到 38.9，在 AlignBench 上达到 7.91。附录消融显示 MLA 在两个规模上都略优于 MHA，KV 缓存只有后者的 14% 和 4%。
>
> **可信度提醒**：93.3% 和 5.76× 是"MLA + FP8 权重 + 6 bit KV 量化"的部署组合对比 67B 的结果，不是 MLA 单独的效果；按读者复算，MLA 本身在元素数上减少约 82%。"MLA 强于 MHA"只靠附录四个基准、每个规模一次运行，差距多在 1–2 分。三项负载均衡损失、两阶段 RL 都没有消融。基座代码分数（HumanEval 48.8）低于 Mixtral 8x22B。

> [!summary] 一句话结论
> DeepSeek-V2 的核心贡献是 MLA：用低秩潜向量代替完整的 K/V 缓存，用一个共享的小 RoPE key 绕开"RoPE 破坏矩阵吸收"的问题，使每层每 token 只需缓存 576 个元素（MHA 为 32768），而质量不降。它和 DeepSeekMoE 一起奠定了 V3、R1 直到 V4 的基础架构。

## 1. 研究背景与动机

**KV 缓存是推理的瓶颈。** 标准多头注意力（MHA）在生成时要为每个 token、每层缓存 $2n_hd_h$ 个元素。上下文越长、batch 越大，这部分显存占用越高，最终限制了最大 batch 和序列长度（PDF p. 6–7）。P01 的 67B 已经为此改用 GQA（8 个 KV 头），说明 KV 成本从第一篇起就是设计约束。

**现有压缩方案会掉点。** GQA 和 MQA 让多个 query 头共享 K/V，缓存成比例减少，但作者在附录 D.1 的 7B 对照中发现两者在困难基准上都明显不如 MHA（PDF p. 7、31）。所以问题变成：能否既减少缓存，又保持甚至超过 MHA 的质量。

**训练成本同样要降。** P02 的 DeepSeekMoE 已经在 16B 上验证"细粒度专家 + 共享专家"能用更少计算追平 dense 模型。V2 把它扩到 236B，同时要处理大规模专家并行带来的通信和负载问题（PDF p. 9–10）。

**在本专项中的位置。** V2 是第一份把 DeepSeek 的两项架构创新（MLA、DeepSeekMoE）合在一起的旗舰报告，RL 部分直接沿用 P04 的 GRPO。后续 P08 Coder-V2 从 V2 的中间 checkpoint 继续预训练，P15 VL2 用它做语言骨干，P16 V3 沿用 MLA 并放大。

## 2. 研究问题与核心主张

### 研究问题

1. 怎样设计注意力，让推理 KV 缓存降到 GQA 级别甚至更低，同时质量不低于 MHA？
2. RoPE 和低秩 KV 压缩为什么冲突，怎样兼容？
3. DeepSeekMoE 扩展到数百 B 参数、跨多设备专家并行时，怎样控制通信成本和负载均衡？
4. 这样的模型能否以更少的激活参数和训练成本，达到同期最强开源模型的水平？

### 核心主张

- **论文陈述**：MLA 通过低秩 key-value 联合压缩，大幅减少推理 KV 缓存，且性能优于 MHA（PDF p. 2、6、9）。
- **论文陈述**：解耦 RoPE 可以在保留位置编码的同时，保住推理时的矩阵吸收（PDF p. 8）。
- **论文陈述**：相比 DeepSeek 67B，V2 节省 42.5% 训练成本，KV 缓存减少 93.3%，最大生成吞吐提高到 5.76 倍（PDF p. 1、16）。
- **论文陈述**：只激活 21B 参数，V2 及其 Chat 版本仍在开源模型中处于第一梯队（PDF p. 1、15、19）。

## 3. 核心概念与方法机制

| 概念 | 含义 |
|---|---|
| MLA | 把 K、V 联合下投影成潜向量 $c^{KV}_t\in\mathbb{R}^{d_c}$，推理只缓存它；注意力计算时再上投影（或吸收进 Q/O 矩阵） |
| 矩阵吸收 | 利用矩阵乘法结合律，把 $W^{UK}$ 并入 query 投影、$W^{UV}$ 并入输出投影，推理时不必显式还原每个头的 K/V |
| 解耦 RoPE | 位置信息单独由一个 $d^R_h$ 维、所有头共享的 key $k^R_t$ 和每头的 $q^R_{t,i}$ 承载，与内容部分拼接 |
| DeepSeekMoE | 细粒度路由专家 + 常驻共享专家（来自 P02） |
| 设备受限路由 | 每个 token 的目标专家最多分布在 $M$ 台设备上，限制 all-to-all 通信 |
| 三级均衡损失 | 专家级、设备级、通信级三个辅助损失 |
| Token dropping | 按设备容量（容量因子 1.0）丢弃亲和度最低的 token |

整体结构见 Figure 2：每个 Transformer block 的注意力换成 MLA，FFN 换成 DeepSeekMoE；MLA 部分里带斜线的方块是推理时需要缓存的量。

![Figure 2：DeepSeek-V2 整体架构](./assets/P06/figure-02-architecture.webp)

*图源：论文 Figure 2，PDF p. 5；裁切了图及图注。*

从下往上看 MLA 部分：输入 $h_t$ 分两路，右路下投影成潜向量 $c^{KV}_t$（被缓存），再上投影出每头的内容 key $k^C_{t,i}$ 和 value $v^C_{t,i}$；中间另有一条 $h_t\to k^R_t$ 的支路，加 RoPE 后得到共享的位置 key（也被缓存）。左路是 query：先压成 $c^Q_t$，再分出内容部分 $q^C$ 和加 RoPE 的位置部分 $q^R$。两路各自拼接后进入多头注意力。上半部分的 DeepSeekMoE 与 P02 一致：绿色是共享专家（每个 token 都经过），蓝色是路由专家，由 Router 选 Top-$K_r$。

### 3.1 低秩 KV 联合压缩

Figure 3 把四种注意力放在一起比较：MHA 每个头都有独立的 K/V；GQA 让一组 query 头共享一对 K/V；MQA 所有头共享一对；MLA 则缓存一个压缩后的潜向量，每个头的 K/V 都从它投影出来。

![Figure 3：MHA、GQA、MQA 与 MLA](./assets/P06/figure-03-attention-variants.webp)

*图源：论文 Figure 3，PDF p. 7；裁切了图及图注。*

公式上（PDF p. 7，Eq. 9–11）：

$$c^{KV}_t=W^{DKV}h_t,\quad k^C_t=W^{UK}c^{KV}_t,\quad v^C_t=W^{UV}c^{KV}_t$$

其中 $d_c\ll d_hn_h$。关键在推理时：第 $i$ 个头的注意力分数 $q_{t,i}^\top k^C_{j,i}=(W^{UQ}_ic^Q_t)^\top W^{UK}_ic^{KV}_j=c^{Q\top}_t\,(W^{UQ\top}_iW^{UK}_i)\,c^{KV}_j$。中间的乘积可以预先合并成一个矩阵，于是 query 直接和缓存里的 $c^{KV}_j$ 做内积，不需要为每个历史 token 还原 512 维 → 16384 维的 K。value 一侧同理，$W^{UV}$ 合并进输出矩阵 $W^O$（PDF p. 7、31）。

query 也做了低秩压缩（$d'_c=1536$），但这和推理缓存无关，目的是减少训练时的激活显存（PDF p. 8）。

### 3.2 解耦 RoPE：为什么必须多一个 key

这是 MLA 里最不显然的一步。论文的论证（PDF p. 8）可以拆成三环：

1. **RoPE 是位置相关的矩阵。** 如果对内容 key 加 RoPE，即 $k=R_j W^{UK}c^{KV}_j$，那么分数变成 $c^{Q\top}_t W^{UQ\top}R_t^\top R_j W^{UK}c^{KV}_j$。
2. **吸收失败。** $R_t^\top R_j$ 依赖当前 token 和历史 token 的位置，夹在 $W^{UQ}$ 和 $W^{UK}$ 之间，而矩阵乘法不满足交换律，无法把它挪出去，也就无法预先合并 $W^{UQ\top}W^{UK}$。
3. **后果。** 推理时必须为所有前缀 token 重新计算带位置的 key，MLA 省下的计算全部还回去。

解决办法是把位置信息从内容通道里拿出来：每个头额外有一个 $d^R_h=64$ 维的 query $q^R_{t,i}=\mathrm{RoPE}(W^{QR}c^Q_t)$，所有头共享一个 64 维的 key $k^R_t=\mathrm{RoPE}(W^{KR}h_t)$。最终 $q_{t,i}=[q^C_{t,i};q^R_{t,i}]$，$k_{t,i}=[k^C_{t,i};k^R_t]$，缩放因子改为 $\sqrt{d_h+d^R_h}$。内容部分照常吸收，位置部分是一个所有头共享、很小的 key，直接缓存即可（PDF p. 8、31，Eq. 37–47）。这本质上是"在 MLA 的内容通道之外，再挂一个 MQA 式的小位置通道"（读者概括）。

### 3.3 缓存量对比与最小算例

Table 1 给出每 token 的缓存元素数：

![Table 1：各注意力机制的 KV 缓存](./assets/P06/table-01-kv-cache.webp)

*图源：论文 Table 1，PDF p. 9；裁切了表及表注。*

MLA 缓存 $(d_c+d^R_h)l$。V2 取 $d_c=4d_h$、$d^R_h=d_h/2$，所以每层是 $4.5d_h$，相当于只有 2.25 组的 GQA，而作者称能力强于 MHA（PDF p. 9）。

**最小算例：93.3% 是怎么来的。** 以下数字由读者按论文超参数复算。

| 模型 | 每层每 token 缓存元素 | 层数 | 每 token 总元素 | 存储精度 | 每 token 字节 |
|---|---|---|---|---|---|
| V2 如果用 MHA | $2\times128\times128=32768$ | 60 | 1,966,080 | BF16 | 约 3.9 MB |
| DeepSeek 67B（GQA，8 组） | $2\times8\times128=2048$ | 95 | 194,560 | BF16 | 约 389 KB |
| V2（MLA） | $512+64=576$ | 60 | 34,560 | BF16 | 约 69 KB |
| V2（MLA + 6 bit 量化） | 576 | 60 | 34,560 | 平均 6 bit | 约 26 KB |

67B 的配置（95 层、64 头、8 个 KV 头、头维 128）取自 P01；V2 的配置见 PDF p. 12。按这张表：$1-25.9/389.1\approx93.3\%$，与论文数字完全吻合；Figure 1(b) 中 67B 的柱子也正好在约 390 KB/token。如果只换注意力、不做量化，MLA 相对 67B 的减少是 $1-34560/194560\approx82\%$。也就是说，**93.3% 里有一部分来自 16 bit → 6 bit 的量化**。论文在 p. 16 交代了 FP8 和 KV 量化，但摘要和 Figure 1 只给出合并后的数字。

附录 Table 9 的 KV 元素数也能对上：大 MoE + MLA 是 34.6K（$=576\times60$），小 MoE + MLA 是 15.6K（V2-Lite 的 27 层 $\times576=15552$）。

### 3.4 DeepSeekMoE 与通信控制

FFN 输出为 $h'_t=u_t+\sum_i\mathrm{FFN}^{(s)}_i(u_t)+\sum_i g_{i,t}\mathrm{FFN}^{(r)}_i(u_t)$，亲和度 $s_{i,t}=\mathrm{Softmax}_i(u_t^\top e_i)$，取 Top-$K_r$ 作为门控（PDF p. 9，Eq. 20–22）。V2 的配置是：除第一层外所有 FFN 都是 MoE；每层 2 个共享专家、160 个路由专家，每个专家中间维度 1536，每个 token 激活 6 个路由专家（PDF p. 12）。

专家并行时，通信量正比于一个 token 的目标专家跨了几台设备。专家切得越细、激活越多，这个数就越大。因此加了**设备受限路由**：先按每台设备上的最高亲和度选出 $M$ 台设备，再在这些设备的专家里取 Top-K。作者称 $M\ge3$ 时效果与不受限路由大致相当（PDF p. 9–10）。V2 设 $D=8$ 个设备组、$M=3$。

负载均衡用三个辅助损失（PDF p. 10–11）：

| 损失 | 作用 | 系数 |
|---|---|---|
| 专家级 $\mathcal{L}_{ExpBal}$ | 防止路由坍塌（少数专家被反复选中、其余训练不足） | $\alpha_1=0.003$ |
| 设备级 $\mathcal{L}_{DevBal}$ | 让各设备的计算量均衡 | $\alpha_2=0.05$ |
| 通信级 $\mathcal{L}_{CommBal}$ | 设备受限路由只约束发送端；此项让每台设备接收约 $MT$ 个隐状态 | $\alpha_3=0.02$ |

专家级系数被刻意设得很小，设备级更大，意思是"允许专家之间不完全均衡，但设备之间要均衡"（读者解读，与 P02 的思路一致）。此外还有设备级 token dropping：按容量因子 1.0 计算每台设备的预算，超出时丢弃亲和度最低的 token；但保证约 10% 的训练序列从不丢 token，以便推理时可以按需选择不丢，保持训练与推理一致。评测时不丢 token（PDF p. 11）。

### 3.5 长上下文扩展

预训练用 4K 序列，之后用 YaRN 扩展。**YaRN 只作用在解耦的共享 key $k^R_t$ 上**，因为只有它携带 RoPE（PDF p. 13）。设置为 $s=40$、$\alpha=1$、$\beta=32$，目标 160K。由于注意力结构不同，作者调整了长度缩放因子：$\sqrt t=0.0707\ln s+1$。之后只在 32K 序列长度上训练 1000 步（batch 576），NIAH 测试在 128K 内基本全绿：

![Figure 4：128K 大海捞针测试](./assets/P06/figure-04-niah.webp)

*图源：论文 Figure 4，PDF p. 13；裁切了图及图注。*

横轴是上下文长度（1K 到 128K），纵轴是"针"在文档中的深度百分比，颜色是得分（绿色 10 分为满分）。全图只有 35K 附近两格和 104K 附近一格未达满分，失败集中在中短长度，而不是最长端。NIAH 只测检索，不代表长上下文推理能力；论文也没有给出其他长上下文基准。

## 4. 实验设计与评测协议

| 项目 | 设置 |
|---|---|
| 预训练数据 | 8.1T token；沿用 67B 的管线，但修复误删、增加中文（中文比英文多约 12%）、改进质量过滤；过滤有争议内容（附录 E）（PDF p. 11–12） |
| 分词器 | BBPE，词表 100K |
| 模型 | 60 层，hidden 5120；$n_h=128$，$d_h=128$，$d_c=512$，$d'_c=1536$，$d^R_h=64$；潜向量后加 RMSNorm |
| 优化 | AdamW（0.9, 0.95），wd 0.1；2K 步 warmup，约 60% 和 90% token 处各乘 0.316；峰值 lr 2.4e-4；batch 在前 225B token 内从 2304 增到 9216；序列 4K（PDF p. 12） |
| 并行 | HAI-LLM：16 路 zero-bubble 流水线、8 路专家并行、ZeRO-1 数据并行，无张量并行；H800 集群（PDF p. 12–13） |
| 基座评测 | 内部框架，所有模型同一设置；多选类用 PPL，其余生成式；Pile 用 BPB（PDF p. 14） |
| SFT | 150 万条（120 万有用性、30 万安全），2 epoch，lr 5e-6（PDF p. 16） |
| RL | GRPO；先推理对齐，再人类偏好对齐（PDF p. 17） |
| 小模型 | DeepSeek-V2-Lite：15.7B 总参数、2.4B 激活，5.7T token（附录 B） |

*表源：论文 §3.1、§3.2、§4.1、附录 B，PDF p. 11–17、29；表格由读者整理。*

**为什么这样设计。** 不用张量并行是因为激活参数少，16 路流水线加 8 路专家并行就能放下，避免了张量并行的大量通信；共享专家的计算与专家并行的 all-to-all 通信重叠（PDF p. 12–13）。峰值学习率 2.4e-4 低于 67B 的 3.2e-4，batch 却大得多，方向上与 P01 的超参数幂律一致（大算力 → 大 batch、低 lr），但论文没说是否直接用了那组公式。YaRN 只加在 $k^R$ 上是 MLA 结构的直接推论：内容通道本来就不带位置信息。

## 5. 主要发现

| # | 发现 | 证据 | 强度 |
|---|---|---|---|
| 1 | 训练成本 −42.5%，部署 KV −93.3%，生成吞吐 5.76× | Figure 1(b)、§3.2.3 | 中：成本数字明确；KV 与吞吐混入了 FP8 和 6 bit 量化 |
| 2 | MHA > GQA > MQA；MLA 在两个规模上都略优于 MHA，KV 只有 14% / 4% | Table 8、9 | 中：变量控制清楚，但只有四个基准、单次运行 |
| 3 | 21B 激活的基座与 LLaMA3 70B、Mixtral 8x22B 互有胜负，中文明显领先 | Table 2 | 中：同一内部框架；代码低于 Mixtral |
| 4 | RL 提升代码和数学，带来开放式对话的大幅提升，但 BBH 等下降（对齐税） | Table 3、4、5，§4.4 | 中：SFT 与 RL 可直接对比 |
| 5 | SFT 少于 1 万条时 IFEval 明显下降；在线 RL 明显优于离线 | §4.4 | 弱：只有文字，无数据 |
| 6 | V2-Lite（2.4B 激活）大幅超过 DeepSeek 7B 和 DeepSeekMoE 16B | Table 6、7 | 弱–中：训练 token 5.7T 对 2T，不是同条件对比 |

### 5.1 效率：哪部分来自 MLA，哪部分来自部署优化

![Figure 1：V2 的激活参数–MMLU 位置与效率对比](./assets/P06/figure-01-cost-efficiency.webp)

*图源：论文 Figure 1，PDF p. 1；裁切了两个子图及图注。*

左图横轴是激活参数（B），纵轴是 MMLU。V2（红星）在约 21B 激活处达到约 78.5，位于所有模型族连线的左上方，即"同样激活参数下 MMLU 最高"。右图三组柱子对比 67B（灰）和 V2（蓝）。

三个数字的来源不同，要分开看：

- **训练成本 −42.5%**：H800 上每万亿 token，67B 需 300.6K GPU 小时，V2 需 172.8K（PDF p. 16）。这是实测的训练吞吐差异，主要来自 MoE 激活参数少，与 MLA 关系不大。
- **KV 缓存 −93.3%**：p. 16 写明部署时权重转为 FP8，KV 缓存每个元素平均量化到 6 bit。按 §3.3 的复算，只算元素数是 −82%，再叠加 16 → 6 bit 才到 −93.3%。所以 MLA 的结构贡献约为 5.6 倍压缩，量化贡献约 2.7 倍。
- **吞吐 5.76×**：在单台 8×H800 上用 67B 线上服务的 prompt/生成长度分布测得，V2 生成吞吐超过 50K token/s，prompt 吞吐超过 100K token/s（PDF p. 16）。KV 变小让 batch 更大是主要来源，但 FP8 权重和更少激活参数同样计入。论文没有给出拆解，也没说明 67B 一侧用了什么精度和推理引擎。

**判断**：这组数字证明的是"V2 部署方案比 67B 部署方案便宜得多"，而不是"MLA 让 KV 减少 93.3%"。后一说法在二手资料中很常见，应当更正为"MLA 在元素数上比 67B 的 GQA 少约 82%，比同配置 MHA 少约 98%"。

### 5.2 注意力消融：MLA 为什么能比 MHA 好

附录 D 的两张表是"MLA 不掉点"这一核心主张的唯一直接证据：

![Table 8 与 Table 9：注意力机制消融](./assets/P06/table-08-09-attention-ablation.webp)

*图源：论文 Table 8、Table 9，PDF p. 32；裁切了两张表及表注。*

**Table 8（7B dense，1.33T token）**：三个模型通过调整层数把参数对齐到约 7B。MHA 在四个基准上全面领先：MMLU 45.2 对 GQA 41.2、MQA 37.9；C-Eval 差距最大（42.9 对 37.7、30.0）（PDF p. 31–32）。这说明 KV 头数减少会实打实地损害质量，也解释了作者为什么不满足于 GQA。

**Table 9（MoE，两个规模）**：小规模约 16B 总参数、1.33T token；大规模约 250B 总参数、**只训练了 420B token**。MLA 的 KV 缓存分别只有 MHA 的 14%（15.6K 对 110.6K）和 4%（34.6K 对 860.2K）。质量上，大规模 MLA 四项全胜，BBH 领先最多（50.7 对 46.6）；小规模 MLA 三胜一负（C-Eval 50.9 对 51.6）。值得注意的是，MLA 一侧的激活参数反而更少（21.5B 对 25.0B）。

**论文没有解释 MLA 为什么能超过 MHA。** 作者只陈述结果。读者可以提出两个假说，但都未经检验：一是低秩瓶颈起到正则化作用；二是解耦 RoPE 让内容匹配和位置匹配分开学习，减少了二者的干扰。也要考虑不利于这一结论的因素：大规模对照只训了 420B token（不到正式训练的 6%），每个设置只跑一次，差距多在 1–2 分，没有长上下文或代码基准，也没有与"同等 KV 预算的 GQA"直接对比。所以更稳妥的结论是：**在这些设置下，MLA 以远小于 MHA 的缓存达到了不低于 MHA 的质量**；"强于 MHA"的证据偏弱。

### 5.3 基座模型：激活参数少，但代码不是强项

![Table 2：基座模型对比](./assets/P06/table-02-base-results.webp)

*图源：论文 Table 2，PDF p. 15；裁切了表及表注。*

所有模型都在内部框架下用同一设置评测。和 LLaMA3 70B 相比，V2 的 MMLU 几乎持平（78.5 对 78.9），数学 MATH 略高（43.6 对 42.2），中文大幅领先（C-Eval 81.7 对 67.5）；但英文常识类（HellaSwag 84.2 对 87.9）和代码类落后。作者把英文差距归因于 V2 的英文训练 token 不到 LLaMA3 的四分之一（PDF p. 15）。

**代码是本文需要单独看的弱项**：四项代码基准里 V2 只有 CRUXEval-I（52.8）排第一；HumanEval 48.8 明显低于 Mixtral 8x22B（53.1），MBPP 66.6 低于 LLaMA3 70B（68.6），CRUXEval-O 49.8 低于两者（52.8、54.3）。这是 P08 Coder-V2 要在 V2 上继续预训练 6T 代码数据的直接动机（读者推断）。此外，V2 预训练中没有混入 SFT 数据（PDF p. 16），这与部分同期工作不同，基座分数没有因此被抬高。

### 5.4 对齐：两阶段 GRPO 与对齐税

RL 用 P04 的 GRPO（Eq. 32–34）：对每个问题采样一组回答，以组内奖励的均值和标准差做归一化作为优势，不需要价值模型（PDF p. 17）。

**两阶段策略的动机**：作者在初步实验中观察到，代码和数学推理数据上的 RL "能在更长的训练步数里持续提升"，与通用数据的行为不同。于是先做推理对齐，用 $RM_{reasoning}$ 打分；再做人类偏好对齐，奖励为 $c_1RM_{helpful}+c_2RM_{safety}+c_3RM_{rule}$。代码偏好数据来自编译器反馈，数学偏好数据来自标准答案；奖励模型从 Chat（SFT）初始化，用 point-wise 或 pair-wise 损失训练（PDF p. 17）。注意：这里**代码和数学用的仍是训练出来的奖励模型**，编译器和标准答案只用来造奖励模型的训练标签，而不是直接作为 RL 奖励——这与 P04 一致，和后来 R1 的规则奖励不同。

![Table 3 与 Table 4：Chat 模型对比](./assets/P06/table-03-04-chat-results.webp)

*图源：论文 Table 3、Table 4，PDF p. 19；裁切了两张表及表注。*

SFT → RL 的变化可以直接从 Table 3 读出（同一模型、同一评测）：

| 方向 | 基准 | SFT | RL |
|---|---|---|---|
| 上升 | HumanEval | 76.8 | **81.1** |
| 上升 | LiveCodeBench | 28.7 | **32.5** |
| 上升 | MATH | 52.7 | **53.9** |
| 上升 | AlpacaEval 2.0 LC | 30.0 | **38.9** |
| 下降 | BBH | 81.3 | 79.7 |
| 下降 | C-Eval | 80.9 | 78.0 |
| 下降 | CMMLU | 82.4 | 81.6 |

*表源：论文 Table 3、Table 4，PDF p. 19；表格由读者摘取。*

代码提升最明显（HumanEval +4.3，LiveCodeBench +3.8），开放式对话提升最大（AlpacaEval +8.9）；而知识和推理类多选基准下降，这就是作者说的"对齐税"（PDF p. 20）。作者称在 RL 阶段通过数据处理和训练策略改进，把它控制在"可容忍"的范围，但没有给出具体做法，也没有给出两阶段 RL 各自的贡献——推理对齐和偏好对齐之后各是多少分，论文没有报告。

和其他模型比，V2 Chat（RL）的 LiveCodeBench（32.5）高于 LLaMA3 70B Instruct（30.5），IFEval（63.8）则明显低于它（79.7）。Table 3 的注释承认，LLaMA3 等模型在 few-shot 设置下可能不遵守格式，导致内部框架低估了它们的某些分数。AlignBench（Table 5）上 V2 Chat（RL）总分 7.91，仅次于 GPT-4-1106（8.01），但这一评测由 GPT-4-0613 打分（PDF p. 19–20）。

### 5.5 讨论中的三条经验

这三条都只有文字陈述，没有表格或曲线（PDF p. 20–21）：

- **SFT 数据量**：一些工作认为不到 1 万条 SFT 就够了；作者发现少于 1 万条时 IFEval 明显下降，并认为模型需要一定数据量才能习得特定技能，这个量随模型变大而减少，但不会消失。
- **对齐税**：见 5.4。作者把"不损害通用能力的偏好对齐"列为未来方向。
- **在线 vs 离线 RL**：偏好对齐中在线方法明显优于离线方法，因此投入大量精力构建在线 RL 框架；作者也说结论可能随场景变化，详细对比留待以后。配套的工程优化是：训练和推理用不同并行策略的 hybrid engine、用 vLLM 大 batch 做推理、精心设计模型在 CPU 和 GPU 之间的 offload 调度（PDF p. 18）。

### 5.6 V2-Lite：小规模版本

V2-Lite 有 27 层、hidden 2048、16 个头；KV 压缩维度同为 512，但不压缩 query；每层 2 个共享 + 64 个路由专家，激活 6 个；总参数 15.7B，激活 2.4B。它从头在同一语料上训练 5.7T token，只用很小的专家级均衡损失（$\alpha_1=0.001$），因为所有专家都放在同一设备上（PDF p. 29–30）。Table 6 中它的 MMLU 58.3、GSM8K 41.1，远高于 DeepSeekMoE 16B（45.0、18.8）。但两者训练 token 是 5.7T 对 2T，语料也换了，这个差距不能归因于 MLA；真正控制变量的对比是 Table 9 的小 MoE 一组。

## 6. 贡献与创新

- **此前**：降低 KV 缓存的主流办法是减少 KV 头数（GQA、MQA），用质量换显存；MoE 已经在 16B 规模上验证（P02），但未在数百 B 规模和专家并行下处理通信问题。
- **本文**：
  1. **MLA**：低秩 KV 联合压缩 + 矩阵吸收，每层每 token 缓存 $d_c+d^R_h$；
  2. **解耦 RoPE**：指出 RoPE 与矩阵吸收的冲突，并用一个共享的小 RoPE key 解决它，这也使后续长上下文扩展只需作用在 $k^R$ 上；
  3. 把 DeepSeekMoE 扩到 236B，并配套设备受限路由、三级均衡损失和 token dropping；
  4. 一套从预训练、128K 扩展到 SFT、两阶段 GRPO 的完整流程，以及对齐税、在线 RL、SFT 数据量等经验；
  5. 开源 V2 与 V2-Lite 权重。
- **代价**：MLA 的推理需要专门的 kernel（论文基于改进版 FlashAttention-2，后来开源为 FlashMLA）；解耦 RoPE 让每个头多出 64 维，注意力计算量增加；三级辅助损失有三个需要调的系数，到 P12 被无辅助损失方案替代。

## 7. 可信度评估

### 论证依赖的未检验假设

- 附录 D 中 420B token 训练的大规模 MLA/MHA 对照可以代表 8.1T token 正式训练下的相对优劣。
- 两阶段 RL（先推理、后偏好）优于混合训练或单阶段训练。动机来自"推理能力能持续提升"的观察，没有对照实验。
- 内部评测框架对所有模型公平。Table 3 的注释已承认可能低估某些模型。

### 作者承认的局限

- 缺乏预训练之后的知识更新，可能产生不真实的信息（幻觉）（PDF p. 21）。
- 主要支持中英文，其他语言能力有限（PDF p. 21）。
- RL 存在对齐税，影响 BBH 等标准基准（PDF p. 20）。
- 由于数据去偏，在与特定地区文化相关的测试集上表现略差，如 MMLU Humanity-Moral（附录 E，PDF p. 32）。
- 在线/离线 RL 的结论可能因场景而异（PDF p. 21）。

### 读者识别的局限

- 摘要中的 93.3% 和 5.76× 合并了 MLA、FP8 和 6 bit KV 量化，且对比对象 67B 本身就用了 GQA；论文没有给出拆解。
- MLA 优于 MHA 的证据只有四个多选/推理基准、每个规模一次运行；没有与等 KV 预算的 GQA 对比，也没有长上下文基准下的对照。
- 三个负载均衡系数、设备受限路由的 $M$、token dropping 都没有给出消融数据（$M\ge3$ 只有一句文字）。
- SFT 数据量、在线 vs 离线 RL 的结论只有文字描述，没有数据。
- 推理与代码的奖励模型如何构造（编译器反馈怎样变成偏好对）只有一句话。
- 附录 E 用三名标注者与标准答案的一致性低来解释 Humanity-Moral 上的落后，但这只能说明该子集有争议，不能直接证明落后的原因是去偏。

### 总体裁定

MLA 的设计和推导是本文最可靠的部分：公式完整，KV 元素数可以从超参数精确复算，附录的消融至少说明它没有像 GQA/MQA 那样掉点。效率数字可信，但需要按 5.1 拆开理解。基座与 Chat 的对比在同一内部框架下进行，可以接受，但要注意格式问题对部分基线的影响。RL 部分是经验陈述多、受控实验少。

## 8. 可复用知识

### 可引用的观点

- 在作者的 7B dense 对照中，MHA 在困难基准上明显优于 GQA（8 组）和 MQA，MMLU 差 4–7 分（PDF p. 31–32）。
- RoPE 加在被低秩压缩的 key 上会破坏推理时的矩阵吸收，因为位置相关的旋转矩阵夹在两个投影之间（PDF p. 8）。
- 代码和数学推理数据上的 RL 能在更长的训练步数里持续提升，行为与通用数据不同（PDF p. 17）。
- 偏好对齐的 RL 会带来"对齐税"：开放式生成提升，部分标准基准下降（PDF p. 20）。

### 可复用的方法与工具

- **KV 缓存估算**：每 token 元素数 = 每层缓存维度 × 层数，乘以存储字节即得显存；用它可以复核任何"KV 减少 X%"的说法是否混入了量化。
- **解耦位置通道**：需要对 K 做压缩或共享时，把 RoPE 放在一个独立的小维度通道里，内容通道保持位置无关。
- **长上下文扩展只改位置通道**：YaRN 只作用在 $k^R$ 上，32K 训练 1000 步即可到 128K（NIAH）。
- **专家并行的通信控制**：设备受限路由（先选设备再选专家）+ 接收端均衡损失。
- **RL 工程**：训练/推理分别用不同并行策略、vLLM 大 batch 推理、CPU offload 调度。

## 10. 关键原文

> "However, RoPE is incompatible with low-rank KV compression." (PDF p. 8)

译：但 RoPE 与低秩 KV 压缩不兼容。

> "As a result, we must recompute the keys for all the prefix tokens during inference, which will significantly hinder the inference efficiency." (PDF p. 8)

译：结果是推理时必须为所有前缀 token 重新计算 key，这会严重降低推理效率。

> "we also perform KV cache quantization (Hooper et al., 2024; Zhao et al., 2023) for DeepSeek-V2 to further compress each element in its KV cache into 6 bits on average." (PDF p. 16)

译：我们还对 DeepSeek-V2 做了 KV 缓存量化，把缓存中的每个元素进一步压缩到平均 6 bit。

> "For example, the mathematical and coding abilities of our model can keep improving over a longer period of training steps." (PDF p. 17)

译：例如，模型的数学和代码能力可以在更长的训练步数里持续提升。

> "In our preference alignment experiments, we find that the online approach significantly outperforms the offline approach." (PDF p. 21)

译：在偏好对齐实验中，我们发现在线方法明显优于离线方法。

## 11. 核验记录

- **阅读范围**：arXiv 2405.04434v5（2024-06-19；v1 发布于 2024-05-07），共 52 页。完整阅读了正文 §1–§5 和附录 B–F；附录 A（贡献者名单）只浏览，附录 G 的评测格式（Table 12–37，PDF p. 33 之后）只浏览了结构。
- **页码约定**：本 PDF 的印刷页码等于 PDF 页码，统一标注为 `PDF p. N`。§10 的五条引文都在抽取文本中逐字核对过原句和页码。
- **数值读取**：Table 1、2、3、4、6、8、9 的数值来自抽取文本，已逐项核对；Table 5 只取了文中引用的几项。Figure 1(b) 中 67B 约 390 KB/token 是读图估计；Figure 4 的未满分格子位置是读图结果。
- **读者复算**：§3.3 的 KV 缓存表全部由读者计算，67B 的结构参数（95 层、64 头、8 个 KV 头、hidden 8192）取自 P01 Table 2；"MLA 单独减少约 82%""量化贡献约 2.7 倍"的拆解是读者推断，假设 67B 的 KV 以 16 bit 存储，论文没有给出这一拆解。§9 的 rollout 显存估算也是读者计算。
- **未覆盖**：附录 F 的 Figure 5（HumanEval–LiveCodeBench 散点）和 Table 11（SC-Math6）只读了文字，没有嵌入；Table 5（AlignBench）以文字代替。
