# 《哥德堡：同曲两次归来》｜来源、时间证据、重跑口径

## 三种对象不能混作一个
- **作品**：J. S. 巴赫（1685–1750）《Clavier-Übung IV / Goldberg-Variationen》，BWV 988。法国国家图书馆 [目录 ark:/12148/cb39780493d](https://catalogue.bnf.fr/ark:/12148/cb39780493d) 记录作曲家的手校早期印本 MS-17669、出版者 Balthasar Schmid（纽伦堡，1741 或 1742），题页明确双排键大键琴。这不是 2012 年钢琴录音的权利或音色证明。
- **谱本**：[BnF 原件扫描](https://gallica.bnf.fr/ark:/12148/btv1b550059626) 仅链接，遵循 [Gallica 自己的重用条款](https://gallica.bnf.fr/accueil/fr/html/conditions-dutilisation-de-gallica)，没有打包扫描。实际对谱用 [Werner Schweer / MuseScore 的 2012 Open Goldberg 现代排谱（版本快照 920413045）](https://commons.wikimedia.org/w/index.php?title=File:Goldberg_Variations_complete_score.pdf&oldid=920413045) 第 2–3 页。项目明确将现代谱本和录音都以 CC0 释出；[IMSLP 对 #229423 文件另列 CC BY 3.0](https://imslp.org/wiki/Goldberg-Variationen,_BWV_988_(Bach,_Johann_Sebastian))。保留署名和链接；只手工标记四个谱位与音名，没有转载排谱 PDF、封面、扫描或谱线图像。
- **录音**：Kimiko Ishizaka（钢琴），Anne-Marie Sylvestre（制作），Open Goldberg Variations，2012 年 5 月 28 日发行。艺术家个别曲目页：[开场](https://kimikoishizaka.bandcamp.com/track/aria)、[回归](https://kimikoishizaka.bandcamp.com/track/aria-da-capo-e-fine)。两页通用许可链接实际上指向 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，允许改编及商业使用，保留姓名、来源、许可及剪辑声明。制作方[发布说明](https://opengoldbergvariations.org/)与[项目 CC0 声明](https://imslp.org/wiki/User:OpenGoldberg)另外成立。本项目采取保守的 BY 署名标准，无暗示赞助或参与。
- **文件**：src/goldberg-return-media.json 锁定实际 Commons 原始 OGG URL、档案修订 URL、两个源的 SHA-1（与目录记录核对）、SHA-256、完整轨长及每个本地剪辑 SHA-256。两份 OGG 是 2012 年钢琴录音，不是巴赫时期古琴录音，不是同一文件的二次转码；Commons 开场条目的 PDM 不能当成录音在 1931 年前发布的证明。原文件的散列和解码用流入内存核对，未保存完整原文件。Bandcamp 合并两首变奏，不应把镜像文件名 “32” 当作该站的编号。

## 只允许四份短切片
| 对象 | 原轨范围（秒） | 测点（原轨秒，近似） | 谱位 |
|:---|:---|:---|:---|
| 开场 / 引导 | 1.38–6.82 | 1.78, 6.16 | m.1 拍1 → m.2 拍1 |
| 回归 / 引导 | 0.03–5.84 | 0.38, 5.18 | 同上 |
| 开场 / 迁移 | 290.92–296.22 | 292.32, 294.74 | m.32 拍1 → m.32 拍3 |
| 回归 / 迁移 | 156.15–161.50 | 157.76, 159.96 | 同上 |

现代谱本上先查音符：引导 G5/G3 → A5/F♯3；终止在两个声部认出低音 G3 → G2 和末尾上方 G4 的回弹。再用 OGG 解码的音高谱和起音变化核对近似测点（20 ms 帧栅，时间起点会随检测方法小幅变化）。FLAC QA 在各标记周围寻找声压瞬态，仅接受与已测瞬态不差 30 ms，同时验证谱上音高频率高于相邻半音。实际播放器还核对每段样本数，仅接受默认输出采样率转换带来的一样本取整差；不把这些分析位置当作用户按键时间，也不把瞬态峰值冒充绝对的乐器起音。游戏的离散刻度锁定的是这几个谱位，不是毫秒级演奏能力。两个局部中 A/B 跨度方向相反；任何全局平均、全轨重复次数、演奏家的原意或 18 世纪实践都不评分或断言。

从原 44.1 kHz OGG 解码取左闭右开区间 [round(start_ms×44100/1000), round(end_ms×44100/1000))；重算 PTS，转成 32 kHz 16-bit 单声道 FLAC，没有变速、音量归一或曲首尾拼接。MP3 初测在 WebKit 保留编码首尾余量，导致开场片段真实解码时长比取样范围多约 68 毫秒，改用无这一编解码偏移的 FLAC，而不放宽验证口径。重建用验证过双哈希的原对象流入 ffmpeg，示例滤镜 atrim=start_sample=60858:end_sample=300762,asetpts=PTS-STARTPTS,aresample=32000，参数 -map 0:a:0 -vn -ac 1 -sample_fmt s16 -c:a flac -compression_level 8 -map_metadata -1。不要引入其他母带、发行商重制版或公开视频的音轨。游标/原始取样时间轴与 FLAC 播放偏移分开。

## 学习行为与边界
引导以场内两条可点击 3D 磁轨（另有鼠标、触屏、键盘原生控件）把起止两个谱位分别放在两份音频，不能用一个现场时钟的两次点按来通过；正确后在真实独立的末尾节选再次比对。尾声可以承认证据范围，而不是用整轨推断同谱位速度。原创对照有相同基准拍 500 ms，AABB 16 拍、AB 8 拍，证明总长与单拍可独立变化。对照从头生成，和档案录音完全不同。真实节选不可读时显示故障，原创对照可继续；不会用原创假装录音。用户只在主动播放时读取本地媒体，离开/隐藏立即取消正在载入、播放或绘制的工作；没有运行时外部请求，不需要登入、麦克风、设备标识、存档或成绩。

运行 node --test test/goldberg-return.test.js，静态预览 node qa/goldberg-return.cjs（可设 QA_STATIC_DIR 为已经包含该页面的生产构建、BROWSER_EXECUTABLE 为 Chromium 路径，或用 QA_BROWSER=webkit）。测试刻度和剪辑关系、错误坐标/结论、第二阶段独立性、同拍长重复次数、原生键盘触控和实际本地解码，不代表学院认证、全曲节拍分析或实体设备级性能。制作归档用途优先此明确许可的两轨；例如 Aaron Dunn 的 [另一份录音条目](https://commons.wikimedia.org/wiki/File:Aaron_Dunn_-_Goldberg_Variations_BWV_988_-_Aria.ogg) 显示 CC0 但文件旧标签有 CC BY-NC-SA 3.0 US，未用。
