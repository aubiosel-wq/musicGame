# M448 · 浏览器引擎覆盖与旧房间夹具迁移

浏览器驱动探针成功启动指定引擎，不等于后续每一个夹具都使用该引擎。旧夹具可能写死 `chromium.launch`，即使运行计划记录的是 WebKit；把 WPE 的可执行文件交给 Chromium 驱动也不是一次有效的 WebKit 游戏实测。本轮以具体夹具的原始回执、实际启动类型、浏览器版本和进入房间证据区分这些情形。

## 保留原始抽查与失败

- M446 固定提交 `5120301a493d97452413efedd09cdab7b146a8db`，每个引擎选测 24 项（425 项计划夹具中其余 401 项未选）：Chromium 151.0.7922.34 为 24/24；WPE WebKit 26.5 为 23/24。两个引擎均做过 217 场景、四种宽度的加载检查和 55 条旧入口检查，但这不代表完整玩法测试。
- WPE 未通过的 `adaptive-score.cjs` 是启动失败：夹具调用 Chromium 驱动，WPE 拒绝了 `--disable-field-trial-config`，没有进入旅途配乐台。首跑原始日志 SHA-256 为 `38c441c87af4eb9e055007d248673eaf907ccafd0597854f1d362d6a7400c9d6`。后来的新运行不回填这次 23/24。
- M447 固定提交 `d9b1e1925b3fe8835f6598b36f3432141052a3b7`，单独对另外两项旧夹具用原生 WPE 重新查证。两项都在相同的 Chromium 参数上报错并退出 1，均未进入玩法。它们不是上面 M446 24 项抽查的补记，也不是对房间有游戏故障的判断。

| 原夹具 | M447 WPE 出错阶段 | 原始日志 SHA-256 |
| --- | --- | --- |
| `qa/orchestra-stage.cjs` | Chromium 驱动误接 WPE，房间未打开 | `7c87c9574430a5fe2571c0550f3bdcc444deb34ddebd6841bd10c51593809d9b` |
| `qa/mix-control-room.cjs` | Chromium 驱动误接 WPE，房间未打开 | `e5fcf326e1366cf233b6e03484b8680ad8a43565398604b1f4121bb4a747adae` |

该两项固定运行清单 SHA-256 是 `eb268fe77c2da14576a90c691300c0f215efe8177bde85e732dafe1d992ac276`。这里只列出逐项验证过的事实，不由关键词扫描推出整个仓库的浏览器覆盖数。

## 相邻已检验的对照

同一 M447 固定提交另测 `adaptive-score-commitment.cjs` 和 `m415-adaptive-threshold-route.cjs`。它们明确分别启动 Chromium 或 WebKit，不以外层驱动探针代替。

- WPE 两项源码首跑都通过；Chromium 首跑 1/2。未通过的 `adaptive-score-commitment.cjs` 已到达实际音频采样，但小节一窗口只收到 9,376 / 9,504 个样本，缺少 128 帧。这是采样证据不完整，不是启动失败或已证实的游戏故障。原始日志 SHA-256 为 `84a53945675f269cebb561a5eeb647624a211c049271faac94b4eecab8f337d3`。另一次相同字节的计划独立复跑 2/2；原记录保留。两引擎的有效证据均包含 48 kHz 下尚未到达的已排定小节被停止，观察窗口的 7,680 个样本峰值为零。
- M415 的无声风险路线另用同一基线的真实 `dist/`，两引擎都通过了 320×568 触控和无画布键盘检查；本轮没有把仅走源码服务的 `adaptive-score-commitment.cjs` 标成验证了构建版。

## M448 迁移复验入口

在干净的 M448 checkout 记录实际提交和树，构建后明确传入两个不同引擎的本机二进制。运行日志保存到仓库之外；每次的退出码和原始输出分别保存，不覆盖旧运行目录。

```sh
git rev-parse HEAD 'HEAD^{tree}'
node build.mjs
# 已装 Playwright；填写本地可用的两个目标引擎绝对路径。
export NODE_PATH=/path/to/qa/node_modules
CHROMIUM_BIN=/path/to/chromium
WEBKIT_BIN=/path/to/webkit/pw_run.sh
for fixture in adaptive-score orchestra-stage mix-control-room; do
  env -u QA_STATIC_DIR QA_BROWSER=chromium BROWSER_EXECUTABLE="$CHROMIUM_BIN" node "qa/$fixture.cjs"
  env -u QA_STATIC_DIR QA_BROWSER=webkit BROWSER_EXECUTABLE="$WEBKIT_BIN" node "qa/$fixture.cjs"
  QA_STATIC_DIR="$PWD/dist" QA_BROWSER=chromium BROWSER_EXECUTABLE="$CHROMIUM_BIN" node "qa/$fixture.cjs"
  QA_STATIC_DIR="$PWD/dist" QA_BROWSER=webkit BROWSER_EXECUTABLE="$WEBKIT_BIN" node "qa/$fixture.cjs"
done
```

核对每份回执的 `engine`、实际 `browserType` 和 `version`，以及 `package` 和 `roomSha256`，再核对各房间的玩法门槛。混音室源码版必须由学院入口真的进入（`academyEntry=true`），构建版按既有静态路径从房间直达，记录不同。仅比较 HTML 摘要不能独立证明所有资产来源；固定构建身份由严格运行清单的构建检查另行核对。

本轮另以 M447 原构建和当前源码做了迁移的预跑：排练厅与混音室各在 Chromium 151.0.7922.34、WPE 26.5 的源码及构建资产配置下通过，八次都是原生进房和原门槛通过。排练厅保留原题拒绝、指导／迁移与声像检查；混音室保留进房、位置选取、原高通／延迟和 A/B 表头边界、两关判定、无画布键盘操作。汇总时仍以根线程在固定 M448 候选上的原始验收为准，预跑不是最终候选或全清单验收。

以上属于 Linux 原生浏览器的软件行为证据。WPE WebKit 不是 macOS Safari 或 iOS；进房页和夹具通过都不代表设备、真人学效、全院校课程或 3A 质量验收。
