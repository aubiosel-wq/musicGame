# Device-quality capture protocol

This is a repeatable **local measurement**, not a score for a learner, a claim of AAA quality, or an audit of audio hardware. It runs a production build on an ephemeral loopback port. No website deployment, microphone permission, user profile, browser storage inspection, credentials, upload, device serial, or account is involved. Use a fresh build and a quiet machine.

## Run it

Requires Node 20+, the repository, and a locally available Playwright browser. Build before each release comparison:

```sh
npm run build
node qa/device-quality-capture.cjs --engine chromium --viewport 390x844 --samples 3 --output quality-chromium.json
node qa/device-quality-capture.cjs --engine webkit --viewport 390x844 --samples 3 --output quality-webkit.json
```

Defaults: Chromium, headless, `software-probe`, viewport 390×844, DPR 1, explicit `no-preference` rather than the system’s motion preference, three fresh contexts per route, build folder `dist`. Options include `--dist PATH`, `--executable PATH`, `--dpr 1.5`, `--reduced-motion reduce`, and `--raw` for relative frame gaps. If `--output` is omitted, JSON is written to stdout. Save JSON outside `dist`; choose a new filename for each report (existing files are not overwritten). The fixture does not install or update browsers.

For an operator-declared run on a physical Mac, run it **on that Mac** with a dedicated local browser and write a fresh report:

```sh
node qa/device-quality-capture.cjs --engine webkit --headed --mode operator-declared-physical --viewport 390x844 --samples 5 --output quality-mac.json
```

This declaration is not verified or inferred. Headed Playwright still uses automation, and a short browser viewport is not a phone. Linux headless Chromium/WebKit reports are software probes, not iOS Safari or real-device results. Use the same artifact and fixture hashes, browser build, dimensions/DPR, motion preference, trial count and runner conditions for comparisons. Do not compare headless and declared-physical runs as if only one variable changed.

## 合奏排练厅：软件比较、实机操作、首次试玩分开

**软件（S）**：独立的 Hall 探针只服务与指定 Git 树逐文件匹配的公开资源及本地 Canvas 对照。默认三个独立的配对上下文，顺序交替；初次加载、静置、启动试听三个观察点分开。另用 `--scenario guided-cue` 测实际指导预备小节，不执行敲击或写入成绩。本探针不测试窗口缩放、后台唤回、实体触控或声卡延迟。

从干净提交导出到专用临时目录，在**副本**中执行 `node build.mjs`，不覆盖正在使用的旧构建。按需要以原仓库为 Git 来源：

```sh
node qa/concert-hall-quality-probe.cjs --repo "$repo" --dist "$scratch/dist" --source-commit "$commit"
node qa/concert-hall-quality-probe.cjs --repo "$repo" --dist "$scratch/dist" --source-commit "$commit" --engine webkit --scenario guided-cue
```

依赖本地已有 Playwright 和所选浏览器；默认不写文件，选 `--output` 也不会覆写现有报告。运行时不采集参与者、输入内容、实际收听、屏幕录像或环境标识；只测本机回环。冷启动指新浏览器上下文、无 HTTP 缓存，不是磁盘冷启动。Canvas 计数是完成的目标 `drawImage` 调用，不等于显示器呈现帧；调度回调的最大空隙、首尾未覆盖区与 p95 都分开看。至少 20 个正相邻空隙且覆盖 ≥80% 才计算窗口描述性 p95，不合并相关帧；启动到应用显示播放中的时间不等于音箱发声。探针和另一场长期测试同机时，记录为并发下的功能检查，不能当成安静匹配环境的性能对比。

另用 `node qa/concert-hall-neutral-frame-cache.cjs` 做可复跑的 Canvas 正确性检查。它在 320→390 CSS px 的测试视口内驱动原有 7/8 与 3:2 操作，核对预备动作、静止背板、终场和自击渐隐的像素，以及原有音符排程和评分。画面静止不抑制应用回调。控制时钟的软件对照只报告重复画布写入；模拟上下文恢复的单元测试不代替真实硬件、浏览器恢复或显示帧率。可对上一版本源码设置 `QA_APP_ROOT` 与 `QA_EXPECT_OLD=1` 作反证，每个引擎分别比较。

**设备（O）**：[实际安装 Safari 的操作检查与空白回执](concert-hall-physical-check.md)。**学习（L）**：[首次试玩流程与记录边界](concert-hall-learner-pilot.md)。三条证据不互相顶替；设备和真人未执行的项目仍标未测。

## Recent interactive rooms: opt-in measurements

The default Atlas / Restoration / Tempo matrix stays unchanged. Use a narrower viewport and enough independent fresh browser contexts to describe a p95 in the three newer editing rooms:

```sh
npm run build
node qa/device-quality-capture.cjs --rooms modern --engine chromium --viewport 320x568 --samples 20 --source-commit "$(git rev-parse HEAD)" --output recent-chromium.json
node qa/device-quality-capture.cjs --rooms modern --engine webkit --viewport 320x568 --samples 20 --source-commit "$(git rev-parse HEAD)" --output recent-webkit.json
```

The `modern` preset selects `root-bass,fugue,cadence`. You can also provide a comma-separated subset using those IDs or the legacy IDs `atlas,restoration,tempo`. Keep candidate comparisons otherwise matched. The recent-room sample is not an all-Academy benchmark and does not submit an answer, award a grade, save learner data, or measure audio latency.

Use the full `--source-commit` or `--source-tree` ID when available. Before running against an unpublished stage, stage the exact files and pass `--source-tree "$(git write-tree)"` after rebuilding from those public files. If both pins are supplied, they must agree. This validates matching public captured paths and Git blob bytes (not all files in the Git tree, the working copy, or physical-device identity). The sorted captured build fingerprint is reported separately; changing the build, even if the operator supplied the same Git label, must not be called a match.

Independently check the modern 320×568 software receipt against the Git tree and build, without opening the browser:

```sh
node qa/recent-rooms-quality-check.cjs --report recent-chromium.json --tree "$(git rev-parse 'HEAD^{tree}')" --samples 20 --engine chromium
```

Touch and keyboard reachability are a separate functional check: `node qa/short-viewport-writing-canvas.cjs` exercises the short-screen canvas, its return-to-controls focus target, and one explicit write in M207/M208. It also covers the native fallback and tall sticky layout. A trusted synthetic touch is still not a physical touch test.

## What each route measures

| Route | First meaningful DOM state | First interactive DOM state | Automated trusted action and end of turn |
| --- | --- | --- | --- |
| Learning Atlas | Chosen room has a name and the map renderer or fallback is initialized | Native Next Portal can be used and the Enter link points to a room | Activate Next Portal with Enter; wait for the Enter link's target to change |
| Restoration Bench | Source verification has completed and the before waveform exists | Native Process control is enabled | Click Process with default settings; wait for the after waveform element, without reading grades, scores, or PCM |
| Tempo Trajectory | Scenario label and renderer/fallback exist | Native Start control is enabled | Click Start; wait for the entry control to arm, without entering a tap or completing a scored exercise |
| Root/Bass Transcription | Source room and scene/draft surface initialize | Native draft editing controls are responsive | Prepare one ordinary draft choice outside the interval; activate native Write with Enter; wait for the specific changed draft witness |
| Fugue Answer Atelier | Room and scene/draft surface initialize | Native draft editing controls are responsive | Prepare one candidate pitch; time native Write with Enter until that draft note is present, not until an answer passes |
| Cadence Workshop | Room and public timeline/draft surface initialize | Native marker controls are populated | Prepare one candidate time; time native Write with Enter until its separate marker is present, without opening notation or playing audio |

The Atlas uses native keyboard activation on purpose: short-screen pointer auto-scroll can be unstable in headless engines. This measurement is not a test of touch reachability. Entry measurements are relative to the document's performance origin; they are explicit DOM milestones, not pixel accuracy, readiness of every feature, or first audio heard. Browser FCP is reported when available, otherwise null. The browser delivers these Playwright activations as trusted click events; it does not measure human reaction, microphone-to-output, Bluetooth, or real input hardware latency. The dispatch-to-ready interval starts inside a capture listener, not at an OS input queue or Playwright command. Compatible DOM event-to-ready/queue measures are reported separately when the browser provides a usable relative event timestamp.

Each input starts a 650 ms **in-page** animation-frame observation window. The report includes actual observation duration, frame-gap sample count, nearest-rank p50/p95, and optional raw gaps. Descriptive p50 needs at least one sample; p95 is withheld below 20. Adjacent frame gaps in one window are correlated, and sparse or stale samples are not hardware certification. Across independent entry/turn trials, p95 therefore remains null at the default three trials; run at least 20 eligible trials if a descriptive trial p95 is required. A frame count of zero can be an observation, but unavailable time is null with a reason, never zero latency. Failed or missing trials are shown separately and excluded from route summaries. A nonzero process exit indicates a capture or functional failure, not that a latency budget was breached.

## Visible Canvas response, independently of writing

The 650 ms write baseline above is not a latency measure for the first update on the canvas. Inter-frame gaps alone discard time before the first callback: the same 16 ms gaps can follow either a 16 ms or a 560 ms wait. The DOM write can also finish without a frame callback, particularly when the canvas is outside the viewport.

Use the separate, opt-in diagnostic on an exact local production build:

```sh
npm run build
node qa/visible-canvas-frame-probe.cjs --engine chromium --viewport 320x568 --samples 3 --window-ms 650 --output visible-chromium.json
node qa/visible-canvas-frame-probe.cjs --engine webkit --viewport 320x568 --samples 3 --window-ms 650 --output visible-webkit.json
```

It sets up the hit-tested visible projected target and finishes any scroll and hover feedback before arming. It then times a trusted pointer action in the Cadence Workshop and in a paired minimal canvas on the same loopback origin and browser. First and last scheduler callbacks, the number and coverage of observed callbacks and gaps, and a changed draw on the target canvas are kept separate, as is the selected UI state. The first draw call need not be the selected-state paint. The draw witness is in-window drawing and a different target backing sample after the gesture, not a measurement of when a display presented it. No screenshot or pixel data are exported. A test can succeed for input, selection and drawing while its frame result is sparse or unobserved. A trial p95 requires at least 20 positive in-window gaps and callbacks covering at least 80% of the intended window. If the minimum canvas control is sparse, a room/control comparison remains inconclusive; if only the room is sparse, investigate that application path instead of claiming a rendering rate. These short diagnostics do not measure actual touch, hearing, Bluetooth, or physical Safari/iPhone performance.

## Optional sustained Early Field run

Add `--early-field` to the same command. For each requested trial, a fresh room visit captures cold DOM readiness and the observed renderer: WebGL2, Canvas or native. It then changes two real control surfaces (listening position and far wall material) over four turns paced across 22 seconds, alternating mix and reflection playback. The report keeps whole-window frame gaps and a shorter window around each control pair, including the largest observed interval. It reports active playback state, not what a participant heard. Playback and render figures are software observations, including when run with a software GPU; the fixture does not record any actual sound.

The option separately captures fixed live buffer source counts at real Home navigation/pagehide, quiet Back, and explicit restart. A cold return may have a first scene paint pending: `initialBackSample` and `backPaint` distinguish whether visual settling was observed, independently of audio staying off. This does not exercise physical backgrounding, prove installed Safari behavior, or qualify device frames. A real operator should use the same listening position/wall-material sequence in the actual installed browser, with permission to allocate a visible window, and record device differences and whether the short pulses ring after leaving. Keep hearing and built-in/physical browser results untested when not witnessed.

学院图谱另外验证不可见画布不做多余绘制，揭示后立即使用最新的投影和点击位置；狭屏真实输入和桌面可见画面分别记录。只有 Canvas 工作量变化可复现，不把可能更慢的总体页面跳转改写成性能提升。

### Audio start diagnostic

`BROWSER_EXECUTABLE=/path/to/chromium node qa/early-field-cold-audio.cjs` pairs the first trusted audition gesture in a fresh process with a second warm click, real room vs a native-context-only control, and a regular-room run without native instrumentation. Timing here is software observation; the measure stops at application playback state, not audible output or latency from hardware. Optional `QA_COLD_CAPTURE_DIR` is a new private output directory; the default writes no local evidence files. To compare a specific archived commit, use `QA_SOURCE_ROOT` and the operator-checked `QA_SOURCE_COMMIT`.

A matched cloud Linux run found 22.8–81.1 ms in the first AudioContext constructor and just 2.7–4.7 ms for room graph preparation; the native-only control also showed a first-use long task. These are finite cold examples, not thresholds or a diagnosis of any particular Mac. The application continues opening audio only on explicit, valid input, not pre-warming audio automatically.

## Lifecycle, provenance, and limits

- A separate Tempo pass avoids adding audio or scheduling wrappers to the performance trials. It starts audio, clicks the real Academy navigation link, goes Back, verifies idle state, then performs a manual restart. Only genuine trusted hidden/pagehide events are observed. A fresh in-memory same-origin browser channel relays fixed numeric/boolean lifecycle data to a fixture-owned receiver; no page console harvesting or storage is used. If the browser does not deliver hidden, the result is null; no synthetic substitution is made. Compare the reported pagehide persistence and same-document identity instead of treating any Back as a BFCache hit. Instrumented and headless contexts can alter cache eligibility.
- Scheduled oscillator/rAF counts describe instrumented JavaScript calls, not audible output, power draw, native memory, or every subsystem. No physical backgrounding capability is inferred from the browser. The fixture creates no learner data and captures no imported/local values.
- Release identity hashes a sorted manifest of recognized public flat root HTML, styles, scripts and asset paths, content SHA-256 values, and byte lengths. Files are served from that pinned in-memory snapshot. It does not read unrecognized filenames, nested asset/source directories, symlinks in the public build, private data, or browser/OS identifiers beyond browser version, OS/arch and kernel release.
- Fresh nonpersistent contexts, no-store server responses, Playwright routing, and service-worker blocking define the cold sample; these do not cool OS/disk caches or restart the browser process each time. Counts include the document, scripts, fonts, images and worker/asset requests seen by the fixture server in each sampling phase. Byte counts are uncompressed response body sizes issued by that server, not Vercel transfer sizes. The fixture blocks off-origin or non-GET HTTP requests without sending them, denies media-device access, and blocks WebSocket requests when supported by the Playwright version. The local receiver is only used after performance trials, outside the release identity and entry resource counts.

## 可选：Mac 已安装 Chrome 的无依赖烟测

本工具仅在有本地 Chrome 的 Mac 上用。它不会访问原浏览器配置或打开可见窗口，不需要驱动、Playwright 或安装依赖。先确认要检查的 Git 提交，从该提交导出到运行专用目录，然后把脚本复制到同一私有临时环境内：

```sh
temp="$(mktemp -d /private/tmp/overtone-qa.XXXXXXXX)"
pin="$(git rev-parse HEAD)"
mkdir "$temp/source"
git archive "$pin" | tar -xf - -C "$temp/source"
cp qa/academy-mac-cdp.mjs "$temp/"
node "$temp/academy-mac-cdp.mjs" "$temp/source" "$pin"
```

Git 提交号由操作者核准；脚本在同一轮读两遍公开构建文件并固定快照哈希；仅通过本机 loopback 浏览，保存测试生成的 JSON/PNG，清理临时浏览器配置。它检查实际 Academy → Atlas 打开、投影点击、原生键盘、房间打开后恢复，以及有条件时登台入口。320×568 和 390×650 仍是仿真窗口、不是手机。未获得真人数据，不测 Safari、蓝牙时延或学习成效。
