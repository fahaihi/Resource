---
title: "SciCode: A Research Coding Benchmark Curated by Scientists"
type: paper
order: 10
summary: "SciCode's design (research code, step decomposition, execution-based grading) is the closest of the science benchmarks to coding work, but its test cases have not held up to two years of heavy use: the official leaderboard stopped in February 2025…"
summaryZh: SciCode 的设计思路（科研代码、拆步、执行判分）是科学类里和代码方向最贴近的，但它的测试用例质量撑不起后来两年的使用强度：官方榜停在 2025 年 2 月…
date: 2026-11-28
lang: zh
tags:
  - 科学
paper:
  title: "SciCode: A Research Coding Benchmark Curated by Scientists"
  authors: Minyang Tian, Luyu Gao, Shizhuo Dylan Zhang et al.
  venue: NeurIPS 2024 Datasets & Benchmarks（UIUC × Argonne × CMU × Princeton 等）
  url: https://arxiv.org/abs/2407.13168
---

> [!note] 系列位置 10 / 56
> 科学类第 7 篇；对应总表的 scicode 列

> [!abstract] 快速导读
> **问题**：通用代码基准大多考软件工程或算法题，科学基准大多考问答。没有一个基准同时考"懂这门科学"和"把它写成能跑的数值代码"。
> **做法**：请 16 个自然科学子领域的研究者，从自己的科研脚本和经典论文里出 80 道大题，拆成 338 道小题。每道小题给函数头和说明，模型写 Python 函数，用预先算好的标准输出逐条比对。大题要所有小题都过才算对。
> **结论**：论文发布时最好的模型（Claude 3.5 Sonnet）在最贴近实际的设置下只做对 4.6% 的大题，也就是 65 道里的 3 道。
> **可信度提醒**：2026 年 8 月的一份独立审计在 65 道测试大题里查出 263 处缺陷，其中 192 处会把正确解答判错。修完之后，头部模型的小题正确率从 45%–60% 升到 84%–98%。今天榜上的分数量的主要是题目缺陷，而不是模型能力。

> [!summary] 一句话结论
> SciCode 的设计思路（科研代码、拆步、执行判分）是科学类里和代码方向最贴近的，但它的测试用例质量撑不起后来两年的使用强度：官方榜停在 2025 年 2 月，第三方榜已把它标为"待审查"并移出综合指数，读这一列分数前要先问清是原版还是修正版、带不带背景、按小题还是按大题。

## 1. 研究背景与动机

2024 年年中，代码基准分成两路。一路考编程本身：HumanEval、MBPP 考单个函数，SWE-bench 考改仓库。另一路考科学知识，形式是问答或选择题。作者想要的是两者的交集：研究者日常写的那种数值脚本，比如算一个晶格模型的拓扑数、跑一段分子动力学。这类任务既要知道该用哪个公式和算法，又要把它正确写成 NumPy 代码，两头任何一头错了结果就不对。

论文对这个基准提了四点设计目标：题目来自研究者的日常科研任务或有影响力的论文；与公开数据集零重叠，以防污染；同时考知识、推理、拆解和整合；可以切换设置（给不给科学背景、前序步骤用标准解还是模型自己的解）来分别观察不同能力。同一页的脚注还交代了一件事：多数题目对当时最好的模型也太难，所以修订时经常简化题目设置、补充背景（PDF p. 2）。

这个脚注值得记住。它说明题目难度是对着 2024 年的模型往下调过的，而调的方式（简化、加说明）会改动题面与标准解之间的对应关系，后面审计查出的不少缺陷正出在这种对应上。

## 2. 研究问题与核心主张

论文要回答的问题是：当时的语言模型能不能替研究者写出正确的科研代码。

核心主张有三条。第一，SciCode 的题目真实、难、未被污染。第二，在"不给背景、前序步骤用模型自己生成的代码"这个标准设置下，最好的模型只解出 4.6% 的大题。第三，给了科学背景后分数明显上升但仍然很低，说明短板既在知识也在实现（PDF p. 1）。

读的时候要分清两个层次的分数。小题正确率是把所有小题当成独立题目来数；大题正确率要求一道大题的全部小题都通过。后者严得多，论文把它当作主指标，但后来流行的第三方榜报的是前者。

## 3. 核心概念与方法机制

### 3.1 一道题长什么样

每道大题有一个总描述、一份允许使用的依赖列表（基本只有 NumPy、SciPy、SymPy 这一类），然后拆成若干小题。每道小题包含一句任务说明、一个带文档字符串的函数头、可选的"科学背景"段落，以及一组测试用例。论文用 Haldane 模型的陈数计算做示例，下图是它的结构。

![Figure 1：一道大题拆成三道小题的结构](./assets/P10/figure-01-example.webp)

图的左上是大题：扫描参数，生成一张陈数表。它被拆成三步：先写出哈密顿量 `calc_hamiltonian`，再对单组参数算陈数 `compute_chern_number`，最后在参数网格上循环 `compute_chern_number_grid`。后一步的函数要调用前一步的函数，所以三步是一条链。粉色的 Background 块是研究者写的背景说明，评测时可以给也可以不给；黄色的 Question 和青色的函数头总是给。附录给出了这道题的完整版本，其中的领域测试是：格点能量取零时，相位为正陈数应为 1，相位为负应为 −1（PDF p. 2）。

*图源：论文 Figure 1，PDF p. 2；裁剪保留图与图注。*

### 3.2 数据规模与学科分布

全集 80 道大题、338 道小题，平均每道大题约 4.2 步，中位数 3 步，最长 15 步。分成开发集 15 道大题（50 道小题）和测试集 65 道大题（288 道小题）。学科上物理占将近一半：

| 大类 | 子领域（大题数） | 合计 |
|---|---|---|
| 物理 | 凝聚态 13、光学 10、量子信息 6、计算物理 5、天体物理 2、粒子物理 1 | 37 |
| 数学 | 数值线性代数 8、计算力学 5、计算金融 1 | 14 |
| 材料 | 半导体 7、分子建模 6 | 13 |
| 化学 | 量子化学 5、计算化学 3 | 8 |
| 生物 | 生态 6、生物化学 1、遗传 1 | 8 |

题目类型大致三种：数值方法（如 Lanczos 迭代、Crank–Nicolson）、系统模拟（如伊辛模型、分子动力学恒温器）、科学计算（如从公式算吸收系数）。有几道题复现的是诺贝尔奖级别工作里的方法，例如密度泛函的自洽场迭代、中微子振荡的混合矩阵、光镊（PDF p. 3）。

### 3.3 怎么判对错

每道小题有两类测试。数值测试是给定输入，把模型函数的输出和预先用标准解算好的目标值用 `np.allclose` 比对。领域测试检查物理上应该成立的结果，例如二维伊辛模型的相变温度应该在 2.269 附近。目标值存在一个单独的 HDF5 文件里，题面 JSON 里只写 `target`。

题目的校验分三轮。第一轮由至少两位同领域研究者核对科学正确性。第二轮由一位其他领域的研究者检查题面是否清楚、信息是否足够。第三轮让 GPT-4 来做题，研究者分析它的解答，必要时重新设计数值测试以防错误解答蒙混过关，也可能再改一遍题面消除歧义（PDF p. 5）。

注意第三轮防的是"错的被判对"。反方向的问题，也就是"对的被判错"，三轮里没有哪一轮专门查：没有人拿另一份独立写的正确实现去跑测试。项目的 FAQ 也承认这一点，说没有让其他研究者实际动手完成题目，而是把"复现"这一步交给了 GPT-4。这正是两年后审计的切入点。

### 3.4 评测设置与链式判分

论文定义了三个开关（PDF p. 6）：

- **背景**：给不给研究者写的科学背景。
- **前序步骤**：做第 k 步时，前 k−1 步的代码用标准解，还是用模型自己之前生成的。用自己的更真实，也更难，因为错误会累积。
- **计分层次**：按小题，还是按大题（全部小题通过才算）。

"不给背景、用模型自己的前序代码"被定为标准设置，理由是最接近研究者实际使用模型的方式。

链式判分的后果可以用一个算例看清。假设一道大题有 5 步，模型每步独立做对的概率是 80%。大题全对的概率是 0.8 的 5 次方，约 33%。换成 10 步，就只剩 11%。所以小题 26% 而大题只有 4.6% 并不矛盾。反过来也成立：只要链上有一步的测试本身有毛病，这道大题就永远拿不到分，不管模型多强。

## 原始数据样例（双语）

以下三条取自 Hugging Face 数据集 `SciCode1/SciCode` 的 `test` 划分（Apache-2.0 许可，2026-11-28 通过 datasets-server 接口读取）。测试划分不带标准解代码，测试里的 `target` 值存在另外的 HDF5 文件中。为了篇幅，每题只摘大题描述和一到两道小题，英文为原文，中文为我的翻译。

### 样例 1：`problem_id = 74`，Householder_QR（数学·数值线性代数，共 1 步）

**大题描述（原文）**

> Create a function to compute the factor R of a QR factorization of an $m\times n$ matrix A with $m\geq n$.

**中文**：写一个函数，计算 m×n 矩阵 A（m ≥ n）的 QR 分解中的因子 R。

**背景（原文节选）**

> Householder is a form of orthogonal triangularization. … In real case, two possible reflections across two different hyperplanes can be chosen. To achieve better numerical stability, we should select the direction that is not too close to itself. Therefore, we choose $v = -sign(x_1)||x||e_1-x$.

**中文**：Householder 是一种正交三角化方法。……实数情形下有两个超平面可供选择作反射。为了数值稳定，应选离自身不太近的方向，因此取 v = −sign(x₁)‖x‖e₁ − x。

**函数头与一条测试（原文）**

```python
def householder(A):
    '''Inputs:
    A : Matrix of size m*n, m>=n
    Outputs:
    A : Matrix of size m*n
    '''

A = np.array([[4, 1, 3], [2, 6, 8], [1, 4, 7]], dtype=float)
A_transformed = householder(A)
assert np.allclose(A_transformed, target)
```

**读法**：题面只有一句话，测试却要求输出矩阵和目标值逐元素一致。QR 分解的 R 在符号上并不唯一：最后一列那个 1×1 的反射做或不做都是合法的 QR 分解，只差最后一个对角元的正负号。审计论文把这道题列为"未说明约定"的典型：题面没说选哪种，标准答案只认一种。一个数学上完全正确的实现有一半机会被判错。

### 样例 2：`problem_id = 72`，ising_model（物理·凝聚态，共 9 步）

**大题描述（原文）**

> Write a Python script to find the transition temperature of a periodic 2D Ising model with J = 1 and B = 0 using the Metropolis-Hastings algorithm. The lattice should be of dimension (N, N).

**中文**：写一个 Python 脚本，用 Metropolis–Hastings 算法求周期边界二维伊辛模型（J = 1，B = 0）的相变温度。格点尺寸为 (N, N)。

**小题 72.2（原文，照录）**

> Write a Python function to calculate the total energy for the site `(i, j)` of the periodic Ising model with dimension `(N, N)` given a 2D `lattice` whose element is either 1 or -The `neighbor_list` function is given in .

**中文**：写一个 Python 函数，给定元素为 1 或 −（原文此处断掉）的二维 `lattice`，计算周期伊辛模型在格点 `(i, j)` 处的总能量。`neighbor_list` 函数见（原文此处缺失）。

**小题 72.9 的函数头与两条测试（原文）**

```python
def calc_transition(T_list, mag2_list):
    '''Calculates the transition temperature by taking derivative
    Args:
        T_list: list of temperatures
        mag2_list: list of magnetization^2/N^4 at each temperature
    Return:
        float: Transition temperature
    '''

np.random.seed(0)
Ts = [1.6, 2.10, 2.15, 2.20, 2.25, 2.30, 2.35, 2.40, 2.8]
mag2 = scan_T(Ts=Ts, N=5, nsweeps=100)
assert np.allclose(calc_transition(Ts, mag2), target)

np.random.seed(0)
Ts = [1.6, 2.10, 2.15, 2.20, 2.25, 2.30, 2.35, 2.40, 2.8]
mag2 = scan_T(Ts=Ts, N=30, nsweeps=2000)
T_transition = calc_transition(Ts, mag2)
assert (np.abs(T_transition - 2.269) < 0.2) == target
```

**读法**：这一题同时展示了基准的优点和毛病。最后一条测试是论文说的领域测试：算出的相变温度要落在理论值 2.269 的 ±0.2 以内，这是物理上有意义的检查。但前一条测试固定随机种子后要求结果和目标值逐位一致。蒙特卡洛模拟里，先抽格点再抽接受概率，还是反过来，都是正确实现，但消耗随机数的顺序不同，结果就不同。只有恰好和标准解同序的实现能过。另外 72.2 的题面有两处明显的文字残缺（"1 or -" 后面丢了 "1."，"given in" 后面丢了步骤号）。审计把前者归为"依赖随机数序列的判分"（22 处），后者归为"截断"和"交叉引用失效"（共 36 处）。

### 样例 3：`problem_id = 25`，CRM_in_chemostat（生物·生态，共 3 步）

**大题描述（原文）**

> MacArthur's consumer-resource model describes the dynamics of species and resources in an ecosystem, species compete with each other growing on the resources that are provided from the environment. … Given the initial level of species and resources, and the physiological and ecological parameters involved in the original form of MacArthur's model, integrate the equations, simulate the dynamics of the system for a given period of time, and return the list of indices of surviving species.

**中文**：MacArthur 的消费者–资源模型描述生态系统中物种与资源的动力学：物种依靠环境供给的资源生长并相互竞争。……给定物种和资源的初始量，以及 MacArthur 原始模型中的生理、生态参数，对方程积分，模拟系统在给定时间内的演化，返回存活物种的下标列表。

**小题 25.1（原文）**

> We use the original MacArthur model, where the growth rate $g_i$ is given by $g_i := b_i\left(\sum_\beta c_{i\beta} w_\beta R_\beta - m_i\right)$. Write a function (SpeciesGrowth) that computes the growth rate. The inputs are: current species abundance spc, current resources level res, inverse timescale b, conversion matrix c, resource efficiency w, and species maintainance cost m. The output would be g_spc, an array of length N.

**中文**：采用原始 MacArthur 模型，增长率为 gᵢ := bᵢ(Σ_β c_{iβ} w_β R_β − mᵢ)。写一个函数 SpeciesGrowth 计算增长率。输入为当前物种丰度 spc、当前资源量 res、时间尺度倒数 b、转换矩阵 c、资源效率 w、物种维持成本 m。输出 g_spc，长度为 N 的数组。

**一条测试（原文）**

```python
spc = np.array([1, 1])
res = np.array([0.2, 0.4])
b = np.array([1, 1])
c = np.array([[0.4, 0.5], [0.9, 0.1]])
w = np.array([0.8, 0.4])
m = np.array([0.1, 0.05])
assert np.allclose(SpeciesGrowth(spc, res, b, c, w, m), target)
```

**读法**：这一步就是把一个公式翻译成一行 NumPy。手算第一个物种：0.4×0.8×0.2 + 0.5×0.4×0.4 − 0.1 = 0.064 + 0.08 − 0.1 = 0.044，再乘 b = 1。难度在第三步：把物种和资源两组方程一起积分到 t = 200，再按阈值判断谁活下来。三条样例合起来看，SciCode 的小题难度跨度很大，从一行公式到完整的模拟循环都有，这一步的"背景"字段只写了一个斜杠，说明背景也不是每步都有内容。

## 4. 实验设计与评测协议

论文测了 10 个模型：GPT-4o、GPT-4-Turbo、Claude 3.5 Sonnet、Claude 3 Opus、Claude 3 Sonnet、Gemini 1.5 Pro、Llama-3-70B、Mixtral-8x22B、Deepseek-Coder-v2、Qwen2-72B。全部零样本提示，一题只生成一次（pass@1），在 65 道测试大题上计分。提示模板把前序步骤的题面和代码、当前步骤的题面和函数头、允许的依赖拼在一起，要求模型只输出当前步骤的函数（PDF p. 6）。

三组实验对应三个开关的不同组合：标准设置（无背景、自己的前序代码）；加背景；以及用标准解作前序、观察正确率随前序步数的变化。

协议上有三处论文没有交代清楚、对后来的可比性有影响的地方。第一，论文没有报告重复运行或置信区间。第二，有 3 道小题（13.6、62.1、76.2）在官方实现里不让模型做，直接填入给定代码，所以 Hugging Face 测试集里数得出 291 步，计分的是 288 步；这一点正文没写，写在项目 FAQ 里。第三，执行超时、依赖库版本在论文里没有固定，而后面会看到，这两项各自都能让分数变化几个点。

## 5. 主要发现

### 5.1 标准设置下，大题几乎做不出来

| 模型 | 小题正确率 | 大题正确率 | 加背景后小题 | 加背景后大题 |
|---|---|---|---|---|
| Claude 3.5 Sonnet | 26.0 | 4.6 | 35.4 | 12.3 |
| GPT-4o | 25.0 | 1.5 | 35.4 | 9.2 |
| GPT-4-Turbo | 22.9 | 1.5 | 33.7 | 9.2 |
| Gemini 1.5 Pro | 21.9 | 1.5 | 30.6 | 7.7 |
| Deepseek-Coder-v2 | 21.2 | 3.1 | 27.1 | 4.6 |
| Llama-3-70B | 14.6 | 0.0 | 20.8 | 1.5 |

把百分数换成题数更直观：65 道大题里，4.6% 是 3 道，3.1% 是 2 道，1.5% 是 1 道。也就是说，标准设置下除了 Claude 3.5 Sonnet 和 Deepseek-Coder-v2，其余模型要么做对 1 道，要么 1 道都没有。这张表里大题一列的全部信息量就是"0、1、2、3"四个整数，排不出可靠的名次（PDF p. 7）。

### 5.2 背景能加 5–11 个小题点

加上研究者写的背景后，小题正确率普遍升 5–11 分，大题升到 5%–12%。作者据此认为模型缺的一部分是领域知识。不过背景里除了知识，还经常写明了符号约定、公式的具体形式，这些信息同时也在消除题面的歧义。论文没有区分"背景补了知识"和"背景补了题面没说清的约定"这两种作用，所以这 5–11 分不能全算作知识缺口（PDF p. 8）。

### 5.3 前序步骤换成标准解：先升后降

![Figure 3：给定不同数量的前序标准解时的小题正确率](./assets/P10/figure-03-gold-steps.webp)

横轴是当前小题之前已有多少步（连同标准解一起放进提示），纵轴是这些位置上小题的 pass@1。四条线从 35%–42% 起步，缓慢上升，到 9 步时达到峰值（GPT-4o 约 63%），之后掉头向下。作者的解释是：前面的标准解相当于上下文里的示范，越多越有帮助；超过 9 步后下降，可能是长上下文难以处理（PDF p. 8）。

*图源：论文 Figure 3，PDF p. 8；裁剪保留图与图注。*

这个解释我认为证据不够。按 Hugging Face 测试集数，步数达到 10 步及以上的大题只有 4 道，达到 13 步的只有 2 道，所以横轴 9 以后每个点背后只有个位数的小题，一道题的对错就能让曲线跳十几二十分。此外不同横坐标对应的是不同的题目集合：只有长题才有第 10 步，而长题和短题难度本来就不同。曲线的升降混着题目构成的变化，不能读成"同一批题、步数越多越怎样"。

## 基准现状（截至 2026-11-28）

### 分数

现在有三套口径并存，数字相差极大。

| 来源与口径 | 最高分 | 说明 |
|---|---|---|
| 官方榜，无背景，大题 | 10.8%（o3-mini-low） | 即 65 道里 7 道；榜单最后更新于 2025-02-01 |
| 官方榜，无背景，小题 | 34.4%（o3-mini-high） | 同上 |
| Artificial Analysis，带背景，小题 | 67.7%（Claude Fable 5.2 max） | 288 道里 195 道；页面标注"Under review""Legacy" |
| 审计重跑原版，带背景，小题 | 60.3%（Kimi K3） | 2026 年 6–7 月，12 个模型，45.3%–60.3% |
| SciCode-Verified，带背景，小题 | 98.3%（GPT-5.6 Sol） | 同 12 个模型，83.7%–98.3% |
| SciCode-Verified，带背景，大题 | 92.2%（GPT-5.6 Sol） | 64 道里 59 道；范围 68.8%–92.2% |
| SciCode-Verified，无背景，大题 | 65.6%（GPT-5.5） | 只测了 5 个模型，40.6%–65.6% |

Artificial Analysis 榜（2026-11-28 抓取，页面显示 253 个模型中的 27 个）前几名依次是 Claude Fable 5.2 max 67.7、Claude Opus 5.5 max 66.9、Claude Fable 5.1 max 63.1、Muse Wonder Full max 62.6、Gemini 4 Argon high 61.8，第 10 名 Kimi K3.1 Pro 为 60.8。它的协议是：使用原作者的带背景提示模板，按小题计分，pass@1，脚本在隔离执行器里运行，超时 300 秒。

### 这些分数能读到哪一位

先看抽样误差。288 道小题、正确率 67% 时，标准误是 sqrt(0.67 × 0.33 / 288) ≈ 2.8 分，区间约 ±5.4 分；而且同一道大题里的小题是连着的，实际区间更宽。榜上第 1 名和第 10 名差 6.9 分，也就是 20 道小题，大致只能分出"第一梯队"和"其余"。官方榜的大题口径更粗：65 道题每道值 1.5 分，10.8% 处的区间约 ±7.5 分。

再看系统误差，这才是主要问题。审计论文（Hu 等，arXiv 2608.04975，中国科大、中科院理论物理所等）逐题复核了 65 道测试大题，结论是：

- 共 263 处缺陷，其中 1 处无法修复（第 2 题题面定不出唯一答案，整题删除），其余 262 处已改。
- 192 处（73%）会把正确解答判错，涉及 287 道计分小题中的 155 道（54%）、64 道大题中的 58 道（91%）。
- 这 192 处里 150 处需要物理或数学专业判断才能发现。最多的三类是：题面没说明约定而标准答案只认一种（77 处）、标准答案本身算错（33 处）、判分依赖特定随机数序列（22 处）。
- 用同一套评测代码只换数据，12 个模型的小题正确率各升 29–40 分，大题正确率各升 53–70 分。名次也变了：Seed 2.1 Pro 在原版大题上排第一，在修正版上排第六。
- 另外，同一份解答在两个不同版本的 NumPy/SciPy 环境里判分，每个模型有 7–9 道小题只因库版本不同而失败。

我对审计本身也有三点保留。其一，它自己承认所有复核都由作者完成，没有外部盲审。其二，77 处"补充约定"的修正是往题面里加信息，这让题目定义更清楚，也客观上让题目变容易了，"难度不变"是作者的判断而不是测出来的。其三，有 54% 的小题被标为受影响，但原版上头部模型仍能做对 60% 以上，说明相当一部分"会误判"的缺陷并不总是触发（比如模型恰好选了和标准答案一样的约定）。我按这两个数粗算：即使未受影响的 46% 全部做对，67.7% 的总分也意味着受影响的小题里至少有四成照样通过了。所以"受影响 54%"不等于"54% 的题不可用"，但它确实意味着原版分数里混着大量"猜没猜中出题人的约定"。

综合起来，原版上 60% 和 67% 的差别，我不建议解读为科学编程能力的差别。

### 版本与数据状态

- **原版**：GitHub `scicode-bench/SciCode`，数据 2025-02 上传到 Hugging Face。官方榜自 2025-02-01 之后未再更新。原作者推荐用 inspect_ai 的实现来跑。本次没有核查原仓库是否已合入审计的修正。
- **Artificial Analysis 的 v1.0.1**：仍是原版题目，只是把判分超时从 60 秒放宽到 300 秒并隔离执行，原来"慢但正确"的代码不再算失败，全部模型据此重判。该站已在综合指数 v5.0 中移除 SciCode，页面横幅说明正在评估审计结果，若采用修正数据分数会变。
- **SciCode-Verified**：2026-08 发布，64 道大题、287 道小题，附逐条修改记录。带背景的小题口径一发布就接近饱和（最高 98.3%），还有区分度的是无背景的大题口径（最高 65.6%，且只有 5 个模型的数据）。
- **污染**：开发集 15 道题连同标准解公开。测试集的题面、测试输入和目标值文件公开，标准解代码未在 Hugging Face 放出。论文的"零重叠"是出题时的设计要求，没有检验；FAQ 也承认这些题复现的结果本身在公开文献里查得到。

### 和评测总表的可比性

总表的 scicode 列没有注明口径，需要确认四件事，每一件都能让分数差出十分以上：

1. **数据版本**：原版、原版加 300 秒超时、还是 SciCode-Verified。原版和修正版差 30–40 分，完全不能混排。
2. **带不带背景**：论文的标准设置不带，Artificial Analysis 带。同一版数据上差 10–22 个小题点。
3. **小题还是大题**：头部模型在原版上小题约 60%、大题约 20%。
4. **运行环境**：超时时长和 NumPy/SciPy 版本，各影响 1–3 分。

如果总表数字在 55–68 之间，大概率是"原版、带背景、小题"口径，可以和 Artificial Analysis 的榜对照，但要按上面的说法只读梯队不读名次。更稳妥的做法是在内部同时报修正版的无背景大题正确率，这是目前唯一既没有被缺陷主导、又没有饱和的口径。

## 6. 贡献与创新

- **选题位置准**。把"科学知识"和"数值编程"绑在一起考，并且由在读博士和研究人员从真实科研脚本出题。后来它被政府评测机构和多家模型发布报告采用，说明这个位置确实有人需要。
- **拆步结构**。大题拆成带函数头的小题，既能看链条上哪一步断掉，也能通过切换"前序用标准解或自己的解"来区分单步能力和错误累积。这个结构后来被作者团队自己的 CritPt（本专题 P09）沿用为"检查点"。
- **执行判分加领域测试**。不靠文本匹配，也不靠模型裁判；除了数值比对，还加入守恒量、已知临界值这样的物理检查。想法是对的，问题出在执行质量。

## 7. 可信度评估

### 未检验的假设

- **测试用例能正确区分对错**。三轮校验只防"错的判对"，没有用独立的正确实现检查"对的判错"。
- **与公开数据零重叠**。这是出题要求，论文没有做任何检索或成员推断式的检验。
- **不给背景最接近真实使用**。合理，但后来最流行的第三方口径恰恰是给背景的，论文的"标准设置"在实践中没有成为标准。

### 作者承认的局限

论文没有单独的局限性一节。正文里承认的只有两点：题目在修订中被简化过；评测只用了零样本提示，没有尝试更复杂的提示或智能体方法（PDF p. 6）。

### 读者识别的局限

- **判分缺陷密度高**。这是最严重的一条，证据来自外部审计：192 处会误判正确解答的缺陷，分布在九成大题上。本笔记样例 1 和样例 2 里能直接看到其中三种。
- **大题指标在论文发布时没有分辨率**。10 个模型的大题成绩只有 0、1、2、3 道四种取值。
- **GPT-4 参与校验带来的偏向**。测试是看着 GPT-4 的解答修订的，模糊之处往往按"让 GPT-4 的错误解法过不了"的方向收紧。这对 GPT-4 系列是一种弱的对抗筛选，对其他模型的影响方向不明。
- **Figure 3 的下降段样本太少**，且横轴不同位置对应不同的题目集合。
- **协议参数没有固定**。超时和库版本都没写进论文，第三方后来各自处理，产生了互不可比的版本。
- **没有人类基线**。没有任何研究者在同样的限制下做过这些题，"很难"是相对模型而言的。

### 总体裁定

作为一份 2024 年的数据集论文，它的结论"当时的模型做不好科研代码"成立，证据强度中等：方向没问题，数字的精度很低。作为一把今天还在用的尺子，原版 SciCode 已经不合格，分数的主要成分是题目缺陷和约定猜测。修正版的方法学更可信，但它只有作者自审，且带背景的口径一出来就饱和了。

## 8. 可复用知识

- **链式全对指标的换算**。每步正确率 p、共 k 步、全对才算分时，题目正确率约为 p 的 k 次方。p = 0.8、k = 5 时是 33%。看到"小题分不低、大题分很低"时先做这个换算，再判断是不是能力问题。
- **测试用例的五种假阴性来源**，适用于任何执行判分的代码数据：标准答案只认一种合法约定（符号、单位、下标起点、网格）；固定随机种子后要求逐位一致；容差比方法本身的精度还紧；题面与标准解不一致；标准答案无法由任何方法复现。
- **验证测试集要有独立的第二份正确实现**。只用"一份标准解加一个模型的错误解"来调测试，只能压假阳性，压不了假阴性。
- **头部模型分数挤成一团、新旧两代打平**，是基准自身有上限的信号，上限可能来自标错的题。本专题里 GPQA（P04）、MMLU-Redux（P06）、HLE（P07）都出现过同一现象。
- **判分环境是协议的一部分**。超时从 60 秒改到 300 秒、换一个 NumPy 版本，各值几分。报分时应连同这些一起写明。

## 10. 关键原文

> "Problems curated to have zero overlap with publicly available datasets to prevent potential data contamination."（PDF p. 2）

> "In addition to addressing data contamination, we find that most problems are too challenging for even the best models. Therefore, we often simplify problem settings and provide more background during revisions."（PDF p. 2，脚注 2）

> "Scientists perform error analysis for the generated solutions and redesign the numerical test cases if necessary to prevent false positives."（PDF p. 5）

> "The LM is considered to have successfully solved the main problem when all subproblem solutions are correct and the integrated solution to the main problem is correct."（PDF p. 6）

> "Claude3.5-Sonnet still performs the best in this setting, but with only a 4.6% pass@1 rate."（PDF p. 7）

## 11. 核验记录

- **阅读版本**：arXiv 2407.13168v1（2024-07-18，25 页，标注 "Preprint. Under review"）。正文 PDF 第 1–9 页与附录第 19–25 页通读，第 10–18 页为参考文献。NeurIPS 2024 Datasets & Benchmarks 的录用信息来自项目 GitHub 的更新记录，未核对会议版与 v1 的差异。
- **图表**：Figure 1、Figure 3 渲染后裁剪并目视检查；Table 1、2、3 的数字从抽取文本转录，Table 1 各子领域相加为 80，与正文一致。§5.1 的表只列 6 个模型，完整 10 个模型见论文。
- **样例**：2026-11-28 通过 Hugging Face datasets-server 读取 `SciCode1/SciCode` 的 `test` 与 `validation` 划分。测试划分 65 道大题、291 步，标准解字段为空；开发划分 15 道大题、50 步，带标准解。291 与论文 288 的差额对应 FAQ 说明的 3 道直接给定代码的小题。目标值所在的 HDF5 文件未下载，样例中的手算结果是我按题面公式算的，不是数据集里的目标值。
- **现状数据**：官方榜（scicode-bench.github.io/leaderboard）、项目 GitHub README、项目 FAQ、Artificial Analysis 的 SciCode 页面与方法学页面，均于 2026-11-28 抓取。Artificial Analysis 的分数从页面内嵌数据提取，共 27 个模型。
- **审计论文**：SciCode-Verified（arXiv 2608.04975，47 页）正文第 1–9 页通读，附录的逐题缺陷表未逐条核对。文中引用的缺陷数量、分类和前后对比分数均来自该文正文与表 1–4。该文摘要写 263 处缺陷，分类表按 262 处统计，差的 1 处是被删除的第 2 题。
- **未核查**：原仓库是否合入修正；inspect_ai 实现与原实现的分数差异；评测总表 scicode 列的实际口径。
- **读者推算**：题数换算、标准误、0.8 的 5 次方算例、"受影响小题至少四成照样通过"的下界、Figure 3 尾部题数，均为我的计算，已在正文标明。
