# 独立审查：浏览器回归证据

把两个问题分开：**固定版本能否复现软件行为**，以及**整个项目能否合入主干**。本流程只给第一个问题提供证据，不合并、不部署、不替代人工验收。原先交给审查员的 M338 仍是固定审查起点；检验更新版本时另记完整提交 SHA 和比较范围。

## 固定源代码和日志

使用干净的独立 checkout；不要在用户的工作目录切换分支。将终端日志、退出码和浏览器二进制版本记录放在仓库之外。先确认目标提交、工作树与测试资源，再在同一份代码上运行指令：

```sh
git rev-parse HEAD
git status --porcelain
npm test
npm run build
QA_BROWSER=chromium BROWSER_EXECUTABLE=/path/to/chromium \
  NODE_PATH=/path/to/qa-dependencies \
  node qa/run-all.cjs --keep-going --review-provenance > ../chromium-full.log 2>&1
printf '%s\n' "$?" > ../chromium-full.exit
```

`--review-provenance` 在测试前要求干净的 Git checkout，启动一次指定浏览器读取实际版本，记录实际执行范围和有序夹具计划，并在打印结果前再次核对工作树与提交。它证明的是入口探针的浏览器和源代码状态，不是对每个独立夹具执行环境的逐进程证明。忽略文件、浏览器安装、系统字体与外部资产须另记录。Linux WPE WebKit 不等于 macOS Safari 或 iPhone；部分旧夹具用自选启动方式，不能因为通过一个引擎的探针就给所有夹具贴同一引擎标签。

只看指定教室时，显式传入房间 ID，例如 `... --review-provenance javanese-gong-cycle`。不要把抽样、页面打开或画布渲染巡检写成全量玩法通过。

## 记录首轮与重试

`node qa/review-browser-receipt.cjs 路径/manifest.json` 读取按实际顺序列出的日志。每次新尝试使用新的日志文件，不覆盖首轮失败：

```json
{
  "attempts": [
    {
      "id": "chromium-first",
      "commit": "用实际的40字符提交SHA替换",
      "engine": "chromium",
      "engineVersion": "用实际观测的版本替换",
      "scope": "all",
      "exitCode": 1,
      "log": "chromium-full.log"
    }
  ]
}
```

抽样使用 `"scope":"selected"`，列出 `selectedRooms`。中断或丢失退出码不要补成 0；缺失完整尾部不能作通过。工具核对日志内部一致性并保留失败线索，不能证明日志来源真实、有意删去的尝试不存在，或报告中的环境信息真实；独立重跑才是外部审查的主证据。

锣周期回接庭的实时时钟用例另测：模拟丢画面帧但不暂停 Web Audio，连续播放完成仍可留下音频呈现记录；主动停止不出记录；无声观察仍按画面证据核对。修订前首次测试超时保留，不拿重试覆盖。

自动化的房间数和用例数只适用于本次运行。项目的共修软件分母、专业知识覆盖、真实耳机和设备延迟、教师验证、首次试玩与 3A 品质另列，不互相替代。

## 已记录的独立跑次

- 初次完整 Chromium 151.0.7922.34，固定 M341 `36441fd2c566fd19f50c4fcde5be7477981cf26d`：285 项计划，284 通过、1 失败、0 未运行；184/185 间教室的玩法夹具通过，退出码 1。唯一失败是编曲工坊 `arrangement-atelier.cjs` 的 44 像素断言，该次没有控件尺寸明细。
- 在相同引擎的独立定向复跑中没有复现该断言。M343 的 264px 布局修订是独立证据，不能把 M341 首次失败改成通过。M343 再次启动完整 Chromium 跑次，单独归档，不与首次结果拼接。
- WPE WebKit 26.5 固定 M341 的定向回归 12/12；另有 185 房间四宽度和 55 个旧课程入口的巡检。它不是 WPE 的累计玩法全跑。

M343 固定重跑本次保留了浏览器和运行计划，但只看到 122 个夹具启动，没有退出码或运行结束回执，因此仍属不完整。不能把启动当成通过，也不能与 M341 的测试结果拼为一次绿灯。
