# M371 · 学院侧栏找教室

学院进入了近两百间教室。学习图谱保留知识点检索、庭院预览和附室记录；本改动给主界面的侧栏也加了一条不必先进入图谱的定位路线。目录仍来自同一注册清单，不复制课室，不把同一房间的附室另计为教室。

- 在 WORKSPACE、LEARNING LABS 之后、3D FIELD STUDIES 之前输入教室名、路由代号（如 `metric-pivot-deck`）或可检索的课件工作内容。目录只隐藏未匹配的原生入口，不新建或重排导航。清除恢复完整目录。
- 输入本身只筛选，不写地址、学习记录、成绩或偏好。首个 Enter 从输入框聚焦首个可见结果；在真实链接上按 Enter 才换页。若无结果则留在输入框，仍可清除或关闭抽屉。
- 窄屏的快捷工作区顺序和已有「Jump to 3D Field Studies」保留。清除、无结果、Esc 关闭、焦点回到开关以及输入法组词过程中不误进房间，各自验收。
- 这是浏览器导航的工程验收，不是手机实机、读屏、用户学习效果或更宽课程覆盖的证明。旧路线计数单列，打字与查找成本不混作 Tab 次数。

历史对照固定在 M370（`9326d506`）。从侧栏「Close navigation」已聚焦起，用 Chromium 和 WPE WebKit 在 320/390px 逐次发送可信 Tab：旧目录到最后的「节拍换轨桥」需 211 次 Tab；使用旧目录跳转键是 201 次 Tab 加一次 Enter，两者均未到实际入室的最后一次 Enter。加入查找后，同起点 14 次 Tab 到搜索框，输入 `metric-pivot-deck`（17 个字符），再按一次 Enter 聚焦同一入口；最后再按 Enter 入室。复跑时用 `QA_STUDY_FILTER_BASELINE=1` 单独提取该提交，别把当前侧栏当旧版。

```sh
node --test test/academy-study-filter-model.test.js
node qa/academy-study-filter.cjs
node qa/academy-drawer-keyboard.cjs
node build.mjs
QA_STATIC_DIR="$PWD/dist" node qa/academy-study-filter.cjs
```
