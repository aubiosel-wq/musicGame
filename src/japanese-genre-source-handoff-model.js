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

const cases = freeze({guide: {...guide, stations, verdicts}, transfer: {...transfer, stations, verdicts}});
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
