# M369 · 交叉淡化台

## 课程背景

制作背景参照 [Berklee EP-320 · Mixing Techniques for Electronic Music](https://college.berklee.edu/mixing-techniques-electronic-music) 的混音平衡与信号处理。曲线与信号关系参照 Marco Fink、Martin Holters、Udo Zölzer 的 [DAFx-16 技术论文](https://www.dafx.de/paper-archive/2016/dafxpapers/16-DAFx-16_paper_07-PN.pdf)，尤其 §2（式 1–11）。本关是工作人员原创的有界合成实验，不是校方指定试题或整门课。

两条轨先各用相等的均方功率。以任一路单放的功率作为 1；同一稳态分析窗内，混合比为 `a² + b² + 2rab`，其中 r 是该窗内归一化的互相关系数（这里的信号在取样窗内均值为零）。混合的位置从 A 端跨到 B 端；中点的线性权重是各 1/2，等功率权重各为 √(1/2)。立体轨是两路信号的空间示意，实际输出为单声道。

| 工单 | 两路信号 | 中点采用线性 | 中点采用等功率 | 在两个备选中选择 |
| --- | --- | ---: | ---: | --- |
| 引导 | 240 Hz，同相、同幅，r=1 | 1 | 2（+3.01 dB） | 线性 |
| 独立换例 | 320 Hz，正交相位、同幅，稳态整周期窗内 r=0 | 0.5（−3.01 dB） | 1 | 等功率 |

端点都为 1，故只比较两端会遗漏相反的中点反例。两题都预测**等功率参考**的中点，再另选工单用的桥；听参考或草稿不会提交。计算的是平均样本平方，不是峰值、声压或主观响度。同频正交的两路不是统计独立，复杂节目、不同窗长或负相关素材可能得到不同结果。本关不声称实测 DAW、设备、听感、真实录音混音或实技。

## 定向复跑

```sh
node --test test/crossfade-power-deck.test.js
node qa/crossfade-power-deck.cjs
node qa/crossfade-power-deck-pcm.cjs
node build.mjs
QA_STATIC_DIR="$PWD/dist" node qa/crossfade-power-deck.cjs
```

浏览器夹具使用 Playwright，按 `QA_BROWSER` 和 `BROWSER_EXECUTABLE` 选择 Chromium 或 WebKit。窗口按 48 kHz 本地输出的已知稳态区段核对；起止 25 ms 的防爆音包络不计入中点和端点功率比较。轨道之间有两段连续过渡，不是只切换头、中、尾的三个测试点。
