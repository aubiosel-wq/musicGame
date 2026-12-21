# M373 · 环形调制实验台

参照 Carnegie Mellon University《Intro to Computer Music》的[第 6 章：边带](https://www.cs.cmu.edu/~15322/book/ch06/01.html)和[本章小结](https://www.cs.cmu.edu/~15322/book/ch06/08.html)。频率关系是公开的标准信号处理示例；题目、声音与场景均为项目原创，不是校方作业。

两条轨分别传送零直流的纯正弦。相加保留两个原频率；相乘的恒等式 `2 sin(α) sin(β) = cos(α − β) − cos(α + β)` 给出差频与和频，二者相位符号不同。试听的乘法支路使用固定倍率 2，将两种接法的稳态输出都配平为 RMS 0.16；配平不表示主观同样响。频率校验用 48 kHz 原始输出的 [0.1, 0.9) 秒整周期窗，避开淡入淡出。

| 工单 | 输入 | 等数量、但错误的相加候选 | 相乘的两个分量 |
| --- | --- | --- | --- |
| 引导 | 320 Hz、120 Hz | 120 Hz、320 Hz | 200 Hz、440 Hz |
| 迁移 | 450 Hz、170 Hz | 170 Hz、450 Hz | 280 Hz、620 Hz |

玩家先在信号汇接处选择节点类型，再到频谱轨验证低、高位置。监听台紧邻画布，便于反复比较；不会自动播放。草稿试听不是自动提交，探头位置是作答而不是仪器测量；节点和各频率分别判定。相加反例和正确答案都是两条谱线，不能只数谱线作答。仅限有界、理想的双纯音数字运算，不用来推断耳内差音、带载波 AM、真实硬件、复杂音谱、听力或教学成效。

## 定向复跑

```sh
node --test test/ring-sideband.test.js
node build.mjs
node qa/ring-sideband.cjs
node qa/ring-sideband-pcm.cjs
QA_STATIC_DIR="$PWD/dist" node qa/ring-sideband.cjs
```

浏览器与硬件按实际观测分列。单元测试不能代替实际音频渲染与互动检查；单关通过也不能作为 M372 Chromium 全量回归之外的新累计结果。
