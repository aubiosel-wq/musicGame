# M389 · 作品与录音编目台

S08 局部：两栏说明的不是同一个东西。作品关联与录音身份各用自己的证据判断。玩家拿着虚构交付包，在立体编目台给两条记录分别选去向。转码、另一次演唱、重混和同名证据冲突都会出现。证据只齐一半时，不用把两条都通过或两条都搁置。收件、查证、写入和判分分开；引导与换例不继承草稿。

## 课程背景和规则

- [Berklee MB-335 · Music Publishing](https://college.berklee.edu/music-publishing) 包括出版管理的数据系统。本练习借该主题设置七个虚构编目件，不宣称是 Berklee 的作业或课程全覆盖。
- [CISAC · International Identifiers](https://www.cisac.org/services/information-services/international-identifiers) 区分标识作品的 ISWC 和标识录音的 ISRC。标题相同不等于作品相同；有记录的同一作品可关联多次不同录音。
- [IFPI · When Not To Assign](https://isrc.ifpi.org/why-use-isrc/when-not-to-assign) 说明仅格式、码率或发行载体不同，不改变同一个已编号录音的识别码；[When To Assign](https://isrc.ifpi.org/why-use-isrc/when-to-assign) 将新录音和听觉内容有实质变化的版本区分开来。关卡用证据明确的重混，不把所有重制都判成新录音。

这里只给练习记录选择去向；虚构数据不生成真实识别码，不联网申请，不判断权属或版税，也不以试听或文件名代替证据。本关不测真实发行工作或学习成效。

## 复验

`node --test test/catalog-identity.test.js` 检查两套工单和错误路径；`node qa/catalog-identity.cjs` 检查投影、键盘及判分。构建产物也用相同浏览器夹具复跑。Linux Chromium 和 WPE WebKit 的自动化不替代实体触屏或 Safari。
