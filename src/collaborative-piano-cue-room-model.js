// Entirely original, local synthetic lesson. No song, singer, microphone, or human
// performance evaluation. Geidai's 2026 undergraduate handbook §4–6 (PDF p.14)
// documents the secondary-piano Group A voice/instrument accompaniment category:
// https://www.geidai.ac.jp/wp-content/uploads/2026/03/cur_b2026.pdf#page=14
// Martin Katz's own teaching chapter provides the collaborative phrasing context,
// not these author-invented timing rules or an institutional assessment standard:
// https://doi.org/10.1093/oso/9780195367959.003.0002
const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};
const NAMES = ['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const TICKS = 24;
const MAX_GAIN = .12;
export const midiHz = midi => 440 * 2**((midi - 69)/12);
export const noteName = midi => NAMES[midi % 12] + (Math.floor(midi/12)-1);
export const TAKES = freeze(['a','b']);
export const PANELS = freeze(['return','carry','close']);
export const EVIDENCE = freeze(['audio-comparison','notated']);
export const START_OFFSETS = freeze([0,25,50,75,90,100,125,150,175,200,225,250,275,300]);
export const END_OFFSETS = freeze([-150,-100,-75,-50,-25,0,25,50,75,100,125,150,175,200,225,250,275,300]);
export const UPPER_PITCHES = freeze(Array.from({length:21},(_,i)=>45+i));
export const WINDOWS = freeze({together:[0,25],carryStart:[125,250],carryEnd:[175,275],sharedCutoff:0});

const title = {
  return:'随唱接入',carry:'钢琴领入',close:'合收尾音',
};
const brief = {
  return:'先等待声部回到乐句，再与它接入一个指定和声。这里的钢琴音固定长度。',
  carry:'在上一次声部收音后由钢琴桥领入；同一个钢琴音跨过下一次声部起音，不要在那里重起。',
  close:'在尾句入口共同落音，并与已排练的声部在同一时点收音。',
};
const name = (tick,meter) => {
  const inBar = tick % (2*meter);
  return tick===TICKS ? '曲终线' : '第 '+(Math.floor(tick/(2*meter))+1)+' 小节第 '+(Math.floor(inBar/2)+1)+' 拍'+(inBar%2?'后半':'');
};
function makeScore(id,titleText,key,meter,ms,total,notes,accompaniment) {
  const score = notes.map(([at,end,midi],i)=>({id:'v'+(i+1),at,end,midi,note:noteName(midi)}));
  const anchors = [...Array.from({length:TICKS+1},(_,tick)=>({
    id:'grid:'+tick,kind:'grid',tick,label:'匀速参考 · '+name(tick,meter),
  })),...score.flatMap(({id:noteId,at,end})=>[
    {id:noteId+':on',kind:'on',tick:at,label:'声部第 '+noteId.slice(1)+' 音起音 · '+name(at,meter)},
    {id:noteId+':off',kind:'off',tick:end,label:'声部第 '+noteId.slice(1)+' 音收音 · '+name(end,meter)},
  ])];
  const panels = PANELS.map((id,i)=>{
    const [bass,harmonyText,gateMs] = accompaniment[i];
    return {id,title:title[id],brief:brief[id],bass,bassNote:noteName(bass),harmonyText,
      ...(gateMs===undefined?{}:{gateMs})};
  });
  return {id,title:titleText,key,meter,barCount:TICKS/(2*meter),tickCount:TICKS,nominalEighthMs:ms,
    durationMs:total,seconds:total/1000,score,anchors,panels,upperPitches:UPPER_PITCHES,
    startOffsets:START_OFFSETS,endOffsets:END_OFFSETS,windows:WINDOWS};
}
export const CASES = freeze({
  guide:makeScore('guide','门厅短歌','C 大调',4,250,6500,
    [[0,2,64],[2,4,67],[6,8,69],[8,10,67],[12,14,62],[14,16,59],[16,20,60]],[
      [53,'F：保留 F 低音、A，另写 C 或高八度 F。',400],
      [43,'G7：保留 G 低音、B 和 F。'],
      [48,'C：保留 C 低音、E，另写 G 或高八度 C。'],
    ]),
  transfer:makeScore('transfer','渡口短歌','F 大调',3,220,5660,
    [[0,2,69],[2,5,67],[7,9,62],[9,12,65],[15,17,64],[17,19,67],[19,22,65]],[
      [46,'B♭：保留 B♭ 低音、D，另写 F 或高八度 B♭。',350],
      [36,'C7：保留 C 低音、E 和 B♭。'],
      [41,'F：保留 F 低音、A，另写 C 或高八度 F。'],
    ]),
});
const SPEC = freeze({
  guide:{
    maps:{
      a:[[0,0],[4,1000],[6,1675],[10,2675],[12,3275],[16,4275],[20,5425],[24,6500]],
      b:[[0,0],[4,1000],[6,1450],[10,2450],[12,3175],[16,4175],[20,5250],[24,6500]],
    },
    intro:[[0,350,[48,55]],[500,880,[48,52]]],
    harmony:{return:[9,[0,5]],carry:[11,[5]],close:[4,[7,0]]},
  },
  transfer:{
    maps:{
      a:[[0,0],[5,1100],[7,1630],[12,2730],[15,3480],[19,4360],[22,5120],[24,5660]],
      b:[[0,0],[5,1100],[7,1460],[12,2560],[15,3110],[19,3990],[22,4740],[24,5660]],
    },
    intro:[[0,310,[41,48]],[440,830,[41,45]]],
    harmony:{return:[2,[5,10]],carry:[4,[10]],close:[9,[0,5]]},
  },
});
function resolve(which) {
  if (which==='guide'||which===CASES.guide) return CASES.guide;
  if (which==='transfer'||which===CASES.transfer) return CASES.transfer;
  throw new TypeError('Unknown original collaborative-piano case');
}
export const publicMeta = which => resolve(which);
const blankPanel = () => ({start:null,end:null,pitches:[null,null]});
export function newDraft(which) {
  const c = resolve(which);
  return freeze({caseId:c.id,panels:Object.fromEntries(PANELS.map(id=>[id,blankPanel()]))});
}
export const clear = which => newDraft(which);

const shape = (o,keys) => !!o && typeof o==='object' && !Array.isArray(o) &&
  Object.keys(o).length===keys.length && keys.every(k=>Object.hasOwn(o,k));
const allowedPitch = midi => midi===null || UPPER_PITCHES.includes(midi);
function anchor(c,id) { return c.anchors.find(a=>a.id===id); }
function edgeIsValid(c,e,type) {
  return e===null || (shape(e,['anchor','offsetMs']) && Boolean(anchor(c,e.anchor)) &&
    (type==='start'?START_OFFSETS:END_OFFSETS).includes(e.offsetMs));
}
function isValid(c,d) {
  return shape(d,['caseId','panels']) && d.caseId===c.id && shape(d.panels,PANELS) &&
    PANELS.every(id=>{
      const panel=d.panels[id];
      return shape(panel,['start','end','pitches']) && edgeIsValid(c,panel.start,'start') &&
        (id==='return'?panel.end===null:edgeIsValid(c,panel.end,'end')) &&
        Array.isArray(panel.pitches) && panel.pitches.length===2 &&
        [0,1].every(i=>Object.hasOwn(panel.pitches,i)&&allowedPitch(panel.pitches[i]));
    });
}

export function put(which,draft,action) {
  const c=resolve(which),d=isValid(c,draft)?draft:newDraft(c);
  if (!action || !PANELS.includes(action.panel)) return d;
  const p=d.panels[action.panel];
  if (action.kind==='pitch' && [0,1].includes(action.slot) && allowedPitch(action.midi)) {
    if (p.pitches[action.slot]===action.midi) return d;
    const pitches=[...p.pitches];pitches[action.slot]=action.midi;
    return freeze({...d,panels:{...d.panels,[action.panel]:{...p,pitches}}});
  }
  if (action.kind==='edge' && ['start','end'].includes(action.edge) &&
      !(action.panel==='return'&&action.edge==='end')) {
    const next = action.anchor===null?null:{anchor:action.anchor,offsetMs:action.offsetMs};
    const before=p[action.edge];
    if (!edgeIsValid(c,next,action.edge) || (next?.anchor===before?.anchor && next?.offsetMs===before?.offsetMs)) return d;
    return freeze({...d,panels:{...d.panels,[action.panel]:{...p,[action.edge]:next}}});
  }
  return d;
}

// Pure, fixed offline take map. No user action can move these punch points;
// the local rubato is different in each take and the final transport is equal.
function timeAt(c,take,tick) {
  const map=SPEC[c.id].maps[take];
  if (tick===TICKS) return map.at(-1)[1];
  let from=0;
  while (map[from+1][0]<=tick) from++;
  const [a,s]=map[from],[b,e]=map[from+1];
  return s+(tick-a)*(e-s)/(b-a);
}
const voiceMap = (c,take) => c.score.map(n=>({...n,startMs:timeAt(c,take,n.at),endMs:timeAt(c,take,n.end)}));
function resolveEdge(c,take,edge) {
  if (edge===null) return null;
  const point=anchor(c,edge.anchor);
  if (!point) return null;
  return (point.kind==='grid'?point.tick*c.nominalEighthMs:timeAt(c,take,point.tick))+edge.offsetMs;
}
const between=(value,[a,b])=>Number.isFinite(value)&&value>=a&&value<=b;
const pitchClass = n => n%12;
function harmonizes(c,p,upper) {
  if (!upper.every(n=>Number.isInteger(n)&&n>p.bass) || upper[0]===upper[1]) return false;
  const [guideTone,other]=SPEC[c.id].harmony[p.id],pcs=upper.map(pitchClass);
  return pcs.some((n,i)=>n===guideTone&&other.includes(pcs[1-i]));
}
function intervals(c,d,take) {
  return c.panels.map(p=>{
    const data=d.panels[p.id],startMs=resolveEdge(c,take,data.start);
    const endMs=p.gateMs!==undefined?(startMs===null?null:startMs+p.gateMs):resolveEdge(c,take,data.end);
    const timing=Number.isFinite(startMs)&&Number.isFinite(endMs)&&0<=startMs&&endMs>startMs&&endMs<=c.durationMs;
    return {panel:p.id,startMs,endMs,pitches:[p.bass,...data.pitches],timing,
      authored:data.start!==null&&(p.gateMs!==undefined||data.end!==null),
      upperWritten:data.pitches.every(n=>n!==null),harmony:harmonizes(c,p,data.pitches)};
  });
}
function gradeTake(c,d,take) {
  const accompaniment=intervals(c,d,take);
  const [first,carry,close]=accompaniment;
  const vs=voiceMap(c,take);
  const land=vs[2].startMs,release=vs[3].endMs,pickup=vs[4].startMs,finalOn=vs[6].startMs,finalOff=vs[6].endMs;
  const checks={
    complete:accompaniment.every(e=>e.authored&&e.upperWritten),
    harmony:accompaniment.every(e=>e.harmony),
    safeIntervals: accompaniment.every(e=>e.timing)&&first.endMs<=carry.startMs&&carry.endMs<=close.startMs,
    returnTogether:first.timing&&between(first.startMs-land,WINDOWS.together),
    leadAfterRelease:carry.timing&&between(carry.startMs-release,WINDOWS.carryStart)&&carry.startMs<pickup,
    carryThroughPickup:carry.timing&&carry.startMs<pickup&&between(carry.endMs-pickup,WINDOWS.carryEnd),
    closeTogether:close.timing&&between(close.startMs-finalOn,WINDOWS.together),
    sharedCutoff:close.timing&&close.endMs===finalOff,
  };
  return {take,checks,accompaniment,witness:{landMs:land,releaseMs:release,pickupMs:pickup,finalOnMs:finalOn,finalOffMs:finalOff}};
}
export function grade(which,draft,{evidence='audio-comparison'}={}) {
  const c=resolve(which);
  if (!EVIDENCE.includes(evidence)) throw new TypeError('Unknown local rehearsal evidence category');
  const integrity=isValid(c,draft),d=integrity?draft:newDraft(c);
  const rows=TAKES.map(take=>gradeTake(c,d,take));
  const checks={integrity,...Object.fromEntries(Object.keys(rows[0].checks).map(k=>[k,rows.every(r=>r.checks[k])]))};
  const issues=[...(!integrity?[{code:'integrity',take:null}]:[]),
    ...rows.flatMap(r=>Object.keys(r.checks).filter(k=>!r.checks[k]).map(code=>({code,take:r.take})))];
  return freeze({pass:Object.values(checks).every(Boolean),checks,rows,issues,evidence,
    hearingVerified:false,accompanimentSkillVerified:false,performanceMeasured:false});
}

const makeEvent=(id,stem,role,midi,startMs,endMs,gain)=>({
  id,stem,role,midi,note:noteName(midi),hz:midiHz(midi),startMs,endMs,start:startMs/1000,end:endMs/1000,
  gain:Math.min(gain,MAX_GAIN),
});
export function auditionPlan(which,draft=null,{take='a',part='mix'}={}) {
  const c=resolve(which);
  if (!TAKES.includes(take)||!['mix','voice','piano'].includes(part))
    throw new TypeError('Unknown local rehearsal playback route');
  const d=isValid(c,draft)?draft:newDraft(c),events=[];
  if (part!=='piano') {
    for (const n of voiceMap(c,take))
      events.push(makeEvent(n.id,'voice','original',n.midi,n.startMs,n.endMs,.11));
  }
  if (part!=='voice') {
    SPEC[c.id].intro.forEach(([startMs,endMs,pitches],i)=>pitches.forEach((m,j)=>
      events.push(makeEvent('intro:'+i+':'+j,'piano','intro',m,startMs,endMs,.045))));
    for (const p of intervals(c,d,take)) {
      if (!p.timing) continue;
      p.pitches.forEach((m,i)=>{
        if (m!==null) events.push(makeEvent(p.panel+':'+i,'piano',p.panel,m,p.startMs,p.endMs,.052));
      });
    }
  }
  events.sort((a,b)=>a.startMs-b.startMs||a.id.localeCompare(b.id,'en'));
  return freeze({caseId:c.id,take,part,seconds:c.seconds,durationMs:c.durationMs,events});
}

// Only explicitly reveal the two raw source performances; never an ideal piano
// draft. This route can verify the same exercise without claiming audition.
export function takeEvidence(which,take) {
  const c=resolve(which);
  if (!TAKES.includes(take)) throw new TypeError('Unknown source take');
  return freeze({caseId:c.id,take,evidence:'notated',durationMs:c.durationMs,
    source:voiceMap(c,take).map(n=>({...n,nominalStartMs:n.at*c.nominalEighthMs,nominalEndMs:n.end*c.nominalEighthMs})),
    hearingVerified:false,performanceMeasured:false});
}
