# 八度联键管路台

[旧金山音乐学院管风琴本科课程](https://sfcm.edu/study/majors/keyboard/organ/curriculum-organ-undergraduates)将管风琴结构和音栓配置列入本科教学。本台只做一个局部练习，不代表院校验收。BYU OrganTutor 分别说明[同分部高八度联键](https://organ.byu.edu/organtutor/organ_registration/non-speaking_stops/couplers/page4.htm)、[同分部低八度联键](https://organ.byu.edu/organtutor/organ_registration/non-speaking_stops/couplers/page5.htm)及[延伸管](https://organ.byu.edu/organtutor/organ_registration/non-speaking_stops/couplers/page6.htm)的影响。联键标示上的 4′ 或 16′ 在这两例中指触发偏移，不是又拉出一列 4′ 或 16′ 的音栓。

## 两轮工单

同一表情键盘正奏 8′ 始终保留；有限模型给每列工作地址 MIDI 48–84，不设延伸管。空间工作台把按键、实际管列与发声音高分开。中段故意采用同样的中性合成声音：只凭这段听感，不能断定是同列的另一管，还是另一列音栓的对应管。

| 案例 | 内侧键 | 外侧键 | 切断联键时 |
| --- | --- | --- | --- |
| 引导：高八度 | 按 60，两种配置均发 60、72 | 按 80，联键若存在也没有地址 92 的 8′ 管；**80 仍响**。独立 4′ 管列在地址 80 可发 92。 | 联键版内侧 72 消失；本地 4′ 音栓在对照时仍响。 |
| 迁移：低八度 | 按 64，两种配置均发 64、52 | 按 54，联键若存在也没有地址 42 的 8′ 管；**54 仍响**。独立 16′ 管列在地址 54 可发 42。 | 联键版内侧 52 消失；本地 16′ 音栓在对照时仍响。 |

缺失的只是额外分支，不是输入键无声；超出地址范围不会折返、夹到最近一管或停止本来的 8′。两轮改变方向、按键与节拍时距，但采用同类诊断策略；不是对未见的真实乐器做盲评。两轮的乐谱、音色均原创合成，不复原任何真实琴、历史音栓配置或实奏手感。不同琴可有延伸管或不同路由；课程内的临时断开是一种诊断对照，不应当作实琴维修。软件回归不能证明教师或真实演奏验收。

## 复跑

在干净 checkout 上构建后，用 `node qa/run-all.cjs --keep-going --review-provenance organ-stop-coupler` 运行该房间的三项独立夹具，分别记录旧交互、旧 PCM 与八度联键。QA_BROWSER 和 BROWSER_EXECUTABLE 应与实际引擎匹配。不同构建或失败后复跑应独立记账；本机 Chromium 与 WPE WebKit 不等于真机 Safari 或实际乐器。
