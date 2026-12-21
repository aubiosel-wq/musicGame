# M370 · 节拍换轨桥

## 学习目标与来源

[UC Irvine Music 150 课程资料《Rhythm and Meter》，例 8.9](https://music.arts.uci.edu/dobrian/Music150-F11/documents/RhythmAndMeter.pdf#page=3) 用音符时值等式衔接新旧速度；有关跨速度保持时长关系的分析可参照 [Eastman School of Music《Intégral》Tempo-Span GIS](https://www.esm.rochester.edu/integral/wp-content/uploads/2019/06/INTEGRAL_10_uno.pdf#page=6)。本关所有工单、声音和时间轨均是原创简化例，不照录曲谱。它不是渐快曲线、持续两种节奏的复节奏，或要求改拍号的通用规则。

玩家在同一面交接墙前后观察三条轨：旧四分拍、从源证据识别的旧中介时值、换速后自己的四分拍。三条各有一类短音。中介和新的四分音符**时值相同**，并非前后所印的 BPM 相同。三个轨使用同一横向时间比例，纵深只区分来源；短音的长短不是谱上音值，两个起音之间的距离才对应脉冲周期。

| 工单 | 原四分拍 | 中介脉冲 | 新四分拍 | 交接前后可核对的时间 |
| --- | ---: | --- | ---: | --- |
| 引导 | 90 BPM | 四分三连音的一音：原四分音符 × 2/3 | 135 BPM | 约 444.444 ms，不是八分三连音 |
| 独立换例 | 144 BPM | 附点四分音符：原四分音符 × 3/2 | 96 BPM | 625 ms，不是 144 BPM 不变 |

换算关系：若旧中介是旧四分音符的 `k` 倍，则新四分拍 `BPM = 旧 BPM / k`。本练习两套均给出固定旧四分拍和可访问的脉冲证据，辨认印刷时值和算对新速度分别判定。采用正确 BPM 但写错中介记谱时，轨道仍可在同一交接点起音，随后却没有保持所选中介间隔；沿用旧 BPM 与连续渐快也不是同一个任务。例如，交接写旧四分音符、新速度写 90，两段草稿间隔确实相等，但仍没有重建引导工单的三连音证据；写 135 只答对速度，不能替代旧侧记谱。试听和看轨都不会提交。原始证据与学生草稿分开，原始证据不播放新四分拍。

源与草稿以 48 kHz 独立合成，比较绝对位置先计算再按样本舍入，不逐间隔累加舍入误差。引导交接在第 96,000 帧，新拍依次在 96,000、117,333、138,667、160,000 帧开始；独立例新拍在 120,000、150,000、180,000、210,000 帧开始。固定绘图窗口不延长原始试听：短音结束后保留自然的短尾，而不会等待虚构的新轨。试听不模拟真人指挥、设备延迟、拍感差异或真实演奏训练；可视和文字路径不是听觉能力成绩。

## 定向复跑

```sh
node --test test/metric-pivot-deck.test.js
node qa/metric-pivot-deck.cjs
node qa/metric-pivot-deck-pcm.cjs
node build.mjs
QA_STATIC_DIR="$PWD/dist" node qa/metric-pivot-deck.cjs
```

浏览器夹具使用 Playwright，通过 `QA_BROWSER` 和 `BROWSER_EXECUTABLE` 选择 Chromium 或 WebKit。
