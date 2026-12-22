// Catalog matching is distinct from title matching. These are metadata
// summaries and outbound references, not copies of scores, recordings or video.

const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};

const idOptions = pairs => pairs.map(([id, label]) => ({ id, label }));
const stations = freeze(idOptions([
  ['score', '谱本台'],
  ['event', '演出与唱片台'],
  ['pair', '谱件配对桥'],
]));
const verdicts = freeze(idOptions([
  ['documented', '资料明确支持'],
  ['unestablished', '现有资料不足以确认'],
  ['contradicted', '与明确资料相冲突'],
]));
const card = (id, kind, label, recordId, detail, href) => ({
  id, kind, label, recordId, detail, href,
});
const row = (id, label, prompt, anchorCardId = null) => ({
  id, label, prompt, anchorCardId,
});

const guide = {
  id: 'guide',
  label: '导练 · 《越天乐》馆件与演出',
  brief: '先找资料识别号，再核对发来的断言。标题或调名相符，只能让两张卡值得比较，不会把它们自动连起来。',
  cards: [
    card('event-percussion', 'event', '艺大 · 《越殿乐》打乐示范', '小泉资料室 002210',
      '原页标为平调。说明限定为鞨鼓、乐太鼓、钲鼓三种打乐。',
      'https://koizumi.geidai.ac.jp/asia/jp/japan/knw07/002210.html'),
    card('score-1922', 'score', '艺大图书馆 · 《越天乐：平调》', 'HK1/II E(d)',
      '资料号 10403078933。东京音乐学校，著录日期为 1922 年 12 月；馆目说明是手写未定初稿，使用五线谱。',
      'https://jmapps.ne.jp/geidailib/det.html?data_id=7811'),
    card('note-jac', 'commentary', '国立剧场 · 管絃的岗位', '文化数字图书馆 · 说明页',
      '说明一般的管絃编制和岗位：管、弦、打乐三个乐器组；不是某一场演出的编制单。',
      'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc22/naritachi/kangen/ka1.html'),
    {
      ...card('event-jac', 'event', '国立剧场 · 《越殿乐》演出页', '第 53 回雅乐公演 · YC1-53',
        '演出页注明 2002 年 11 月 8 日、国立剧场小剧场、东京乐所。同场节目表第二部列《越天乐》残乐三返。',
        'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc22/en/appreciate/kangen/s1.html'),
      relatedHref: 'https://www2.ntj.jac.go.jp/dglib/plays/view_detail?class=gagaku_shomyo&did=1400196&division=plays&lstart=all&sid=49&trace=detail&type=series',
      relatedLabel: '国立剧场 · YC1-53 同场节目表',
    },
  ],
  rows: [
    row('a', '一号单 · 找到谱本', '馆件 HK1/II E(d) 著录为 1922 年 12 月的《越天乐：平调》手写未定初稿。'),
    row('b', '二号单 · 查用谱关系', '第 53 回雅乐公演中的这场东京乐所演出实际采用了馆件 HK1/II E(d) 这一份初稿。', 'score-1922'),
    row('c', '三号单 · 查示范编制', '小泉资料室 002210 的这支《越殿乐》视频是管、弦、打乐三个组同场的完整演出。'),
  ],
};

const transfer = {
  id: 'transfer',
  label: '新卷 · 两张《六段（上）》唱片',
  brief: '这次先比唱片，再核对唱谱能不能对上同一份实录。唱片发行号、目录号和谱式的流派不是同一种标识。',
  cards: [
    card('note-roku', 'commentary', '洗足学园 · 箏曲曲目导读', '箏曲曲库 · 曲目说明',
      '曲库介绍《六段の調》的六个段落，著录为创作时间不详；这段说明不是 1949 年唱片的用谱单。',
      'https://senzoku-online.jp/traditional/English/contents/01-koto.html'),
    card('event-a488', 'event', '国会图书馆 · 《六段（上）》A488', 'NDL PID 2913325',
      '哥伦比亚唱片，发行年月 1949 年 2 月。详目列久本玄智与星田一山，后者标注尺八。',
      'https://ndlsearch.ndl.go.jp/books/R100000039-I2913325'),
    card('score-roku', 'score', '艺大 · 《六段の調》两份尺八唱谱', '小泉资料室 000379',
      '原站比较同曲的两种尺八唱谱：左侧琴古流，右侧都山流。此处是谱面的对照。',
      'https://koizumi.geidai.ac.jp/asia/jp/japan/shakuhachi/000379.html'),
    card('event-15545', 'event', '国会图书馆 · 《六段（上）》15545', 'NDL PID 1313924',
      'ニッポノホン唱片，发行年月 1925 年 5 月。详目列萩冈松韵、千布丰势。',
      'https://ndlsearch.ndl.go.jp/books/R100000039-I1313924'),
  ],
  // A different physical row order prevents replay by memorizing positions.
  rows: [
    row('c', '一号单 · 查唱片身份', '发行号 15545 的《六段（上）》就是先前 A488 的那一件馆藏录音。', 'event-a488'),
    row('a', '二号单 · 查唱片人员', '发行号 A488 的《六段（上）》详目把星田一山标为尺八。'),
    row('b', '三号单 · 查用谱关系', '发行号 A488 的演奏用了小泉资料室 000379 页面上右侧的那一份都山流唱谱。', 'event-a488'),
  ],
};

const marks = {
  id: 'marks',
  label: '附卷 · 《越天楽》的谱面与课堂笔记',
  brief: '同一页可能同时出现读谱线索、指法和后加的课堂笔记。先核查每一种记号来自哪里，再决定能否把同名馆件也算进去。',
  cards: [
    card('score-za04207', 'score', '小泉资料室 · 同名五线谱馆件', 'za04207',
      '馆目著录《平調越天楽残楽三返》：已出版五线谱的复印件，B4 四页。这张馆目不展示页内记号，也没有将它与教材示例逐项对照。',
      'https://koizumi.geidai.ac.jp/db/zatsu/za04207/'),
    card('event-2002', 'event', '国立剧场 · 东京乐所演出记录', '第 53 回雅乐公演 · 2002-11-08',
      '管絃《越天楽》残楽三返；出演东京乐所，地点是国立剧场小剧场。此页的演出识别信息不等于读谱时使用的谱页。',
      'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc22/sakuhin/kangen/s1.html'),
    card('hichiriki-lesson', 'commentary', '国立剧场 · 篳篥唱歌教材示例', '文化数字图书馆 · 《越天楽》篳篥说明',
      '教材用《越天楽》的一个篳篥谱例解释：大号片假名记唱歌，左侧记指法；右侧横线和斜线标换气，是学习者听过老师的示范后加的笔记。',
      'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc22/naritachi/butai/column.html'),
  ],
  rows: [
    row('a', '一号单 · 区分读谱层', '在教材说明的篳篥谱例里，大号片假名用于唱歌；左侧的另一组记号用于指法。'),
    row('b', '二号单 · 判断换气线来源', '既然在这张教学示例上看得到右侧换气线，它们就是这一谱例原来已有的谱面记号。'),
    row('c', '三号单 · 对照另一谱件', '小泉资料室 za04207 的五线谱复印件，保留了这个篳篥教材示例中同一组换气笔记。', 'hichiriki-lesson'),
  ],
};

const lineups = {
  id: 'lineups',
  label: '附卷 · 地歌《八重衣》的阵容与范围',
  brief: '先认清所指的演出、磁带或三絃谱。阵容与档案范围由各自的出处支持，不从同一曲名或一份更晚发行的谱推回去。',
  cards: [
    card('archive-1966', 'event', '小泉资料室 · 《八重衣》磁带条目', 'or027905 · 1966 年 3 月',
      '条目正文注明曲名与录音年月；说明把作品分为前歌、手事和后歌，另转记关联材料中有到手事为止的字样。目录记载不是对该磁带内容的实听。',
      'https://koizumi.geidai.ac.jp/db/opentape/or027905/'),
    card('event-2017', 'event', '国立剧场 · 《八重衣》演出资料', '第 180 回邦乐公演 · 2017 年 1 月',
      '机构页面为这一演出资料标注：第二代米川文子（箏）、第二代富山清琴（三絃）、第三代川瀬順輔（尺八）。本活动用的是人员著录，并不播放该页录像。',
      'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc29/kiku/genre/sankyoku/index.html'),
    card('edition-m4241', 'score', '出版社 · 《八重衣》三絃谱 M4241', 'ISMN 979-0-65003-840-9 · 2025 年 4 月 1 日版',
      '出版社著录宫城道雄著、宫城宗家监修；这是三絃单谱，不带唱片。说明提及旧版三絃古典谱的传承，但这不是某次录音所用谱件的证明。',
      'https://onlineshop.mother-earth-publishing.com/items/103011814'),
    card('event-1990', 'event', '国会图书馆 · 《八重衣》发行记录', '《三曲：江户的室内乐》· King Records · 1990 年 9 月',
      '馆目为 1990 年发行的第 1 轨列出米川敏子（唱、箏）、井上道子（唱、三絃）、山口五郎（尺八），时长 28 分 50 秒。发行年不是录音年。',
      'https://ndlsearch.ndl.go.jp/books/R100000001-I01213004000003395'),
  ],
  rows: [
    row('c', '一号单 · 区分两套阵容', '国立剧场 2017 年演出资料上列的箏、三絃和尺八乐手，就是 1990 年发行记录所列的米川敏子、井上道子和山口五郎。', 'event-1990'),
    row('a', '二号单 · 确认这件录音的范围', 'or027905 这件 1966 年磁带实际录到了手事之后的后歌。'),
    row('b', '三号单 · 核对具体谱版', '1990 年发行的这一录音所用的谱件，可确切对应 M4241 这一版的某一张谱页。', 'event-1990'),
  ],
};

const cases = freeze(Object.fromEntries([guide, transfer, marks, lineups].map(
  item => [item.id, {...item, stations, verdicts}],
)));
const answer = (card, station, verdict, feedback) => ({ card, station, verdict, feedback });
// The supplied cards are a bounded set: an undocumented relation is not a
// refutation. We only contradict a claim if the exact item's fields exclude it.
const answers = freeze({
  guide: {
    a: answer('score-1922', 'score', 'documented',
      '馆目的识别号、曲名、著录日期和初稿字段都与这张单相符；这不是创作日期。'),
    b: answer('event-jac', 'pair', 'unestablished',
      '第 53 回雅乐公演能核对演出者、日期与地点；馆目能核对初稿。两条出处都没有把这场演出与这份初稿相连。保留为未证实，不写成确认使用或从未使用。'),
    c: answer('event-percussion', 'event', 'contradicted',
      '所指的 002210 原页明确限定三种打乐，不是从缺少管弦描述推出来的。管絃的一般介绍不能代替这段示范的专门说明。'),
  },
  transfer: {
    a: answer('event-a488', 'event', 'documented',
      'A488 详目明确把星田一山列为尺八；这条记载不告诉我们所用谱本。'),
    b: answer('score-roku', 'pair', 'unestablished',
      '唱片注明一位尺八演奏者，谱页也确有都山流唱谱，但这两个字段不能锁定同一份所用谱本。'),
    c: answer('event-15545', 'event', 'contradicted',
      '15545 是 NDL PID 1313924，A488 是 NDL PID 2913325，发行方也不同。题目说的是同一件馆藏录音，不是同一曲名。'),
  },
  marks: {
    a: answer('hichiriki-lesson', 'score', 'documented',
      '教材直接区分唱歌的片假名和左侧指法。这说明这个谱例上的两层信息，并不意味着其他谱式沿用相同符号。'),
    b: answer('hichiriki-lesson', 'score', 'contradicted',
      '教材明确说，右侧换气线原不在谱中，是听了老师的唱歌后由学习者补写的。换气位置可以有教学用途，但画在同一页上不等于同一来源。'),
    c: answer('score-za04207', 'pair', 'unestablished',
      '一项是教材对篳篥谱例的解释，另一项是同名五线谱复印件的馆目。没看到对应叶面或页内对照，不能认定换气笔记相同，也不能断言一定不同。'),
  },
  lineups: {
    a: answer('archive-1966', 'event', 'unestablished',
      '条目描述的是作品段落，并转记关联资料中有到手事为止的字样。它提醒我们别把整曲结构套在这件录音上：这里没有试听或核对实际收录边界。'),
    b: answer('edition-m4241', 'pair', 'unestablished',
      '唱片馆目和现代三絃单谱著录各有对象，但两者没有写明所用谱件和对应谱页。发行日期不等于录制日期；这不排除使用同谱系的旧版。'),
    c: answer('event-2017', 'event', 'contradicted',
      '2017 演出资料明确列第二代米川文子、第二代富山清琴及第三代川瀬順輔。1990 年发行记录所列乐手不同；同曲同编制不能互换人员。'),
  },
});

const knownDrafts = new WeakSet();
const rowIds = Object.freeze(['a', 'b', 'c']);
const optionFields = freeze({card: 'cards', verdict: 'verdicts', station: 'stations'});
const fields = Object.freeze(Object.keys(optionFields));

export function getEvidenceCase(id) {
  return typeof id === 'string' && Object.hasOwn(cases, id) ? cases[id] : null;
}

function makeDraft(caseId, rows) {
  const out = freeze({caseId, rows});
  knownDrafts.add(out);
  return out;
}

export function createEvidenceDraft(id) {
  if (!getEvidenceCase(id)) return null;
  return makeDraft(id, Object.fromEntries(rowIds.map(id => [id, {card:null, verdict:null, station:null}])));
}

export function updateEvidenceDraft(draft, action) {
  if (!knownDrafts.has(draft)) return null;
  const {kind, row, value} = action ?? {};
  if (!fields.includes(kind) || !rowIds.includes(row)) return draft;
  const allowed = getEvidenceCase(draft.caseId)[optionFields[kind]];
  if (!(value === null || allowed.some(option => option.id === value))) return draft;
  const oldRow = draft.rows[row];
  if (oldRow[kind] === value) return draft;
  return makeDraft(draft.caseId, {...draft.rows, [row]: {...oldRow, [kind]: value}});
}

export function gradeEvidenceDraft(draft) {
  if (!knownDrafts.has(draft)) return null;
  const rules = answers[draft.caseId];
  const complete = rowIds.every(row => fields.every(field => draft.rows[row][field] !== null));
  const rows = Object.fromEntries(rowIds.map(row => {
    const differences = Object.fromEntries(fields.map(field => [field, draft.rows[row][field] === rules[row][field]]));
    return [row, {...differences, feedback: rules[row].feedback}];
  }));
  return freeze({
    caseId: draft.caseId,
    complete,
    pass: complete && rowIds.every(row => fields.every(field => rows[row][field])),
    rows,
    authenticListeningVerified: false,
    permissionVerified: false,
    exactPerformedScoreVerified: false,
  });
}
