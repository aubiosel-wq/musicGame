// Discovery labels for playable rooms. This index never supplies an award.
const f=Object.freeze;
const path=(id,title,aim,rooms)=>f({id,title,aim,rooms:f(rooms.map(([id,focus,terms])=>f({id,focus,terms})))});
export const SPECIALIST_PATHS=f([
 path('S01','键盘与合奏','先分辨各声部，再在不中断的排练中处理不同入口。',[
  ['horn-stop-studio','用手位与相对指法补偿保持写定实音，分开核对音色和音高。','圆号 F 圆号 手塞 半塞 全塞 移调 实音 偏高 偏低 stopped horn echo horn'],
  ['vibraphone-damping-studio','比较槌头只止一条音与全局清音，保持其他音条的和声延音。','颤音琴 打击乐 槌头 止音 踏板 共鸣 延音 Vibraphone'],
  ['guitar-sustain-atelier','在同一段实际播的谱中写弦、品和停止点，让按谱留响的低音不被后来的同弦起音切断。','吉他 余音 延音 留响 止音 弦占用 复调 低音 同弦'],
  ['guitar-voicing-workshop','用不同弦和品位得到同一配位，分开检查可发声、八度和最低音转位。','吉他 指板 弦 品位 配位 和弦 转位 实音 EADGBE'],
  ['keyboard-voicelab','听三声部并分别核对实音、起音与时长。','三声部 功能键盘 键盘演奏 Web MIDI'],
  ['sostenuto-select-studio','固定同一段琴键，比较三角琴中踏板选留、右踏板延留与不踩踏板。','钢琴 中踏板 右踏板 选择性延音 sostenuto 保持 截止'],
  ['pedal-practice-corridor','沿练习长廊走到中踏板或右踏板琴房；入口不带入旧草稿。','钢琴 练习 长廊 接续 联动 选留 踏板 右 中'],
  ['figured-bass-workshop','冻结两条外声，在实际四声部中写多解的内声。','数字低音 四声部 键盘 和声 导音'],
  ['damper-pedal-rail','写触点来辨别手仍按住的音与踏板余音。','钢琴 延音 踏板 和声污染 触点'],
  ['temperament-tribunal','实际调节赫兹并对照纯比和平均律产生的分音。','调律 分音 拍频 纯律 平均律'],
  ['jazz-comping-stand','写实际爵士伴奏声部并给固定主奏保留安静窗口。','爵士 配音 伴奏 切分 独奏 合奏'],
  ['reed-clef-rehearsal','在保留实际音高前提下校正单簧管移调与大管换谱号。','木管 单簧管 双簧管 大管 低音谱号 次中音谱号 分谱'],
  ['ensemble-residency','同一首排练中辨别候选入口和实际入场。','驻场 合奏 持续排练 单一传输'],
  ['interpretation-rehearsal-pair','两间模拟声学空间里排练同一短谱。实际写入局部速度、重音和收音，听过两个草稿再核对证据。','器乐 音乐诠释 排练 收音 反射 重音 节奏 performance interpretation rehearsal articulation acoustic'],
 ]),
 path('S02','声乐与舞台','把歌词、谱上动作和合作者的发声时机分开。',[
  ['opera-pit-handoff','把自由宣叙的收束与乐池谱点分开，验证同一写法经过复排仍能进入定拍唱段。','歌剧 乐池 宣叙 唱段 开拍 弱起 Opera recitative pit cue'],
  ['sightsinging-pitch-studio','根据给出的首音逐音唱谱，只在主动开启的本地采样中核对音高与八度。','视唱 唱名 练耳 单声部 首音 音高 八度 麦克风'],
  ['sightsinging-phrase-studio','读静态短谱，分开核对音位、起收与实际采样到的休止。','连续 视唱 练耳 短谱 音高 起音 收声 休止 麦克风 无麦'],
  ['phrase-gallery','顺着原创谱处理三句进出，给其他声部留下空间。','声乐 乐句 唱词 句末 力度'],
  ['italian-stop-diction-studio','在固定歌谱上安排 /t/ 与 /tt/ 的闭塞时长；本题长、短各一次释放，下一元音仍落在写定拍点。','意大利语 声乐 咬字 辅音 闭塞 双辅音 起音 元音 Italian diction gemination'],
  ['italian-phrase-link-studio','在选定的连读惯例下，比较 a tavola 与 la tavola 的词间闭塞，保持下一元音准时落拍。','意大利语 声乐 咬字 词间 跨词 双辅音 连读 Italian syntactic gemination'],
  ['aria-prosody-studio','用写定谱位练意大利多音节词重音与同音上的元音交接；真实演唱参考独立试听。','意大利歌剧 古咏叹调 声乐 词重音 元音 咬字 连读 aria diction Italian prosody'],
  ['german-lied-underlay','对准谱面起音标记词的音节，在同一轨上分开判断词重音和谱音长短。','德语 艺术歌曲 词谱 唱词 重音 音节 对谱 Lied underlay'],
  ['german-lyric-bridge','在两个词版本里标对元音，保持跨小节连音并给辅音安排交接。','德语 声乐 艺术歌曲 元音 连音 国际音标 IPA Lied'],
  ['lyric-prosody-stage','不改变原旋律，比较不同音节边界和词义重心。','唱词 重音 延展 语意 重读 melisma'],
  ['duet-blocking-studio','保持原谱，对照两种不能遮词或挡道的走位。','二重唱 走位 视线 舞台 合作'],
 ]),
 path('S03','作曲与配器','用新材料写声部与结构，再听改稿为什么产生差别。',[
  ['trombone-slide-studio','给同名音选把位与分音，比较真正的一次连续滑音与两端都对但跨分音的写法。','长号 把位 滑管 滑奏 分音 连续 滑音 管弦 配器 trombone glissando'],
  ['violin-unison-handoff','给两桌弦乐排分奏到归齐，分开辨认持续的弓、三次新起奏和指挥提示。','弦乐 小提琴 分奏 归齐 同度 延音 起奏 指挥 Divisi Unison'],
  ['violin-divisi-studio','让四个虚拟乐手分别承担一个或两个音，再分开检查可奏性、实际分配与声音。','小提琴 弦乐 双音 分奏 声部分配 Divisi Double Stop'],
  ['bound-part-spread','比较第一页从左或右开始，决定哪道页界要动手，并把读谱时点与合奏提示分开。','双面 对开 装订 翻页 分谱 左右页 合奏'],
  ['part-page-turn-studio','保持声部原谱不动，在分谱上选页界并重算换页到读谱的真实时间。','分谱 翻页 排版 休止 读谱 起音 版面 管弦'],
  ['suspension-workshop','写真的延留与逐级解决，拒绝同音重起。','延留 延音 对位 四种对位 解决'],
  ['spectral-voicing-studio','用实际音区与有正负的音分搭四个分音，听出平均律写法的残余拍频。','频谱 频谱作曲 分音 谐波 音分 拍频 spectral voicing Grisey CM-312'],
  ['phase-walk-studio','在两个循环轨上写提前量并锁住最终速度，听出同终点的突然跳转为什么不是渐进移相。','移相 极简 过程 技法 写作 循环 相位 minimalism phase Reich CM-312'],
  ['row-mirror-gallery','按真实顺序写十二格，经试听比较反行与逆行反行。','音列 十二音 反行 倒影 逆行 逆行反行 音级 作曲 serialism'],
  ['quartet-expression-room','为四条分谱选演奏符号并试听，导出四个真实谱部。','配器 四重奏 断奏 连奏 MusicXML'],
  ['development-editor','发展并再现一个八小节动机，保留两个可比较的版本。','动机 作曲 曲式 移调 增值 相对节奏'],
  ['large-form-rehearsal','亲自搭两版十六小节配器、保持实音和结构，再复听真实局部对比。','配器 长曲式 再现 十六小节 两版 A/B 局部证据'],
 ]),
 path('S04','邦乐与世界音乐传习','分清具名传统、记谱约定与同样的音高；虚拟乐器不替代实技。',[
  ['shamisen-tuning-studio','在具体三弦模型中只改指定弦，并比较相同开放弦不能证明调弦相同。','三味线 三弦 本調子 二上り 三下り 调弦 开放弦 日本 邦乐 shamisen tuning honchoshi niagari sansagari'],
  ['javanese-gong-cycle','在两层环轨区分周期终锣与结构分句，从保留窗判断下一轮的入点。','爪哇 甘美兰 终锣 分句 再入 colotomic gongan Java'],
  ['adi-tala-entry-court','用卡纳提克八拍手势定位循环，再分别找入拍和跨环后的全新起音。','卡纳提克 印度 阿迪 塔拉 循环 细分 入拍 samam eduppu tala'],
  ['japanese-genre-cue-archive','分别操作管絃的持续层与地歌手事的歌声留白，并标明资料缺损。','邦乐 雅乐 管絃 地歌 手事 文献 同意 休止'],
  ['koto-release-studio','按住弦时先拨，再让音高沿原声回落；明确区分松押、提前松开与止音。','箏 筝 邦乐 松押 押し放し 留响 回落 止音'],
  ['koto-lineage-gallery','重建两份作品的具名档案和台上岗位、辨明器乐改编与没有确切年代的传承。','筝曲 邦乐 春之海 六段 伝承 版本 改编 三曲 宫城道雄 koto lineage provenance'],
  ['koto-practice-corridor','沿同一条排练长廊分别听押弦、松押，再到与档案有关的文献台；只比较本地示意。','筝 邦乐 长廊 排练 空间 押弦 松押 筝曲 传承 koto practice corridor'],
  ['koto-press-studio','在固定筝柱旁安排押手和拨弦，分开听已押好的高起音与同弦余音的连续升高。','箏 筝 邦乐 押手 弱押し 強押し 拨后抬音 变音'],
  ['shakuhachi-notation-room','在限定的具名入门惯例中读竖谱、按五孔并区分重新起音。','日本音乐 尺八 竖谱 五孔 邦乐'],
  ['string-bamboo-exchange','对照不同乐器的符号和实际音高，标出无法对音的例子。','箏 筝 尺八 调弦 对音 弦号 五孔'],
 ]),
 path('S05','音乐学与研究','把材料、比较条件、研究结论和未知项分开。',[
  ['listening-experiment','把目标线索同干扰项分开，建立试听顺序并核对实际样本。','音乐学 实验设计 试听 配平 随机 对照'],
  ['historical-argument','在谱位和录音时间中留下反证；没有记录的部分保留未知。','历史论证 音乐学 谱位 对证 反证 截尾'],
  ['tempo-witness-archive','对读贝多芬第九交响曲速度文献，辨别数字、记谱单位缺失与后来演奏录音。','贝多芬 第九 交响曲 速度 节拍器 史料 版本 手稿 录音 Beethoven tempo sources'],
  ['interpretation-pleading-room','用不同声部的谱位支持两种读法，再隔离收音或力度验证。','演绎 美学 辩读 证据 收音 力度 声部'],
  ['goldberg-return','对齐两次归来的相同谱段，不把全曲时长直接当局部速度。','哥德堡 巴赫 配对 速度 同曲 版本'],
 ]),
 path('S06','制作与影视配乐','在画面、声音和空间之间留可重放的证据。',[
  ['intersample-peak-lab','在采样点与过采样重建中分别找最高点，核对为什么同样的采样峰值不一定留出同样的余量。','真峰值 峰间重建 样本 采样 过采样 dBTP 音频交付'],
  ['loudness-delivery-booth','对同峰值的独立节目测整段响度，确认采样余量并说明何时必须返工。','节目响度 采样峰值 LUFS dBFS 增益 广播母带 交付 返工'],
  ['spotting-room','配分镜、定命中点，并让对白窗口真的安静。','影视 配乐 画面 台词 对白 命中 spotting'],
  ['screen-motif-atelier','为不同的镜头改写同一主题，保留音程身份，让末音起音对准动作。','主题 动机 原创 两镜 对画 配乐 影视 转调 移调 leitmotif'],
  ['early-field','移动听位与墙面，核对一阶反射和有效试听。','声学 反射 滤波 前后对比 干声 湿声'],
  ['sync-conform-lab','用两个时钟的板点区分固定偏移、漂移和跳变。','双源同步 漂移 时码 校正 conform'],
  ['stem-null-studio','精确到采样地重建分轨与总轨，检查互相抵消掩盖的错误。','合轨 分轨 静默 极性 采样 null test'],
  ['picture-conducting-stage','贴画面设计换拍和速度，再真实触发允许的三次入场。','影视 指挥 换拍 速度图 拍点 tempo-map'],
  ['s06-production-handoff','在锁画版本上核对帧位和静默，分清可接力与暂停。','锁画 交接 版本 帧位 暂停'],
  ['branch-score-studio','编配乐事件的量化和优先级，验证转场、取消与一次性短句。','互动 选择 动态配乐 分支 短句 量化'],
 ]),
 path('S07','音乐教育与社区','反馈从实际音乐片段出发，复核不能让学习者只记答案。',[
  ['evidence-rehearsal-desk','判读虚构乐句的错误证据，选等价的新复核。','教学 反馈 无障碍 证据 再教'],
  ['pop-band-rehearsal','修订两段真实调度低音，比较准备示范和在目标段同步示范的区别。','音乐教育 流行 乐队 低音 示范 独立 合奏 ME-326'],
  ['rehearsal-equity','制作两套等价谱并分配给不同小组，保留未确认偏好。','教学 等价材料 双谱 多组 无障碍'],
  ['community-rehearsal','让不同参与者用同一节拍协作，区分决定权、录制拒绝和公开待确认。','社区 共奏 无障碍 协商 参与者 同意 拍点'],
 ]),
 path('S08','产业与交付','模拟署名、版本、依赖和成本决策，不进行真实发布。',[
  ['release-handoff','在新停场和预算约束下重排母带、分轨及署名校读。','产业 交付 母带 录音 分轨 排程 预算'],
  ['media-identity','共同声轨不等于同一媒体档案；已核音乐视频再次转码也不用换档。','ISRC 音乐视频 同声异档 资产类型 声轨 编目 母带'],
  ['catalog-identity','比较转码、翻唱与有证据的重混，分别归档作品关联与录音身份。','编目 作品 录音 编码 元数据 ISRC ISWC 翻唱 重混 MB-335'],
  ['royalty-reconciliation-room','分开核对作品和录音两种台账，保留待证或重复记录。','版权 版税 对账 凭证 对照 待证'],
  ['curation-walk','为同一节目实际走行为无台阶、低噪及可及支持设计的两条动线。','策展 观众 动线 坡道 低噪 字幕 预算 故障'],
 ]),
]);
export const SPECIALIST_BY_ROOM=new Map(SPECIALIST_PATHS.flatMap(path=>path.rooms.map(room=>[room.id,
 f({...room,track:path.id,trackTitle:path.title})])));
export function openSpecialistPaths(registry){
 const known=new Set(registry.map(({id})=>id));
 return SPECIALIST_PATHS.map(({rooms,...path})=>({...path,rooms:rooms.filter(({id})=>known.has(id))}))
  .filter(path=>path.rooms.length>0);
}
