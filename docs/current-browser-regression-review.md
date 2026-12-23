# 新版浏览器回归：独立审查复现手册

这是一条**新版补充证据线**，不是主干合并许可，也不替换外审入口。只在审查员自己的隔离 checkout 操作；不改用户工作区、`main`、GitHub 审核分支、PR 或 Vercel。

| 证据线 | 固定范围 |
| --- | --- |
| 独立审查原基准 | M338 `cbb76da4a656a14b2ba9cd4bee181be6b8a14357`，tree `54eff1f7ef1974c180094a16b1d03e5c236340c0`；相对原主干 `dee8b9b068e5a088f794c72e9934a294709816d1`。可使用当时的 `node qa/run-all.cjs --keep-going`，不能套用本页的新版执行器与证据格式。 |
| 历史整轮 | [M346 首轮](m346-cumulative-browser-result.md) **290/291 通过，1 项证据不完整，0 未运行**。索引 217 是当时的 `stem-null-studio.cjs`；M351 定向双引擎通过、新版任何通过都不回填旧记录。 |
| 新版实例 | [M371 `e7f0a40ffd682f906110f6e5bf27f872cc568310`](https://github.com/aubiosel-wq/musicGame/commit/e7f0a40ffd682f906110f6e5bf27f872cc568310)，tree `a38a8a0464a0b64efac315a6ed31a2815718b247` 的只读计划：330 个夹具，310 个指定给 198 间教室、20 个全局或未指定给单室的夹具；原始清单 SHA-256 为 `5b47ce37954595549252ccd64e45dc146ff4cbac3975862ec816c0ef133376cc`。此处只有**计划**，不是 330 项通过。该版本的音轨相消夹具索引已是 229，首次玩家动线索引 311（从 0 开始）。 |

沿完整玩家路径的新版定向样本见 [M452 复跑记录](m452-player-route-regression.md)。该样本不是全量，也不会回填历史记录。

## 1. 固定新版目标

在已有授权的本地克隆中先记录 `main`、审核分支、merge-base、审查基准和待验提交。命令中的 `TARGET_SHA`、`TARGET_TREE` 必须是实际选定新版的完整 SHA，不使用移动分支名。若待验版本不含本页配套工具，从含工具的单独 checkout 对导出的证据只读复核；不要把配套工具复制进受测树再称为原提交。

以下命令在 POSIX shell 执行。这里的 `NODE_PATH`、`PLAYWRIGHT_BROWSERS_PATH`、`BROWSER_EXECUTABLE` 等由审查员配置；记录启动器、Node/Playwright、系统、资产与字体。每组证据须使用同一冻结代码、构建、引擎和驱动环境。用 Linux WPE WebKit 时明确写 WPE，不写 macOS Safari。

```sh
: "${TARGET_SHA:?supply the reviewed commit SHA}" "${TARGET_TREE:?supply its Git tree SHA}"
review_root=$(mktemp -d) || exit 1
review_root=$(cd "$review_root" && pwd -P) || exit 1
git worktree add --detach "$review_root/checkout" "$TARGET_SHA" || exit 1
evidence=$review_root/evidence
mkdir -m 700 "$evidence" || exit 1
cd "$review_root/checkout" || exit 1
test "$(git rev-parse 'HEAD^{commit}')" = "$TARGET_SHA" || exit 1
test "$(git rev-parse 'HEAD^{tree}')" = "$TARGET_TREE" || exit 1
test -z "$(git status --porcelain=v1 --untracked-files=all)" || exit 1
node qa/run-all.cjs --list-fixtures > "$evidence/inventory.json" || exit 1

# Each invocation gets its own stdout, stderr and numeric exit-code evidence.
capture() {
  local_prefix=$1
  shift
  capture_dir=$(mktemp -d "$evidence/$local_prefix.XXXXXXXX") || return 2
  code=0
  "$@" > "$capture_dir/stdout.log" 2> "$capture_dir/stderr.log" || code=$?
  printf '%s\n' "$code" > "$capture_dir/exit-code" || return 2
  printf '%s (exit %s)\n' "$capture_dir" "$code"
  return "$code"
}
capture units node --test || exit 1
capture build node build.mjs || exit 1
test -z "$(git status --porcelain=v1 --untracked-files=all)" || exit 1
```

在证据目录保留未改写的 `inventory.json`。旧夹具可能自行选择浏览器或跳过环境不支持的子例；启动探针的引擎版本不是逐脚本实测。严格分批执行器校验构建输出，但多数夹具使用源码服务，且不会继承 `QA_STATIC_DIR` 等环境覆盖。需要证明产物路径时，单列构建包原生操作验收与原始日志。

M371 在本轮 Linux WPE 定向首跑中，档案交班的界面和 PCM 两个夹具忽略了显式 WPE 启动器，试图启动默认 GTK WebKit 并在进入页面前报缺少库。两个退出码 1 保留为 M371 首轮失败，不能解释为游戏行为失败。M372 让这两个夹具及档案样式夹具沿用所选启动器，游戏页面与判分逻辑不变。其他旧夹具仍要逐项确认实际启动方式；这三处修复不能外推为整个 WPE 计划受支持或通过。

## 2. 首选：同一个全量计划分批续跑

对每种目标引擎用独立证据目录；以下例子先在当前 shell 配好 Chromium 启动器和浏览器依赖。每轮等待上轮实际退出；固定端口、引擎、绝对依赖路径与其余变量。没有出错时重复同一行直到计划终态；不要因待执行部分而丢弃第一次输出。

```sh
export QA_BROWSER=chromium QA_PORT=6946
capture chromium-batch node qa/run-review-shard.cjs \
  --dir "$evidence/chromium-first" --max-fixtures 12
# 停止写入后，从同版或含新版工具的独立 checkout 只读核对。
capture chromium-summary node qa/review-shard-union.cjs \
  "$evidence/inventory.json" "$evidence/chromium-first"
```

原始执行器：`3` 是尚有未运行或中断；终态 `0` 才表示全部通过，终态 `1` 表示存在未通过；`2` 是配置或证据错误，先保存原始记录并查原因。只读工具状态另列为 `0` 通过、`1` 有明确失败、`2` 证据/输入无效、`3` 尚未验证完且无明确失败。开始但未写退出、证据不完整和未开始分别记账。旧目录只续跑尚未开始的夹具；重跑任一已有结果须另建尝试目录，原初失败与新通过并列表述。

## 3. 备选：预先切分，再只读汇总不重叠的证据包

当需要分别分配固定分组时，从**原字节清单**生成计划。分组包含明确的夹具名字，半开索引区间 `[firstIndex,lastIndexExclusive)`；首组包含全局巡检，末组不足 12 个也保留，不按分组数量计通过。

```sh
node qa/review-regression-plan.cjs --inventory "$evidence/inventory.json" \
  --group-size 12 > "$evidence/partition.json" || exit 1
```

例如以下只执行 `g0000` 一组。按同一个分组计划替换 `group=g0001` 等；不要用猜测的索引代替脚本名。选定组第一次尝试使用一个目录，重试另存并且不进入首轮汇总。下列例子串行使用；并发需另有隔离 checkout、回环端口（部分旧夹具使用固定默认端口时要隔离网络）和足够硬件，并要分开标注负载；不能把并行状态下的绝对时延当成产品性能。

```sh
group=g0000
capture "chromium-$group" node - "$evidence/partition.json" "$group" "$evidence/chromium-$group" <<'NODE'
const {readFileSync} = require('node:fs');
const {spawnSync} = require('node:child_process');
const [partition, id, dir] = process.argv.slice(2);
const group = JSON.parse(readFileSync(partition,'utf8')).groups.find(group => group.id === id);
if (!group) throw Error('Group not in frozen plan: ' + id);
const result = spawnSync(process.execPath,[
  'qa/run-review-shard.cjs','--dir',dir,'--max-fixtures','12',
  ...group.fixtures.flatMap(fixture => ['--fixture',fixture]),
],{stdio:'inherit'});
if (result.error) throw result.error;
if (result.signal) console.error('Shard runner was signaled:',result.signal);
process.exitCode = result.status ?? 2;
NODE

# 示例：只有两包时只是部分验收；所有包停写后才能做最终只读汇总。
capture chromium-union node qa/review-shard-union.cjs "$evidence/inventory.json" \
  "$evidence/chromium-g0000" "$evidence/chromium-g0001"
```

汇总工具校验原始夹具日志、开始/结束回执、计划指纹、交叉包的 commit、tree、构建、引擎及启动身份。不同端口是允许的唯一启动配置差别，重试包与原包有重复夹具声明时整个汇总被拒绝；不能用后一次覆盖先一次。不同 SHA 即使 tree 相同也单列；不同引擎也单列。对照 `partition.json` 的清单摘要与汇总输出的 `inventorySha256`，并核对前面记录的 Git 值。`firstRed`、`firstNonPass` 按**清单**顺序，不等于时间上的首次事件。日志本身不能证明作者身份、其余尝试没有被遗漏或封包内容来自指定机器。

## 4. 审查结果怎么写

- 分开列出 `head/tree/build`、清单 SHA-256、每个引擎探针版本及计划摘要、各终态数量和全部指定夹具都通过的房间数；全局夹具不计作房间。目录、静态渲染、路线巡检、玩法和音频不是同一类通过。保留原始 `plan.json`、逐项 `.start.json`/`.result.json`/`.log`、每批 stdout/stderr、实际退出码及缺失说明；不向未授权的受众分发。
- 相消下载隔离、首次玩家动线、侧栏搜索可分别定向复核；只报真正执行的夹具。跨版本原生存档要用[双 checkout 独立测试](academy-save-release-continuity.md)，不在新版 `--list-fixtures` 中，不能从单版本绿灯推断升级或回滚有效。真机 macOS Safari/iPhone、物理音频/MIDI、真实学习者、教师验收、专业覆盖及 3A 签收仍各自记账。
- 结论分为可分批合入、暂不合入、证据不足；按变更范围给出 SHA、复现、影响、修复及复验条件。通过软件回归不自动给合并许可，也不替代固定 M338 的独立代码审查。
