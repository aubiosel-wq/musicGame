# M408 用教材术语找到现有关卡

| 在课程里看到的名称 | 对应房间 | 到场后做什么 |
| --- | --- | --- |
| 信号检测论／信號偵測理論／signal detection | 掩蔽控制舱 | 用明确标注的「打开选练」进入信号判决台，比较同一证据上的判决标准。 |
| 预现音／anticipation | 功能低音琴台 | 找到「打开进阶 · 预现音琴桥」，先定位，再打开，区分提前进入与换和弦时的处理。 |
| rhythmic augmentation／rhythmic diminution | 时值伸缩工坊 | 改写音符与休止的时值，并区分谱面伸缩和整段改变演奏速度。 |

**词源与边界。** [Berklee LMSC-307](https://college.berklee.edu/introduction-psychoacoustics) 用 *signal detection*；[北京师范大学实验心理学课程](https://psych.bnu.edu.cn/rcpy/bkspy/kcjsa/c1a5bd02ea4a40d5b21baaa8691d32b6.htm) 用「信号检测论」；[台湾云林科技大学研究](https://www.iem.yuntech.edu.tw/lab/human/public_html/file/1-5.pdf#page=2) 用「信號偵測理論」。预现音与节奏增减值对应 [Open Music Theory：装饰音](https://openmusictheory.github.io/embellishingTones.html) 及 [University of Puget Sound：旋律变形](https://musictheory.pugetsound.edu/mt21c/MelodicAlteration.html) 的术语。链接用于词汇定位，不等于课程认可、学分、真人听力或新增知识点验收。

术语只以规范化后的完整词组补充现有索引，支持全角拉丁字符与常规英文字距；不会把「信号」或 *detection* 单独算成相关课程。还保留学院首页的原排列、图谱的已有匹配排序和场景分区过滤。搜索评分、书签与选练凭证彼此独立；搜索不自动进入、不写成绩。原附室仍按各自标明的方式定位或打开。

## 如何复验

```sh
node --test
node build.mjs
node qa/run-all.cjs --list-fixtures
QA_BROWSER=chromium BROWSER_EXECUTABLE=/path/to/chromium node qa/m408-curriculum-vocabulary.cjs
QA_BROWSER=webkit BROWSER_EXECUTABLE=/path/to/wpe-launcher node qa/m408-curriculum-vocabulary.cjs
# 用 QA_STATIC_DIR="$PWD/dist" 复验构建版
```
