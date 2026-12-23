# M437 · 双音颤音读谱台

这是「倚音分时台」里的可选练习。三维音轨把颤音主音、相邻上方辅助音和后续固定入点分开。先看给定记号和演奏指示，再写辅助音、首音以及停止位置。试听使用玩家实际选择，不自动修正。先结束会留下空隙，多交替两次会覆盖下一音，但下一音仍按时进入。倚音与颤音共用房间静音和试听通道，一个试听启动前会先停止另一个；不写入新的进度。

| 原创工单 | 主音 | 依语境未加本记号的辅助音 | 本符号指定 | 指定首音 | 颤音窗、固定后续音 |
| --- | --- | --- | --- | --- | --- |
| 引导 | E5 | F5 | F♯5 | 辅助音 | 六格，合 600 ms；G5 固定进入 |
| 迁移 | B4 | C♯5 | C♮5 | 主音 | 八格，合 640 ms；D5 固定进入 |

[W3C MusicXML 4.0 的 trill-mark](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/trill-mark/)区分回放首音等参数；[独立附加变音记号的示例](https://www.w3.org/2021/06/musicxml40/musicxml-reference/examples/accidental-mark-element-ornament/)示范记号可附于装饰音。本关的指定首音、交替数和尾接点都是这两张原创工单的条件，不是各时期通用的颤音演法，不输出 MusicXML，也不评真人触键、指法或诠释。

原房间在两个引擎中都以 320 px 为最小布局宽度；本次在 264 px 窗口仍保持房间和选练可操作。绘图在浏览器通知尺寸改变后分帧刷新，避免切换窗口尺寸时反复触发 WebKit 的布局通知。

复跑：`node --test`、`node build.mjs`、`qa/m437-trill-notation.cjs` 和 `qa/m437-trill-notation-pcm.cjs`；以 `QA_STATIC_DIR="$PWD/dist"` 复跑构建版。另回归倚音分时台原触摸／键盘和 PCM。Linux 浏览器、合成听样与实际演奏或物理音频设备分开。
