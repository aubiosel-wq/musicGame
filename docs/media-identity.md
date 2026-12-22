# M391 · 同声异档编目台

S08 局部，接续[作品与录音编目台](catalog-identity.md)。两组虚构工单分别核对作品、媒体类型、档案身份。纯音频转码和音乐视频可以播放同一组原创建模采样，但不能因此写入同一个档案。已经确认身份的音乐视频复编码仍归原视频档，不会因为扩展名或码率变化又创建档案。缺媒体来源证据时，即使作品已确认，也可让另两栏待核。 反过来，视频身份已核、作品栏有冲突时，仍能用原视频档，而不替作品冲突下结论。

[IFPI FAQ 第 11–13 问](https://isrc.ifpi.org/faqs) 区分纯音频录音与使用相同音轨的音乐视频，并限制 ISRC 的适用范围；[IFPI · When Not To Assign](https://isrc.ifpi.org/why-use-isrc/when-not-to-assign) 区分同一录音的格式变化和不同录音。[CISAC 的作品标识说明](https://www.iswc.org/iswc) 不把作品 ISWC 用作录音身份。相关本科背景是 [Berklee MB-335 音乐出版](https://college.berklee.edu/music-publishing)，不是完整课程或校方题目。

画面是档案线路与模拟分镜，不提供实际交付视频或编解码。各案里的 A、V 是两个虚构既有档案，题目只决定是否关联，不创建真实 ISRC／ISWC，不判定权属或放行。真实媒体识别不能只靠音频、标题、容器名或分镜画面。浏览器用原创新合成片段验证同一案的试听样本相同；不把样本相同当作听感、权属或发行的证明。

`node --test test/media-identity.test.js` 验证评分和原始合成样本。定向浏览器回归 `node qa/media-identity.cjs` 比较原生播放缓冲区、触控与原生回退；源码与静态构建分别检查。Linux Chromium 与 WPE WebKit 不能替代安装版 Safari、实体设备、真人试听或教学效果。
