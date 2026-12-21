# M365 · 学院侧栏的短键盘路径

## 为什么改

对照基线是 M364 `5725e88e41338b5de5ccd894fe1746cf0a34d89d`。学院侧栏原来在实验室与工作区前放了 193 个普通教室链接。窄屏打开时焦点落在 Close，页面外的跳转链接不可用。此前的教室清点按选择器直接点击，不回答使用者按正向 Tab 需要经过多少项；反向 Tab 和辅助技术的其他导航方式不计入这里的比较。

## 新动线

- 保留学程入口，把工作区与实验室提到完整教室目录之前。
- **Jump to 3D Field Studies** 是原生按钮，按 Enter 或空格只把焦点移到现有的学习图谱链接，下一次 Tab 到现有合奏排练厅。按钮不改地址、不关闭侧栏、不进入教室；是否进入仍交由用户确认。
- 193 个教室链接数量、顺序和地址不变，不复制图谱或排练厅链接。关闭后再次打开回到侧栏顶部。
- 减少动态效果模式不再启动侧栏过渡；首个页面跳转链接收到焦点时也直接显现。开发中的 WPE 检查曾出现焦点已移到侧栏、侧栏仍在画面外的现象，旧版本记录单独保留。

从窄屏打开后已经聚焦的 Close 开始计正向 Tab，不含打开侧栏按键或正式激活链接：

| 目标 | M364 实测焦点顺序 | M365 验收上限 |
| --- | ---: | ---: |
| Rhythm Lab | 197 | 8 |
| Local save | 204 | 6 |
| Audio credits | 205 | 7 |

## 复跑与限制

在固定提交、干净 checkout、可启动的 Playwright Chromium / WebKit 上执行；用 `QA_BROWSER` 和 `BROWSER_EXECUTABLE` 明确引擎与可执行文件。

```sh
node qa/academy-drawer-keyboard.cjs
node qa/drawer-focus.cjs
node build.mjs
QA_STATIC_DIR="$PWD/dist" node qa/academy-drawer-keyboard.cjs
```

320、390 CSS 像素的键盘检查使用浏览器的真实按键事件。基线测量用 `QA_DRAWER_BASELINE=1 QA_APP_ROOT=/path/to/clean-m364`；两引擎各两种宽度的实际焦点顺序相同。该模式只比焦点次序，不掩盖 M364 在 WPE 的可见性异常；现版默认试验必须另外通过可见性检查。旧焦点专项另检验嵌套帮助弹窗、焦点循环、内部路由焦点及窄屏切换回宽屏。这里不报告读屏器实际朗读、Mac Safari/iPhone 或真人可用性结果，不重新定义本科课程或 M338 外审基线。
