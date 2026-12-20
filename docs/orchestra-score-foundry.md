# 交响总谱工房 · M280

用学院已有的原创 16 小节《潮塔》，给 23 个编号席位编排一个具体草稿。这是 [Berklee CM-441](https://college.berklee.edu/courses/cm-441) 的局部练习，不是对交响乐配器欣赏、乐器能力或完整作品的判定。

四个排练段各写主奏、支撑家族与伴奏动作。不同合法分配都必须保留原作 49 个旋律谱音及实际位置，同时把不同家族的交接变成可听、可读的真实更换。两个速度写在第 1、9 小节，即使某席在休止也保留。教室合成的是当前草稿，不是录音、不推断真实乐团的平衡度。

F 调圆号、B♭ 小号与低音提琴的有限写谱任务分别对照真实发声和书写音；错把实音直接写入移调分谱会照实变成另一个音。小号 2 的静默提示写在自己的分谱，来源是另一个正在奏该音的实际席位。它不是收件人的一次新起音；角色来源与实际入奏分别核对。

本地下载包含一份**移调写谱口径**的总谱、23 份同编号独立 MusicXML 分谱和一份清单，全部来自同一个当前稿。对照 [MOLA 总分谱准备指南](https://mola-inc.s3.eu-west-1.amazonaws.com/files/mola3/MOLA-Guidelines-for-Music-Preparation.pdf) 与 [MusicXML 4.0 的移调](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/transpose/)及[提示音](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/cue/)编码。针对此草稿的实际软件试音、格式与应用导入、真人合奏、印刷排版及翻页需要分别验证。无 MIDI 发送，不宣称外部软件可复现本页钹的合成声或是真人试排版本。

已知互操作边界：Verovio 6.4.1 的导入模型保留 P12 的提示音记号，但默认的 MIDI 回放仍会播放提示音。用这一版本主动导出 MIDI 时，可在命令行显式加 `--midi-no-cue`，或在工具包设 `midiNoCue: true`。用两种配器及各自两种提示来源反例（共六套测试稿）的总谱与独立 P12 分谱做 MIDI A/B，按轨道、时间、通道、音高和次数核对按键起音：只有提示音的 note-on 消失，真正的两次小号入场及这两个 MIDI 文件的其他 note-on 不变。不核验力度、音色、结束事件或编辑器界面。此设置只影响这个版本的 MIDI 导出，不修改 MusicXML 或游戏试听。终端的等效选项是 `verovio -f xml -t midi --midi-no-cue -o 12-P12-no-cue.mid 12-P12.musicxml`；本次实际使用 Python toolkit 6.4.1-fbe8f46 生成 MIDI，并未运行独立 CLI。参见 [Verovio 6.4.1 选项定义](https://github.com/rism-digital/verovio/blob/version-6.4.1/src/options.cpp#L1681-L1688)。

Verovio 6.4.1 默认也会把 P18 两个不定音高事件写成 MIDI 0。给独立 P18 的临时 XML 指定 MusicXML 通道 10 和单独的 `midi-unpitched` 50，确实能得到两次 General MIDI 49 号 crash cymbal 的 note-on，这不是悬吊钹原声。但把同一映射加入总谱时，P19–P23 的 80 或 93 个有音高音符也被错误转到打击乐通道，因此正式导出不采用这一近似。游戏与原分谱的悬吊钹不变。格式与谱面导入不等于音频兼容；实际排版软件仍须逐页验收。
