# 低音加线桥 · M446

在交响总谱工房的低音换席台之后打开这项独立选练。左边是一张低音谱号分谱卡；右边是在**普通低音谱号**上给总谱写下同一音的实音示意。实际操作要先在空间谱架选线或间，再选择无升降、降或升，最后核对当前草稿。选位置只是草稿动作，不等于已经答对。键盘或无画布路径给出同一线间坐标，不以音名替答。

## 两张卡的来源和答案

两张卡分别借用 [M445 的潮库回声第 1 音、弦组独撑第 2 音](bass-octave-desk.md) 的原谱与低八度音身份；这次只用每张卡的**一个音**，没有新增曲目、时值、节奏、缩谱或录音。试题指定的设备仅用于这个单音演示，不沿用 M445 原工单的候补名单与编制限制，也不会因此获得 M445 回执。

| 卡片 | 分谱写音 | 总谱目标实音 | 关键对照 |
| --- | --- | --- | --- |
| 延伸低音 | C1 延伸配置的低音提琴：写 C2，在下第 2 加线 | C1（MIDI 24），下第 5 加线的下一间；只绘 5 条下加线 | C1 恰好到达此配置下限，C♭1（MIDI 23）不在范围；B♯0 与 C1 同为 MIDI 24，但字母、八度标号和线间位置不同 |
| 同音异谱 | B♭0 配置的倍低音管：写 E♭2，在下第 1 加线 | E♭1（MIDI 27），下第 4 加线的下一间；只绘 4 条下加线 | D♯1 仍是 MIDI 27，且也不低于下限，但在下第 5 加线上，不是保留 E 与降号的实音拼写 |

谱表从下向上的五线是 G2、B2、D3、F3、A3，低音谱号两点夹住自下第 4 线 F3。底线算 0，邻接的线／间各相隔一个自然音级；下方加线出现在 −2、−4 等位置。把写音降低一个八度需要向下移七格、MIDI 减 12，并保留原字母和升降符号。间上的音只用到该间上方的最近一条下加线，不多画下一条。

这里分别判定 **实音音高**（是否同一个 MIDI 数值）、**实音拼写**（是否同一个线间格和升降量）、**这套设备的最低音约束**（是否不低于明确下限）。同 MIDI 的改拼可以音高正确而仍不通过。合法候选只包含 −13 至 +8、0 与单升单降；无调号、同小节延续、还原前音、重升重降、谱号转换、实际调律及演奏反应均不在系统里。全程静默；MIDI 数值是等音比较读数，不播放、不生成听辨、演奏或设备验证回执。

## 依据

- Chelsey Hamm 在 [Open Music Theory 2：Reading Clefs](https://viva.pressbooks.pub/openmusictheory/chapter/clefs/) 与 [Notation of Notes, Clefs, and Ledger Lines](https://viva.pressbooks.pub/openmusictheory/chapter/notation-of-notes-clefs-and-ledger-lines/) 说明低音谱表的线间位置及下加线不得超过所写音的位置；本软件选定固定普通低音谱号与有界坐标，并非通用排版器。
- [Open Music Theory 2：Half Steps, Whole Steps, and Accidentals](https://viva.pressbooks.pub/openmusictheory/chapter/half-and-whole-steps/) 与 [American Standard Pitch Notation](https://viva.pressbooks.pub/openmusictheory/chapter/aspn/) 区分临时升降号、同音异名与字母所属八度。这一格保留写音拼写，是单音换成实音谱的工单规则，不规定真实乐曲在任何调性环境都不能改拼。
- [Indiana University：Ben Jensen 的低音提琴示范](https://isfee.music.indiana.edu/leftHandFingeringB) 给出低八度发声及 E 弦延伸的 C 低限。[Vienna Symphonic Library：倍低音管](https://www.vsl.co.at/academy/woodwinds/contrabassoon) 给出普通低音谱号记谱比实际高一八度；[Wilhelm Heckel：倍低音管](https://heckel.de/en/instrumente/contrabassoon/) 说明钟口可改变最低音，包括本关使用的 B♭0。低限是具名设备条件，不推广到所有同类乐器。以上均为参考链接，未导入外部谱例、图片或录音。

## 复验

在干净、独立的 checkout 记录目标提交、Node 和两个引擎版本，保留源码、构建版原始输出和退出码。以下假定本地已安装可用的 Playwright 及目标引擎，并填写实际二进制路径。

```sh
git rev-parse HEAD
git status --porcelain
node --version
node --test test/bass-ledger-bridge.test.js
node --test
npm run build
export NODE_PATH=/path/to/qa/node_modules
CHROMIUM_BIN=/path/to/chromium
WEBKIT_BIN=/path/to/webkit/pw_run.sh
for dir in "$PWD" "$PWD/dist"; do
  QA_STATIC_DIR="$dir" QA_BROWSER=chromium BROWSER_EXECUTABLE="$CHROMIUM_BIN" \
    node qa/bass-ledger-bridge.cjs
  QA_STATIC_DIR="$dir" QA_BROWSER=webkit BROWSER_EXECUTABLE="$WEBKIT_BIN" \
    node qa/bass-ledger-bridge.cjs
done
```

单元夹具验证全部 132 种工单、位置与升降量组合；浏览器夹具验的是本次登记的输入、谱面与状态路径。Linux WebKit 不是 macOS Safari 或 iOS；这些证据不补进历史累计运行，也不代表教材完备、学习成效或真人实技。
