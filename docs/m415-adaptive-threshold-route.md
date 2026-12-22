# M415 · 双门槛峡谷：同一读数，两种状态

这是旅途配乐台里的可选静默工单。先观察原创新旧两条路线风险读数，再设置进入紧张区和退出的两个门槛。在门槛区间内保留上一步的状态：测到同一个风险值，从低风险走来和从高风险回撤，可能仍是不同状态。两张工单都以平静状态开场。玩家预测两个同读数路标，再主动提交，比较单门槛反复切换与双门槛轨迹。

判定分别核对门槛是否让配乐意图在指定路标切换、两处同读数的预测对不对；门槛有多个正确组合。本作的规则在达到高门槛时进入，达到或低于低门槛时退出。顺序反过来的迁移卷不能照抄引导答案。

## 来源和边界

- [Audiokinetic《The Wwise Project》：游戏参数应用](https://www.audiokinetic.com/download/documents/WwiseProjectAdventure_en.pdf#page=98)以距离参数说明空间输入如何参与声音控制。其插值速率或时间不是这里用的双门槛；本工单不复刻 Wwise。
- [MathWorks Relay 文档](https://www.mathworks.com/help/simulink/slref/relay.html)说明以不同开关门槛表示滞回；本项目使用上文明确的**含等号**边界，不把产品文档里的穿越条件直接替换进游戏。
- 风险读数是原创新手数据，不是实测距离。工单不启动音频、不改既有配乐调度、音色或分数，也不推断真实制作效果或学员掌握。需要验证小节切换与实声完成时，使用[原转场工单](adaptive-score-commitment.md)。

## 复跑

`QA_BROWSER=chromium BROWSER_EXECUTABLE=/path/to/chromium node qa/m415-adaptive-threshold-route.cjs`；WebKit 使用 `QA_BROWSER=webkit`。
