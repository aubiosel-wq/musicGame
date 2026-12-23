# M431 · 多谱号键盘缩编台

这个选练位于「双手读谱实验室」内，和原有双手节奏起音测试分开。搬运的是总谱里不同谱号上的声部，而不是把和弦名称换打一遍。两个原创短谱供引导和新题；把中音／次中音谱号上的内声接到左右手键位，上方旋律和低音留在固定手位。

三个问题分开：读对具体八度没有；缩编后必留的音和声部是否仍在；摆成一只手要跨过几级半音。选练只允许按题面规则省去一条八度重复；保留音级但误移八度、误省结构音、谱音正确但分手后超跨距，不能互相抵消。十二半音是本练习设定的可比较区间，不是手型、人体能力或实际钢琴指法建议。原创回放为合成音，仅用于对照。

课程背景见 [Juilliard Piano B.M. 2026–27 目录](https://catalog.juilliard.edu/preview_program.php?catoid=75&poid=6855&returnto=8696) 和[已核对的 KSMUS 211 项目映射](juilliard-piano-bm-2026-27.md)。谱号依据：[University of Puget Sound，Music Theory for the 21st-Century Classroom，图 1.3.2](https://musictheory.pugetsound.edu/hw/MusicTheory-May-2022.pdf#page=15)。这里不评价实际视奏、钢琴触键或教学成效，不代替课程，也不改变共同核心和专业验收计数。

引导两拍的高声是连续的 G4；左手根音之间的切换不是高声重起。迁移换成含 F♯4、G♯3 的新谱，第一拍的结构内声接右手，第二拍接左手，才能在保留该八度时满足本题跨度。允许保留或省掉合法的八度重复，正确答案并非一份固定指法。

复跑：`node --test test/open-score-keyboard-model.test.js`。浏览器用 `qa/m431-open-score-keyboard.cjs` 检查空间操作、无画布键盘与试听互斥；`qa/m431-open-score-keyboard-pcm.cjs` 用独立合成的 48 kHz 参考波形逐样点比对：原谱、两种保留材料的分手、错八度、分别省去重复音或结构音，以及将引导延音改为重复起音的反例。离线波形与本地合成监听不替代实琴测试。
