# Berklee 作曲本科 · 2026F 对照

[完整可机读台账](../src/berklee-composition-2026f.json) 一次列出 Berklee College of Music 波士顿校区作曲本科 BM4.COMP 的专业条目和专业指定共修。它不是 Boston Conservatory 的作曲学位，也不是 Jazz Composition、文凭或 Berklee Online。**项目不授予学分、不宣布某门课已完成，不把既有通用能力清单当作作曲专业覆盖。**

## 目录如何核对

[官方 2026F 学位网格，第 1 页](https://college.berklee.edu/sites/default/files/2026-05/2026f-composition-degree-grid.pdf#page=1) 是要求及学分的依据。[官网专业概览](https://college.berklee.edu/academics/undergraduate/majors/bachelor-music-composition) 当前把文字课程列表标为 2024F，本文只用它理解项目方向：从局部作曲技法延伸到个人风格、合作、排练、录音和作品集。分期是 [校方建议](https://college.berklee.edu/registrar/major-grids-search)，不是项目安排的硬性顺序，亦非个人选课建议。

| 2026F 网格块 | 记录口径 |
| --- | --- |
| Composition Major | 14 门具名课程共 24 学分；一个 8 学分专业选修组；一项必须满意完成的非学分作品集，共 16 行 |
| Major-Specific Core Music and Liberal Arts and Sciences | 9 个槽位，共 22 学分；任选其一和类别任选均只列一次，不指定具体选课 |
| Core Music；Liberal Arts and Sciences & Africana Studies；General Electives | 35、24、7 学分，仅用于对齐校方 120 学分总量，不纳入本专业技能台账 |

专业选修的原 PDF 第 5、7、8 学期下为 2、2、4 学分；**最后的 4 在第 8 学期栏，不是该行合计**。它们在台账中作为同一个 8 学分组选项，不为任何具体课程配额。独立核对了原 PDF 的物理列位置。PDF SHA-256 记在 JSON；未复制校方 PDF、讲义、曲谱或音频进项目。

## 怎样读证据

每个条目下的短任务由项目设计，不是校方逐条教学大纲。**software-slice** 是已经存在的可玩任务加有界的软件判定。**partial** 是已有相关可验证组成部分、但目标还缺足够内容或证据。**next** 是可继续开发的缺口，**external** 是须实际人员、学校或专业实作验收的部分。模型和测试路径是供复核的依据，不等于教师签署、陌生学习者数据、完整曲目质量或真实设备通过。

- **有据可玩的窄动作。** [CM-311](https://college.berklee.edu/courses/cm-311) 的十二音技法可联系 [音列镜廊](../row-mirror-gallery.html)：顺序、锚点与音高类齐全分别验证；它仍不是完成一首序列作品。[CP-215](https://college.berklee.edu/courses/cp-215) 的仿写可联系 [赋格答题工坊](../fugue-answer-atelier.html)；只验原创开头的声部进入，不替代完整巴赫式创意曲或小交响曲。[CM-231](https://college.berklee.edu/courses/cm-231) 的分谱准备可联系 [翻页台](../part-page-turn-studio.html)；不会据此认证人手在真实谱架前一定可翻页。
- **最值得补的三块。** 针对 [CM-311](https://college.berklee.edu/courses/cm-311)／[CM-312](https://college.berklee.edu/courses/cm-312)，优先补一段能独立试听的原创双调或非功能和声写作，再做一段带可验证过程的极简／频谱作品；不能用调音辨认顶替作曲。针对 [MLAN-311](https://college.berklee.edu/courses/mlan-311)／[MLAN-312](https://college.berklee.edu/courses/mlan-312)，需要具名且许可明确的多时期来源，逐段提交谱位与社会历史证据。针对 [CM-441](https://college.berklee.edu/courses/cm-441)，下一道门槛是更长完整编制、可排练总分谱和真实试读，不只是模拟分部电平。
- **必须保留给实际实践的内容。** [CM-398](https://college.berklee.edu/courses/cm-398)、[CM-497](https://college.berklee.edu/courses/cm-497)、[CM-498](https://college.berklee.edu/courses/cm-498) 以及 [CM-490](https://college.berklee.edu/courses/cm-490) 的导师指导、研讨、实演和作品评估不能自动代劳。资料访问合规、本人独立创作、修改前后总谱及排练或录音记录，可以分别作为证据；没有真实记录就不算。

这份对照不输出学位覆盖比例或学分等价，亦不自动改变现有学院图谱的专业验收卡。

M274 增补：CM-312 的过程写作已有一项[原创渐进移相短练习](phase-walk-studio.md)，只补此局部。频谱、图形谱、真人试排等仍开放。

M275 增补：CM-312 另有[理想分音配写](spectral-voicing-studio.md)的局部练习。它不替代真实乐器声谱分析、开放式频谱作品、同伴试读或图形谱。

M277 增补：CM-311 有一个限于两小节的[原创双调写作短练习](dual-tonic-studio.md)，可独听两层或在同一时钟合听。非功能和声长段、自由无调性及真人听觉验收仍开放。

M278 增补：CM-311 的[原创和弦平移短练习](harmony-planing-studio.md)将同一上声部写成等半音和等音阶级数两版，并要求指出真正不同的站和声部。该练习不替代非功能和声长段、自由无调性或教师评阅。

M279 增补：MLAN-311 有一个[公版原谱句末证据关卡](historical-phrase-observatory.md)，分别用贝多芬、肖邦真实谱例核对实际音位、和声类别和局部证据；真实演奏、全曲宏观论证、社会文化解释和小组报告仍开放。

M280 增补：CM-441 有一项[固定 16 小节的编号总分谱练习](orchestra-score-foundry.md)。有限规则核对真实移调和静默提示，导出总谱及独立分谱。真人乐团试读、全曲配器、谱页翻阅和正式出版仍单独验收。

图形谱另有[中庭交接台](arcade-graphic-score.md)小型原创例：同一图例写出可听且不同的两版，通过新读向及实际静默检查。仅增加图形谱的局部操作，不替代独立作品或教师验收，不改 CM‑312 全课状态。

CM‑312 的完整作品／试排待办可在研习翼先打开[作曲工坊长廊](../composition-practice-arcade.html)，到中庭再主动打开图形谱交接台。这个入口对应已有的两份不同实现，不会自动进入、发声或更改进度。不增设注册教室或学校认可。

M420 增补：CM-311 的[共同音桥](m420-common-tone-bridge.md)允许用多解配置编写三座和弦之间的两次连接，把共享音高、跨八度的音高类和重起区别开来；它仍不是非功能和声长段或学校的作品验收。
