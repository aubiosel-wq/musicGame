# 东京艺大声乐交叉表：M338 三间关卡的软件复验

这是项目内部的复跑记录，不是外审 Agent 的判定。它只补充 [M338 外审基准](https://github.com/aubiosel-wq/musicGame/tree/cbb76da4a656a14b2ba9cd4bee181be6b8a14357) 中三个关卡的定向浏览器验证。原 [M198 历史对照表](geidai-voice-2026.md) 保持原样；课程与关卡的对应见[证据对照附录](geidai-voice-m338-evidence.md)。本次不运行全站累计回归，不把本次结果并入其他版本的回归总计，也不认定学分、精确院校作业、发音、发声、课堂表现、教学成效或 3A 品质。

## 固定输入

- 评审提交：`cbb76da4a656a14b2ba9cd4bee181be6b8a14357`；Git tree：`54eff1f7ef1974c180094a16b1d03e5c236340c0`。使用隔离、分离 HEAD 的干净工作树，运行前后均检查工作树。
- Linux x86-64、Node `24.24.0`、Playwright `1.62.1`。浏览器为 Chromium Headless Shell `151.0.7922.34` 与 Linux WPE WebKit `26.5`；后者不是 macOS Safari 或 iOS 实机测试。
- WebKit 默认启动探针在浏览器启动前因打包中另一个 GTK 变体缺少 `libgtk-4.so.1` 与 `libgraphene-1.0.so.0` 而退出，未运行任何 WebKit fixture。核对实际无界面 WPE 二进制的动态依赖均已解析后，第二探针以 `PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1` 关闭该包级检查，并确认 `--headless` 启动真实 WPE 26.5，且在线／离线 Web Audio 均可用。随后对原版文件进行首次 WPE fixture 运行，不修改 M338 的 fixture 或浏览器。
- `node build.mjs` 退出 0；三间关卡各自的 HTML、模型与音频模块在 `dist` 中与锁定源码逐字节匹配。构建文件按 C locale 的路径顺序生成 `sha256sum` 清单，清单 SHA-256 为 `0a2d753f3065676a85326b4522c13364fad0789bf66d80f914d4b253547c3ea4`。下面的原版 fixture 按各自原设定读取锁定源码；构建成功不等于在静态包里重跑了这些玩法。

## 首轮结果（UTC）

2026-12-21 10:38:10–10:40:42，两个引擎、六个既有 fixture 均串行运行。表中的每格为进程退出码；"0" 表示该 fixture 的断言完成。

| M338 fixture | Chromium 151 | WPE WebKit 26.5 |
| --- | --- | --- |
| [`vowel-resonance-bridge.cjs`](https://github.com/aubiosel-wq/musicGame/blob/cbb76da4a656a14b2ba9cd4bee181be6b8a14357/qa/vowel-resonance-bridge.cjs) | `0` | `0` |
| [`vowel-resonance-bridge-pcm.cjs`](https://github.com/aubiosel-wq/musicGame/blob/cbb76da4a656a14b2ba9cd4bee181be6b8a14357/qa/vowel-resonance-bridge-pcm.cjs) | `0` | `0` |
| [`italian-stop-diction-studio.cjs`](https://github.com/aubiosel-wq/musicGame/blob/cbb76da4a656a14b2ba9cd4bee181be6b8a14357/qa/italian-stop-diction-studio.cjs) | `0` | `0` |
| [`italian-stop-diction-studio-pcm.cjs`](https://github.com/aubiosel-wq/musicGame/blob/cbb76da4a656a14b2ba9cd4bee181be6b8a14357/qa/italian-stop-diction-studio-pcm.cjs) | `0` | `0` |
| [`french-word-boundary-route.cjs`](https://github.com/aubiosel-wq/musicGame/blob/cbb76da4a656a14b2ba9cd4bee181be6b8a14357/qa/french-word-boundary-route.cjs) | `0` | `0` |
| [`french-word-boundary-route-pcm.cjs`](https://github.com/aubiosel-wq/musicGame/blob/cbb76da4a656a14b2ba9cd4bee181be6b8a14357/qa/french-word-boundary-route-pcm.cjs) | `0` | `0` |

**首轮：12/12 通过。** 未出现首轮 fixture 失败、跳过或重跑；WebKit 的启动探针失败另列于上。
首轮回执清单（引擎、版本、fixture、端口、起止、退出码和输出哈希）SHA-256：`32faa898ea430803ddcba998e3d6bea082940becf2a0c664cd661f775c1ea00f`。


## 可复核的动作与边界

- **合唱元音共振台（V14）**：固定基频、起音等时钟，读回改变共振带后的合成差别；PCM fixture 比较两卷的固定发声频率、静音窗、目标残差及各带强度。无画布的数字对照不计作听辨。
- **意大利双辅音排练台（V14）**：在两种闭塞时长下安排释放，保持下一写定元音与钢琴。真实浏览器测了可触摸工位、双释放和延迟起音反例；离线 PCM 核对两卷闭塞窗与固定钢琴。不是收集真人语料或测量真人口语。
- **法语词界连诵桥（V15）**：两组原创词界导练与迁移，同数量的错误标记仍不通过。离线 PCM 检查固定元音／琴音、阻断词边界的静音与晚置侵入。原生词法路线不计作听辨；时间标记不是对真人 /z/ 或歌唱的测量。

这是项目程序在两套 Linux 浏览器引擎中的有限证据。听力设备、真实演唱／语言教师、老师与学生的试用、院校作业适配和课程完成均未在这里验收。

## 独立复跑

在现有仓库的隔离副本执行，勿把外审基准换成审查分支的移动 HEAD。先用 `git worktree add --detach <审查副本> cbb76da4a656a14b2ba9cd4bee181be6b8a14357`，进入后核对 `git rev-parse HEAD HEAD^{tree}` 和干净状态。准备 Playwright 1.62.1 及可用的 Chromium／WPE 浏览器；`PLAYWRIGHT_BROWSERS_PATH` 指向相符浏览器缓存，`BROWSER_EXECUTABLE` 可指向真实 Chromium Headless Shell（原版 WebKit fixture 走 Playwright 默认入口，不读取该 Chromium 参数）。在该工作树依次执行；只有在独立确认实际 WPE 二进制依赖齐全且原探针仅报告未使用的 GTK 变体缺库时，才为 WPE 命令单独加上上述包级检查开关：

```sh
node build.mjs
i=7420
for engine in chromium webkit; do
  for room in vowel-resonance-bridge italian-stop-diction-studio french-word-boundary-route; do
    for suffix in '' '-pcm'; do
      i=$((i + 1))
      QA_BROWSER="$engine" QA_PORT="$i" node "qa/${room}${suffix}.cjs"
      printf '%s %s%s exit=%s\n' "$engine" "$room" "$suffix" "$?"
    done
  done
done
```

独立运行时请先避开端口占用、保存每个进程的 stdout、stderr 和退出码，并记录真实浏览器版本、Git HEAD 及 tree。若引擎无法启动，应报告该引擎未测；不要改名、换引擎或把重试回填首跑。
