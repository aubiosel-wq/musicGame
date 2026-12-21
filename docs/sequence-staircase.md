# M374 · 模进阶梯工坊

概念参照 Florida State University Nancy Rogers 的[课堂讲义](https://myweb.fsu.edu/nrogers/Handouts/Diatonic_Sequence_Handout.pdf)，其中对比按调内音阶调整与保留精确音程。游戏使用两个原创单声部三音单元，而不是教材中的谱例；考试只判本关明确给出的音域、方向、规则与记谱，不以这些规则评定完整和声模进、实际分析或作曲的优劣。

| 工单 | 原型 | 同一新起点 | 调内模进 | 精确模进 |
| --- | --- | --- | --- | --- |
| 引导：选调内 | C 大调 C4–D4–E4 | E4 | E4–F4–G4（逐音上移三度、留在 C 大调） | E4–F♯4–G♯4（逐音 +4 半音） |
| 独立换例：选精确 | F 大调 F4–A4–G4 | D4 | D4–F4–E4（逐音下移三度、留在 F 大调） | D4–F♯4–E4（逐音 −3 半音） |

固定起点和同一时值都不能单独证明遵守了所选规则。实际发声与写法分别核对：例如独立换例中 F♯4 和 G♭4 在本题十二平均律中同响，但只有 F♯4 保留所指定的音名关系。选择一种规则不会替玩家填音；试听也不提交。作品片段用原创合成音，不测听唱水平或真实乐器微分音。

## 定向复跑

```sh
node --test test/sequence-staircase.test.js
node build.mjs
node qa/sequence-staircase.cjs
node qa/sequence-staircase-pcm.cjs
QA_STATIC_DIR="$PWD/dist" node qa/sequence-staircase.cjs
```

原型和草稿在每个工单内共享起音和时值，两个工单节奏不同。验证浏览器的实际输入及 48 kHz 数字输出，不代替真人演奏、教学或实机验收。
