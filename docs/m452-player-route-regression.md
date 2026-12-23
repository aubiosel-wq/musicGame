# M452 · 跨关卡玩家路径复跑

本轮是**补充审查证据**。独立外审仍从 M338 `cbb76da4a656a14b2ba9cd4bee181be6b8a14357` 开始；本轮真实玩法对照对象是 M451 `8392c9b91b7733a19cb4534bded42fc48f577ed3`，tree `6b400b2f6db25850c7a5908774d21b8f306147d9`。M452 只改测试工具和文档，不改任何课程、存档、音频或生产文件。

## 测试工具补强

- `short-viewport-writing-canvas.cjs` 明确沿用所选 Chromium 或 WPE 可执行文件，并加入全局回归清单；用于低音听写及赋格应答各一次真实写入、画布遮挡/触控、回到控件的键盘焦点和高窗口布局。WPE 首轮在进入页面前选错默认 GTK 启动器；不把启动错误误报成玩家中断。两引擎分别检查无画布与强制色彩的键盘写入，并核对浏览器确实启用了对应媒体查询。
- `atlas-viewport-lifecycle.cjs` 继续作为单独的指定构建目录测试，等待自己的监听进程就绪，再报告实际浏览器、服务的 Atlas HTML 及其校验；原 WPE 首轮选错默认 GTK 启动器，进入页面前退出。视口、焦点、离屏暂停及区域热点均是软件观察；触控和缩放不等于实体手机实测。

## 固定版本的定向样本

- 从大厅导航回到学院再前进：两引擎各跑源码与构建包，共 4 次通过。每次都观测到离开前 64 次音源启动；返回后没有恢复发声或增加进度，仅有一次玩家主动书签写入。原夹具没有观察到 BFCache 命中，不用重载结果替代缓存恢复。
- 首次玩家连续任务：两份源码和 Chromium 静态构建的首轮通过（同一页 Hall → Tide → Hemiola → Tide）；WPE 构建首轮未进入后续课堂，夹具在 Hall 的时钟采样不足，原始退出码为 2。Chromium 单独两关源码首轮也有一次键盘时钟见证超出已有 22ms 预算（26.939ms，退出 2）。这两个是证据不完整，不报告完通过，不调宽门槛，不判断玩家输入延迟。
- Atlas 搜索后返回、跨标签页意图、选练返回（M417/M425/M436）：两引擎各跑源码与构建包，12 次通过。返回焦点、过期选择和书签不等于学习完成。
- 自适应配乐（M353）只跑源码。Chromium 首次录得 9,376/9,504 帧，窗口内缺 128 帧 `[72320,72448)`，证据不完整，未到 PCM 音高核验；同一提交独立复跑取得连续样本并通过。WPE 首次通过。首轮记录 SHA-256 `111bdf11a3243ed579c33591e8f706662c473b316000d09d30a915f18404a461`；不推断游戏播放有错，也不回填首轮。
- 同原点分轨交班（M443）：两个引擎的源码与静态构建各通过。每轮 6 次实际本地下载，两案例的 ZIP 身份相同，相对于同一原点重建的音轨整数残差不超过 1 LSB；不是 DAW 或实际设备兼容。
- 虚构许可时窗（M450）：两个引擎的源码和构建包均单独通过，同样长却属于错误渠道的范围不计分。
- 两个窄窗夹具 WPE 首次退出时未进入产品：写入测试日志 SHA-256 `e510d6a1eccc8dc5dfe8b9777e25fd7f49b1e184433135a40eebed616b7a5438`；Atlas 视口日志 SHA-256 `238486957cb03b2847e6e42af2f65c2c99c6b93b6c111980d3ceab5b653e4382`。新版在其它相同条件下保留原测试要求。

## 怎么复跑

在隔离的 Git checkout 固定待验 SHA 和 tree，运行 `node --test`、`node build.mjs`，记录 `node qa/run-all.cjs --list-fixtures` 的实际字节。分别选真实 Chromium、WPE WebKit 的 launcher，设置 `NODE_PATH` 以使用已安装的 Playwright。保留原始输出、退出码、目标 SHA、tree、引擎/版本、源码或构建模式；首次失败后使用新证据目录。

```sh
export QA_BROWSER=webkit BROWSER_EXECUTABLE=/path/to/WPE/pw_run.sh
export QA_PORT=19046
node qa/run-review-shard.cjs --dir /absolute/new/evidence \
  --max-fixtures 2 --fixture academy-drawer-keyboard.cjs \
  --fixture short-viewport-writing-canvas.cjs
QA_STATIC_DIR="$PWD/dist" node qa/academy-drawer-keyboard.cjs
QA_STATIC_DIR="$PWD/dist" node qa/atlas-viewport-lifecycle.cjs
```

改成 Chromium 时，新开证据目录并明确设置 Chromium 可执行文件。本轮 Linux Chromium 151.0.7922.34、WPE WebKit 26.5 不是 macOS Safari／iPhone。M452 构建与 M451 的 1,517 文件逐字节一致。清单 217 间教室、431 条计划，不是 431 条已通过，不替代历史整轮、本科专业总覆盖率、真实学习效果或 3A 验收。
