# M424 · 空弦泛音双节点

这是「吉他余音接续台」的可选自然泛音练习。先选空弦、再到立体弦轨选择一个给定比例的轻触点、最后写下预期音区。两个合法触点要指向相同泛音。预选没有写入；试听由玩家主动开始，只由写下的弦和触点决定，不会按玩家预报的音高发声。

- 在标准调弦 G3 上，理想弦长的 1/3 和 2/3 对应最低兼容模态 n=3，频率为 G3 空弦的三倍，接近十二平均律 D5（约高 1.96 音分）。
- 在 A2 上换成 1/4 和 3/4，两处的最低兼容模态均为 n=4，得到 A4。中点的**最低**兼容模态是 n=2；中点也兼容 n=4 等偶数模态，不应说中点排除所有更高泛音。
- 这里不是用力按弦缩短有效弦长。图中比例以理想振动弦长为准，不把节点标记当某把真琴上的精确位置或指法考核。

物理依据：[OpenStax §16.6](https://openstax.org/books/university-physics-volume-1/pages/16-6-standing-waves-and-resonance)与 [UNSW 音乐声学的弦振动说明](https://phys.unsw.edu.au/~jw/strings.html)；空弦音名和编号可对照 [Yamaha 乐器指南](https://www.yamaha.com/en/musical_instrument_guide/acoustic_guitar/mechanism/mechanism002.html)。合成试听只展示低阶兼容模态与少数倍频，不预测琴体共振、力度、弦刚性、左右手技巧或实际泛音强度。

复跑：`node --test`、`node build.mjs`，以及 `qa/guitar-harmonic-nodes.cjs`、`qa/guitar-harmonic-nodes-pcm.cjs`。生产构建设置 `QA_STATIC_DIR="$PWD/dist"`。原余音训练另以 `qa/guitar-sustain-atelier.cjs` 和 `qa/guitar-sustain-pcm.cjs` 回归。48 kHz 离线数字样本与浏览器交互不等于真实乐器或实体设备验收。
