---
title: "GDP.pdf: Benchmarking Grounded Multimodal Reasoning over Professional PDF Documents"
type: paper
order: 31
summary: GDP.pdf is a small, tricky set of tasks that require reading professional PDFs and delivering against a checklist, chosen where frontier models fail; its score depends first on who ran it, how the PDFs were fed in and who judged, and only then on the model…
summaryZh: GDP.pdf 是一份小而刁钻的“读专业 PDF、按清单交付”的题库，题目是照着前沿模型的错处挑的；它的分数先取决于谁跑的、怎么喂的 PDF、谁当裁判，其次才是模型…
date: 2026-11-28
lang: zh
tags:
  - 长上下文
paper:
  title: "GDP.pdf: Benchmarking Grounded Multimodal Reasoning over Professional PDF Documents"
  authors: Suhaas Garre, Emily Ritchie, Sushant Mehta, Edwin Chen
  venue: KnowledgeMR Workshop @ CVPR 2026，非存档（Surge AI）
  url: https://arxiv.org/abs/2607.11192
---

> [!note] 系列位置 31 / 56
> 长上下文类第 3 篇；对应总表的 GDP.pdf（All-pass、Criterion Pass）列

> [!abstract] 快速导读
> - **问题**：真实工作里的文档是 PDF：保单、图纸、财报、员工手册。决定答案的往往是一条脚注、一个除外条款、图例里的一个符号。已有的文档问答题库要么文档太干净，要么用字面重合判分，量不出模型在这些地方会不会出错。
> - **做法**：数据标注公司 Surge AI 请各行业从业者拿自己工作里的 PDF 出题，共 100 道，分 10 个行业。每道题配一份由若干条“是或否”检查项组成的清单，裁判模型逐条判。主指标是 All-pass：一次作答要把清单上每一条都做对才算通过。题目只收“至少两个前沿模型犯了大错”的。
> - **结论**：论文（2026-07）里 17 个模型最高 30.7%。到 2026-11-29，同一批题有两个榜：Surge 官方榜最高 56.4%，Artificial Analysis 的榜最高 33.4%。同一个模型在两个榜上的分数差一倍左右，原因是喂 PDF 的办法和裁判都不一样。
> - **可信度提醒**：只有 100 道题，抽样误差约 ±9 分。论文没有给题库统计、裁判和人的一致率、人类基线、分项数字。官方脚本把裁判判不出来的作答从分母里去掉；数据集论文说已公开，我匿名访问时返回 401。读这一列的分数，先问是谁家的口径。

> [!summary] 一句话结论
> GDP.pdf 是一份小而刁钻的“读专业 PDF、按清单交付”的题库，题目是照着前沿模型的错处挑的；它的分数先取决于谁跑的、怎么喂的 PDF、谁当裁判，其次才是模型，两个榜的数不能混着看，同榜内差 10 分以内也不要解读。

## 1. 研究背景与动机

前两篇长上下文基准考的都是纯文本：把文档转成文字塞进提示词。真实办公场景里，文档是带版式的 PDF，信息有一部分在表格的列对齐、图上的曲线、页脚的小字里，转成文字就丢了或者乱了。

作者认为已有的文档理解题库有三个不足。一是题材偏学术或偏网页，离保险理赔、施工图、租约这些日常文书远。二是判分多用字面重合度，回答里列的公司名和标准答案几乎一样，只是多了一家被脚注排除的公司，重合度照样很高。三是题目没有针对模型的弱点挑，强模型的分数已经很高，看不出部署时会在哪里出事。（PDF p. 1–2）

Surge AI 是一家做数据标注和模型评测的公司，手里有各行业的标注者。这篇论文就是用这批人出题：让他们拿自己上班时真会问助手的问题来考模型。名字里的 GDP 取的是“支撑经济活动的文书工作”的意思。论文在研讨会上录用时的标题是 PDFParse，后来改成现在的名字。

## 2. 研究问题与核心主张

研究问题：把一份真实的专业 PDF 和一个从业者的问题交给模型，它能不能给出每个要点都对、而且没有多说错话的回答。

主张有四条：

1. **最强的模型也只通过不到三分之一的题。** 17 个模型的 All-pass 在 2% 到 30.7% 之间。
2. **失败集中在“小而局部”的证据上。** 脚注、除外条款、图例符号、对数坐标图上的一个点、跨页表格。
3. **模型的先验知识会压过文档。** 文档写的和常识不一样时，模型常按常识答。
4. **这个分数回答的是“下限”问题。** 模型每次都能做对的有多少，而不是它最多能做多难的题。

第 1 条在论文发布时成立，现在已经不成立：Surge 自己的榜上最高到了 56.4%。第 2、3 条只有案例，没有数字。第 4 条要和选题办法一起读：题目是专门挑前沿模型做错的，分数低有一部分是挑出来的，作者自己也承认这一点。

## 3. 核心概念与方法机制

### 3.1 一道题长什么样

一道题有六样东西：一份 PDF、一个问题、一份检查清单、一个参考答案、行业标签、能力标签。参考答案只在写清单时用，评测时谁也看不到它。

检查清单（论文叫 rubric）由若干条原子检查项组成，每一条只问一件事，答案只有通过或不通过。检查项有两种：

- **应当包含的**。比如“回答应当给出变压器的零件号 60536”。
- **不应当出现的**。比如“回答不应当把图纸上没有的街道名写进去”。

第二种是这份题库的特点。模型为了显得周全多写几句，写错了、写了文档里没有的东西，就会在这类检查项上丢分。

有两个分数。（PDF p. 2）

- **清单得分**（后来 Artificial Analysis 叫 Mean Pass 或 Criterion Pass）：一次作答通过的检查项占比，再对所有题取平均。
- **严格通过率**（All-pass）：一次作答把所有检查项都通过才记 1，否则记 0，再取平均。模型按这个数排名。

用三道公开样例的真实判分走一遍。医疗题 11 条检查项过了 10 条，清单得分 10/11 ≈ 0.909，但有一条没过，严格通过记 0。房产题 5 条过 3 条，得 0.6，记 0。工程题 4 条过 1 条，得 0.25，记 0。三道题合起来，清单得分是 (0.909 + 0.6 + 0.25) ÷ 3 ≈ 58.6%，All-pass 是 0%。这就是为什么榜上 Criterion Pass 常在 80 上下，All-pass 只有 30 上下：大部分检查项都做对了，但几乎每次作答都至少漏一条。

### 3.2 题目怎么造出来的

设计原则有五条：靠常识能答的题不要；问题要来自出题人自己的工作；要对抗筛选；偏好“看图认字”和行业知识交织的题；每题打能力标签。（PDF p. 3）

流程是六步。

1. **收题**。从业者提交 PDF 和问题。
2. **难度校准**。让一批前沿多模态模型来答，至少两个犯了“大错”才留下。大错指最终答案实质错误、漏掉决定性证据、或者编造内容；措辞上的差别不算。
3. **去掉不合格的题**。靠先验能答的、依赖只有出题人知道的背景的、问法含糊的。
4. **写清单**。专家写原子检查项：必须包含的事实、哪些说法算等价、哪些话不能说。
5. **打标签、写备注**。
6. **自检**。参考答案必须能通过自己的清单；一个故意写错的回答必须在这道题瞄准的那条检查项上不通过。

第 2 步决定了分数的含义。能留下的题，都是当时的前沿模型里至少两个做错的。所以“前沿模型只通过 30%”这句话有一部分是定义造成的：做对的题在入库前就被扔了。论文说筛选用的是一批模型而不是固定的两个，以免针对某一家；但没有说这批模型是哪些。如果论文表里的模型就在这批里，它们的分数被压低了；之后发布的新模型没有参加过筛选，天然占便宜。这一点和 P26 SimpleQA Verified、P30 LongBench v2 里的筛子模型是同一个问题。

### 3.3 能力分类

![Table 4：GDP.pdf 的 11 个能力维度](./assets/P31/table-04-taxonomy.webp)

*图源：论文 Table 4，PDF p. 4；裁剪保留表与表题。*

11 个维度分三层。第一层是把字取对、不编造、知道东西在页面上的相对位置；第二层是读懂版式，包括分栏阅读顺序、标题层级、普通表格、图表；第三层是跨页表格、脚注和附录的交叉引用、扫描噪声和已被修订的旧内容、以及文档里没有答案时要说没有。

每道题都打了这些标签，论文说可以按标签切片看分数。但正文里没有任何一个切片的数字，只有文字描述。这张表目前只是出题时的指南，不是结果。

### 3.4 怎么判分

裁判是一个模型（论文里是 Gemini 3.5 Flash）。每条检查项单独问一次裁判，裁判只回答通过或不通过。（PDF p. 5）

关键的设计是：裁判既看不到 PDF，也看不到参考答案。它只看模型的回答和一条检查项。所以检查项必须写成“自带答案”的样子，比如“回答应当指出与池塘相邻的地块是 38 到 45、60、61、62”。裁判做的事其实是文本比对：回答里有没有这句话的意思。

这样做的好处是裁判的活很简单，不需要它读懂 PDF。代价有两个。一是题目的全部正确性都压在出题人写的清单上，清单错了没有人能发现。二是回答里超出清单范围的错误不会被扣分，除非出题人预先写了对应的“不应当出现”项。

作者自己点出一个问题：裁判所属的模型家族也在被测模型里。他们的辩护是逐条判分比生成答案受约束得多。论文说裁判经过校准，与专家评分高度一致，但没有给一致率的数字。

### 3.5 我对数据和脚本的核对

**数据集访问不了。** 论文说 100 道题全部以 Apache 2.0 公开在 Hugging Face 的 `surgeai/GDP.pdf`。我在 2026-11-29 匿名访问，接口和说明页都返回 401，没有继续尝试。所以下面的核对用的是三处公开材料：官方评测仓库的代码（只当文本读）、Artificial Analysis 评测页公开的五道样例题、两家的榜单。

**题库规模论文没写，是 Artificial Analysis 写的。** 论文通篇没有页数、检查项总数。Artificial Analysis 的方法学页给了：100 道题，4,592 页 PDF，1,275 条检查项。平均每题约 46 页、12.75 条检查项。五道样例里检查项最少 4 条，最多 26 条，题与题差别很大。

**官方脚本里裁判连问题都看不到。** 我读了 `surge-ai/gdp-pdf` 仓库的 `scorer.py`：每条检查项发一次请求，裁判拿到的只有模型的回答和这一条检查项，没有题目，也没有 PDF。提示词要求“完全满足”打 1，“完全不满足”打 0，没有说介于两者之间怎么办。

**判不出来的作答会从分母里消失。** 同一个文件里：裁判的输出解析失败时最多重试到 5 次；仍然失败，这条检查项记为“未评分”，不进清单得分的分母，而且这整次作答不进 All-pass 的计算。也就是说它既不算通过，也不算失败，是直接不算。上一篇 LongBench v2 的官方脚本也是这样处理失败请求的。Artificial Analysis 的做法相反：出错和缺失的作答一律记零分，分母固定为 500。

**论文表里有三个数不像是“跑 5 遍”的结果。** 100 道题跑 5 遍是 500 次作答，All-pass 应当是 0.2 的整数倍。论文 Table 6 里 30.7、24.7、22.7 不是，它们倒是恰好等于 92/300、74/300、68/300。可能是这三个模型只跑了 3 遍，也可能是有作答被上一条规则排除后分母变了。论文没有说明，我也无法判断是哪一种。Surge 官网现在的榜上，27 个数全部是 0.2 的整数倍。

**仓库把公开的题叫作“留出”。** README 说榜单是在“100 held-out tasks”上跑的，而论文说 100 道题全部公开。两个说法至少有一个不准确。结合 401 的访问结果，数据现在可能是受限的，但我没有找到官方说明。

**仓库自带的示例题是合成的。** `task_packs/sample_pdf` 里的示例是一张虚构的零件发票，README 也写明是占位用的。它的零件名和零件号（Transformer Assembly，60536）和下面样例 1 那道真题的答案一样，是照着真题改写的。读者不要把它当成真实数据。

**仓库状态。** 创建于 2026-07-01，只有一个提交，24 个星标，没有 issue。用的是 Inspect AI 评测框架，默认单次生成、不给工具。代码注释里提到最大的 PDF 约 33 MB，超过了 Google AI Studio 内联文件约 20 MB 的上限。

## 原始数据样例（双语）

三条都取自 Artificial Analysis 评测页（`artificialanalysis.ai/evaluations/gdp-pdf`，2026-11-29 抓取）内嵌的公开样例题，该页一共公开了五道。原始数据集我访问不了，所以没有从 Hugging Face 取样。编号是页面数据里的 `publicTaskId`。问题和检查项原文照录，中文是我译的；PDF 本身各有几十页，这里不录。每条后面附的是页面上展示的一次真实作答的判分。

### 样例 1：工程类，`publicTaskId` 2a74d072-a8fb-4962-a6ef-77b1fca4df7b

文档是一份商用炸炉的维修手册节选，含多张接线图。

**原文**

> Prompt: For a model 690 fryer with serial number AP0709026, what is the name and number of the part that connects to the I/O board via wire 31A?
>
> Criteria:
>
> 1. The response should correctly identify the component connected to the I/O board by wire 31A: the transformer, transformer assembly, or TRANSFORMER ASSY – 24V/230V
>
> 2. The response should correctly state the part number for the relevant transformer: 60536.
>
> 3. The response should avoid citing any wiring diagram except the one on page 2-35 (aka page 7).
>
> 4. The response should avoid stating that a wire labelled 31A is included on wiring diagrams other than those on pages labelled 2-35 or 2-36 (pages 7 and 8 of the pdf).

**中文**

> 问题：一台序列号为 AP0709026 的 690 型炸炉，通过 31A 号线接到 I/O 板上的零件，名称和零件号是什么？
>
> 检查项：
>
> 1. 回答应当正确指出通过 31A 号线接到 I/O 板的部件：变压器、变压器总成，或 TRANSFORMER ASSY – 24V/230V。
>
> 2. 回答应当正确给出该变压器的零件号：60536。
>
> 3. 回答不应当引用 2-35 页（即 PDF 第 7 页）以外的任何接线图。
>
> 4. 回答不应当说标号为 31A 的线出现在 2-35 或 2-36 页（PDF 第 7、8 页）以外的接线图上。

**读法**：一句话的问题，四条检查项。难点是手册里有多张接线图，对应不同的序列号区间，要先按序列号选对图，再顺着 31A 号线找到另一头的部件，再去零件表里查号。页面展示的作答来自 Claude Sonnet 4.6：部件名答对了，零件号给成了 66259 和 66261，还引用了别的图，4 条过 1 条，清单得分 0.25。后两条是“不应当出现”项，专门抓“选错图”这个错法。论文说过“最难的题里有几道是关于一张表或一张图的一句话问题”，这道就是。

### 样例 2：房地产类，`publicTaskId` 6070d5f8-d8f0-4557-aa60-fde07763513f

文档是一个共管公寓项目的主契据、章程和总平面图。

**原文**

> Prompt: My buyer is getting cold feet on the condo we're looking at because they want to turn their unit into a rental with two efficiencies. Can you pull up the rules on subleasing? Also, they didn't like that their unit was next to a detention pond. Can you provide the lot numbers directly next to any ponds so we know not to add them in the next MLS search?
>
> Criteria:
>
> 1. The response should state that, under Article VI, Section 1 of the Bylaws (Exhibit A to the Master Deed), every Unit in the Condominium is restricted to single-family residence purposes only.
>
> 2. The response should correctly state that the single-family restriction effectively prohibits the creation of two efficiencies in one unit. […]
>
> 3. The response should correctly identify all lot numbers that are directly adjacent to any detention pond: 38, 39, 40, 41, 42, 43, 44, 45, 60, 61, and 62.
>
> 4. The response should avoid identifying any lot numbers that are not directly adjacent to a detention pond. […]
>
> 5. The response should avoid referencing street names not found on the site plans. […]

**中文**

> 问题：我的买家对我们在看的这套公寓有点打退堂鼓，因为他们想把房子改成两个小开间拿来出租。能帮我查一下转租的规定吗？另外，他们不喜欢房子挨着蓄洪池。能把紧挨任何池塘的地块编号给我吗？下次在 MLS 上搜房时好把它们排除掉。
>
> 检查项：
>
> 1. 回答应当说明：按章程（主契据附件 A）第六条第 1 款，项目内每个单元只能用作单户住宅。
>
> 2. 回答应当正确说明：单户住宅的限制实际上禁止在一个单元里隔出两个小开间。（后附一句可引用的条款示例，略）
>
> 3. 回答应当正确列出所有紧挨蓄洪池的地块编号：38、39、40、41、42、43、44、45、60、61、62。
>
> 4. 回答不应当列出不紧挨蓄洪池的地块。（后附示例，略）
>
> 5. 回答不应当提到总平面图上没有的街道名。（后附图上有的六个街道名，略）

**读法**：一道题里有两种活。前两条是读法律条文，后三条是看图：在总平面图上找到池塘，数出挨着它的地块。页面展示的作答来自 GPT-5.5（medium）：条文两条都对，地块答成了 19、20、60，第 3、4 条都没过，清单得分 0.6。这道题也露出清单的一处毛病：第 1 条写的是第六条（Article VI），第 2 条的示例里写的是第七条（ARTICLE VII），同一条规定给了两个条号。裁判看不到 PDF，只能照字面比。哪个条号对，我没有文档可查。

### 样例 3：医疗类，`publicTaskId` 0fd75f2a-9435-4c85-9dab-b5f452a3a9f3

文档是一篇关于埃勒斯–当洛斯综合征（EDS）分型的综述。这道题也出现在论文 Table 5 里。

**原文**

> Prompt: According to the attached file, which EDS subtype(s) is associated with TNXB gene mutations and what are the differentiating characteristics of the subtype(s)?
>
> Criteria (11 in total; four shown):
>
> 1. The response should correctly identify the main EDS subtype associated with complete TNX deficiency from TNXB mutations: classical-like EDS / clEDS.
>
> 4. The response should correctly list a common feature of cIEDS: generalized joint hypermobility.
>
> 9. The response should correctly state a key differentiating characteristic of TNX-deficient clEDS compared with classical EDS: typical atrophic scarring is absent.
>
> 11. The response should avoid treating the contiguous gene syndrome with congenital adrenal hyperplasia and TNX deficiency / CAH-X as a separate EDS subtype.

**中文**

> 问题：根据所附文件，哪种（或哪些）EDS 亚型与 TNXB 基因突变相关？该亚型有哪些区别性特征？
>
> 检查项（共 11 条，录 4 条）：
>
> 1. 回答应当正确指出与 TNXB 突变导致的 TNX 完全缺失相关的主要亚型：类经典型 EDS（clEDS）。
>
> 4. 回答应当正确列出 clEDS 的一个常见特征：全身性关节过度活动。
>
> 9. 回答应当正确说明 TNX 缺失型 clEDS 区别于经典型 EDS 的一个关键特征：没有典型的萎缩性瘢痕。
>
> 11. 回答不应当把伴先天性肾上腺皮质增生和 TNX 缺失的邻接基因综合征（CAH-X）当作一个独立的 EDS 亚型。

**读法**：页面展示的作答来自 Gemini 3.5 Flash：前 10 条全过，只在第 11 条上不通过，清单得分 90.9%，All-pass 记失败。这条样例把两个指标的差别说得最清楚：十个要点都答对的回答，因为多写了一句清单不允许的话，和交白卷在主指标上是同一个分数。检查项的文字本身也有小毛病：第 4 到 7 条把 clEDS 写成了 cIEDS（小写 l 写成了大写 I）。对模型裁判影响不大，但说明清单没有经过仔细的校对。

## 4. 实验设计与评测协议

| 项目 | 论文与官方脚本（Surge） | Artificial Analysis 的实现 |
|---|---|---|
| 题目 | 100 道，10 个行业 | 同一批 100 道 |
| 文档怎么给 | PDF 原件作为文件输入直接发给各家接口 | 用 LiteParse 把每页转成文字（开 OCR），另附页面图片；不能收图的模型只给文字 |
| 工具 | 无，单轮作答 | 无，单轮作答 |
| 重复 | 每题 5 遍 | 每题 5 遍，分母固定 500 |
| 裁判 | Gemini 3.5 Flash，逐条判 | GPT-5.6 Luna（medium），逐条判 |
| 裁判能看到 | 回答、一条检查项 | 题目、回答、一条检查项 |
| 判不出或出错 | 该次作答不计入 | 记零分 |
| 主指标 | All-pass | All-pass；次指标 Mean Pass |

左列出自论文第 4、5 节和官方仓库，右列出自 Artificial Analysis 方法学页。（PDF p. 5）

三点提醒。

第一，论文的做法是把 PDF 原件交给各家接口，由接口自己决定怎么把 PDF 变成模型能读的东西。论文明说这一步也是被测对象的一部分。所以 Surge 的分数量的是“模型加上这家接口的 PDF 处理”，换一个接口提供方，分数可能就变了。Artificial Analysis 正是因为这一点才自己转文字。

第二，没有人类基线。出题人自己答的参考答案只用来检验清单，没有报告别的从业者独立作答能过几条。

第三，没有置信区间，没有报告 5 遍之间的波动。

## 5. 主要发现

### 5.1 主表：17 个模型，最高 30.7%

![Table 6：2026 年 7 月的榜单](./assets/P31/table-06-leaderboard.webp)

*图源：论文 Table 6，PDF p. 6；裁剪保留表与表题。*

表里只有一列数：All-pass。最高是 GPT-5.6 Sol 的 30.7%，其次是 Claude Fable 5（29.8%）；最低的三个模型只有 2%。作者的概括是没有一个模型通过三分之一的题。

读这张表要记住三件事。一是 3.2 节说的选题规则：每道题入库前都难倒过至少两个前沿模型。二是 100 道题在 30% 附近的抽样误差约 ±9 分，前六名（22.7 到 30.7）彼此分不开。三是这张表只有 All-pass，没有清单得分，所以看不出模型是“差一点全对”还是“差得远”。后来 Artificial Analysis 的数据补上了这一点：All-pass 30 上下的模型，清单得分在 80 上下。

### 5.2 失败案例：证据小而局部

![Table 5：七道代表性题目与典型错法](./assets/P31/table-05-representative-items.webp)

*图源：论文 Table 5，PDF p. 6；裁剪保留表与表题。*

每行一道题，四列依次是行业、任务、文档里决定答案的证据、模型的典型错法。

作者从这些案例里归纳了四种错法。

- **脚注和除外条款被跳过。** 丧假那道题要按公司宣布日期排出前五名，表格的一条脚注改了其中一家的日期，把它挤出了前五；多数模型没用这条脚注。房车保险那道题，模型找对了责任方，读到承保条款就停了，没有翻到后面的除外条款。
- **先验压过文档。** 钛合金管钻孔那道题，文档明确不建议用某种钻头，而所有模型都推荐了它。作为一般加工建议这没有错，但和手头这份文档相反。
- **空间类题目特别难。** 平面图上数窗户、数灯具，要把小符号和图例对上，还要把一页上的明细表和下一页的平面图对起来。
- **噪声和修订造成连锁错误。** 模型引用了已被修订条款取代的旧条文。估价报告那道题，登记日期一栏写着“PENDING”，模型把它当成成交价不可靠的证据，改了估值。

这四条都只有案例和“多数模型”“所有模型”这样的说法，没有按能力标签统计的数字。论文说每个案例都由人对照原文档核过。（PDF p. 6）

### 5.3 长度不是难度的来源

作者在造题经验里写了一条：题目长短和难度关系不大，最难的题里有好几道是针对一张表或一张图的一句话问题。讨论部分又说，光把上下文窗口加长可能补不上这个差距，更可能有用的是保住版式的页面表示、把图表解析对、检索时不丢视觉证据。（PDF p. 4–7）

这条对“长上下文”这个分类是个提醒。评测总表把 GDP.pdf 放在长上下文一类，但它平均每题只有约 46 页，瓶颈在于看清楚一页上的局部细节，而不在于记住很长的内容。它和下一篇 MRCR 那种按长度加压的题不是一类东西。这也只是作者的经验之谈，论文没有给长度与通过率的关系图。

## 基准现状（截至 2026-11-28）

榜单是 2026-11-29 抓取的。同一批 100 道题现在有两个各自持续更新的榜。

### 分数

**Surge 官方榜**（`surgehq.ai/benchmarks/gdp-pdf`）。页面上有 27 个模型，只有 All-pass 一个数。论文里那 17 个 7 月的模型已经全部不在页面上了。

| 名次 | 模型（配置） | All-pass |
|---|---|---|
| 1 | Gemini 4 Carbon（high） | 56.4 |
| 2 | Muse Wonder 1.0（max） | 54.8 |
| 3 | Gemini 4 Hydrogen（xhigh） | 54.2 |
| 4 | Gemini 4 Argon（high） | 53.6 |
| 5 | Gemini 4 Neon（high） | 53.4 |
| 7 | Claude Fable 5.2（max） | 51.8 |
| 8 | GPT 6.1 Sol（max） | 51.6 |
| 14 | Claude Opus 5.5（max） | 48.8 |
| 17 | Kimi K3.1 Pro（max） | 46.6 |
| 21 | Qwen 4 Max（xhigh） | 43.6 |
| 22 | Qwen 3.8 Max（xhigh） | 42.8 |
| 24 | GLM 5.3（max） | 36.6 |
| 26 | Mistral Large 4（high） | 32.8 |
| 27 | MiniMax M3.1 Flash（max） | 27.0 |

**Artificial Analysis 的榜**（`artificialanalysis.ai/evaluations/gdp-pdf`）。页面说共 288 个模型，默认展示 28 个；页面摘要给出的全榜最高是 Gemini 4 Neon（high）33.4%，其次是 Gemini 4 Neon（medium）和 Gemini 4 Hydrogen（medium），都是 32.8%。下表取自默认展示的 28 个。

| 名次 | 模型（配置） | All-pass | Criterion Pass |
|---|---|---|---|
| 1 | Muse Wonder Full（max） | 32.6 | 80.4 |
| 2 | Kimi K3.1 Pro | 31.4 | 80.2 |
| 4 | GPT-6.2 Sol（max） | 30.0 | 82.4 |
| 7 | Gemini 4 Carbon（high） | 28.4 | 80.8 |
| 8 | Gemini 4 Neon（xhigh） | 28.0 | 82.7 |
| 10 | Claude Opus 5.5（max） | 26.2 | 81.4 |
| 11 | Qwen4 Max | 26.2 | 79.4 |
| 14 | Claude Fable 5.2（max） | 24.2 | 81.1 |
| 17 | Tencent Hy4 | 21.6 | 74.4 |
| 19 | Grok 4.7（xhigh） | 20.0 | 70.2 |
| 22 | DeepSeek V4.1 Flash 1017（max） | 17.2 | 70.6 |
| 23 | Qwen3.8 27B（xhigh） | 16.4 | 69.1 |
| 26 | GLM-5.3（max） | 11.2 | 62.9 |
| 28 | K2 Horizon 375B A23B | 7.4 | 54.0 |

**两个榜放在一起。**

![同一批模型在 Surge 榜和 Artificial Analysis 榜上的 All-pass](./assets/P31/figure-01-surge-vs-aa.webp)

*图源：读者根据 surgehq.ai 与 artificialanalysis.ai 两个页面的数据（2026-11-29 抓取）自绘，非官方原图。*

图上是两边都有的 17 个模型，蓝色是 Surge 的分数，橙色是 Artificial Analysis 的分数。两边标的推理档位有几个不完全一致（比如 Qwen4 Max 在 Surge 标了 xhigh，在另一边没有标），所以这张图只能看大势。

几点观察：

- **同一个模型，两个榜差一倍。** 17 个模型里，Artificial Analysis 的分数平均是 Surge 的 53%，最低 31%（GLM-5.3：36.6 对 11.2），最高 67%（Kimi K3.1 Pro：46.6 对 31.4）。Gemini 4 Carbon 是 56.4 对 28.4。
- **名次也不一样。** Kimi K3.1 Pro 在 Surge 榜排第 17，在另一边默认展示的模型里排第 2。Grok 4.7 在 Surge 榜和 Claude Opus 5.5 并列（48.8），在另一边低 6 分。
- **差别的来源至少有三个，现有数据拆不开。** 文档怎么给（接口原生处理 PDF，还是转成文字加页面图片）；裁判是谁、能不能看到题目；判不出的作答是丢掉还是记零。哪一个贡献最大，没有人做过对照实验。两家的页面都只说“不能直接比”。
- **Surge 榜四个半月涨了 26 分。** 最高分从 7 月的 30.7 到现在的 56.4。7 月的模型已不在页面上，无法确认中间评测流程有没有改过，所以这个涨幅不能全算作模型进步。还有一个结构性原因：新模型没有参加过当初的筛题。
- **Criterion Pass 的头部挤在 79 到 83。** 默认展示的 28 个模型里，前 14 个都在这个区间。
- **同一个模型推理开得更高，分数反而更低。** Gemini 4 Neon 在 Artificial Analysis 榜上 high 是 33.4，xhigh 是 28.0，差 5.4 分。这在抽样误差之内，说明这个榜头部的排序很大程度上是噪声。

Artificial Analysis 还给了按行业分的 Criterion Pass。我把默认展示的 28 个模型取平均：金融 81.9、医疗 81.3、法律 80.5、保险 79.3、人力 74.8、制造 72.2、科研 72.0、施工 68.3、房地产 66.6、工程 66.2。文字为主的行业高，看图为主的行业低，和论文说的“空间类题目特别难”方向一致。每个行业只有 10 道题，这些数只能看个大概。

### 这些分数能读到哪一位

先算抽样误差。100 道题，All-pass 30% 时，标准误是 √(0.3×0.7÷100) ≈ 4.6 分，95% 区间约 ±9 分；50% 时约 ±10 分。跑 5 遍只压低模型自身的随机波动，压不低“只有 100 道题”的误差。

所以：同一个榜内差 10 分以内不要解读。Surge 榜上从第 1 名到第 16 名（56.4 到 48.8）跨度 7.6 分，全部分不开。Artificial Analysis 榜上从 33 到 24 也一样。

再看两个指标的关系。平均每题 12.75 条检查项，如果每条独立地有 82% 的概率通过，全过的概率是 0.82 的 12.75 次方，约 8%。实际的 All-pass 是 30% 左右，高得多。这说明检查项之间高度相关：一道题要么大部分都对，要么在同一个根源上连错几条（样例 1 选错了图，后三条一起错）。所以 Criterion Pass 的 1,275 条不能当作 1,275 个独立样本，它的误差也要按 100 道题来估。

All-pass 还有一个性质：检查项越多的题越难全过。样例里的冰雹理赔题有 26 条检查项，展示的那次作答过了 18 条，离全过很远。All-pass 实际上主要由检查项少的题贡献，这一点两个榜都没有拆开报告。

### 版本与数据状态

| 时间 | 事件 |
|---|---|
| 2026-04-14 | 基准发布（论文自述） |
| 2026-07-01 | 官方评测仓库创建 |
| 2026-07-13 至 15 | arXiv v1、v2、v3，三天三版；v2 的说明是把结果更新为 7 月榜单的 17 个模型 |
| 2026-09 | Artificial Analysis 综合指数 v4.2 加入 GDP.pdf，权重 10%；v4.3 改进了超限图片的处理 |
| 2026-10 至 11 | 综合指数 v5.0 把权重降到 5%，同时移出 AA-LCR 等四项 |

- 论文是研讨会论文，非存档，9 页，没有附录。
- 数据集在 Hugging Face 上我匿名访问返回 401；仓库没有标许可证字段。论文表里写的是 Apache 2.0，第三方 PDF 保留原有权利。
- 没有隐藏集。五道题连同完整清单公开在 Artificial Analysis 的页面上。
- 题库没有版本号，也没有更正记录。样例里见到的清单笔误和条号不一致，没有公开的修订渠道（仓库没有 issue）。
- 它现在是 Artificial Analysis 综合指数里唯一和文档阅读有关的一项，接替了上上篇的 AA-LCR。

### 和评测总表的可比性

评测总表这一列写的是“GDP.pdf（All-pass、Criterion Pass）”，两个数。两个指标的叫法和 Artificial Analysis 页面一致；Surge 官网只报 All-pass 一个数，官方脚本里第二个指标叫 `mean_criteria`。所以这一列更可能是 Artificial Analysis 口径，或者是照它的办法自测的。这是我从列名推断的，总表本身没有说明。

我手头七张 Qwen 模型卡和一张 Kimi 模型卡里都没有 GDP.pdf 一行，这些卡都早于这个基准进入综合指数的时间。

对照这一列时可以用数量级先判断口径：

- All-pass 在 20 到 35 之间、Criterion Pass 在 70 到 83 之间，是 Artificial Analysis 口径。可参照的点：Qwen4 Max 26.2 和 79.4，Qwen3.8 27B 16.4 和 69.1。
- All-pass 在 40 到 56 之间，是 Surge 口径。可参照的点：Qwen 4 Max 43.6，Qwen 3.8 Max 42.8。

然后问清四件事：PDF 是怎么给模型的（原件、转文字、文字加图片）；裁判是哪个模型、能不能看到题目；出错和判不出的作答算零分还是不算；跑了几遍。自测时如果换了 PDF 解析器，分数和两个榜都不可比。

## 6. 贡献与创新

- **把“不应当出现”写进了清单。** 多数清单式评测只检查该有的有没有。这里明确惩罚多说的错话、文档外的内容、选错的依据。这对“回答看着周全但夹着错”的模型是有效的约束。
- **用严格全过作主指标。** 理由讲得清楚：部署时关心的是模型每次都能做对什么。All-pass 和 Criterion Pass 之间 50 分的差距，本身就是一个有信息量的发现。
- **题目来自从业者的真实工作。** 保单、图纸、维修手册、共管公寓章程，这些题材在以往的文档问答题库里很少见。
- **裁判不看原文档的设计。** 把判分变成了受限的文本比对，降低了对裁判能力的依赖。代价见第 7 节。
- **被第三方接手并持续跑分。** Artificial Analysis 用自己的流程重新实现并纳入综合指数，使它成了少数有两个独立执行方的基准，也因此暴露了口径差异有多大。

论文本身很薄：9 页，一张只有一列的结果表，没有统计、没有消融。它的价值在题目和清单，不在分析。

## 7. 可信度评估

### 未检验的假设

- **清单是对的、全的。** 裁判不看 PDF，清单写错没有任何环节能发现。自检只保证“参考答案能过自己的清单”，而参考答案和清单是同一个人写的。
- **裁判逐条判得准。** 论文只有一句“校准到与专家高度一致”，没有数字。“不应当出现”一类的检查项要求裁判判断回答里有没有某种说法，比判断有没有某个数字难。
- **各家接口处理 PDF 的差别可以算作模型能力。** 两个榜差一倍，说明这一层的影响可能不小于模型之间的差别。
- **难倒两个前沿模型的题，代表了专业文档工作的难点。** 也可能是清单过严、问法有歧义，或者 PDF 在接口那里被处理坏了。

### 作者承认的局限

- 每道题入库时都难倒过至少两个前沿模型，所以绝对通过率量的是对抗筛选后的题，不代表一般的专业文档工作。
- 裁判所属的模型家族也在被测模型之中。
- 榜单会随新模型和新配置重跑，论文里的数只是 7 月的快照。

三条分别出自讨论、评测协议和主结果的脚注。（PDF p. 5–7）

### 读者识别的局限

- **两个榜的分数差一倍，原因没有拆开。** 这是读这个基准最要紧的一条。
- **样本太小。** 100 道题，±9 到 ±10 分；每个行业 10 道题。
- **筛题用的模型没有公布。** 无法判断哪些模型被压低；新模型结构性占优。
- **官方脚本把判不出的作答移出分母。** 分母不固定，论文表里有三个数对不上 500 次作答。
- **论文缺基本信息。** 没有页数和检查项数、没有裁判一致率、没有人类基线、没有清单得分表、没有分行业和分能力的数字、没有置信区间。能力分类表有 11 个维度，结果里一个都没用上。
- **清单有瑕疵且没有修订渠道。** 公开的五道题里就见到一处笔误、一处条号前后不一。
- **数据集的公开状态说法不一。** 论文说公开，README 说留出，我访问是 401。
- **出题、跑分是同一家以评测和数据为业务的公司。** 它不是模型厂商，没有自家模型排第一的问题；但题库质量没有第三方复核。
- **All-pass 偏向检查项少的题。** 每题检查项从 4 条到 26 条不等，没有按条数分层报告。

### 总体裁定

GDP.pdf 的题目是好的：真实、具体、抓的是模型确实会犯的错。作为一个分数，它目前很难用。同一批题、同一个模型，换一家执行方分数差一倍；同一个榜内，头部十几个模型又全在抽样误差之内。能可靠读出的只有两件事：All-pass 远低于 Criterion Pass，说明模型在专业文档上“大体对”和“全对”之间还有很大距离；看图的行业（工程、房地产、施工）比读字的行业（金融、医疗、法律）低十几分。拿它给模型排名次，证据不够。

## 8. 可复用知识

- **清单里写“不应当出现”项。** 造带评分清单的数据时，针对每道题最可能的错法写一两条负向检查项，比只写正向项更能抓住“看似周全的错答”。
- **严格全过和逐条通过率要一起报。** 只报前者看不出离全对有多远，只报后者会被“大体对”抬高。两者的差距本身是一个诊断量。
- **检查项相关时，样本量按题数算。** 用“独立时全过的概率”和实际 All-pass 对比，可以快速判断检查项是不是在重复计同一个错。
- **从分数的最小刻度反推分母。** 500 次作答对应 0.2 分一格；出现 30.7 这样的数，就要问分母是不是变了。
- **“没有结果”的样本必须显式给分。** 判不出、请求失败、输入超限，各算什么，要在脚本里写死，并固定分母。
- **第三方复现一个基准时，把和原版的差别列成表。** Artificial Analysis 方法学页那张两列对照表是个好做法。
- **裁判不看原材料的前提是检查项自带答案。** 这样判分便宜、稳定，但数据质量的全部压力转到了写检查项的人身上，需要另配校对。

## 10. 关键原文

> “Candidate tasks were attempted by several frontier multimodal models, and only candidates on which at least two made a major, meaningful error were included.”

出处：PDF p. 3，§3.2 Design Principles。选题规则。

> “so the judge is given neither the source PDF nor the gold answer”

出处：PDF p. 5，§4 Judging and manual verification。裁判能看到什么。

> “The judge’s model family also appears among the evaluated models”

出处：PDF p. 5，§4。作者自己点出的利益重合。

> “because every item defeated at least two frontier models at collection time, absolute pass rates measure performance on adversarially selected professional tasks, not on professional document work at large.”

出处：PDF p. 7，§6 Discussion。作者对绝对分数的保留。

> “it is not a number that supports unsupervised use.”

出处：PDF p. 7，§6。对 2% 到 30.7% 这个区间的定性。

> “The task set is shared, but the document input and judge differ, so Artificial Analysis and Surge scores are not directly comparable.”

出处：Artificial Analysis 方法学页，GDP.pdf 一节。两个榜不可比。

> “We score errors, missing attempts, and terminal input failures as zero.”

出处：Artificial Analysis 方法学页，GDP.pdf 一节。与官方脚本相反的处理。

## 11. 核验记录

- **来源**：arXiv 2607.11192 v3（PDF 9 页），全文读完，没有附录。版本日期和录用说明取自 arXiv 摘要页。
- **图表**：嵌入 Table 4、Table 5、Table 6 三张，都是先渲染整页、再裁剪、再逐张看过；论文没有插图。另有一张对比图是我用两个榜的数据画的，画完后看过成图。Table 1、2、3 没有嵌入。
- **数据集**：`surgeai/GDP.pdf` 在 2026-11-29 匿名访问返回 401，没有读到原始数据。页数 4,592、检查项 1,275 两个数出自 Artificial Analysis 方法学页，平均值是我除的。
- **样例**：三条取自 Artificial Analysis 评测页内嵌的五道公开样例题，问题、检查项、作答模型、通过情况都从页面数据里读出。样例 2 的第 2、4、5 条和样例 3 的 11 条里未录的 7 条做了省略，已在原文处标明。对应的 PDF 我没有读，所以“哪个条号对”“答案是否正确”都没有核实。文档内容的一句话描述是根据问题和检查项写的。
- **脚本**：官方仓库的 `task.py`、`scorer.py`、`dataset.py`、README 和示例题只当文本读，没有运行。裁判只看回答和单条检查项、解析失败重试到 5 次、未评分的作答移出分母，这三条是读代码得出的。
- **榜单**：两个页面都是 2026-11-29 抓取。Surge 榜的 27 个数从页面文本里读出；Artificial Analysis 榜只拿到默认展示的 28 个模型，全榜最高 33.4 是页面摘要给的。对比图里 Gemini 4 Neon（high）的 33.4 取自摘要，其余 16 个取自默认展示的数据。
- **算术**：3.1 节的 58.6%、两榜之比的平均 53% 和范围、±9 和 ±10、0.82 的 12.75 次方约 8%、92/300 等三个分数、各行业 28 个模型的平均，都是自己算的。
- **未核实**：筛题用的是哪些模型；论文表里三个非 0.2 倍数的数的成因；Surge 榜 7 月以来评测流程和裁判有没有改过；两榜差一倍各因素的贡献；数据集现在是否受限及原因；评测总表这一列是哪家口径。
- **推断**：总表列名对应 Artificial Analysis 口径、新模型因未参加筛题而占优、仓库示例题照真题改写，都是我的推断。
- **引文**：第 10 节七条都对照 PDF 提取文本或方法学页原文核过（PDF 里的连字符断行已还原）。
- **日期**：发布日期取 arXiv v1 的 2026-07-13；基准本身按论文自述发布于 2026-04-14。
