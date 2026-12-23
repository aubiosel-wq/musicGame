# M453 · 收棒与再入拍

在[指挥手势台](../conducting-lab.html)打开的一段独立排练。这里练的是长截式延长记号之后的交接：原音何时收住、无声预备何时做、新乐句实际何时响。机制参考 [Hanna-Weir，*Developing a Personal Pedagogy of Conducting*，马里兰大学，图 9 及前文](https://api.drum.lib.umd.edu/server/api/core/bitstreams/cb17cac7-6bc8-454e-8aed-47a4845b5b95/content#page=68)。论文也区分短截和不断音等处理；本关的一格预备、固定时长与音型属于游戏工单，不是谱例复刻或普遍手势规范。

课程背景另见 [Berklee 本科指挥共修](https://college.berklee.edu/academics/undergraduate/core-music-curriculum/conducting-core) 所列的排练准备与读谱；本关不等同其课程或评定标准。

## 先排演，再核对

用立体时间轨依次选中收声、无声预备和回入的格线，明确写入草稿。试听仅播放自己的草稿。每次核对独立标记三个位置；编辑就作废旧回执。无画布、强制色彩和显式事件路线不要求听声音，也不颁发听感或真实指挥成绩。

| 工单 | 时间格 | 原声音 | 无声交接 | 回入声音 |
| --- | --- | --- | --- | --- |
| 引导 | 7,200 帧 / 格，48 kHz | C4，[0,3) | [3,5)，第 4 格线无声预备 | G4，[5,9) |
| 迁移 | 5,760 帧 / 格，48 kHz | D4，[0,2) | [2,6)，第 5 格线无声预备 | A4，[6,10) |

迁移中把预备写在格线 3 或 4 是可试听、但判错的反例：收声与回入不变，声音逐样本相同。要靠谱面/工单核对预备，不能由听见两个音就推出手势正确。把截音或回入移动才改变有效的声音区间。室内试听不自动播放；切换原排练与选练试听时主动终止原声路，不把停止或关闭误写成已完成。无麦克风、评分上传、长期存储或实际设备验证。

## 复跑边界

运行 `node --test test/fermata-bridge-model.test.js`、`node build.mjs`，并以实际 Chromium 或 WPE 启动器运行 `qa/fermata-bridge.cjs`。源码服务与 `QA_STATIC_DIR` 指定的真实构建包分别记录。Web Audio 样本和控件验收不替代真实演奏者、触控设备、Safari、教室试验或学习成效。旧房间的手势路径是不同的既有练习。
