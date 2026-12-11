const library = {
  performance: ['Berklee · 当代表演与制作', 'https://valencia.berklee.edu/academics/programs/graduate/master-music-contemporary-performance-production-concentration'],
  conducting: ['Juilliard · 管弦乐指挥', 'https://www.juilliard.edu/arm/music/college/orchestral-conducting/master-music'],
  voice: ['Juilliard · 声乐表演与歌剧', 'https://www.juilliard.edu/music/vocal-arts'],
  theory: ['University of Puget Sound · Music Theory for the 21st-Century Classroom', 'https://musictheory.pugetsound.edu/mt21c/'],
  oxford: ['Oxford · 作曲、音乐学与表演', 'https://www.music.ox.ac.uk/postgraduate'],
  serial: ['Open Music Theory · 十二音基础', 'https://viva.pressbooks.pub/openmusictheory/chapter/basics-of-twelve-tone-theory/'],
  ethnography: ['UCLA · 民族音乐学', 'https://schoolofmusic.ucla.edu/academics/ethnomusicology/ma-phd/'],
  tala: ['Smithsonian Folkways · 北印度音乐', 'https://folkways-media.si.edu/docs/lesson_plans/FLP10104_Music_of_North_India.pdf'],
  audio: ['Berklee · 音乐制作、技术与创新', 'https://valencia.berklee.edu/academics/programs/graduate/master-music-music-production-technology-and-innovation'],
  screen: ['Berklee · 影视与游戏配乐', 'https://valencia.berklee.edu/academics/programs/graduate/master-music-scoring-film-television-and-video-games'],
  therapy: ['NYU · 音乐治疗研究生课程', 'https://steinhardt.nyu.edu/degree/ma-music-therapy'],
  perception: ['Georgia Tech · 音乐知觉与认知', 'https://gtcmt.gatech.edu/music-perception-and-cognition'],
  education: ['NYU · 音乐教育研究生课程', 'https://steinhardt.nyu.edu/programs/music-education'],
  business: ['Berklee · 全球娱乐与音乐产业', 'https://valencia.berklee.edu/academics/programs/graduate/master-arts-global-entertainment-and-music-business'],
};

const voice = (label, goal, sound, initial = [], fixed = false) => ({ label, goal, sound, initial, fixed });
const control = (label, min, max, step, start, unit = '') => ({ label, min, max, step, start, unit });
const slot = (label, goal, ...options) => ({ label, goal, options });
const caseData = (id, title, concept, brief, hint, takeaway, type, options) => ({
  id, title, concept, brief, hint, takeaway, type, ...options,
});
const grid = (id, title, concept, brief, hint, takeaway, groups, beat, voices) =>
  caseData(id, title, concept, brief, hint, takeaway, 'grid', { groups, beat, voices });
const arrange = (id, title, concept, brief, hint, takeaway, slots, settings = {}) =>
  caseData(id, title, concept, brief, hint, takeaway, 'arrange', { slots, ...settings });
const ears = (id, title, concept, brief, hint, takeaway, examples) =>
  caseData(id, title, concept, brief, hint, takeaway, 'ear', { examples });
const wheel = (id, title, concept, brief, hint, takeaway, source, goal, axis) =>
  caseData(id, title, concept, brief, hint, takeaway, 'wheel', { source, goal, axis });
const dial = (id, title, concept, brief, hint, takeaway, instrument, controls, goal) =>
  caseData(id, title, concept, brief, hint, takeaway, 'dial', { instrument, controls, goal });
const taps = (id, title, concept, brief, hint, takeaway, groups, beat, accents) =>
  caseData(id, title, concept, brief, hint, takeaway, 'tap', { groups, beat, accents });
const write = (id, title, concept, brief, hint, takeaway, exercise, given, scale, beat) =>
  caseData(id, title, concept, brief, hint, takeaway, 'write', { exercise, given, scale, beat });
const note = (label, ...notes) => ({ label, notes });
const phrase = (label, ...melody) => ({ label, melody });
const rhythmPhrase = (label, melody, pace) => ({ label, melody, pace });
const track = (id, title, icon, color, sources, missions) =>
  ({ id, title, icon, color, sources: sources.map((key) => library[key]), missions });

export const GRADUATE_TRACKS = [
  track('ear', '听辨与即兴', 'headphones', '#c8abff', ['performance', 'theory'], [
    ears('contour', '旋律指纹', '移调听辨 · 音程轮廓',
      '分别试听 A、B 和 X。X 换了起音，判断它保留哪条旋律的音程。',
      '先听上行、下行和重复，再听相邻两音走了多远。', '移调保留相邻音程及方向，绝对音高可以全部改变。', [
        { a: [60, 62, 65, 64], b: [60, 64, 65, 62], transpose: 5 },
        { a: [62, 65, 64, 60], b: [62, 64, 60, 59], transpose: 3 },
        { a: [67, 65, 62, 64], b: [67, 64, 65, 62], transpose: -5 },
        { a: [59, 61, 66, 64], b: [59, 64, 66, 61], transpose: 4 },
      ]),
    arrange('dictation', '把听见的旋律写回去', '听写 · 移动唱名',
      '试听四个音。首音 C 已给定，选出接下来的三个音，听整句验证。',
      '以首音为支点。这个动机先上行大三度，再回落全音。', '先抓住音程方向，再用调性参照确认落点。', [
        slot('第 2 音', 2, note('D', 62), note('E♭', 63), note('E', 64), note('G', 67)),
        slot('第 3 音', 0, note('D', 62), note('E♭', 63), note('F', 65), note('G', 67)),
        slot('第 4 音', 1, note('B', 59), note('C', 60), note('D', 62), note('E', 64)),
      ], { lead: [60], reference: [60, 64, 62, 60], beat: 0.42 }),
    arrange('improv', '两拍问答', '爵士即兴 · 动机发展',
      '在 Dm7–G7–Cmaj7 伴奏上作答。保留原节奏，G7 尾音落在三音，最后半音解决进主和弦。',
      'G7 的三音是 B。向上半音解决到 C。', '在换和弦时保留节奏能让短句连贯。B 到 C 让和声方向变得可听。', [
        slot('G7 应答', 2, rhythmPhrase('D–F–G · 同节奏', [62, 65, 67], [0, .24, .68]), phrase('D–F–B · 等分三连音', 62, 65, 71), rhythmPhrase('D–F–B · 同节奏', [62, 65, 71], [0, .24, .68])),
        slot('Cmaj7 落点', 1, note('B♭', 70), note('C', 72), note('D', 74)),
      ], { lead: [62, 64, 65], leadPace: [0, .24, .68], backing: [[50, 57, 60, 65], [43, 53, 59, 62], [48, 55, 59, 64]], beat: 1.04 }),
    ears('inner-voice', '从和弦里找中声部', '复调听辨 · 声部追踪',
      '听两种内声部行进。换过配器的 X 中，找出同一条中声部。',
      '忽略重复的高音和低音，把注意力放在它们之间。', '内声部决定声部连接的细节，换音色后依然可以顺着线条追踪。', [
        { a: [60, 62, 64], b: [64, 62, 60], pedal: [48, 72], color: 'sine' },
        { a: [60, 63, 62], b: [60, 62, 63], pedal: [48, 74], color: 'sine' },
        { a: [65, 62, 60], b: [65, 64, 60], pedal: [47, 72], color: 'sine' },
        { a: [62, 64, 65], b: [62, 65, 64], pedal: [48, 76], color: 'sine' },
      ]),
  ]),
  track('time', '节奏与指挥', 'rhythm', '#dcfc70', ['conducting', 'performance'], [
    grid('three-two', '两组鼓手，一个周期', '复节奏 · 最小公倍数',
      '底鼓把周期均分为两份。在上方加三次等距击打，让两个声部在循环起点相遇。',
      '把 6 个等长格均分为三份，每份是 2 格。', '用 6 个公用脉冲可以同时写出 3 等分与 2 等分。', [3, 3], .255, [
        voice('三等分', [0, 2, 4], 'rim'), voice('二等分', [0, 3], 'kick', [0, 3], true),
      ]),
    grid('swing', '给八分音符换重心', 'Swing · 三连音细分',
      '底行是拍点。每一拍只点亮第一格和第三格，比较长短交替的 Swing 与均分的直八。',
      '每拍的三个格子等长。拉长强位到弱位的间距。', '常见三连音近似为 2:1，真实演奏中的 Swing 比例会随速度和风格变化。', [3, 3, 3, 3], .184, [
        voice('Swing 镲片', [0, 2, 3, 5, 6, 8, 9, 11], 'hat', [0, 3, 6, 9]),
        voice('四拍脉冲', [0, 3, 6, 9], 'kick', [0, 3, 6, 9], true),
      ]),
    taps('conduct-seven', '指挥 7/8 入拍', '非对称拍号 · 2+2+3',
      '听一小节预备拍，接着在每组的第一格按下击拍键。两小节共六次击拍。',
      '用「一二 / 一二 / 一二三」数，两格、两格、三格循环。', '分组的重音让合奏听见 7/8 内部的方向，长组的最后一格无需额外打拍。', [2, 2, 3], .31, [0, 2, 4]),
    taps('conduct-six', '复拍子进场', '6/8 · 预备拍与入拍',
      '跟随一小节预备拍。下一小节起只打两个大拍，完成两小节。',
      '每小节六个八分音符，第一与第四个脉冲是大拍。', '在这个速度下，6/8 的拍感是两个附点四分音符，每拍再三等分。', [3, 3], .27, [0, 3]),
  ]),
  track('tonality', '和声与对位', 'harmony', '#fbb486', ['theory', 'oxford'], [
    arrange('secondary', '借来的属和弦', '副属和弦 · 终止',
      '把 C 大调里的短暂离调接回主音。低音 C 已给定，先用 V/V 再用 V7 和 I。',
      '把 G 当作短暂的目标。G 上方纯五度是 D，D7 的三音 F♯ 指向 G。', 'D7–G7–C 创建两级属功能，F♯–G 的半音让临时主音明确。', [
        slot('V/V', 1, note('Dm7', 50, 57, 60, 65), note('D7', 50, 57, 60, 66), note('Fmaj7', 53, 60, 64, 69)),
        slot('V7', 2, note('Gm7', 43, 53, 58, 62), note('E7', 52, 59, 62, 68), note('G7', 43, 53, 59, 62)),
        slot('I', 0, note('C', 48, 55, 60, 64), note('Am', 45, 52, 60, 64), note('F', 53, 57, 60, 65)),
      ], { lead: [48], beat: .74 }),
    arrange('guide-tones', '两条导向声部', 'ii–V–I · 三音与七音',
      '在 C 大调的 ii–V–I 中放置三音和七音。让 Dm7 的 C 降到 B，G7 的 F 降到 E。',
      '听音组里有没有两条紧邻的线，而不是只听低音。', '导向音用半音和共同音连接，能在省略根音时依然交代和声功能。', [
        slot('Dm7', 1, note('F / A', 65, 69), note('F / C', 65, 72), note('F / D', 65, 74)),
        slot('G7', 0, note('F / B', 65, 71), note('F / G', 65, 67), note('E / B', 64, 71)),
        slot('Cmaj7', 2, note('G / B', 67, 71), note('E / C', 64, 72), note('E / B', 64, 71)),
      ], { backing: [[50], [43], [48]], beat: .8 }),
    arrange('tritone', '换一条低音，保留张力', '三全音替代 · 半音低音线',
      '固定 G7 的核心音 B 和 F，选择替代根音，再把低音下行半音接入 C。',
      'G 的三全音对面是 D♭；D♭7 中的 C♭ 与 B 同音异名。', 'G7 和 D♭7 可以共享三全音。替代后 D♭–C 的低音线更紧凑。', [
        slot('替代根音', 2, note('A', 45), note('E♭', 51), note('D♭', 49)),
        slot('解决和弦', 1, note('D♭maj7', 49, 56, 60, 65), note('Cmaj7', 48, 55, 59, 64), note('Bmaj7', 47, 54, 58, 63)),
      ], { backing: [[59, 65], []], beat: .9 }),
    arrange('suspension', '把不协和留到强拍', '四种对位 · 4–3 延留',
      '低声部走 D–C–C。先以三度预备上声部，强拍保持同一音，再下行级进解决。',
      'C 上方的四度是 F。第一拍 D 上方的 F 是协和三度。', '4–3 延留从协和预备开始，保留到不协和强拍，再向下级进解决。', [
        slot('预备', 1, note('E', 64), note('F', 65), note('G', 67)),
        slot('强拍延留', 2, note('E', 64), note('G', 67), note('F', 65)),
        slot('解决', 0, note('E', 64), note('F', 65), note('G', 67)),
      ], { backing: [[50], [48], [48]], tie: true, beat: .64 }),
    write('two-to-one', '写出二对一对位', '二种对位 · 弱位经过音',
      '给固定低音写九个音。粗线标强位，要求协和并避免平行五度与八度。至少一个弱位用不协和经过音，最后级进到 C4。',
      'C4–B3–A3 可以跨过一个弱位。在 B3 前后各走一步且保持同方向；先听，再检查强位。',
      '二对一对位允许按规则使用弱位不协和。这个工作台按两条声部的实际音程与运动评分。',
      'species', [48, 48, 50, 50, 52, 52, 50, 50, 48], [55, 57, 59, 60, 62, 64, 65, 67], .39),
  ]),
  track('composition', '作曲与音高几何', 'circle', '#9ce4d2', ['oxford', 'theory', 'serial'], [
    wheel('set-transpose', '旋转三点音组', '音级集合 · T₅',
      '将参考集合中的每个音级顺时针转五个半音。在圆环上点出新的集合。',
      'C 旋转五格到 F。过 11 后从 0 继续。', '模 12 平移保留两点间的音程类，即使音名和绝对音高改变。', [0, 1, 4], [5, 6, 9]),
    wheel('set-invert', '在音级圆上照镜子', '音级反转 · I₀',
      '将每个参考点关于穿过 C 与 F♯ 的轴反射。满足 x → −x（mod 12）。',
      '轴上的点不动。轴一侧的 E♭ 映到另一侧的 A。', '音级反转翻转有向音程但保留无向距离。I₀ 的固定点是 0 与 6。', [0, 3, 7, 10], [0, 2, 5, 9], true),
    arrange('vectors', '给音集量六种距离', '集合论 · 音程类向量',
      '分析音集 [0, 1, 4, 6]。滑过或聚焦圆上的连线看它跨了几格，再填写音程类向量。',
      '四个不同音形成六对。取每对在圆上的较短距离。', '[0, 1, 4, 6] 六种音程类各出现一次，是一个全音程四音集合。', [
        slot('IC 1–3', 2, '2 · 0 · 1', '1 · 2 · 0', '1 · 1 · 1'),
        slot('IC 4–6', 0, '1 · 1 · 1', '2 · 1 · 0', '0 · 2 · 1'),
      ], { diagram: { type: 'set', source: [0, 1, 4, 6] }, lead: [60, 61, 64, 66], beat: 1.2 }),
    arrange('row', '逆行六音动机', '序列技法 · 逆行与反行',
      '听完从 C 开始的六音动机，翻转它的时间顺序。依次接入两组三音。',
      '把 6 个音从尾到头逐一读取，也要颠倒每个半句内部的先后。', '逆行改变事件顺序。反行以枢轴翻转音程方向，两种操作可以组合。', [
        slot('逆行前半', 1, phrase('E♭ F♯ A♭', 63, 66, 68), phrase('A♭ F♯ E♭', 68, 66, 63), phrase('C E D♭', 60, 64, 61)),
        slot('逆行后半', 2, phrase('C D♭ E', 60, 61, 64), phrase('E C D♭', 64, 60, 61), phrase('E D♭ C', 64, 61, 60)),
      ], { lead: [60, 61, 64, 63, 66, 68], reference: true, beat: 1.26 }),
    write('serial-matrix', '写出十二音逆行反行', '十二音技法 · RI₀',
      '参考音列从 C 开始。先将音级逐个作 I₀ 反行，再从结尾倒读，把新的十二音列写入网格。',
      '原列末音是 F♯，位于反行轴上，因此新列从 F♯ 开始。以 C 为 0 计算 (12 − 音级) mod 12。',
      '逆行反行同时改变有向音程和音序。将结果试听一遍，比较与原列之间的听觉关联。',
      'serial', [60, 64, 61, 67, 62, 69, 63, 65, 70, 68, 71, 66], Array.from({ length: 12 }, (_, i) => 60 + i), .28),
  ]),
  track('ensemble', '管弦乐与演出', 'layers', '#fa9bb8', ['conducting', 'screen'], [
    arrange('transposing', '同一个实际音，两张谱', '移调乐器 · 总谱读法',
      '实际旋律从 C4 到 E4。写出 B♭ 单簧管起音和 F 圆号终音，让两份分谱与要求的实际音一致。',
      'B♭ 单簧管响低大二度，F 圆号响低纯五度。写谱时从实际音向上找。', '写给单簧管 D4 会响 C4，写给 F 圆号 B4 会响 E4。', [
        slot('B♭ 单簧管起音', 1, note('写 C4', 58), note('写 D4', 60), note('写 E4', 62)),
        slot('F 圆号终音', 2, note('写 E4', 57), note('写 A4', 62), note('写 B4', 64)),
      ], { reference: true, lead: [60, 64], waves: ['triangle', 'sine'], beat: .64 }),
    arrange('voicing', '让低音呼吸', '配器 · 低音区和声间距',
      '给室内乐选一组低音和一组中声部。目标是底部使用纯五度、三音 E 留在中音区、旋律 C5 保持独立。',
      '紧密三度放在低音区更容易拥挤。用 C–G 支撑，然后让 E 离开低音区。', '根音和五度在低部清楚地支撑，中区的三音负责定色。整奏可以听见音区对清晰度的影响。', [
        slot('低音提琴与大提琴', 2, note('C2–E2', 36, 40), note('E2–B2', 40, 47), note('C2–G2', 36, 43)),
        slot('中提琴与小提琴 II', 0, note('E4–G4', 64, 67), note('G3–C4', 55, 60), note('E5–G5', 76, 79)),
      ], { stack: true, backing: [[72], []], waves: ['triangle', 'sawtooth'], beat: .9 }),
    arrange('articulation', '为铜管安排呼吸', '排练技法 · 分句与音符时值',
      '铜管短句强拍起，第二小节留一个完整拍呼吸，再用连奏结束。选出可执行的排练分句。',
      '短奏和休止都有断开的声音，只有休止在谱面明确留出整拍。', '清楚的休止与统一的入拍能让管乐声部同步换气，连奏段的支撑仍然连续。', [
        slot('起句', 1, phrase('弱起', null, 55, 60, 64), phrase('强拍同起', 55, 60, 64), note('长音保留', 55, 60, 64)),
        slot('呼吸与收束', 2, phrase('全程短奏', 65, 64, 62, 60), phrase('强拍直连', 65, 64, 62), phrase('首拍休止 → 连奏', null, 65, 62, 60)),
      ], { waves: ['sawtooth', 'triangle'], beat: 1.3 }),
    dial('solo-balance', '给独奏腾出位置', '听感掩蔽 · 乐团平衡',
      '把伴奏降到 −8 dB 至 −14 dB，独奏留在中央附近。比较原混音与修改后的音像。',
      '独奏与伴奏的音区相近。先拉开响度，再听同一中线是否稳固。', '响度层级能帮助听者追踪旋律。保持独奏靠近中央，使位置在不同回放上稳定。', 'balance', [
        control('伴奏增益', -20, 0, 1, 0, ' dB'), control('独奏位置', -100, 100, 5, -45, '%'),
      ], [[-14, -8], [-10, 10]]),
  ]),
  track('history', '曲式、音乐史与诠释', 'library', '#ffd47e', ['oxford', 'theory'], [
    arrange('sonata', '让主题回到主调', '奏鸣曲式 · 呈示部与再现部',
      '这段 C 大调缩影的呈示部已按 C→G 写好。为再现部选择主部和副部，使副部回到主调。',
      '重现时要保留两个主题的轮廓。副部的调性发生重要变化。', '奏鸣曲的再现常把呈示部中的调性对比收束到主调，主题可随上下文调整。', [
        slot('再现主部', 0, phrase('P · C', 60, 64, 67, 64), phrase('P · G', 67, 71, 74, 71), phrase('发展动机', 64, 65, 68, 66)),
        slot('再现副部', 2, phrase('S · G', 71, 69, 67, 74), phrase('S · F', 69, 67, 65, 72), phrase('S · C', 64, 62, 60, 67)),
      ], { lead: [60, 64, 67, 64, 71, 69, 67, 74], reference: true, beat: 1.48,
        diagram: { type: 'flow', steps: ['呈示 · C→G', '展开 · 动机发展', '再现 · 待编辑'] } }),
    arrange('imitation', '重建卡农入口', '复调形式 · 模仿与逆行区分',
      '上声部陈述动机。让答句晚一拍以原音程关系进入，然后让两条旋律一起走完。',
      '开始用休止留出入口的距离。复唱动机时保留音的顺序。', '卡农以固定时间差延迟同一旋律。改变入口会改变两条声部的同时组合。', [
        slot('答句', 2, phrase('同步进入', 60, 62, 64, 67), phrase('晚一拍 · 逆行', null, 67, 64, 62, 60), phrase('晚一拍 · 同形', null, 60, 62, 64, 67)),
      ], { backingMelody: [60, 62, 64, 67, null], beat: 1.6 }),
    arrange('sources', '给历史录音查证', '音乐文献 · 卷宗与见证',
      '你在校订一首虚构作品。确认首演日期，再为早期速度波动寻找可直接听见的证据。',
      '不同的问题需要不同的史料。看材料是何时、为何产生的。', '节目单说明一次具体演出安排。录音可用作演奏实践的证据，仍需交代样本的局限。', [
        slot('首演日期', 1, '后来的网络传闻', '首演场馆存档与同期报刊', '现代教学谱的版权页'),
        slot('当时的速度处理', 0, '有时间标记的早期实况录音', '场馆座位图', '当代录音的一条评论'),
      ], { diagram: { type: 'flow', steps: ['1908 · 节目单', '1908 · 同期报刊', '1912 · 实况卷筒', '2024 · 教学版'] } }),
    ears('interpretation', '谱面相同，两种呼吸', '表演实践 · 速度塑形',
      '对照 A 与 B。X 使用另一组音色，判断节奏更接近哪种弹性速度处理。',
      '留意句尾前后时间间隔的伸缩。旋律相同，音色变化不改变音符间的时间差。', '局部伸缩可凸显乐句。比较诠释时可以观察音符间隔，再结合谱面与录音。', [
        { a: [60, 62, 64, 67, 65], b: [60, 62, 64, 67, 65], pace: [[0, .29, .58, .87, 1.16], [0, .24, .47, .72, 1.28]], color: 'sine' },
        { a: [64, 65, 67, 69, 67], b: [64, 65, 67, 69, 67], pace: [[0, .2, .41, .69, 1.18], [0, .29, .58, .87, 1.16]], color: 'sine' },
        { a: [67, 69, 71, 72, 67], b: [67, 69, 71, 72, 67], pace: [[0, .32, .64, .96, 1.28], [0, .36, .75, 1.01, 1.19]], color: 'sine' },
        { a: [65, 67, 65, 64, 60], b: [65, 67, 65, 64, 60], pace: [[0, .17, .41, .76, 1.24], [0, .3, .6, .9, 1.2]], color: 'sine' },
      ]),
  ]),
  track('world', '世界音乐与田野', 'globe', '#91e1ff', ['ethnography', 'theory', 'tala'], [
    grid('clave-three-two', '用五声锁住两小节', '古巴 Son · 3–2 Clave',
      '在两小节八分音符网格复现 3–2 Son Clave。先听示范，然后和只打拍点的底鼓合奏。',
      '第一小节敲 1、2 的后半拍、4。第二小节敲 2、3。', '3–2 指两小节的三击与两击次序。这个音频是练习用的合成拍点。', [4, 4, 4, 4], .26, [
        voice('木击拍', [0, 3, 6, 10, 12], 'rim'), voice('四分拍', [0, 2, 4, 6, 8, 10, 12, 14], 'kick', [0, 2, 4, 6, 8, 10, 12, 14], true),
      ]),
    grid('tintal', '十六拍：击掌与挥手', '印度斯坦音乐 · Tīntāl',
      '四个分段每段四拍。在两个独立的轨道上标记击掌和挥手位置。',
      '第 1 拍是 sam，第 5 和第 13 拍也击掌，第 9 拍做 khālī 挥手。', '同样是四个等长段，手势区分循环内的位置。听到的是手势标记示意。', [4, 4, 4, 4], .32, [
        voice('击掌 · tālī', [0, 4, 12], 'clap'), voice('挥手 · khālī', [8], 'hat'),
        voice('连续脉冲', Array.from({ length: 16 }, (_, i) => i), 'click', Array.from({ length: 16 }, (_, i) => i), true),
      ]),
    grid('aksak', '不等长的舞步', 'Aksak 节拍 · 加法分组',
      '在七个均匀脉冲上写出 3+2+2，每组第一格加重。听它和 2+2+3 的落脚差别。',
      '第一组有三个单位，第二、三组各两个。数「一二三 / 一二 / 一二」。', '组内脉冲保持等长，组自身的长短塑造舞曲节奏。这是分组练习用的原创循环。', [3, 2, 2], .24, [
        voice('重音', [0, 3, 5], 'rim', [0, 2, 4]),
        voice('均匀脉冲', [0, 1, 2, 3, 4, 5, 6], 'click', [0, 1, 2, 3, 4, 5, 6], true),
      ]),
    arrange('fieldwork', '田野录音能公开吗', '民族志 · 参与同意与归档',
      '在虚构田野记录里，乐师同意为研究录音，但未同意公开。完成档案和发布流程。',
      '核对同意范围。社区说明、表演者身份和录音权限是不同字段。', '记录来源、上下文和许可范围，公开前另行确认。田野录音的使用取决于约定与社区规范。', [
        slot('档案元数据', 2, '只存曲名', '用研究者名字覆盖表演者', '记录场合、表演者和许可范围'),
        slot('公开片段', 1, '全量上传', '暂存受限，另行协商授权', '去掉姓名即可公开'),
      ], { diagram: { type: 'flow', steps: ['录音 · 已同意', '研究档案 · 受限', '公开发布 · 待确认'] } }),
  ]),
  track('audio', '声学与音乐制作', 'waveform', '#8fe6b7', ['audio', 'theory'], [
    dial('tuning', '把拍频调到消失', '纯律 · 频率比与拍频',
      '两个振荡器发出 C 与 G。微调 G，使 C 的第三谐波与 G 的第二谐波尽量重合。',
      '计算 3 × 261.63 与 2 × G。调纯五度约为 3:2，接近十二平均律的 392 Hz。', '相近的两个频率产生差频。纯五度时 3f₁ ≈ 2f₂，播放中能直接听到两个分音的拍频变化。', 'tuning', [
        control('G 的基频', 384, 401, .1, 400, ' Hz'),
      ], [[392.2, 392.7]]),
    dial('eq', '清除麦克风低频隆隆声', '频域 · 高通滤波',
      '用高通滤波把 45 Hz 隆隆声压低至少 12 dB，同时让 220 Hz 的线索衰减不超过 1.5 dB。',
      '在 45 Hz 和 220 Hz 之间扫动截止频率，观察曲线穿过两个检验点。', '截止频率过高会吃掉有用的低中频。高通的 12 dB/倍频程是远低于截止频率时的近似斜率。', 'eq', [
        control('高通截止', 40, 340, 5, 40, ' Hz'),
      ], []),
    dial('compress', '控制突出的强音', '动态处理 · 阈值与压缩比',
      '将 −4 dB 的峰值压到约 −12 dB，并让 −20 dB 以下的素材保持在阈值之下。',
      '超过阈值的部分按压缩比缩小。试试阈值 −16 dB、压缩比 3:1。', '折线显示硬拐点稳态模型。实际试听还受包络、起动和释放时间影响。', 'compress', [
        control('阈值', -28, -6, 1, -8, ' dB'), control('压缩比', 1, 8, .5, 1, ':1'),
      ], []),
    dial('delay', '听见空间的边界', '时域 · 延时与节拍同步',
      '给 120 BPM 的干声加一个附点八分音符延迟。尾音能听到一次明显重复，湿声控制在 30–50%。',
      '120 BPM 的四分音符是 500 ms。附点八分是四分音符的 3/4。', '375 ms 后的重复和网格同拍，干湿比例决定重复的显著程度。', 'delay', [
        control('延迟时间', 100, 600, 5, 210, ' ms'), control('湿声', 0, 75, 5, 15, '%'),
      ], [[370, 380], [30, 50]]),
    dial('phase', '让两支麦克风对齐', '录音 · 时间差与梳状滤波',
      '同一段合成素材在两路相差 4.0 ms。给近麦信号增加延迟，使合并后的第一个消除频率超过 5 kHz。',
      '相等的两路信号叠加时，第一处抵消在 1/(2Δt)。把剩余时间差减到 0.10 ms 以内。',
      '相位干涉会随频率变化。对齐两轨可让合成示例的多个抵消频带上移。',
      'phase', [control('近麦补偿', 0, 7, .05, 0, ' ms')], [[3.95, 4.05]]),
  ]),
  track('media', '影视与游戏声音', 'flag', '#b7b8ff', ['screen', 'audio'], [
    dial('picture-hit', '在画面落点配乐', '配乐 · SMPTE 计时与击点',
      '短片长度 8 秒。让第一击命中 02:12 的开门，第二击命中 06:00 的切镜，视频是 24 fps。',
      '秒后面的 12 表示 12 帧，即 0.5 秒。可播放画面和击点一起检验。', '24 fps 时 02:12 是 2.50 秒。配乐与画面使用同一个时钟，击点误差可直接听见。', 'picture', [
        control('开门击点', 0, 192, 1, 30, ' 帧'),
        control('切镜击点', 0, 192, 1, 120, ' 帧'),
      ], [[59, 61], [143, 145]]),
    grid('vertical-layers', '危险逼近时逐层加声', '互动音乐 · 垂直混音',
      '四段危险值依次为 10、45、80、20。持续播放底层，危险 ≥30 开节奏层，≥70 再开张力层。',
      '第 3 段危险最高，所有层都应响。第 4 段要把临时层撤掉。', '垂直混音让同一段音乐随状态改变配器而保持同一拍位。', [1, 1, 1, 1], 1.0, [
        voice('张力层', [2], 'high'), voice('节奏层', [1, 2], 'groove'), voice('底层', [0, 1, 2, 3], 'bass', [0, 1, 2, 3], true),
      ]),
    arrange('horizontal', '让场景切换不断拍', '互动音乐 · 横向重排',
      '玩家在探索段中间触发追击。选择音乐切换时机，用带过渡的入口进入同速追击段。',
      '探索段还有一小节空间。把切换对齐下一个小节的第一拍。', '横向重排常在音乐边界换段。专门的过渡可以保留脉冲并为新段准备音高和配器。', [
        slot('触发策略', 1, '立即在半拍截断', phrase('等下一个小节线', 48, 55, 60, 55), '循环结束后静音'),
        slot('追击入口', 2, phrase('任意拍插入另一速度', 66, 72, 68), phrase('下一拍静音', null, null, 47), phrase('转场音 → 同速首拍', 59, 60, 60, 48)),
      ], { lead: [48, 55, 60, 55], beat: 1.08 }),
    dial('dialogue-space', '让配乐给对白让位', '声音设计 · 侧链闪避',
      '在配乐的三句提示音响起时，让乐床下沉 6–12 dB，释放时间为 150–350 ms。',
      '衰减太小，提示声会被盖住。释放太快则会听到突然回弹。', '音量自动化可以模拟跟随对白包络的闪避。当前合成提示音用来代表对白的进出。', 'duck', [
        control('对白期间衰减', 0, 18, 1, 1, ' dB'), control('恢复时间', 50, 600, 25, 550, ' ms'),
      ], [[6, 12], [150, 350]]),
  ]),
  track('research', '音乐认知与研究', 'physics', '#f7a8d9', ['oxford', 'ethnography', 'perception'], [
    ears('masking', '在音墙后追踪信号', '心理声学 · 频域掩蔽',
      'A 与 B 中只有一个有更高的短音。X 加入背景声，判断它来自哪一个。',
      '追踪每组中间向上跳的音。背景越靠近目标频段，分离越难。', '接近的频率成分可以互相掩蔽。此关用同一合成背景测试线索追踪。', [
        { a: [69, 76, 69], b: [69, 69, 69], mask: 72 },
        { a: [60, 60, 60], b: [60, 67, 60], mask: 64 },
        { a: [72, 77, 72], b: [72, 72, 72], mask: 76 },
        { a: [64, 64, 64], b: [64, 71, 64], mask: 68 },
      ]),
    arrange('experiment', '设计一次公平的听感实验', '研究方法 · 随机化与混淆',
      '检验混响是否影响清晰度评分。为同一段演奏设计只改变混响、降低顺序偏差的实验。',
      '若同时改了响度，就很难把差异归因给混响。固定顺序还会放大练习或疲劳效应。', '匹配回放响度和素材，随机或平衡呈现顺序，才能更好隔离目标变量。', [
        slot('刺激', 2, '不同曲目、不同音量', '同曲目，湿声显著更响', '同演奏、匹配响度，只改混响'),
        slot('呈现顺序', 1, '所有人先听干声', '在参与者间平衡 AB / BA', '边听边公布预期'),
      ], { diagram: { type: 'flow', steps: ['同一演奏', '生成干 / 湿版本', '控制变量', '采集评分'] } }),
    arrange('interpret-data', '用图表约束结论', '数据素养 · 效应与离散度',
      '同 6 人分别听两种版本，并给清晰度打分。读配对图，选出与这组模拟数据相称的解释。',
      '找同一人的连线方向。小样本的平均变化不能直接推广到所有听众。', '六人的变化有正、有负、也有零。报告配对差异及不确定性，比只展示均值更透明。', [
        slot('样本内结果', 2, '每个人都更清楚', '版本完全无差别', '个体反应有差异'),
        slot('论文结论', 0, '报告配对差异和不确定性', '宣称所有听众都受益', '只挑最高分的样本'),
      ], { diagram: { type: 'paired', labels: ['版本 A', '版本 B'], pairs: [[4, 7], [6, 7], [8, 6], [2, 6], [9, 8], [5, 5]] } }),
    arrange('argument', '为论点接上证据', '学术写作 · 可复现分析',
      '你要论证“主题在副部把节奏压缩一半”。搭出读者可以核验的证据链。',
      '要定位比较的位置，还要公开可以被检验的判定标准。', '可核验的音乐分析需要定位材料，并让读者能按同一规则复算你的判断。', [
        slot('材料定位', 1, '只给作曲家姓名', '注明版本、两处小节号与录音时间', '引用陌生评论者感受'),
        slot('分析呈现', 2, '只附整首录音', '只说听起来更快', '并排标记时值且说明归一化方法'),
      ], { diagram: { type: 'flow', steps: ['提出可检验的主张', '定位两个片段', '对齐拍位与时值', '报告结果与限制'] } }),
  ]),
  track('education', '教学、评估与伦理', 'book', '#ffd0aa', ['education', 'therapy'], [
    arrange('teach-meter', '让学生先身体记住节拍', '音乐教育 · 误差诊断与教学顺序',
      '学习者能拍均匀脉冲，但总把 6/8 打成三组两拍。安排先分组体验、再评估迁移的活动。',
      '让身体动作表现每组三格，并安排一个新的旋律来归纳分组。', '有针对性的示范和换素材测试可以检查学生是否内化了复拍子。', [
        slot('练习', 2, '加快速度重拍原题', '只背 6/8 的定义', phrase('每三小拍用脚标一次大拍', 60, 72, 72, 60, 72, 72)),
        slot('评估', 1, '背诵定义', '在陌生旋律上维持两个大拍', '复述老师的答案'),
      ]),
    arrange('feedback', '给合奏一条可执行的反馈', '排练 · 形成性评价',
      '三次排练中，声部入口的平均偏差都最大。挑一个可操作的练习，再用同一指标复测。',
      '评价要指向当前差距，干预和复测必须针对同一技能。', '具体、可执行、可复测的反馈能让合奏把注意力放在一次可改善的行动上。', [
        slot('排练干预', 0, '慢速数拍，分声部循环入口', '继续完整跑曲，不定位入口', '要求统一换琴'),
        slot('复测', 2, '只问满意度', '改测最快演奏速度', '同速度复测入口偏差'),
      ], { diagram: { type: 'paired', labels: ['第一次', '第三次'], pairs: [[9, 8], [3, 3], [4, 2]], series: ['入口', '音准', '发音'] } }),
    arrange('access', '让更多玩家能练同一个目标', '无障碍 · 可观察的音乐目标',
      '设计节拍训练的等价模式。保留相同的时机目标，增加非听觉线索和可选输入。',
      '对齐的是练习目标，反馈和输入通道可以改变。', '视觉脉冲与键盘输入能支持对时机的练习。纯听辨应另设目标和评价方式。', [
        slot('可见线索', 1, '强制只听节拍', '同步视觉脉冲和误差刻度', '加一张装饰动图'),
        slot('输入方案', 2, '只允许特定 MIDI 控制器', '取消时机目标', '键盘与触控共用同一时机规则'),
      ]),
    arrange('boundaries', '在音乐活动里保护参与者', '音乐治疗导论 · 专业角色与同意',
      '虚构案例。某校要办自由参与的音乐小组，并整理活动记录。处理退出选择与记录权限。',
      '区分课堂活动与临床实践。考虑参与者是否能拒绝某一部分以及谁有权查看记录。', '明确角色、参与选择和记录权限；需要临床服务时交由相应专业人员。', [
        slot('活动邀请', 0, '说明目的，允许暂停或退出', '承诺临床疗效', '将参加与成绩绑定'),
        slot('活动记录', 2, '默认公开并标姓名', '转发完整录像给所有人', '约定记录范围并限制访问'),
      ], { diagram: { type: 'flow', steps: ['说明活动范围', '确认参与选择', '限定记录使用'] } }),
  ]),
  track('business', '音乐产业与项目制作', 'studio', '#b3d88c', ['business', 'audio'], [
    dial('budget', '让制作预算落在交付前', '制作管理 · 约束与预留',
      '虚构项目有 100 点预算。录音至少 35、混音至少 30、母带固定 15，预留至少 10。',
      '预留 = 100 − 录音 − 混音 − 15。把预算优先放到三项最低交付需求。', '可行的制作预算同时保证关键交付和风险缓冲。这个关卡使用虚构点数。', 'budget', [
        control('录音', 15, 65, 5, 50, ' 点'), control('混音', 10, 55, 5, 40, ' 点'),
      ], []),
    arrange('rights', '清单里的两种权利', '传统权利模型 · 作品与录音',
      '根据虚构授权台账，用已有录音为短片配乐。把计入台账的两个权利方配到正确对象。',
      '曲谱与这次演奏录下的文件是两个对象，台账分别登记了管理方。', '对照素材来源记录作品权利和录音权利，授权范围以实际文件为准。', [
        slot('词曲作品 · 台账甲', 1, '录音文件管理方', '词曲出版管理方', '演出场地方'),
        slot('现有录音 · 台账乙', 2, '曲谱印刷商', '场地票务方', '录音文件管理方'),
      ], { diagram: { type: 'flow', steps: ['词曲 · 甲登记', '录音 · 乙登记', '短片 · 使用两项'] } }),
    dial('splits', '把创作份额结清', '音乐合作 · 份额与元数据',
      '根据虚构协议，作曲 A 占 50%，作曲 B 的份额是作词者的 1.5 倍。录入三方份额至总计 100%。',
      'A 之外剩 50%，把它分成 B 的 3 份与作词者的 2 份。', '两人的份额分别是 30% 与 20%。份额、角色和同意记录共同支持后续交付。', 'splits', [
        control('作曲 B', 0, 65, 5, 50, '%'), control('作词者', 0, 65, 5, 30, '%'),
      ], [[30, 30], [20, 20]]),
    arrange('delivery', '交出可接力的工程', '发行与项目管理 · 版本交付',
      '客户要剪辑、重混和复核版权。配齐两个交付包，然后进入终章导出自己的作品。',
      '剪辑或重混要能分离声部。复核需要知道使用了哪个版本及每项素材的来源。', '同起点分轨、合成试听版和可追溯的版本清单各服务不同的交付需求。', [
        slot('剪辑和重混', 2, '带效果的单个低码率文件', '一个无命名工程截图', '同起点分轨及完整试听版'),
        slot('版本和来源', 1, '只发文件日期', '版本号、BPM、署名和素材记录', '清空元数据防止读错'),
      ], { diagram: { type: 'flow', steps: ['定稿', '导出音频与乐谱', '标注版本与来源', '交接'] } }),
  ]),
  track('stage', '声乐、歌剧与舞台', 'pitch', '#f7bdce', ['voice', 'conducting', 'oxford'], [
    arrange('prosody', '让旋律唱出词的重音', '声乐写作 · 词重音与谱面',
      '为 “follow the river” 定节奏。把 FOL 和 RIV 放在两拍的起点，并各给它们较长的时值。',
      '两词的重音都在第一个音节。弱音节可短而轻，the 可在第二拍前作为导入。',
      '词重音和音乐强位对齐有助于听清台词。试听用器乐代替人声来突出时值。',
      [
        slot('第 1 拍 · follow the', 2,
          rhythmPhrase('短 FOL · 长 low · 短 the', [64, 65, 67], [0, .14, .82]),
          rhythmPhrase('三音均匀', [64, 65, 67], [0, 1 / 3, 2 / 3]),
          rhythmPhrase('长 FOL · 短 low · 短 the', [67, 65, 64], [0, .65, .83])),
        slot('第 2 拍 · river', 1,
          rhythmPhrase('短 RIV · 长 er', [65, 67], [0, .2]),
          rhythmPhrase('长 RIV · 短 er', [67, 65], [0, .75]),
          phrase('两个等长音', 67, 65)),
      ], { beat: .93 }),
    arrange('recitative', '给舞台上的转折写句法', '歌剧分析 · 宣叙与咏叹',
      '角色先紧急交代新消息，再停下来表达内心。拼接近似说话节奏的短句与舒展的抒情段。',
      '一段服务于台词推进，另一段为歌唱性的长线条留空间。',
      '宣叙与咏叹可以在一场中承担不同的戏剧功能。这里用两段原创器乐动机比较时值和句法。',
      [
        slot('交代消息', 1, note('同音长延音', 64), rhythmPhrase('语调式短句', [64, 67, 65, 62], [0, .12, .49, .68]), phrase('规则舞曲', 62, 66, 69, 66)),
        slot('内心独白', 2, phrase('快速碎音', 64, 63, 62, 61, 60, 59), phrase('停顿打断', 64, null, 65, null, 67), rhythmPhrase('长线条', [64, 67, 72], [0, .28, .5])),
      ], { beat: 1.85 }),
    arrange('choral', '让两组声部一起收尾', '合唱 · 元音统一与集体收音',
      '排练最后一个双声部和弦。保持指定的 C5 与 G4。选取两条同时截止的长音，对比错开收尾的版本。',
      '两条声部的有效声音长度应相同。收音的统一与共同起音一样重要。',
      '同一和弦在两条音的终点错开时会变化。合唱排练可用明确的收音手势统一结尾。',
      [
        slot('高声部', 0, note('C5 · 整段长音', 72), phrase('C5 · 后半休止', 72, null), note('B4 · 整段长音', 71)),
        slot('低声部', 2, note('A4 · 整段长音', 69), phrase('G4 · 后半休止', 67, null), note('G4 · 整段长音', 67)),
      ], { stack: true, waves: ['triangle', 'sine'], beat: 1.4 }),
    taps('upbeat', '预备拍后给出弱起', '重唱排练 · 起拍与弱起',
      '听一小节预备拍。在后两小节的第 4 拍按键给出演唱弱起，共击拍两次。',
      '四拍一小节，数到「四」预先给出短句入口。主重音会落在下一小节第一拍。',
      '音乐可以从弱起开始。明确的预备动作帮合奏在真正的第一个入音处同步。',
      [4], .52, [3]),
  ]),
];

export const GRADUATE_MISSIONS = GRADUATE_TRACKS.flatMap((path) => path.missions);
export const GRADUATE_AWARDS = GRADUATE_MISSIONS.map(({ id, title }) => ({ key: 'grad-' + id, title, xp: 45 }));
