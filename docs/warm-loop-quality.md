# 合奏与编曲的热循环测量 · M281

这项工具只用于软件验收，不更改游戏、谱例、判分、可访问性设置或部署。为两个可复现的重复练习提供分开报告：合奏厅 3:2 的不完整演奏及恢复，移相廊的同终点错误轨迹、一次重写、停止和重新核对。报告可表明相同产品版本的两次同条件观察，不等于新版本比旧版本快。

## 运行口径

用指定 Git 树（或该树对应的提交）的干净构建。脚本先把本关白名单内的实际文件重新对照 Git blob；不读取账号或私人浏览数据，浏览器只打开本地回环服务。用同一构建开始 A/A 计量检查。要比较候选，提供两个分别核过的构建。不同浏览器、视口及输入条件不可混在一起；分批记录互不重叠的匹配序号。安静时逐次运行，不与整套浏览器回归并行。

```sh
node qa/warm-loop-quality.cjs --room hall --engine chromium --samples 1 \
  --base-repo /path/to/repo --base-dist /path/to/exact/dist --base-tree <exact-tree> \
  --candidate-repo /path/to/repo --candidate-dist /path/to/exact/dist --candidate-tree <exact-tree> \
  --output /path/outside/dist/hall-initial.json
```

`--track envelope` 按可信输入和当前控件状态记录应用响应，原生计时不做加速；`--track render` 记录目标画布真正绘制与独立最小画板，不把浏览器 rAF 探针当作游戏帧率。可用 `--start-index` 续测、`--combine` 合并同条件且互不重叠的结果。有效的独立配对不足 20 组不报告 p95；合奏结果在同一次 DOM 通知里同时出现时，不伪造接近零毫秒的结果时长。任意速度、显示器、声卡和人的体验都不由这些数据自动认证。

两条路线都要先证明一个干净的本地浏览器单对照能完成，才启动正式队列。首轮可发现夹具、焦点、旧播放或状态的问题，但不能推断平均帧率、实体设备声音延迟或 3A 品质。
