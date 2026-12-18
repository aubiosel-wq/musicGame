# Overtone 共修原子成果台账

**范围 ID：`OVT-CORE-2026.12-v1` · 版本 1.0.0 · 2026-12-18 冻结。**

这是供本项目排期、设计和核验的 **72 个可游戏化音乐共修成果**，不是任一院校的整套学位，不是三校的必修交集、课程并集或学分对照。它细化[早期路线图](undergraduate-roadmap.md)的 C01–C09：该路线图描述的是早期未冻结基线；本台账仅为本文的版本冻结分母，不反向修改历史口径。未覆盖的长线课程和真人能力不能用这里的数替代。

## 怎样读数字

- **58 / 72** 的意思仅是：此版本中 58 个不重复的产品成果有注册 3D 路由、明确软件判分、独立变体和匹配的单测、浏览器夹具。不是本科课程完成率，不是用户通过率，也不证明真人学习、跨院校可迁移、实体设备或 3A 品质。
- 其余为 **13 可练习、1 仅示范、0 未实现**；**0** 配有符合此台账要求的真人、实体设备或专家验收。浏览器里的合成音、注入按键、测试判分及人工浏览界面都不是实体实践。对本科全域、学习提升与外部实技不计算百分比。
- C01.02 曾因缺少完整浏览器迁移证据只记练习；M49 核对实际音频、旧分组错误和新的三组强拍后补入。C02.04/C02.05 的注册双声部夹具分别核对低线和两线起音。
- 同一个关卡可支持不同的原子操作。只有规则真的独立检查时才分列，例如视奏音高顺序和相对起音；同一动作在多个房间出现、同一动作换乐器或同类重复练习不自动增加分母。单簧管与圆号分别列入，因为它们要求不同的移调关系、独立声部和实际声音核查。
- 台账冻结的是成果 ID 与口径，不把证据文件存在误当作每次执行。单测校验引用完整性；变更后应复跑受影响的独立夹具，重新人工确认该 probe 对应实际操作而不是只打开页面。全部外部验收需要独立原始证据及其边界。
- [机读台账](core-outcomes.json)逐项给出推断来源、原子目标、拟用/已用玩法、分层状态，以及适用时精确命名的规则测试和浏览器探针。旧 `index.html#...` 项标为既有平面研修；已注册 3D 路由同样可能只算练习。

```sh
node --test test/core-outcomes.test.js
node qa/core-outcomes.cjs --scope OVT-CORE-2026.12-v1
```

CLI 只接受以上范围 ID，输出该范围的分子、分母与名称，不换算百分比或其他院校、专业范围。状态顺序：**未实现 → 示范 → 练习 → 软件已测 → 实体或专家已核**。新增或改写成果定义时保留旧版，另冻结新范围；在同一分母内补测则更新证据和状态，不修改 ID。

## 来源与年份

官方页面核查参考日为 2026-12-18。东京艺大 2026 履修便览的入学年是文档明示；其他网页未公布固定适用届别时，记录的是核查日期而非入学年。课程领域来自院校，本文原子化的目标、量规和 3D 操作都是**项目推导**，不归属院校原文。Berklee 口径以 BM 核心为参照；专业例外、BA 差别、东京艺大各科条件及 Juilliard 主项训练另列。具名音源/舞谱是活动出处，不是院校规定或文化代表性证明。

| 代号 | 原始出处 | 版本 |
| --- | --- | --- |

| `J-ET` | [The Juilliard School · Classroom Departments / Ear Training](https://www.juilliard.edu/music/classroom-departments) | 核查 2026-12-18；未指定入学届别 |
| `J-KB` | [The Juilliard School · Classroom Departments / Secondary Piano and Keyboard Skills](https://www.juilliard.edu/music/classroom-departments) | 核查 2026-12-18；未指定入学届别 |
| `J-TH` | [The Juilliard School · Classroom Departments / Music Theory and Analysis](https://www.juilliard.edu/music/classroom-departments) | 核查 2026-12-18；未指定入学届别 |
| `J-HI` | [The Juilliard School · Classroom Departments / Music History, MHMUS 111, 211, 311](https://www.juilliard.edu/music/classroom-departments) | 核查 2026-12-18；未指定入学届别 |
| `J-BM` | [The Juilliard School · College / Composition / Bachelor of Music](https://www.juilliard.edu/arm/music/college/composition/bachelor-music) | 核查 2026-12-18；未指定入学届别 |
| `B-ET` | [Berklee College of Music · Ear Training Core / BM and Professional Diploma](https://college.berklee.edu/academics/undergraduate/core-music-curriculum/ear-training-core) | 核查 2026-12-18；未指定入学届别 |
| `B-CO` | [Berklee College of Music · Conducting Core / COND-211 or COND-216; major-specific exceptions](https://college.berklee.edu/academics/undergraduate/core-music-curriculum/conducting-core) | 核查 2026-12-18；未指定入学届别 |
| `B-PE` | [Berklee College of Music · Performance Core](https://college.berklee.edu/academics/undergraduate/core-music-curriculum/performance-core) | 核查 2026-12-18；未指定入学届别 |
| `B-AR` | [Berklee College of Music · Arranging Core](https://college.berklee.edu/academics/undergraduate/core-music-curriculum/arranging-core) | 核查 2026-12-18；未指定入学届别 |
| `B-HA` | [Berklee College of Music · Harmony Core](https://college.berklee.edu/academics/academic-divisions/professional-writing-and-music-technology-division/harmony-and-jazz-composition/harmony-core) | 核查 2026-12-18；未指定入学届别 |
| `B-TH` | [Berklee College of Music · Tonal Harmony and Counterpoint Core / incl. CM-211](https://college.berklee.edu/academics/undergraduate/core-music-curriculum/tonal-harmony-and-counterpoint-core) | 核查 2026-12-18；未指定入学届别 |
| `B-TEC` | [Berklee College of Music · Music Technology Core / MTEC-111](https://college.berklee.edu/academics/undergraduate/core-music-curriculum/music-technology-core) | 核查 2026-12-18；未指定入学届别 |
| `G-SOL` | [Tokyo University of the Arts · 2026 音楽学部履修便覧 §4-4 ソルフェージュ（印刷 p.8）](https://www.geidai.ac.jp/wp-content/uploads/2026/03/cur_b2026.pdf) | 2026 入学 |
| `G-HAR` | [Tokyo University of the Arts · 2026 音楽学部履修便覧 §4-5 和声（印刷 p.9）](https://www.geidai.ac.jp/wp-content/uploads/2026/03/cur_b2026.pdf) | 2026 入学 |
| `G-ENS` | [Tokyo University of the Arts · 2026 音楽学部履修便覧 §4-1–4-3 管弦楽、吹奏楽、室内楽（印刷 pp.6–7）](https://www.geidai.ac.jp/wp-content/uploads/2026/03/cur_b2026.pdf) | 2026 入学 |
| `G-HLT` | [Tokyo University of the Arts · 2026 音楽学部履修便覧 §5-3 保健体育（印刷 p.16）；听力安全为产品推导](https://www.geidai.ac.jp/wp-content/uploads/2026/03/cur_b2026.pdf) | 2026 入学 |
| `G-MUS` | [Tokyo University of the Arts · 楽理科 / 学部の紹介・履修概要](https://musicology.geidai.ac.jp/wp/about/undergraduate/) | 核查 2026-12-18；未指定入学届别 |
| `G-POL` | [Tokyo University of the Arts · Faculty of Music / Curriculum Policy; program-specific creative and environmental work](https://www.geidai.ac.jp/english/music/m_curriculum_policy) | 核查 2026-12-18；未指定入学届别 |
| `X-SON` | [Smithsonian Folkways · Son teaching guide / song and pattern source (not a college requirement)](https://folkways-media.si.edu/docs/folkways/lessons/SFLN069_teacher_guide.pdf#page=14) | 核查 2026-12-18；未指定入学届别 |
| `X-RAC` | [Dimîtăr Dojčinov / Jaap Leegwater · Răcenica na Horo dance chart, named pattern source (not a college requirement)](https://socalfolkdance.org/dances/R/Rucenica_na_Horo_C_Bulgarian.pdf#page=1) | 核查 2026-12-18；未指定入学届别 |

## 九个域的独立成果

### C01 · 节拍、细分与复节奏

| ID | 操作目标 | 本版状态 / 入口 | 边界 |
| --- | --- | --- | --- |
| `C01.01` | 在同一周期分别击出 3:2 的两个等间距声部。 | 软件已测；[3D · concert-hall](../concert-hall.html) | 评分分别核对 A/B、重复和同步会合；不评演奏姿势。 |
| `C01.02` | 听过预备小节后，在新的 7/8 分组强位入拍。 | 软件已测；[排练厅](../concert-hall.html) | 在新的 7/8 分组和速度上测试足量命中；使用同速的旧分组会失败。不是人体或设备时钟测试。 |
| `C01.03` | 把指定拍组写成等时的四拍循环。 | 练习；[既有平面 · #rhythm](../index.html#rhythm) | 既有节奏工作台练拍点；未取得独立转移验收。 |
| `C01.04` | 在一小节 6/8 中点出两个附点四分音符级的主拍。 | 练习；[既有平面 · #graduate/time/conduct-six](../index.html#graduate/time/conduct-six) | 原研修关固定入拍，未列作新版 3D 迁移。 |
| `C01.05` | 在保持基本拍的前提下重建给定切分起音。 | 练习；[3D · meter-engine](../meter-engine.html) | 盲听可标出给定材料的真实切分，但不是从空白重建起音。 |
| `C01.06` | 按所给速度写出近似 2:1 的 swing 八分起音，而不改变小节总长。 | 练习；[既有平面 · #graduate/time/swing](../index.html#graduate/time/swing) | 固定节奏格；真实风格随速度和表演变化。 |
| `C01.07` | 在给定的 5/8 替换分组切换后维持主拍入拍。 | 软件已测；[五拍闸桥](../meter-lock.html) | 在分组切换后按新主拍持续入拍；重复、漏打、额外及提前击打独立拒绝，非设备延迟认证。 |
| `C01.08` | 随连续速度变化保持长句入口关系。 | 软件已测；[3D · tempo-trajectory](../tempo-trajectory.html) | 新速度走势的多乐句入口分别判分；真实合成音频和注入时间戳，不是实体时延或真人演奏验收。 |

### C02 · 听觉、听写与内听任务

| ID | 操作目标 | 本版状态 / 入口 | 边界 |
| --- | --- | --- | --- |
| `C02.01` | 听后独立写出未显示的单声部音高序列。 | 软件已测；[3D · ear-observatory](../ear-observatory.html) | 同一评估有分别报告的音高指标；非听唱录音。 |
| `C02.02` | 听后为指定单声部写出音符时值。 | 软件已测；[3D · ear-observatory](../ear-observatory.html) | 独立时值错误与错音分列。 |
| `C02.03` | 听后定位单声部各音的相对起音。 | 软件已测；[3D · ear-observatory](../ear-observatory.html) | 软件计分区分错起音；纯视觉不泄漏原序列。 |
| `C02.04` | 从双声部全奏中独立听写低声部音高。 | 软件已测；[3D · inner-voice-chamber](../inner-voice-chamber.html) | 单高线正确不能遮蔽低线错音；独立高低声部判分，不属于双手视奏。 |
| `C02.05` | 在两个独立时间轨听写双声部的起音。 | 软件已测；[3D · inner-voice-chamber](../inner-voice-chamber.html) | 新调和速度银行；显示高低声部各自起音证据。 |
| `C02.06` | 听辨不同起始音高下的旋律轮廓是否相同。 | 练习；[3D · timbre-theatre](../timbre-theatre.html) | 通过新起点追踪轮廓，关卡实际评分为载体识别，并非直接的轮廓同异判定。 |
| `C02.07` | 凭听觉识别三和弦的调式或品质。 | 练习；[既有平面 · #ear](../index.html#ear) | 既有和弦类别活动；缺本 scope 的独立双路径验收。 |
| `C02.08` | 在参考音后完成一段静默续听，再给出缺失音高。 | 软件已测；[无声续句排练廊](../inner-hearing-lab.html) | 核对静默后填写的三个音高与八度；不推断用户的内心听觉或演唱能力。 |

### C03 · 读谱、视奏与功能键盘

| ID | 操作目标 | 本版状态 / 入口 | 边界 |
| --- | --- | --- | --- |
| `C03.01` | 按陌生高低音谱表输入一段单声部的正确音高顺序。 | 软件已测；[3D · score-pavilion](../score-pavilion.html) | 独立音高计数；不等于双手钢琴技巧。 |
| `C03.02` | 按陌生谱例输入各起音的相对间隔。 | 软件已测；[3D · score-pavilion](../score-pavilion.html) | 相对节奏与音高分别回报；设备绝对时延未校验。 |
| `C03.03` | 将陌生 B♭ 单簧管写谱映射到正确实际音高。 | 软件已测；[3D · transposition-theatre](../transposition-theatre.html) | 笔记检查大二度差并可浏览器回放；不考吹奏。 |
| `C03.04` | 将陌生 F 圆号写谱映射到正确实际音高。 | 软件已测；[3D · transposition-theatre](../transposition-theatre.html) | 纯五度向下；不考真实音色与乐器技巧。 |
| `C03.05` | 按题意为移调分谱选择与当前调性相符的等音拼写。 | 软件已测；[分谱拼写工坊](../spelling-studio.html) | 选择符合题意的书写调号、音名字母和变化记号，实音等价不抵拼写错误。 |
| `C03.06` | 将给定和弦功能配成可用的键盘低音伴奏。 | 软件已测；[功能低音琴台](../functional-keyboard.html) | 为不变的旋律填写功能低音，验证指定转位、连接及音域；移调题有多个可行解。 |
| `C03.07` | 保持左手节奏时独立读奏右手未知节奏。 | 软件已测；[3D · two-hand-lab](../two-hand-lab.html) | 换谱与速度后分别核对两手起音和音高、左手稳拍与漏拍；浏览器键盘与双指测试不等于实体钢琴技法。 |
| `C03.08` | 从短总谱中定位指定乐器的下一次入口。 | 软件已测；[指挥入场观谱厅](../entrance-gallery.html) | 指出定位线后指定乐器的第一次新起音；连线延续、休止和其他乐器同拍起音均不计为答案。 |

### C04 · 和声、声部进行与对位

| ID | 操作目标 | 本版状态 / 入口 | 边界 |
| --- | --- | --- | --- |
| `C04.01` | 把给定属七和弦的导音上行半音解决。 | 软件已测；[3D · harmony-forge](../harmony-forge.html) | C/G 调分别作答，检查导音解析。 |
| `C04.02` | 把给定属七和弦的七音下行半音解决。 | 软件已测；[3D · harmony-forge](../harmony-forge.html) | 与导音错误独立检查，非所有语境的一般规定。 |
| `C04.03` | 在四声部终止中避免结构性平行五度。 | 软件已测；[3D · harmony-forge](../harmony-forge.html) | 相同目标和弦可出现合格和不合格两个版本。 |
| `C04.04` | 在二对一对位的弱位写出合规不协和经过音。 | 软件已测；[3D · counterpoint-gallery](../counterpoint-gallery.html) | 只考当前风格和弱位通过条件，不把对位规则通用化。 |
| `C04.05` | 在二对一对位的强位保持要求的协和。 | 软件已测；[3D · counterpoint-gallery](../counterpoint-gallery.html) | 强位反例与弱位通过独立。 |
| `C04.06` | 在给定调性短句选出一个副属的解决方向。 | 软件已测；[副属和弦实验台](../dominant-lab.html) | 选择目标并修正临时导音和七音方向，独立检查返回主调；不等于完整转调写作。 |
| `C04.07` | 在 ii–V–I 中让导向音以最小移动解决。 | 软件已测；[导向音室](../guide-tone-chamber.html) | 分别写两个导向音声部，在指定音域与声部角色下验证最小总移动；不是全部爵士配音的规则。 |
| `C04.08` | 在陌生低音背景中写出以枢纽和弦支持的新调。 | 练习；[3D · modulation-station](../modulation-station.html) | 已可选共同和弦并建立终止，但没有从给定低音独立写和声，不计入软件分子。 |

### C05 · 曲式、分析与史料

| ID | 操作目标 | 本版状态 / 入口 | 边界 |
| --- | --- | --- | --- |
| `C05.01` | 定位陌生短曲的正式段落边界。 | 软件已测；[3D · form-archive](../form-archive.html) | 原创新曲 ±半拍边界；不当作历史曲库。 |
| `C05.02` | 区分短曲中的主题重现与新主题。 | 软件已测；[3D · form-archive](../form-archive.html) | 准确认关系，不按标签字母打分。 |
| `C05.03` | 把一个可听证据正确绑定到其录音的时间窗。 | 软件已测；[3D · evidence-vault](../evidence-vault.html) | 原创模拟档案，识别时间寻址而非历实考据。 |
| `C05.04` | 为历史式主张区分独立旁证与后世重录。 | 软件已测；[3D · evidence-vault](../evidence-vault.html) | 对模拟材料检验来源规则，不评分历史解释质量。 |
| `C05.05` | 在模拟奏鸣片段里识别呈示或再现的材料功能。 | 软件已测；[3D · sonata-gallery](../sonata-gallery.html) | 换材料后分开计主题身份和调性；只适用于界定的一类大调奏鸣范式。 |
| `C05.06` | 为实际历史作品的一次特定版本差异指认可信材料。 | 软件已测；[版本证据扫描室](../version-scanner.html) | 比较具名原件的不同小节和记谱事实，提交作品、证本、位置及观察；不把差异归因于未证实的编辑。 |
| `C05.07` | 用可识别的音乐手段区分两段带明确时代标签的曲目。 | 软件已测；[作品技法观测厅](../technique-gallery.html) | 用作品中可听且有确切谱位的手段区别具名时代例段；猜时代、写对技法但位置错均不通过。 |
| `C05.08` | 比较同一旋律中两个有意改变的速度轮廓。 | 软件已测；[演绎时间工作室](../interpretation-studio.html) | 在音高、力度、包络和总长一致的条件下辨明局部速度差异；不为诠释偏好判分。 |

### C06 · 编曲、配器与模拟排练

| ID | 操作目标 | 本版状态 / 入口 | 边界 |
| --- | --- | --- | --- |
| `C06.01` | 为简化乐组选择本任务各乐器可奏的音区。 | 软件已测；[3D · orchestra-stage](../orchestra-stage.html) | 模拟范围与职责检查，真实技法不在本项。 |
| `C06.02` | 调配简化声部，使主奏超过明示声学模型的合成伴奏门槛。 | 软件已测；[3D · orchestra-stage](../orchestra-stage.html) | 录得实际 Web Audio 声像，模型平衡不等于实地混音。 |
| `C06.03` | 安排左右展开且不重占座位的虚拟乐团。 | 软件已测；[3D · orchestra-stage](../orchestra-stage.html) | 本关定义二维声场座位，不代表真实乐团定式。 |
| `C06.04` | 按限定的 4/4 手势图形连续走完各拍的方向次序。 | 软件已测；[3D · conducting-lab](../conducting-lab.html) | 触控路径和错误方向能区分；键盘替代不认证动作。 |
| `C06.05` | 在换入口的指挥模拟中给出正确放音时刻。 | 软件已测；[3D · conducting-lab](../conducting-lab.html) | 率领真人合奏所需手势表达另列，不等于该数字任务。 |
| `C06.06` | 在给定铜管短句指出可留气且不改变入口的分句位置。 | 练习；[既有平面 · #graduate/ensemble/articulation](../index.html#graduate/ensemble/articulation) | 固定选项，不测演奏呼吸。 |
| `C06.07` | 将给定短主题改编为不同小编制且保留主旋律。 | 软件已测；[改编接力工坊](../arrangement-atelier.html) | 改换小编制仍完整保留十四个主旋律事件的实音、起音与时值，支持多种合格声部交接和伴奏。 |
| `C06.08` | 在小型配器谱中定位一个与持弓、换气或延音冲突的位置。 | 软件已测；[演奏约束排练室](../breathing-score.html) | 在指定模型下找到首个冲突的半拍；修订另判，不把虚构阈值当真人演奏上限。 |

### C07 · 即兴、作曲与记谱

| ID | 操作目标 | 本版状态 / 入口 | 边界 |
| --- | --- | --- | --- |
| `C07.01` | 在短动机移调时保留其给定起音和时值。 | 软件已测；[3D · motif-studio](../motif-studio.html) | 节奏与音高错误独立判定。 |
| `C07.02` | 围绕指定音高轴反转短动机音程方向。 | 软件已测；[3D · motif-studio](../motif-studio.html) | 镜像验证为有限音域，不等于完整序列技巧。 |
| `C07.03` | 在新和声背景的短应答中完成所给导向音解决。 | 软件已测；[3D · improv-session](../improv-session.html) | 接纳不同应答；不评分即兴创意或真人实时能力。 |
| `C07.04` | 在短应答中让指定动机的入口与伴奏拍网对齐。 | 软件已测；[3D · improv-session](../improv-session.html) | 自动验证入口，不声称自然爵士时感。 |
| `C07.05` | 将原创短动机含休止与时值信息的事件保存为有效 MIDI。 | 软件已测；[3D · motif-studio](../motif-studio.html) | 检查时值不填平休止；不评专业谱面排版。 |
| `C07.06` | 在原动机之外写一个对比性 B 段，通过主题回归规则检查。 | 练习；[既有平面 · #studio/finale](../index.html#studio/finale) | 已有终章固定判分，不替代大曲式作品及审美审阅。 |
| `C07.07` | 对跨弱拍长音使用恰当连音与标准拍内记谱。 | 仅示范；[既有平面 · #studio/finale](../index.html#studio/finale) | 既有自动连结展示，不是玩家独立写谱评分。 |
| `C07.08` | 在更长发展段中按任务约束保留一处可追踪的动机变形。 | 软件已测；[动机展开工坊](../development-workbench.html) | 在六小节写作中保留可逐事件追踪的动机变形，分别核对位移、截取、扩大与收束。 |

### C08 · 技术、声学与数字制作

| ID | 操作目标 | 本版状态 / 入口 | 边界 |
| --- | --- | --- | --- |
| `C08.01` | 在理想固定端弦的指定模式中定位内部静止节点。 | 软件已测；[3D · acoustics-lab](../acoustics-lab.html) | 条件含指定模式及节点编号，不是随便静音。 |
| `C08.02` | 把固定端弦调整到题示谐波阶数。 | 软件已测；[3D · acoustics-lab](../acoustics-lab.html) | 实际生成弦模型倍频；不声称现实测器精度。 |
| `C08.03` | 在模拟房间用高通压低低频杂音而保留目标细节。 | 软件已测；[3D · mix-control-room](../mix-control-room.html) | 滤波器估算与数字音频采样均有夹具；非实录。 |
| `C08.04` | 在模拟房间选择让反射路径低于题定门槛的拾音布置。 | 软件已测；[3D · mix-control-room](../mix-control-room.html) | 多配置通过，设备检测与声学测量不在本项。 |
| `C08.05` | 在模拟场景把数字峰值留在工单所需的增益余量内。 | 软件已测；[3D · mix-control-room](../mix-control-room.html) | 数字峰值与 dB SPL 分开；不能校验物理安全响度。 |
| `C08.06` | 按题示阈值和比率调节理想压缩曲线。 | 练习；[既有平面 · #graduate/audio/compress](../index.html#graduate/audio/compress) | 既有旋钮例题，未做独立录音迁移。 |
| `C08.07` | 在游戏状态改变时保持小节同步并执行要求的淡变。 | 软件已测；[3D · adaptive-score](../adaptive-score.html) | 测共同 AudioContext 小节相位与合成淡变；不是中间件项目。 |
| `C08.08` | 从带有底噪及爆音的授权实录恢复到规定交付格式。 | 软件已测；[录音修复台](../restoration-bench.html) | 在授权的真实钢琴录音上修复教学注入的嗡声与爆音，按指定 PCM WAV 交付，独立核对杂音抑制与音乐保全。 |

### C09 · 世界音乐、研究、伦理与安全

| ID | 操作目标 | 本版状态 / 入口 | 边界 |
| --- | --- | --- | --- |
| `C09.01` | 按具名来源重建两小节 son clave 的节奏方向。 | 软件已测；[3D · rhythm-crossroads](../rhythm-crossroads.html) | 只对本来源与合成模式，不代表古巴音乐整体或现场实践。 |
| `C09.02` | 重建具名 Răčenica 舞谱中指定的 7/8 分组。 | 软件已测；[3D · rhythm-crossroads](../rhythm-crossroads.html) | 原舞谱分组和现代比较材料分列，非保加利亚体系全貌。 |
| `C09.03` | 为模拟田野录音选择与参与者同意相符的公开决定。 | 练习；[既有平面 · #graduate/world/fieldwork](../index.html#graduate/world/fieldwork) | 已有虚构案例，真实同意文字由训练有素的人核实。 |
| `C09.04` | 区分一份示例资料中的作品权利与具体录音权利。 | 练习；[既有平面 · #graduate/business/rights](../index.html#graduate/business/rights) | 只考概念，不提供地区法律结论或实际权利链。 |
| `C09.05` | 在具名传统的两项材料间为表演场合找到正确出处。 | 软件已测；[风笛档案转运厅](../piping-provenance.html) | 以四份具名馆藏记录匹配爱尔兰 uilleann 风笛录制场合与出处，区分演出日及网页发布日期。 |
| `C09.06` | 从两组模拟研究数据中选择只在证据范围内的论断。 | 练习；[既有平面 · #graduate/research/interpret-data](../index.html#graduate/research/interpret-data) | 原研修固定数据；研究方法与长文论证不在本项。 |
| `C09.07` | 区分数字峰值与实际声压，以免从数字刻度推断听力安全。 | 软件已测；[试音观测室](../soundcheck-observatory.html) | 独立区分数字满刻度峰值和指定测点的模拟声压记录，拒绝由前者推断听力安全；不测实际声压。 |
| `C09.08` | 给授权材料制作可复核的出处、演者与再使用许可记录。 | 软件已测；[音源权利交接库](../rights-archive.html) | 针对两份真实录音核对对象级来源、演者、录音许可与再使用动作，并导出可复核记录；不重托管音频或认定法律结论。 |

## 不计入此分母：专业与真人/外部证据

| 专业 | 跟踪边界 |
| --- | --- |
| `S01` · 键盘、器乐、室内乐及爵士演奏 | 真实演奏、乐器技法、合奏评审。移调与问答软件局部另归已定义核心项。 |
| `S02` · 声乐、合唱、歌剧与舞台 | vocal-stage 只模拟文本设置。演唱、语音、呼吸、形体需真人导师。 |
| `S03` · 作曲、指挥、配器及古乐 | conducting-lab 只测项目模型内的手势和时点；实际领奏、历史风格须独立核验。 |
| `S04` · 邦乐及跨文化实践 | 真实指法、流派传习、文化代表性及资料授权须专人核验。 |
| `S05` · 音乐学、史学、美学与民族音乐学 | evidence-vault 为虚构资料；学术研究、论证及答辩不以选择题替代。 |
| `S06` · 制作、交互配乐与环境 | adaptive-score 与 mix-control-room 仅含有限软件场景；中间件、实录和专业交付另验。 |
| `S07` · 音乐教育、社区与治疗导论 | teaching-studio 使用合成案例；实践、临床、师训认证另验。 |
| `S08` · 产业、策展、项目与权利 | 合约、关注义务、收益模型和真实版权审核按地区及专业另验。 |

- 真人歌唱、器乐动作、双手技术、现场中互听与指挥响应。
- 创意、风格、诠释、论文或排练决策的导师／同行评阅。
- 真实场所录音、物理声压、设备延迟、MIDI 硬件、实机性能与人类学习效果。
- 校方学分、通识、语言、学位或临床资格，及真实版权同意与合同。
