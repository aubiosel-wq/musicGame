# 双层许可时窗台 · M450

这是一项安静的室内模拟选练，入口在[双层权利调度台](../rights-routing-desk.html)。原房间比较**一个指定日期**上的两份依据，日期按旧题所写含首尾规则处理；这次比较的是一张工单明确声明的**六个连续虚构时段**，不用真实日期、时区、法律或平台规则。两套规则互不替换。

## 临场动作

先在作品轨与录音轨各选一张凭条，读对象编号、渠道和起止界线。窗口写成 `[起点, 终点)`：含起点，不含终点。若从 7 开演，六格是 7、8、9、10、11、12；13 是停止的边界，不需要第 13 格。用两轨共同的界线写下交集，再把整个六格区间放进交集。不能放下时，明确选择暂缓；不能只交一张未选场次的空单。

计分分别核对作品对象和渠道、指定录音对象和渠道、写入的交集起止、以及连续六格的安排或暂缓。两份文件的数字可以画出一个时窗，但**错对象或错渠道的数字不构成这张工单的许可**。UI 中的时间轴、证据牌和方案收据都是本地模型记录，不办理申请、联系权利人、生成实际合同或发布任何媒体。键盘和无画布入口使用同一组证据与边界。

| 工单 | 同对象、同渠道的作品轨 | 指定录音轨 | 共同窗口 | 结果 |
| --- | --- | --- | --- | --- |
| 灯影放映 | W-M450-G：`[2,13)` | R-M450-G-A：`[7,17)` | `[7,13)`，六格 | 只有起点 7 能排入；起点 6 越过录音左边界，起点 8 越过作品右边界。 |
| 折页放映 | W-M450-T：`[5,14)` | R-M450-T-A：`[9,18)` | `[9,14)`，五格 | 各层单独都够六格，但共同范围不够。暂缓，并把五格交集写入核查单。 |

两张工单都要求公开档案页。更宽的课堂凭条即使作品编号正确，也不能替代公开档案页的作品凭条；录音 B 即使是同一旋律、同一渠道，也不能授权录音 A。引导两张反例都是 `[1,20)`，迁移两张反例都是 `[3,22)`。这些反例故意更宽，不能把宽度当作证明有效性的捷径。

## 课程关联与限制

[Berklee MB-423：Music Supervision and Synchronization Licensing](https://college.berklee.edu/music-supervision-and-synchronization-licensing)提供不同媒体音乐使用管理的课程背景。[美国版权局 Circular 56A](https://www.copyright.gov/circs/circ56a.pdf#page=1)说明音乐作品和录音可以分别看待。这两处只引用概念；它们不提供本练习的工单、期限或半开区间，也不证明任何真实使用需要哪种许可。全部编号、渠道授权、凭条、窗口和任务都是虚构，不含外部音乐或合同资产。练习不构成法律建议、真实许可、课程学分或执业证明。

## 复验口径

```sh
node --test test/permission-window-bench.test.js
node --test
node build.mjs
# 本地独立 Chromium 或 WebKit，分别设置 QA_BROWSER 和对应的二进制：
QA_BROWSER=chromium BROWSER_EXECUTABLE=/path/to/chromium node qa/permission-window-bench.cjs
QA_BROWSER=webkit BROWSER_EXECUTABLE=/path/to/webkit-launcher node qa/permission-window-bench.cjs
# 用刚生成的构建内容，恢复以上两个引擎的相同复验：
QA_STATIC_DIR="$PWD/dist" QA_BROWSER=chromium BROWSER_EXECUTABLE=/path/to/chromium node qa/permission-window-bench.cjs
QA_STATIC_DIR="$PWD/dist" QA_BROWSER=webkit BROWSER_EXECUTABLE=/path/to/webkit-launcher node qa/permission-window-bench.cjs
```

模型测试枚举 100,000 份完整答卷，两案各只有一个正确完整答卷。浏览器只报告实际执行的软件交互；它不证明玩家掌握许可实务，也不替代教师或权利人复核。

### 既有房间兼容性

旧单日调度测试在 M449 的 WPE 运行中把 WPE 二进制传给了 Chromium 驱动，未进入房间（原日志 SHA-256：`a18ac4f73667dcc6efce4784c52ebe53c8e058e5d7bcd0cc96c8fd878a007a55`）。本次只修正旧夹具的显式浏览器选择，原来的两次合成试听、三份独立申请与键盘／无画布门槛保持不变。新房间的预跑另发现共享样式把 264px 的旧房间撑成 320px；在这间房内取消低于 320px 时的最小页宽约束，不改其它教室。两次首跑记录与修正后的验收分别保留。
