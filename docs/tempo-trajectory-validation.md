# 速度曲线：回归测试时钟

这次修正测试对浏览器时钟的模拟，不修改关卡的速度曲线、真实浏览器取时、音符、评分或容差。

[Web Audio 的 `getOutputTimestamp()` 规范](https://www.w3.org/TR/webaudio-1.0/#dom-audiocontext-getoutputtimestamp) 给出一对指向同一音频帧的时间：音频时钟上的秒数，以及性能时钟上的毫秒数。[DOM 的事件时间戳规范](https://dom.spec.whatwg.org/#dom-event-timestamp) 定义了事件自己的时间。计算事件发生时的音频时间，要保留两者的差，不能把事件那一刻的音频时间同处理器晚到的性能时间硬配在一起。

M231 的全量 Chromium 回归在导练预设的 −180 ms 输入上给出 −185 ms：旧测试使用了处理动作时的 `performance.now()`，该读数比事件自己的时间晚。历史失败记录保留。修正后的测试使用同一时点的一对时钟读数，在可控的迟派发条件下仍要求导练的 −180、+170 ms，以及迁移题的 +12、−28、+35 ms；没有放宽断言。画布播放指针另用当前读取时刻的视觉样本，不借用事件输入时点。

测试还保留真实浏览器的振荡器排程、受信任的触控动作和无画布路线。可在具备 Playwright 的本地测试环境运行：

```sh
BROWSER_EXECUTABLE=/path/to/chromium node qa/tempo-trajectory.cjs
```

这是软件测试的时间基准核对，不测实体触屏或声卡延迟。
