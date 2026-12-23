// A bounded 48 kHz exercise with authored events, not a recording/session tool.
export const OVERDUB_RATE = 48000;

const frameEvents = (track, rows) => Object.freeze(rows.map(([at, length, midi]) =>
  Object.freeze({track, midi, at, length})
));
const options = rows => Object.freeze(rows.map(([id, label, description]) =>
  Object.freeze({id, label, description})
));

export const OVERDUB_BUNDLES = options([
  ['bed-only', '仅程序底轨', '只交原有音序，缺这一版叠录。'],
  ['both', '底轨＋叠录两轨', '分别保留固定底轨和移位后的叠录。'],
  ['take-only', '仅叠录轨', '只交叠录，缺匹配的原底轨。'],
]);

export const OVERDUB_PERMISSIONS = options([
  ['audition-only', '只准本地试听', '这张模拟用途卡明确不准列入本次交班。'],
  ['unfiled', '用途记录缺失', '没有可核对的准用范围，不能假定可交班。'],
  ['handoff', '允许本地练习交班', '这张模拟用途卡允许把本题内置素材用于本地练习交班；不是对外发布许可。'],
]);

const makeCase = ({id,title,brief,frames,requiredMarker,takeMarker,bedRows,takeRows,obsoleteIndex,obsoleteMidi,revisionTitles}) => {
  const placement = requiredMarker - takeMarker;
  const targetFrames = Object.freeze([0,frames]);
  const bed = frameEvents('bed',bedRows);
  const current = frameEvents('take',takeRows);
  const obsolete = frameEvents('take',takeRows.map(([at,length,midi],i) => [at,length,i===obsoleteIndex?obsoleteMidi:midi]));
  const [currentText,obsoleteText] = revisionTitles;
  const filename = 'overdub-take.wav';
  const revisions = Object.freeze([
    Object.freeze({id:'r1',title:filename,description:obsoleteText,marker:takeMarker,events:obsolete}),
    Object.freeze({id:'r2',title:filename,description:currentText,marker:takeMarker,events:current}),
  ]);
  return Object.freeze({
    id,title,brief,frames,requiredRevision:'r2',requiredMarker,takeMarker,targetFrames,bed,revisions,
    placementChoices:Object.freeze([0,-placement,placement-1,placement,placement+1].sort((a,b)=>a-b)),
  });
};

export const OVERDUB_CASES = Object.freeze([
  makeCase({
    id:'guide',
    title:'潮灯 · 把叠录向后放',
    brief:'制作单指定叠录 R2。把源时间轴标记接到这次成品的同步点；不得逐个吸附音符。固定音序不可移动，交班包须有两条独立轨及允许本地交班的模拟用途记录。',
    frames:72000,
    requiredMarker:12000,
    takeMarker:11040,
    bedRows:[
      [0,9600,48],[0,9600,55],[12000,9600,53],[12000,9600,57],[24000,9600,55],[24000,9600,59],
      [36000,9600,48],[36000,9600,55],[48000,12000,48],[48000,12000,60],
    ],
    takeRows:[[11136,7300,72],[22920,7800,74],[35260,6200,76],[47040,8400,67]],
    obsoleteIndex:2,
    obsoleteMidi:77,
    revisionTitles:['R2 · 制作单当前版本，第 3 音 E5。','R1 · 同名旧版，第 3 音 F5；同步标记不变。'],
  }),
  makeCase({
    id:'transfer',
    title:'雨线 · 把叠录向前移',
    brief:'第二张制作单也指定 R2，但源标记比成品同步点更晚。保留原有抢拍、拖拍和长度；只能整体移动叠录，不能改动程序底轨。',
    frames:84000,
    requiredMarker:14400,
    takeMarker:15120,
    bedRows:[
      [0,11520,52],[0,11520,59],[14400,11520,48],[14400,11520,55],[28800,11520,50],[28800,11520,57],
      [43200,11520,52],[43200,11520,59],[57600,14400,52],[57600,14400,64],
    ],
    takeRows:[[15000,8560,67],[29760,7120,66],[43836,8280,64],[58440,9600,71]],
    obsoleteIndex:1,
    obsoleteMidi:68,
    revisionTitles:['R2 · 制作单当前版本，第 2 音 F♯4。','R1 · 同名旧版，第 2 音 G♯4；同步标记不变。'],
  }),
]);

const findCase = id => OVERDUB_CASES.find(c => c.id === id);
export const emptyOverdubDraft = () => ({revision:null,bundle:null,placement:null,permission:null});
const findRevision = (c, id) => c?.revisions.find(r => r.id === id);

export function gradeOverdubDraft(caseId, draft) {
  const c = findCase(caseId);
  const revision = findRevision(c,draft?.revision);
  const valid = {
    revision: !!revision,
    bundle: !!c && OVERDUB_BUNDLES.some(o=>o.id===draft?.bundle),
    placement: !!c && c.placementChoices.includes(draft?.placement),
    permission: !!c && OVERDUB_PERMISSIONS.some(o=>o.id===draft?.permission),
  };
  const checks = {
    revision: valid.revision && draft.revision === c.requiredRevision,
    bundle: valid.bundle && draft.bundle === 'both',
    placement: valid.placement && c.takeMarker + draft.placement === c.requiredMarker,
    permission: valid.permission && draft.permission === 'handoff',
  };
  const feedback = {
    revision: !valid.revision ? '先从两份同名文件中选择修订号。' : checks.revision
      ? '修订号与本次制作单一致。' : '文件同名且标记相同，仍不是本次指定的修订。',
    bundle: !valid.bundle ? '先选择要交哪几条独立轨。' : checks.bundle
      ? '底轨和叠录均保留为独立轨。' : draft.bundle === 'bed-only'
      ? '缺叠录轨；只交底轨不完整。' : '缺底轨；只交叠录也不能还原制作单。',
    placement: !valid.placement ? '先填写有符号移动。' : checks.placement
      ? '源标记抵达目标帧；所有局部音符误差及长度保持不变。'
      : `标记仍差 ${c.takeMarker + draft.placement - c.requiredMarker} 帧（实际减目标）；不要移动底轨或单独吸附各音。`,
    permission: !valid.permission ? '先选择一张本地练习的模拟用途卡。' : checks.permission
      ? '用途记录与本地练习交班相符；不包括对外发布。' : draft.permission === 'audition-only'
      ? '准试听不等于准交班。' : '没有范围记录，不能把未知当作可交班。',
  };
  return {
    complete:Object.values(valid).every(Boolean),
    passed:Object.values(checks).every(Boolean),
    checks,feedback,
  };
}

// Audition mode is deliberately independent of bundle/permission. Hearing a
// monitor mix is not proof that two tracks and scope made it into the receipt.
export function overdubPlan(caseId,draft,mode) {
  const c = findCase(caseId);
  if (!c || !['bed','take','mix'].includes(mode)) return null;
  let events = c.bed;
  if (mode !== 'bed') {
    const revision = findRevision(c,draft?.revision), placement = draft?.placement;
    if (!revision || !c.placementChoices.includes(placement)) return null;
    const shifted = revision.events.map(event => Object.freeze({...event,at:event.at+placement}));
    if (shifted.some(e=>e.at<0 || e.at+e.length>c.frames)) return null;
    events = Object.freeze(mode === 'take' ? shifted : [...c.bed,...shifted]);
  }
  return Object.freeze({caseId:c.id,mode,frames:c.frames,events});
}

// App UI can make a current receipt without mutating or persisting drafts.
export function overdubReceipt(caseId,draft) {
  if (!gradeOverdubDraft(caseId,draft).passed) return null;
  const {revision,bundle,placement,permission} = draft;
  const mix = overdubPlan(caseId,draft,'mix');
  if (!mix) return null;
  return Object.freeze({
    caseId,revision,bundle,placement,permission,rate:OVERDUB_RATE,frames:mix.frames,
    bed:Object.freeze(mix.events.filter(e=>e.track==='bed')),
    take:Object.freeze(mix.events.filter(e=>e.track==='take')),
  });
}
