# M411 弱起回环桥

从「反复谱廊」展开选练。音符的开头、第一完整小节的强拍和回环后重新唱出弱起，不是同一个时间位置。玩家在透视拍桥和原生控件填写首个完整小节到达位置、弱起起拍数法、尾栏长度。草稿试走只重放所选位置，不替玩家修正；分别检查三项判断。

[《Open Music Theory》：Counting in Simple Meter，例 13](https://viva.pressbooks.pub/openmusictheory/chapter/simple-meter-and-time-signatures/) 把弱起从想象中完整小节的尾端开始数，并示范首尾互补是常见写法。两个原创短例明确要求反复时首尾互补。不得用本关的规则倒推任意作品的尾小节，也不把弱起误称为完整小节第一拍。

| 短例 | 拍号及整小节长度 | 开头 / 完整栏 / 尾栏 | 第一个完整小节 / 弱起数法 | 从开头到下一轮弱起 |
| --- | --- | --- | --- | --- |
| 导练 | 4/4，8 个八分格 | 2 / 8 / 6 格 | 经 2 格；从第 4 拍开始数 | 16 格；下一次完整小节在第 18 格位置（自 0 起算） |
| 换例 | 3/4，6 个八分格 | 3 / 6 / 3 格 | 经 3 格；从第 2 拍后半开始数 | 12 格；下一次完整小节在第 15 格位置（自 0 起算） |

计时从首个弱起音记 0。回到原起始拍位不是回到第一拍：导练的原弱起在整栏的第 6 个零基八分格，换例在第 3 个零基格。故意补足尾栏会令循环多走 2 或 3 格，然后从不同拍位折返；只写错数法则不应改变相同草稿的时间长度。这些是按格演练的乐理证据，不是声学测量、真人击拍或视奏评估。

## 如何复验

```sh
node --test
node build.mjs
node qa/run-all.cjs --list-fixtures
QA_BROWSER=chromium BROWSER_EXECUTABLE=/path/to/chromium node qa/pickup-loop.cjs
QA_BROWSER=webkit BROWSER_EXECUTABLE=/path/to/wpe-launcher node qa/pickup-loop.cjs
# 向测试提供 QA_STATIC_DIR="$PWD/dist" 以用构建版复验
```
