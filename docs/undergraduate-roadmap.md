# Overtone 本科音乐课程与 3D 教学验收台账

基线：`dee8b9b068e5a088f794c72e9934a294709816d1`。核查对象是现有游戏内容与评分代码，不是院校认可、学位等价或教学效果试验。下列关卡与指标是研发验收目标，除有明确基线证据外均未实现、未测。2026-12-18 核对院校公开资料。

## 1. 边界与对照

“全部本科音乐知识点”没有一个跨国统一清单。产品范围采用**三校可追溯的音乐共同能力 + 文档化的专业分支**；“共同核心”指游戏共修路线，不声称三校都把每一项列为通修。各校/专业/入学年具体要求另外映射，不能以查看过的院校数量、已写活动数量或完成星数冒充比较覆盖率。通识、体育、第二语言等真实学位要求列为外部，不声称以游戏取代。

| 官方依据 | 映射到游戏的内容 | 不从该资料推断的事项 |
| --- | --- | --- |
| [Juilliard · Classroom Departments](https://www.juilliard.edu/music/classroom-departments)、[本科 BM 作曲](https://www.juilliard.edu/arm/music/college/composition/bachelor-music)、[器乐](https://www.juilliard.edu/music/instruments)、[作曲](https://www.juilliard.edu/music/composition)、[声乐](https://www.juilliard.edu/music/vocal-arts) | 听觉训练、理论与分析、音乐史、键盘；应用训练、导师课、排练和公开呈现作为专业能力评价背景 | 不以院校介绍反推每学期学分，也不把研究生 Historical Performance 当本科共修 |
| [Berklee · Core Music Curriculum](https://college.berklee.edu/academics/undergraduate/core-music-curriculum)、[Ear Training](https://college.berklee.edu/academics/undergraduate/core-music-curriculum/ear-training-core)、[Conducting](https://college.berklee.edu/academics/undergraduate/core-music-curriculum/conducting-core)、[本科专业](https://college.berklee.edu/academics/undergraduate/majors-berklee-college-music) | 听唱写、视读与即兴、当代和声、调性和声与对位、编曲、指挥、音乐技术、表演实践；另建专业分支 | BM 和部分 BA 口径不同；音乐教育、治疗等指挥要求存在专业差异 |
| [东京艺术大学 · 2026 音乐学部履修便览](https://www.geidai.ac.jp/wp-content/uploads/2026/03/cur_b2026.pdf)、[课程方针](https://www.geidai.ac.jp/english/music/m_curriculum_policy)、[学部专业](https://www.geidai.ac.jp/english/music/m_outline) | 专业实技/项目/研究，读谱、视唱练耳与和声基础；覆盖作曲、声乐、器乐、古乐、指挥、邦乐、乐理及音乐环境创造成果模型 | 同一届各科仍不同；合法素材不等于具有文化代表性，课程发布须由专业人士复核 |
| 东京艺术大学 [乐理本科](https://musicology.geidai.ac.jp/wp/about/undergraduate/)、[邦乐](https://www.geidai.ac.jp/english/music/traditional-japanese-music)、[作曲](https://www.geidai.ac.jp/english/music/composition)、[音乐环境创造](https://www.geidai.ac.jp/english/music/musical-creativity-and-the-environment) | 区分西洋、日本、东方音乐史，美学、理论和民族音乐学；分传统谱式、乐器与流派；支持实作、研究与创作项目 | 单个律动或录音不是一种文化的代表；论文与实技不能用答题正确率替代 |

## 2. 实际覆盖与证据状态

- `D`：仅示范或探索；`P`：现有可练习活动或固定情境可评分，不能证明在新材料上掌握；`G`：该成果在当前版没有完整可玩并可评估的流程；`V`：真实 3D 操作承载目标，测试了未见任务并通过内容、可用性、技术评审；`H`：游戏能准备/记录，但应由真人评审或临床/教学现场验证。一个领域可以同时是 P/G/H。基线不记任何 V。
- `src/campaign-model.js` 编列 **11 个**战役阶段（含 finale）；`README.md` 有 **7 个**实验室。代码中 `GRADUATE_TRACKS` 还有 **13 个方向、55 个任务**：28 个选项填槽、10 个旋钮、6 个格阵、4 个听辨、3 个击拍、2 个写作、2 个音级盘。页面路由、可评分状态与用户学习成效是三件事。
- 已有优点：`src/graduate-model.js` 和 `src/graduate-audio.js` 把任务判定、音频排程与界面分开；`src/finale.js` 及 `src/score-*` 有可编辑的写作终章和乐谱/音频导出；应用内有持久化。现有单元测试可确认规则行为，不含真人试听、课程等级认定或 3D 质量认证。
- `src/graduate-panels.js` 主要生成 HTML/SVG/输入控件，`src/library.js` 是平面谱面与试听。背景图或控件套入立体房间不是 3D 教学。只有空间、距离、时序、操作或角色反馈本身帮助理解、练习或检验目标时，才记为 3D。
- **评分泄漏：**`src/graduate-courses.js` 的 `interpretation` 以 A/B 的速度轮廓作为差别；`src/graduate-audio.js` 把对应起音作为 `recording.events`，`src/graduate.js` 逐事件点亮 `data-grad-earlight`。声音关掉也可以观察其轮廓。练习可保留光效；纯听辨评估只显示恒定、与答案无关的播放状态，答后再展示对比，不按视觉替代路线发放听辨掌握标记。

### 2.1 共同能力

| ID / 目标 | 代码证据与缺口 | 3D 教学操作 | 可计量的迁移证据（建议验收） |
| --- | --- | --- | --- |
| C01 节拍、细分、单/复拍、切分、复节奏、不等分拍与速度 | P：`rhythm.js` 与 `music.js` 四课；`time`、`world` 可练部分型；G：陌生速度、重分组、呼吸和长时稳定性 | 两组乐手与共用周期；切换领奏、重排强拍、撤去辅助灯，进入指挥台 | 两个未见速度；3:2 两声部各自均匀且同周期回合；两种未见组合辨别 7/8 分组，记录漏拍、额外拍与毫秒误差 |
| C02 视唱、内听、旋律/和声/节奏听写、声部聚焦 | P：`ear.js`、`ear:contour/dictation/inner-voice` 有辨认、给定选项；G：真正听写、实时演唱、多声部、不同调/音色长段 | 在排练室改变听音位置，隔离又回到全奏；用谱架自主输入/唱出结果；分开训练与无视觉线索评估 | 新调/新音色提交音高时值序列，按分句评分；双声听写分别比对；歌唱记录仅本地自测或由教师判定 |
| C03 读谱、视奏、功能键盘、移调与伴奏 | P：`library.js` 的读谱、`melodic.js` 键盘、`ensemble:transposing` 及谱面编辑；G：双手连续视奏、伴奏和实时谱读 | 3D 键盘与谱架，照谱指挥或伴奏；用仿真键盘/MIDI，空间位置对应键距与音域 | 未见谱例读奏，音高/时值分别统计；MIDI 模式、键盘影子练习、教师真实演奏分列，不相互认证 |
| C04 调性/爵士和声、声部进行、对位 | P：三/七和弦、转位、功能、副属、导向音、三全音替代、延留、二种对位；G：四部写作、完整种对位、色彩和声、转调与较长片段 | 让四个声部的路径具备可听音高与力度，交换内声、听出错误、重连节奏；用同声组演奏替代解 | 未见低音或旋律，可有多个合格解；规则与创作选择分开评分，和声功能须能听辨/解释 |
| C05 曲式、分析、诠释、历史与文献 | P：`library.js`、`history` 的三部、回旋、奏鸣、模仿、速度与史料案例；G：历史纵深、真实曲目、论证与多文化并置 | 多房间追踪主题回归与大结构；在音乐档案馆对照授权录音/版本/手稿并定位时间点、标记反证 | 未听过乐曲中标注段落、主题与证据；自动匹配结构窗口，风格解释与史料质量由量规评审 |
| C06 编曲、配器、乐器法、排练与独奏/合奏 | P：`workshops.js`、`ensemble` 与击拍任务可调范围、呼吸与平衡；G/H：全谱、持续手势、演奏、配合真人修订 | 舞台移动乐手改变可听平衡，安排入场/手势/座次、听返、重写分谱；与虚拟乐手先助练 | 新小编制的谱面、错位修正与导向清晰度；真人彩排验证实操，不把按钮击拍当指挥技法 |
| C07 即兴、作曲、记谱、作品集与终章 | P：动机、和弦、二声部终章、集合/序列、固定问答；G/H：自由即兴、发展/长曲式、作品互评与真实演出 | 在合作舞台回答伴奏，手工配节奏和声，走入模拟对奏；作品可导出并净化元数据 | 若干未见和声背景录制/演奏；检验记谱、截止与可演性，叙事表达、结构与原创性要老师或同行评分 |
| C08 音乐技术、声学、听觉与制作 | P：`physics.js`、`studio.js`、`audio`、`media` 支持波形、声学与混音样例；G：录音实操、DAW 工作流、空间与响度验证 | 音频控制间移动麦克风，调整距离、反射/遮挡、相位与声源；导入合法素材并监测信号 | 新环境下完成录音混音交付并报告失真、相位、响度与无障碍检查；不认定设备或专业认证 |
| C09 世界音乐、文化脉络、研究／伦理、听力安全 | P：`world` 的 son clave、tintal、aksak、田野及 `research`；G/H：一手谱式、乐器与文化语境系统学习，访谈及版权/录音授权流程 | 在标注来源的节奏排练与音像档案里组建不同角色的节奏，关联地域、乐器、作品、表演场合、历史证据 | 区分不同传统的形式、术语与来源；作者/录音/许可可追溯；由掌握该传统的专家参与批准 |

### 2.2 专业分支（不与共同核心混算）

| 专业簇 | 当前证据与未覆盖 | 可检验的 3D 成果与人工验收 |
| --- | --- | --- |
| S01 键盘、弦/管/打击、室内乐及爵士/当代演奏 | P：合成键盘、乐团编配、短句即兴；G/H：各乐器技法、伴奏真实响应、合奏身段、舞台演出 | 身份明确的虚拟乐手、选座监听、指法/视奏辅助与模拟试演；真实音色、动作、排练与独奏由教师核验 |
| S02 声乐、合唱、歌剧、舞台 | P：`stage:prosody/recitative/choral/upbeat`；G/H：歌唱发声、语音、身体表演与多语曲目 | 将角色走位、文本重音、呼吸和指挥提示放在同一场中；提交新曲目演唱与副本，人工评语；不作声带健康诊断 |
| S03 作曲、指挥、编曲／配器、古乐 | P：`tonality/composition/ensemble/history` 及终章；G/H：大编制与古乐风格、乐谱排订、跟拍手势与现场修订 | 制作不同时代的可演版本，观察虚拟乐团不同解释；作品演出、指挥全谱、历史材料与风格由教师/同行评审 |
| S04 邦乐与世界音乐实践 | P：数种世界节奏和田野判断题；G/H：三味线、箏、尺八、能乐/雅乐及流派手法；世界音乐不能用一个代表关覆盖 | 经许可的示范、曲谱/声部、演奏时序与舞台关系训练；纵向曲目档案、真实教师纠正，不替传承者评定 |
| S05 乐理、音乐学、美学与民族音乐学 | P：`history/world/research` 启发案例；G/H：期刊与一手材料验证、长文论证、研究设计、答辩、同意 | 证据档案中标版本、可信度与缺失材料；提交带引用的可复现项目，由导师评审研究问题、方法与伦理 |
| S06 音乐制作、媒体配乐、创意与环境 | P：`studio/audio/media` 的混音、声学、画面击点、横纵配乐；G：交互式运行时场景、实录/音频中间件、完整制片工作流 | 同一声景随空间与事件变化，做可适配配乐、流媒体及字幕，测试不同运行路径；来源授权和真实商业交付另验 |
| S07 音乐教育、社区实践、治疗导论 | P：`education` 的教学、反馈、无障碍、边界判断；G/H：教学实习、个体适配、临床督导 | 模拟课堂与多种学习者开展示范/再教学；按课堂量规评审并区分自助教育，不给诊断、治疗或资格建议 |
| S08 音乐产业、策展、项目交付与权利 | P：`business` 的预算、权利、分成和交付；G/H：真实合同、收益、伦理、地区法规及组织合作 | 经营一场多约束演出或虚拟唱片项目，说明权利链、预算、交付和失败情境；真实法律或商业判断另审核 |

专项外审补页：[东京艺术大学 2026 声乐课程 M198 历史断面与 M338 软件证据](geidai-voice-m338-evidence.md)。实际注册和可复跑证据不等于校方指定作业或真人演唱验收。

Berklee Boston 另有 [2026F 当代写作与制作专业对照](berklee-cwp-2026f.md)，以当届专业要求为边界，另列局部玩法证据、区别选修与必修，不把图谱标签计为课程或学分。

## 3. 按 ID 可复查的基线清单

以下活动是现有资产，不逐条计作“本科级已覆盖”。代码以 `src/music.js`、`src/ui.js`、`src/campaign-model.js`、`src/graduate-courses.js` 为准。

- 实验室：Rhythm Lab、Pitch & Melody、Harmony、Sound Physics、Ear Training、Musicianship、Studio。
- 战役：`beat`、`reading`、`motif`、`octave`、`intervals`、`voicing`、`mix`、`counterpoint`、`orchestration`、`form`、`finale`。
- 高阶任务：`ear`：contour, dictation, improv, inner-voice；`time`：three-two, swing, conduct-seven, conduct-six；`tonality`：secondary, guide-tones, tritone, suspension, two-to-one；`composition`：set-transpose, set-invert, vectors, row, serial-matrix；`ensemble`：transposing, voicing, articulation, solo-balance；`history`：sonata, imitation, sources, interpretation；`world`：clave-three-two, tintal, aksak, fieldwork；`audio`：tuning, eq, compress, delay, phase；`media`：picture-hit, vertical-layers, horizontal, dialogue-space；`research`：masking, experiment, interpret-data, argument；`education`：teach-meter, feedback, access, boundaries；`business`：budget, rights, splits, delivery；`stage`：prosody, recitative, choral, upbeat。

## 4. 首个实玩切片：合奏排练厅

3:2（**同一周期内两个均匀分层**）和 7/8（**不等组拍的组织**）是不同概念。不要把 3:2 复节奏、对半切分、3–2 son clave 和 7/8 的 2+2+3 叫成同一件事。

| 阶段 | 玩家在场景内做什么 | 评估与反馈 |
| --- | --- | --- |
| A 示范 | 两个有名称和独立音色的乐手共用 6 脉冲空间。镜头停驻或切至一侧，独听三等分，再独听二等分，最后合聆；可低动态可视化 | 第 0 格对齐；三组行进间隔为 2 格（0,2,4），二组为 3 格（0,3）。口头/文字解释重合起点与循环长度 |
| B 3:2 实战 | 从其中一组切至另一组，补齐点位后试听对奏；在练习中允许立即回听错误 | 提交两个独立模式。以位置集合、分层均匀性和共同周期验证；错误反馈指明少/多、哪层和原因，不只扣分 |
| C 7/8 练习 | 指挥台先听一小节预备拍，再以 2+2+3 给乐手发入拍；练习可显示组界与当前拍，减少动态效果时以固定高对比状态替代 | 每小节相对八分音符的目标索引 0、2、4，两个小节六个入拍；签名误差、漏拍、多击。原规则容差 155 ms，5/6 且最多一次多击即通过，是现有练习，不等于迁移门槛 |
| D 迁移 | 至少重新听到不同速度的 3:2 双层，以及一个未见 7/8 分组（2+3+2 或 3+2+2）；视觉不标出应击时刻，预备小节/音色换例；指挥手势可另作为高级目标 | 7/8 对应目标索引分别 0、2、5 或 0、3、5；先判分组再打拍，按输入方式记录。建议每轮命中至少 5/6 且最多一额外击，平均绝对误差 85 ms 作为进阶目标；窗口应考虑脉冲比例和设备延迟，实际阈值经真实玩家标定后再定。3:2 用新的速度、音色、无编号空间或反转角色单独验证概念 |
| E 回放 | 明确给出预期与实测时间、两声部独奏/合奏、哪处提前或滞后以及听得见的差别；可记录一个下次练习目标 | 本地保存所选版本、练习或评估、参数和评分结果。练习辅助模式不覆写迁移分；旧存档既有星数不被新标准倒算清除 |

将界面、参数、计分与变体分别测试；评估落地前的检查：

1. **规则**：各变体从同一真值生成音频与事件；视觉显示跟随音频时钟，掉帧不改输入得分；一次击打不获得两分；检查停止、重启、路由变化、失焦和音源挂起。减帧、蓝牙延迟或音频上下文未授权时，不把静音或漂移直接判定为学生不合格。用生成的时间序列与有延迟夹具验证边界。
2. **公平**：击拍评分不能靠视觉跟灯刷分。若学习目标是纯听觉，替代模式考察等价但不同的节奏理解成果，分别标注；不能宣称静音路线验证听辨。键盘、触屏、可见焦点、文字及人可辨的双层提示不得依赖颜色；可跳过动态特效，声音和动效各自独立。
3. **性能**：Mac Safari 与 Chromium 各实测一遍；手机需实机或标注仿真。启动、音画同步、载入失败、WebGL 不可用、重复进出和存档迁移有验收记录。连续 3 轮录制帧时分布、较差帧及启动时间；在指定设备上以桌面 60 fps／移动 30 fps 作初始设计目标，未跑实际设备不报达标。显式记录音频调度与输入设备延迟。
4. **质量**：同一角色、美术材质、灯光、配色、反馈与混音必须一致，且在小屏上有效。通过无提示换例与独立复核证明能玩、能教，再扩大内容规模。“3A”是资源、美术、性能、可访问性和玩家验证的综合目标，不能由单个页面或 FPS 数量证明。
5. **教学有效性**：发布前用不同能力及输入条件做真实试听与操作；为初学者与学习者分别记录先验、第一次和新变体成绩、访谈与错误类型，样本不足不报告学习提升。学生数据默认本地保存，录音/上传须另行征得同意。

## 5. 扩展方式

- 首先稳定 C01 首个切片、改正 ABX 评分泄漏与盘点可访问性。其次复用 3D 舞台/多轨时钟至 C02、C03、C04，优先扩展客观可检验的听写、视奏和自由声部。随后做 C05 历史档案、C06 排练、C07 作品集、C08 声学制作、C09 跨文化，最后用分支内容与专业导师审核扩张。
- 为每个原子能力保持 `competencyId`、`scope/core-or-track`、`prerequisites`、`source/course/cohort`、`activityId`、`spatialMechanic`、`rubricVersion`、`practiceVariants`、`heldOutVariants`、`fallbackAssessment`、`evidence`、`reviewStatus`。关联原关卡路由可复核，不将同一能力的重复关卡重复计数。
- 逐专业逐院校建立分母：先冻结课程版本和原子能力列表，标注纳入/不适用/真人实作，之后报告 `有 3D 活动数 / 纳入的可游戏化成果数`、`通过迁移验收数 / 纳入的可游戏化成果数`、`真人导师已核实数`，和未知/未审核项分开。当前未冻结分母，**本科完整覆盖率未知**。
