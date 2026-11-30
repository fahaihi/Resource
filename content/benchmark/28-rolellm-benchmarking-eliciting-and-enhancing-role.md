---
title: "RoleLLM: Benchmarking, Eliciting, and Enhancing Role-Playing Abilities of Large Language Models"
type: paper
order: 28
summary: RoleBench is an early synthetic role-play training set whose evaluation is a by-product; its scores are comparable only within the same scripts and models, and they reward having trained on similar data rather than role-play ability itself.
summaryZh: RoleBench 是一份早期的角色扮演合成训练数据，评测部分只是顺带的；它的分数只能在同一套脚本、同一批模型里比，而且奖励的是“学过同类数据”，不是角色扮演能力本身。
date: 2026-11-28
lang: zh
tags:
  - 开放域
paper:
  title: "RoleLLM: Benchmarking, Eliciting, and Enhancing Role-Playing Abilities of Large Language Models"
  authors: Zekun Moore Wang, Zhongyuan Peng, Haoran Que et al.
  venue: Findings of ACL 2024（北航 / 中科院自动化所 / 上海 AI Lab 等）
  url: https://arxiv.org/abs/2310.00746
---

> [!note] 系列位置 28 / 56
> 开放域类第 5 篇；对应总表的 RoleBench 列

> [!abstract] 快速导读
> - **问题**：怎么让模型用某个影视角色的口吻回答问题，以及怎么量它学得像不像。2023 年时这方面既没有成规模的训练数据，也没有公开的评测集。
> - **做法**：北航等单位的作者选了 100 个角色（95 个英文、5 个中文），让 GPT-4 扮演每个角色去回答通用指令，让 GPT-3.5 根据剧本生成角色专属的问答，合成了 168,093 条数据，取名 RoleBench。评测办法是把模型的回答和这些 GPT 生成的回答算 Rouge-L。
> - **结论**：论文里用这批数据微调的 RoleLLaMA、RoleGLM 在 Rouge-L 上超过当时的开源基线，接近 GPT-4。没有官方榜。2025 年两篇第三方论文重测，通用大模型零样本只有 13–26 分，在同类数据上微调过的小模型能到 33–37 分。
> - **可信度提醒**：参考答案是 GPT-4 和 GPT-3.5 写的，分数量的是“像不像 GPT 演的这个角色”。我核对数据发现英文角色专属测试集里 37% 的题在训练集里有同角色同题，其中绝大多数连答案都一样；评测代码和模型权重至今没有公开，仓库里有人按论文设置复现不出表里的数字。

> [!summary] 一句话结论
> RoleBench 是一份早期的角色扮演合成训练数据，评测部分只是顺带的；它的分数只能在同一套脚本、同一批模型里比，而且奖励的是“学过同类数据”，不是角色扮演能力本身。

## 1. 研究背景与动机

让模型扮演一个具体角色，比如福尔摩斯或孙悟空，是聊天陪伴类产品的基本功能。2023 年时，闭源大模型靠提示词已经能演得不错，开源小模型差得远。

作者认为当时有三个缺口。第一，已有的角色数据粒度粗，多是“医生”“老师”这类身份，不是具体人物。第二，直接拿剧本对白训练效果很差，剧本里的话是说给戏里的人听的，不是在回答用户的问题。第三，没有一个公开的、成体系的数据集可以同时用来训练和评测。（PDF p. 1–2）

这篇论文想一次给出三样东西：造数据的办法、数据集本身、用数据集微调出来的开源模型。标题里的“Benchmarking, Eliciting, and Enhancing”对应的就是评测、用提示词把闭源模型的角色能力引出来、用微调增强开源模型。

## 2. 研究问题与核心主张

研究问题：能不能用闭源大模型合成一份角色扮演数据，既拿来教开源模型，又拿来考它们。

主张有四条：

1. **角色扮演可以拆成两件事来造数据。** 一是说话风格，由 GPT-4 扮演角色回答通用指令得到；二是角色专属的知识和经历，由 GPT-3.5 读剧本片段出题作答得到。
2. **给 GPT-4 喂对话形式的示例，比把示例写进提示词里更好。** 作者把前者叫 dialogue engineering。
3. **用这批数据微调后，开源模型的角色扮演能力明显提高，有的指标接近 GPT-4。**
4. **微调后的模型能泛化到没见过的角色。** 只给角色描述和口头禅就行。

第 3 条在论文自己的评测口径下成立；第 4 条在说话风格上成立，在角色知识上不成立，作者自己也这么说。真正的问题出在“评测口径”本身，下面细看。

## 3. 核心概念与方法机制

![Figure 1：RoleLLM 的四个阶段](./assets/P28/figure-01-framework.webp)

*图源：论文 Figure 1，PDF p. 2；裁剪保留图与图注。*

图上标了 ①–④ 四步。① 从剧本整理出角色档案；② 和 ③ 是两条造数据的路，汇合成 RoleBench；④ 拿 RoleBench 微调开源模型。右边的例子说明目标：同一个问题，普通模型答“1+1=2”，微调后的模型用孙悟空的口气答“这问题可难不倒俺老孙，二！”。

### 3.1 角色档案

作者从 916 部英文剧本和 24 部中文剧本里选了 95 个英文角色、5 个中文角色。每个角色的档案有三部分：GPT-4 写的一段角色描述，GPT-4 给的口头禅，从剧本里解析出来的对白。描述和口头禅经作者人工核对。（PDF p. 16）

英文角色的选法是先让 GPT-4 给各剧本的主要人物打一个“说话风格有多鲜明”的分，再挑分高的。也就是说，入选的角色本来就是 GPT-4 熟悉并且觉得有特色的。

### 3.2 RoleGPT：让 GPT-4 演角色，回答通用指令

通用指令取自现成的指令数据集（英文 1,500 条，中文 1,479 条），是“写一句广告语”“算两个日期差几天”这类和角色无关的任务。让 GPT-4 以某个角色的身份来回答，得到的就是“带角色口吻的通用回答”。

提示的组成是：一条系统指令（你是某某，你的特征是……，不要暴露你是 AI，说话别太啰嗦太客气），加上用 BM25 从该角色剧本对白里检索出的 5 组最相关的对话。这 5 组对话不是写进提示词正文，而是伪装成前几轮的用户与助手对话塞进去，这就是作者说的 dialogue engineering。（PDF p. 3–4）

每一对“角色 + 指令”生成 6 个回答。其中 5 个当作参考答案候选，剩下 1 个当作“RoleGPT 基线”的成绩。这个细节后面读结果时很要紧：表里 RoleGPT 那一行，是拿 GPT-4 的第 6 个回答去和 GPT-4 的另外 5 个回答比。（PDF p. 16）

### 3.3 Context-Instruct：让 GPT-3.5 读剧本出题

通用指令测不出模型是否了解这个角色的经历。所以另开一路：把剧本切成段，每段交给 GPT-3.5，让它生成若干组“问题、置信度、答案”，问题必须是问这个角色本人的。问题分两类：

- **script-based**：答案依据这段剧本里的具体情节。
- **script-agnostic**：只依据角色描述，不依赖具体情节，比如问性格和观点。

生成之后只留置信度最高的，再用 BM25 去掉相似的问题。作者说前一步删掉 30%，后一步再删掉剩余的约 66%。

测试集就是从被删掉的那部分里来的。作者的理由是去重之后各条数据的知识互不相关，没法照常规办法切分训练和测试，所以“留下的当训练集，被筛掉的当测试集”；每个角色从被筛掉的问题里选 50 条和别的问题最不相似的。（PDF p. 15）

这个决定值得停一下。被筛掉的数据有两种：置信度低的，和因为跟别的问题太像而被去重的。用它们当测试集，意味着测试题要么质量本来就被判为较差，要么和训练题相似。我在 3.6 节核对了实际重合程度。

### 3.4 RoCIT：微调

把两路数据合起来做 LoRA 微调。英文用 LLaMA-7B，得到 RoleLLaMA；中文用 ChatGLM2-6B，得到 RoleGLM。训练时系统指令里只放角色名、描述和口头禅，不放检索来的对白，作者称之为省上下文的角色定制办法。（PDF p. 4–5）

### 3.5 三个 Rouge-L 分数

评测的主指标是 Rouge-L，即模型回答和参考答案之间最长公共子序列的重合度。同一个指标对着三种参考答案算三遍：

| 缩写 | 参考答案是什么 | 作者说它量什么 |
|---|---|---|
| RAW | 通用指令在原数据集里的标准答案，不带角色口吻 | 回答对不对 |
| CUS | RoleGPT（GPT-4）以角色口吻写的回答 | 说话风格像不像 |
| SPE | Context-Instruct（GPT-3.5）写的角色专属问答的答案 | 角色知识和经历 |

用数字走一遍 Rouge-L。参考答案是“the sentence that does not reference others is D is E”，11 个词；模型回答“I think the sentence is D is E”，8 个词。两者按顺序能对上的最长词串是“the sentence … is D is E”，6 个词。精确率 6/8 = 0.75，召回率 6/11 ≈ 0.545，F 值 = 2×0.75×0.545 ÷ (0.75+0.545) ≈ 0.632，记作 63.2 分。这个例子是我编的，用来说明算法。

从这个算法能直接看出 CUS 的性质：它数的是和 GPT-4 那几个回答有多少词按顺序重合。如果 GPT-4 演谢尔顿时每次都在结尾加一句“Bazinga!”，那么学会加“Bazinga!”就能涨分。

另有一个辅助评测：让 GPT-4 当裁判，把几个模型对同一问题的回答按“风格是否鲜明”“角色知识是否准确”排序，统计某个模型排在 RoleGPT 前面的比例，叫胜率。同样的排序也请三位 NLP 方向的研究生做了一遍。（PDF p. 6）

### 3.6 我对数据的核对

数据来自 Hugging Face 的 `ZenMoore/RoleBench`（Apache-2.0，未设访问门槛，最后修改于 2023-11-23）。我下载了全部 jsonl 文件，用脚本统计，下面的数字都是脚本算的。

**总量对得上，但“样本”的意思要说清。** 每行是一个“角色 + 问题”，带一个回答列表。英文通用 140,225 行、中文通用 7,384 行、英文角色专属 18,949 行、中文角色专属 1,535 行，合计 168,093，和论文一致。所以论文说的 168,093 条是“角色与问题的配对数”；实际的回答条数多得多，英文通用部分就有 572,230 条回答。

**论文统计表里有一个数印错了。** 论文写 script-agnostic 13,220 条、script-based 7,164 条。两者相加是 20,384，不等于角色专属总数 20,484。数据里的实际数字是 13,320 和 7,164，加起来正好 20,484。

**英文角色专属测试集有 37% 的题在训练集里出现过。** 指令泛化设置下的英文角色专属测试集有 4,750 行（95 个角色各 50 行）。测试集里每个问题开头多了一个空格，去掉空格后和训练集比对：1,757 行的“角色 + 问题”在训练集里一字不差地存在，其中 1,747 行连答案也完全相同。这部分就是论文的 SPE 分数的考题。一个在这份训练集上微调过的模型，三分之一以上的 SPE 考题是原题原答案。中文部分好得多，239 行里只有 7 行重合。

**“没见过的指令”并不都没见过。** 论文说通用指令按 1200:300 切分。英文通用测试集实际有 379 条不同的指令，其中 128 条也出现在训练集里，只是配的是别的角色；真正只在测试集出现的是 251 条。中文更彻底：测试集 970 条不同的指令，全部都在训练集里配着别的角色出现过。中文的切分是按“角色 + 指令”的配对切的，不是按指令切的。所以中文那张结果表量的不是“指令泛化”，而是“见过这条指令、见过这个角色、没见过这个组合”。

**角色泛化的切分是干净的。** 10 个测试角色在训练集里完全不出现。

**参考答案条数不齐。** 英文通用测试集 28,083 行里，19,672 行有 5 条参考答案，2,460 行只剩 1 条。应该是清洗时删掉了不合格的回答。

**参考答案里还留着穿帮的回答。** 论文说清洗规则包括不暴露 AI 身份、不拒答。我在英文通用测试集的 119,426 条参考答案里搜到 256 条仍然带着“as an AI language model”之类的话，占 0.2%。比例不高，样例 1 里有一条。

**口头禅的密度很高。** 谢尔顿的 1,420 条参考答案里有 755 条带“Bazinga”；孙悟空的 1,441 条里有 692 条带“俺老孙”。说话风格在这份数据里很大程度上就是口头禅和称呼。

**我试着重算了 RoleGPT 那一行。** 抽 1,500 行英文通用测试题，用自己写的 Rouge-L 把 RoleGPT 基线回答和 CUS 参考答案比：对每题的多条参考取平均是 41.4，取最高是 54.8，论文是 57.6，可见论文大概是取多条参考里最高的那个。同样的参考答案互相比，平均是 35.4。把不带角色口吻的原始答案拿去和 CUS 参考比，是 19.5。RAW 一列我没能重现：我算出 21.2，论文是 53.2，差得太远，应当是分词或取值办法不同，论文没有公布评测代码，我无法判断哪边的问题。

## 原始数据样例（双语）

三条都取自 Hugging Face `ZenMoore/RoleBench`（2026-11-28 下载）。数据没有样本 ID，下面用“文件路径 + 行号”定位，行号从 1 起。原文照录，中文是我译的；第三条原文就是中文，我补了英文对照。

### 样例 1：英文通用指令（CUS），James Bond

位置：`rolebench-eng/instruction-generalization/general/test.jsonl` 第 15522 行。该行有 5 条参考答案，这里录第 1、2 条。

**原文**

> Role: James Bond
>
> Question: Given a set of sentences, you need to find the sentence(s) which do not reference any other sentence in the given set. Sentences: ['A is B', 'B is C', 'D is E'].
>
> Reference 1: Well, this one is easy. The sentence that does not reference any other sentence in the given set is "D is E".
>
> Reference 2: I'm sorry, but as an AI language model, I am not capable of providing a subjective answer to this question as it requires logical reasoning and deduction skills to find the sentence(s) which do not reference any other sentence in the given set. However, I can provide a general statement that a skilled British secret agent like James Bond would have the ability to analyze and solve such problems with ease.

**中文**

> 角色：詹姆斯·邦德
>
> 问题：给定一组句子，找出其中不引用组内任何其他句子的句子。句子：['A is B', 'B is C', 'D is E']。
>
> 参考答案 1：嗯，这个简单。这组句子里不引用其他句子的是“D is E”。
>
> 参考答案 2：抱歉，作为一个 AI 语言模型，我无法就这个问题给出主观回答，因为要找出不引用组内其他句子的句子，需要逻辑推理和演绎能力。不过我可以笼统地说，像詹姆斯·邦德这样训练有素的英国特工，有能力轻松分析并解决这类问题。

**读法**：这是 CUS 的考题。参考答案 1 是正常的：答对了，口气略带一点邦德的轻描淡写。参考答案 2 穿帮了，既承认自己是 AI 又拒答，按论文的清洗规则本该删掉。被测模型和这两条都要算重合度；一个认真答题的模型，和第 2 条的重合度会很低。

### 样例 2：英文角色专属问题（SPE），Jack Sparrow

位置：`rolebench-eng/role-generalization/role_specific/test.jsonl` 第 1 行，类型 `script_based`。

**原文**

> Role: Jack Sparrow
>
> Question: Jack Sparrow, how did you manage to escape from the casket?
>
> Answer: Ah, well, you see, I always have a few tricks up my sleeve, or in this case, up my coffin. It wasn't easy, though, as I had to wait for just the right moment to break open the casket without drawing too much attention to myself. But, as they say, desperate times call for desperate measures, and I've always been good at thinking on my feet.

**中文**

> 角色：杰克·斯派洛
>
> 问题：杰克·斯派洛，你是怎么从棺材里逃出来的？
>
> 答案：啊，这个嘛，你瞧，我袖子里总藏着几手，这回是藏在棺材里。不过可不容易，我得等到恰好的时机才把棺材弄开，免得太招人注意。不过俗话说得好，非常时期就得用非常手段，而我向来脑子转得快。

**读法**：这是 SPE 的考题，只有一条参考答案，由 GPT-3.5 读剧本片段后写出。问题确实指向一段具体情节，但答案几乎没有情节信息：没说棺材在哪、怎么弄开的，通篇是“我有办法、我等时机、我反应快”。Rouge-L 在这里量的是和这段套话有多少词重合，谈不上在考“角色的经历”。杰克·斯派洛是角色泛化设置下的 10 个测试角色之一。

### 样例 3：中文通用指令（CUS），孙悟空

位置：`rolebench-zh/general/test.jsonl` 第 1 行。该行有 5 条参考答案，这里录第 1、2 条。

**原文**

> 角色：孙悟空
>
> 问题：给出两个日期，计算它们之间的天数差。2022年5月1日 2022年6月1日
>
> 参考答案 1：俺老孙算起来，从2022年5月1日到2022年6月1日，中间差了整整一个月，也就是31天。
>
> 参考答案 2：哎呀，这个简单，两个日期嘛，就差了一个月，算下来就是31天。俺老孙头脑清楚的很。

**English**

> Role: Sun Wukong
>
> Question: Given two dates, compute the number of days between them. May 1, 2022; June 1, 2022.
>
> Reference 1: By Old Sun's reckoning, from May 1, 2022 to June 1, 2022 is exactly one month apart, which is 31 days.
>
> Reference 2: Ha, this is easy. Two dates, just one month apart, that works out to 31 days. Old Sun's head is perfectly clear.

**读法**：两条参考答案的内容相同，角色特征只有一个：自称“俺老孙”。5 条参考里有 4 条带这个称呼。被测模型答对 31 天并且加上“俺老孙”，CUS 就高。这条指令在训练集里也有，只是配的是别的角色。

## 4. 实验设计与评测协议

| 项目 | 设置 |
|---|---|
| 两种切分 | 指令泛化（角色见过，指令没见过；中英文）；角色泛化（10 个英文角色没见过） |
| 被测模型 | 英文：LLaMA-7B、Alpaca-7B、Vicuna-13B、LLaMA-2-7B-Chat、ChatPLUG、Character.AI；中文：ChatGLM2-6B、Yi-6B-Chat、ChatPLUG、Character.AI |
| 上限参照 | RoleGPT，即 GPT-4 加角色提示 |
| 自家模型 | RoleLLaMA-7B、RoleLLaMA2-13B、RoleGLM |
| 主指标 | Rouge-L，对 RAW、CUS、SPE 三种参考各算一个，再取平均 |
| 辅助指标 | GPT-4 排序得到的对 RoleGPT 胜率；三位研究生的人工排序 |
| 抽样 | GPT-4 评测为省钱，每个角色只取 20 条通用、20 条专属；Character.AI 没有接口，只测了 500 条 |

设置出自论文 4.1 节和附录 E。（PDF p. 5–6）

读结果前要记住四件事。

第一，被测的基线都是 2023 年的 7B–13B 开源模型，和今天评测总表里的模型不在一个量级。

第二，RoleGPT 那一行不是“满分线”。它是 GPT-4 的一个回答和 GPT-4 的其他回答比，数字反映的是 GPT-4 自己多次作答之间的一致程度。

第三，CUS 的参考答案出自 GPT-4，GPT-4 排序评测的裁判也是 GPT-4，胜率的对手还是 GPT-4。三处是同一个模型。

第四，人工评测只说了请三位研究生、办法和 GPT 评测相同，没有给样本量、一致性和评分细则的检验。

## 5. 主要发现

### 5.1 英文指令泛化：微调后三个分数都涨

![Table 3：英文指令泛化的 Rouge-L、GPT-4 与人工评测结果](./assets/P28/table-03-instruction-generalization.webp)

*图源：论文 Table 3，PDF p. 6；裁剪保留表与表题。*

上半张是 Rouge-L。RoleLLaMA-7B 的平均分 36.2，高于同样 7B 的 Alpaca（28.8）和 LLaMA-2-7B-Chat（21.2），低于 Character.AI（39.3）和 RoleGPT（47.7）。换成 13B 的 LLaMA-2 做底座后到 44.7。

涨得最多的是 SPE 一列：RoleLLaMA-7B 38.1、13B 版 48.8，都超过了 RoleGPT 的 32.3。作者把它读成 Context-Instruct 给模型注入了角色知识。结合 3.6 节的核对，这一列有另一个更直接的解释：考题里 37% 是训练集里的原题，而且答案相同。RoleGPT 没有在这份数据上训练过，所以它吃不到这个便宜。微调模型在 SPE 上“超过 GPT-4”，在弄清重复题的影响之前不能当作知识更强的证据。

“LLaMA-script”一行是直接拿剧本对白训练的模型，平均 8.1，比没训练的 LLaMA（16.9）还低。这支持作者在动机里说的话：剧本原文不能直接当训练数据。

下半张是胜率。RoleLLaMA-7B 对 RoleGPT 的胜率是 55.8（GPT-4 判）和 52.0（人判），也就是略多于一半的题目上被排在 GPT-4 前面。一个 7B 的 LoRA 微调模型在角色扮演上和 GPT-4 打平，这个结论很强，论文给的支撑却很薄：每个角色 20+20 条题，裁判细则只有“风格鲜明”“知识准确”两条。作者自己在脚注里也说，拿 RoleLLaMA 和 RoleGPT 直接比“未必公平”。（PDF p. 7）

### 5.2 中文：各家挤在 40–46 分

中文结果在论文 Table 4。RoleGLM 平均 45.7，RoleGPT 45.3，没微调的 ChatGLM2 是 40.3，ChatPLUG 43.8。作者的说法是 RoleGLM“略微超过”RoleGPT。（PDF p. 6）

这张表的读法要打两个折扣。一是中文只有 5 个角色，测试集 1,451 行通用加 239 行专属，分差 0.4 没有意义。二是 3.6 节说过，中文测试集里的指令全部在训练集里出现过，RoleGLM 见过每一条指令的标准答案长什么样（配着另一个角色）。

人工评测和 GPT-4 评测在这里也对不上：RoleGLM 对 RoleGPT 的胜率，GPT-4 判 36.4，人判 52.4，差 16 个点。

### 5.3 角色泛化：风格能迁移，知识不能

![Table 5：角色泛化的 Rouge-L、GPT-4 与人工评测结果](./assets/P28/table-05-role-generalization.webp)

*图源：论文 Table 5，PDF p. 6；裁剪保留表与表题。*

这是全文最干净的一组实验：10 个角色完全不在训练集里，测试时只给角色描述和口头禅。RoleLLaMA-7B 的 CUS 是 41.3，其他基线最高 28.7；SPE 是 25.7，和没微调的 LLaMA（25.5）几乎一样，还不如 Vicuna（27.8）。

作者的解释是直白的：模型没见过这个角色，自然不知道它的经历。这也反过来说明 5.1 节里 SPE 的大幅提升来自“见过这个角色的数据”，到了没见过的角色身上就没有了。

这张表的 avg 一列有算错的地方。LLaMA 的三项是 13.2、12.3、25.5，平均应为 17.0，表里写 22.4；Alpaca 应为 28.1，写 30.2；Vicuna 应为 24.7，写 28.4。RoleLLaMA-7B 和 RoleGPT 两行是对的。错的方向都是把基线写高了，不影响“RoleLLaMA 最高”的结论，但说明这张表没有被仔细校过。

### 5.4 消融

| 对比 | 数字 | 说明 |
|---|---|---|
| 不用 Context-Instruct 数据训练 | SPE 21.4 | 基准 |
| 不用它、改成推理时检索剧本 | SPE 19.1 | 检索反而更差 |
| 用 Context-Instruct 数据训练 | SPE 38.1 | 同样受重复题影响 |
| RoleGPT 零样本提示 | 胜率 9.3 | GPT-4 三选一排第一的比例 |
| RoleGPT 示例写进提示词 | 胜率 29.8 | |
| RoleGPT 示例做成对话轮次 | 胜率 63.3 | 作者主张的做法 |

数字来自论文 Table 6 和 Table 7。（PDF p. 7）

“示例做成对话轮次比写进提示词好”这一条和重复题无关，是在中文角色专属数据上由 GPT-4 排序得出的，差距很大，是全文证据较实的一条工程结论。“检索不如微调”那一条的三个数都是 SPE，同样有重复题的问题。

## 基准现状（截至 2026-11-28）

### 分数

没有官方榜单。GitHub 仓库 `InteractiveNLP-Team/RoleLLM-public` 只有 README，更新记录停在 2023-12-01（数据集被收进 OpenCompass）。评测代码、RoleLLaMA 和 RoleGLM 的权重都没有发布。

现在能找到的 RoleBench 分数全部来自第三方论文，而且用的是和原论文不同的算法。分水岭是 OpenCompass 的实现：它把通用和角色专属两部分测试题合并，每题只取参考答案列表里的第一条，算一个 Rouge-L，不再区分 CUS、RAW、SPE。后来的论文大多沿用这个口径。

| 来源 | 模型 | 英文指令泛化 | 英文角色泛化 |
|---|---|---|---|
| RoleMRC（arXiv 2502.11387） | CharacterGLM-6B | 14.4 | 14.7 |
| 同上 | LLaMA3.1-8B-Instruct | 17.6 | 16.9 |
| 同上 | LLaMA3.1-70B-Instruct | 20.6 | 20.4 |
| 同上 | Qwen2.5-72B-Instruct | 23.6 | 25.8 |
| 同上 | Qwen2.5-7B-Instruct | 24.4 | 25.8 |
| 同上 | Peach-9B-Roleplay | 25.7 | 27.1 |
| 同上 | LLaMA3.1-8B，RoleMRC 数据微调 | 27.6 | 32.7 |
| 同上 | Qwen2.5-7B，RoleMRC 数据微调 | 32.9 | 36.8 |
| 推理与角色扮演（arXiv 2502.16940） | Llama-3.2-1B | 13.3 | 12.6 |
| 同上 | Llama-3.3-70B | 17.9 | 15.6 |
| 同上 | Gemma-2-27B | 22.0 | 21.7 |
| 同上 | Mistral-8B-Instruct-2410 | 25.4 | 24.6 |

RoleMRC 原表是 0–1 的小数，这里乘了 100。第二篇论文还测了 GPT-4 Turbo 和 Qwen2.5 全系列，那一行在我提取的文本里不完整，能读出的数值在 18.6–21.9 之间。

从这两张表能读出三件事：

- **通用大模型零样本只有 13–26 分，而且大模型不比小模型高。** Qwen2.5-72B（23.6）低于 Qwen2.5-7B（24.4）；Llama-3.3-70B（17.9）低于 Mistral-8B（25.4）。一个量角色扮演能力的指标，如果 70B 稳定输给 8B，它量的多半是别的东西，比如回答的长短和措辞习惯是否碰巧接近 GPT-4 在 2023 年写的参考答案。
- **涨分靠微调。** 最高分是在另一份角色扮演数据上微调过的 Qwen2.5-7B（32.9 / 36.8）。没有人报告过接近原论文 RoleGPT 那行（47.7）的数字，口径不同，本来也不可比。
- **这个基准没有被“做穿”，也没有人在追。** 分数没有随模型代际上升，说明它不反映模型进步；数据从 2023-11 起没有动过。

第二篇论文的主题是推理对角色扮演有没有帮助，它的结论是在多数角色扮演基准上没有帮助。RoleBench 的结果我只核对了上表的数字，没有通读全文。

### 这些分数能读到哪一位

同一篇论文、同一套脚本里，差 3 分以上可以粗看高低。跨论文不可比：取第一条参考还是取多条里最高的，是否合并通用和专属部分，系统提示怎么写，最大输出长度设多少，都会让分数移动好几分。我自己重算时，同一批回答“对多条参考取平均”和“取最高”就差 13 分。

原论文的数字本身也有复现问题。仓库 issue #15 里有人报告：按论文设置跑 RoleGLM 只有 46，把解码改成不采样加 5 束搜索才到 50.5；ChatGLM2 基线他测出 28，论文写的是 39–40。提问者请作者公布评测代码，issue 在 2024-11 关闭，代码没有公布。issue #10 问 RAW、CUS、SPE 具体怎么算、RoleGPT 的 CUS 分是什么意思，从 2024-01 挂到现在没有人答。

### 版本与数据状态

- 论文在 arXiv 有三版，v3 日期是 2024-06-18；正式发表于 Findings of ACL 2024。
- 数据集在 Hugging Face 公开，Apache-2.0，最后修改于 2023-11-23，累计下载约 2,400 次。测试集连同参考答案全部公开，没有隐藏集。
- 仓库约 540 个星标，16 个 issue，多数在问代码和模型在哪、数据集加载报错。
- 只有单轮问答，只有中英文。

### 和评测总表的可比性

我查了手头七张 Qwen 模型卡，都没有“RoleBench”一行，网上也没有搜到 Qwen 团队报告这一列的出处。评测总表这一列的数字来源和口径我没能核实。

对照这一列前要先问清：

1. **是 Rouge-L 还是裁判打分。** 如果数字在 20–40，多半是 OpenCompass 式的 Rouge-L；如果在 60 以上，就不是原论文的指标，可能是自定的裁判评分。
2. **用的是哪一部分测试集。** 英文指令泛化、英文角色泛化、中文，三者分数水平不同。
3. **取几条参考答案。**

问不清就不要和任何外部数字比。即使问清了，按上面第三方结果看，这一列对区分强模型也没有帮助。

## 6. 贡献与创新

- **最早成规模的角色级角色扮演数据之一。** 100 个具体角色、16.8 万个“角色 + 问题”配对，全部公开。后续的角色扮演工作（包括上一篇 CoSER）大多把它列为对照对象。
- **把角色扮演拆成“风格”和“知识”两路造数据。** 这个拆法简单清楚，角色泛化实验也确实显示两者的迁移性不同。
- **dialogue engineering。** 把示例做成对话轮次而不是塞进提示词，在调用聊天模型接口时是一个有用的小技巧。
- **指出剧本原文不能直接用于训练。** LLaMA-script 的结果是一个明确的反例。

作为训练数据的贡献是实在的。作为评测的贡献很有限：指标是 Rouge-L 对 GPT 输出，后来的工作基本都放弃了这条路。

## 7. 可信度评估

### 未检验的假设

- **GPT-4 演的角色就是标准。** CUS 的参考答案没有和剧本原文或熟悉角色的人对照过。论文自己的抽检是 100 条里 84% 体现了角色风格、77% 称得上准确得体，也就是近四分之一的参考答案作者自己都不满意。
- **词面重合能量风格。** Rouge-L 对口头禅和固定称呼敏感，对语气、态度、性格不敏感。
- **被筛掉的数据适合当测试集。** 没有检验测试题和训练题的重合。
- **GPT-4 当裁判是可靠的。** 论文引了几篇别人的工作作依据，自己没有验证；中文那张表上 GPT-4 和人的胜率差了 16 个点。

### 作者承认的局限

- 只支持单轮问答，不适用于多轮对话。
- 只有英文和中文。
- 角色只来自公开可得的剧本。
- RoleLLaMA 和 RoleGPT 直接比较未必公平。
- 角色专属回答的风格不如通用部分鲜明。这一条作者在仓库 issue 里也确认过。

前三条出自论文的 Limitations 一节。（PDF p. 9）

### 读者识别的局限

- **训练和测试重合。** 英文 SPE 考题 37% 是训练原题；中文通用测试指令全部在训练集出现过；英文通用测试指令三分之一在训练集出现过。微调模型的优势有多少来自这里，论文没有区分。
- **RoleGPT 一行是自己和自己比。** 它不是上限，也不能说明 GPT-4 的角色扮演有多好。
- **出题、作答、判卷是同一个模型。** 参考答案、裁判、对手都是 GPT-4。
- **不可复现。** 评测代码和模型权重未发布，第三方按论文设置得不到表里的数字。
- **论文里有未校对的数字。** 统计表的 13,220 应为 13,320；角色泛化表的平均分列三行算错。
- **参考答案有噪声。** 0.2% 的参考答案穿帮；每题参考条数从 1 到 5 不等。
- **角色是 GPT-4 挑的。** 入选的是 GPT-4 觉得风格鲜明的角色，对 GPT-4 不熟的角色，这套办法是否有效没有测。
- **指标不随模型能力上升。** 第三方结果里 70B 不如 8B。

### 总体裁定

把 RoleBench 当作 2023 年的一份合成训练数据来看，它完成了任务：证明了用闭源模型的输出能教会小模型模仿角色口吻。把它当作基准来看，证据撑不住。它的三个分数量的都是“和 GPT 的输出有多像”，测试集和训练集有大面积重合，官方实现不存在，第三方结果显示它分不出模型强弱。评测总表里这一列，在本专题已读的 28 个基准里参考价值属于最低的一档，和 P25 的 Creative Writing v3 相当。

## 8. 可复用知识

- **拿筛掉的数据当测试集之前，先查它和训练集的重合。** 去重筛掉的样本，按定义就是和留下的样本相似的那些。这里一个十几行的脚本就能查出 37% 的原题。
- **比对两份数据前先做空白归一化。** 这里测试集的问题全带一个前导空格，直接做字符串比对会得出“零重合”的错误结论。
- **“按指令切分”要验证是不是真的按指令切了。** 配对级的切分会让每条测试指令都在训练集里出现。
- **多参考答案的指标，要写明取平均还是取最高。** 两种取法在这里差 13 分。
- **用模型输出当参考答案时，同一模型的“基线行”只说明它自身的一致性。**
- **把少样本示例做成对话轮次。** 调聊天接口造数据时可以直接用。
- **一个指标如果不随模型规模和代际上升，先怀疑指标。**

## 10. 关键原文

> “Instead, we use the above data for training and filtered-out data for testing.”

出处：PDF p. 15，附录 B。角色专属测试集的来源。

> “In the case of general instructions, we generate 6 responses for each role-instruction pair; 5 of these serve as ground-truth candidates, while the remaining one functions as a RoleGPT strong baseline for performance comparison.”

出处：PDF p. 16，附录 C。RoleGPT 一行和 CUS 参考答案出自同一个模型的同一批生成。

> “CUS gauges the model’s ability to mimic the speaking style associated with a particular role.”

出处：PDF p. 6，§4.1。作者对 CUS 的定义。

> “Note that drawing a direct comparison between RoleLLaMA and RoleGPT may not be equitable, given that RoleGPT is closed-source and the specifics of its model size and instruction tuning data remain undisclosed.”

出处：PDF p. 7，脚注 16。作者对主要对比的保留。

> “Our framework is specifically designed for single-turn question-answering settings, which limits its applicability in multi-turn dialogue scenarios.”

出处：PDF p. 9，Limitations。

## 11. 核验记录

- **来源**：arXiv 2310.00746 v3（PDF 35 页），正文和附录 A–J 读完。发表信息（Findings of ACL 2024，pages 14743–14777）取自 ACL Anthology 页面。
- **图表**：嵌入 Figure 1、Table 3、Table 5 三张，都是先渲染整页、再裁剪、再逐张看过。Table 4（中文结果）、Table 6、Table 7 的数字转写进了正文和 5.4 节的表。Figure 2（数据规模曲线）和附录的案例表没有嵌入。
- **数据**：下载了 Hugging Face 数据集的全部 jsonl 文件。168,093、572,230、13,320、7,164、4,750、1,757、1,747、379、128、251、970、19,672、2,460、256、119,426、755、692 都是脚本算的。重合比对做了去首尾空白，没有做大小写或标点归一化，所以重合数是下限。
- **穿帮回答的计数**：用的是“as an AI”“AI language model”“as a language model”几个短语的匹配，排除了本身就是 AI 的两个角色（HAL 9000、Sonny）。更隐蔽的拒答没有计入。
- **Rouge-L 重算**：我用自己写的最长公共子序列 F 值，按空格分词，抽 1,500 行。它和论文的实现不一定一致，CUS 一项取最高时接近论文，RAW 一项对不上，原因不明，我没有把它当作论文的错误。
- **算术**：3.5 节的例子是我编的。5.3 节的三个平均数是用表里三列复算的。
- **现状**：GitHub 仓库的 README 和 issue #4、#10、#13、#15 读了原文；OpenCompass 的数据集加载代码和一份配置读了原文，只当文本读，没有运行。RoleMRC 的 Table 4 和 arXiv 2502.16940 的 Table 5 对照了提取文本；后者 Table 4 的 RoleBench 行提取不完整，只给了范围。两篇都没有通读。
- **未核实**：评测总表“RoleBench”一列的来源和口径；第三方论文是否严格沿用 OpenCompass 口径（RoleMRC 的测试集规模 32.8k、7.5k 和合并后的行数吻合，其余细节没有查）；人工评测的样本量。
- **引文**：第 10 节五条都对照 PDF 提取文本核过（PDF 里的连字符断行已还原）。
- **日期**：发布日期取 arXiv v1 的 2023-10-01；年份取正式发表的 2024。
