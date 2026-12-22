# M407 学院图谱：让选练可发现，也能原路返回

在学院图谱输入「信号判决台」或「判决门槛」，搜索定位到现有掩蔽控制舱；选中后，可在房间的附室栏打开「信号判决台」。打开走的是 M406 原有选练，不登记新教室、不改变两组案例与试题。

- **明确区分两类门。** 普通附室仍仅定位入口，需要再主动打开。信号判决台的链接明确说明会打开选练；按 Enter 也走同一条路。直接到普通掩蔽控制舱，不会展开选练。
- **键盘闭环。** 直达选练时，焦点随视图进入其标题。选练内有「返回图谱」；从该入口回来时，图谱定位原房间并把焦点交还给房间标题。不是给所有地图锚点强制改焦点。
- **记录分离。** 搜索、选练链接和往返不把该房间写成「继续探索」，不改收藏、排练标记或练习结果。旧附室与「进入场景」原行为单独复验。

初版在 Chromium 真正按 Enter 导航时曾先聚焦标题，却在浏览器完成片段定位前丢失焦点。首次导航须等浏览器完成自己的焦点处理后再交接；普通折叠按钮仍沿用浏览器原生行为。

## 如何复验

```sh
node --test
node build.mjs
node qa/run-all.cjs --list-fixtures
QA_BROWSER=chromium BROWSER_EXECUTABLE=/path/to/chromium node qa/atlas-signal-decision.cjs
QA_BROWSER=webkit BROWSER_EXECUTABLE=/path/to/wpe-launcher node qa/atlas-signal-decision.cjs
# 另加 QA_STATIC_DIR="$PWD/dist" 复验构建版
```

焦点顺序参考 [W3C 对 WCAG 2.4.3 的解释](https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html)，不作整站符合性声明。Linux Chromium/WPE 的自动化焦点和布局证据，不代替实机 Safari、屏幕阅读器人工评测或真人学习结果。
