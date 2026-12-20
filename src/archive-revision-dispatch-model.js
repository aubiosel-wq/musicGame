import {getStudy as parentStudy,auditionPlan as parentPlan} from './english-source-counterclaim-model.js';

const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
const option=(id,label)=>({id,label});
const record=(id,label,root,parent,kind,clip,fromMs,toMs,version)=>({id,label,root,parent,kind,clip,fromMs,toMs,version});
const window=(id,label,startMs,endMs)=>({id,label,startMs,endMs});
const sources=anchor=>[
  {id:'print',label:'1751 原文的定位卡',kind:'primary',anchor},
  {id:'note',label:'项目编写的说明卡',kind:'commentary',anchor:null}
];
const decisions=[option('unknown','此范围还不能判断'),option('support-scoped','本窗口内获得支持'),option('refute','有实际反例，撤回这句概括')];
const reasons=[option('coverage-gap','前一段未收录'),option('observed-gap','录入范围里有明确空隙'),
  option('equal-late','证据窗内实音与数字电平都相同'),option('late-alternation','另一片段在证据窗内仍有不同音高')];
const keeps=[option('source-only','保留原文出处；先前未证只留作旧案记录'),option('late-only','保留先前窄窗中已证实的观察'),
  option('erase','撤回全部先前材料与观察')];
const shared={decisions,reasons,keeps,citation:parentStudy('guide').citation};
const studies=freeze({
  guide:{...shared,id:'guide',title:'导练 · 切掉的前一段',brief:'同一个后继音不能回答它前面是否有空。请从材料覆盖范围出发，再决定能否提交反证。',
    sources:sources('q2'),claims:[option('g-handoff','两版都无间隙地接入后继音')],
    windows:[window('g-handoff','交接全窗',900,1020),window('g-gap','后继音前的窄窗',900,960),window('g-next','后继音起奏窗',960,1020)],
    records:[
      record('g-b','G01','G-B',null,'origin','B',0,1440,1),
      record('g-a-cut','G02','G-A','g-a-full','derived','A',960,1020,1),
      record('g-a-copy','G03','G-A','g-a-cut','copy','A',960,1020,1),
      record('g-b-cut','G04','G-B','g-b','derived','B',960,1020,1),
      record('g-a-full','G05','G-A',null,'origin','A',0,1440,2),
      record('g-a-edge','G06','G-A','g-a-full','derived','A',901,1020,2)
    ]},
  transfer:{...shared,id:'transfer',title:'迁移 · 窄窗仍然成立',brief:'先写后段窄窗。收到早一段材料后，分开已经成立的局部判断和扩大后的说法。',
    sources:sources('q5'),claims:[option('t-late','只在后段窄窗相同'),option('t-broad','较宽的余段也始终相同')],
    windows:[window('t-late','已知后段窄窗',1060,1180),window('t-broad','较宽余段',900,1180),window('t-pivot','此前没比过的窄窗',900,980)],
    records:[
      record('t-a-late','T01','T-A','t-a-full','derived','A',1060,1180,1),
      record('t-a-copy','T02','T-A','t-a-late','copy','A',1060,1180,1),
      record('t-c-late','T03','T-C','t-c-full','derived','C',1060,1180,1),
      record('t-c-copy','T04','T-C','t-c-late','copy','C',1060,1180,1),
      record('t-c-tail','T05','T-C','t-c-full','derived','C',1060,1179,1),
      record('t-a-full','T06','T-A',null,'origin','A',0,1800,2),
      record('t-c-full','T07','T-C',null,'origin','C',0,1800,2),
      record('t-c-edge','T08','T-C','t-c-full','derived','C',901,1180,2)
    ]}
});
const own=(o,k)=>Object.hasOwn(o,k);
const fields=['source','left','right','claim','witness','decision','reason','keep'];
const blank=()=>Object.fromEntries(fields.map(k=>[k,null]));
const issued=new WeakSet();
const seal=o=>{freeze(o);issued.add(o);return o;};
export const getStudy=id=>typeof id==='string'&&own(studies,id)?studies[id]:null;
export function createRun(id){
  return getStudy(id)?seal({caseId:id,version:1,draft:blank(),read:[],observed:{},checked:null,initial:null,revision:null}):null;
}
const exact=(v,ks)=>v!==null&&typeof v==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(v))&&
  Reflect.ownKeys(v).length===ks.length&&ks.every(k=>own(Object.getOwnPropertyDescriptor(v,k)??{},'value'));
const find=(items,id)=>items.find(r=>r.id===id);
const avail=(s,v,id)=>s.records.find(r=>r.id===id&&r.version<=v);
const covers=(r,w)=>Boolean(r&&w&&r.fromMs<=w.startMs&&r.toMs>=w.endMs);
function origin(s,r){
  const seen=new Set();
  let n=r;
  while(n){
    if(seen.has(n.id))return null;
    seen.add(n.id);
    if(n.kind==='origin')return n.parent===null?n:null;
    const p=find(s.records,n.parent);
    if(!p||n.root!==p.root||n.clip!==p.clip||n.fromMs<p.fromMs||n.toMs>p.toMs)return null;
    if(n.kind==='copy'&&(n.fromMs!==p.fromMs||n.toMs!==p.toMs))return null;
    n=p;
  }
  return null;
}
const select=(s,run,k,v)=>{
  if(v===null)return true;
  if(k==='source')return Boolean(find(s.sources,v)&&run.read.includes(v));
  if(k==='left'||k==='right')return Boolean(avail(s,run.version,v)&&own(run.observed,v));
  if(k==='keep')return run.version===2&&Boolean(find(s.keeps,v));
  return Boolean(find(({claim:s.claims,witness:s.windows,decision:s.decisions,reason:s.reasons})[k]??[],v));
};
export function auditionPlan(run,id){
  if(!issued.has(run)||!run.read.includes(id))return null;
  const r=avail(getStudy(run.caseId),run.version,id);
  return origin(getStudy(run.caseId),r)?freeze({record:r,sourcePlan:parentPlan(run.caseId,r.clip)}):null;
}
const hits=(p,w)=>p.events.filter(e=>e.atMs<w.endMs&&e.endMs>w.startMs);
const stable=(p,w)=>{
  const ns=hits(p,w);
  if(ns.length!==1)return null;
  const n=ns[0];
  if(n.atMs+n.attackMs>w.startMs||n.endMs-n.releaseMs<w.endMs)return null;
  if(n.gainDrop&&n.gainDrop.toMs>w.startMs)return null;
  return {midi:n.midi,gain:n.gainDrop?.gain??n.gain};
};
const rules={
  guide:[['g-handoff','g-gap','unknown','coverage-gap',null],['g-handoff','g-gap','refute','observed-gap','source-only']],
  transfer:[['t-late','t-late','support-scoped','equal-late',null],['t-broad','t-pivot','refute','late-alternation','late-only']]
};
function inspect(s,run,l,r,c,w){
  if(!l||!r)return {coverage:false,condition:false};
  const a=parentPlan(s.id,l.clip),b=parentPlan(s.id,r.clip);
  if(s.id==='guide'){
    const next=find(s.windows,'g-next'),end=w.endMs;
    const agree=a.events.some(e=>e.atMs===end&&e.midi===64)&&b.events.some(e=>e.atMs===end&&e.midi===64);
    const before=hits(a,w).some(n=>n.atMs<=w.startMs&&n.endMs===end);
    if(run.version===1){
      const coverage=covers(l,c)&&covers(r,next)&&r.fromMs>=end;
      return {coverage,condition:coverage&&agree&&before};
    }
    const coverage=covers(l,c)&&covers(r,c);
    return {coverage,condition:coverage&&agree&&before&&hits(b,w).length===0};
  }
  const coverage=covers(l,c)&&covers(r,c),late=find(s.windows,'t-late');
  const x=stable(a,late),y=stable(b,late);
  const same=Boolean(x&&y&&x.midi===74&&y.midi===x.midi&&x.gain===.04&&y.gain===x.gain);
  const pivot=hits(b,w);
  const condition=run.version===1?same:Boolean(run.initial?.draft.claim==='t-late'&&same&&
    hits(a,w).some(n=>n.midi===74&&n.atMs<=w.startMs&&n.endMs>=w.endMs)&&
    pivot.length===1&&pivot[0].midi===72&&pivot[0].atMs<=w.startMs&&pivot[0].endMs>=w.endMs&&
    b.events.some(n=>n.midi===74&&n.atMs>=w.endMs&&n.atMs<c.endMs));
  return {coverage,condition:coverage&&condition};
}
export function grade(run){
  if(!issued.has(run))return null;
  const s=getStudy(run.caseId),d=run.draft,rule=rules[s.id][run.version-1];
  const [claimKey,witnessKey,decisionKey,reasonKey,keepKey]=rule;
  const l=avail(s,run.version,d.left),r=avail(s,run.version,d.right);
  const actual=inspect(s,run,l,r,find(s.windows,claimKey),find(s.windows,witnessKey));
  const complete=fields.every(k=>k==='keep'&&run.version===1||d[k]!==null)&&Boolean(l&&r&&own(run.observed,l.id)&&own(run.observed,r.id));
  const source=d.source==='print'&&run.read.includes('print');
  const [a,b]=[origin(s,l)?.id,origin(s,r)?.id];
  const roots=s.id==='guide'?a==='g-b'&&b==='g-a-full':a==='t-a-full'&&b==='t-c-full';
  const coverage=actual.coverage,claim=d.claim===claimKey,witness=d.witness===witnessKey;
  const decision=d.decision===decisionKey,reason=d.reason===reasonKey&&actual.condition,keep=d.keep===keepKey;
  return freeze({complete,source,roots,coverage,claim,witness,decision,reason,keep,passed:complete&&source&&roots&&coverage&&claim&&witness&&decision&&reason&&keep});
}
const finished=run=>Boolean(run.version===1?run.initial:run.revision);
const shape=(a,...fields)=>exact(a,['type','station',...fields]);
export function update(run,a){
  if(!issued.has(run)||!a||!own(Object.getOwnPropertyDescriptor(a,'type')??{},'value'))return null;
  const s=getStudy(run.caseId);
  if(a.type==='expand'&&shape(a)&&a.station==='media'){
    return run.version===1&&run.initial?seal({...run,version:2,draft:blank(),checked:null}):run;
  }
  if(finished(run))return run;
  if(a.type==='read'&&shape(a,'id')){
    const allowed=a.station==='source'?find(s.sources,a.id):a.station==='media'&&avail(s,run.version,a.id);
    return allowed&&!run.read.includes(a.id)?seal({...run,read:[...run.read,a.id]}):run;
  }
  if(a.type==='observe'&&shape(a,'id','mode')&&a.station==='media'&&['audio','timeline'].includes(a.mode)&&auditionPlan(run,a.id)){
    return run.observed[a.id]===a.mode?run:seal({...run,observed:{...run.observed,[a.id]:a.mode},checked:null});
  }
  if(a.type==='write'&&shape(a,'field','value')&&a.station==='review'&&fields.includes(a.field)&&select(s,run,a.field,a.value)){
    return run.draft[a.field]===a.value?run:seal({...run,draft:{...run.draft,[a.field]:a.value},checked:null});
  }
  if(a.type==='check'&&shape(a)&&a.station==='review'){
    const checked=grade(run);
    return checked.complete?seal({...run,checked}):run;
  }
  if(a.type==='file'&&shape(a)&&a.station==='review'&&run.checked?.passed&&grade(run).passed){
    const d=run.draft;
    const witness=[d.left,d.right].map(id=>({...avail(s,run.version,id),mode:run.observed[id]}));
    const receipt=freeze({caseId:run.caseId,version:run.version,draft:d,witness,priorVersion:run.version===2?1:null});
    return seal({...run,[run.version===1?'initial':'revision']:receipt});
  }
  return run;
}
