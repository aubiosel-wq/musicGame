# M383 · 终止与经过四六桥

同一个主三和弦第二转位，不能独自说明它是否为终止四六。玩家沿两条轨道追踪实写低音和上两个声部，再把「本例的用法」「低音走向」「上方解决」分别写入证据板。

依据：University of Puget Sound《Music Theory for the 21st-Century Classroom》[§16.3](https://musictheory.pugetsound.edu/mt21c/TheCadentialSixFourChord.html) 与 [§26.11](https://musictheory.pugetsound.edu/mt21c/TypesOfSixFourChords.html)；[San Francisco Conservatory of Music 的 Aldwell–Schachter 第 20 章补充例](https://sfcm.edu/study/majors/academics/music-theory-and-musicianship/sfcm-theory/online-materials/harmony-supplements/aldwell-schachter-chapter-20)对照了外表相似的终止与经过语境。这里的四声部谱例和音频均为项目原创，不照录其中作品。经过四六并非总要求低音级进；本关只选用这种常见情形。

| 场次 | 完全相同的中心音（低至高） | 终止路 | 经过路 |
| --- | --- | --- | --- |
| C 大调引导 · 每格 480 ms | G2、G3、E4、C5 | A：G2 音高维持到 V，上方 E4→D4、C5→B4，之后到 I | B：IV–I6/4–IV6，低音 F2→G2→A2，上方不是同一对 6–5、4–3 |
| E♭ 大调换例 · 每格 560 ms | B♭2、B♭3、G4、E♭5 | B：B♭2 音高维持到 V，上方 G4→F4、E♭5→D5，之后到 I | A：IV6–I6/4–IV，低音 C3→B♭2→A♭2，经过方向反转 |

「低音不变」只说下一个和弦的低音音高不变，不代表录音中持续不重新起音。试听中 A／B 使用同一前缀、中心结构和同一合成规则；从下一格起才出现可以比较的差异。独听中心不颁发功能结论或分数。没有用计分替代作曲批改、风格评议、真实听感或学习效果。

软件验收：两组共 1,458 个组合中各只有一套全部证据相符。每个引擎使用 52 次可信触控（含 38 个画布点）和 67 次无画布键盘操作；实际播放器的停止按钮、换路、换例和重置均不冒充自然播完。每个引擎 12 次 48 kHz 离线渲染分别比对 898,560 个主体样本及 26,856 个外层护栏样本。无声时可读音高走向；这个路线可达性检查不替代实体设备、读屏或音乐专业验证。

```sh
node --test test/six-four-fork-model.test.js
node qa/six-four-fork.cjs
node qa/six-four-fork-audio.cjs
node build.mjs
QA_STATIC_DIR="$PWD/dist" node qa/six-four-fork.cjs
QA_STATIC_DIR="$PWD/dist" node qa/six-four-fork-audio.cjs
```
