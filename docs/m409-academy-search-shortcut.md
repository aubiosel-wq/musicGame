# M409 学院侧栏：更快找到课程搜索

学院首页的侧栏顶部增加「Search 3D Field Studies」。它只把焦点移到已有的搜索框，不打开教室，不更改当前搜索文本、分区或结果，也不写入记录。旧的「Jump to 3D Field Studies」保留：有结果时仍跳到第一条可见的教室链接，没有结果时可返回搜索框。

从移动侧栏的「关闭」按钮开始，对比 M408 与候选版本。M408 的普通正向 Tab 路径需 14 次才到搜索框。M409 用原生按钮提供一条路：按两次 Tab 抵达按钮，再按 Enter 到搜索框。报告的是动作数量，未把普通顺序路径、实际耗时或所有设备的体验算作改进。

搜索框按 Enter 仍只聚焦第一条结果；只有明确激活教室链接才跳转。无匹配、按 Escape 关闭、搜索内容和分区保持，均与原侧栏行为分开验证。

## 如何复验

```sh
node --test
node build.mjs
node qa/run-all.cjs --list-fixtures
QA_BROWSER=chromium BROWSER_EXECUTABLE=/path/to/chromium node qa/m409-academy-search-shortcut.cjs
QA_BROWSER=webkit BROWSER_EXECUTABLE=/path/to/wpe-launcher node qa/m409-academy-search-shortcut.cjs
# 向测试提供 QA_STATIC_DIR="$PWD/dist" 复验构建版
```

这是 Linux 浏览器上的键盘流程和布局证据，不是 Safari 实机、屏幕阅读器或整站可访问性认证。
