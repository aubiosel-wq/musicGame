# 低音换席台 · M445

把一段固定的大提琴原句交给低音席作**实音低八度**加固。不是把纸上的音名复制或降八度就结束：玩家还要核对本次借到哪种乐器配置、工单允许哪个声部家族。原句的起音、时值和休止锁定；只选择席位和分谱书写层，不接受漏奏、另移八度或擅自改动节奏。

## 原理和来源

- [Berklee CM-441 · Scoring for Full Orchestra](https://college.berklee.edu/scoring-full-orchestra) 支持本关的局部配器任务：根据乐器和声部家族做具体配器。该目录不规定本游戏的两张工单，不据此声称覆盖整课或授予学分。
- [Indiana University · Contrabass: Left Hand Fingering](https://isfee.music.indiana.edu/leftHandFingeringB) 的 Ben Jensen 乐器示范说明常规低音提琴谱音高于实音八度，并说明 E 弦加长装置可下到 C 而不必重新定弦。[Vienna Symphonic Library 低音提琴资料](https://www.vsl.co.at/academy/strings/double-bass) 举出定弦至 E1 的四弦琴无法将大提琴 C2 加固到 C1 的具体情形。是否到得了，必须看当前席卡，不由“四弦”一词一概推出。
- [Vienna Symphonic Library 倍低音管资料](https://www.vsl.co.at/academy/woodwinds/contrabassoon) 说明常规低音谱号比实音写高一个八度。[Wilhelm Heckel 乐器制造商资料](https://heckel.de/en/instrumente/contrabassoon/) 给出钟口配置可改变最低音（包括 B♭0）；本关只选这个可用配置，不把它推广到所有倍低音管。
- [Vienna Symphonic Library 大提琴资料](https://www.vsl.co.at/academy/strings/cello) 对应本关现代低音谱号按实音及标准最低 C2 的原声部。此处不推广至历史谱号、变格定弦、特殊技法或泛音。

## 两张原创建模工单

| 工单 | 固定原句（实音） | 所需下方实音 | 关键对照 |
| --- | --- | --- | --- |
| 潮库回声 | C2、D2、E2 | C1、D1、E1 | 复制谱音给 E1 配置的低音提琴，换算正确，但前两音低于该席下限；倍低音管 B♭0 配置可承担，且允许木管。常规定弦候补大提琴无论直接抄或降写，都不能同时满足目标和下限。C 延伸席不在此场候选名单。 |
| 弦组独撑 | G2、E♭2、C2、F2 | G1、E♭1、C1、F1 | E1 配置无法承担中间两音；C1 延伸席在下限上也算可用。同样谱音给倍低音管时，试听逐样本相同，但工单只允许弦乐，不能据此交班。 |

分谱书写层相对大提琴原谱为 −12、0 或 +12 半音。实际转换是“大提琴原谱 + 玩家书写移位 + 当前席阅读移位”。大提琴阅读移位 0；两种低音提琴和倍低音管均为 −12。三项独立核验是**换算后的音高与目标一致**、**草稿中各换算音不低于本席配置的下限**、**工单允许这个家族**；结果中的未奏投影不是有效发声。

合成试听为 48 kHz 单声道，支持原句、草稿或叠听。缺音的时段不自动换成同名高音；可发声但家族不符的草稿仍可用于比较。低音基频叠三个低阶泛音，使体验不只依赖听见低频，所有乐器使用同一套合成音色，不能靠音色识别席位或证明真实音色、平衡、下限处的响应。可在静默读数中核对书写音、换算实音、设备下限、工单允许家族及是否会漏音；直接读取不是听觉或器乐考核。

关卡没有借用外部音频、图片、谱例；上面仅链接来源。两张原创短句的范围核验验证离散低限、起音与谱面身份，不验证真正的配器审美、实奏速度、气息或弓法，也不替代教师复核、实际演奏者或设备通带测试。

## 复验

在独立干净 checkout 中固定目标提交，记录 SHA、浏览器版本、日志和每项退出码。下列命令假定 Node.js（项目要求 ≥ 20）、可用的 Playwright、Chromium 和 WPE WebKit 已安装；将 `NODE_PATH`、`CHROMIUM_BIN` 和 `WEBKIT_BIN` 指向本次实际使用的依赖和二进制。

```sh
git rev-parse HEAD
git status --porcelain
node --test test/bass-octave-desk.test.js
node --test
npm run build
export NODE_PATH=/path/to/qa/node_modules
CHROMIUM_BIN=/path/to/chromium
WEBKIT_BIN=/path/to/webkit/pw_run.sh
for dir in "$PWD" "$PWD/dist"; do
  QA_STATIC_DIR="$dir" QA_BROWSER=chromium BROWSER_EXECUTABLE="$CHROMIUM_BIN" \
    node qa/bass-octave-desk.cjs
  QA_STATIC_DIR="$dir" QA_BROWSER=webkit BROWSER_EXECUTABLE="$WEBKIT_BIN" \
    node qa/bass-octave-desk.cjs
done
```

实际入口为 `orchestra-score-foundry.html` 中的换席台。单关夹具不补入历史累计跑次；Linux WebKit 不等价于 macOS Safari 或 iOS，试听回执也不是听辨或配器实奏证明。
