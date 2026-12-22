# M418 · 同名异职台

在「雅乐与地歌对读台」里，玩家换读 A/B 两张资料卡，将判断分别送入名称与语境、分工、证据边界三个透视工位。选择纸签不等于入档；玩家还要在场景点按对应的工位，或用键盘确认。三个字段分别给出反馈。馆内位置是教学装置，不是历史舞台的复原。

| 工单 | 有证据的比较 | 留在未知 |
| --- | --- | --- |
| 引导：管絃与《笹の露》 | 管絃的楽箏与琵琶为节拍勾边；《笹の露》是另一种作品和演出语境。三曲演出页确实著录了箏；机构另文把其说明页所用画面中由地歌三味线演唱，与曲中某些段落箏演奏者也会唱区分开。整首作品里歌段之间的器乐手事，不能套用为管絃楽箏的岗位。 | 不能因两页都有「箏」就认定同一器种细类、同一演奏岗位。不能从作品的分工推具体节选的座位、同一谱版或某秒的事件，也不假定两个页面的剪辑相同。 |
| 迁移：管絃与催馬楽 | 这一次，两边的箏都明确称作楽箏；催馬楽以歌唱为中心，但箏依然以和音清楚标示节奏。把「换成歌唱中心」误当作「箏不再有节奏作用」是独立反例。 | 管絃的常见现代座次不是这份催馬楽资料或某场演出的座位证据；不确定也不意味着已经证伪。 |

## 原机构资料

- 日本艺术文化振兴会：[楽箏名称与作用](https://www2.ntj.jac.go.jp/dglib/contents/learn/edc22/naritachi/gakki/ge3.html)、[管絃各器种的分工](https://www2.ntj.jac.go.jp/dglib/contents/learn/edc22/naritachi/kangen/ka1.html)、[管絃常见现代配置及场地变项](https://www2.ntj.jac.go.jp/dglib/contents/learn/edc22/naritachi/kangen/ka2.html)。
- 同机构：[《笹の露》三曲演出页，注明节选及演出人员](https://www2.ntj.jac.go.jp/dglib/contents/learn/edc29/tanoshimu/ensou/iroiro/sankyoku/index.html)、[声与乐器在节选、全曲及手事中的分工](https://www2.ntj.jac.go.jp/dglib/contents/learn/edc29/shiru/shikumi/senritsu/koe/index.html)。
- 同机构：[歌谣、催馬楽伴奏、楽箏节奏与主唱者笏拍子](https://www2.ntj.jac.go.jp/dglib/contents/learn/edc22/naritachi/gakki/na3.html)。这些说明只用于所列情境，不外推到所有雅乐歌谣、流派或所有三曲作品。

## 范围与复跑

这是原创静默教育装置，采用自写的资料释义；没有嵌入机构的音像、谱面、图像或整段原文，不复原实际演出。M360 的档案配对与 M414 的时间格仍各自独立，本次区分的是演出中的功能与资料范围。没有取得对应谱版与授权视听的成套验收，也没有老师或传承者复核，所以 `S04.genre-comparison` 仍为待办。教室数量、学习计分及音频均不变。

两卷各有三列判断，每列三张可选签，也允许暂不放置。自动化穷举 128 份草稿，两卷各只有一份完全通过；分别更换名称、分工和证据边界的单项错误签，确认其余两个判断不被扣错。

使用 `QA_BROWSER=chromium BROWSER_EXECUTABLE=/path/to/chromium node qa/m418-genre-role.cjs`；将浏览器参数切换为 `webkit` 可复跑 Linux WPE。设置 `QA_STATIC_DIR` 为外部构建目录可测构建版。不用 Linux 自动化代替真实听辨、乐器演奏或 Safari 实机。
