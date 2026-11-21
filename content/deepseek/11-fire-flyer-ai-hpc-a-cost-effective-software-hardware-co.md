---
title: "Fire-Flyer AI-HPC: A Cost-Effective Software-Hardware Co-Design for Deep Learning"
type: report
order: 11
summary: "The infrastructure manual behind DeepSeek's first ten model papers: how training runs on cheap hardware built from PCIe A100s and a single NIC per node."
summaryZh: 这篇论文是 DeepSeek 前十篇模型论文的"底座说明书"：DeepSeek 在 PCIe A100 + 单网卡的廉价硬件上…
date: 2026-10-18
lang: zh
tags:
  - Infra
paper:
  title: "Fire-Flyer AI-HPC: A Cost-Effective Software-Hardware Co-Design for Deep Learning"
  authors: Wei An, Xiao Bi, Guanting Chen et al.
  venue: SC24（International Conference for High Performance Computing, Networking, Storage and Analysis） · 2024
  url: https://arxiv.org/abs/2408.14158
---

> [!note] 系列位置 11 / 36
> DeepSeek 第一篇 Infra 论文，描述 P01–P10 训练所用的 Fire-Flyer 2 集群；后继为 P16 V3 的 DualPipe/FP8 协同设计、开源周的 3FS，以及 P23 Insights into V3 的多平面网络

> [!abstract] 快速导读
> **问题**：2021 年规划一个万卡训练集群时，NVIDIA DGX-A100（SXM 版 A100 + NVSwitch + 每节点 9 张网卡）性能最好，但价格和功耗都很高。能不能用便宜得多的 PCIe 版 A100 搭出接近的训练能力？
>
> **做法**：硬件上，每个节点只放 8 张 PCIe A100 和 1 张 200G InfiniBand 网卡，网络用两层 Fat-Tree，计算和存储共用一张网，整个集群约 1,250 个计算节点、10,000 张 GPU（Fire-Flyer 2）。软件上补齐硬件的短板：HFReduce 把 allreduce 搬到 CPU 上做，绕开 PCIe 卡之间带宽差的问题；HaiScale 提供 DDP / FSDP / 流水线并行；3FS 是自研的分布式文件系统；HAI Platform 做分时调度、checkpoint 和故障检测。
>
> **结论**：节点 GEMM 性能约为 DGX 的 83%，节点价格约为 60%，功耗 2500W 对 4200W；整体建设成本约为 DGX 方案的一半。HFReduce 的 allreduce 带宽 6.3–8.1 GB/s，NCCL 只有 1.6–4.8 GB/s。LLaMA-13B 从 64 卡扩到 512 卡的强扩展效率 91%。附带一年的 GPU 故障统计：NVLink 报错（Xid 74）占 42.57%。
>
> **可信度提醒**：性能对比只有 GEMM 吞吐（TF32 / FP16），没有同一个 LLM 在本集群和 DGX 上的端到端训练对比，也没有报告 MFU。"性能 80%""成本一半""能耗 −40%"在不同位置用了不同口径（83% 还是 80%，节点价 60% 还是总价 50%）。扩展实验只报告扩展效率，基线是 PyTorch 自带的 DDP / FSDP，不是 Megatron 或 DeepSpeed。价格全部是相对单位。


> [!summary] 一句话结论
> 这篇论文是 DeepSeek 前十篇模型论文的"底座说明书"：DeepSeek 在 PCIe A100 + 单网卡的廉价硬件上，用 CPU 做 allreduce（HFReduce）、计算存储一张网、关掉拥塞控制靠流量隔离、5 分钟一次 checkpoint 这一整套软件，换来约一半的建设成本。论文最可信的部分是工程细节和故障统计；"接近 DGX 性能"只有 GEMM 层面的证据。它也解释了 DeepSeek 后来的很多设计为什么"抠通信"：节点间带宽从一开始就是最紧的约束。

## 1. 研究背景与动机

**算力增长远快于带宽增长。** 作者引用的统计显示，每两年硬件算力（FLOPS）增长 3.0 倍，显存带宽只增长 1.6 倍，互连带宽只增长 1.4 倍。大模型训练要把模型和数据切到成百上千张卡上，通信和显存很快成为瓶颈；而最快的芯片和互连（NVLink、NVSwitch、多网卡）恰恰是最贵的部分（PDF p. 1–3）。

**作者的出发点是成本。** 2021 年规划 Fire-Flyer 2 时，DeepSeek（当时还是幻方 High-Flyer 的 AI 团队）的大部分模型参数量还不到 1B，多数任务用数据并行就够了，不需要 DGX 那样的卡间带宽。所以他们选了 PCIe 版 A100，每节点只配 1 张网卡，只在设计上给 NVLink Bridge 留了位置，后来大模型需求出现时才加装（PDF p. 4–5）。致谢里提到这个集群由 High-Flyer Quant 资助，设计和运维持续了四年。

**作者与时间。** 53 位作者按字母排序，通讯作者 Liyue Zhang，全部属于 DeepSeek-AI，梁文锋（Wenfeng Liang）在列。论文 2024 年 8 月上传 arXiv，发表于 SC24（2024 年 11 月，亚特兰大）。P01–P10 的模型训练都跑在这个集群上，例如 P09 的实验就写着"HFAI 集群，2 节点 × 8 张 A100 PCIe"。

## 2. 研究问题与核心主张

### 研究问题

1. 用 PCIe A100 + 单网卡 + 两层 Fat-Tree 搭建的万卡集群，能否以显著更低的成本接近 DGX-A100 的训练性能？
2. PCIe 架构的卡间与节点间带宽不足，能否用软件（通信库、并行框架、存储、调度）弥补？
3. 一个计算和存储共用的网络，如何在不用拥塞控制的情况下保持不拥塞？
4. 万卡集群在一年的运行中会遇到哪些故障，如何检测和恢复？

### 核心主张

- **论文陈述**：Fire-Flyer 2 部署了 10,000 张 PCIe A100，性能接近 DGX-A100，成本减半，能耗降低 40%（PDF p. 1）。
- **论文陈述**：HFReduce 的 allreduce 带宽在各种规模下都高于 NCCL，并且不占用 GPU 的计算资源（PDF p. 6–7）。
- **论文陈述**：通过流量隔离和网络调优，计算存储一体化的网络在关闭拥塞控制的情况下保持无拥塞（PDF p. 9、12）。
- **论文陈述**：本架构达到 DGX-A100 80% 的性能，功耗不到其 60%（PDF p. 12）。

## 3. 核心概念与方法机制

| 概念 | 含义 |
|---|---|
| PCIe A100 / SXM A100 | 同一颗 GPU 的两种形态：PCIe 卡插在普通服务器上，卡间走 PCIe；SXM 版在 DGX 里，卡间走 NVLink + NVSwitch |
| NVLink Bridge | 把两张 PCIe A100 两两相连的桥接件，每对 600 GB/s，本集群后期加装 |
| Fat-Tree | 数据中心常用的树形无阻塞网络拓扑，两层由 leaf 交换机和 spine 交换机组成 |
| allreduce | 所有 GPU 把各自的梯度求和、再把结果分发回每张卡的集合通信操作，数据并行的核心通信 |
| HFReduce | 本文的 allreduce 库：先在节点内由 CPU 汇总，再由 CPU 跨节点 allreduce，最后写回 GPU |
| 3FS | Fire-Flyer File System，自研分布式文件系统，后于 2025 年 2 月开源周开源 |
| Xid | NVIDIA 驱动记录的 GPU 错误代码，例如 Xid 74 表示 NVLink 错误 |
| MFU | Model FLOPs Utilization，实际训练算力占理论峰值的比例；本文定义了但没有报告 |

### 3.1 节点：8 张 PCIe 卡 + 1 张网卡

先看单个节点的拓扑，它决定了后面所有软件设计的约束。

![Figure 4：节点内部架构](./assets/P11/figure-04-node.webp)

*图源：论文 Figure 4，PDF p. 4；裁切了图及图注。*

两颗 CPU 各自有若干 PCIe root port（根端口），8 张 GPU 和 1 张 IB 网卡直接挂在 root port 上，中间没有 PCIe switch。GPU0–3 挂在 CPU0，GPU4–7 和 IB 网卡挂在 CPU1；IB 网卡独占一个 root port，GPU5 和 GPU6 共用一个 root port。绿色弧线是后来加装的 NVLink Bridge，只把 GPU 两两配对，不是 DGX 那种 8 卡全互连（PDF p. 4）。

和 DGX-A100 相比（Table I），本节点 CPU 是 2×32 核 EPYC（DGX 是 2×64 核），内存 512GB（DGX 2TB），网卡 1 张（DGX 有 8 张计算网卡 + 1 张存储网卡）。**1 张网卡对 8 张 GPU** 是整个设计最关键的取舍：节点间通信带宽只有 DGX 的约 1/8，这正是 HFReduce 和后面所有通信优化要解决的问题（PDF p. 4–5）。

GPU5/6 共用 root port 这个看似不起眼的细节，在 4.3 节会成为 HFReduce 的性能瓶颈。

### 3.2 网络：两层 Fat-Tree、计算存储一张网

![Figure 5：两层 Fat-Tree 与计算存储一体化网络](./assets/P11/figure-05-topology.webp)

*图源：论文 Figure 5，PDF p. 5；裁切了图及图注。*

整个集群约 1,250 个计算节点和约 200 个存储节点，分成两个区（zone），每区约 600 个计算节点，各自是一个两层 Fat-Tree：40 台 leaf 交换机、20 台 spine 交换机，交换机是 40 口 200G 的 QM8700，每区提供 800 个端口。每个存储节点有两张网卡，分别接入两个区，所以两个区都能直接访问全部存储。两个区之间只有少量互连链路；调度时规定最多一个任务可以跨区，跨区通信只发生在一对节点之间（HFReduce 的双二叉树结构保证了这一点）（PDF p. 5）。

选择 IB 而不是 RoCE 是因为当时 RoCE 交换机还不成熟。计算和存储共用一张网，省掉了独立存储网络的成本，代价是存储流量和训练通信会互相干扰，这是第 3.4 节流量隔离要处理的问题。

### 3.3 HFReduce：让 CPU 来做 allreduce

**为什么不用 NCCL。** NCCL 是 NVIDIA 的标准集合通信库，在 DGX 上用 NVLink 和 GPUDirect RDMA（GPU 直接与网卡交换数据）。在本集群上，GPU 和网卡之间的点对点传输要经过 CPU 的 PCIe 根复合体；EPYC Rome CPU 不支持 chained write，GPU 到网卡的 P2P 带宽只有约 9 GiB/s，NCCL 的 allreduce 因此只能跑到约 4 GB/s（PDF p. 7）。另外，NCCL 的 ring allreduce 每传 1 份数据要占用 $(2n-1)/n$ 份 PCIe 双向带宽，而 HFReduce 只占 1 份（PDF p. 6）。

![Figure 6：HFReduce 示意图](./assets/P11/figure-06-hfreduce.webp)

*图源：论文 Figure 6，PDF p. 6；裁切了图及图注。*

图的下半是两个节点，各有 8 张 GPU，橙色箭头是节点内的数据流：8 张 GPU 都把梯度送到 CPU；蓝色箭头是节点间的数据流：CPU 通过 IB 网卡与其他节点通信，节点之间组织成树（上半）。按论文 Algorithm 1–2，一次 allreduce 分三步（PDF p. 6）：

1. **节点内 reduce。** 每张 GPU 把梯度拷到 CPU 内存（D2H），小数据用 GDRCopy、大数据用 cudaMemcpyAsync。CPU 用 SIMD 指令把 8 份梯度相加，支持 FP32 / FP16 / BF16 / FP8。
2. **节点间 allreduce。** CPU 之间用双二叉树（double binary tree）算法、通过 RDMA 交换并求和，数据切成小块流水线进行。
3. **写回 GPU（H2D）。** 把结果拷回 8 张 GPU。同一 NUMA 节点上的 4 张 GPU 用 GDRCopy 写，内存读次数减少到三分之一。

**这样做的好处。** 整个过程不需要 GPU kernel，只用 GPU 的拷贝引擎，GPU 的计算单元可以继续做前向和反向计算，通信和计算天然重叠。节点间通信由 CPU 发起，避开了 GPU 到网卡的 P2P 瓶颈（PDF p. 6）。

**最小算例（读者构造）。** 设每张卡要 allreduce 1 GB 梯度、共 2 个节点 16 张卡。NCCL ring 的做法是 16 张卡连成一个环，每张卡要通过 PCIe 收发约 $2\times15/16\approx1.9$ GB，而且跨节点那一段要经过只有约 9 GiB/s 的 GPU→网卡 P2P。HFReduce 的做法是：每张卡只把 1 GB 发给本机 CPU，再从 CPU 收回 1 GB；节点间只有两个 CPU 交换各自的 1 GB 和结果。节点间流量从"16 份数据绕环"变成"每节点 1 份"，代价是 CPU 内存要承担大量读写（见 5.2 节）。

### 3.4 网络调优：没有拥塞控制也不拥塞

计算存储共用一张网，存储读写又经常出现多对一的"incast"（很多存储节点同时向一个客户端发数据），作者没有用 IB 的拥塞控制算法 DCQCN，而是用以下办法（PDF p. 9、12）：

- **流量分级隔离**：把流量分成 HFReduce、NCCL、3FS 存储和其他四类，用 IB 的 Service Level 映射到不同的虚拟通道（Virtual Lane），避免一类流量阻塞另一类（队头阻塞）。
- **静态路由**：自适应路由在存储 incast 时会把拥塞扩散到更多链路，所以改用静态路由，并让每个任务的节点尽量均匀分布在各 leaf 交换机下。
- **NCCL 调优**：让 NCCL 使用的 GPU 和网卡处在同一 NUMA 节点，并开启 PCIe Relaxed Ordering。
- **存储端 request-to-send**：客户端限制同时向它发数据的存储节点数，存储节点得到许可才发送。这会增加单次 IO 延迟，但能维持持续的高吞吐。

作者说关掉 DCQCN 是因为找不到同时适合 HFReduce 流量和 3FS 流量的参数（PDF p. 12）。

### 3.5 3FS、HaiScale 与 HAI Platform

**3FS。** 180 个存储节点，每个 1 颗 64 核 EPYC、512GB 内存、2 张 200G 网卡、16 块 15.36TB NVMe SSD，共 2,880 块 SSD、超过 20 PiB，理论带宽 9 TB/s，实测读带宽 8 TB/s。架构由四部分组成：集群管理器（主备选举）、元数据服务（元数据存放在分布式 KV 表中）、存储服务（用 CRAQ 链式复制保证强一致性，写所有副本、读任意副本，文件切块分散到多条链上）、客户端。基于 3FS 的 3FS-KV 支持 KV、消息队列和对象存储三种模式，DeepSeek 的"硬盘 KV 缓存"推理服务就建在它上面，作者称它把推理成本降低了一个数量级（PDF p. 9–10）。

**HaiScale。** 训练框架，提供基于 HFReduce 的 DDP、FSDP，以及加装 NVLink 后的张量并行和流水线并行。流水线并行有一个针对单网卡的技巧：同一节点的 8 张 GPU 分属不同的数据并行组，让它们的流水线通信在时间上错开，不要同时挤占唯一的网卡（PDF p. 7–8）。

**HAI Platform。** 采用分时调度：任务必须能响应中断信号，收到信号后保存 checkpoint、通知平台，再次被调度时从 checkpoint 恢复。资源按节点分配。作者称集群利用率达到 99%（PDF p. 10）。

## 4. 实验设计与评测协议

| 项目 | 设置 |
|---|---|
| 集群 | Fire-Flyer 2：约 1,250 个计算节点 × 8 张 PCIe A100-40GB，1 张 CX6 200G IB 网卡/节点；180 个 3FS 存储节点 |
| 成本对比 | 与 DGX-A100 以及"PCIe 节点 + 三层 Fat-Tree"两种方案比较，按 1,600 个接入点估算，价格为相对单位 |
| 单节点性能 | TF32 / FP16 GEMM 吞吐；功耗在 ResNet 训练时测量 |
| 通信 | 186 MiB allreduce，16–1,440 张 GPU，HFReduce vs NCCL；HFReduce + NVLink 另测，含跨区 |
| 弱扩展 | VGG16（DDP，32–512 卡）、GPT2-medium（FSDP，16–128 卡），对比 PyTorch DDP / FSDP |
| 强扩展 | LLaMA-13B（序列 2048、batch 4096、PP 4，64–512 卡）；DeepSeekMoE-16B（序列 4096、batch 4608、PP 10，40–640 卡） |
| 故障统计 | GPU Xid 一年 12,970 条；内存与网络故障 2023-10 至 2024-03；IB 闪断 2023-04 至 2024-03 |

*表源：论文 §III、§V、§VII，PDF p. 4–11、17–18；表格由读者整理。*

**为什么这样设计。** 这是一篇系统经验论文，不是控制变量的研究。作者的论证分三层：先用硬件规格和 GEMM 说明单节点性能"够用"、价格便宜；再用 allreduce 基准说明软件能补上节点间通信的短板；最后用实际模型的扩展曲线说明大规模训练能跑得动。缺的是最直接的一层：同一个模型在本集群和 DGX 集群上的端到端训练速度。作者没有可比的 DGX 集群，所以这一层无法提供。

需要注意的是：所有扩展实验只报告"相对自己小规模时的效率"，不报告 MFU 绝对值；所有实验都是单次运行，没有方差。

## 5. 主要发现

| # | 发现 | 证据 | 强度 |
|---|---|---|---|
| 1 | 节点 GEMM 性能约为 DGX 的 83%，节点价约 60%，整体建设成本约一半 | Table II、III | 中：只有 GEMM，价格为相对单位 |
| 2 | HFReduce allreduce 6.3–8.1 GB/s，NCCL 1.6–4.8 GB/s；1,024 卡以上 NCCL 掉到 1.6 | Figure 7 | 中–强：差距大，单次运行 |
| 3 | HFReduce 只到理论上限的约 60%，瓶颈是 CPU 内存带宽和共用 root port | §IV 分析 | 中：作者给出完整推算 |
| 4 | LLaMA-13B 64→512 卡强扩展效率 91%，DeepSeekMoE-16B 40→640 卡 76% | Figure 9 | 中：只报告效率，无 MFU |
| 5 | 一年 Xid 中 NVLink 错误占 42.57%；IB 闪断随机发生，单日最多 10 次 | Table VI、Figure 11 | 强：原始数据在附录 |
| 6 | 显存 ECC 之外还有静默数据损坏，表现为梯度范数尖峰和 loss 爆炸 | §VII-C | 弱–中：只有定性描述 |

### 5.1 成本：性能 83%、价格 60%、总成本约一半

![Table II–III：与 DGX-A100 的性能与成本对比](./assets/P11/table-02-03-cost.webp)

*图源：论文 Table II、Table III，PDF p. 5；裁切了两表及表注。*

Table II 是单节点对比：TF32 GEMM 107 对 131 TFLOPS，FP16 GEMM 220 对 263 TFLOPS，相对性能 83%；节点价格是 DGX 的 60%，性价比 1.38 倍；功耗 2500W 对 4200W。Table III 是整个网络和服务器的相对成本：本方案交换机 122 台、网络成本 350、服务器 11,250、总计 11,600；同样用 PCIe 节点但搭三层 Fat-Tree 需要 200 台交换机、网络成本 600；DGX 方案需要 1,320 台交换机、网络成本 4,000、总计 23,000（PDF p. 5）。

**读者核算。** 总成本 11,600 / 23,000 ≈ 50.4%，与摘要"成本减半"一致。但几处口径需要分清：

- **"性能"有两个数字**：Table II 是 83%，§V-C 和结论写的是 80%。
- **"成本"有两个数字**：节点价是 60%，加上网络后总价约 50%。网络部分 350 对 4,000，差距最大的来源是 DGX 每节点 9 张网卡。
- **能耗**：2500 / 4200 ≈ 59.5%，即"降低 40%"，但这是 ResNet 训练时的单节点功耗，不是 LLM 训练。
- **"性能"只是 GEMM**：GEMM 衡量的是单卡算力，PCIe 版 A100 功耗墙更低（300W 对 400W），所以略慢。大模型训练还取决于卡间和节点间带宽，本集群每节点 1 张网卡、DGX 有 8 张，这部分差距在 GEMM 里完全看不到。

所以"同等性能下成本减半"的说法只在"GEMM 主导、通信不是瓶颈"的工作负载上成立；对通信密集的 LLM 训练，论文没有给出与 DGX 的直接比较。

### 5.2 HFReduce 对 NCCL：带宽翻倍，但离理论上限还远

![Figure 7：HFReduce 与 NCCL 的 allreduce 带宽](./assets/P11/figure-07-hfreduce-vs-nccl.webp)

*图源：论文 Figure 7，PDF p. 7；裁切了图及图注。*

两幅图的横轴都是 GPU 数，纵轴是 allreduce 带宽（GB/s，越高越好），数据量都是 186 MiB。左图（a）对比 HFReduce 和 NCCL：16 卡时 8.10 对 4.01，512 卡时 7.33 对 4.62，1,024 卡时 6.31 对 1.63，1,440 卡时 6.99 对 1.65。NCCL 在 1,024 卡以上骤降，HFReduce 基本平稳。右图（b）是加装 NVLink 后的 HFReduce：节点内先用 NVLink 预先汇总，16 卡时达到 19.18 GB/s，随规模下降到 1,024 卡的 7.99；浅色柱是跨区的情况，128 卡起才有（128 卡以下的任务不会跨区），比不跨区低 0.2–1 GB/s（PDF p. 7）。

**为什么只有约 8 GB/s。** 作者给出了一个完整的推算（PDF p. 7–8）。每 allreduce 1 份数据，CPU 内存上的读写合计约 24 份：

1. D2H：8 张卡写入 8 份；
2. CPU 求和：读 8 份、写 1 份；
3. IB 发送：读 2 份；IB 接收：写 2 份、读 1 份；
4. H2D：用 GDRCopy 读 2 份（用 cudaMemcpyAsync 则要 8 份）。

节点内存带宽约 320 GB/s，320 / 24 ≈ 13.3 GB/s 是理论上限，实际可达约 12 GB/s，而实测只有 8 GB/s 出头。差距来自 GPU5/6 共用 root port：一个 PCIe 4.0 x16 端口理论约 37.5 GB/s，Rome/Milan 平台实际负载下只有约 27 GB/s，两张卡分享，就成了整个节点最慢的一环。作者说新一代 Genoa 平台也有同样的问题。

这条推算说明 HFReduce 的设计把瓶颈从"GPU→网卡 P2P"搬到了"CPU 内存带宽"。这是一个有意识的交换：CPU 内存带宽虽然有限，但比 Rome 平台上的 P2P 带宽高得多。

### 5.3 扩展性：数据并行和流水线并行都能扩，MoE 效率偏低

先看弱扩展（每张卡的工作量固定，增加卡数，理想情况是每步时间不变）。

![Figure 8：弱扩展性](./assets/P11/figure-08-weak-scaling.webp)

*图源：论文 Figure 8，PDF p. 8；裁切了图及图注。*

纵轴是每步秒数（越低越好）。左图 VGG16 数据并行：HFReduce 从 32 卡的 0.13 秒增加到 512 卡的 0.15 秒，PyTorch DDP（NCCL 后端）从 0.27 增加到 0.288，HFReduce 的步时约为后者的一半，作者称扩展效率约 88%。右图 GPT2-medium 的 FSDP：HaiScale 从 16 卡 0.57 秒到 128 卡 0.595 秒，扩展效率 95%；PyTorch FSDP 在 0.84–0.99 之间波动（PDF p. 8）。

再看强扩展（总工作量固定，增加卡数，理想情况是卡数翻倍、时间减半）。

![Figure 9：强扩展性](./assets/P11/figure-09-llm-scaling.webp)

*图源：论文 Figure 9，PDF p. 8；裁切了图及图注。*

两图的纵轴都是对数刻度的每步秒数，灰色虚线是理想的线性扩展。左图 LLaMA-13B：64 卡 64.1 秒、128 卡 32.5 秒、256 卡 17.4 秒、512 卡 9.7 秒，作者称 512 卡时并行效率 91%。右图 DeepSeekMoE-16B：40 卡 79.6 秒到 640 卡 6.5 秒，320 卡时效率 92.9%，640 卡时降到 76.1%，最后一段明显偏离虚线（PDF p. 8）。

**这些数字能说明什么（读者分析）。** 扩展效率高，说明增加卡数时通信没有拖垮训练，但不说明训练本身快：如果 64 卡时 GPU 利用率就很低，扩展到 512 卡时保持同样低的利用率也能有 91% 的效率。论文 §II 定义了 MFU，却没有报告任何模型的 MFU，所以无法判断这套系统在大模型上的绝对效率，也无法和 DGX 或 Megatron 等方案比较。弱扩展的对照是 PyTorch 自带的 DDP / FSDP，不是当时大模型训练常用的 Megatron-LM 或 DeepSpeed。

MoE 在 640 卡时效率降到 76%，作者没有解释原因。合理的推测是 MoE 的专家间 all-to-all 通信对单网卡节点最不友好，这正是第 9 节中作者把下一代节点改成"每张 GPU 一张网卡"的理由（读者推断）。

### 5.4 故障：NVLink 最多、IB 闪断随机、静默数据损坏最难查

先看 GPU 错误的分类。

![Table V：GPU Xid 错误类型与原因](./assets/P11/table-05-xid.webp)

*图源：论文 Table V，PDF p. 11；裁切了表及表注。*

作者把 Xid 分成五类：软件引起的（13/31/43/45，可能反映显存异常，但需要结合其他信息判断）；NVLink 错误（74，PCIe A100 上主要发生在 NVLink Bridge，发生率比其他硬件故障高几个数量级，除了用压力测试排除反复出错的部件，没有好办法避免）；显存 ECC 错误（63/64/94/95，A100 有行重映射，大多数情况重置 GPU 即可）；不可纠正的错误（44/48/61/62/69/79，需要重置 GPU 或重启节点）；GSP 模块故障（119，大多需要返厂）（PDF p. 11）。

附录 Table VI 给出了过去一年的计数，共 12,970 条：Xid 74 有 5,521 条（42.57%），Xid 43 有 4,342 条（33.48%），Xid 31 有 2,487 条（19.18%），显存 ECC 类合计约 2%（PDF p. 17）。也就是说，**后期加装的 NVLink Bridge 是最大的故障来源**，这也是作者在讨论中说"NVLink 要按实际需要决定是否安装"的原因（PDF p. 12）。

![Figure 10–11：内存与网络故障趋势、IB 链路闪断](./assets/P11/figure-10-11-failures.webp)

*图源：论文 Figure 10、Figure 11，PDF p. 11；裁切了两图及图注。*

上图是 2023 年 10 月到 2024 年 3 月的月度故障堆叠面积图，纵轴是故障次数。最底层深橙色是 CPU 内存 ECC 错误（每月 4–14 次），其上浅橙色是网络闪断，再往上的黄色层是各类 GPU Xid，其中 xid_63 最厚。原始数据（Table VII）显示半年共 292 次，网络 89 次（30.5%），GPU xid_63 有 120 次。作者据此说 GPU 显存 ECC 故障明显多于 CPU 内存，网络闪断约占硬件故障的 30%（不计 Xid 74）（PDF p. 11、17）。需要注意的是，图注说"xids 都与 GPU 显存 ECC 有关"，但其中的 xid_79（GPU 掉卡）在 Table V 里属于不可纠正错误，不是 ECC。

下图是一年里每天的 IB 链路闪断次数，大部分日子是 0–2 次，偶尔有 7–10 次的尖峰，没有明显的规律或趋势。作者的结论是这类故障随机发生，只能靠检测和自动恢复处理（PDF p. 11）。

**静默数据损坏（silent data corruption）。** 作者特别提到一类 ECC 检测不到的计算或存储错误：硬件算错了但没有报错，表现为训练中梯度范数突然尖峰、loss 爆炸，甚至不收敛。论文没有给出发生频率，只说这类问题难以定位（PDF p. 10）。

**应对手段。** 一是 checkpoint 管理器：GPU 上的参数异步拷到 CPU，再用 3FS 的批量写接口分块写入，每节点写入速度超过 10 GiB/s，保存一次只需几秒，通常每 5 分钟保存一次，故障时最多损失 5 分钟进度；写入时记录每个张量的索引和偏移，加载时可以快速定位。二是每周运行的验证器：检查硬件频率和链路速度、CPU 压力和内存带宽、逐字节的显存测试、满显存的 GEMM、节点内 allreduce（检查 NVLink）和存储带宽，有问题的节点从调度中移除（PDF p. 10）。

### 5.5 作者的下一代设计：每张 GPU 一张网卡、多平面网络

前面几节的短板（单网卡限制节点间带宽、MoE 在 640 卡时效率下滑）最终落到了作者给出的下一代节点设计上，所以这里把它和发现放在一起看。

![Figure 12：下一代 PCIe 节点与多平面 Fat-Tree 网络](./assets/P11/figure-12-next-gen.webp)

*图源：论文 Figure 12，PDF p. 12；裁切了图及图注。*

图的下半是一排节点。每个节点里，GPU（绿色）和网卡（青色）一一对应，两张 GPU 之间仍用 NVLink（黄色）配对。上半是四个叠在一起的两层 Fat-Tree 平面：每个节点的 NIC 0 都接入第一个平面，NIC 1 接入第二个平面，依此类推，各平面之间互不相连。作者说这样设计是因为 MoE 训练中 all-to-all 性能很关键，GPU 与网卡 1:1 的比例与 DGX-H100/B100 相当；考虑用多平面网络在保持性能的同时降低成本，并在评估用 RoCE 交换机替代 IB 以显著降低网络开销：用 128 口 400 Gbps 的 RoCE 交换机，4 平面两层 Fat-Tree 最多可以支持 32,768 张 GPU（PDF p. 12）。

这等于承认了本代设计的核心取舍（1 张网卡对 8 张 GPU）不适合 MoE。这部分只是规划，论文没有任何性能数据；它是否在 V3 所用的 H800 集群上实现，要到 P23 Insights into V3 中核对。

## 6. 贡献与创新

- **此前**：大规模训练集群通常采用 DGX / HGX 这类 SXM GPU + NVSwitch + 多网卡的方案，或者用 RoCE 搭建大规模网络；公开文献中关于万卡集群一年故障的原始数据很少。
- **本文**：
  1. 给出一套以成本为目标的万卡集群设计：PCIe A100、每节点 1 张网卡、两层 Fat-Tree、计算存储一张网，并公开了相对成本的拆分。
  2. 提出 HFReduce，把 allreduce 的节点内汇总和节点间通信都放到 CPU 上，绕开 PCIe 平台上 GPU 到网卡的 P2P 瓶颈，并给出了它自身瓶颈的定量分析。
  3. 介绍 3FS 分布式文件系统和 3FS-KV、HaiScale 并行框架、HAI Platform 分时调度与 checkpoint 机制，这些后来大多成为 DeepSeek 的开源项目或 V3 设计的基础。
  4. 公开了一年的 GPU Xid、内存、网络故障原始数据。
- **代价**：节点间带宽只有 DGX 的约 1/8，对 MoE 的 all-to-all 和大规模张量并行不友好；HFReduce 依赖 CPU 内存带宽，上限约 12 GB/s；NVLink Bridge 带来最多的故障；关闭拥塞控制需要大量针对具体流量的人工调优。

## 7. 可信度评估

### 论证依赖的未检验假设

- GEMM 性能比可以代表训练性能比。LLM 训练对节点间带宽敏感，而本集群的网卡数量只有 DGX 的约 1/8，这部分差距没有被测量。
- 扩展效率可以代表系统效率。扩展效率是相对于自己小规模时的比值，不说明 GPU 利用率的绝对水平。
- 本集群的网络调优经验可以推广。关闭 DCQCN 后保持无拥塞依赖对四类流量的精细隔离和静态路由，换一种工作负载组合未必成立。

### 作者承认的局限

- PCIe 卡和 SXM 卡之间有固有的规格差距，存在一定的性能差异（PDF p. 9）。
- HFReduce 受 CPU 内存带宽和共用 root port 限制，没有达到理论上限（PDF p. 7–8）。
- NVLink 有缺点，是否安装应根据实际需要（PDF p. 12）。
- 对 MoE 训练，all-to-all 性能很关键，现有架构不够，需要下一代每 GPU 一张网卡的设计（PDF p. 12）。

### 读者识别的局限

- **没有端到端对比**：没有任何同一模型在本集群和 DGX 集群上的训练时间对比，"接近 DGX 性能"只有 GEMM 证据。
- **口径不一**：性能 83% 和 80%，成本 60%（节点）和 50%（总价）混用；功耗在 ResNet 训练下测得，不代表 LLM 训练。
- **基线偏弱**：扩展实验对照的是 PyTorch 自带的 DDP / FSDP，不是 Megatron-LM 或 DeepSpeed；没有 MFU。
- **价格是相对单位**：Table III 没有绝对金额，也没有说明价格的年份和来源；运营成本只给了公式，没有数字。
- **故障统计的口径**：作者把本集群 Xid 74 占 42.57% 与另一篇论文中 NVLink 故障占 52.42%（54/103）对比，但前者是 Xid 日志条数，后者是故障次数，分母不同，不能直接比较。Figure 10 把 xid_79 归入 GPU 显存 ECC，与 Table V 的分类不一致。
- **静默数据损坏只有定性描述**：没有频率、检测方法或案例。

### 总体裁定

作为一篇系统经验论文，它的价值在工程细节：节点拓扑、HFReduce 的数据流和瓶颈推算、网络流量隔离、3FS 的架构、checkpoint 与故障检测，以及一年的故障原始数据，这些都具体、可核对。"一半成本"在建设成本的意义上有 Table III 支撑。"接近 DGX 性能"的证据只有 GEMM 和扩展效率，对通信密集的 LLM / MoE 训练，论文没有给出与 DGX 的直接比较，而 MoE 在 640 卡时效率降到 76% 恰好暴露了单网卡设计的短板。

## 8. 可复用知识

### 可引用的观点

- 在每节点 8 张 PCIe A100 + 1 张 200G IB 网卡的集群上，CPU 端 allreduce（HFReduce）在 16–1,440 卡范围内达到 6.3–8.1 GB/s，NCCL 为 1.6–4.8 GB/s（PDF p. 7）。
- CPU 端 allreduce 每传 1 份数据，CPU 内存约有 24 份读写；在 320 GB/s 内存带宽下，理论上限约 13.3 GB/s（PDF p. 7）。
- 万卡 PCIe A100 集群一年的 GPU Xid 日志中，NVLink 错误（Xid 74）占 42.57%，主要来自 NVLink Bridge（PDF p. 11、17）。
- 用 3FS 的批量写接口异步保存 checkpoint，每节点超过 10 GiB/s，保存只需几秒，通常每 5 分钟保存一次（PDF p. 10）。
- 硬件静默数据损坏会表现为梯度范数尖峰、loss 爆炸甚至不收敛（PDF p. 10）。

### 可复用的方法与工具

- **流量分级隔离**：把集合通信、存储和其他流量映射到不同的虚拟通道，再配合静态路由和任务节点均匀分布，可以在不开拥塞控制的情况下避免拥塞扩散。
- **request-to-send 应对 incast**：接收端限制并发发送者数量，用延迟换持续吞吐。
- **高频异步 checkpoint**：先异步拷到 CPU，再分块批量写分布式存储，记录张量索引以便快速加载；把单次故障损失控制在几分钟内。
- **周期性节点验证**：逐项检查硬件频率、内存带宽、显存、满载 GEMM、节点内 allreduce 和存储带宽，有问题的节点自动下线。
- **瓶颈推算法**：把一次通信拆成每一步的内存读写次数，用内存带宽除以总读写倍数估算上限，再找实际与上限的差距来源。

## 10. 关键原文

> "For DL training, we deployed the Fire-Flyer 2 with 10,000 PCIe A100 GPUs, achieved performance approximating the DGX-A100 while reducing costs by half and energy consumption by 40%." (PDF p. 1)

译：在深度学习训练方面，我们部署了配备 10,000 张 PCIe A100 GPU 的 Fire-Flyer 2，性能接近 DGX-A100，同时成本减半、能耗降低 40%。

> "In total, the memory operations amount to 24 times the original data size in the GPU." (PDF p. 7)

译：合计起来，内存操作量是 GPU 上原始数据量的 24 倍。

> "Considering overall performance, basic setup cost, and energy consumption, we achieved 80% performance at half the cost." (PDF p. 9)

译：综合考虑整体性能、基础建设成本和能耗，我们以一半的成本达到了 80% 的性能。

> "In practice, we chose to disable DCQCN to avoid its shortcomings, as it could not find parameters that simultaneously support HFReduce traffic and 3FS storage traffic in our Computation-Storage Integrated Network." (PDF p. 11–12)

译：实际中我们选择关闭 DCQCN 以避开它的缺点，因为在我们的计算存储一体化网络中，找不到能同时适配 HFReduce 流量和 3FS 存储流量的参数。

## 11. 核验记录

- **阅读范围**：arXiv 2408.14158v2（2024-08-31），共 18 页，正文 §I–§X、参考文献和附录（Table VI–VIII 原始故障数据）都已阅读。会议出处 SC24 来自 PDF 首页页脚。v1 的提交日期（约 2024-08-26）未在 arXiv 页面逐一核对。
- **页码约定**：本 PDF 的印刷页码等于 PDF 页码，统一标注为 `PDF p. N`。§10 的四条引文都在抽取文本中逐字核对过原句和页码；第四条跨 p. 11–12。
- **数值读取**：Table II、III、V、VI、VII 的数值来自抽取文本，与渲染页面核对。Figure 7、8、9 的数值来自图中的数据标签，不是读图估计。Figure 10 各层的月度数值来自附录 Table VII；Figure 11 的尖峰高度是读图估计。
- **读者计算与分析**：总成本 50.4%、功耗 59.5%、网络成本对比、HFReduce 与 NCCL ring 的最小算例、扩展效率与 MFU 的区别、Xid 统计与外部论文口径不同、xid_79 的分类不一致，均为读者根据论文数字得出。
- **未嵌入的图表**：Figure 1（集群照片）、Figure 2（算力与带宽增长趋势，数字已在文字中引用）、Figure 3（并行策略示意）、Table I（节点硬件对比，主要差异已在 3.1 节说明）、Table IV（存储节点配置，已在 3.5 节说明）、Table VIII（IB 闪断原始数据，对应 Figure 11）、Algorithm 1–2（HFReduce 伪代码，已在 3.3 节按步骤说明）。
