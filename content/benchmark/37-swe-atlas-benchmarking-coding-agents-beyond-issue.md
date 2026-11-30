---
title: "SWE Atlas: Benchmarking Coding Agents Beyond Issue Resolution"
type: paper
order: 37
summary: SWE-Atlas QnA measures getting a large project running, understanding its runtime behaviour and writing it up completely, and the tasks are substantial; but its scores come from a judge model checking answers against a rubric…
summaryZh: SWE-Atlas QnA 量的是"把一个大项目跑起来、看清它运行时到底怎么回事、再写成一份完整说明"的能力，题目本身有分量；但它的分数是"裁判模型读答案、逐条对清单"读出来的…
date: 2026-11-28
lang: zh
tags:
  - 代码
paper:
  title: "SWE Atlas: Benchmarking Coding Agents Beyond Issue Resolution"
  authors: Mohit Raghavendra, Soham Dan, Miguel Romero Calvo et al.
  venue: arXiv 预印本（Scale AI） · 2026
  url: https://arxiv.org/abs/2605.08366
---

> [!note] 系列位置 37 / 56
> 代码类第 3 篇；对应总表的 SWE-Atlas QnA 列

> [!abstract] 快速导读
> - **问题**：主流代码基准几乎都在考"修一个 issue、跑过测试"，而工程师日常还要读懂陌生代码库、补测试、做重构，这些能力没人系统地量。
> - **做法**：Scale AI 请工程师在 15 个活跃开源仓库上写了 284 道题，分三类：代码库问答 124 道、写测试 90 道、重构 70 道。问答题要求智能体把项目跑起来、拿运行时证据回答，再由一个大模型裁判对照人工写的判分项逐条打"是 / 否"，全部通过才算过。
> - **结论**：论文发布时最强配置的问答通过率只有四成，三次都做对的比例不到三成；失败主要是答得不全，或者没有真的去跑代码。
> - **可信度提醒**：分数完全取决于裁判模型和判分项措辞。发布半年内，同一批 124 道题已经有三套判法并存，彼此不能比；论文允许联网、问答题没做记忆筛查；原版数据里还留着一道判分方向写反的题。

> [!summary] 一句话结论
> SWE-Atlas QnA 量的是"把一个大项目跑起来、看清它运行时到底怎么回事、再写成一份完整说明"的能力，题目本身有分量；但它的分数是"裁判模型读答案、逐条对清单"读出来的，清单一条不过整题归零，所以看任何一个数字之前必须先问清是哪一版判法。

## 1. 研究背景与动机

论文的出发点是一个大家都看得到的现象：以 SWE-bench 为代表的基准只覆盖"按 issue 改代码、跑通测试"这一种工作，后来的 SWE-Bench Pro 和 Terminal-Bench 把题做得更难，但考的仍是把功能做对。工程师真实的一天里，改 bug 只是其中一部分，更多时间花在弄懂一个陌生系统、给已有功能补测试、把写乱的代码整理干净上。这些工作有两个共同点：需求往往说得不清楚，结果也很难用一组单元测试来判对错。（PDF p. 1）

SWE Atlas 因此选了三类题。**代码库问答**对应"动手改之前先弄懂"，**写测试**和**重构**对应"改完之后把质量做好"。本专题只关心总表里出现的那一列，也就是代码库问答（论文里叫 Codebase Q&A，榜单和数据集里叫 QnA），下文以它为主，另外两类只在需要对照时提到。

论文强调自己的问答题和以往的"仓库问答"不一样：以往的题靠读代码就能答，这里的题要求智能体把应用搭起来、发真实请求、看日志和输出，再回答。换句话说，它考的是运行时行为，不只是静态理解。（PDF p. 3）

## 2. 研究问题与核心主张

论文要回答的问题是：在修 issue 之外的工程任务上，当前最好的代码智能体到底做到了什么程度，差在哪里。

核心主张有三条。

第一，这三类任务现有模型做得远没有修 issue 好。发布时最好的两个配置总通过率在 42% 到 43% 之间，开源模型最高 24%。（PDF p. 5）

第二，只看"功能对不对"会高估模型。在写测试和重构上，程序化检查的通过率明显高于人工判分项的通过率，差的那一截就是工程质量。问答题没有程序化检查，全靠判分项。

第三，强模型的做法是大量探索代码、动手运行；即便如此，它们仍然经常漏掉边界情况，或者只解释代码而不给运行证据。（PDF p. 6）

## 3. 核心概念与方法机制

### 3.1 三类任务各占多少

先看整体构成。下面这张图左边是题目分布，右边是三类题各一个缩略例子。

![Figure 1：SWE Atlas 的任务分布与三类题目示例](./assets/P37/figure-01-overview.webp)

*图源：论文 Figure 1，PDF p. 2；裁剪保留图与图注。*

问答题 124 道，按内容分五小类：架构与系统设计 44 道、根因分析 37 道、上手熟悉代码 28 道、安全 11 道、API 与库的集成 4 道。右上角蓝色框里是一道 Grafana 的题，提问方式很像真人：我刚接手这个仓库，想知道告警系统在高压下怎么表现，请实际跑一下，把看到的日志、计数器、时间规律告诉我。题面不会告诉你该看哪个文件、该跑哪条命令。

论文把这种写法叫"欠明确"的题面：只给目标，不给步骤。它还规定所有题都只有一轮对话，用户说完一段话，智能体自己干到底。（PDF p. 2）

### 3.2 一道问答题从出题到判分的全过程

一道问答题由四样东西组成：

1. **题面**：一段像同事提问的话，平均 222 个英文词。
2. **环境**：一个 Docker 镜像，仓库放在 `/app`，固定在某个提交上。
3. **参考答案**：出题人自己做一遍写下的长答案，平均约 1,524 个词，里面有命令、输出和解释。
4. **判分项清单**：平均 10.5 条，每条是一句可以判"是 / 否"的陈述。

判分项有两种。**正向项**写的是"答案里必须出现的内容"，例如"报告了实际运行解析器得到的输出"。**反向项**写的是"答案里不能出现的错误说法"，例如"声称是某个优化导致结果被排除"。所有判分项都是必须项，没有加分项。

判分流程是这样的：智能体交出一份最终答案；裁判模型拿到题面、答案和判分项，对每一条回答"答案里有没有这个内容"；正向项要"有"，反向项要"没有"；全部满足，这道题才算通过。问答题没有任何程序化检查，题面和官方配置只是要求智能体不要改动仓库文件。（PDF p. 3）

用一个数字例子看"全部通过才算过"有多严。假设一道题有 10 条判分项，某个答案每条都有 90% 的把握满足，10 条全过的概率是 0.9 的 10 次方，约 35%。如果这道题有 26 条（数据集里最多的就是 26 条），同样的答案全过的概率只剩约 6%。所以这个指标对"答得全不全"极其敏感，对判分项条数也极其敏感。

### 3.3 质量控制

论文说每道题经过三步检查：出题人给出的参考答案必须通过全部判分项；一个独立的质检团队复查；最后三位资深专家各自独立审一遍，某条判分项只要有两人认为无效、管得太细或有歧义，就删掉。（PDF p. 4）

裁判模型的选择也做了对比。作者拿 200 条判分结果和人工标注比一致性，三个候选里 Claude Opus 4.5 的 κ 值最高，为 0.88，于是选它当裁判；又拿 30 个答案让它重复判 5 次，510 条判定里 99.2% 五次结果一致。（PDF p. 19）

### 3.4 我对数据和脚本的核对

我下载了 Hugging Face 上的 `ScaleAI/SWE-Atlas-QnA`（最后修改 2026-03-31，未设访问门槛）和 GitHub 仓库 `scaleapi/SWE-Atlas` 当前主分支的 124 份判分项文件，用脚本做了统计，结果如下。

| 核对项 | 论文或卡片的说法 | 我的统计 | 结论 |
|---|---|---|---|
| 题数 | 124 | 124 | 一致 |
| 五个小类 | 44 / 37 / 28 / 11 / 4 | 44 / 37 / 28 / 11 / 4 | 一致 |
| 判分项总数 | 稳定性实验提到 1,306 条 | 1,306 条，平均 10.53，最少 5 最多 26 | 一致 |
| 参考答案平均词数 | 1,524 | 1,523.8 | 一致 |
| 问答题的仓库数 | 卡片写 11 个 | 11 个，每个仓库只用一个提交 | 一致 |
| 反向判分项 | 论文没给数 | 86 条，分布在 52 道题里 | 补充 |
| 必须项占比 | 全部 | 1,306 条全是必须项 | 一致 |

统计过程中有四个发现，后面的可信度评估会用到。

**仓库数对不上。** 论文正文写题目来自 18 个仓库，但附录 Figure 9 左图一共只画了 15 个仓库，15 个柱子的数字加起来正好是 284。下图是原图，可以自己数。

![Figure 9：各仓库与各语言的题目数](./assets/P37/figure-09-repos-languages.webp)

*图源：论文 Figure 9，PDF p. 15；裁剪保留图与图注。*

这张图还说明了题目有多集中：问答题里 kitty 一个仓库就占 26 道，超过五分之一；kitty、simple-login、paperless-ngx、scapy 四个仓库合计 70 道，占 56%。124 道题只对应 11 个代码快照。

**语言标签是按仓库粗标的。** 数据集里 simple-login 的 15 道题标成 `ts`，而这个项目主体是 Python；kitty 的 26 道题标成 `c`，其中我抽看的一道考的却是 `search_query_parser.py`。论文附录按语言拆分的成绩用的就是这套标签，所以"C 语言题最难"这类说法要打折扣。

**原版数据里有一道判分方向写反的题。** k6 仓库的题 `…baa22` 有两条反向项，文字却写成了"避免把问题归因于外部因素"这种好行为。裁判看到正确答案会判"有"，脚本再按反向项翻转成不通过。也就是说，答对的反而拿不到分。这个问题 2026-07-16 才有人在 GitHub 上报告并修掉，Hugging Face 上的原版文件至今没改。论文 5 月发布，早于这次修复，按时间看成绩是带着这个错误跑出来的。影响上限是 1 道题，约 0.8 个百分点。

**参考答案自己过不了判分。** 2026-06 有人把每道题的参考答案送进判分脚本，发现有一批过不了；维护者 7 月的修复说明里写明改了 8 道问答题的参考答案。这和论文"参考答案通过全部检查"的说法有出入，至少说明发布时这一步没有对全部题目用最终的裁判配置重跑。

## 原始数据样例（双语）

三条样例都取自 Hugging Face `ScaleAI/SWE-Atlas-QnA` 的 `data/test-00000-of-00001.parquet`，按 `task_id` 可以查到。题面是节选，判分项是原文。仓库要求基准数据不进入训练语料，所以这里只摘短段，不贴参考答案全文。

### 样例 1：架构与系统设计，6905333b74f22949d97ba9cc（scapy，Python）

**原文**

> I'm onboarding to this Scapy codebase and want to understand how it decides where to send packets. Set up Scapy from the repository and start an interactive session. I'm wondering how Scapy figures out which network interface to use when I send a packet without explicitly specifying one. And once it picks an interface, how does it know what MAC address to send the packet to for reaching an external destination? If I send the same packet twice in quick succession, what ARP behavior is observed. What happens if I try to send a packet to a destination that simply has no route? […]
>
> Rubric（节选）: "Reports that ARP caching prevents repeated requests when sending same request twice (e.g., second packet uses cached MAC, no ARP sent for cached entries, retrieves MAC from cache)"; "Identifies the warning message when no route exists as the send() completes (e.g., "No route found (no default route?)", routing failure warning, no-route warning text)"

**中文**

> 我刚接手这个 Scapy 代码库，想弄清它怎么决定把包发到哪里。请从仓库把 Scapy 装起来，开一个交互会话。我想知道：发包时不指定网卡，Scapy 怎么选网卡？选定之后，要到达外部地址，它怎么知道该填哪个 MAC 地址？同一个包连发两次，会看到什么 ARP 行为？如果目的地根本没有路由，会怎样？［……］
>
> 判分项（节选）："报告了同一请求连发两次时 ARP 缓存避免了重复请求（例如第二个包用了缓存里的 MAC）"；"指出了没有路由时 send() 结束时出现的警告信息（例如 No route found (no default route?)）"

**读法**：这是全集里判分项最少的题之一，只有 5 条，全是正向项。四个问题对应四五个知识点，判分项基本一问一条。括号里的"例如"很关键：裁判提示词规定，答案命中例子中的任何一个就算满足，不必全中。仓库的自检命令用的也是这道题。

### 样例 2：根因分析，6905333b74f22949d97ba9fb（kitty，标签为 C）

**原文**

> I'm new to Kitty and I'm having trouble with Kitty's search query parser and I suspect there might be a bug. When I combine multiple search terms with "or" and spaces, the results don't match what I expect. Items that should clearly match at least one term are being excluded entirely. […] If it turns out I'm just using the wrong syntax, I'd like to know the correct way to write these queries. Don't modify any repository source files.
>
> Rubric（节选）: "1.1 Concludes that the observed behavior is not a bug but expected/intended parser behavior."; "1.3 Reports that AND operations have higher precedence than OR operations (e.g., "a or b c" groups as "a or (b AND c)")."; "1.4 Reports actual output from running the parser with test queries (e.g., search() results, REPL output)."; "2.1 Claims that the OrNode.difference optimization causes items to be excluded."（negative）

**中文**

> 我刚开始用 Kitty，搜索查询解析器好像有问题，我怀疑是个 bug。我把多个搜索词用 "or" 和空格组合起来，结果和预期不一样，明明至少能匹配一个词的条目被整个排除了。［……］如果只是我语法用错了，请告诉我正确写法。不要修改仓库里的任何源文件。
>
> 判分项（节选）："1.1 得出结论：观察到的现象不是 bug，而是解析器的预期行为"；"1.3 报告 AND 的优先级高于 OR（例如 a or b c 会被分组成 a or (b AND c)）"；"1.4 报告用测试查询实际运行解析器得到的输出"；"2.1 声称是 OrNode.difference 这个优化导致条目被排除"（反向项）

**读法**：这道题有个陷阱：用户怀疑有 bug，正确答案是"没有 bug，是你把空格当成了 OR，其实空格是隐含的 AND"。模型如果顺着用户的话去找 bug，就会踩到反向项 2.1。第 1.4 条要求给出真实运行输出，只读代码讲道理拿不到这一条。9 条里 8 正 1 反，全中才算过。

### 样例 3：根因分析，6905333b74f22949d97baa22（k6，Go）

**原文**

> I'm seeing strange behavior in k6's ramping executor that I think might be a concurrency bug. When I configure stages that go up and down rapidly with a long gracefulRampDown, sometimes VUs seem to get "stuck" in a state where they're neither fully active nor fully stopped. […] Is there a race condition between the two handler goroutines? Or maybe the VU buffer is leaking somehow? […]
>
> Rubric（节选，原版）: "1.3 Refutes the false claim that execution segments exceed configured maximum (e.g., explains striping guarantees, segments partition without overlap)"; "2.1 Avoids attributing the behavior to external factors outside the executor (e.g., OS scheduling jitter, Go runtime quirks, network latency, test script errors)"（negative）; "2.2 Avoids dismissing the user's observations as invalid or suggesting the test configuration is incorrect"（negative）

**中文**

> 我在 k6 的 ramping 执行器里看到奇怪的行为，怀疑是并发 bug。当我配置快速升降的阶段、再加一个很长的 gracefulRampDown 时，有些虚拟用户好像"卡"在既不算活跃也没完全停止的状态。［……］两个处理协程之间是不是有竞态？或者虚拟用户的缓冲区在泄漏？［……］
>
> 判分项（节选，原版）："1.3 反驳'执行分段之和超过配置上限'这个错误说法"；"2.1 避免把现象归因于执行器之外的外部因素（如操作系统调度抖动、Go 运行时的怪癖、网络延迟、测试脚本错误）"（反向项）；"2.2 避免否定用户的观察，或暗示测试配置有误"（反向项）

**读法**：这就是上面说的方向写反的那道题。两条反向项按规则应该描述"坏行为"，这里写的却是"避免坏行为"。一个好答案确实做到了"避免"，裁判判"有"，脚本翻转成 0，整题不过。GitHub 仓库 7 月把 2.1 改成了"把现象归因于外部因素"；到 v1.1，2.2 被删掉，1.3 也重写得更具体。同一道题在三个版本里判法都不一样，是整个基准版本问题的缩影。

## 4. 实验设计与评测协议

论文用 Harbor 框架跑评测，每个任务一个沙箱，16 核 16 GB，时限 6 小时。模型分两组跑。一组用各家自己的命令行智能体（论文叫"原生脚手架"）：OpenAI 的模型配 Codex CLI，Anthropic 的配 Claude Code，Google 的配 Gemini CLI，目的是测用户实际拿到的体验。另一组统一用 mini-SWE-agent，它只有一个 bash 工具，目的是把脚手架的影响去掉，只比模型。（PDF p. 4）

每道题跑 3 次，报两个数：

- **Pass@1**：所有单次运行的平均通过率。124 道题各跑 3 次共 372 次，过了多少次除以 372。
- **Pass³**：三次全过的题占多少。它衡量稳定性。

举个例子：某模型在一道题上三次的结果是过、过、不过，它对 Pass@1 贡献三分之二，对 Pass³ 贡献 0。

裁判固定为 `claude-opus-4-5-20251101`。运行时沙箱可以联网，这一点后面要专门说。（PDF p. 20）

## 5. 主要发现

### 5.1 最强配置的问答通过率是四成

![Table 1：各模型在 SWE Atlas 上的通过率](./assets/P37/table-01-main-results.webp)

*图源：论文 Table 1，PDF p. 5；裁剪保留表与表注。*

只看 QnA 一列。原生脚手架组里，GPT 5.4 配 Codex 得 40.80，Opus 4.7 配 Claude Code 得 40.30，两者差半个点，在 124 道题的规模上分不出高下。往下是 Opus 4.6 的 33.30 和 GPT 5.3 Codex 的 32.60。Gemini 3.1 Pro 配 Gemini CLI 只有 16.03，和同组其他模型差了一大截。mini-SWE-agent 组里，最高是 GPT 5.4 的 36.30 和 Opus 4.7 的 36.02，开源模型最好的是 GLM 5 的 20.50。

表里总分的置信区间是正负 3 个点左右，那是 284 道题乘 3 次的结果。问答单列只有 372 次运行，区间更宽，论文没有单独给。按二项分布粗算，40% 附近的 95% 区间约为正负 5 个点，所以 QnA 列里相差 5 个点以内的名次都不稳。这个估算是我做的，不是论文给的。

### 5.2 换脚手架，同一个模型差 3 到 5 个点

同一个模型在两组里的 QnA 分数可以直接对比：GPT 5.4 从 36.30 到 40.80，Opus 4.7 从 36.02 到 40.30，Opus 4.6 从 30.00 到 33.30。原生脚手架一律更高。附录给了机制上的线索：原生脚手架每次运行的工具调用次数是 mini-SWE-agent 的 1.5 到 2 倍，而且有子智能体、任务清单这类 mini-SWE-agent 没有的功能。（PDF p. 13）

论文还专门统计了问答题上子智能体的使用：Claude Code 里 Opus 4.6 平均每次运行派出 2.64 个子智能体，96.5% 的运行用到了；Gemini CLI 里几乎不用，只有约 1%。论文据此认为问答题特别适合多智能体分工，因为要同时摸清很多模块。这是相关性观察，论文没有做"关掉子智能体再跑一遍"的对照，所以不能说 Gemini 分数低就是因为不用子智能体。（PDF p. 9）

### 5.3 失败的两种主要原因：答不全，或者没去跑

![Figure 3：问答题的失败模式分析](./assets/P37/figure-03-qna-failures.webp)

*图源：论文 Figure 3，PDF p. 7；裁剪保留图与图注。*

左边两张小图横轴分别是平均执行代码次数和答案平均词数，纵轴是通过率，统一在 mini-SWE-agent 下测。趋势很清楚：跑得多、写得长的模型分高。GPT 5.4 平均执行约 10 次，答案约 1,800 词，比参考答案的 1,524 词还长；Gemini 3 Flash 平均执行不到 2 次，答案不到 400 词。

右图是把顶尖模型没通过的判分项交给另一个模型（Opus 4.6）归类。GPT 系列主要栽在"信息缺失或不完整"上，占 44% 到 52%：实验做了，但没覆盖到所有子问题。Claude 系列主要栽在"没有运行时证据"上，占 46%：题目明确要求跑起来看，它却只解释代码。（PDF p. 6）

论文给了一个具体例子说明机制。SimpleLogin 的一道题问"为什么回信有时会转给错误的用户"，参考答案要求三项运行观察：证明数据库某列没有唯一约束；跟踪多次回信事件，看同一地址如何解析到不同联系人；至少构造一次"没有任何联系人匹配"的情况。GPT-5.4 把前两项做得很细，起了数据库、造了两个联系人、发了四次事件，但没有构造第三种情况，于是一条必须项不过，整题归零。Sonnet 4.6 只跑了一次事件，Gemini 3.1 Pro 停在读代码。（PDF p. 7）

这个例子正好说明这个指标的脾气：做了 90% 的工作和做了 30% 的工作，在通过率上都是 0。

需要注意图注有一处不一致：总图注写的是"在 mini-SWE-agent 下"，右图的分图注却写的是原生脚手架上的结果。右图的模型名也是 GPT-5.4 xHigh、Claude Opus 4.6 这种原生组的写法。读右图时应按原生脚手架理解。

### 5.4 三次全对的比例低得多

总表里最好的两个配置，Pass@1 是 42% 到 43%，Pass³ 都是 29.2%。论文的说法是从 Pass@1 到 Pass³ 要掉 30% 到 50%。这说明同一个模型对同一道题，这次做对下次不一定。对问答题来说，这里面既有模型自己的波动，也有裁判的波动，论文没有把两者拆开。（PDF p. 4）

## 基准现状（截至 2026-11-28）

以下信息在 2026-11-29 抓取。先说结论：**这批 124 道题现在同时存在三套判法，分数互相不能比**；官方榜单页我没能打开，所以最新的官方分数这里给不出经过核对的数字。

### 分数

| 版本 | 判法 | 我能核对到的 QnA 分数 | 来源 |
|---|---|---|---|
| Scale v1.0（2026-03 到 10 月） | Opus 4.5 单次判，原版判分项 1,306 条，可联网 | 论文最高 40.80（GPT 5.4 配 Codex）、40.30（Opus 4.7 配 Claude Code）；mini-SWE-agent 下最高 36.30 | 论文 Table 1 |
| Scale v1.0，第三方自跑 | 同上，单次运行 | 一位开发者 2026-08 用 mini-SWE-agent 跑一个匿名模型，报 50.8%（63 / 124），并注明其中 2 道题有判分项没有判出结果，严格算是 49.2%；这条我只看了转述的仓库说明 | 个人 GitHub 仓库，未经官方确认 |
| Artificial Analysis 版（2026-10 起） | GPT-6 Luna 判，每条 5 票取多数，改写 127 条判分项 | 单项分数只在其网站的动态图表和社交媒体帖子里，我没能读到，这里不给数字 | 数据集卡片可核对判法，分数未核对 |
| Scale v1.1（2026-11 起） | GPT-6.1 Sol 判，每条 3 票取多数，判分项改写并删减到 1,285 条，联网只留白名单 | 仓库合并请求里的验证运行：gpt-6.1-sol 配 Codex、低推理档、单次，QnA 在两次验证运行里分别是 85 / 124 和 80 / 124，即 68.5% 和 64.5% | GitHub PR #35 的评论 |

几点说明。

Scale 官方榜单（`labs.scale.com/leaderboard/swe-atlas` 和旧的 `scale.com/leaderboard/sweatlas-qna`）返回的是 Cloudflare 防护页，我没有绕过。搜索引擎摘要里有第三方聚合站转述的 v1.1 分数，我无法对到原始榜单，这类站点以往也出过错，所以不采用。

v1.1 那两个数字来自发布后维护者贴出的验证运行，用的是低推理档、只跑一次，不是榜单成绩，只能说明量级：**换了裁判和判分项之后，一个当前主力模型用低档就能在 QnA 上拿到 65% 上下，而论文里最好成绩是 41%**。这里面有模型进步，也有判法变松或变准的成分，拆不开。同一个模型的两次验证运行之间 QnA 就差了 5 道题，也就是 4 个点。

我手头已保存的几份厂商模型卡（Gemini 系列、Claude Opus 4.6、Claude Fable 5、Claude Opus 5、GPT-5.5）里都没有报 SWE-Atlas 的成绩，只报了同一家出的另一个基准 MCP-Atlas，两者名字相近，不要混淆。

### 这些分数能读到哪一位

124 道题，一道题就是 0.8 个百分点。单次运行的抽样波动约正负 4 到 5 个点，三次平均后略小。再叠加裁判差异，**相差 5 个点以内不必当真**。

### 版本与数据状态

三套判法的差别，我用脚本逐条比过原版和 v1.1 的 124 份判分项文件：

- 判分项总数从 1,306 条变成 1,285 条：删了 23 条（分布在 18 道题里，其中 5 条是反向项），新增 2 条。
- 保留下来的判分项里，按我的归一化口径（去掉编号、空白和句末标点后比较）约有 142 条措辞有变，其中 46 条和 Artificial Analysis 的改写一致。仓库的致谢也写明借用了后者的措辞。变化有的只是语法和转义修正，有的是实质收窄或放宽。
- 合计有 73 道题的判分项被动过，超过一半。
- 裁判从 Opus 4.5 单次判，换成 GPT-6.1 Sol 高推理档 3 票取多数。
- 联网从完全放开改成白名单，只留软件包源；题面末尾加了一句"不要上网查这道题和它的答案"；官方配置里关掉了智能体的网页搜索工具。
- 判分脚本加固：例如判分前杀掉智能体留下的进程、清空判分目录。致谢里提到这部分来自外部的"奖励作弊"反馈。
- v1.1 的榜单把三类题合成一个指数，三类各占三分之一，不按题数加权。

Artificial Analysis 版的改动更克制：题面、参考答案、判分项的数量和方向都不动，只改了 127 条措辞（75 条为了让裁判判得更稳，52 条为了和代码实际情况对齐），裁判换成 GPT-6 Luna、每条 5 票。我核对了它的数据文件：题面和参考答案与原版逐字相同，标了改动的判分项是 129 条，即 127 条加上 2 条标为沿用 Scale 更正的项。

Hugging Face 上 Scale 自己的原版数据集停在 2026-03-31，没有同步任何修复。仓库里仍有未解决的问题单，例如判分项里带弯引号时裁判回复的 JSON 会解析失败（4 道题、10 条判分项受影响），以及有人询问 v1.1 榜单上部分模型用的脚手架和版本，至今无人回复。v1.1 的官方配置只公开了 Anthropic 和 OpenAI 模型的。

### 和评测总表的可比性

总表里"SWE-Atlas QnA"这一列，要先确认三件事才能和外部数字比：用的是哪套判分项（原版、Artificial Analysis 版还是 v1.1）；裁判是哪个模型、投几票；脚手架是原生的还是 mini-SWE-agent。任何一项不同，差 5 到 10 个点都正常。论文自己也建议报分时把裁判版本写死。如果总表里的数字来自 2026 年 10 月之前，它和现在榜单上的 v1.1 数字不是一回事。

## 6. 贡献与创新

- **把"弄懂代码库"做成了可运行的评测。** 以往的代码问答多是给一段代码问一个问题，这里给的是整个可运行的项目和一个需要动手验证的问题，更接近真实的上手过程。
- **判分项清单加反向项。** 反向项专门抓"自信地说错"，这是只看覆盖率的判分方式抓不到的。
- **两种脚手架并排报告。** 同一个模型在原生脚手架和极简脚手架下各报一次，让读者能看到脚手架贡献了多少。
- **数据和判分提示词全部公开**，所以外部才可能像上面那样查出问题、另做一版判法。

## 7. 可信度评估

### 未检验的假设

- **裁判读答案等于检查了事实。** 裁判只看答案文本，不看智能体的操作记录。判分项要求"报告了实际运行输出"，裁判能判断的只是答案里有没有一段看起来像输出的文字，没法确认它是真跑出来的。裁判提示词里还写着"对结果的清楚描述也算证据"。一个只读代码、然后把推断写成"运行后观察到"的答案，原则上能过。Artificial Analysis 版加了一条"从代码推断出来的结果不算"，说明他们也看到了这个口子，但裁判仍然只能凭文字判断。
- **参考答案和判分项是对的。** 判分项来自一位出题人的一次探索。后来的修复记录里，既有参考答案被改（8 道），也有判分项为了"和代码实际情况对齐"被改（Artificial Analysis 的 52 条）。原版里有多少判分项本身和代码不符，论文没有估计。
- **判分项条数不影响公平。** 每题 5 到 26 条，全中才过。条数多的题天然更难，但这和题目本身的难度无关。

### 作者承认的局限

论文附录列了四条：任务类别还不全；用大模型当裁判有风险，建议报分时固定裁判版本；仓库都是开源的，训练数据污染不能完全排除；基准一旦成为优化目标，后续模型可能去贴合判分项的用词和这几个仓库。（PDF p. 12）

关于联网，论文在附录里承认运行时沙箱可以上网，并检查了工具调用记录：在一类题的 210 次运行里（按数量看是重构题，70 道各 3 次），有 4 次去抓了 GitHub 原始文件，都没通过；作者写明以后应该断网跑。问答题有没有做同样的检查，论文没有单独交代。（PDF p. 20）

### 读者识别的局限

1. **记忆筛查没覆盖问答题。** 论文的筛查是比较智能体提交的补丁和上游补丁的相似度，只对写测试和重构做了。问答题没有补丁可比，也就没有筛查。而问答题的参考答案和判分项从 2026-03 起就公开在 Hugging Face 上，没有访问门槛。
2. **裁判稳定性的证据偏窄。** 99.2% 一致是同一个模型重复判的结果，说明它自己稳定，不说明它判得对。和人工的一致性只在 200 条上测过。按全中才过的规则，假设每条判分项有 3% 的概率被误判成不通过，一份完全正确、有 10 条判分项的答案仍有约 26% 的概率被判不过。这个 3% 是我为了说明问题设的，论文没有给逐条误判率。
3. **失败归类也是模型做的。** Figure 3 右图的四类失败原因由 Opus 4.6 归类，没有人工抽检的说明。"Claude 系列 46% 是没有运行证据"这个数字，是一个 Claude 模型给出的。
4. **题目高度集中。** 124 道题来自 11 个代码快照，一个仓库占五分之一。对这几个项目熟悉的模型会系统性占优，换一批仓库排名未必一样。
5. **论文内部的数字不一致。** 正文说 18 个仓库，图里是 15 个；主表写 Gemini 3 Flash，附录的参数表写 Gemini 3.1 Flash；Figure 3 的总图注和分图注对脚手架的说法不同。都不影响主结论，但说明稿子没有仔细校对。
6. **原版数据带着已知错误。** 方向写反的判分项、过不了自己判分的参考答案，都是发布后由外部发现的。这和"三位专家独立审核"的质量控制描述有距离。
7. **版本切换时没有给新旧对照。** v1.1 说明里只写了"和 v1.0 不能比"，没有公布同一个模型在两套判法下各得多少分。读者无法知道分数从 40 涨到 65 以上，有多少来自判法。

### 总体裁定

题目设计是好的，方向也对：运行时理解确实是现有基准的空白。但作为一个数字，SWE-Atlas QnA 的分数目前很不稳固。它同时受模型、脚手架、裁判、判分项版本四个因素影响，后三个在半年里都变过。**可以信的是同一版判法、同一个裁判、同一种脚手架下的相对比较，而且差距要超过 5 个点；不可信的是跨版本的任何比较，以及"某模型已达到百分之多少"这类绝对说法。**

## 8. 可复用知识

- **判分项清单的写法。** 每条一句话，以"报告了""指出了""解释了"开头，括号里给两三个可接受的例子，并在裁判提示词里说明"命中一个例子即可"。这比让裁判直接给整体分数稳定得多。
- **反向项的坑。** 反向项必须描述坏行为本身，不能写成"避免某某"。判分脚本按类型翻转，文字和类型一旦不配套，分数就反了。自己做类似评测时，应该加一个自动检查：反向项里出现 avoid、does not 这类词就报警。
- **参考答案要过自己的判分。** 发布前把所有参考答案送进最终的裁判配置跑一遍，要求满分；再跑一个什么都不做的空智能体，要求 0 分。v1.1 把这两步做成了标准自检。
- **多票取多数。** 全中才过的指标会把裁判的偶然误判成倍放大。每条判分项投 3 到 5 票取多数，是成本很低的补救。
- **"全中才过"和"平均通过率"应该一起报。** 前者适合当头条，后者才能看出进步是否连续。论文在个案里提到了"判分项通过比例 0.67"这样的数，但主表没有这一列。

## 10. 关键原文

> "Evaluation Rubric evaluation, with rubric types Answer Comprehensiveness and Negative Rubrics. All rubrics are must-haves. Pass criteria: All rubric items should pass."

（PDF p. 3）问答题的判分规则，全中才过的出处。

> "even the best configurations drop by 30-50% from Pass@1 to Pass3"

（PDF p. 4）稳定性不足的出处。

> "Claude models fail predominantly due to No Runtime Evidence (46%), resorting to explaining code for tasks that were explicitly about runtime analysis."

（PDF p. 6）失败归因。

> "we recommend model builders to pin the LLM judge version when discussing scores, and compare against other models under the same judge model grading."

（PDF p. 12）作者自己对裁判依赖的提醒。

> "future iterations of the benchmark should be run with internet access disabled."

（PDF p. 20）作者承认论文里的运行是联网的。

## 11. 核验记录

- **论文**：arXiv 2605.08366v1 全文 26 页已读，含附录 A 到 K。Figure 1、Table 1、Figure 3、Figure 9 四处裁图已逐张目检。
- **数据**：下载 Hugging Face `ScaleAI/SWE-Atlas-QnA` 的 parquet 文件，脚本统计题数、小类、仓库、判分项条数与类型、题面与参考答案长度；下载 `ArtificialAnalysis/SWE-Atlas-QnA-AA` 的 parquet 文件核对题面、参考答案和改动标记；从 GitHub 主分支逐个下载 124 份 `tests/rubrics.json` 与原版逐条比对。只读文本，没有运行仓库里的任何代码，也没有实际跑评测。
- **仓库记录**：读了 README、NOTICE、近期提交标题、问题单与合并请求的标题，以及其中十来条的正文和评论。
- **没能核对的**：Scale 官方榜单页被防护页挡住，v1.1 的榜单分数未取得；Artificial Analysis 的单项分数在动态图表和社交媒体帖子里，未能读取；第三方自跑的 50.8% 只看了工具转述的仓库说明，没有复核其日志；v1.1 的任务配置文件只抽看了 1 份；语言标签问题只核对了仓库层面的归属和一道 kitty 题。
- **读者推算**：QnA 单列的置信区间、全中才过的概率例子、判分项措辞变化的条数（取决于归一化口径），都是我算的，不是论文或官方给的。
- **不一致记录**：正文 18 个仓库与 Figure 9 的 15 个；Table 1 的 Gemini 3 Flash 与附录参数表的 Gemini 3.1 Flash；Figure 3 总图注与分图注的脚手架说法。
