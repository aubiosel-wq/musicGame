# M403：指定浏览器与实际启动

本轮仅修订 8 个浏览器夹具的启动参数。显式设置 `BROWSER_EXECUTABLE` 时，Chromium 和 WebKit 都继续传给 Playwright；不设置时仍选默认浏览器。原 Chromium 专用参数、测试断言、计分和发布构建不变。

| 夹具组 | 明确涉及 |
| --- | --- |
| 合奏排练厅 | `concert-hall-entry-blind-demo`、`concert-hall-seven-early-blind`、`concert-hall-seven-bank-visual`、`concert-hall-neutral-frame-cache`、`concert-hall-audio-interruption` |
| 场景与作曲入口 | `showcase-journey-depth`、`composition-study-wing`、`composition-practice-arcade` |

反例对照应固定同一条夹具和引擎：用配套默认浏览器不可用的环境，明确指定能启动预期 WebKit 的可记录启动器。记录实际夹具是否调用显式启动器、启动了什么引擎、是否执行到断言以及退出码。仅验证批量运行器的驱动探针或只对照版本号都不够。对照原 **M402** `ffbebd464383ca618f29a37a7afe379e59b40f48`；新版新证据不得回填旧结果。

以下四项在此次抽查中直接调用 Chromium，未改为 WebKit，也不可计为 WebKit 已测：`concert-hall-poly`、`concert-hall-seven`、`japanese-genre-cue-archive`、`timing-calibration`。最后一项依赖 Chromium 的自动播放启动参数。这个名单不是所有夹具的兼容性表；指定引擎、启动、进入页面、完成行为断言是不同层次。

按[独立复现手册](current-browser-regression-review.md)记录提交、构建、引擎、每项日志及退出码。Linux WPE WebKit 不替代 macOS Safari、iPhone 或硬件性能验收。M338 仍是外审原基准；[M400 的 372/373 首轮](m400-chromium-first-run.md)和 M402 的 WPE 首次游玩时序未验明均保持原口径。
