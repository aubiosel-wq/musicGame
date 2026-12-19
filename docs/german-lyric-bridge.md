# 德语诗歌元音桥 · 软件练习与教学边界

**任务。** 导练的两条舞台轨用同一旋律和时值对照两个词；迁移题的两条谱线用不同音高和起音时点，共用同一记时网格。选择各词首重读音节的 IPA 元音，保留原谱跨小节的持续音，并在临近下一音节的排练窗口里放入辅音提示。朗读时用来区别词义的元音记号并不是改写拍值的指令。引导用 bieten／bitten（[iː]／[ɪ]），迁移用 fühlen／füllen（[yː]／[ʏ]）；换词、音区与时钟，不能照抄前一轮的音位和格号。正字分段用于对谱；不提供整词窄式音标，不要求在弱音节里读出某个固定的 [ə]，也不把双写字母当作两次辅音。

**可核查边界。** 这两段是原创排练材料，不是德语艺术歌曲的权威演唱版本。音色仅表示音高、保持和提示时点，不读词，也不能用来训练或判定真人听辨、口形或发音。允许的辅音提示窗口是两段原谱的排练约定，不是德语歌唱的一条通用时长规则。没有采集录音、调用系统合成语音或嵌入第三方录音。请教师用未见曲目及实际演唱检查音色、词义辨识、发音和辅音处理；这几项不计为软件验收。

## 课程与概念来源

- [悉尼音乐学院 VSAO1212 德语歌唱基础](https://www.sydney.edu.au/units/VSAO1212)（2027 本科教学页面）：LO3 的 IPA 及 LO4 的德语声音体系只用于定位这项极窄的软件练习。LO5 明确涉及真实曲目、课堂和教师，本关不覆盖。[2026 年教学大纲](https://www.sydney.edu.au/units/VSAO1212/2026-S1C-ND-SC#assessment)另外列明了以舒伯特《致音乐》作文本翻译、转写与朗诵准备的任务，实际演唱另评；这不是对 2027 年评核的推断。
- [David Adams, German Diction](https://academic.oup.com/book/44059/chapter-abstract/371955608)（Oxford University Press，2022；核对公开摘要）：德语演唱语音、元音长度、变音符号与 IPA 的教学背景。没有转录书中的练习。
- [Leibniz 德语研究所 Grammis：Quantität](https://grammis.ids-mannheim.de/progr@mm/4822) 及 [Duden 发音符号表](https://www.duden.de/hilfe/aussprache)：德语中元音类别有词义功能，音标和词例不是固定拍值。词义核对 [bieten](https://www.duden.de/rechtschreibung/bieten)、[bitten](https://www.duden.de/rechtschreibung/bitten)、[fühlen](https://www.duden.de/rechtschreibung/fuehlen)、[füllen](https://www.duden.de/rechtschreibung/fuellen)。
- [Temporal Variability and Stability in Infant-Directed Sung Speech](https://epub.ub.uni-muenchen.de/15550/)：婴儿导向的非专业歌唱研究，说明为何不把辅音和元音的相对时长简化成统一规则。不是古典声乐成人样本，未用研究数据拟合本关时点。

## 软件复核

`node --test test/german-lyric-bridge.test.js` 验证词义、谱稿时钟、换拍后的多个合法位置及错误反例。Playwright 环境运行 `node qa/german-lyric-bridge.cjs` 走真实学院入口、触控或指针、无画布表单、书面通过与原声退出；`node qa/german-lyric-bridge-pcm.cjs` 复核两段四条时点代理，并验证跨线不重起、提示声只出现在草稿时点，不改动其余固定谱音。
