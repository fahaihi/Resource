---
title: Policy Gradient Methods for Reinforcement Learning with Function Approximation
type: paper
order: 2
summary: REINFORCE yields a policy gradient but credits the whole return to every step, so it is noisy and slow; meanwhile the then-dominant value-function-then-greedy approach has no convergence guarantee under function approximation.
summaryZh: P01 的 REINFORCE 能求出策略梯度，但它把整段的回报一股脑分给每一步，噪声大、学得慢；而当时主流的“先学价值函数、再贪心选动作”的做法，在函数近似下连收敛都保证不了。
date: 2026-10-20
lang: zh
tags:
  - 经典策略梯度
paper:
  title: Policy Gradient Methods for Reinforcement Learning with Function Approximation
  authors: Richard S. Sutton, David McAllester, Satinder Singh, Yishay Mansour
  venue: Advances in Neural Information Processing Systems 12 (NIPS 1999), pp. 1057–1063
  url: https://proceedings.neurips.cc/paper_files/paper/1999/file/464d828b85b0bed98e80ade0a5c43b0f-Paper.pdf
---

> [!note] 系列位置 02 / 39
> 承接 P01 REINFORCE：把单步、整段一个奖励的 REINFORCE 推广成多步的策略梯度定理，并说明用学到的价值函数代替真实回报何时仍然无偏。后续 P05 GAE 估计这里的优势函数，P04 TRPO / P08 PPO 在这个梯度上加步长约束

> [!abstract] 快速导读
> **问题**：P01 的 REINFORCE 能求出策略梯度，但它把整段的回报一股脑分给每一步，噪声大、学得慢；而当时主流的“先学价值函数、再贪心选动作”的做法，在函数近似下连收敛都保证不了。能不能**直接对策略求梯度**，同时**借用一个学出来的价值函数**降低噪声，而且不引入偏差？
>
> **做法**：Sutton 等人证明了三条定理。定理 1（策略梯度定理）：平均回报对策略参数的梯度 = 按访问频率加权的“每个动作概率的梯度 × 这个动作的价值 $Q$”，其中**不需要对状态分布求导**。定理 2：如果价值函数近似器满足“兼容条件”并训练到收敛，用它代替真实 $Q$，梯度**仍然精确**。定理 3：由此得到的 actor-critic 型策略迭代收敛到局部最优。
>
> **结论**：这篇论文给了 actor-critic 一个严格身份：critic 学的应当是**优势函数**（动作相对于平均水平好多少），而不是绝对价值；减去任意只依赖状态的基线都不改变梯度。
>
> **可信度提醒**：全文 7 页，只有定理和证明，没有实验。定理 2 的“精确”依赖两个在深度网络里基本不成立的条件：critic 与策略共享特征且呈线性（兼容条件），以及 critic 已训练到收敛。

> [!summary] 一句话结论
> 策略梯度的标准写法 $\nabla_\theta\rho=\sum_s d^\pi(s)\sum_a \nabla_\theta\pi(a\mid s)\,Q^\pi(s,a)$ 来自这篇论文；它把 P01 的“整段回报 × 对数概率梯度”细化成“每一步的动作价值 × 那一步的对数概率梯度”，这正是 PPO 价值头与优势估计的理论起点。

## 1. 研究背景与动机

1999 年强化学习的主流是**价值函数方法**：先估计每个动作的价值（Q-learning、Sarsa），再选价值最高的动作。作者指出这条路线在函数近似下有两个毛病（PDF p. 1）：

- **只能得到确定性策略**，而很多问题的最优策略是随机的。
- **不连续**：某个动作的估计值稍微变一点，就可能从“被选中”变成“不被选中”。这被认为是建立收敛保证的关键障碍；Q-learning、Sarsa 在简单 MDP 和简单近似器上都已被证明可能不收敛到任何策略。

作者主张换一条路：让策略本身成为一个带参数 $\theta$ 的随机函数近似器（例如神经网络输出动作概率），直接沿性能的梯度更新 $\Delta\theta\approx\alpha\,\partial\rho/\partial\theta$（式 1）。这样参数的小变化只带来策略和状态访问分布的小变化（PDF p. 2）。

P01 的 REINFORCE 已经能无偏地估计这个梯度，但作者认为它“学得比用价值函数的方法慢得多”，并断言“学一个价值函数来降低梯度估计的方差，似乎是快速学习所必需的”（PDF p. 2）。所以真正的问题是：**在策略梯度里引入一个学出来的价值函数，能不能不破坏无偏性？**

## 2. 研究问题与核心主张

### 研究问题

1. 在多步 MDP 中，性能对策略参数的梯度能否写成一个便于采样估计的形式？
2. 用一个学出来的近似价值函数 $f_w$ 代替真实的 $Q^\pi$ 后，梯度什么时候仍然精确？
3. 由此导出的 actor-critic 型算法能否保证收敛？

### 核心主张

- **论文陈述**：对任意 MDP，无论平均回报还是起始状态（折扣）形式，梯度都等于式 (2)，且其中没有 $\partial d^\pi/\partial\theta$ 项（Theorem 1，PDF p. 3）。
- **论文陈述**：若 $f_w$ 满足兼容条件式 (4) 并收敛到式 (3)，则用 $f_w$ 代替 $Q^\pi$ 的梯度式 (5) 精确成立（Theorem 2，PDF p. 4）。
- **论文陈述**：对 softmax 策略，兼容的 $f_w$ 必须对每个状态均值为 0，因此应理解为优势函数 $A^\pi=Q^\pi-V^\pi$ 的近似；加任意状态函数 $v(s)$ 不影响定理，只影响方差（PDF p. 5）。
- **论文陈述**：满足兼容条件、二阶导有界、回报有界、步长满足 $\alpha_k\to0$ 且 $\sum\alpha_k=\infty$ 时，这种策略迭代收敛到 $\partial\rho/\partial\theta=0$（Theorem 3，PDF p. 5–6）。
- **读者推断**：四条都是数学结论；“价值函数对快速学习必不可少”是作者的判断，论文没有实验支持。

## 3. 核心概念与方法机制

| 概念 | 白话解释 | 符号 |
|---|---|---|
| 策略 | 在状态 $s$ 下选动作 $a$ 的概率，由参数 $\theta$ 控制 | $\pi(s,a)$ |
| 性能 | 策略的“总成绩”：每步平均回报，或从起点出发的折扣总回报 | $\rho(\pi)$ |
| 状态访问分布 | 按当前策略走，各个状态被访问的频率（折扣形式下按 $\gamma^t$ 加权） | $d^\pi(s)$ |
| 动作价值 | 在 $s$ 先做 $a$、之后按策略走，能拿到的期望回报 | $Q^\pi(s,a)$ |
| 状态价值 | 在 $s$ 按策略走的期望回报，即 $Q^\pi$ 按 $\pi$ 的加权平均 | $V^\pi(s)$ |
| 优势 | 动作 $a$ 比这个状态的平均水平好多少 | $A^\pi=Q^\pi-V^\pi$ |
| critic | 学出来的价值近似器，用来代替真实的 $Q^\pi$ | $f_w(s,a)$ |

### 3.1 定理 1：策略梯度定理

先看原文：

![Theorem 1 策略梯度定理](./assets/P02/eq-01-policy-gradient-theorem.webp)

*图源：论文 §1 Theorem 1 与式 (2)，PDF p. 3；裁切了定理全文。*

把式 (2) 翻译成白话：**想知道调参数会让总成绩怎么变，就去每个会访问到的状态（按访问频率加权），看每个动作的概率会怎么变，再乘上这个动作值多少分。** 概率升高的动作价值越高，总成绩就涨得越多。

这条定理本身不是最惊人的部分。作者强调的关键是式子里**没有 $\partial d^\pi(s)/\partial\theta$ 这一项**（PDF p. 3）。调参数当然会改变“以后会走到哪些状态”，但这个影响不用单独求导。因此只要按当前策略跑一遍，访问到的状态自然就服从 $d^\pi$，在这些状态上算 $\sum_a \partial\pi/\partial\theta\cdot Q$，就得到梯度的无偏估计。

### 3.2 例子一：单步，三种解法的 softmax 策略

**设定**：一道代码题，模型在三种解法里选：动态规划（DP）、贪心、暴力。它们各自的期望通过率（就是 $Q$）分别是 0.9、0.5、0.1。策略是 softmax，每种解法一个 logit：$\pi_a=e^{\theta_a}/\sum_b e^{\theta_b}$。初始 logit 全为 0，所以 $\pi=(1/3,1/3,1/3)$。

**第 1 步：状态价值**。$V=\frac13(0.9+0.5+0.1)=0.5$，优势 $A=Q-V=(+0.4,\,0,\,-0.4)$。

**第 2 步：概率的梯度**。softmax 的导数是 $\partial\pi_a/\partial\theta_b=\pi_a(\mathbb 1[a=b]-\pi_b)$。对 $\theta_{\text{DP}}$ 求导：

| 动作 | $\partial\pi_a/\partial\theta_{\text{DP}}$ | $Q_a$ | 乘积 |
|---|---|---|---|
| DP | $\frac13\cdot\frac23=\frac29$ | 0.9 | $1.8/9$ |
| 贪心 | $-\frac13\cdot\frac13=-\frac19$ | 0.5 | $-0.5/9$ |
| 暴力 | $-\frac19$ | 0.1 | $-0.1/9$ |

求和得 $1.2/9\approx0.133$。同理，$\theta_{\text{贪心}}$ 的梯度是 $\frac13(0.5-0.5)=0$，$\theta_{\text{暴力}}$ 的梯度是 $\frac13(0.1-0.5)\approx-0.133$。

**第 3 步：看规律**。三个梯度恰好是 $\pi_a\cdot A_a$：比平均好的动作 logit 上升，平均水平的不动，比平均差的下降。**优势函数不是额外加进来的技巧，它是从式 (2) 里自然冒出来的。**

**第 4 步：减去基线不改变梯度**。把表中的 $Q$ 换成 $A=(0.4,0,-0.4)$：$\frac29\cdot0.4-\frac19\cdot0-\frac19\cdot(-0.4)=1.2/9$，结果相同。原因是概率之和恒为 1，所以 $\sum_a\partial\pi_a/\partial\theta=0$（表中第二列 $\frac29-\frac19-\frac19=0$），任何只依赖状态的常数乘上去都被抵消（PDF p. 5）。这与 P01 附录 A 的 Fact 2 是同一个道理。

**第 5 步：用采样估计**。实际中不能遍历所有动作，只能采样一个 $a\sim\pi$。论文指出，用 $\frac{\partial\pi(s_t,a_t)}{\partial\theta}\cdot\frac{1}{\pi(s_t,a_t)}\cdot R_t$ 就得到 P01 的 Episodic REINFORCE，其中 $\frac1\pi$“修正了策略偏爱的动作被过度采样”（PDF p. 3）。$\frac{\partial\pi}{\partial\theta}\cdot\frac1\pi=\nabla\ln\pi$，对 softmax 就是“one-hot − 概率向量”。验证 $\theta_{\text{DP}}$ 分量：采到 DP 的概率 $\frac13$，贡献 $(1-\frac13)\cdot0.9$；采到贪心或暴力时贡献 $(0-\frac13)\cdot Q$。期望 $=\frac13\cdot\frac23\cdot0.9-\frac13\cdot\frac13\cdot0.5-\frac13\cdot\frac13\cdot0.1=1.2/9$，与精确梯度相同。

### 3.3 例子二：两步任务，验证“不用对状态分布求导”

单步例子里没有状态分布的问题。下面构造一个两步任务，让参数同时影响“做什么”和“走到哪”。

**设定**：一个只有一个参数 $\theta$ 的代码智能体，$p=\sigma(\theta)$，初始 $\theta=0$，$p=0.5$。

- 第 1 步（状态 $s_0$）：以概率 $p$ 选“先写测试”，进入状态 $s_A$；以概率 $1-p$ 选“直接提交”，进入状态 $s_B$。
- 第 2 步：在 $s_A$，以同一个概率 $p$ 选“跑测试并修 bug”，最终通过率 1.0；否则通过率 0.6。在 $s_B$ 没有选择，通过率 0.4。

**直接求真实梯度**：$\rho=p(0.6+0.4p)+(1-p)\cdot0.4=0.4+0.2p+0.4p^2$。$d\rho/dp=0.2+0.8p=0.6$，再乘 $dp/d\theta=p(1-p)=0.25$，得 $d\rho/d\theta=0.15$。

**用定理 1 求**：先算各处的 $Q$。$Q(s_A,\text{修})=1.0$，$Q(s_A,\text{不修})=0.6$，所以 $V(s_A)=0.8$；$Q(s_0,\text{写测试})=V(s_A)=0.8$，$Q(s_0,\text{直接交})=0.4$。概率梯度在两个状态都是 $\pm p(1-p)=\pm0.25$。访问频率 $d(s_0)=1$，$d(s_A)=p=0.5$。

| 状态 | $d^\pi(s)$ | $\sum_a\partial\pi/\partial\theta\cdot Q$ | 加权贡献 |
|---|---|---|---|
| $s_0$ | 1 | $0.25\times0.8-0.25\times0.4=0.10$ | 0.10 |
| $s_A$ | 0.5 | $0.25\times1.0-0.25\times0.6=0.10$ | 0.05 |
| $s_B$ | 0.5 | 无可选动作 | 0 |

合计 0.15，与真实梯度一致。

**这个例子说明**：$\theta$ 变大时，走到 $s_A$ 的频率 $d(s_A)=p$ 也会变，这是“策略改变状态分布”的效应。但定理 1 的计算里从没对 $d$ 求导，结果依然正确。这个效应已经藏在 $Q(s_0,\cdot)$ 里了：$s_0$ 的 $Q$ 值本身就是“走到哪个后续状态”的期望。实践中的含义是：**只要按当前策略采样，就不用关心状态分布怎么随参数变化。**

### 3.4 例子三：每步有自己的价值，比整段回报更精准

继续用 3.3 的任务，对比 REINFORCE 和定理 1 给每一步的“权重”。设一条采样轨迹为“写测试 → 修 bug → 通过”。

- **REINFORCE（P01 式 11）**：两步都用整段回报。通过时权重都是 1，失败时都是 0。这个数字是随机的 0/1，噪声来自整条轨迹。
- **用 $Q$ 和基线**：第 1 步权重 $Q(s_0,\text{写测试})-V(s_0)=0.8-0.6=+0.2$，其中 $V(s_0)=0.5\times0.8+0.5\times0.4=0.6$；第 2 步权重 $Q(s_A,\text{修})-V(s_A)=1.0-0.8=+0.2$。

两点差别：第一，权重是确定的期望值，不受这一次运气好坏的影响，方差小；第二，每一步只对“它自己之后”的结果负责，第 1 步的权重不会因为第 2 步运气差而变成 0。代价是必须知道 $Q$ 和 $V$，实际中只能估计，这就引出定理 2。

### 3.5 定理 2：用近似价值函数，什么时候梯度仍然精确

真实的 $Q^\pi$ 不知道，只能训练一个近似器 $f_w$，例如用平方误差 $[\hat Q^\pi(s_t,a_t)-f_w(s_t,a_t)]^2$ 去拟合，$\hat Q$ 可以是实际回报 $R_t$。训练收敛时满足式 (3)：误差与 $\partial f_w/\partial w$ 按 $d^\pi\pi$ 加权正交（PDF p. 4）。

![Theorem 2 与证明](./assets/P02/eq-02-compatible-approximation-theorem2.webp)

*图源：论文 §2 Theorem 2、式 (4)–(6) 与证明，PDF p. 4；裁切了定理与完整证明。*

定理 2 的条件是式 (4)，称为**兼容条件**：$f_w$ 对 $w$ 的梯度等于策略的对数概率对 $\theta$ 的梯度，即 $\partial f_w/\partial w=\nabla_\theta\ln\pi$。证明只有一步：把式 (3) 中的 $\partial f_w/\partial w$ 换成 $\frac{\partial\pi}{\partial\theta}\frac1\pi$，$\pi$ 被约掉，得到式 (6)：**critic 的误差与策略梯度方向正交**。既然这一项等于 0，就可以从式 (2) 里减掉，于是 $Q^\pi$ 被 $f_w$ 精确替换（PDF p. 4）。

白话：critic 不需要处处准确，只需要在“策略能改变的那些方向”上准确。策略分辨不了的差别，critic 估错了也没关系。

脚注补充：Tsitsiklis 指出，$f_w$ 对 $\nabla\ln\pi$ 这些特征呈线性，可能是满足兼容条件的唯一方式（PDF p. 4 脚注 1）。

### 3.6 例子四：critic 估错了，梯度却精确

**设定**：沿用 3.2 的三种解法，但策略只有一个参数 $\theta$，特征只区分“是不是 DP”：$\phi_{\text{DP}}=1$，$\phi_{\text{贪心}}=\phi_{\text{暴力}}=0$。$\theta=0$ 时 $\pi=(1/3,1/3,1/3)$，贪心和暴力的概率永远相等。

**兼容特征**：对 softmax，$\nabla_\theta\ln\pi_a=\phi_a-\sum_b\pi_b\phi_b$，这里等于 $\psi=(\frac23,-\frac13,-\frac13)$。兼容的 critic 只能是 $f_w=w\cdot\psi_a$（PDF p. 5）。

**拟合 critic**：按 $\pi$ 加权最小二乘，$w=\frac{\sum_a\pi_a\psi_aQ_a}{\sum_a\pi_a\psi_a^2}=\frac{0.4/3}{2/9}=0.6$，得 $f=(0.4,-0.2,-0.2)$。

**critic 准不准**：真实优势是 $A=(0.4,0,-0.4)$。critic 把贪心和暴力都估成 $-0.2$，两个都错了。

**梯度准不准**：$\partial\pi_a/\partial\theta=\pi_a\psi_a=(\frac29,-\frac19,-\frac19)$。

- 用 critic：$\frac29\cdot0.4+(-\frac19)(-0.2)\times2=1.2/9$。
- 用真实 $Q$：3.2 已算出 $1.2/9$。

两者完全相等。误差 $Q-f=(0.5,0.7,0.3)$ 与 $\partial\pi/\partial\theta$ 的内积为 $\frac{2\times0.5-0.7-0.3}{9}=0$，这就是式 (6) 的正交性。

**这个例子说明**：策略根本无法区分贪心和暴力，所以 critic 在这两者之间估错不影响梯度。critic 只要学会“DP 比另外两个平均好多少”，就足够了。

### 3.7 critic 应当学优势，而不是绝对价值

对 softmax 策略，兼容条件推出 $f_w(s,a)=w^T[\phi_{sa}-\sum_b\pi(s,b)\phi_{sb}]$：与策略用同一组特征，但每个状态内减去均值。所以 $\sum_a\pi(s,a)f_w(s,a)=0$，3.6 中 $f$ 的加权平均 $\frac13(0.4-0.2-0.2)=0$ 正是如此（PDF p. 5）。

作者由此得出：$f_w$ 应理解为优势函数 $A^\pi=Q^\pi-V^\pi$ 的近似；式 (3) 真正要求的是 $f_w$ 学对**每个状态内各动作的相对价值**，而不是绝对值，也不是状态与状态之间的差别。这为“把优势作为价值函数近似的目标”提供了理论依据（PDF p. 5）。

此外，式 (2)(3)(5) 都可以加上任意状态函数 $v(s)$。它不影响定理，但会显著影响梯度估计的方差，作者说这与 Williams（1992）等人的基线问题完全类似，实践中 $v$ 应取 $V^\pi$ 的最佳近似（PDF p. 5）。今天 actor-critic 的标准做法，用价值网络 $V(s)$ 当基线、用 $\hat Q-V$ 当优势，就出自这里。

### 3.8 定理 3：收敛到局部最优

定理 3 把前面的结果组装成一个 actor-critic 循环（PDF p. 5–6）：

1. 固定当前策略 $\pi_k$，把兼容的 critic $f_{w_k}$ 训练到收敛（满足式 3）。
2. 用 $f_{w_k}$ 按式 (5) 计算梯度，更新 $\theta_{k+1}=\theta_k+\alpha_k\cdot\text{梯度}$。

条件是：兼容条件、策略二阶导有界、回报有界、步长 $\alpha_k\to0$ 且 $\sum_k\alpha_k=\infty$。例如 $\alpha_k=1/k$ 满足（越走越小，但总和无穷，保证能走到任何地方）；$\alpha_k=1/k^2$ 不满足（总和有限，可能半路停下）；固定步长也不满足。结论是 $\lim_k\partial\rho(\pi_k)/\partial\theta=0$。证明依赖定理 2 保证每步沿梯度方向，再套用 Bertsekas & Tsitsiklis（1996）的 Proposition 3.5（PDF p. 6）。

作者称这是**首次**证明一种带函数近似的策略迭代收敛到局部最优（PDF p. 5）。注意它要求每一轮 critic 都训练到收敛，实际算法（包括 PPO）不会这样做。

### 3.9 常见误解

- **“有了 critic，策略梯度就无偏了。”** 不一定。定理 2 的精确性要求兼容条件（critic 与策略共享特征且线性）和 critic 收敛。深度网络里的价值头是独立的非线性网络，两个条件都不满足，用它算出的优势一般**有偏**。论文证明的是“存在一种让 critic 不引入偏差的方式”，不是“任何 critic 都不引入偏差”。
- **“状态分布不重要。”** 重要，式 (2) 里 $d^\pi$ 明明白白地在那里。定理说的是**不用对它求导**，前提是状态确实按当前策略采样。用旧策略或别的策略收集的数据，状态分布就不对了，这正是 P04 TRPO / P08 PPO 要处理的离策略问题。
- **“优势函数需要单独训练一个 V 网络。”** 不需要。定理只要求基线是状态的函数。GRPO 用同一道题多个样本的平均奖励、RLOO 用留一平均，都是对 $V(s_0)$ 的估计，不需要网络（读者推断）。
- **“critic 越准越好，必须把 $Q$ 学到处处准确。”** 3.6 的例子说明，只需在策略能改变的方向上准确。critic 的容量应当花在区分“策略真正可选的动作”上。
- **“定理 3 保证 actor-critic 收敛。”** 它保证的是一个理想化版本：兼容 critic、每轮训练到收敛、步长递减。实际的 actor-critic 交替各更新一步、步长固定，不在定理的保护范围内。

## 4. 实验设计与评测协议

| 维度 | 设置 |
|---|---|
| 论证方式 | 三条定理与证明（§1–§4、附录），没有实验 |
| 问题形式 | 平均回报 MDP 与起始状态折扣 MDP 两种，结论对两者都成立 |
| 关键假设 | 平均回报形式下平稳分布存在且与初始状态无关；回报有界；策略可微 |
| 图表 | 全文没有图和实验表 |

*表源：论文 §1–§4 与附录（PDF p. 2–7）；表格由读者整理。*

**为什么这样设计**：论文要解决的是“策略梯度 + 函数近似”在理论上能否站住，而不是提出一个跑分更高的算法。证据就是定理本身。“REINFORCE 太慢、价值函数必不可少”这一经验判断没有给出数据。

## 5. 主要发现

| 发现 | 依据 | 位置 |
|---|---|---|
| 梯度 = 访问频率加权的“动作概率梯度 × 动作价值”，不含状态分布的导数 | Theorem 1，式 (2) | PDF p. 3 |
| 用实际回报代替 $Q$ 就得到 REINFORCE，$\frac1\pi$ 修正过度采样 | §1 末段 | PDF p. 3 |
| 兼容且收敛的 critic 可以精确代替 $Q$ | Theorem 2，式 (4)(5)(6) | PDF p. 4 |
| softmax 策略下兼容 critic 必须每状态均值为 0，即优势函数近似 | §3 | PDF p. 5 |
| 加任意状态基线 $v(s)$ 不改变梯度，只改变方差 | §3 | PDF p. 5 |
| 兼容 critic + 递减步长的策略迭代收敛到局部最优 | Theorem 3 | PDF p. 5–6 |

### 5.1 为什么“不含 $\partial d^\pi/\partial\theta$”是关键

论文附录的证明（PDF p. 6–7）把 $V^\pi(s)$ 对 $\theta$ 求导后反复展开：$\nabla V(s)=\sum_a[\nabla\pi(s,a)Q(s,a)+\pi(s,a)\nabla Q(s,a)]$，而 $\nabla Q(s,a)$ 又是下一状态 $\nabla V$ 的期望。一路展开下去，每一层都贡献一个“$\nabla\pi\cdot Q$”项，权重是从起点走 $k$ 步到达该状态的概率乘 $\gamma^k$，加起来恰好就是 $d^\pi(s)$。状态分布的变化被“吸收”进了 $Q$ 的定义里，3.3 的数值例子就是这个展开的具体版本。

实践意义：直接对 $d^\pi$ 求导需要知道环境的转移概率，通常不可能；定理 1 让我们只靠采样就能估计梯度，不需要环境模型。

### 5.2 为什么这篇论文没有实验

这篇论文的贡献完全是理论性的。读者要注意，它对 REINFORCE 慢的判断以及“价值函数必不可少”的判断，在论文里没有实验，而是作者基于当时领域经验的立场。今天 LLM RL 中 GRPO、RLOO 去掉价值网络也能工作，说明这个判断取决于任务：当奖励只在序列末尾出现、价值网络又很难训练时，组内基线可能比学出来的 critic 更实用（读者推断，DeepSeek 专项 P04 与本专项 P22 会再讨论）。

## 6. 贡献与创新

1. **策略梯度定理**：给出多步 MDP 中梯度的标准形式，并统一了平均回报与折扣两种设定。作者说明平均回报形式最早由 Marbach & Tsitsiklis（1998）讨论，本文推广到起始状态形式并给出更简单直接的证明（PDF p. 3）。
2. **兼容函数近似**：首次给出 critic 不引入偏差的充分条件。
3. **优势函数的理论地位**：说明 critic 应学相对价值，基线不改变梯度。
4. **首个带函数近似的策略迭代收敛证明**（Theorem 3）。

声称与证据的差距：四条都是严格的数学结论，但它们的适用条件（线性兼容 critic、critic 收敛、步长递减）在实际算法中大多不成立。作者也提到 Konda & Tsitsiklis 独立得到了非常相似的结果（PDF p. 2），所以“首创”应理解为同期工作之一。

## 7. 可信度评估

### 论证依赖的未检验假设

- **critic 训练到收敛**：定理 2、3 都要求 $f_w$ 满足式 (3)。实际 actor-critic 中 critic 和策略交替更新，critic 永远在追赶一个移动的目标。
- **兼容条件**：要求 critic 对 $\nabla\ln\pi$ 线性。用神经网络作策略时，$\nabla\ln\pi$ 的维度等于参数量，以此为特征的线性 critic 几乎不可实现。
- **按 $d^\pi$ 采样**：折扣形式下 $d^\pi(s)=\sum_t\gamma^t\Pr\{s_t=s\}$ 带有 $\gamma^t$ 权重（PDF p. 3），按时间步均匀采样得到的分布与它并不相同。很多实现忽略这一点（读者补充）。

### 作者承认的局限

论文没有专门的局限性段落。作者在正文中只说明了定理的条件，例如平均回报形式要求平稳分布存在且与初始状态无关（PDF p. 3），脚注说明兼容条件可能只能用线性方式满足（PDF p. 4）。

### 读者识别的局限

- **没有方差分析**：作者反复说价值函数能降低方差，但定理只关于期望，没有任何方差的界或比较。
- **没有实验**：无法判断兼容 critic 在实际问题中是否真比 REINFORCE 快。
- **没有步长控制**：定理 3 只要求步长递减，不告诉你每一步走多大安全，这是 P04 TRPO 的出发点。
- **仍是同策略**：所有结论都要求数据按当前策略采样，旧数据不能复用。

### 总体裁定

定理 1 是整个策略梯度领域的基石，结论简洁、证明可靠、无需额外条件，可以放心引用。定理 2、3 更像是“理想条件下的存在性结果”：它们说明了 critic 应当学什么（优势、相对值），但在深度网络中不能直接保证无偏或收敛。应把这篇读成“actor-critic 为什么合理”的依据，而不是“actor-critic 一定无偏”的保证。

## 8. 可复用知识

### 可引用的观点

- 策略梯度不含状态分布的导数，因此可以只靠按当前策略采样来估计（Theorem 1，PDF p. 3）。
- 兼容且收敛的价值近似器代替真实 $Q$ 不引入偏差，因为其误差与策略梯度正交（Theorem 2，PDF p. 4）。
- 兼容的 critic 应理解为优势函数的近似，只需学对每个状态内动作的相对价值（PDF p. 5）。
- 加任意状态函数作基线不影响梯度，只影响方差，实践中应取 $V^\pi$ 的最佳近似（PDF p. 5）。

### 可复用的方法与工具

- **单步梯度的口算公式**：softmax 策略、每动作一个 logit 时，$\partial\rho/\partial\theta_a=\pi_a(Q_a-V)=\pi_aA_a$（3.2，读者推导）。用来快速判断一次更新会把哪个动作推高。
- **检查基线是否合法**：只要基线只依赖状态（对 LLM 来说是 prompt 和已生成的前缀），不依赖当前要评价的那个动作，就不改变梯度期望（3.2 第 4 步）。
- **critic 的诊断思路**：critic 是否“够好”，看它在策略可区分的方向上是否准确，而不是看全局 MSE（3.6，读者推断）。

## 10. 关键原文

> "REINFORCE learns much more slowly than RL methods using value functions and has received relatively little attention. Learning a value function and using it to reduce the variance of the gradient estimate appears to be essential for rapid learning."（PDF p. 2）

译：REINFORCE 比使用价值函数的强化学习方法学得慢得多，受到的关注也相对较少。学习一个价值函数并用它降低梯度估计的方差，似乎是快速学习所必需的。

> "the key aspect of both expressions for the gradient is that their are no terms of the form $\partial d^\pi(s)/\partial\theta$: the effect of policy changes on the distribution of states does not appear."（PDF p. 3，原文拼写 "their" 照录）

译：两种梯度表达式的关键在于，都没有 $\partial d^\pi(s)/\partial\theta$ 形式的项：策略变化对状态分布的影响不出现在式中。

> "Our convergence requirement (3) is really that $f_w$ get the relative value of the actions correct in each state, not the absolute value, nor the variation from state to state."（PDF p. 5）

译：我们的收敛要求 (3) 实际上是要 $f_w$ 学对每个状态内各动作的相对价值，而不是绝对值，也不是状态之间的差别。

## 11. 核验记录

- **阅读范围**：全文 7 页 PDF（印刷页码 1057–1063，PDF p. N 对应印刷 p. 1056+N），正文、附录证明与参考文献全部阅读。作者单位为 AT&T Labs – Research。
- **页码约定**：统一标为 `PDF p. N`。§10 三条引文已用抽取文本核对页码。
- **公式**：式 (1)–(6)、Theorem 1–3 与 §3 的兼容特征公式对照扫描页面核对；PDF 为扫描件，抽取文本的公式有 OCR 错误，以页面图像为准。
- **手算例子**：3.2、3.3、3.4、3.6 的数字由读者构造并手算核对，用来演示论文的定理，不是论文中的数据。
- **图表**：论文没有图和实验表，嵌入的是 Theorem 1 与 Theorem 2（含证明）的裁切。
- **读者补充**：7 节关于实现中忽略 $\gamma^t$ 权重的说明是读者补充，论文没有讨论。
