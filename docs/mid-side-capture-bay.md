# 中侧拾音台：范围与验收

这是 C08 / S06 的原创合成练习。两支虚拟胶囊直接感应该场的声音，不读取设备麦克风，不模拟具体硬件型号。以 [Berklee IR-205](https://college.berklee.edu/courses/ir-205) 的立体录音目标为课程背景，以 [DPA 的中侧拾音说明](https://www.dpamicrophones.com/mic-university/audio-production/stereo-recording-techniques-and-setups/) 和 [Shure 录音拾音说明](https://www.shure.com/en-US/docs/education/microphone-techniques-for-recording) 为概念依据；不主张课程或设备等价。

## 三项独立证据

- 正确解码例：两路 Mid 同极性、同时，左右 Side 权重等量反号。平均 `(L+R)/2` 得到**所选**的原始 Mid，而不是题目指定朝向的 Mid。胶囊放错或朝错、Side 正负瓣搞反，可以仍正确折叠。
- 两路 Side 如果共同延迟，仍在单声道中互消，但改变原立体声的时轴；只延迟一条 Side 会留下差值。只延迟一条 Mid 会产生频率相关缺口。两题分别测试 500 Hz / 1 kHz 和 750 Hz / 1.5 kHz，给出了反转整个右路、改变宽度和照搬世界角的独立反例。
- 试听在左右应用同一个受限的数字增益，不分别补偿，不依赖设备下混。两份原始折叠差值与方向能量比不混用。数字 RMS 不是主观响度，也不是物理监听安全或实训认证。

## 复验与已知限制

触控、键盘、无 Canvas、主动播放、真正离开页面和后退不自动播放，分别在 Chromium 与 Linux WebKit 验证。

音频逐样本验证见 [严格实时验收](m195-audio-acceptance.md)。Chromium 使用完整原生离线矩阵。Linux 无头 WebKit 26.5 的离线 AudioBufferSource 多段测试有已知时间错位，正式回归首轮 37 段有 6 段失败；即使不使用项目适配器，浏览器原生调用仍能复现。这个失败被保留，不重标成通过，也未将相关实现宣称修复。

WebKit 单独采用实际游戏使用的实时 AudioContext，通过被动图内探针校验全部 37 个完整运输案例、6 个重复负载条件与 1 个主动停止。不测设备输出、系统混音或真实 Safari/录音室。数字控制和波形验收不等于学习成效证据。
