import {SPECIALIST_BY_ROOM} from './atlas-specialist-paths.js';
export const ATLAS_STORAGE = 'overtone-atlas-v1';
export const DISTRICTS = Object.freeze([
  Object.freeze({ id:'pulse', name:'节奏庭', color:'#edc08d' }),
  Object.freeze({ id:'score', name:'谱作廊', color:'#bcb9fc' }),
  Object.freeze({ id:'sound', name:'声学馆', color:'#a9dfd0' }),
  Object.freeze({ id:'stage', name:'合奏台', color:'#e8aeca' }),
  Object.freeze({ id:'culture', name:'传习堂', color:'#f0d68d' }),
  Object.freeze({ id:'field', name:'新工作室', color:'#acd3f1' }),
]);

const DESCRIPTIONS = Object.freeze({
  'masking-control': { area:'sound', focus:'固定探测音与掩蔽声的数字电平，只移动掩蔽频带；区分受控比较、改变音量和主观可听度。', before:['acoustics-lab','listening-experiment'] },
  'field-comparison': { area:'culture', focus:'在立体录音架配出两组可比较的录音，固定另一个条件，把结论限定在这组模拟材料。', before:['provenance-independence-archive','archive-revision-dispatch'] },
  'movement-percussion-handoff': { area:'stage', focus:'在共用步点上切换动作示范与课堂打击声，重建节奏并核对示范是否真正退出。', before:['rote-to-note-classroom','response-design'] },
  'response-design': { area:'stage', focus:'给两个模拟课堂席位接入不同的作答方式，保持节奏目标和独立作答证据。', before:['classroom-evidence-lab','rote-to-note-classroom'] },
  'sample-fold': { area:'sound', focus:'在投影波轨比较不同纯音为何落在同一批采样点，用更快时钟区分原音和采样混叠。', before:['acoustics-lab','ring-sideband'] },
  'media-identity': { area:'field', focus:'比较共用同一声轨的纯音频与音乐视频；凭证确认后再分别关联作品、媒体类型和档案身份。', before:['catalog-identity','release-timeline'] },
  'catalog-identity': { area:'field', focus:'把作品线索与录音版本分别送往编目柜；同一个包裹的一条证据已确认时，另一条仍可以待核。', before:['royalty-reconciliation-room','release-timeline'] },
  'release-timeline': { area:'field', focus:'从虚构发片日倒排母带、封面、验收和入库；实际推迟关键工序后须显式改期。', before:['release-handoff','live-settlement-exchange'] },
  'snare-grace': { area:'stage', focus:'在两条鼓槌轨上写入单倚击和双倚击，分开核对拍前起音、手序与轻重。', before:['pulse-chamber','timpani-change-deck'] },
  'six-four-fork': { area:'score', focus:'沿两条和声轨对照同一四六和弦，分开观察低音走向、上两声部与终止或经过用法。', before:['figured-bass-workshop','cadence-workshop'] },
  'spanish-rhotic': { area:'stage', focus:'比较西班牙语元音间的单击与多击颤音，核对接触间隙和固定元音落拍；合成时间模型不判真人口音。', before:['italian-stop-diction-studio','lyric-prosody-stage'] },
  'phrygian-half': { area:'score', focus:'比较小调的 iv⁶ 到 V：核对低音下行半音、前置和弦和写定句末，对照同音轨句中延续。', before:['cadence-workshop','six-four-fork'] },
  'enharmonic-pivot': { area:'score', focus:'在同一个实际音高的枢纽换拼写，选择后继路线，再用终止确认新主音。', before:['neapolitan-bridge','augmented-sixth-junction'] },
  'neapolitan-bridge': { area:'score', focus:'分别排出降二级大三和弦、第三音低音和上声部进入属和弦的两条路线，再换调重做。', before:['six-four-fork','phrygian-half'] },
  'metric-pivot-deck': { area:'score', focus:'在节拍调制中让旧时值等于新的四分拍，比较四分三连音、附点四分音符和换速后的实际间距。', before:['tempo-trajectory','rhythmic-scaling'] },
  'sequence-staircase': { area:'score', focus:'同一动机在调内模进和精确模进下可能不同；锁定新起点，分别核对半音关系和记谱。', before:['motif-studio','spelling-studio'] },
  'ring-sideband': { area:'sound', focus:'把两路正弦波送进相加或相乘的信号节点，从频谱验证原频率、和频与差频。', before:['mix-control-room','crossfade-power-deck'] },
  'crossfade-power-deck': { area:'sound', focus:'在双轨间切换线性淡化与等功率淡化，判断同相或零相关信号在中点的功率。', before:['mix-control-room','impulse-overlap-bench'] },
  'harp-string-sweep': { area:'stage', focus:'设置竖琴七踏板，从指定方向扫过七根实体弦，区分等音、音级集合和实际起音次数。', before:['harp-pedal-banks','orchestration-desk'] },
  'impulse-overlap-bench': { area:'sound', focus:'用稀疏脉冲响应练习卷积，在同一时间线上区分直达、早反射、抵消与没有到达。', before:['early-field','acoustics-lab'] },
  'harp-pedal-banks': { area:'stage', focus:'在两层竖琴弦架上换踏板，利用等音换弦完成目标音高并保留另一八度的音。', before:['orchestration-desk','spelling-studio'] },
  'javanese-gong-cycle': { area:'culture', focus:'从分句声分辨周期终锣，沿回环确定下一轮的接入点。', before:['adi-tala-entry-court','balinese-three-tone-interlock'] },
  'evidence-transfer': { area:'score', focus:'在拍脉、频谱和谱字三站比较原课材料，练习挑证据，再把结论限制在证据范围内。', before:['rhythmic-scaling','flute-octave','compound-interval'] },
  'compound-interval': { area:'score', focus:'沿谱级楼梯折下一整个八度，区分相同实音与不同的书写音程。', before:['score-pavilion','transposition-theatre'] },
  'flute-octave': { area:'stage', focus:'锁定一组长笛指法，比较泛音变亮与模型最低谐波升到八度。', before:['acoustics-lab','clarinet-register-bridge'] },
  'rhythmic-scaling': { area:'score', focus:'沿同一拍线重写每个音与休止的相对时值，区分比例变形与整体变速。', before:['motif-studio','rhythm-crossroads'] },
  'bass-pedal-point': { area:'score', focus:'在不变的上声部和弦下，区分跨越外音和弦的长持低音与同音重起。', before:['functional-keyboard','cadence-workshop'] },
  'organ-stop-coupler': { area:'stage', focus:'用临时隔离音栓区分同音高的本地与跨分部发声路径。', before:['acoustics-lab','pedal-practice-corridor'] },
  'picture-recut-alignment': { area:'stage', focus:'沿源帧迁移提示音，并核对底声在接缝是否重起。', before:['sync-conform-lab','s06-production-handoff'] },
  'archive-revision-dispatch': { area:'stage', focus:'沿三处工作位补齐证件，保留原封套，写清缺录和反证的不同。', before:['english-source-counterclaim','historical-argument'] },
  'english-source-counterclaim': { area:'stage', focus:'在具名英文原文中写出依据，用实际音例窗口检验主张与反例，不扩大结论。', before:['historical-argument','appoggiatura-time-atelier'] },
  'appoggiatura-time-atelier': { area:'stage', focus:'在三层时间轨上保留原拍、分配倚音与主音，并分辨同音重起与连成一音。', before:['figured-bass-workshop','counterpoint-gallery'] },
  'sax-octave-linkage': { area:'stage', focus:'试动两枚输入键、观察原理模型的双孔联动，再写保持、换孔或关闭的证据。', before:['clarinet-break-rehearsal','classroom-evidence-lab'] },
  'clarinet-break-rehearsal': { area:'stage', focus:'找出原谱中有连线且无休止的单簧管换区，写下两音窗并比较原速与慢速实音。', before:['score-coverage-stage','classroom-evidence-lab'] },
  'classroom-adaptation-studio': { area:'stage', focus:'在指定节奏框架中写原创短句，把资料出处和原创示意范围分别标明。', before:['classroom-evidence-lab','evidence-rehearsal-desk'] },
  'classroom-evidence-lab': { area:'stage', focus:'点选虚构作答的具体差异，写下短练习，再独立填写同目标的新谱；示范只算辅助。', before:['evidence-rehearsal-desk','score-coverage-stage'] },
  'score-coverage-stage': { area:'stage', focus:'对照全员与缺席的实际声部，分辨纸面提示与已分配的代奏，并写出指定小节的谱卡证据。', before:['choral-repertoire-hall','evidence-rehearsal-desk'] },
  'choral-repertoire-hall': { area:'stage', focus:'分部读谱和试听，按虚构小组的声部写作区间选曲，引用独立入声仍重叠的小节。', before:['school-choir-release-room','evidence-rehearsal-desk'] },
  'occlusion-routing-corridor': { area:'studio', focus:'到站听测试音，区分等距路径、有限墙段、独立两段保留和同数字能量整体减弱。', before:['early-field','mid-side-capture-bay'] },
  'provenance-independence-archive': { area:'culture', focus:'从原件库、谱系台到论证席，辨明两份旁证是共用一个来源，还是来自独立见证；保留异议和未厘清。', before:['evidence-vault','version-scanner'] },
  'shamisen-resonance-witness': { area:'culture', focus:'比较三味线背景下原创合成样本的共同基音、较亮起音与持续后段成分，按自己选中的窗写证据。', before:['shakuhachi-notation-room','japanese-genre-cue-archive'] },
  'bunraku-cue-evidence': { area:'culture', focus:'分别读舞台职能、太夫边界与档案证据，在两条轨上把同一段合成提示音放到对的位置。', before:['shamisen-tuning-studio','japanese-genre-cue-archive'] },
  'shamisen-tuning-studio': { area:'culture', focus:'固定一之糸，以相对音程从本調子安排二上り或三下り，再选唯一能辨别两版的开放弦。', before:['shamisen-resonance-witness','japanese-genre-cue-archive'] },
  'live-settlement-exchange': { area:'stage', focus:'到票务、入场和费用柜台取原凭据，把持有的记录分别入栏，再核对同额但不同的结算分支。', before:['festival-workshop','royalty-reconciliation-room'] },
  'trumpet-lip-slur-atelier': { area:'stage', focus:'在同一阀组的模型管路上换分音；用两组谱例区分离散换层、重新起音和连续滑音。', before:['trombone-slide-studio','brass-breath-studio','transposition-theatre'] },
  'horn-stop-studio': { area:'stage', focus:'在 F 管侧模型对照普通、半塞与全塞，调节指法补偿，核对写定音与实际发声。', before:['transposition-theatre','trumpet-lip-slur-atelier'] },
  'agbadza-response-court': { area:'culture', focus:'固定钟线与步点模型，听变化的领鼓提示，再写两种实际应鼓关系。Ewe Agbadza 为文化背景，声音与谱例为原创合成。', before:['rhythm-crossroads','adi-tala-entry-court'] },
  'adi-tala-entry-court': { area:'culture', focus:'在卡纳提克 Ādi tāḷa 八拍环标手势，再分辨乐句入拍与跨环后的新起音。', before:['rhythm-crossroads','balinese-three-tone-interlock'] },
  'violin-unison-handoff': { area:'stage', focus:'在两桌四席之间排分奏到归齐，听出一条延音与三位新起奏；指挥提示不改变声音时间。', before:['violin-divisi-studio','tie-engraving'] },
  'interpretation-rehearsal-pair': { area:'stage', focus:'两个不同声学空间，同一原谱。写入局部节奏、重音和收音，再用实际听到的证据解释选择。', before:['interpretation-studio','interpretation-pleading-room'] },
  'violin-divisi-studio': { area:'stage', focus:'在两个小提琴谱架间实际分配双音或分奏，按固定实音比较每位乐手承担的声部。', before:['string-harmonic-luthier','orchestra-stage'] },
  'sightsinging-pitch-studio': { area:'ear', focus:'根据给出的基准音读谱逐音唱；本地麦克风测量与无麦练习明确分列。', before:['ear-observatory','inner-hearing-lab'] },
  'vibraphone-damping-studio': { area:'stage', focus:'实操仅触止一条音与清除全部共鸣，在旋律换音时保留仍应响起的低声部。', before:['guitar-sustain-atelier','damper-pedal-rail'] },
  'guitar-sustain-atelier': { area:'stage', focus:'在弦与时间的立体谱台安排低音留响，区分允许的同弦接续与过早切断。', before:['guitar-voicing-workshop','tie-engraving'] },
  'guitar-voicing-workshop': { area:'stage', focus:'在六弦指板上为同一组实音写两套配位，再用真实最低音判断和弦转位。', before:['root-bass-transcription','string-harmonic-luthier'] },
  'bound-part-spread': { area:'score', focus:'在双面装订的分谱上区分相邻可见页和真正的翻页，同时给读谱和合奏提示留出时间。', before:['part-page-turn-studio','orchestral-part-prep'] },
  'part-page-turn-studio': { area:'score', focus:'在固定乐谱上排三页，分别检验版面容量、静默翻页和下一次起音前的读谱余量。', before:['orchestral-part-prep','score-roadmap-promenade'] },
  'intersample-peak-lab': { area:'sound', focus:'在两个真实样点之间定位重建峰值，再按样本与估计真峰值两条限制判断余量。', before:['loudness-delivery-booth','soundcheck-observatory'] },
  'loudness-delivery-booth': { area:'sound', focus:'用合成节目实测整段响度和数字采样峰值，写出交付增益或指出需要返工的理由。', before:['soundcheck-observatory','compressor-studio'] },
  'italian-stop-diction-studio': { area:'stage', focus:'比较意大利语单、双塞音的闭塞；把更长的准备留在下一写定元音之前，不把它唱晚。', before:['german-lied-underlay','french-word-boundary-route'] },
  'italian-phrase-link-studio': { area:'stage', focus:'上一个词会改变连读里的辅音时长，不会改变下一个词的拼写。转到新词组仍需保住写定落拍。', before:['italian-stop-diction-studio','french-word-boundary-route'] },
  'aria-prosody-studio': { area:'stage', focus:'对照具名乐谱和演唱片段，在新的排练谱上安排词重音、连续元音与下一落拍。', before:['italian-phrase-link-studio','lyric-prosody-stage'] },
  'german-lied-underlay': { area:'stage', focus:'在固定歌谱上写音节落点，再独立标记德语词重音，避免把长音当作语言重音。', before:['german-lyric-bridge','lyric-prosody-stage'] },
  'german-lyric-bridge': { area:'stage', focus:'在双轨舞台保留词义不同的首元音，按谱跨连音线续唱，并在交接窗标记辅音。', before:['lyric-prosody-stage','french-word-boundary-route'] },
  'cadence-workshop': { area:'score', focus:'辨识欺骗终止与终止回避：分开标记预期到达与本句收束，听低音与高声部证据。', before:['harmony-forge','form-archive'] },
  'transmission-stages': { area:'culture', focus:'沿走廊穿门分别就座，比较雅乐三管与能乐随拍的独立教学模型；两室预览不计分。', before:[] },
  'concert-hall': { area:'pulse', focus:'通过两组打击乐练双声部节奏，再用预备拍指挥七拍子。', before:[] },
  'rhythm-crossroads': { area:'pulse', focus:'探索不同循环和分组，看节奏如何变化并在同一周期相遇。', before:['concert-hall'] },
  'score-pavilion': { area:'score', focus:'读高低音五线谱，弹响空间琴键，分别核对音高和相对起音。', before:[] },
  'harmony-forge': { area:'score', focus:'移动四声部的音高，从属和弦走向主和弦，听辨进行是否自然。', before:['score-pavilion','ear-observatory'] },
  'counterpoint-gallery': { area:'score', focus:'在两条旋律轨道上逐拍处理进行方向和声部关系。', before:['harmony-forge','score-pavilion'] },
  'motif-studio': { area:'score', focus:'用动机加工编辑短句，比较音乐材料怎样保持身份又发生变化。', before:['score-pavilion','harmony-forge'] },
  'form-archive': { area:'score', focus:'从多个乐句组装段落结构，用试听检验回归与对比。', before:['motif-studio','score-pavilion'] },
  'acoustics-lab': { area:'sound', focus:'观察可听的驻波、谐波和激发位置之间的关系。', before:[] },
  'ear-observatory': { area:'sound', focus:'在听辨练习和不提示答案的测验之间切换。', before:['acoustics-lab'] },
  'mix-control-room': { area:'sound', focus:'在简化混音环境中处理清晰度与平衡，试听参数改变的后果。', before:['acoustics-lab','orchestra-stage'] },
  'orchestra-stage': { area:'stage', focus:'换座、移八度、独奏与混合四组声音，检验音区和遮蔽。', before:['harmony-forge','ear-observatory'] },
  'transposition-theatre': { area:'score', focus:'在实音与记谱之间切换，核对移调乐器的音高。', before:['score-pavilion'] },
  'modulation-station': { area:'score', focus:'比较不同调性的和声功能，听辨调性转换的落点。', before:['harmony-forge'] },
  'evidence-vault': { area:'culture', focus:'对照模拟档案和录音，判断不同材料能支持哪些历史主张。', before:[] },
  'vocal-stage': { area:'stage', focus:'用器乐回放比较英语短句的重音、延音与气口；不评估真实声乐技巧。', before:[] },
  'improv-session': { area:'stage', focus:'为听到的短句做即兴应答，练习节拍与动机衔接。', before:['motif-studio'] },
  'conducting-lab': { area:'stage', focus:'以预备拍与手势提示组织排练入口。', before:['concert-hall','rhythm-crossroads'] },
  'adaptive-score': { area:'sound', focus:'让配乐随行动区变化，听辨增减声部与切换音乐段落的区别。', before:['mix-control-room'] },
  'teaching-studio': { area:'field', focus:'根据乐句练习选择反馈与下一步教学行动。', before:[] },
  'inner-voice-chamber': { area:'sound', focus:'从双声部音响中分辨较低声部的音高与独立起音。', before:['ear-observatory'] },
  'koto-release-studio': { area:'culture', focus:'比较拨前松开与拨后松押，用同一次起音回到原音；止音会截短发声。', before:['koto-press-studio','koto-room'] },
  'koto-lineage-gallery': { area:'culture', focus:'在展台重建《春の海》与《六段》的具名资料；分清作品、演奏版本、出版时间与仍未知的来历。', before:['koto-room','japanese-genre-cue-archive'] },
  'koto-practice-corridor': { area:'culture', focus:'沿长廊到押弦、松押或史料台，先听本地示意，再明确决定是否入课。走到门口不记为学习完成。', before:['koto-press-studio','koto-release-studio','koto-lineage-gallery'] },
  'koto-press-studio': { area:'culture', focus:'选练习弦、按拨弦时间安排弱押或强押，再听预押和拨后押的不同音高轨迹。', before:['koto-room','string-bamboo-exchange'] },
  'koto-room': { area:'culture', focus:'在简化的筝柱模型上比较弦音配置和音高，了解模拟的边界。', before:['ear-observatory'] },
  'orchestration-desk': { area:'stage', focus:'重新安排室内乐乐器的角色与音域，比较不同配器。', before:['orchestra-stage'] },
  'timbre-theatre': { area:'sound', focus:'盲听两组音响，分辨音色与织体的变化。', before:['ear-observatory'] },
  'meter-engine': { area:'pulse', focus:'重组不对称拍号，独立放置重音并验证拍组结构。', before:['rhythm-crossroads'] },
  'sonata-gallery': { area:'score', focus:'在呈示、发展与再现间追踪主要材料及其调性。', before:['form-archive'] },
  'two-hand-lab': { area:'score', focus:'保持左手低音脉冲，同时读右手切分与延音线。', before:['score-pavilion'] },
  'tempo-trajectory': { area:'pulse', focus:'跟随渐快或渐慢的伴奏，在乐句开始时入场。', before:['concert-hall','conducting-lab'] },
  'historical-phrase-lab': { area:'culture', focus:'以库普兰 1717 原始出处核对不等时奏法的例证与适用边界。', before:['evidence-vault'] },
  'dominant-lab': { area:'score', focus:'解决副属和弦的临时导音及七音，比较主音化与转调。', before:['harmony-forge','modulation-station'] },
  'interpretation-studio': { area:'culture', focus:'盲听同一乐句的速度轮廓，比较时长并导出 MIDI。', before:['historical-phrase-lab'] },
  'tempo-witness-archive': { area:'culture', focus:'把手稿、印刷与演奏录音分开放置；更换节拍单位后，试听同一节奏实际走多快。', before:['historical-argument','interpretation-studio'] },
  'functional-keyboard': { area:'score', focus:'为固定旋律配功能低音，处理转位、连接及音域。', before:['score-pavilion','harmony-forge'] },
  'spelling-studio': { area:'score', focus:'给单簧管和圆号写移调分谱，区分等音、调号与书写。', before:['transposition-theatre'] },
  'inner-hearing-lab': { area:'sound', focus:'在真正的静默后填写续句音高与八度。', before:['ear-observatory'] },
  'guide-tone-chamber': { area:'score', focus:'让 ii–V–I 三音和七音分别以最小距离解决。', before:['harmony-forge','dominant-lab'] },
  'breathing-score': { area:'stage', focus:'在小型总谱定位换气、换弓或持音冲突，并试听修订。', before:['orchestration-desk'] },
  'meter-lock': { area:'pulse', focus:'让五拍闸桥在 2+3 与 3+2 之间换组，独立击打新主拍。', before:['meter-engine','concert-hall'] },
  'entrance-gallery': { area:'stage', focus:'从多声部总谱找指定乐器下一次入口，区分延音与新起音。', before:['score-pavilion','conducting-lab'] },
  'arrangement-atelier': { area:'stage', focus:'把同一主题交接给另一组室内乐手，保留实音、起音和时值。', before:['orchestration-desk','functional-keyboard'] },
  'version-scanner': { area:'culture', focus:'对照 BWV 846 三个历史原件，用证本和小节位置证明差异。', before:['historical-phrase-lab','evidence-vault'] },
  'soundcheck-observatory': { area:'sound', focus:'区分数字峰值 dBFS 与虚拟声压记录；判断证据能支持什么。', before:['mix-control-room','acoustics-lab'] },
  'development-workbench': { area:'score', focus:'用移位、截取、跨小节扩大将短动机写成六小节发展段。', before:['motif-studio','form-archive'] },
  'rights-archive': { area:'culture', focus:'核对真实录音的演者、出处与单项许可，导出可复查记录。', before:['evidence-vault'] },
  'restoration-bench': { area:'sound', focus:'处理两段授权钢琴录音中的教学噪声与爆音，导出可复核 WAV。', before:['mix-control-room','rights-archive'] },
  'technique-gallery': { area:'culture', focus:'在四段具名历史作品中找出实际技法和首次出现拍位。', before:['version-scanner','form-archive'] },
  'piping-provenance': { area:'culture', focus:'用爱尔兰 ITMA 记录匹配风笛录制场合与原始出处。', before:['evidence-vault','rights-archive'] },
  'tie-engraving': { area:'score', focus:'把弱拍起音写成跨拍或跨小节连音，避免重新起音。', before:['score-pavilion','meter-engine'] },
  'compressor-studio': { area:'sound', focus:'在实测数字样本上辨别压缩阈值、比率与拐点。', before:['mix-control-room','soundcheck-observatory'] },
  'contour-relay': { area:'sound', focus:'盲听上行、下行与同音，区分相同轮廓和严格移调。', before:['ear-observatory'] },
  'pivot-composition': { area:'score', focus:'给固定低音写枢纽和弦和新调确认终止。', before:['modulation-station','guide-tone-chamber'] },
  'resonance-forge': { area:'sound', focus:'分声试听并盲辨大、小、减、增三和弦。', before:['ear-observatory','harmony-forge'] },
  'swing-studio': { area:'pulse', focus:'在等长拍内移动反拍小车，听均分与摇摆。', before:['concert-hall','meter-engine'] },
  'syncopation-workshop': { area:'pulse', focus:'在固定四四拍上重构离拍起音与跨拍持续。', before:['tempo-trajectory','tie-engraving'] },
  'hemiola-bridge': { area:'pulse', focus:'保留固定三拍谱与起音，把两组三拍重组为三组两拍，再回到下一小节第一拍。', before:['compound-tide','rhythm-crossroads'] },
  'compound-tide': { area:'pulse', focus:'在六八拍听两个附点四分音符大拍，比较三四拍与六等击。', before:['rhythm-crossroads','meter-engine'] },
  'pulse-chamber': { area:'pulse', focus:'在四个等长拍内分别组装均分击点，保持无缝循环。', before:['concert-hall','meter-engine'] },
  'brass-breath-studio': { area:'stage', focus:'为铜管短句保留气口，不移动受保护的合奏入口。', before:['breathing-score','entrance-gallery'] },
  'contrast-workshop': { area:'score', focus:'为固定 A 段写对比 B，并让原主题准时回归。', before:['form-archive','development-workbench'] },
  'showcase-journey': { area:'stage', focus:'串联听轮廓、写连音及室内乐改编，在当前标签页继续同一路线。', before:[] },
  'rehearsal-annex': { area:'stage', focus:'走过隔音门，在练习桌比较木管换气，再到另一侧座位做合唱试听；两项都不计分。', before:[] },
  'reed-breath-bridge': { area:'stage', focus:'听两位木管手错开换气，修正不该有的断音，同时保留固定谱上的共同休止。', before:[] },
  'choir-tuning-loft': { area:'stage', focus:'从不同试听席比较合唱同度与八度的音准，给一个声部写相对补偿而不移动参考。', before:[] },
  'festival-workshop': { area:'field', focus:'在有限场地、人员与预算下排出节目，并区分演出、排练和直播的素材用途。', before:[] },
});

// Reviewed course vocabulary for registered rooms only. Store these in the
// search normalizer's canonical form so no alias needs per-room normalization.
export const DUAL_CLOCK_ANNEX_ALIASES = Object.freeze([
  'midi 与采样双时钟台','midi与采样双时钟台','双时钟交班台','midi 與採樣雙時鐘台',
  'midi audio dual clock','midi sample dual clock','dual clock handoff',
]);

export const PRODUCTION_ANNEX_TITLES = Object.freeze({
  dualClock:'MIDI 与采样双时钟台',
  hybridPackage:'MIDI＋PCM 同源交班包',
  hybridReceiving:'同源交班包收件核验',
});

// Separate whole-query captions for rooms that share the original public door.
// Canonical aliases use ASCII +: the search normalizer's NFKD folds fullwidth
// ＋ to + without splitting it or equating it with a space.
const PRODUCTION_ANNEX_CAPTIONS = Object.freeze([
  Object.freeze({title:PRODUCTION_ANNEX_TITLES.dualClock,aliases:DUAL_CLOCK_ANNEX_ALIASES}),
  Object.freeze({title:PRODUCTION_ANNEX_TITLES.hybridPackage,aliases:Object.freeze([
    'midi+pcm 同源交班包','midi+pcm同源交班包','midi 与 pcm 同源交班包','同源 midi+pcm 交班台',
    'midi pcm hybrid delivery','hybrid midi pcm handoff',
  ])}),
  Object.freeze({title:PRODUCTION_ANNEX_TITLES.hybridReceiving,aliases:Object.freeze([
    '同源交班包收件核验','交班包收件核验','hybrid receiving desk','hybrid package receiving',
  ])}),
]);

const EXACT_ANNEX_SEARCH_ALIASES = Object.freeze({
  'lyric-prosody-stage': Object.freeze([
    '双元音尾滑音轨','双元音','英语双元音','英文双元音','雙元音','英語雙元音','英文雙元音',
    'diphthong','diphthongs','english diphthong','english diphthongs',
  ]),
  'reed-clef-rehearsal': Object.freeze([
    '双簧换管桥','英国管','英國管','英国管换管','双簧管换英国管',
    'english horn','english horn doubling','cor anglais',
  ]),
  'two-hand-lab': Object.freeze([
    '多谱号键盘缩编台','多谱号键盘缩编','多譜號鍵盤縮編',
    'open score keyboard reduction','mixed clef keyboard reduction',
  ]),
  'bowing-rail-studio': Object.freeze([
    '单音震音接力台','单音震音','單音震音','measured tremolo','unmeasured tremolo',
  ]),
  'cadence-workshop': Object.freeze([
    // Both terms locate a comparison exercise, not interchangeable labels.
    '乐句共享接点台','乐句共享接点','樂句共享接點','phrase overlap','phrase elision',
  ]),
  'listening-experiment': Object.freeze([
    '同均值分布台','同均值分布','相同均值不同分布',
    'same mean different distribution','onset error distribution',
  ]),
  's06-production-handoff': Object.freeze([
    '原创制作三站','加录交班台','推子前后派送台','同原点分轨交班','同原点分轨交班台',
    'overdub handoff','pre fader send','post fader send','pre post fader send','aligned stem delivery',
    ...PRODUCTION_ANNEX_CAPTIONS.flatMap(({aliases})=>aliases),
  ]),
});

const SEARCH_ALIASES = Object.freeze({
  'six-four-fork': Object.freeze(['终止四六','经过四六','cadential six four','passing six four']),
  'enharmonic-pivot': Object.freeze(['同音异名转调','德国增六转调','enharmonic modulation','enharmonic pivot']),
  'neapolitan-bridge': Object.freeze(['拿坡里六和弦','降二级大三和弦','neapolitan sixth','neapolitan chord']),
  'horn-stop-studio': Object.freeze(['hand stopping','stopped horn','echo horn','圆号闭塞','圆号半塞']),
  'bunraku-cue-evidence': Object.freeze(['文乐接场','义太夫','文楽','ソナエ','オクリ','Bunraku cue','Gidayu']),
  'shamisen-tuning-studio': Object.freeze(['本調子','二上り','三下り','niagari','sansagari','honchoshi']),
  'metric-pivot-deck': Object.freeze(['metric modulation']),
  'ring-sideband': Object.freeze(['ring modulation']),
  'sample-fold': Object.freeze(['aliasing','奈奎斯特']),
  'masking-control': Object.freeze([
    '信号检测','信号检测论','信號偵測理論','signal detection','signal detection theory',
    'signal detection criterion','同时掩蔽','simultaneous masking',
  ]),
  'functional-keyboard': Object.freeze(['预现音','先现音','anticipation']),
  'rhythmic-scaling': Object.freeze([
    '时值扩张','时值缩减','节奏增值','节奏减值','節奏增值','節奏減值','rhythmic augmentation','rhythmic diminution',
  ]),
  ...EXACT_ANNEX_SEARCH_ALIASES,
});

const AREA_IDS=new Set(DISTRICTS.map(({id})=>id));
export const ATLAS_ROOMS_PER_PAGE=6;

export function atlasRooms(manifest) {
  const raw = [];
  const ids = new Set(), files = new Set();
  for (const entry of manifest ?? []) {
    if (!entry || !/^[a-z][a-z0-9-]*$/.test(entry.id) || !/^[a-z][a-z0-9-]*\.html$/.test(entry.file) ||
      typeof entry.title !== 'string' || !entry.title.trim() ||
      ids.has(entry.id) || files.has(entry.file) || entry.id === 'learning-atlas' || entry.file === 'learning-atlas.html') continue;
    ids.add(entry.id); files.add(entry.file); raw.push(entry);
  }
  return raw.map(({id,file,title,area})=>{
    const meta = Object.hasOwn(DESCRIPTIONS,id) ? DESCRIPTIONS[id] : null, specialized=SPECIALIST_BY_ROOM.get(id);
    return { id,file,title,area:meta?.area ?? (AREA_IDS.has(area) ? area : 'field'),
      focus:meta?.focus ?? specialized?.focus ?? '打开这间已登记的工作室，查看练习及其评估说明。',
      before:(meta?.before ?? []).filter((candidate)=>ids.has(candidate)),
      ...(Object.hasOwn(SEARCH_ALIASES,id) ? {searchAliases:SEARCH_ALIASES[id]} : {}),
      ...(specialized ? {specialist:{id:specialized.track,title:specialized.trackTitle,terms:specialized.terms}} : {}) };
  });
}

const searchText=(value)=>String(value??'').normalize('NFKD').replace(/\p{M}/gu,'')
  .toLowerCase().replace(/♯/g,'#').replace(/♭/g,'b').replace(/[-‐‑–—_/·]+/g,' ').replace(/\s+/g,' ').trim();
const names=new Map(DISTRICTS.map(({id,name})=>[id,name]));
const queryPhrase=query=>searchText(String(query??'').slice(0,120));

export function isDualClockAnnexQuery(query) {
  return typeof query==='string' && DUAL_CLOCK_ANNEX_ALIASES.includes(queryPhrase(query));
}

export function productionAnnexSearchCaption(query) {
  if(typeof query!=='string')return null;
  const phrase=queryPhrase(query);
  return PRODUCTION_ANNEX_CAPTIONS.find(({aliases})=>aliases.includes(phrase))?.title??null;
}

// An exact optional-practice search can label a matching parent room. This
// does not select that room, alter district filtering, or add another route.
export function exactAnnexSearchRoom(query) {
  if(typeof query!=='string')return null;
  const phrase=queryPhrase(query);
  return Object.keys(EXACT_ANNEX_SEARCH_ALIASES)
    .find(id=>EXACT_ANNEX_SEARCH_ALIASES[id].includes(phrase))??null;
}
// A complete alias can locate a room; individual alias words cannot be
// mixed with another alias or the existing title/ID/focus search fields.
const matchesQuery=({text,aliases},phrase,terms)=>aliases?.includes(phrase)||terms.every(term=>text.includes(term));
const matchScore=({title,id},terms)=>terms.reduce((n,t)=>n+(title.startsWith(t)?5:title.includes(t)?4:id.includes(t)?3:1),0);

function searchableRoom(room) {
  const title=searchText(room.title),id=searchText(room.id);
  const text=searchText([title,id,room.focus,names.get(room.area),room.specialist?.id,room.specialist?.title,room.specialist?.terms,String(room.rank??'').padStart(2,'0')].join(' '));
  const aliases=Array.isArray(room.searchAliases)?room.searchAliases.slice():null;
  return {room,title,id,text,aliases};
}

export function searchAtlas(rooms,query) {
  const phrase=queryPhrase(query);
  if(!phrase)return [];
  const terms=phrase.split(' ');
  return rooms.flatMap(room=>{
    const item=searchableRoom(room);
    return matchesQuery(item,phrase,terms)?[{room,score:matchScore(item,terms)}]:[];
  }).sort((a,b)=>b.score-a.score||(a.room.rank??0)-(b.room.rank??0)).map(({room})=>room);
}

// The roster and its order are snapshotted at construction. Searchable fields
// and rank are read then, or on the room's first eligible nonempty query with
// lazy:true. For example, a district predicate can exclude rooms without ever
// normalizing them. Results are the original room references. Rebuild for a
// changed catalog, or use searchAtlas for mutable or one-off inputs.
export function createAtlasSearchIndex(rooms,{ranked=true,lazy=false}={}) {
  function compile(room) {
    const item=searchableRoom(room);
    if(ranked)item.rank=room.rank??0;
    return item;
  }
  const candidates=[];
  rooms.forEach(room=>candidates.push({room,item:lazy?null:compile(room)}));
  return (query,acceptsRoom)=>{
    const phrase=queryPhrase(query);
    if(!phrase)return [];
    const terms=phrase.split(' ');
    const matches=[];
    for(const candidate of candidates){
      if(acceptsRoom&&!acceptsRoom(candidate.room))continue;
      const item=candidate.item??=compile(candidate.room);
      if(!matchesQuery(item,phrase,terms))continue;
      matches.push(ranked?{room:item.room,rank:item.rank,score:matchScore(item,terms)}:item.room);
    }
    return ranked?matches.sort((a,b)=>b.score-a.score||a.rank-b.rank).map(({room})=>room):matches;
  };
}

export const blankAtlas = () => ({ last:null, visits:[], bookmarks:[], rehearsals:[] });

export function readAtlas(value, rooms) {
  const detected = new Set(rooms.map(({id})=>id));
  let parsed;
  try { parsed = typeof value === 'string' ? JSON.parse(value) : value; } catch { return blankAtlas(); }
  if (!parsed || typeof parsed !== 'object') return blankAtlas();
  const valid = (list)=>Array.isArray(list) ? [...new Set(list.filter((id)=>detected.has(id)))] : [];
  const visits=valid(parsed.visits);
  return {
    last:visits.includes(parsed.last)?parsed.last:visits[0]??null,
    visits,bookmarks:valid(parsed.bookmarks),rehearsals:valid(parsed.rehearsals),
  };
}

export function updateAtlas(previous, action, id, rooms) {
  const state=readAtlas(previous, rooms);
  if (action==='clear') return blankAtlas();
  if (!rooms.some((room)=>room.id===id)) return state;
  if (action==='opened') return { ...state, last:id, visits:[id,...state.visits.filter((x)=>x!==id)] };
  const key = action==='bookmark' ? 'bookmarks' : action==='rehearsal' ? 'rehearsals' : null;
  if (!key) return state;
  return { ...state, [key]:state[key].includes(id)?state[key].filter((x)=>x!==id):[id,...state[key]] };
}

// The map presents one bounded court at a time. Global numbers come from
// registration order, so appending rooms never renumbers existing portals.
export function makeAtlasDistricts(rooms) {
  const byArea=new Map(DISTRICTS.map(({id})=>[id,[]]));
  rooms.forEach((room,index)=>byArea.get(AREA_IDS.has(room.area)?room.area:'field').push({...room,rank:index+1}));
  return DISTRICTS.flatMap((district)=>{
    const members=byArea.get(district.id),pages=[];
    if(!members.length)return [];
    for(let offset=0;offset<members.length;offset+=ATLAS_ROOMS_PER_PAGE){
      const chunk=members.slice(offset,offset+ATLAS_ROOMS_PER_PAGE),page=pages.length;
      pages.push(chunk.map((room,slot)=>{
        const row=Math.floor(slot/3),column=slot%3,length=Math.min(3,chunk.length-row*3);
        return {...room,area:district.id,x:(column-(length-1)/2)*5.25,z:5.5+11.3*row,page,color:district.color};
      }));
    }
    return [{...district,count:members.length,pages}];
  });
}

export function placeRooms(rooms) {
  return makeAtlasDistricts(rooms).flatMap(({pages})=>pages.flat());
}
