# M421 · 提示撤除观察台

课堂证据与复测室的可选三站。玩家先把一份课堂记录送入证据台，再去设计台选择复查条件，最后在签发席限定结论。写入前的预选不改变草稿。游戏对三项判断分别反馈，错误结论不能用正确的证据或复查计划抵消。

## 判断边界

- 引导：反复做熟谱、在教师提示下做新谱、换成找休止符的任务，与在无提示条件下用陌生同构谱检测同一目标，是不同的证据。一次吻合只支持本次记录的结论。
- 迁移：有提示记录可支持教学调整，但不能代替独立复测。匹配条件的一次未通过，只说明本次没有展示该目标，不是能力定论。复查更换材料，保持同一目标和可比标准；撤除的是给出目标答案的提示，不是与目标无关的无障碍支持。
- 本项目对照 [Berklee Secondary Classroom Methods](https://college.berklee.edu/secondary-classroom-methods) 的教学设计与评估，以及 [EEF Metacognition and Self-Regulated Learning](https://educationendowmentfoundation.org.uk/education-evidence/guidance-reports/metacognition) 指南里显式示范、支架与走向独立的建议。案例、答案及本次可比性规则为项目自编，不是该课程的作业或学校认可的量规。

本关只处理虚构书面记录，不用真人数据、不生成或试听音频、不保存草稿。它不能证明长期保持、真实教学效果、学生能力、教学实习课时或临床结论；不改变 S07 专业签收状态。

## 复跑

先运行 `node --test` 和 `node build.mjs`。浏览器验收为 `qa/classroom-prompt-fade.cjs`；同房间既有教学流程及 48 kHz 示意音频另用 `qa/classroom-evidence-lab.cjs`、`qa/classroom-evidence-lab-pcm.cjs` 回归，三个夹具均可用 `QA_STATIC_DIR="$PWD/dist"` 针对生产构建运行。在 Chromium 和 Linux WebKit 记录工具、版本与首轮错误；它们不替代实体设备或教学观察。
