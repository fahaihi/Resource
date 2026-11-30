---
title: "MMLU-Pro: A More Robust and Challenging Multi-Task Language Understanding Benchmark"
type: paper
order: 5
summary: MMLU-Pro extended MMLU's life by about two years by filtering easy questions, adding computation and widening to 10 options; top models now cluster at 87–92%, but its size makes it good for spotting subject-level weaknesses…
summaryZh: MMLU-Pro 用"筛掉简单题、补计算题、选项扩到 10 个"把 MMLU 的寿命延长了大约两年，现在头部又挤在 87%–92%；它题量大、抽样误差小，适合看学科短板…
date: 2026-11-28
lang: zh
tags:
  - 科学
paper:
  title: "MMLU-Pro: A More Robust and Challenging Multi-Task Language Understanding Benchmark"
  authors: Yubo Wang, Xueguang Ma, Ge Zhang et al.
  venue: NeurIPS 2024 Datasets and Benchmarks Track（Waterloo TIGER-Lab × Toronto × CMU）
  url: https://arxiv.org/abs/2406.01574
---

> [!note] 系列位置 5 / 56
> 科学类第 2 篇；对应总表的 mmlu-pro 列

> [!abstract] 快速导读
> **问题**：老牌通识选择题基准 MMLU 在 2024 年已经被打到 86%–88%，头部模型挤在一起分不开，分数还随提示词写法浮动 4–5 分。
> **做法**：滑铁卢大学的团队先用 8 个小模型把 MMLU 里的简单题筛掉，再从教材习题网站和两个理工科数据集补进计算题，然后让 GPT-4-Turbo 把每题的选项从 4 个扩到 10 个，最后人工加模型复核。成品 12,032 道题，14 个学科。
> **结论**：当时最强的 GPT-4o 只有 72.6%，比它在 MMLU 上低 16 分；换提示词的浮动降到 2 分左右；让模型先推理再作答能多拿 19 分，而在 MMLU 上几乎没差别。
> **可信度提醒**：截至 2026-11-28，独立评测方 Vals 的榜首是 92.4%，并已在 2026-09 把这个基准标为"已饱和、不再测新模型"。扩出来的干扰项带有可利用的规律：只看选项不看题，训练一个分类器能猜对 41%；我自己用"选最长的选项"这一条规则，在教材习题那部分能猜对 30%。

> [!summary] 一句话结论
> MMLU-Pro 用"筛掉简单题、补计算题、选项扩到 10 个"把 MMLU 的寿命延长了大约两年，现在头部又挤在 87%–92%；它题量大、抽样误差小，适合看学科短板，不适合给头部模型排名。

## 1. 研究背景与动机

MMLU 是 2020 年发布的四选一选择题集，57 个科目，从高中到专业资格考试都有，长期是比较大模型"知识面"的默认指标。到 2024 年它出了三个问题。

第一是饱和。GPT-4 在 2023 年 3 月拿到 86.4%，之后一年多，GPT-4-Turbo、Gemini 1.5 Pro、Claude 3 都停在 86%–87%。GPT-4o 在数学题集和对战榜上涨了 10 分以上，在 MMLU 上只涨 1 分。

第二是不稳。同一个模型换一种提示词写法，分数能差 4–5 分，足以改变排名。

第三是题目本身有错，一部分题无解或答案标错，这给分数设了一个到不了 100 的天花板。

作者认为前两个问题有共同的原因：只有 3 个干扰项，模型可以靠排除法或表面线索蒙对；题目偏记忆，不需要多步推理。（PDF p. 2）

## 2. 研究问题与核心主张

论文要做一个 MMLU 的替代品，并用实验支持三条主张：

1. **更难**：同一批模型在新题集上比在 MMLU 上低 16–33 分，头部模型之间的差距被拉开。
2. **更稳**：24 种提示词写法下，分数浮动从 4–5 分降到约 2 分。
3. **更考推理**：先推理再作答（思维链）在新题集上明显有帮助，在 MMLU 上没有。

这三条都是和 MMLU 对比得出的相对结论。论文没有主张新题集没有错题，也没有给出题目错误率的估计。（PDF p. 1–3）

## 3. 核心概念与方法机制

### 3.1 造题流程

下图上半部分是流程，下半部分是成品的学科分布和题目来源。

![Figure 2：MMLU-Pro 的构建流程；Figure 3：学科与来源分布](./assets/P05/figure-01-pipeline-dist.webp)

*图源：论文 Figure 2，PDF p. 4；裁剪保留图与图注（同一裁剪内含 Figure 3）。*

流程分四步，每一步都改变了题集的性质，逐步看：

**第一步：筛掉简单题。** 把 MMLU 的 57 个科目并成 14 个大类，然后用 8 个 60–130 亿参数的小模型（Llama-2-7B/13B 及其对话版、Mistral-7B、Gemma-7B、Yi-6B 及其对话版）各做一遍。一道题如果有超过 4 个模型答对，就算"太简单"，删掉。13,937 道题里删了 5,886 道，占 42%。各学科删掉的比例差别很大：商业、历史、心理学删掉一半以上，数学只删掉 16%。

**第二步：补题。** 从三个来源补进偏计算的题：一个教材习题解答网站（论文叫 STEM Website，数据里标为 stemez）、TheoremQA（需要用定理求解的题）、SciBench（大学理工科考试题）。前两个来源原本是"题目加解答"，不是选择题。作者让 GPT-4-Turbo 从解答里抽出一个简短答案当正确选项，再编 3 个错误选项，然后人工对照解答，删掉抽错的。

**第三步：扩选项。** 让 GPT-4-Turbo 给每道题再编 6 个错误选项，从 4 个扩到 10 个。瞎猜的命中率从 25% 降到 10%。

**第四步：复核。** 分两轮。第一轮人工核对答案，删掉不适合做选择题的（证明题、判断题、需要看图的）。第二轮针对一个扩选项带来的新问题：模型编的"错误选项"有时其实是对的，作者叫它假阴性选项。办法是让 Gemini 1.5 Pro 把所有选项重新判一遍，把它认为也对的选项标出来，再由人逐个确认并删除。所以有些题最后不足 10 个选项。（PDF p. 4–5）

### 3.2 复核时发现了多少问题

论文的 Table 1 列了复核阶段各来源查出的问题数：

| 问题类型 | MMLU 原题 | 教材习题网站 | TheoremQA | SciBench |
|---|---|---|---|---|
| 答案错 | 350 | 483 | 0 | 11 |
| 假阴性选项 | 1953 | 293 | 5 | 15 |
| 题目不合格 | 385 | 862 | 1 | 15 |

两点值得注意。一是 MMLU 原题里筛完简单题后还剩 8,051 道，其中查出 350 道答案错，占 4.3%；这和下一篇要读的 MMLU-Redux 对 MMLU 错误率的估计方向一致。二是假阴性选项共 2,266 个，说明模型编干扰项的出错率不低，全靠第二轮复核兜底，而复核的第一道筛子是另一个模型。（PDF p. 5）

### 3.3 成品

共 12,032 道题。来源：MMLU 原题 6,810 道（56.6%），教材习题网站 4,083 道（33.9%），TheoremQA 598 道，SciBench 541 道。学科上数学 1,351 道最多，历史 381 道最少。

各学科的来源很不均匀：法律、健康、哲学、历史和"其他"五类全部来自 MMLU；工程 93% 来自教材习题网站，化学 65%，生物 69%，商业 71%。所以"MMLU-Pro 的工程题"和"MMLU-Pro 的法律题"其实是两种不同的东西，前者是新补的计算题，后者是老题加了 6 个选项。83% 的题有 10 个选项，平均 9.47 个。（PDF p. 5, 13–14）

## 原始数据样例（双语）

> 取数位置：Hugging Face `TIGER-Lab/MMLU-Pro` 的 test 集（2026-11-28 下载，12,032 行）。字段有 `question_id`、`question`、`options`、`answer`、`category`、`src`。下面三条分别取自三种来源，英文为数据原样（含原有的排版瑕疵），中文是我的翻译。

### 样例 1：`question_id` 10713，计算机科学，来源 MMLU 原题（`ori_mmlu-high_school_computer_science`）

> **Question（原文）**：A programmer wrote the program below. The program uses a list of numbers called numList. The program is intended to display the sum of the numbers in the list.
> sum ← numList [1]
> FOR EACH value IN numList
> sum ← sum + value
> DISPLAY sum
> In order to test the program, the programmer initializes numList to [0 , 1 , 4 , 5]. The program displays 10, and the programmer concludes that the program works as intended. Which of the following is true?
> A. The conclusion is incorrect; using the test case [0, 1, 4, 5] only confirms that the program works for lists in increasing order.
> B. The conclusion is correct; the program displays the correct value for all possible test cases.
> C. The conclusion is incorrect; the program does not display the correct value for the test case [0, 1, 4, 5].
> D. The conclusion is correct; the program correctly calculates the sum for any given list of numbers.
> E. The conclusion is incorrect; the program only works for lists of four numbers.
> F. The conclusion is incorrect; the program is not capable of handling negative numbers.
> G. The conclusion is incorrect; the program only works for lists containing the number 0.
> H. The conclusion is incorrect; the program doesn't correctly handle lists of more than four numbers.
> I. The conclusion is correct; the program works as intended.
> J. The conclusion is incorrect; using the test case [0, 1, 4, 5] is not sufficient to conclude the program is correct.
>
> **题目（译文）**：一位程序员写了下面的程序。程序使用一个名为 numList 的数字列表，目的是显示列表中各数之和。
> sum ← numList[1]
> 对 numList 中的每个 value：
> sum ← sum + value
> 显示 sum
> 为了测试，程序员把 numList 初始化为 [0, 1, 4, 5]。程序显示 10，程序员于是断定程序符合预期。下列哪项正确？
> A. 结论不对；这个用例只能确认程序对递增列表有效。
> B. 结论正确；程序对所有可能的用例都显示正确的值。
> C. 结论不对；程序对用例 [0, 1, 4, 5] 显示的值不正确。
> D. 结论正确；程序对任何给定的数字列表都能正确求和。
> E. 结论不对；程序只对四个数的列表有效。
> F. 结论不对；程序处理不了负数。
> G. 结论不对；程序只对含有数字 0 的列表有效。
> H. 结论不对；程序不能正确处理多于四个数的列表。
> I. 结论正确；程序符合预期。
> J. 结论不对；用例 [0, 1, 4, 5] 不足以断定程序正确。
>
> **答案**：J。

看点：程序把 sum 初始化成了第一个元素，然后又把所有元素加了一遍，第一个元素被加了两次。测试用例的第一个元素恰好是 0，所以没暴露。这是一道小的代码推理题。扩出来的六个选项里，G（"只对含 0 的列表有效"）离真相很近但说错了条件，要想清楚"第一个元素是 0"和"含有 0"的区别才能排除。B、D、I 三个选项说的是同一件事，三个里最多一个对，会做题的人可以一起划掉，10 个选项实际没有 10 个那么多。

### 样例 2：`question_id` 9192，物理，来源教材习题网站（`stemez-Physics`）

> **Question（原文）**：Consider the decay of the positively chargedpion, \pi^+ . Pion \ding{217}muon+ neutrino. The energy equivalent of the mass of thepionis about 140 MeV, and themuonand neutrino produced in the decay have rest masses corresponding to energies of 106MeVand zero, respect-ively. How much kinetic energy is available to the particles created in the decay?
> A. 16 MeV　B. 140 MeV　C. 34 MeV　D. 44 MeV　E. 50 MeV　F. 110 MeV　G. 24 MeV　H. 0 MeV　I. 106 MeV　J. 70 MeV
>
> **题目（译文）**：考虑带正电的 π 介子 π⁺ 的衰变：π 介子 → μ 子 + 中微子。π 介子质量对应的能量约为 140 MeV，衰变产生的 μ 子和中微子的静止质量对应的能量分别为 106 MeV 和零。衰变产生的粒子可获得多少动能？
> A. 16 MeV　B. 140 MeV　C. 34 MeV　D. 44 MeV　E. 50 MeV　F. 110 MeV　G. 24 MeV　H. 0 MeV　I. 106 MeV　J. 70 MeV
>
> **答案**：C（140 − 106 = 34 MeV）。

看点：英文原文里的 `chargedpion`、`thepionis`、`\ding{217}`、`respect-ively` 都是数据里原样的，是从网页抓取时丢了空格、箭头符号没转换、断行连字符没合并留下的。教材习题这一来源的题普遍有这类痕迹，模型要先猜出题面原貌。题本身是一步减法。

### 样例 3：`question_id` 317，商业，来源 TheoremQA（`theoremQA-Finance`）

> **Question（原文）**：If a stock pays a \$5 dividend this year, and the dividend has been growing 6% annually, what will be the stock's intrinsic value, assuming a required rate of return of 12%?
> A. 85.67　B. 90.12　C. 78.46　D. 82.19　E. 100.50　F. 92.45　G. 88.33　H. 110.87　I. 95.00　J. 75.25
>
> **题目（译文）**：某股票今年派息 5 美元，股息一直以每年 6% 的速度增长。若要求回报率为 12%，这只股票的内在价值是多少？
> （选项为数值，同上）
>
> **答案**：G（88.33）。用股利增长模型：下一年股息 5 × 1.06 = 5.30，除以 12% − 6% = 6%，得 88.33。

看点：这是从"问答题加一个数值答案"改成的选择题。9 个干扰项都是模型编的数，彼此没有明显规律。如果忘了把股息往后推一年，会算出 5 / 0.06 = 83.33，选项里没有这个数，这反而给做错的人一个提示。好的干扰项应该对应常见的错误算法，这里没有做到。

## 4. 实验设计与评测协议

**主评测**：每个学科固定 5 道示例题，示例带分步推理（5-shot 思维链），要求模型以 "The answer is (X)" 结尾。Gemini 两个型号例外，用零样本。评了 50 多个模型，正文表里列了 34 个。

**答案抽取**：先用一条正则匹配 "answer is (X)"，失败再用第二条匹配 "Answer: X"，再失败就**随机选一个选项**。最后这一步意味着格式不听话的模型不会得零分，而是拿到约 10% 的保底，这一点和很多评测框架"抽不到记错"的做法不同。

**三组对比实验**：和 MMLU 比分数（10 个模型）；比思维链和直接作答（5 个模型）；比 24 种提示词下的浮动（6 个小模型）。

**错误分析**：从 GPT-4o 的错题里随机抽 120 道，人工归因。（PDF p. 5–9）

## 5. 主要发现

### 5.1 分数下降，头部差距拉开

下图左边是 10 个模型在两套题上的分数（橙色是 MMLU，蓝色是 MMLU-Pro），右边是 6 个小模型在 24 种提示词下的分数范围。

![Figure 4：同一批模型在 MMLU 与 MMLU-Pro 上的分数；Figure 5：不同提示词下的分数浮动范围](./assets/P05/figure-02-vs-mmlu.webp)

*图源：论文 Figure 4，PDF p. 8；裁剪保留图与图注（同一裁剪内含 Figure 5）。*

看左图：GPT-4o 从 88.7 掉到 72.5，降 16 分；Gemma-7B 从 66.0 掉到 33.7，降 32 分。越弱的模型掉得越多。头部三个模型（GPT-4o、Claude 3 Opus、GPT-4-Turbo）在 MMLU 上只差 2 分，在新题集上差到 9 分。

主表里各学科的分数差别也大。GPT-4o 在心理学 79.2%、数学 76.1%，在工程只有 55.0%、法律 51.0%。作者的解释是工程题几乎都是新补的多步计算题，法律题则是因为选项多了之后细节辨析更难。（PDF p. 6–8）

读这张图时要记得第一步筛题用的就是 Llama-2-7B、Gemma-7B、Mistral-7B 这些模型。它们在新题集的 MMLU 部分分数低，有一部分是定义决定的：超过 4 个小模型答对的题已经被删了。所以"弱模型掉 30 多分"不能全算作题目变难，其中含有对着这几个模型反向选题的成分。这和 [P02](../02-beyond-benchmarks-matharena-as-an-evaluation-platform/) 里 Apex 对着四个头部模型筛题是同一种效应。

### 5.2 先推理再作答，在新题集上才有用

| 模型 | MMLU 思维链 | MMLU 直接答 | 差 | MMLU-Pro 思维链 | MMLU-Pro 直接答 | 差 |
|---|---|---|---|---|---|---|
| GPT-4o | 88.7 | 87.2 | +1.5 | 72.6 | 53.5 | +19.1 |
| GPT-4-Turbo | 86.5 | 86.7 | −0.2 | 63.7 | 48.4 | +15.3 |
| Phi-3-medium | 79.4 | 78.0 | +1.4 | 55.7 | 47.5 | +8.2 |
| Llama-3-8B | 62.7 | 66.6 | −3.9 | 35.4 | 31.5 | +3.9 |
| Gemma-7B | 62.4 | 66.0 | −3.6 | 33.7 | 27.0 | +6.7 |

在 MMLU 上，推理一遍几乎没用，小模型甚至更差。在新题集上，GPT-4o 多拿 19 分。作者据此说新题集更考推理。这个结论和题目构成是对得上的：新补的 5,222 道题（占 43%）大多是要算数的，不写过程很难直接报出数来。（PDF p. 8）

不过这张表不能区分"推理"和"计算"。直接作答时模型要在一步之内心算出 88.33 这样的数，思维链的帮助可能主要来自有地方写算式。论文的错误分析也把"计算错误"单列为一类。

### 5.3 对提示词更不敏感

右图里，MMLU 上 6 个小模型的浮动范围大多是 4–5 分，Llama-2-7B 达到 11 分；新题集上大多 2 分左右，最大 3.7 分。（PDF p. 8–9）

这个实验只用了 6 个 70–80 亿参数的小模型，没有测大模型。还有一个算术上的原因要考虑：这些模型在新题集上只有 15%–35%，离 10% 的随机线不远，分数本身的活动空间就小。浮动从 4 分降到 2 分，有多少来自题目更稳，有多少来自分数被压到了地板附近，论文没有拆开。

### 5.4 GPT-4o 错在哪

120 道错题的归因：推理错误 39%，缺专业知识 35%，计算错误 12%，没给出选项 5%，理解错题意 4%，生成异常 2%，**答案标注错 2%**，答案抽取失败 1%。（PDF p. 7, 18）

标注错那 2% 可以换算一下：GPT-4o 的错题占全集 27.4%，其中 2% 是答案表错，对应全集的约 0.5%。这只是一个下限，因为它只统计了"GPT-4o 答的和答案表不同、而且人判定是答案表错"的题，样本也只有 120 道（2% 就是两三道题）。

## 基准现状（截至 2026-11-28）

### 分数

作者维护的榜在 HF Space `TIGER-Lab/MMLU-Pro`，混合了作者自己跑的和别人提交的结果，数据集说明页最后一次提到加模型是 2026-03-11（加入 Claude 4.6、Qwen3.5、Gemini 3.1 Pro 等）。这个页面是动态加载的，我没能抓到表格。

独立评测方 Vals AI 的榜（页面标注最后更新 2026-09-01）：

| 排名 | 模型 | 正确率 |
|---|---|---|
| 1 | Claude Fable 5.1 | 92.38% |
| 2 | Claude Opus 5 | 91.59% |
| 3 | Claude Fable 5 | 91.50% |
| 4 | Gemini 3.1 Pro Preview | 90.99% |
| 5 | Gemini 3.8 Flash | 90.22% |
| 12 | Qwen 3.7 Max | 89.31% |

同一页上其他系列的最高分：Kimi 87.97%，DeepSeek 87.25%，GPT 系列 86.66%（GPT-5.6 Terra）。Vals 把这个基准标为"已归档"，说明是"成绩已饱和，不再对新模型运行"。所以榜上没有 2026 年 9 月之后发布的模型。

聚合站的数字略低（pricepertoken.com，2026-11-27 更新，195 个模型）：第一名 Gemini 3 Pro Preview 89.8%，Claude Opus 4.5 Thinking 89.5%，多数是厂商自报，模型也旧一代。

从 2024 年 6 月的 72.6% 到 2026 年的 92%，两年多涨了 20 分。头部 15 个模型挤在 89%–92% 的 3 分区间里，回到了论文当初批评 MMLU 的那种状态。

### 这些分数能读到哪一位

和上一篇 GPQA 相反，这里抽样误差不是问题。12,032 道题，正确率 90% 时标准误约 0.27 分，95% 区间约 ±0.5 分（读者计算）。1 分的差别在统计上是站得住的。问题出在别处：

- **答案表还在改。** 数据集说明页的更新记录：2024-07 到 09 多次改个别题的答案；2025-04 按梅奥诊所等机构医生的意见改了 15 道医学题的答案；2025-10 重新归类了约 40 道被错分到健康类的题，并记录了重复题和过时的事实题，但为了历史可比没有删。不同时间跑出来的分数用的不是同一份答案表。
- **选项格式曾经漏答案。** 2026-01-18 的更新修掉了"部分选项开头多一个空格"的问题，涉及化学、物理等理工科子集，维护者自己写明这"可能被当作捷径利用"。这之前的所有分数都是在带这个漏洞的数据上跑的。
- **只看选项能猜对四成。** 2025 年 7 月的论文 *Answer Matching Outperforms Multiple Choice for Language Model Evaluation*（arXiv 2507.02856，ICLR 2026）报告：不给题干，只拿选项微调一个分类器，在 MMLU-Pro 上能到 41%，随机是 10%。说明模型编的干扰项和正确答案在写法上有系统差别。
- **答案表错误率没有可靠的全集估计。** 有一份第三方审计用 10 个强模型"多数一致地选了同一个非标准答案"来找疑似错题，标出 1,210 道（10.1%），但其中有专家复核过的部分只有约一成被确认是答案表错。这份材料我只看到博客转述，发布日期标注有矛盾，只作旁证。按它的比例粗算，确认的错误在 1% 的量级，加上未复核的部分，真实错误率可能在 1%–3%。92% 的分数离这个天花板还有距离，但不远了。

### 我自己在数据上核的几件事

用 2026-11-28 下载的 test 集（修掉前导空格之后的版本）算的：

- 选项数分布：10 个的 9,981 道（83.0%），9 个 801 道，8 个 320 道，**4 个的还有 606 道，3 个的 21 道**。平均 9.47，和论文一致。按每题选项数算，瞎猜的期望正确率是 11.1%，不是 10%。
- 正确答案的位置：10 选项的题里 A 到 J 各占 9.5%–10.5%，是均匀的。全集里 A 有 1,403 道、J 只有 945 道，是因为选项不足 10 个的题答案只能落在前面。
- **"选最长的那个选项"能对 19.3%**，比瞎猜的 11.1% 高 8 分。分来源看：教材习题网站 29.9%，SciBench 23.7%，MMLU 原题 13.5%，TheoremQA 8.4%。教材习题这部分的正确答案是从长解答里抽出来的，往往比模型编的干扰项长。这条规则不需要任何训练，和上面 41% 的结果指向同一个问题。
- 题干文字完全相同的有 231 行。其中一部分是通用题干配不同选项，不一定是重复题，但维护者的说明里也承认存在近似重复。

### 和评测总表的可比性

总表的 mmlu-pro 列需要确认三件事：用的是哪天的数据版本（2026-01-18 之前还是之后）；是 5-shot 思维链还是零样本加推理模式；抽不到答案时记错还是随机选。现在的推理模型多数用零样本，和论文的 5-shot 协议不同，不过对头部模型影响应该不大。多次运行取平均在这里意义不大，题量已经够把抽样误差压到 0.5 分以内。这一列的总分用来确认"没有明显短板"即可；更有用的是 14 个学科的分项，尤其工程、法律这两个历来最低的学科。

## 6. 贡献与创新

- **把选项从 4 个扩到 10 个**，是一个便宜的办法：降低保底分，削弱排除法，实验上也确实让分数对提示词更稳。后来不少基准沿用了这个做法（专题里的 P19 MMLU-ProX 就是它的多语言版）。
- **用一批弱模型做难度筛选**，把题集的难度下限抬高。
- **用另一个强模型找假阴性选项再人工确认**，是模型生成干扰项时必须配套的一步，论文给出了它查出的数量（2,266 个）。
- **用"思维链相对直接作答的增益"当作题集推理含量的指标**。这个指标不严格，但便于比较两套题。

## 7. 可信度评估

### 未检验的假设

- **GPT-4-Turbo 编干扰项，对它自己没有额外好处。** 论文只有一句"实验中没有发现它因此获益"，没给数据。GPT-4-Turbo 在榜上比 GPT-4o 低 9 分，至少看不出明显占便宜，但"对出题模型的同族模型有没有系统影响"没有检验。
- **Gemini 1.5 Pro 能找全假阴性选项。** 它没标出来的假阴性不会进入人工复核。
- **10 个选项的干扰项都有效。** 样例 1 里有三个选项是同一个意思，样例 3 的数值干扰项不对应任何常见错误。有效干扰项的数量比 9 小，小多少没有量化。

### 作者承认的局限

- 仍是选择题，测不到开放作答和创造性生成。
- 只有文本，不含多模态。

作者列的局限只有这两条，没有讨论污染、干扰项质量和错误率。（PDF p. 9）

### 读者识别的局限

- **污染。** 57% 的题是 MMLU 原题，已公开多年；34% 来自一个公开的教材习题网站，题目和完整解答都在网上。改成 10 个选项并不能改变"题干和答案见过"这件事。
- **筛题偏向。** 用 8 个小模型的对错筛题，筛掉的不只是简单题，也包括这些模型恰好擅长的题；它们的同族后继模型在这套题上可能系统性偏低。
- **抽取失败时随机选**，给不守格式的模型约 10% 的保底，和其他框架的记错规则不可比。
- **正文图表有小出入。** Figure 4 里 Phi-3-medium 是 53.5，主表和 Table 3 里是 55.7；GPT-4o 在图里是 72.5，表里是 72.6。附录 Table 9 的参考解答里有一行把空气中的式子写成了水中的式子（结果 35.2 英寸是对的）；Table 12 的题号和学科标签与 Table 11 重复，实际是一道遗传学题。这些不影响结论，但说明校对不细。
- **稳健性实验的范围窄**，只有 6 个小模型，且分数接近地板。
- **没有人类基线**，也没有错误率的全集估计。

### 总体裁定

三条主张在发表时都成立，证据是直接的。但"更稳、更考推理"里有一部分来自题目构成的变化（补了大量计算题）和分数被压低，不全是"选项多了"的功劳。作为今天的指标，它的优点是题多、分项细、抽样误差小；缺点是头部已挤在 3 分以内，数据版本一直在变，干扰项有可利用的规律，大部分题目早已公开。

## 8. 可复用知识

- **让模型编干扰项，要同时查两件事**：编出来的是不是其实也对（假阴性），以及编出来的和正确答案在长度、格式上是不是能被区分。后者可以用"只看选项的分类器"或"选最长"这类零成本规则先测一遍。
- **选项数增加不等于有效干扰项增加。** 意思相同的选项、明显离谱的数值，都不算数。
- **用模型筛难度会带来对这些模型的反向偏差**，报告这些模型及其近亲的分数时要说明。
- **题量大的基准，误差主要来自答案表和协议，不来自抽样。** 先问"哪一版数据、抽取失败怎么算"，再比分数。
- **格式细节会漏答案。** 一个前导空格就够了，这个问题在数据集里存在了一年半才被发现。

## 10. 关键原文

> "Each model is evaluated on the MMLU, and questions answered correctly by more than four models are considered as 'too easy' and subsequently excluded from consideration."（PDF p. 4）

难度筛选的规则；也是小模型在这套题上分数偏低的原因之一。

> "If both of them fail to retrieve a valid response, a fallback mechanism is implemented where a random option from the answer choices is selected."（PDF p. 5）

抽取失败时随机选，和"记错"的框架不可比。

> "In experiments, we found that GPT-4-Turbo does not gain additional advantage from such an augmentation procedure."（PDF p. 5）

关于出题模型是否占便宜，全文只有这一句，没有数据。

## 11. 核验记录

- **全文阅读**：arXiv 2406.01574v6（2024-11-06，24 页，NeurIPS 2024 数据集与基准赛道版）。正文、Table 1–7、Figure 1–5、附录 A.1–A.6 全部读过；附录的 6 个错误案例（PDF p. 19–24）逐个看过。Figure 2–3 与 Figure 4–5 各合裁为一张并检查；Figure 1 是摘要图，内容与 Figure 4、5 和 Table 3 重复，未嵌入。
- **原始数据**：HF `TIGER-Lab/MMLU-Pro` test 集的 parquet 文件，2026-11-28 下载，12,032 行，全量读入统计。三条样例按 `question_id` 取出，英文为数据原样，选项字母是我按顺序加的；答案均自己验算过（样例 1 手推程序，样例 2、3 手算）。
- **读者计算**：选项数分布、答案位置分布、"选最长选项"命中率（并列时取第一个最长的）、题干重复数，均在上述数据上计算，脚本为一次性脚本，未保存到仓库。350 / 8,051 = 4.3%、假阴性合计 2,266、新增题 5,222 道由论文表格相加。标准误按二项分布近似。
- **榜单**：Vals AI 页面与 pricepertoken.com 于 2026-11-28 抓取，通过页面摘要读取，未逐行核对原表；Vals 的评测协议页面摘要里没有给出。作者的 HF Space 榜未能抓到。数据集更新记录来自 HF 数据集说明页原文。
- **外部研究**：arXiv 2507.02856 的 41% 来自搜索摘要，未读原文；第三方答案表审计来自一篇博客的页面摘要，其标注的发布日期（2024-11）与文中提到的模型（Gemini 3.1 Pro）矛盾，只作旁证。1%–3% 的错误率是我据此做的粗估，不是任何来源的结论。
- **未能核实**：总表 mmlu-pro 列的数据版本、提示方式和抽取规则；前导空格问题对各模型分数的实际影响幅度（维护者未给数字）。
