// S05 exercise: fixed, authored listening ledgers. No real participants or recordings.
const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};

export const ATTRITION_STATIONS = freeze([
  { id: 'observe', label: '记录复核', prompt: '原来分给哪种顺序？哪些席位实际完成？' },
  { id: 'plan', label: '另批分配', prompt: '下一批怎样分配，并保留原批缺失？' },
  { id: 'scope', label: '结论边界', prompt: '记录允许说什么，还有什么未知？' },
]);
export const ATTRITION_SOURCES = freeze([
  {
    label: 'Penn State · Crossover Designs',
    url: 'https://online.stat.psu.edu/stat509/Lesson12',
    note: '参考两时期 AB／BA 顺序的设计原理；本关只作音乐听辨方法演练。',
  },
  {
    label: 'Cochrane Handbook · 8.5 缺失结果',
    url: 'https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-08',
    note: '参考缺失数量、阶段和原因需分开检查；不把缺失位置当成因果证据，也不移植临床评价规则。',
  },
]);
const stations = ATTRITION_STATIONS.map(({id}) => id);
const ORDERS = ['AB', 'BA'];
const [AB, BA] = ORDERS;
const STATE_LABEL = { complete:'有效完成', interrupted:'试听中断', absent:'未到席', duplicate:'重复日志' };
const complete = (seat, order) => ({
  id:seat, seat, order, state:'complete', heard:order, pairedResponse:true, reason:'双段与作答齐全',
});
const interrupt = (seat, order, reason) => ({
  id:seat, seat, order, state:'interrupted', heard:order[0], pairedResponse:false, reason,
});
const absent = (seat, order, reason) => ({
  id:seat, seat, order, state:'absent', heard:'', pairedResponse:false, reason,
});
const retransmit = (id, first) => ({ ...first, id, state:'duplicate', duplicateOf:first.id, reason:'同一条记录重传' });
const G1 = complete('g1', AB);
const exposureLabels = { none:'未试听', A:'只完成第一段 A', B:'只完成第一段 B', AB:'完成 A → B', BA:'完成 B → A' };
const record = (id, label, short, detail, assigned, completed, pattern, feedback) =>
  ({id,label,short,detail,assigned,completed,pattern,feedback});
const next = (id, label, short, detail, schedule, preserve, prospective, log, feedback) =>
  ({id,label,short,detail,schedule,preserve,prospective,log,feedback});
const inference = (id, label, short, detail, countKind, acknowledgesPattern, conclusion, feedback) =>
  ({id,label,short,detail,countKind,acknowledgesPattern,conclusion,feedback});

const AUTHOR = freeze({
  guide:{
    id:'guide', label:'引导 · 分配同数，完成不等',
    brief:'八个虚构席位先按 AB／BA 各四个固定分配。A、B 是两段不同的合成音色方案，仅用纸面日志复核。只有同一席按顺序听完两段并提交成对作答，才计一次完成。原批已封存；下一批四个新席位必须在开听前按 2:2 配平，另记进展。',
    prompts:{
      observe:'核对封存表：既按唯一席位数出原分配与真正完成，也保留中断、未到、重传的区别。',
      plan:'下一批有四个新席位。应如何配对顺序，避免用新数据改写旧批？',
      scope:'要给本轮日志附上一句说明。哪些是真正已知的？',
    },
    ledger:[
      G1, complete('g2', AB), complete('g3', AB), interrupt('g4', AB, '客户端记录提前退出；无进一步原因'),
      complete('g5', BA), complete('g6', BA), interrupt('g7', BA, '音频中途断开；无第二段及成对作答'),
      absent('g8', BA, '排定席位未到，无试听及成对作答'),
      retransmit('g1-copy', G1),
    ],
    options:{
      observe:[
        record('o1','清单 A · 按原分配当完成','照原名额','原分配 4:4，因此登记完成也写 4:4；中断与缺席不用另列。',
          [4,4],[4,4],'none','原分配只是计划；没有听完两段并作答的席位不能计完成。'),
        record('o2','清单 B · 对照原分配和有效件','拆两本账','按 AB:BA，原分配 4:4、有效完成 3:2；AB 中断 1，BA 中断 1、未到 1，g1 的重传不另计。',
          [4,4],[3,2],'guide','四加四是唯一原席，完整有效件是三加二；三份原席缺失与一份重传是两种记账问题。'),
        record('o3','清单 C · 把重传也算一席','重传加一','仍写原分配 4:4，但把 g1 的两条同内容日志算两份，记完成 4:2。',
          [4,4],[4,2],'raw-duplicate','同一席的重传只有一个完成结果，不会增加人数或有效件。'),
        record('o4','清单 D · 把听完第一段当有效','半程算完','原分配 4:4、完成 4:3；只要听完一段就计完成，只剩一个未到席。',
          [4,4],[4,3],'half','目标是成对判断。单段后中断保留为中断，不是完整作答。'),
      ],
      plan:[
        next('p1','工单 A · 新席填旧席','就地补位','找一名新 BA 听完就填入旧 g8，删除旧未到原因；其余新席临时调整顺序。',
          [0,1],false,false,false,'新席的结果不是旧席结果。删除旧缺席会破坏原分配及流转记录。'),
        next('p2','工单 B · 按当前差额追平','追累计值','四个新席先开听，发现 AB 完成领先便继续全塞 BA，直到合计完成数追平。',
          [0,4],true,false,false,'不按事后完成数追填顺序。题设新批须开听前配平，再分别记录实收。'),
        next('p3','工单 C · 封存原批，新批先配平','新批双列','原批原样保留。新批开听前锁定 2 AB／2 BA，另编号；两序同规，逐席记完成、阶段和原因，不许替填旧席。',
          [2,2],true,true,true,'新批事前配平并独立跟踪。即使新批完成数凑巧平衡，也不是复原旧批缺失。'),
        next('p4','工单 D · 新批配平、旧缺席重编号','重写旧批','下一批先分 2 AB／2 BA。只要四席都完成，就用新结果覆盖原批缺失，再公布统一完成表。',
          [2,2],false,true,false,'新批的分配写对了，但覆盖旧席会把两批不同的数据变成一份虚拟记录。'),
      ],
      scope:[
        inference('s1','说明 A · 两列一样代表没偏差','设计即结果','既然当初是 4:4，报告就写“顺序已控制、没有缺失偏差”。',
          'balanced','none','no-bias','4:4 是分配，完成为 3:2；只从分配宣布无偏差不成立。'),
        inference('s2','说明 B · 完成数差证明 B 的因果','直接归因','BA 完成更少，足以证明 B 先听会让人退出。',
          'imbalanced','guide','causal','样本小且缺失阶段、原因不一。完成比率差本身不能识别由 B 导致的退出。'),
        inference('s3','说明 C · 新批使原批完整','后验补齐','将来新批若有可用 BA，就能消掉原批的缺失，原批可不再报告。',
          'imbalanced','guide','erased','新批提供另外的观察，无法提供旧席原本缺少的成对作答。'),
        inference('s4','说明 D · 报告不等与局限','分别报告','原配平、完成不等；报告两种顺序的已完成件及缺失阶段和已知原因。缺失者的作答与退出是否由音色造成仍未知。',
          'imbalanced','guide','uncertain','按原分配、真实完成和缺失记录来限制结论，不把未知变成零或因果。'),
      ],
    },
  },
  transfer:{
    id:'transfer', label:'换任务 · 完成同数，缺失不同',
    brief:'仍有八个虚构席位，AB／BA 各四。A、B 是这次的两种动态处理方案，日志不给出任何人偏好结果。原批已封存，两个不同阶段的“未完成”不能混为一条原因。下一批仍须在开听前配平，但需加上可核对的故障记录。',
    prompts:{
      observe:'两列完整件即使同数，也要分别报告缺失是在到席前还是第一段后。哪份清单正确？',
      plan:'面对 AB 的中途停下和 BA 的未到席，下一批如何保留原记录并改善观察？',
      scope:'完成数相同但缺失发生的阶段不同；哪些判断还不能下？',
    },
    ledger:[
      complete('t1', AB), complete('t2', AB),
      interrupt('t3', AB, '第一段 A 后停止；日志未记停止原因'),
      interrupt('t4', AB, '第一段 A 后停止；日志未记停止原因'),
      complete('t5', BA), complete('t6', BA),
      absent('t7', BA, '未到席；原因未知'), absent('t8', BA, '未到席；原因未知'),
    ],
    options:{
      observe:[
        record('o1','清单 A · 两组总数一并归档','只记 2:2','原分配 4:4、完成 2:2；两列各缺 2，所以只填“缺失一样”，不分阶段。',
          [4,4],[2,2],'counts-only','数字对了，却漏掉 AB 在开始后中断与 BA 在到席前缺失这一区别。'),
        record('o2','清单 B · 把第一段算完整','AB 提升','原分配 4:4；AB 两人已听完 A，所以 AB 有 4 个完成、BA 有 2 个。',
          [4,4],[4,2],'half','单段之后退出不是完整配对；不能将 AB 的中断变成成对作答。'),
        record('o3','清单 C · 分顺序与阶段','分列阶段','原分配 4:4、有效完成 2:2。AB 缺的两席在 A 后停下；BA 缺的两席未到，不能写成 B 后退出。',
          [4,4],[2,2],'transfer','完成各二没有抹去缺失路径不同：AB 两个中断，BA 两个未到。'),
        record('o4','清单 D · 给缺席补上第一段','想象首段','原分配 4:4、完成 2:2。BA 缺席也当作听完 B 后退出，因为 B 是原排定第一段。',
          [4,4],[2,2],'imagined','BA 的第一段虽然排的是 B，但未到者没有试听证据。计划次序不能补写实际听到的片段。'),
      ],
      plan:[
        next('p1','工单 A · 补写缺席零分','推算代填','把没听的一段和未到者都填为“偏好记零”，再开一个 2:2 新批，把同序旧缺失删除。',
          [2,2],false,true,false,'没作答并不代表零分或无偏好。以事后填值替代缺失会制造并不存在的回答。'),
        next('p2','工单 B · 新批配平，同规追踪','同规跟踪','保留旧批。新批先锁 2 AB／2 BA；两序都用同样的到席检查、设备检查与阶段日志。能确认的原因照录，不能确认写未知。',
          [2,2],true,true,true,'给两序同样机会、用同一个日志口径，并承认未知；有助于下一批，但不会补出旧结果。'),
        next('p3','工单 C · 只修发生中断的一组','差别处理','新批先排 2:2，保留旧批；只给 AB 做设备与中断检查，BA 只登记最终有没有完整作答。',
          [2,2],true,true,false,'下一批反而用了不同的观察标准；两序都应记录到席、实际阶段和原因。'),
        next('p4','工单 D · 原来完成同数就改顺序','全排同序','新批统一 BA，未完成的原 AB 仍放在那里；不额外记录在什么阶段缺失。',
          [0,4],true,true,false,'原完成数量的偶然相同不能替代下一批的事前配平及同规日志。'),
      ],
      scope:[
        inference('s1','说明 A · 同数不等于同机制','限于日志','两个顺序各有两份有效件；但 AB 的缺失发生在 A 后，BA 的未到尚未试听。无法断言无缺失偏差，也不能确认是 A 造成退出。',
          'balanced','transfer','uncertain','同样的缺失数量配上不同阶段，只提示需要再查。缺失结果和造成缺失的机制都还未识别。'),
        inference('s2','说明 B · 各完成二所以没偏差','同数保证','两个顺序都完成两份，说明缺失随机，不用报告中断与未到的不同。',
          'balanced','counts-only','no-bias','完成比例相同并不能证明缺失随机。两组的缺失阶段明明不同，实际原因未确定。'),
        inference('s3','说明 C · A 后退出就是 A 造成','时间即因果','AB 的两份缺失都发生在 A 后，所以两位一定因为 A 不好听而退出。',
          'balanced','transfer','causal','日志能定位发生在何时，不能可靠说明为什么，也没有当事人的实际偏好结果。'),
        inference('s4','说明 D · 把两序原名额当有效件','只报原名额','两序原来各四个，直接把 8 个席位当完整成对结果，缺失阶段不计。',
          'balanced','none','full','实际只有四份有效成对结果。八个原分配席位是分母，不是已获得的作答。'),
      ],
    },
  },
});

function validComplete(row) {
  return row.state === 'complete' && row.heard === row.order && row.pairedResponse === true;
}

// Each original seat has exactly one record; only an explicitly linked, faithful
// retransmission may repeat a seat. The fixture does not guess at conflict repair.
export function auditAttritionRows(rows) {
  if (!Array.isArray(rows)) return null;
  const keys = new Map();
  const seats = new Set();
  for (const row of rows) {
    if (!row || typeof row !== 'object' || typeof row.id !== 'string' || !row.id ||
        typeof row.seat !== 'string' || !row.seat || !ORDERS.includes(row.order) ||
        !Object.hasOwn(STATE_LABEL,row.state) || typeof row.heard !== 'string' ||
        typeof row.pairedResponse !== 'boolean' || keys.has(row.id)) return null;
    keys.set(row.id,row);
    if (row.state==='duplicate') continue;
    if (seats.has(row.seat)) return null;
    seats.add(row.seat);
  }
  const assigned=[0,0], completed=[0,0], interrupted=[0,0], absent=[0,0], deviation=[0,0];
  let duplicate=0;
  for (const row of rows) {
    if (row.state==='duplicate') {
      const original=keys.get(row.duplicateOf);
      if (!original || original.state==='duplicate' ||
          !['seat','order','heard','pairedResponse'].every(k=>row[k]===original[k])) return null;
      duplicate++;
      continue;
    }
    const ix=ORDERS.indexOf(row.order);
    assigned[ix]++;
    if (validComplete(row)) completed[ix]++;
    else if (row.state==='interrupted' && row.heard===row.order[0] && !row.pairedResponse) interrupted[ix]++;
    else if (row.state==='absent' && row.heard==='' && !row.pairedResponse) absent[ix]++;
    else deviation[ix]++;
  }
  return freeze({assigned,completed,interrupted,absent,deviation,duplicate});
}

function evidence(item) {
  const tally=auditAttritionRows(item.ledger);
  const {completed,interrupted,absent}=tally;
  const eq=completed[0]===completed[1];
  const transferPattern=eq && interrupted[0]>0 && interrupted[1]===0 && absent[0]===0 && absent[1]>0;
  return {...tally,pattern:transferPattern?'transfer':'guide',countKind:eq?'balanced':'imbalanced'};
}

const caseById = id => typeof id==='string' && Object.hasOwn(AUTHOR,id)?AUTHOR[id]:null;
export function summarizeAttritionLedger(caseId) {
  const item = caseById(caseId);
  return item?freeze(evidence(item)):null;
}
function displayedRow(row) {
  const heard = exposureLabels[row.heard || 'none'];
  const detail = row.state==='duplicate'
    ? '重传 '+row.duplicateOf+' 的相同作答与试听记录；不是新席位、不是新试听。'
    : heard+'；'+(row.pairedResponse?'有成对作答。':'无成对作答。')+' '+row.reason+'。';
  return {id:row.id,seat:row.seat,order:row.order,state:row.state,completedOrder:validComplete(row)?row.order:null,
    reason:row.reason,label:STATE_LABEL[row.state],detail};
}
export const ATTRITION_CASES = freeze(Object.fromEntries(Object.entries(AUTHOR).map(([key,item])=>[key,{
  id:key,label:item.label,brief:item.brief,prompts:item.prompts,ledger:item.ledger.map(displayedRow),
  options:Object.fromEntries(stations.map(station=>[station,item.options[station].map(({id,label,short,detail})=>({id,label,short,detail}))])),
}])));

export function createAttritionDraft() {
  return freeze({observe:null,plan:null,scope:null});
}

function match(item,draft) {
  if (!item || typeof draft!=='object' || !draft || Object.getPrototypeOf(draft)!==Object.prototype ||
      Reflect.ownKeys(draft).length!==stations.length) return null;
  const picks={};
  for (const station of stations) {
    const desc=Object.getOwnPropertyDescriptor(draft,station);
    if (!desc || !Object.hasOwn(desc,'value')) return null;
    if (desc.value===null) { picks[station]=null; continue; }
    const pick=item.options[station].find(it=>it.id===desc.value);
    if (!pick) return null;
    picks[station]=pick;
  }
  return picks;
}

export function writeAttritionDraft(caseId,draft,stationId,optionId) {
  const item=caseById(caseId), picks=match(item,draft);
  if (!picks || !stations.includes(stationId) ||
      (optionId!==null && !item.options[stationId].some(it=>it.id===optionId)) ||
      (picks[stationId]?.id??null)===optionId) return draft;
  return freeze({...draft,[stationId]:optionId});
}

const equalPair=(a,b)=>a[0]===b[0]&&a[1]===b[1];
export function gradeAttritionDraft(caseId,draft) {
  const item=caseById(caseId), picks=match(item,draft);
  if (!picks || stations.some(station=>picks[station]===null)) return freeze({
    complete:false,passed:false,verdict:'incomplete',
    criteria:{observe:false,plan:false,scope:false},feedback:{observe:'',plan:'',scope:''},
  });
  const counts=evidence(item), {observe,plan,scope}=picks;
  const criteria={
    observe:equalPair(observe.assigned,counts.assigned)&&equalPair(observe.completed,counts.completed)&&observe.pattern===counts.pattern,
    plan:equalPair(plan.schedule,[2,2])&&plan.preserve&&plan.prospective&&plan.log,
    scope:scope.countKind===counts.countKind&&scope.acknowledgesPattern===counts.pattern&&scope.conclusion==='uncertain',
  };
  const passed=Object.values(criteria).every(Boolean);
  return freeze({complete:true,passed,verdict:passed?'accepted':'revise',criteria,
    feedback:{observe:observe.feedback,plan:plan.feedback,scope:scope.feedback}});
}
