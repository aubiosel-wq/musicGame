# M390 · 六八拍潮汐室：从独立标记到匿名对照

原有[首玩路线](first-session-rhythm-route.md)把合奏厅的两条同时进行的声部，衔接到潮汐室里只找一层大拍。M390 在潮汐室补上一个可选的后续：完成引导与三段原有独立标记，最后一段提交通过后，玩家可从结果旁直接进入同一页面已有的盲听组法对照。M389（`381f12dd29f8118ee0321554a584218aeba19eaa`）只有页脚的独立入口；该入口仍可用，不要求先通过练习。错误作答或改动最后一段草稿后，结果旁的入口不可用，直到重新通过。

[Open University §3.8，示例 25](https://www.open.edu/openlearn/history-the-arts/music/an-introduction-music-theory/content-section-3.8)直接对比六个八分音的两种组织：6/8 通常为两个附点四分拍（3+3），3/4 为三个四分拍（2+2+2）。[Puget Sound 乐理教材 §4.4](https://musictheory.pugetsound.edu/mt21c/meter.html)也区分拍数与每拍细分。这里把前一段「已知是 6/8，找大拍」接到「不预设拍型，分别标记两个匿名片段」。两种分组只是[原有合成错例](compound-tide-metric-contrast.md)的边界，不用一次重音推断任意音乐的拍号。

## 复跑与验收边界

从干净候选的 320 × 568 窄屏开始，完整播放每段原素材并用格子标记，检查引导、前两段独立练习、最后一段的错误标记均不显示结果入口。最后一段通过后，用 Enter 主动进入对照：旧试听须停止；对照不自动播放，首次进入不继承原有标记、成绩或试听资格，两个匿名片段必须各自试听和提交。返回应保留原练习的最后一段草稿和结果，并把焦点还给实际使用的按钮（结果旁或页脚）。这些检查不声明同页重新打开会抹去盲听台自己的草稿。

局部浏览器回归：`QA_BROWSER=chromium BROWSER_EXECUTABLE=/path/to/chromium node qa/tide-learning-handoff.cjs`；另以 `QA_BROWSER=webkit` 和相应启动器复跑。用 `QA_STATIC_DIR=/path/to/dist` 指向已单独构建的产物，新旧日志分存。该回归从潮汐室开始，不是整条学院→合奏厅→潮汐室路线的计时验收，不补记历史累计结果或替换 M338 外审基准。未新增房间、课程评分或学习成果，也未证明真人听辨、实体触摸、安装版 Safari 或教学效果。
