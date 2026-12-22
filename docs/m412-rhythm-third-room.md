# M412 节奏路线：从盲听分组到重音跨线

学院的已有 [首玩路线](first-session-rhythm-route.md) 从合奏排练厅接到六八拍潮汐室。潮汐室里的 [匿名对照](compound-tide-metric-contrast.md) 仍从页脚自由进入，也可从原独立标记的结果旁进入。这里给匿名对照加一条可选的第三房路线，不提高任何评分，也不把它变成必过任务。

- **先听拍头。** 两段都须完整试听并各自提交；两份正确且明确核对后才显示「去重音跨线桥」。未完成、失败或已清空的结果不显示继续。玩家可以留在潮汐室，不会自动跳转。
- **再按写定的小节线安排重音。** 到达重音跨线桥后定位到入口说明；不会替玩家打开工作谱、放置重音、试听、通过或解锁。这个房间的常规入口不受约束。匿名对照是在两个片段中分别听一套分组；跨线桥是在同一份写定 3/4 谱上改变重音，不改拍号或小节线。
- **允许从头再练。** 从第三房的入口说明可以用普通链接回潮汐室，从头开始；这个链接不导回旧盲听回执。交接不写本地成绩，不传音频或作答信息，也不把标记当成凭证。

## 如何复跑

```sh
node --test
node build.mjs
node qa/run-all.cjs --list-fixtures
QA_BROWSER=chromium BROWSER_EXECUTABLE=/path/to/chromium node qa/rhythm-third-room.cjs
QA_BROWSER=webkit BROWSER_EXECUTABLE=/path/to/wpe-launcher node qa/rhythm-third-room.cjs
# 向测试提供 QA_STATIC_DIR="$PWD/dist" 以用构建版复验
```

本定向验证从潮汐室出发，使用真实浏览器时钟完成原有匿名听段，并在下一间房核对正常冷启动；不把它与历史首玩计时结果合并成同一趟新档试玩。不表示真人听辨、实体设备、Safari 实机或本科与 3A 目标已经验收。

在开发期首跑中，Chromium 检查在返回后点开对照台，尚未等异步载入完成就读取空白回执，断言失败；同批 WPE WebKit 通过。最终夹具对第一次和再次打开都等待实际对照台获得焦点，不增加等待窗、不修改音频或评分。初始失败不改记为通过。
