# 总谱打击乐尾点与浏览器同配置复跑 · M447

浏览器校验的第一次失败，有时只在第一次出现。复跑通过可以作为新的证据，不能把原来的失败改成通过。工具按两份静止的严谨运行记录分别读取原始日志，再把确实在同一提交、构建、浏览器、启动配置和夹具顺序下执行的结果配对。**不要把两个有重叠夹具的包交给累计并集**；不同提交、不同输入范围、偏好设置变化、尚在运行的包、找不到原始日志或摘要对不上都不符合本流程。

## 使用

在冻结 checkout 中记录 Git 提交、树、Node/浏览器版本；先构建一次。为两次运行使用不同的输出目录、相同的本地端口和相同的夹具列表；一次运行完成后再开始另一次。保留首跑，不改原始退出码，不替换原日志。

```sh
node qa/run-all.cjs --list-fixtures > /path/to/evidence/inventory.json
node qa/review-retry-compare.cjs /path/to/evidence/inventory.json \
  /path/to/evidence/first-pack /path/to/evidence/retry-pack
```

退出码：0 表示独立可区分的完整复跑通过，1 表示完整复跑仍失败，2 表示证据无效或两份记录没有可区分证据，3 表示仍缺可确认结果。可用 `--expect-manifest <sha256>` 对照事先保存的严格计划摘要。判断只针对提供的证据，不证明收件人、记录人、顺序、外部签名或所有尝试均已存档。

结果中第一次与复跑分别记账。通过只指复跑所选夹具都退出 0，不是首跑通过、全校验收或夹具里每个分支都已覆盖。并行的不同端口包可各自核对或用已有的分片并集按不同夹具合并，但不能冒作严格同配置的 A/A 对照。

## 已冻结的实际示例

M446 候选 `c5a92825fffe84b66cf9d011689706093e8217ec` 与 GitHub 审核提交 `5120301a493d97452413efedd09cdab7b146a8db` 的树相同 (`1cc58bf0691bb56c47ebf59cb983a58371771788`)。以下比较使用产生证据时的**候选提交**，不是把证据归到后来重建的 Git 对象上。

- Linux Chromium 151.0.7922.34 首次选中 4 个夹具，3 过 1 失败。旧总谱的 `orchestra-score-foundry-pcm.cjs` 在 string-wind 段得到最大残差 `1.4070502629692783e-6`，超过原阈值 `1e-6`。
- 原始失败日志 SHA-256：`6cadd10e55b26473f957464876c6ac4253157f825e5a4f8c026de5299902a7dc`。同提交、同构建、同启动配置与同夹具顺序，另一次完整的 4 项 Chromium 源码复验通过；它不回填首跑记录。真实故障原因当时未确定。
- 该例的 Linux WebKit、Chromium 构建版本结果按自己的运行记录单独解释；都不是 Mac Safari、iOS、真实设备、听感、学习效果或 3A 验收。

## 打击乐尾点的独立检验

用 M446 总谱末端 P18 的同一个合成钹事件作两次离线渲染。在同一个音频帧挂起，控制原生节点结束通知是立即执行清理，还是在恢复渲染后才清理；不是用墙钟延迟冒充音符的时间，也不把监听器回调当发声时钟。旧 Chromium 图在停止后第 3 帧出现约 `1.40705e-6` 分歧，回调及时则截掉滤波余量，回调稍晚则保留。原曲的拍速、音符边界和打击音的起音包络不需要改。

修复给打击乐的滤波后信号加一个原生音频时钟控制的结束门：到该音的既定边界把增益切到零，结束通知仍只做连接清理。P18 之外的乐器不走这道门，也不调整原编制、导出分谱、课程或旧校验阈值。检验关注两种清理次序下的实际 PCM、边界之前的信号和边界后的静默。它不是对实体钹、Mac Safari 或播放设备的测量。

```sh
node --test test/orchestra-score-foundry-percussion-end.test.js test/review-retry-compare.test.js
# 分别选择 chromium 和 webkit 的本地可执行文件
QA_BROWSER=chromium BROWSER_EXECUTABLE=/path/to/chromium node qa/orchestra-score-foundry-percussion-end.cjs
QA_BROWSER=webkit BROWSER_EXECUTABLE=/path/to/webkit/pw_run.sh node qa/orchestra-score-foundry-percussion-end.cjs
```

受控对照在 Linux Chromium 151.0.7922.34 和 WPE WebKit 26.5 上都复现旧版分歧。每个引擎逐一比较两种清理顺序的 3,374,848 个立体声样本值：修复后最大差值为零，到达结束边界后完全静默；各声道边界前的 PCM SHA-256 与修复前同引擎一致。旧总谱全团与各分组之和仍按原阈值 `1e-6` 验收。

## 首玩中断后的浏览器前进／后退

`qa/first-player-history-continuity.cjs` 使用 320px 窗口和空白浏览器档案。在学院通过实际操作收藏图谱路线，进入音乐厅并在真实音符开始后用浏览器后退，再前进回音乐厅。只保留收藏，未完成的轮次、试听、按键可用状态或计分不能恢复成已经开始或完成；记录实际 `pageshow` 路径、不偷发额外存档。这里检查浏览器历史，不替代独立的手势与节拍计时夹具，也不把没有观测到的 BFCache 回退当作已验证。
