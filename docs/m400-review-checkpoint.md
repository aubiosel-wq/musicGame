# M400 审查点：固定原基准，另验后续 62 个提交

**先审 M338，再决定是否审 M400 的补充差量。** 本页不替换原外审基准，不建议把整个审核分支一次合入。结论只给到经过复核的提交或一组明确变更；不合并、不建 PR、不改 GitHub 引用或 Vercel、不部署、不切换或覆盖用户的 Mac 工作区。只在审查员自己的隔离克隆、回环服务及全新浏览器上下文中运行。

## 1. 固定三个对象及完整差量

| 用途 | Commit | Tree |
| --- | --- | --- |
| 原主干 | `dee8b9b068e5a088f794c72e9934a294709816d1` | `7e25a6beba444eab9bee428b1916080b999265f6` |
| **原外审：M338** | `cbb76da4a656a14b2ba9cd4bee181be6b8a14357` | `54eff1f7ef1974c180094a16b1d03e5c236340c0` |
| 可选补充：M400 | `cf7aa3aaed068fa22a94104916ac8c8b3e508bb4` | `b2a201354e42f158157e6c9bf4f2525f0abd63ca` |

在独立的**完整历史**克隆验证下表；若已授权核对运行时的 GitHub 分支，另外记录 `git ls-remote origin refs/heads/main refs/heads/review-musicgame-3d-01` 而不替换上述端点。浅克隆可能算出错误的分叉或找不到祖先；遇到 `git rev-parse --is-shallow-repository` 为 `true` 时，只能报告已取得的端点树对比，不能据它报告祖先或提交数。

| 两端 | Merge base | 左/右独有提交 | 不检测重命名的不同路径（A/M） |
| --- | --- | ---: | --- |
| 原主干 → M338 | 原主干 | 0 / 314 | **2,025**（2,013 / 12） |
| M338 → M400 | M338 | 0 / 62 | **504**（436 / 68） |
| 原主干 → M400 | 原主干 | 0 / 376 | **2,461**（2,449 / 12） |

最后一行不是前两行相加；新增文件随后可能又被修改。不要把网页 Compare/API 返回的文件列表当全量：原基准实际改动涉及 `test/` 285 条、`qa/` 411 条以及 `vercel.json`，补充差量另有 `test/` 62 条、`qa/` 127 条。如果范围来自网页列表，先用 Git 名单重新核对遗漏。

在隔离的完整克隆根目录运行以下命令（不检出用户分支、不改远程）：

```sh
set -eu
main=dee8b9b068e5a088f794c72e9934a294709816d1
m338=cbb76da4a656a14b2ba9cd4bee181be6b8a14357
m400=cf7aa3aaed068fa22a94104916ac8c8b3e508bb4
test "$(git rev-parse --is-shallow-repository)" = false
test "$(git rev-parse "$main^{tree}")" = 7e25a6beba444eab9bee428b1916080b999265f6
test "$(git rev-parse "$m338^{tree}")" = 54eff1f7ef1974c180094a16b1d03e5c236340c0
test "$(git rev-parse "$m400^{tree}")" = b2a201354e42f158157e6c9bf4f2525f0abd63ca
audit=$(mktemp -d)
audit=$(cd "$audit" && pwd -P)
for span in "main-to-m338 $main $m338" "m338-to-m400 $m338 $m400" "main-to-m400 $main $m400"; do
  set -- $span
  printf '\n%s\n' "$1"
  git merge-base "$2" "$3"
  git rev-list --left-right --count "$2...$3"
  git diff --no-renames --name-status "$2" "$3" > "$audit/$1.tsv"
  awk -F '\t' '{s[$1]++} END {for (k in s) print k,s[k]}' "$audit/$1.tsv" | sort
done
git log --reverse --format='%h %s' --ancestry-path "$m338..$m400" > "$audit/m338-to-m400-commits.txt"
git worktree add --detach "$audit/original" "$m338"
git worktree add --detach "$audit/supplement" "$m400"
printf 'Audit directory: %s\n' "$audit"
```

M338 需要跑自己的原版 `npm test`、`npm run build`、`node qa/run-all.cjs --keep-going`；别把新版 `--list-fixtures`、分批运行器或修复复制过去。新版之前的专门入口（如首次游玩动线）单列。若用户另授权本地只读核对，分别记录本地工作树 HEAD、分支和修改状态，不以远端 Git 值推断本地已同步，也保留本地未提交修改。

## 2. 冻结 M400 软件计划，不把名单变成结果

在干净的 `$audit/supplement` 执行：

```sh
cd "$audit/supplement"
test "$(git rev-parse HEAD)" = "$m400"
test -z "$(git status --porcelain=v1 --untracked-files=all)"
node qa/run-all.cjs --list-fixtures > "$audit/m400-inventory.json"
node - "$audit/m400-inventory.json" <<'NODE'
const bytes = require('node:fs').readFileSync(process.argv[2]);
const { plannedFixtures, rooms } = JSON.parse(bytes);
const assigned = new Set(Object.values(rooms).flat());
console.log(require('node:crypto').createHash('sha256').update(bytes).digest('hex'));
console.log({ total: plannedFixtures.length, roomIds: Object.keys(rooms).length,
  assigned: assigned.size, unassigned: plannedFixtures.filter(name => !assigned.has(name)).length });
console.log(rooms['bunraku-cue-evidence'], rooms['japanese-genre-cue-archive']);
NODE
```

预期原始清单 SHA-256 是 `34bf1b13ed8741b88bca254ea8372abb66428db74a49ab0638ad1d32b32171fd`：373 个夹具；216 个房间 ID；347 个指定到房间的夹具；26 个校园级或未指定到单室的夹具。只有该房间**全部指定夹具通过**才可报房间玩法通过；巡检可开页不计作 216 房间玩法通过。例：新文乐房间须同时跑 `bunraku-cue-evidence.cjs` 与 `bunraku-cue-evidence-entry.cjs`；反向入口所在的剧种档案另有 `japanese-genre-cue-archive.cjs` 与 `m360-genre-evidence.cjs`。

按[新版复现手册](current-browser-regression-review.md)保留每次运行的提交、tree、构建摘要、完整清单、引擎版本、命令、逐项日志、stdout/stderr、退出码。M400 的 WPE 首轮校园巡检曾在加载页面前失败：`qa/smoke-field-studies.cjs` 对 WebKit 未用传入的启动器。应归类为启动/验收工具缺口，不是已证实的场景故障；后续修订树上的通过也不回填 M400。M400 的抽样和未跑项须分别列出；只对实际跑过的目标报告通过。旧夹具可能自行选择引擎；入口探针不为每个夹具证明实际引擎。严格运行可核验构建闭包，但源码服务路径不能代替构建包实玩。

| 分开的既有证据 | 此页的用法 |
| --- | --- |
| [M346 首轮](m346-cumulative-browser-result.md)：290/291 通过，1 证据不完整，0 未运行 | 后续修复或重试不补写该轮。 |
| M371 `e7f0a40ffd682f906110f6e5bf27f872cc568310`：新版手册里的 330 项**计划** | 不把计划页写作 M371 全跑。 |
| M372 `0c0ead2ca8ac68bb9b36a350d7142d778c20412f`，tree `30294f812da6892e6f785947af022546603c845c`：历史 Linux Chromium 151.0.7922.34 严格回执 330/330，198/198 房间全部指定夹具通过 | 核对当时汇总 `inventorySha256=5b47ce37954595549252ccd64e45dc146ff4cbac3975862ec816c0ef133376cc`、`build=10a1adf0fc50cfe0768b132739ef2ceb0a2d11e760642e9f46654fd9c574b0e3`；不能移作 M400 的 373 项结果。没有原回执时标注未独立核实。 |

**M400 跨版存档独立复跑（不计入 373 项）：** 从原主干和 M400 各自的精确构建出发，Chromium 151.0.7922.34、WPE WebKit 26.5 的 `save-release-continuity.cjs` 首轮退出均为 0；旧版→M400→旧版→M400，各阶段校对 31/53/31/47 条服务路径。旧版回退时确实没有图谱及元音共鸣室；再升级后，已核对的学院字段、图谱收藏/练习记录/最近教室及该房间的数值参考回执仍在。不是实际用户数据、同时开页、全字段或真机验收。

## 3. 建议按依赖审，而不是按绿灯数量合并

| 顺序 | 审查包与合入前门槛 |
| --- | --- |
| 0 · 边界和素材 | 单列 `vercel.json`、构建、资产和持久化。只读检查本树审核分支的部署开关为 `false`，不把它当作 Vercel 实际生产分支/自动部署链路的证明；无法只读核实时标作未知。对新增录音按录制、作品、谱版逐项核对来源与授权；确认实际打包里的 `assets/third-party-audio.{html,json}` 与音频一致。来源链接不算录音许可。 |
| 1 · 共享运行时与升级 | 先验 Academy 入口、首次玩家动线、触摸写入边界、声音中断、静音/无画布降级、存档和焦点。M357 的旧标签页保护与原主干⇄候选构建属于[双 checkout 测试](academy-save-release-continuity.md)；`save-release-continuity.cjs` **不在 373 表内**，即使 373 项绿也要单独复跑。优先记录旧标签页、恢复旧版后再升回、真实保存和恢复；不把短时测试当作跨标签页原子写入保证。 |
| 2 · 房间和入口 | 以完整竖切包评审：HTML/注册与地图入口 + 模型/场景/音频 + 练习与无辅助换题 + UI/PCM 和来源凭证。M400 依赖 M360 档案入口与 S04 Atlas 路径，旧三味线房间的 M396 语言部件验收另保留，不宜只挑房间 HTML；复核定向夹具、实际构建上的通路及语义无泄漏。先在本地给待合入组合确定新 SHA/tree 后重验，原分支通过不能继承到裁过的树。 |
| 3 · 外部验收 | 冻结初见玩家、教师审题、独立文化与录音授权、真实 macOS Safari/iPhone 和物理音频/MIDI 的任务；另核真实设备帧时、听感、资产一致性。Linux WPE 不写作 Safari。没有样本和外部审阅人时，列为未测，不用稳定的测试数字填充。 |

核对 `node qa/core-outcomes.cjs --scope OVT-CORE-2026.12-v1` 和 `node qa/specialist-acceptance.cjs` 的独立口径。M400 冻结共修为 **72/72 软件评估**；专业表是 8 个方向、27 个软件试点、1 个设计待办、16 个外部实践项、学习者学分 0、学位覆盖率未知（`null`）。这些是项目台账；不是全本科覆盖、真实学习成效或 3A 签收。

报告开头写 **可分批合入／暂不合入／证据不足**，注明对应范围与 SHA。逐项附严重性、路径/行或房间、实际步骤和环境、预期/实际、影响、可复验修正及是否首轮；分开写已证实、推断、未测。回退点和依赖只作建议；合入与部署须另行批准。
