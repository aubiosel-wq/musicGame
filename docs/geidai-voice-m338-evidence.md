# M338 外审补表：东京艺术大学 2026 本科声乐的 V14、V15

[2026 课程清单](geidai-voice-2026.md)、[历史 JSON](geidai-voice-2026.json)和其回归测试冻结在 **M198 `bb6b6389200d3ab0785260cb849667a821fed78c`**。其中 V14 的 `pending-slice`、V15 的 `missing-software` 与 M202 的 `proposal-only` 都是该历史清单刻意保留的状态，不是对后续版本的测量。下面单独记录外审基准 **M338 `cbb76da4a656a14b2ba9cd4bee181be6b8a14357`**，Git 树 `54eff1f7ef1974c180094a16b1d03e5c236340c0`。它不是审查分支的移动 HEAD，也不替换原清单。机器可读记录见[外审补表 JSON](geidai-voice-m338-evidence.json)。

## 同一个能力项，两次快照

| 能力项 | M198 历史状态 | M338 实际注册的局部玩法 | 证据的上限 |
| --- | --- | --- | --- |
| **V14 · 模拟意大利语塞音／元音共振**（`stage-diction` 背景） | `pending-slice`。当时列 `italian-diction-gate` 和 `vowel-resonance-bridge` 为候选；旧意大利语 ID 不在 M338 注册表里。 | [意大利双辅音排练台](italian-stop-diction-studio.md)的真实路线是 `italian-stop-diction-studio`，不是旧候选 ID 的别名。对照长／短合成闭塞与释放，保持下一元音及伴奏起点；双释放和拖后起音是题内反例。[合唱元音共振台](vowel-resonance-bridge.md) `vowel-resonance-bridge` 保持音高与原写时序，以两个共振带比较谐波相对强度；数字对照单列，取消／中断不算完整试听。 | 两项都是数字模拟，不测真实发音、口音、主观响度、发声健康或真人声部。两条路线也不等于两个新课程成果。 |
| **V15 · 法语词界 /z/ 连诵**（`stage-diction`、`vocal-repertoire-studies` 背景） | `missing-software`；M202 栏仅是 `proposal-only`，其证据路线为空。 | [法语词界连诵桥](french-word-boundary-route.md) `french-word-boundary-route`。导练区分 *les hommes*／*les harpes*，迁移区分 *les hiboux*／*les hivers*。在原创短谱的正确词界写入／拒绝合成 /z/ 时标，原音高、元音起点与琴声不挪动；把同一个标记移到不该连诵的词界，即使数量相同也不通过。词法核对和完整播放分别记证据。 | 支持这个公开局部任务存在且可复核，不证明真实听辨、歌唱法语或学校指定这些词、时窗、作业或评分标准；真人发音、整曲诠释与表演仍须教师检验。 |

[东京艺术大学的课程目录](https://www.geidai.ac.jp/life/courses/curriculum)与[声乐系本科介绍](https://www.geidai.ac.jp/department/music/vocal_music)为课程背景，并不是上述软件题的出处。两项均不新增学校课程、学分或覆盖分子，不改历史清单中的 124 学分复核、修读条件和教师演奏评定；不把未公开的具体教学大纲推定为已知。M338 中有注册项和测试文件，仅凭这些不报测试通过；独立验收需另看该版本实际执行的首跑／复跑回执。

## 在固定 M338 上复核

在**新临时目录**准备独立副本，不操作日常工作树或部署环境。Node.js 20+、可解析的 Playwright 及其对应浏览器须事先准备。`QA_BROWSER=chromium` 可使用 Playwright 的 Chromium，或通过 `BROWSER_EXECUTABLE` 明确指定 Chromium；这些旧版测试中的 WebKit 分支使用 Playwright 安装的 WebKit，不读取该变量。可用 `PLAYWRIGHT_BROWSERS_PATH` 指定实际的 Playwright 浏览器目录。环境缺浏览器、启动失败或超时应独立记录，不能算为通过或拿另一引擎结果替代。

```bash
(
  set -eu
  pin=cbb76da4a656a14b2ba9cd4bee181be6b8a14357
  tree=54eff1f7ef1974c180094a16b1d03e5c236340c0
  review_dir=$(mktemp -d)
  mkdir "$review_dir/checkout" "$review_dir/receipts"
  cd "$review_dir/checkout"
  git init -q
  git remote add origin https://github.com/aubiosel-wq/musicGame.git
  git fetch --depth 1 origin "$pin"
  git checkout --detach FETCH_HEAD
  test "$(git rev-parse HEAD)" = "$pin"
  test "$(git rev-parse 'HEAD^{tree}')" = "$tree"
  test -z "$(git status --porcelain --untracked-files=all)"
  git rev-parse HEAD 'HEAD^{tree}' > "$review_dir/receipts/git.txt"
  node --version > "$review_dir/receipts/node.txt"
  node -p "require('playwright/package.json').version" > "$review_dir/receipts/playwright.txt"
  node build.mjs > "$review_dir/receipts/build.stdout" 2> "$review_dir/receipts/build.stderr"

  overall=0
  for browser in chromium webkit; do
    for route in vowel-resonance-bridge italian-stop-diction-studio french-word-boundary-route; do
      for fixture in "$route" "$route-pcm"; do
        log="$review_dir/receipts/$browser-$fixture"
        status=0
        QA_BROWSER="$browser" node "qa/$fixture.cjs" > "$log.stdout" 2> "$log.stderr" || status=$?
        printf '%s\n' "$status" > "$log.exit"
        if [ "$status" -ne 0 ]; then overall=1; fi
      done
    done
  done
  test -z "$(git status --porcelain --untracked-files=all)"
  printf 'Receipts: %s\n' "$review_dir/receipts"
  exit "$overall"
)
```

每个浏览器独立记录三条玩法和三条 PCM 检查。源树玩法检查验证触摸／原生操作、评分及对应的模拟播放；离线 PCM 检查核对的是浏览器合成样本，不是听感、真人录音或外接声卡表现。上面的构建是独立构建检查，不表示六个脚本改在 `dist/` 运行。M338 的 `qa/run-all.cjs` 不会执行这三条独立 PCM；其中法语词界条目所带的另外两条脚本是**弱读 e**，不能替代 /z/ 的专门 PCM。M361 才把这三条既有 PCM 加入日常回归清单；新清单和新执行结果不能反算为 M338 或历史全量跑次的覆盖。保留首跑的真实引擎、版本、退出码和输出；有复跑时另存，不能回填首跑或其它基准的累计结果。Linux 的 Chromium 和 WPE WebKit 不等于 Mac Safari、iPhone 或音频实机测试。

M361 的现行六条测试也允许给 WebKit 指定与引擎相符的 `BROWSER_EXECUTABLE`。上述 M338 命令仍遵循旧脚本的启动规则，不修改冻结快照。

另见[固定 M338 的内部双引擎复跑回执](geidai-voice-m338-browser.md)；与本表的静态映射和独立外审结论分列。
