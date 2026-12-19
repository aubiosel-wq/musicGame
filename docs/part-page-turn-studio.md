# 演奏分谱翻页台 · 版面与翻页时间不是一回事

**问题。** 版面放得下，不代表演奏员来得及翻到下一页。先把原谱排成三页，分别交出两个页界和计划翻页的时点。随后沿固定谱时钟检查：手何时可以离开乐器、翻完后还有没有时间读下一次起音。即使两个休止的符号看起来一样，速度不同，留出的实际秒数也可能不同。

## 专业来源与边界

- [Berklee CM‑231 Instrumentation and Score Preparation](https://college.berklee.edu/courses/cm-231) 将分谱版面、乐器演奏限制与速度等纳入作曲专业的谱务课程。本关只练其中一个软件可验收的环节，不是对该课程或本科专业的全面认证。
- [MOLA《Guidelines for Music Preparation》](https://mola-inc.org/resources/11631)（[英文 PDF 的 Formatting 节](https://mola-inc.s3.eu-west-1.amazonaws.com/files/mola3/MOLA-Guidelines-for-Music-Preparation.pdf#page=7)）建议给演奏员足够翻页时间，结合速度与乐器技术安排休止。这里独立设计的翻页时长、下一音前的读谱余量和每页容量，都只是本次分谱工单设定，不是 MOLA 的通用秒数，也没有把真实翻页员或电子换页规则等同于这套练习。
- 本关只模拟个人单面页序；不出印刷校样，也不检查正式双面印刷、奇偶页排版、真实乐谱架、实际纸张或乐器动作。软件合成音用于核对固定音符时钟，不用麦克风、不录音，不能代表专业演奏的可行性签署。

## 复核

导练有可移动的两个页界；在一处临界合法解中，计划从第 31 格开始翻页，翻页与再读时间合计 0.9375 秒，正好在第 34 格的原谱提示前就绪。独立题有两处四个八分音符长的休止，实际分别约 0.833 与 1.131 秒；同一份工单的动作和再读需要 0.89 秒，只有后一处留得够。若合奏提示早于自己的下次起音，仍须在提示前就绪。

`node --test test/part-page-turn-studio.test.js` 核对页界、时钟和原谱；`node qa/part-page-turn-clock.cjs` 在两类浏览器的离线音频图核对翻页草稿前后 PCM 一致与连音保持。用 `node qa/part-page-turn-studio.cjs` 实操；这些都是软件证据，不测真实手势时长和纸页物理。

显式打开浏览器打印只打印已经排出的三张单面缩谱。可用 `node qa/part-page-turn-print.cjs` 在 Chromium 软件打印到 PDF 的路径检查（需要 Poppler 的 pdfinfo 与 pdftotext）。未使用真实打印机，也不把三张示意缩谱当作出版级乐谱。
