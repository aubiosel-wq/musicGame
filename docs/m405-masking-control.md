# M405 掩蔽控制舱：同时掩蔽与单变量实验

- **课堂锚点：** [宾夕法尼亚大学 ESE 150 Lab 05，Section 2](https://www.seas.upenn.edu/~ese1500/spring2022/labs/ESE150_Lab05-PsychoAcoustics.pdf#page=9) 让学生改变掩蔽声与目标声的频率关系；本项目仅做一对受控比较，不复制课件或音频。
- **音乐学院本科锚点：** [Berklee Boston LMSC-307 心理声学导论](https://college.berklee.edu/introduction-psychoacoustics)（选修）明确包含掩蔽与信号检测。本项目仅映射其中一项实验设计能力，不等于全课验收或学分。

同时间内，频率相近的声音可能让探测音较难听出，但探测音仍在数字信号中。比较 A/B 时保留同一探测音波形，也保留掩蔽声数字均方根（RMS）；B 只移动掩蔽频带。降低或关掉掩蔽声、抬高探测音可能改变听感，但不再只检验频带位置。等数字 RMS 不等于等主观响度。

两组原创合成材料用不同目标频率，且目标与远带的相对高低互换。 引导案目标 960 Hz，干扰带中心从 960 Hz 移到 1560 Hz；迁移案目标 1320 Hz，干扰带中心从 1320 Hz 移到 680 Hz。每个干扰带由同样的 12 个分量组成，中心左右各 44 Hz 内，统一使用 1 秒 48 kHz 合成窗。玩家通过工位检查原始探测音、配置两路并提交判断。评分只检验能否控制变量和限定结论。原音照常存在不是「保证听得到」；也不能用一次试听反推出听阈或临界频带宽度。听感受设备、响度与个体差异影响；没有麦克风、外部样本、诊断或真人受试数据。

与已有「在音墙后追踪信号」（带背景的 A/B/X 线索识别）及「听辨实验设计舱」不同，此处让玩家实际调节频带中心和两个电平变量；不把已有任务再算成新覆盖。

## 复验

```sh
node --test
node build.mjs
node qa/run-all.cjs --list-fixtures
QA_BROWSER=chromium BROWSER_EXECUTABLE=/path/to/chromium node qa/masking-control.cjs
QA_BROWSER=webkit BROWSER_EXECUTABLE=/path/to/wpe-launcher node qa/masking-control.cjs
# 为两次浏览器执行分别加 QA_STATIC_DIR="$PWD/dist" 复验构建产物
```

浏览器夹具保留触屏焦点交接、候选 B 重做后不得复用旧收据、原生取消不计入、无画布键盘路径和 7 个实际送入音频节点的缓冲区。自然播放用完成事件核对；主动取消则观察截止前的原生停止与断连，过原定结束点后仍不得出具收据。不能要求不同引擎都在主动断连后派发完成事件。

此为独立技术练习，不增加冻结共修分母、结课凭证或专项验收，也不等于实机 Safari、教员现场复核或学习成效。
