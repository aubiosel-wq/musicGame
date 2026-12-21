# M346 固定版本浏览器回归：首轮最终回执

2026-12-21 JST。**291 项均已执行并留下终态回执：290 通过、1 项证据不完整、0 项未运行。整轮未获通过。** 没有夹具断言失败、超时、信号退出或执行错误的终态回执；这不意味着唯一不完整项已通过，也不是合并主干的结论。

## 核对对象

| 项目 | 核对值 |
| --- | --- |
| 源码 | [M346 `7ba29316616035be03daaf99df37e7bced286f38`](https://github.com/aubiosel-wq/musicGame/commit/7ba29316616035be03daaf99df37e7bced286f38) |
| Git tree | `7aacc4794a34cffd2bccbbe5da69b48efd79e391` |
| 构建内容摘要（SHA-256） | `f7e58baa54779d4cd32888847798b5fe157ad8281f89dc86b161cf7b44ef7184` |
| `plan.json` SHA-256 | `e0d70cdbd3d30084e2d4c5d160656568a0c2e6ec2147822903156cb634f062f7` |
| 驱动探针 | Linux x64，Chromium headless shell **151.0.7922.34**，Node **24.24.0**，Playwright **1.62.1**；Chromium 启动器 SHA-256 `e11fc9ce65c96313476f7ee9844b6fb6a9220fb048693cfe9eee00acf4170a9f` |
| 最后一批 | 14:52 JST；执行器退出码 **1**，`status: "not-tested"`，`notRun: []`，`firstRed: null`。该次调用的 `processed: 1` 只计最后一批，全程计数在 `counts`；最后一批 stdout SHA-256 `b3feeb3d668e62562e7b7ffd0b43a8b6fabe61df7174ee88d6c5d64b04d64da6`。 |

按该提交的 `qa/run-all.cjs --list-fixtures` 核对：有序计划和 291 条启动、终态及原始日志一一匹配；逐条复算日志字节数和 SHA-256。187 个场景教室中，**186/187 的全部指定夹具通过**；唯一未能确认的是 `stem-null-studio`。另有 13 项校园级或未映射到单间教室的脚本，它们已计入 291 项，不加到教室数。这里的「通过」指夹具有有效的退出码 0，不是所有旧夹具都使用同一个浏览器，也不承诺夹具内部没有跳过不支持的子用例。

## 首次不完整记录

- 索引 **217**（从 0 计），`stem-null-studio.cjs`（音轨相消工坊）。原始 `000217.result.json`：`status: "incomplete"`，`exitCode: null`，`signal: null`，理由 `Checkout changed during browser review; do not certify this run`。该分批调用退出 **2**。回执文件 SHA-256：`cbfa36cfab7c1b99c7c5af46823f7c883a442bff11aa298ce42e78790eb855f4`。
- [M346 夹具第 18–19 行](https://github.com/aubiosel-wq/musicGame/blob/7ba29316616035be03daaf99df37e7bced286f38/qa/stem-null-studio.cjs#L18-L19) 将下载放入 checkout 的 `browser-downloads/`，留下九个未跟踪文件。[Git 快照第 5–10 行](https://github.com/aubiosel-wq/musicGame/blob/7ba29316616035be03daaf99df37e7bced286f38/qa/browser-review-provenance.cjs#L5-L10) 包含未跟踪文件，[第 30–34 行](https://github.com/aubiosel-wq/musicGame/blob/7ba29316616035be03daaf99df37e7bced286f38/qa/browser-review-provenance.cjs#L30-L34) 比对前后状态；[执行器第 321–325 行](https://github.com/aubiosel-wq/musicGame/blob/7ba29316616035be03daaf99df37e7bced286f38/qa/run-review-shard.cjs#L321-L325) 在后置核验失败时写入不完整状态。存档这批生成文件、确认同一 checkout 干净后，续跑原计划其余项目；不改写索引 217 的首次结果。
- 原始 `000217.log`（873 字节）SHA-256：`05eec8f17e88c1a41cb7769182673b1ae90d5c9af0d54957ae7d12fbe2f33ffc`。子脚本输出 48 kHz 合成音频证据及七份 WAV 摘要；子脚本打印的内容不是冻结结果通过的证明。它也不证明游戏功能出现了回归。
- M346 索引 101 `arrangement-atelier.cjs` 有退出码 0 的正式回执；该结果不改写 [M341 的原始失败和 M343 的不完整记录](browser-review-evidence.md#已记录的独立跑次)。

## M351 定向修复：独立记录，不回填

[M351 `571b9c1664c535455cee15d081dcb894c8f9581b`](https://github.com/aubiosel-wq/musicGame/commit/571b9c1664c535455cee15d081dcb894c8f9581b) 只调整夹具和测试，将下载隔离于 checkout 与服务目录之外。验收于本地提交 `5ce7830d0a2a2acc7d0f71946e362d6a4a0f7e8d` 执行，其 tree `fec2799788a2274a265c2de890c1beeaa2af4ec3` 与 GitHub 提交相同。下表是两个**各自独立、每个仅含一个脚本**的 `scope: "selected"` 记录，均为退出码 0：

| 环境 | 定向计划 SHA-256 | 日志 SHA-256 |
| --- | --- | --- |
| Linux Chromium 151.0.7922.34 | `0500b4f41abe8729ddc4998db1adb7e8f0191a26e075fd914604ef79d191fb52` | `05eec8f17e88c1a41cb7769182673b1ae90d5c9af0d54957ae7d12fbe2f33ffc` |
| Linux WPE WebKit 26.5 | `a89af5c5c9a6846c527a7e69014d8ef05bafa11ba0632f18ddf1f617b89fd727` | `754042ef487564713353978de4a7f33d06851071d028c58caaa49d77a7073a37` |

Chromium 的原始夹具日志与 M346 索引 217 字节一致；WPE 版本字段不同，但七份导出 WAV 摘要与其余音频检查字段一致。旧记录仍是 **290/291**，不能拼成 291/291。这两次也不构成任何版本的 WebKit 全量回归。

## 独立复跑与复核

以下从已有可读取该仓库的本地克隆出发，只创建审查员自己的隔离 checkout 和证据目录。先配置测试用 Playwright 依赖与 Chromium 启动器（示例环境变量为审查员路径）；确保测试端口空闲（原跑次端口 6946）；当旧夹具从 Playwright 自带目录启动浏览器时，需安装对应浏览器并配置 `PLAYWRIGHT_BROWSERS_PATH`。每次新尝试须建新的证据目录。环境和绝对路径参与计划摘要，独立复跑即使结果相同也可能产生不同的摘要。

```sh
commit=7ba29316616035be03daaf99df37e7bced286f38
git worktree add --detach ../musicgame-review-m346 "$commit" || exit 1
cd ../musicgame-review-m346 || exit 1
test "$(git rev-parse HEAD)" = "$commit" || exit 1
test "$(git rev-parse 'HEAD^{tree}')" = 7aacc4794a34cffd2bccbbe5da69b48efd79e391 || exit 1
test -z "$(git status --porcelain --untracked-files=all)" || exit 1
npm run build || exit 1
evidence=$(mktemp -d "$(cd .. && pwd -P)/m346-evidence.XXXXXXXX") || exit 1
node qa/run-all.cjs --list-fixtures > "$evidence/inventory.json" || exit 1
export QA_BROWSER=chromium QA_PORT=6946
export NODE_PATH=/absolute/path/to/playwright-dependencies
export BROWSER_EXECUTABLE=/absolute/path/to/chromium-headless-shell
node qa/run-review-shard.cjs --dir "$evidence/frozen-run" --max-fixtures 12
```

重复最后一条时使用同一证据目录和环境，每批另存 stdout、stderr、退出码。需要复现索引 217 时，另用新证据目录加 `--fixture stem-null-studio.cjs`；在 M346 出现工作树变动时，先保存原始日志和终态、核对只新增了该夹具的下载物，再把已确认的生成物移出隔离 checkout。不要改忽略规则、用宽松命令代替严格核验，也不要清理用户工作目录。在另一个隔离 checkout 检出并构建 M351，用同一命令加 `--max-fixtures 1 --fixture stem-null-studio.cjs`，Chromium 与 WPE 分开新建证据目录并各用正确的启动器。

已有授权取得的原始证据副本时，可从含 M352 工具的 checkout 只读复核，无需重开浏览器：

```sh
node qa/review-receipt-summary.cjs /absolute/path/to/copied-m346-receipts \
  --expect-manifest e0d70cdbd3d30084e2d4c5d160656568a0c2e6ec2147822903156cb634f062f7
```

对已知 M346 证据包，**只读汇总工具**预期退出 **3**（`not-tested`、一项不完整），和**原始运行器**在最后一批退出 **1**并不冲突。若核对原始包的整体字节，在其根目录用文件名的 ASCII 升序排列 `plan.json` 和 291 组 `.start.json`、`.result.json`、`.log`（不含锁与释放记录），每行写成 `<sha256><两个空格><文件名><LF>`，清单 SHA-256 为 `ffcc06b28f0e221bfe3a0b8b4f735a73f63779347570279a47b628a4d0333bd1`。摘要是原始文件的对照值，不是签名或来源真实性证明；本页不包含完整原始证据包，也不把表格当作独立重跑。这不是对 [M338 外审基准](https://github.com/aubiosel-wq/musicGame/commit/cbb76da4a656a14b2ba9cd4bee181be6b8a14357) 的更换。实机 macOS Safari/iPhone、教师和学生验收、完整本科专业覆盖及 3A 质量仍未由本回执验证。
