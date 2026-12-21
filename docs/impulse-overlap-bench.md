# M367 · 回声叠合实验台

## 学习目标与来源

MIT 本科音乐课 [21M.361 · Composing with Computers I](https://ocw.mit.edu/courses/21m-361-composing-with-computers-i-electronic-music-composition-spring-2008/) 的 [Lab 3.1 卷积材料](https://ocw.mit.edu/courses/21m-361-composing-with-computers-i-electronic-music-composition-spring-2008/8ee1a8079cda2a8f24d79cd429d097db_lab3_1.pdf#page=15) 把延时、回声和脉冲响应作为缩放、移位和相加的听觉例子。数学对照是 [MIT Signals and Systems · Lecture 4](https://ocw.mit.edu/courses/res-6-007-signals-and-systems-spring-2011/resources/lecture-4-convolution/)；制作语境参考 [Berklee EP-320](https://college.berklee.edu/courses/ep-320)，不视为任一学校的指定试题或整门课程。

两次输入使用同一种原创有限短声，只有时间和带符号幅度不同。每条反射路径把输入延后并缩放：到达时刻 = 源时刻 + 延时，单条路径幅度 = 源幅度 × 路径系数；同一时间的声压信号相加，不是计数相加、绝对值相加或 dB 相加。画面在不同深度保留每次源发声的路径，沿共同时间轴对齐竖直碰面处。直接输出系数在两卷都固定为 +1，不是在卷积结果之外又混入一份干声。

## 原创工单

| 工单 | 源时刻与幅度 | 早、晚反射（延后与系数） | 所问时刻 |
| --- | --- | --- | --- |
| 引导 | 80 ms × +1；200 ms × +0.5 | 120 ms × +0.5；300 ms × +0.25 | 200 ms：较早声的反射 +0.5 和较晚声的直达 +0.5，输出 +1 |
| 迁移 | 90 ms × +1；250 ms × −0.5 | 160 ms × +0.5；270 ms × −0.25 | 250 ms：+0.5 与 −0.5 相消，输出为零，但两条路径确实到达 |

每卷先给出单独输入 A 的绝对时标，用来计算两个延时，而不是先给出延时答案。核对的是重建后的目标；提交反馈另列当前草稿的贡献。38 ms 是两个输入开始前的真正无到达对照。

在迁移题，这是一对相同合成短声的等幅反极性叠加，不是把一段任意音乐变成负声，也不是真实墙面必然反极性。开头无到达与碰面抵消的样本可以同为静默，原因不同；两条路径的记录不会被零值清除。反例保留同样的反射条数和系数，改变延时，不能只数路径就通过。编辑反射延时与预测碰面系数分别核对，试听不提交。

本台是有限稀疏单声道卷积示例；不是实测房间、麦克风测量、复杂长混响、真实听感、立体声/空间音频插件或 DAW 互操作认证。轨道横坐标是时间、纵深区分来源，不表示房间几何距离。所有短声由程序原创合成。

## 定向复跑

```sh
node --test test/impulse-overlap-bench.test.js
node qa/impulse-overlap-bench.cjs
node qa/impulse-overlap-bench-pcm.cjs
node build.mjs
QA_STATIC_DIR="$PWD/dist" node qa/impulse-overlap-bench.cjs
```

完成试听以仍有效的原生音源自然结束为准；主动停止、换例、修改与中断不能记成播完。开发中曾有 WPE 未及时显示完成的记录，另用受控的一块音频时钟读数滞后重现旧判定错误；两者不混作同一原因。

浏览器夹具使用 Playwright，按 `QA_BROWSER` 和 `BROWSER_EXECUTABLE` 选择 Chromium 或 WebKit。
