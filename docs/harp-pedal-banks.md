# M366 · 竖琴踏板配弦台

## 本科背景与乐器规则

[Berklee CM-231 · Instrumentation and Score Preparation](https://college.berklee.edu/courses/cm-231) 提供本科乐器法与总谱制作背景；[Juilliard 竖琴本科](https://www.juilliard.edu/music/instruments/harp/harp-bachelor-music) 提供专业训练背景，不表示本练习是任一院校的指定作业。配弦规则依据竖琴家 Felice Pomeranz 的 [Writing for the Harp](https://www.berklee.edu/news/writing-harp) 和 Mark Gotham 的 [Pitch Properties of the Pedal Harp, §§2.2–2.5](https://mtosmt.org/issues/mto.16.22.4/mto.16.22.4.gotham.html)。

本台只抽取现代双动踏板竖琴的两组中央音区。一个字母的踏板有降、还原、升三个档位；在这里，同名字母的两层弦同步改变，而不是每根弦各自带升降开关。实琴的较低踏板位置会缩短同组弦的有效弦长、升高音。场景的运动是结构示意，不是琴体尺寸或真实踏板手感。

## 固定谱面、等音实音和反例

| 原创工单 | 目标实际音高 | 同一个字母升档的反例 | 在本题限定踏板中保留低音 |
| --- | --- | --- | --- |
| 引导 | C4 + C♯5，MIDI 60 + 73 | C 踏板升档使 C4 也升为 C♯4（61） | C 还原档，D 降档；实际选择 C4、D♭5 |
| 独立换谱 | F4 + F♯5，MIDI 65 + 78 | F 踏板升档使 F4 也升为 F♯4（66） | F 还原档，G 降档；实际选择 F4、G♭5 |

斜视弦架的两层共用一组踏板状态；拨动一个档位，观察相关弦在两层的变化和其写法／实际音高，再分别选择给低音和高音发声的弦。按核对才反馈：即使选择了可行的踏板档，也不能把没选到的等音弦当成正在发声。画布不可用时，原生控件保留等价操作。两个工单各保留自己的草稿，选择、换卷和核对不自动播放。

本课只核对固定踏板状态下两条实音线，不断言实际曲目只有一种配弦方案。不模型化整琴两端、滑奏、动态踏板变化、脚法、余音变档、手距或实际演奏能力。音色为原创合成，不引用商业录音，也不以软件测试作为真人听辨或学分证明。

## 复跑

```sh
node --test test/harp-pedal-banks.test.js
node qa/harp-pedal-banks.cjs
node qa/harp-pedal-banks-pcm.cjs
node build.mjs
QA_STATIC_DIR="$PWD/dist" node qa/harp-pedal-banks.cjs
```

浏览器脚本使用外部安装的 Playwright。用 `QA_BROWSER=chromium` 或 `QA_BROWSER=webkit` 指定引擎，需要时用 `BROWSER_EXECUTABLE` 指向该引擎可执行文件。两轮各核对 441 种完整草稿。PCM 试验以字面实音和固定边界独立重算；同一个实音应有相同的合成试听，不据此推定真实琴弦同音色。
