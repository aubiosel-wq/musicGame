# M433 · 乐句共享接点台

这是「终止辨听工坊」的可选分析练习。把前句的终止、后句主题的入口，分别在旋律和伴奏两层时间轨上标出来。共享接点的谱例中，同一事件能担起两种结构角色，却只实际起音一次；对照谱例里，伴奏图案虽在终止时进入，后句旋律仍要等到另一处才开始。同音重复不等于同一事件，伴奏改变也不能单独证明主题已经开始。

两个原创短谱以题设的和声、动机重现及声部入口做证据。标记只改变分析图，不改原谱、发声次数或实音。此处不把所有著作中 overlap/elision 的术语当同义词，不以这两个有限谱例判定所有历史作品的唯一分句，也不以软件练习代替真实听辨、演奏或学分验收。

来源：[John Ito，Carnegie Mellon University，Form & Analysis 讲义](https://www.andrew.cmu.edu/user/johnito/music_theory/Form/Form2ExtElsn/Form2NotesHMpt1.pdf#page=1)；[Danuta Mirka，Oxford Academic，《Hypermetrical Irregularities in Compound Phrases》](https://academic.oup.com/book/40036/chapter-abstract/340418497)。曲谱与声音原创，不分发来源曲谱或录音。

Ito 在这份讲义把单一事件平衡地联属两组的情况称作 overlap，并把和声上双重功能、但其他声响更偏向某一组的情况另称 elision。本练习只使用「共享接点」和「伴奏先行」，不要求把有争议的真实听法归入统一术语。

引导由 G7 到 C，终止的 C5 同时是再度出现的 C5–D5–E5 动机的首音。迁移由 D7 到 G，先到的 G4 结束前句；伴奏已改变，但旋律还空出一格，下一次 G4 才带出 G4–A4–B4。前后两个 G4 同音，但它们是不同起音。把两个标记放在同一个时间格，也不能让音频额外起音。

复跑：`node --test test/phrase-hinge-model.test.js`，另用 `qa/m433-phrase-hinge.cjs` 验证真实浏览器操作与结束/中止，用 `qa/m433-phrase-hinge-pcm.cjs` 验证 48 kHz 原谱不因答题改变，以及迁移旋律休止内只剩固定的支撑声。浏览器离线与合成试听不等同于实琴验证。

选练资源只在打开原生折叠入口后加载。保留原工坊既有验证；三个旧夹具现在同样尊重外部指定的 WebKit 路径，断言不变。没有该路径时桌面 WebKit 缺少宿主库，不把驱动启动失败误判为玩法失败。

原工坊保留一条标记后缩到 264px，旧版 Linux WebKit 的第三列曾把页面撑到 270px。现在最多 300px 时原标记区改成双列，选练关闭时也生效；打开选练前仍不拉取它的资源。
