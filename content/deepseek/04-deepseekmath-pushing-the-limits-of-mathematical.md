---
title: "DeepSeekMath: Pushing the Limits of Mathematical Reasoning in Open Language Models"
type: report
order: 4
summary: "DeepSeekMath left two things to DeepSeek's later reasoning line: a pipeline that iteratively mines domain corpora from the web, and GRPO, which replaces the value model with within-group comparison."
summaryZh: DeepSeekMath 给 DeepSeek 后来的推理线留下了两样东西：一条从网页里迭代挖领域语料的数据管线，和 GRPO（用"同题多采样的组内比较"代替价值模型）。
date: 2026-10-18
lang: zh
tags:
  - 推理RL
paper:
  title: "DeepSeekMath: Pushing the Limits of Mathematical Reasoning in Open Language Models"
  authors: Zhihong Shao, Peiyi Wang, Qihao Zhu et al.
  venue: arXiv 预印本（DeepSeek-AI，合作单位：清华、北大） · 2024
  url: https://arxiv.org/abs/2402.03300
---

> [!note] 系列位置 4 / 36
> 承接 P03 Coder-v1.5，GRPO 是 R1 的源头

> [!abstract] 快速导读
> **问题**：2024 年初，开源模型在竞赛级数学（MATH）上远落后于 GPT-4 和 Gemini-Ultra，最好的开源 7B–70B 模型 MATH 只有三十多分。同时，PPO 需要一个与策略同样大的价值模型，在 LLM 上做 RL 的显存和计算成本很高。
>
> **做法**：三段式。(1) **数据**：用 fastText 分类器从 Common Crawl 里迭代召回数学网页，四轮后得到 120B token 的 DeepSeekMath Corpus。(2) **继续预训练 + SFT**：从 DeepSeek-Coder-Base-v1.5 7B（P03）出发训练 500B token，再用 776K 条 CoT / PoT / 工具调用数据做 SFT。(3) **GRPO**：去掉价值模型，对同一问题采样一组回答，用组内平均奖励做基线。
>
> **结论**：Base 7B 的 MATH 达到 36.2%，超过 Minerva 540B；RL 后的 7B 在不用工具、不投票的条件下 MATH 51.7%、GSM8K 88.2%。RL 只用了 GSM8K 和 MATH 的题目，但中文 CMATH、MGSM-zh 等域外基准也一起提高。作者还用统一框架比较了 SFT、RFT、DPO、PPO、GRPO，并发现 RL 提升的是 Maj@K 而不是 Pass@K。
>
> **可信度提醒**：所有实验都是单次运行。数据与代码的消融做在 1.3B 上；方法对比（Figure 5）也做在 1.3B 上，7B 只跑了 GRPO。GRPO 省显存是结构上的推论，论文没有给出实测的显存或速度对比。Table 5 与闭源模型的比较混用了不同的评测协议。

> [!summary] 一句话结论
> DeepSeekMath 给 DeepSeek 后来的推理线留下了两样东西：**一条从网页里迭代挖领域语料的数据管线**，和 **GRPO**（用"同题多采样的组内比较"代替价值模型）。论文自己最有价值的发现反而是两个"降温"结论：arXiv 论文对数学推理几乎没用；RL 让模型把正确答案排得更靠前（Maj@K 上升），却没有扩大它能解出的题目范围（Pass@K 基本不变）。后一点在 R1 之后成了"RL 是否真的教会新能力"争论的起点。

## 1. 研究背景与动机

**领域原来卡在哪里。** 数学推理是 LLM 最难的能力之一。闭源的 GPT-4、Gemini-Ultra 在 MATH 上已经超过 50%，但开源模型明显落后：Table 5 中，没有 RL 的最好开源 CoT 结果是 InternLM2-Math 20B 的 37.7%，Qwen 72B 只有 35.2%。Minerva 证明了"在数学网页上继续预训练"有效，但它的数据不公开，开源界可用的数学语料（OpenWebMath 13.6B、Proof-Pile-2 51.9B）规模小、以英文为主（PDF p. 2、p. 6、p. 12）。

**数据问题。** 公开的 Common Crawl 里其实有大量数学内容，问题是怎么在 40B 个 HTML 页面里把它们高质量地挑出来。过去的做法要么靠规则，要么直接用 arXiv 论文。作者想回答两件事：网页数据能挖出多少高质量数学语料，以及 arXiv 到底有没有用（PDF p. 3–5）。

**RL 的成本问题。** RL 已被证明能在 SFT 之后进一步提高数学能力（WizardMath、Math-Shepherd 都用 PPO）。但 PPO 需要额外训练一个与策略同等规模的价值模型，而且在 LLM 场景里，奖励模型通常只给最后一个 token 打分，要训练一个在每个 token 上都准确的价值函数并不容易（PDF p. 13）。

**本文的切入点。** 起点选的是 P03 的 DeepSeek-Coder-Base-v1.5 7B，因为作者发现"从代码模型出发比从通用模型出发更好"（PDF p. 2）。在这个基座上，作者先把数据做到 120B 的规模，再提出 GRPO 降低 RL 成本，最后用一个统一的梯度视角把 SFT、RFT、DPO、PPO、GRPO 放在一起比较，解释 RL 为什么有效。

## 2. 研究问题与核心主张

### 研究问题

1. 能否从 Common Crawl 中挖出比现有公开语料更大、更好的数学语料？代码预训练和 arXiv 论文对数学推理分别有什么作用？
2. 能否在不训练价值模型的情况下做有效的 RL，并在已经很强的 SFT 模型上继续提升？
3. SFT、RFT、DPO、PPO、GRPO 之间的本质差别在哪里？RL 的提升来自哪里？

### 核心主张

- **数据**：DeepSeekMath Corpus（120B token）在 1.3B 的受控对照中明显优于 MathPile、OpenWebMath、Proof-Pile-2，并且是多语言的（PDF p. 6–7）。
- **基座**：DeepSeekMath-Base 7B 在 MATH 上 36.2%，超过 77 倍大的 Minerva 540B（33.6%），说明参数量不是数学能力的唯一决定因素（PDF p. 3、p. 8）。
- **代码与 arXiv**：先训代码再训数学，对不用工具和用工具的数学推理都有帮助；arXiv 论文对所测的数学基准没有明显帮助（PDF p. 3、p. 15–18）。
- **GRPO**：去掉价值模型、用组内得分估计基线，显著减少训练资源；只用 GSM8K 和 MATH 的 SFT 题目做 RL，域内和域外基准都提高（PDF p. 2–3）。
- **统一视角**：各种方法都可以写成"数据源 × 奖励函数 × 梯度系数"的形式；在线采样优于离线，按奖励大小调整正负梯度优于只强化正确回答，过程监督优于结果监督（PDF p. 18–20）。

## 3. 核心概念与方法机制

| 概念 | 含义 | 在本文中的作用 |
|---|---|---|
| DeepSeekMath Corpus | 从 Common Crawl 迭代召回的 35.5M 个数学网页，共 120B token | 继续预训练的主数据（占 56%） |
| fastText 召回 | 以 OpenWebMath 为种子训练的二分类器，按分数排序取前若干 token | 数据管线的核心组件 |
| CoT / PoT / 工具集成推理 | 自然语言推理 / 写 Python 程序求解 / 两者交替 | SFT 数据的三种格式 |
| GRPO | 每题采样 $G$ 个回答，用组内归一化奖励做优势，不用价值模型 | 本文提出的 RL 算法 |
| 结果监督（OS） | 每个回答一个分数，所有 token 共享同一优势 | GRPO 的默认用法 |
| 过程监督（PS） | 每个推理步骤一个分数，token 的优势是其后各步归一化奖励之和 | GRPO 的细粒度变体 |
| 梯度系数（GC） | 统一框架中每个 token 的 $\nabla\log\pi$ 前的权重 | 用来比较各方法的本质差别 |
| Maj@K / Pass@K | K 次采样多数投票的正确率 / K 次中至少一次正确的比例 | 解释 RL 提升来源的诊断工具 |

### 数据管线：从种子到 120B

Figure 2 画出了数据管线的四步循环，是理解"数据从哪来"最直接的一张图。

![Figure 2：从 Common Crawl 迭代收集数学网页的管线](./assets/P04/figure-02-data-pipeline.webp)

从左上角开始顺时针读：(1) 用数学种子语料训练 fastText 分类器；(2) 用它从去重后的 Common Crawl（40B 个 HTML 页面）里召回数学网页；(3) 把 Common Crawl 按域名（相同 base URL）分组，若某个域名有超过 10% 的页面已被召回，就认定它是数学相关域名（例如 mathoverflow.net）；(4) 人工标注这些域名下的数学 URL 路径（例如 mathoverflow.net/questions），把其中尚未召回的页面加入种子语料，回到第 1 步重新训练分类器（PDF p. 4–5）。

*图源：论文 Figure 2，PDF p. 5；裁切了图及图注。*

几个关键设定：第一轮正负样本各 50 万（正例来自 OpenWebMath，负例是随机网页）；召回后按 fastText 分数排序，只保留前若干 token，保留多少是用 40B / 80B / 120B / 160B 四档预训练实验选出来的，第一轮保留 40B。第二步的"域名发现"是这个管线的关键：第一轮分类器的正例多样性不够，靠域名统计 + 人工标 URL 补上分类器漏掉的数学页面。四轮后得到 35.5M 个网页、120B token；第四轮时约 98% 的数据在第三轮已收集到，于是停止（PDF p. 5）。

去污染用的是 P03 的方法：任何与 GSM8K、MATH、CMATH、AGIEval 等基准有 10-gram 精确匹配的文本段都删除；不足 10-gram 但至少 3-gram 的基准文本做精确匹配（PDF p. 5）。作者特别说明这套管线也适用于代码等其他领域（PDF p. 4）。

### 继续预训练与 SFT

DeepSeekMath-Base 7B 从 DeepSeek-Coder-Base-v1.5 7B 初始化，训练 500B token，数据配比为：DeepSeekMath Corpus 56%、AlgebraicStack 4%、arXiv 10%、GitHub 代码 20%、中英文 Common Crawl 自然语言 10%。学习率峰值 4.2e-4，batch 10M token，其他沿用 P01 的多阶段学习率设定（PDF p. 8）。注意配比里仍保留了 10% arXiv，尽管 §5.1.2 的消融说它没用。

SFT 数据共 776K 条，覆盖英文（GSM8K、MATH 的工具集成解答，MathInstruct 子集，Lila-OOD）和中文（76 个子主题的 K-12 题目，CoT 与工具集成两种格式）。训练 500 步，batch 256，恒定学习率 5e-5，样本随机拼接到 4K（PDF p. 10）。

### GRPO：用组内比较代替价值模型

Figure 4 是全文最重要的一张图，它直接对比了 PPO 和 GRPO 需要的模型。

![Figure 4：PPO 与 GRPO 的对比](./assets/P04/figure-04-ppo-vs-grpo.webp)

上半部分是 PPO：策略模型对问题 $q$ 生成回答 $o$，奖励模型给出 $r$，参考模型提供逐 token 的 KL 惩罚并加到奖励里，**价值模型**给出每个 token 的价值 $v$，二者通过 GAE 算出优势 $A$。黄色表示需要训练的模型，蓝色表示冻结的模型，PPO 要同时训练策略和价值两个模型。下半部分是 GRPO：策略对同一个 $q$ 采样 $G$ 个回答 $o_1,\dots,o_G$，奖励模型分别打分 $r_1,\dots,r_G$，经过"Group Computation"直接得到每个回答的优势 $A_1,\dots,A_G$；KL 不再加到奖励里，而是直接作为损失项。价值模型整个消失了（PDF p. 13）。

*图源：论文 Figure 4，PDF p. 13；裁切了图及图注。*

**目标函数**（论文 Eq. 3，PDF p. 13）：

$$\mathcal{J}_{GRPO}(\theta)=\mathbb{E}\Big[\frac{1}{G}\sum_{i=1}^{G}\frac{1}{|o_i|}\sum_{t=1}^{|o_i|}\Big\{\min\big[\rho_{i,t}\hat A_{i,t},\ \mathrm{clip}(\rho_{i,t},1-\varepsilon,1+\varepsilon)\hat A_{i,t}\big]-\beta\,\mathbb{D}_{KL}[\pi_\theta\|\pi_{ref}]\Big\}\Big]$$

其中 $\rho_{i,t}=\pi_\theta(o_{i,t}\mid q,o_{i,<t})/\pi_{\theta_{old}}(o_{i,t}\mid q,o_{i,<t})$。与 PPO 相比有三处改动：

1. **基线来自组内**：优势只根据同一组回答的相对奖励计算。作者的理由是，奖励模型本来就是在"同一问题不同回答的比较"数据上训练的，组内相对比较与它的性质一致（PDF p. 13）。
2. **KL 移到损失里**：PPO 把逐 token 的 KL 惩罚加进奖励（Eq. 2），GRPO 直接把 KL 加到损失上，避免让优势的计算变复杂（PDF p. 13–14）。
3. **KL 估计器**：用 Schulman（2020）的无偏估计 $\frac{\pi_{ref}}{\pi_\theta}-\log\frac{\pi_{ref}}{\pi_\theta}-1$（Eq. 4），它恒为正（PDF p. 14）。

**结果监督与过程监督**（PDF p. 14）。OS：奖励模型给每个回答一个分数 $r_i$，减去组均值、除以组标准差得到 $\tilde r_i$，回答里所有 token 的优势都等于 $\tilde r_i$。PS：过程奖励模型给每个推理步骤打分，所有步骤的分数一起做均值方差归一化；token $t$ 的优势是它所在步骤及之后各步归一化奖励之和，即 $\hat A_{i,t}=\sum_{index(j)\ge t}\tilde r_i^{index(j)}$。

**迭代 GRPO**（Algorithm 1，PDF p. 14–15）。随着训练进行，旧奖励模型可能不足以监督当前策略。所以每一轮外循环：先把参考模型重置为当前策略；用策略的采样结果生成新的奖励模型训练数据，以包含 10% 历史数据的回放机制继续训练奖励模型；再用新奖励模型继续训练策略。

### 最小算例：一组 4 个回答的优势怎么算

为了看清 GRPO 的优势估计，用一个读者构造的简化例子（论文用的是连续分数的奖励模型，这里用 0/1 便于计算）。某题采样 $G=4$ 个回答，奖励为 $r=(1,0,0,1)$：

| 回答 | 奖励 $r_i$ | $r_i-\text{mean}$ | $\tilde r_i=(r_i-\text{mean})/\text{std}$ | OS 下每个 token 的优势 |
|---|---|---|---|---|
| $o_1$ | 1 | +0.5 | +1 | +1 |
| $o_2$ | 0 | −0.5 | −1 | −1 |
| $o_3$ | 0 | −0.5 | −1 | −1 |
| $o_4$ | 1 | +0.5 | +1 | +1 |

均值 0.5，标准差 0.5（总体标准差）。正确回答的每个 token 被推高，错误回答的每个 token 被压低。对比 Online RFT：它只拿 $o_1,o_4$ 做 SFT，系数都是 1，$o_2,o_3$ 完全不参与。这正是 §5.4 中 GRPO 胜过 Online RFT 的机制：**错误回答提供了负梯度**。

这个例子也暴露出两个论文没有讨论的边界（读者推断）：如果 4 个回答全对或全错，标准差为 0，这道题不提供任何学习信号；而 $\frac{1}{|o_i|}$ 的长度归一化意味着，同样是错误回答，越长的回答每个 token 受到的惩罚越小。这两点在后来的工作（如 DAPO、Dr. GRPO）中被专门讨论过，属于读者补充的背景，不是本文的内容。

## 4. 实验设计与评测协议

| 组 | 模型 | 数据 / 训练量 | 对比对象 | 用途 |
|---|---|---|---|---|
| 语料对比（§2.2） | DeepSeek-LLM 1.3B | 每个语料各 150B token | MathPile、OpenWebMath、Proof-Pile-2 | 验证语料质量 |
| Base 7B（§2.3） | 从 Coder-Base-v1.5 7B 继续训练 | 500B token | Minerva、Mistral、Llemma、CodeLlama | 基座能力 |
| Instruct 7B（§3） | DeepSeekMath-Base 7B | 776K 条 SFT | 开源与闭源对话模型 | SFT 效果 |
| RL 7B（§4.2） | DeepSeekMath-Instruct 7B | 约 144K 道 GSM8K / MATH 题 | Instruct 7B 与 Table 5 各模型 | GRPO 效果 |
| 代码消融（§5.1.1） | DeepSeek-LLM 1.3B | 400B 代码/通用 + 150B 数学 | 两阶段 vs 一阶段 | 代码对数学的作用 |
| arXiv 消融（§5.1.2） | 1.3B（150B）、Coder-v1.5 7B（40B） | MathPile、ArXiv-RedPajama | 不做数学训练 | arXiv 的作用 |
| 方法对比（§5.2） | DeepSeekMath-Instruct 1.3B | GSM8K / MATH 题 | RFT、Online RFT、GRPO+OS/PS | 统一框架实验 |

*表源：PDF p. 6、p. 8、p. 10、p. 15–20。*

**RL 的关键设置**（PDF p. 15）：奖励模型按 Math-Shepherd（Wang et al., 2023b）的方式构造训练集，从 DeepSeekMath-Base 7B 初始化，学习率 2e-5。策略学习率 1e-6，KL 系数 0.04，每题采样 64 个回答，最大长度 1024，batch 1024，每次探索后策略只更新一次（即 $\mu=1$，此时 $\pi_{\theta_{old}}=\pi_\theta$，clip 实际不起作用，读者推断）。

**为什么这样设计。** RL 只用 GSM8K 和 MATH 的 CoT 题目，是作者故意的：排除其他 SFT 题目，就能把其他基准当作"RL 阶段没见过数据"的域外测试（PDF p. 15）。数据和代码的消融放在 1.3B 上，是为了能负担多组 150B–550B token 的预训练对照。需要注意的是，这里的"奖励"是一个**训练出来的奖励模型**，它的训练标签来自规则判对（PDF p. 20），而不是 R1 那样直接用规则打分。

## 5. 主要发现

| # | 发现 | 证据 | 强度 |
|---|---|---|---|
| F1 | DeepSeekMath Corpus 明显优于现有数学语料，且中英文都提升 | Table 1、Figure 3，PDF p. 6–7 | 中强：1.3B 受控对照 |
| F2 | 7B 基座超过 Minerva 540B；SFT+RL 后 MATH 51.7% | Table 2、5，PDF p. 8、p. 12 | 中：与闭源模型协议不一 |
| F3 | 先代码后数学最好；混训缓解代码遗忘但伤害无工具数学 | Table 6–7，PDF p. 16–17 | 中：仅 1.3B |
| F4 | arXiv 论文对所测数学基准无明显帮助 | Table 8–9，PDF p. 17–18 | 中，作者自己列了限制 |
| F5 | 在线 > 离线；GRPO > Online RFT；PS > OS；迭代 RL 有效 | Figure 5–6，PDF p. 19–20 | 中弱：1.3B，单次运行 |
| F6 | RL 提升 Maj@K，不提升 Pass@K | Figure 7，PDF p. 21 | 中：单一温度 |

### 5.1 语料质量：大而且持续有效

Table 1 中，四个语料都在 DeepSeek-LLM 1.3B 上训练 150B token。DeepSeekMath Corpus 在 8 个基准上全部领先（PDF p. 6）：

| 语料 | 规模 | GSM8K | MATH | SAT | CMATH | Gaokao-MathQA |
|---|---|---|---|---|---|---|
| 不做数学训练 | — | 2.9 | 3.0 | 15.6 | 12.3 | 17.9 |
| MathPile | 8.9B | 2.7 | 3.3 | 12.5 | 1.2 | 2.8 |
| OpenWebMath | 13.6B | 11.5 | 8.9 | 31.3 | 16.8 | 14.2 |
| Proof-Pile-2 | 51.9B | 14.3 | 11.2 | 43.8 | 19.9 | 11.7 |
| DeepSeekMath Corpus | 120.2B | **23.8** | **13.6** | **56.3** | **41.5** | **23.6** |

*表源：论文 Table 1，PDF p. 6；节选，完整表还含 OCW、MMLU-STEM、Gaokao-MathCloze。*

两个细节值得注意。一是英文为主的语料在中文上反而有害：MathPile 让 CMATH 从 12.3 跌到 1.2，Gaokao-MathQA 从 17.9 跌到 2.8，而 DeepSeekMath Corpus 的 CMATH 达到 41.5。二是 MathPile（85% 以上来自 arXiv）几乎没有任何提升，这与 §5.4 的 arXiv 结论一致。

规模本身也是质量的一部分。Figure 3 给出了训练过程中的曲线。

![Figure 3：DeepSeek-LLM 1.3B 在不同数学语料上训练的基准曲线](./assets/P04/figure-03-corpus-curves.webp)

横轴是训练 token（0 到 150B），纵轴是各基准准确率。红线（DeepSeekMath Corpus）一路上升，其他语料的曲线较早进入平台：它们只有 8.9B–51.9B token，150B 的训练意味着重复多轮。作者还特别指出，在 50B token 处（Proof-Pile-2 恰好训练一个完整 epoch）红线已经高于 Proof-Pile-2，说明平均质量也更高，而不只是"量大"（PDF p. 6–7）。

*图源：论文 Figure 3，PDF p. 7；裁切了图及图注。*

### 5.2 7B 模型：基座、SFT 与 RL

**基座**（Table 2–4，PDF p. 8–9）。DeepSeekMath-Base 7B 在 GSM8K / MATH 上是 64.2% / 36.2%，Minerva 540B 是 58.8% / 33.6%，Llemma 34B 是 54.0% / 25.3%。工具辅助（PoT）下 GSM8K+Python 66.9%、MATH+Python 31.4%；miniF2F 形式化证明 valid / test 为 25.8% / 24.6%。通用能力上，与它的起点相比 MMLU 49.1 → 54.9、BBH 55.2 → 59.5，代码基本保住（HumanEval 43.2 → 40.9，MBPP 60.4 → 52.6）。Table 4 有一个细节：DeepSeekMath-Base 实际是从 Coder-v1.5 **学习率衰减之前**的 checkpoint 继续训练的，那个 checkpoint 的 HumanEval / MBPP 是 40.2 / 52.6，所以和它比代码几乎没有掉。

**SFT 与 RL**（Table 5，PDF p. 12）。下表只列 CoT（不用工具）的 Top1 结果：

| 模型 | GSM8K | MATH | MGSM-zh | CMATH |
|---|---|---|---|---|
| GPT-4 | 92.0 | 52.9 | — | 86.0 |
| Gemini Ultra | 94.4 | 53.2 | — | — |
| InternLM2-Math 20B | 82.6 | 37.7 | — | — |
| Math-Shepherd-Mistral 7B（PPO） | 84.1 | 33.0 | — | — |
| DeepSeekMath-Instruct 7B | 82.9 | 46.8 | 73.2 | 84.6 |
| DeepSeekMath-RL 7B | **88.2** | **51.7** | **79.6** | **88.8** |

*表源：论文 Table 5，PDF p. 12；节选 CoT 部分。*

RL 只用了 GSM8K 和 MATH 的题目，MGSM-zh（+6.4）和 CMATH（+4.2）这两个中文域外基准也提高了，工具集成推理下 MATH 也从 57.4 到 58.8（PDF p. 12、p. 15）。不过，域外提升的幅度并不比域内小多少，这说明 RL 学到的可能是比较通用的"答对的倾向"，而不是 GSM8K 或 MATH 特有的东西；结合 §5.6 的 Maj@K 分析，这也符合"让输出分布更稳"的解释（读者推断）。与闭源模型的比较要谨慎：GPT-4、Gemini 的分数来自各自的报告，提示和评测设置并不一致。

### 5.3 代码先行有助于数学，但混训有代价

这组实验回答 P03 留下的问题："代码训练是否提升推理"。作者在 DeepSeek-LLM 1.3B 上比较了两阶段和一阶段的设置，§5.1 用的是第二轮迭代的 89B 版本语料（PDF p. 15–16）。

![Table 6：代码训练对数学推理的影响](./assets/P04/table-06-code-then-math.webp)

先看两阶段的两组对照：第一阶段用 400B 通用 token 还是 400B 代码 token，第二阶段都训 150B 数学。代码组在不用工具时 GSM8K 21.9 vs 19.1、MATH 15.3 vs 14.4，用工具时 GSM8K+Python 17.4 vs 14.3、MATH+Python 9.4 vs 6.7，两类都更好。再看一阶段：只训 150B 数学时 GSM8K 20.5；把 400B 代码和 150B 数学混在一起训，用工具的成绩最好（19.7 / 13.5），但不用工具的数学反而降到 17.6 / 12.1（PDF p. 16）。

*图源：论文 Table 6，PDF p. 16；裁切了表及表注。*

Table 7 补上了另一面：两阶段的"代码 → 数学"会让代码能力严重遗忘，HumanEval 从 25.0 掉到 12.2，MBPP 从 40.0 掉到 17.0；混训则保住了代码（29.3 / 39.4），同时 MMLU、BBH 也最好（33.5 / 35.6）。作者对"混训伤害无工具数学"的解释是 1.3B 容量不够，同时吸收两种数据（PDF p. 17），这只是推测，没有在更大模型上验证。

这里的证据强度要说清楚：代码对**无工具**数学的提升是温和的（21.9 vs 19.1，单次运行），对**用工具**数学的提升更明显。而 7B 主模型实际采用的是"从代码模型出发 + 继续训练时混入 20% 代码"，这其实是两种设置的组合，论文没有在 7B 上做对应的消融。

### 5.4 arXiv 论文没有帮助

这是一个反直觉的发现，因为 Minerva、Llemma 等都把 arXiv 作为数学预训练的重要成分。作者用两个 arXiv 语料（MathPile 8.9B、ArXiv-RedPajama 28.0B）分别训练 1.3B（150B token）和 Coder-v1.5 7B（40B token），结果是"没有明显提升甚至变差"（PDF p. 18）。以 7B 为例，不做数学训练时 GSM8K / MATH 是 29.0 / 12.5，MathPile 后 23.6 / 11.5，ArXiv-RedPajama 后 28.1 / 11.1；形式化证明 miniF2F valid / test 从 20.1 / 21.7 降到 16.8 / 16.4 和 14.8 / 11.9（PDF p. 17）。

作者自己也提醒要"打个折扣"，并列出三点没有研究的情况：arXiv 对定理非形式化等其他任务的作用；arXiv 与其他数据混合时的作用；更大规模下的作用（PDF p. 18）。第二点尤其重要，因为 7B 主模型的配比里仍有 10% arXiv，作者并没有说明保留它的理由。

### 5.5 统一框架：在线、负梯度和过程监督

作者把各种训练方法的梯度写成统一形式（Eq. 5，PDF p. 18）：

$$\nabla_\theta\mathcal{J}_{\mathcal{A}}(\theta)=\mathbb{E}_{(q,o)\sim\mathcal{D}}\Big[\frac{1}{|o|}\sum_{t=1}^{|o|}GC_{\mathcal{A}}(q,o,t,\pi_{rf})\,\nabla_\theta\log\pi_\theta(o_t\mid q,o_{<t})\Big]$$

三个要素：数据源 $\mathcal{D}$（离线的 SFT 采样还是在线的当前策略采样）、奖励函数 $\pi_{rf}$（规则还是模型）、梯度系数 $GC$。Table 10 和 Figure 5 放在同一页，前者是框架，后者是实验。

![Table 10 与 Figure 5：统一框架下各方法的组成与 1.3B 上的对比](./assets/P04/figure-05-unified-paradigm.webp)

Table 10 的读法：SFT 的梯度系数恒为 1；RFT 用 SFT 模型离线采样，只对答对的回答给系数 1（Eq. 10）；DPO 也是离线，系数来自成对比较（Eq. 14）；Online RFT 和 RFT 唯一的区别是用当前策略在线采样；PPO 和 GRPO 都是在线、模型打分，系数分别来自 GAE 优势和组内优势。下面的 Figure 5 横轴是训练步数，纵轴是 GSM8K 和 MATH 准确率，模型是 **DeepSeekMath-Instruct 1.3B**（PDF p. 19）。

*图源：论文 Table 10 与 Figure 5，PDF p. 19；裁切了表、图及图注。*

从图中读出三层结论（读图估计）：

1. **在线 > 离线**：Online RFT（绿）与 RFT（紫）在训练初期接近，后期拉开（GSM8K 约 62 vs 60）。作者的解释是，初期策略与 SFT 模型很像，采样差别小；后期策略漂移，实时采样的价值才显现（PDF p. 20）。
2. **负梯度和奖励大小有用**：GRPO+OS（橙）高于 Online RFT。作者指出两者的关键差别在梯度系数：GRPO 按奖励模型的分数差异化地强化和惩罚，而 Online RFT"不惩罚错误回答，并以同样强度强化所有正确回答"（PDF p. 20）。
3. **过程监督 > 结果监督**：GRPO+PS（蓝）在 GSM8K 上最高（约 65），MATH 上也略高（约 30）（PDF p. 19–20）。

这里有一个混杂需要指出：Online RFT 用的是规则奖励（只看对错），GRPO 用的是奖励模型。所以 GRPO 胜过 Online RFT，既可能来自"错误回答的负梯度"，也可能来自"奖励模型给出的分数幅度信息"，这组实验无法把两者分开（读者推断）。另外，DPO 和 PPO 虽然在 Table 10 中，Figure 5 却没有画它们的曲线，所以框架里的 PPO 与 GRPO 没有直接的实验对比。

迭代 RL 的效果见 Figure 6，这次是 7B 模型。

![Figure 6：DeepSeekMath-Instruct 7B 上的迭代强化学习](./assets/P04/figure-06-iterative-rl.webp)

紫线是第 0 轮（单轮 GRPO），黄线和绿线是重训奖励模型后的第 1、2 轮。第 0 轮的 GSM8K 从 82.9 升到约 87 后开始回落，MATH 升到约 50 后也有下降；第 1 轮之后两条线继续上升，GSM8K 到约 88–89、MATH 到约 51–52。作者的结论是迭代 RL 显著提升性能，尤其是第一轮迭代（PDF p. 20）。第 0 轮后期的回落是这张图里最值得注意的信号：它说明固定的奖励模型在训练后期已经跟不上策略，可能出现了奖励模型被"钻空子"的现象。论文没有用这个词，也没有分析回落的原因，这是读者的解释。

*图源：论文 Figure 6，PDF p. 20；裁切了图及图注。*

### 5.6 RL 提升的是 Maj@K，不是 Pass@K

作者想解释"为什么只用 SFT 的题目做 RL 也能显著提升"，于是比较了 Instruct 和 RL 模型在不同 K 下的 Maj@K 和 Pass@K。

![Figure 7：SFT 与 RL 模型在 GSM8K 和 MATH 上的 Maj@K 与 Pass@K](./assets/P04/figure-07-maj-pass-at-k.webp)

横轴是候选数 K（1 到 64），纵轴是准确率，采样温度 0.7。Maj@K（紫为 Instruct、黄为 RL）上 RL 一直更高，K=1 时差距最大（GSM8K 约 81.5 vs 88.2，MATH 约 44.5 vs 51），K 增大后差距缩小（K=64 时 GSM8K 约 89.5 vs 91）。Pass@K（绿为 Instruct、蓝为 RL）上两条线几乎重合，K=64 时 GSM8K 的 Instruct 约 99 甚至略高于 RL 的约 97，MATH 两者都约 87（PDF p. 21）。

*图源：论文 Figure 7，PDF p. 21；裁切了图及图注。*

作者的解读是：RL 让输出分布更稳健，把 TopK 里本来就有的正确回答推到前面，而不是增强了模型的基本能力（PDF p. 21）。这个结论的边界在于：只测了温度 0.7 一个设置，K 最大 64，而且 RL 只用了训练集里的题目。作者在 §5.2.3 也承认，只用 SFT 阶段的题目和朴素的 nucleus 采样，可能正是"RL 只提升 Maj@K"的原因，并提出未来要用分布外的题目和树搜索等采样方法（PDF p. 21）。换句话说，这个发现描述的是**本文这套 RL 配置**的效果，不能直接推广为"RL 不能教会新能力"。一年后 R1 用规则奖励、长输出和大得多的 RL 规模重新回答了这个问题。

## 6. 贡献与创新

- **可复现的领域语料挖掘管线**。此前的数学语料要么不公开（Minerva），要么规模小、以英文为主。本文用 fastText 召回 + 域名发现 + 人工标 URL 的迭代循环，从 Common Crawl 挖出 120B token，在 1.3B 受控对照中全面领先。代价是需要人工标注 URL 路径，而且只公开了方法没有公开语料。
- **GRPO**。此前 LLM 的 RL 主要用 PPO，要训练与策略同规模的价值模型。本文用组内归一化奖励代替价值模型，把 KL 移到损失中，在已经很强的 Instruct 7B 上把 MATH 从 46.8 提到 51.7。代价是每题要采样较多回答（本文 64 个），而全对或全错的组没有学习信号；省显存的收益论文没有实测。
- **两条反直觉的数据结论**。arXiv 论文对数学推理基本无效；代码先行有助于数学（尤其是用工具时），混训能缓解代码遗忘。两者都只在 1.3B（和 7B 的 40B token 短训）上验证。
- **统一的梯度视角和 Maj@K / Pass@K 诊断**。把 SFT、RFT、DPO、PPO、GRPO 写成"数据源 × 奖励 × 梯度系数"，并用实验分离了在线采样、负梯度、过程监督的作用。Pass@K 不变的发现给"RL 学到了什么"提供了一个简单、可复用的诊断方法。代价是这组实验规模小（1.3B）、方法覆盖不全（Figure 5 没有 DPO 和 PPO）。

## 7. 可信度评估

### 论证依赖的未检验假设

- 1.3B 上的数据与代码消融结论可以外推到 7B 主模型的配方。7B 实际用的配比（56% 数学、20% 代码、10% arXiv）没有在 7B 上消融。
- 组内均值与标准差是合适的基线与尺度。论文没有对比只减均值、不除标准差，也没有对比不做长度归一化 $\frac{1}{|o_i|}$ 的版本。
- 奖励模型的分数是可靠的训练信号。作者自己在 §5.2.3 指出，所有方法都"完全信任"奖励信号，而 PRM800K 这样精心标注的数据仍有约 20% 的错误标注（PDF p. 22）。
- 去污染只覆盖列出的基准（GSM8K、MATH、CMATH、AGIEval 等），其他基准（如 MGSM-zh、SAT）是否干净没有说明。

### 作者承认的局限

- arXiv 结论有三点没有研究的情况，应当"打个折扣"（PDF p. 18）。
- 混训伤害无工具数学可能是 1.3B 容量不够（PDF p. 17），属于推测。
- 只用 SFT 阶段的题目和朴素的采样，可能是 RL 只提升 Maj@K 的原因（PDF p. 21）。
- 几何和定理证明弱于闭源模型，内部测试中无法处理三角形和椭圆相关题目，可能反映了预训练与微调数据的选择偏差；受模型规模限制，少样本能力不如 GPT-4，零样本与少样本表现接近（PDF p. 22）。

### 读者识别的局限

- **没有方差**：所有实验都是单次运行。代码对无工具数学的提升（21.9 vs 19.1）、GRPO+PS 与 GRPO+OS 的差距都在 1–3 分，是否超出种子噪声无法判断。
- **方法对比做在 1.3B 上**：Figure 5 的模型是 DeepSeekMath-Instruct 1.3B，而 7B 只报告了 GRPO 的结果。"GRPO 优于 Online RFT""PS 优于 OS"在 7B 上是否成立，论文没有证据。
- **负梯度与奖励幅度混在一起**：GRPO 用奖励模型打分，Online RFT 用规则打分，两者的差距无法单独归因于"惩罚错误回答"。
- **GRPO 与 PPO 没有直接对比**：论文说 GRPO 显著减少训练资源，但没有给出显存、吞吐的实测，也没有在同一设置下比较 GRPO 和 PPO 的效果。
- **Pass@K 的证据只有一个温度**（0.7）和最大 K=64。
- **Table 5 的闭源模型分数来自各自报告**，提示方式和评测协议与本文不同。
- **长度归一化和标准差归一化的副作用没有讨论**：前者会让长的错误回答受到更小的逐 token 惩罚，后者会放大低方差题目的权重。这两点后来被 Dr. GRPO 等工作专门指出（读者补充的背景）。

### 总体裁定

- **最可信的部分**：语料对比（Table 1、Figure 3）和 Maj@K / Pass@K 的现象（Figure 7）。前者是受控对照，后者是对同一对模型的直接测量。
- **最薄弱的部分**：GRPO 相对于 PPO 的优势。论文的论证主要是结构上的（少一个模型），效果上只证明了"GRPO 能在 Instruct 7B 上继续提升"，没有与 PPO 的同设置对比。
- **替代解释**：RL 在域外基准上的提升可能主要来自输出分布变稳（Maj@1 接近 Maj@K），而不是推理能力的迁移，这与 Figure 7 的结论一致。
- **适用边界**：7B 规模、最大长度 1024 的短 CoT、训练好的奖励模型、单次更新的 GRPO。这与 R1 的设置（规则奖励、长输出、超大规模）差别很大。
- **总体可信度**：中等偏上。数据管线和 GRPO 的有效性已被后来的大量工作反复印证；本文内部的消融规模较小，许多具体结论（PS > OS、代码混训的利弊）需要在更大规模上重新验证。

## 8. 可复用知识

### 可引用的观点

- 从 Common Crawl 迭代召回的数学网页语料，在同样训练量下优于以 arXiv 为主的语料，而且英文为主的语料会损害中文数学能力（PDF p. 6）。
- 7B 模型在高质量数学数据上继续预训练，可以在 MATH 上超过 540B 的 Minerva（PDF p. 8）。
- 先训代码再训数学，对用工具和不用工具的数学推理都有帮助；但会严重遗忘代码，混训可以缓解（PDF p. 16–17）。
- arXiv 论文对 GSM8K、MATH、MMLU-STEM、miniF2F 没有明显帮助（PDF p. 17–18）。
- GRPO 的核心：同题多采样，组内均值做基线，KL 直接加到损失（PDF p. 13–14）。
- 在线采样优于离线；惩罚错误回答优于只强化正确回答；过程监督优于结果监督（PDF p. 20，1.3B 上的结论）。
- 本文的 RL 提升 Maj@K 而不提升 Pass@K（PDF p. 21）。

### 可复用的方法与工具

- **fastText 迭代召回 + 域名发现**：从种子语料出发挖掘领域网页，按分数取前若干 token，保留量用小规模预训练实验决定；作者明确说可用于代码领域（PDF p. 4）。
- **GRPO 的超参数参考**：策略学习率 1e-6、KL 系数 0.04、每题 64 个采样、最大长度 1024、batch 1024、每次探索单次更新（PDF p. 15）。
- **Maj@K / Pass@K 对比**：判断 RL（或任何后训练）是"重排已有能力"还是"扩展可解范围"的低成本诊断。
- **统一梯度框架**：分析新的后训练方法时，先问三个问题——数据是在线还是离线、奖励来自规则还是模型、梯度系数如何对待错误回答。
- **开源权重**：DeepSeekMath-Base / Instruct / RL 7B（github.com/deepseek-ai/DeepSeek-Math）。

## 10. 关键原文

- "starting from a code training model is a better choice compared to a general LLM."（PDF p. 2）：从代码模型出发比从通用模型出发更好，这是本文选择 Coder-v1.5 作为起点的理由。
- "GRPO foregoes the value model, instead estimating the baseline from group scores, significantly reducing training resources."（PDF p. 13）：GRPO 去掉价值模型，用组内得分估计基线，显著减少训练资源。
- "which is guaranteed to be positive."（PDF p. 14）：GRPO 使用的 KL 估计器恒为正。
- "it does not penalize incorrect responses and uniformly reinforces all responses with correct answers at the same level of intensity."（PDF p. 20）：Online RFT 不惩罚错误回答，并以同样强度强化所有正确回答，这是它不如 GRPO 的原因。
- "arXiv papers seem ineffective in improving mathematical reasoning."（PDF p. 18）：arXiv 论文似乎对提升数学推理无效。
- "RL enhances Maj@K's performance but not Pass@K."（PDF p. 21）：RL 提升了 Maj@K 而不是 Pass@K。

## 11. 核验记录

- **阅读范围**：arXiv 2402.03300v3（2024-04-27 修订；v1 发布于 2024-02-05），共 30 页。完整阅读了正文 §1–§6 和附录 A.1（统一框架下各方法的梯度推导）；参考文献只核对了 Math-Shepherd、Schulman（2020）KL 估计器等与论证相关的条目。
- **页码约定**：本 PDF 的印刷页码等于 PDF 页码，统一标注为 `PDF p. N`。§10 的六条引文都在抽取文本中逐字核对过原句和页码。
- **数值读取**：Table 1、2、4、5、6、8、9 的数值来自抽取文本，已逐项核对。Figure 5、6、7 中的具体数值（如约 65、约 87、约 99）是读图估计。
- **读者补充**：§3 的最小算例由读者构造；DAPO、Dr. GRPO 对长度归一化和标准差归一化的讨论是读者补充的后续背景，不属于本文内容。"$\mu=1$ 时 clip 不起作用"为读者根据设置推断。
- **未覆盖**：Figure 1（开源模型 MATH 准确率随时间变化）没有嵌入，因为 Table 5 已给出同样的信息；Table 7、8、9 以正文引用的形式给出，没有嵌入原表。
