const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
const option=(id,label)=>({id,label});
const documents=[
  {id:'print-6',label:'1751 年原印本文字',description:'第十八例文字说明，第 6 页。短引文保留英语；省略处另作说明。'},
  {id:'editor-note',label:'本练习编者释义',description:'项目对原文条件的中文说明，不是另一份原件，也不是逐字原文。'},
  {id:'lab-card',label:'本练习声音记录卡',description:'记录原创合成片段的时间，不见证十八世纪怎样演奏。'}
];
const quotes=[
  {id:'q1',section:'第一款',text:'proper for quick Movements'},
  {id:'q2',section:'第一款',text:'pass immediately to the ensuing Note'},
  {id:'q3',section:'第二款',text:'quick and long'},
  {id:'q4',section:'第二款',text:'if you make it short'},
  {id:'q5',section:'第二款',text:'plain and soft'},
  {id:'q6',section:'第二款',text:'may then express'}
];
const reasons=[option('handoff-gap','下一音前留下了空白'),option('quiet-level','余段平直，但数字电平不低'),option('ongoing-alternation','在检验窗内仍有另一音高')];
const limits=[option('local-only','只核查本题做成的声音；原文的效果是可能而非保证'),
  option('historic-recording','这就是原作者时代的实际发声'),option('listener-guarantee','这保证每位听众产生同样感受')];
const citation={
  title:'Francesco Geminiani，London 1751，Op. IX，第十八例文字，第 6 页',
  archive:'https://www.loc.gov/item/05004995/',
  leaf:'https://s9.imslp.org/files/imglnks/usimg/4/42/IMSLP05501-Geminiani_art-of-playing.pdf#page=7',
  curriculum:'https://www.geidai.ac.jp/wp-content/uploads/2026/03/cur_b2026.pdf#page=46',
  rights:'原著公版；档案目录：Library of Congress, Music Division。只摘六处短词组，不嵌扫描或录音。'
};
const score=(measure,midi,startMs,endMs)=>({measure,midi,startMs,endMs});
const window=(id,measure,startMs,endMs)=>({id,measure,startMs,endMs});
const fieldsA=[option('quoteA','应引用的动作词组')];
const fieldsB=[option('quoteA','余下时段的状态'),option('quoteCondition','限定条件'),option('quoteModal','语气的限度')];
const shared={quotes,documents,reasons,limits,citation};
const cases=freeze({
  guide:{...shared,id:'guide',title:'导练 · 紧接还是隔开',brief:'看原文如何连接装饰与下一音；用同一份原创谱、两条声音记录保留支持和反例。',
    barMs:480,durationMs:1440,score:[score(1,65,120,420),score(2,67,480,960),score(3,64,960,1260),score(3,62,1260,1380)],
    windows:[window('g1',1,420,480),window('g2',2,720,780),window('g3',2,900,960),window('g4',3,960,1020)],
    clips:[option('A','片段 A'),option('B','片段 B')],quoteFields:fieldsA},
  transfer:{...shared,id:'transfer',title:'迁移 · 条件与语气',brief:'保留作者对缩短装饰、余下时段和表达效果的不同用词；两个反例需要不同的证据说明。',
    barMs:600,durationMs:1800,score:[score(1,69,120,500),score(2,74,600,1200),score(3,72,1200,1560)],
    windows:[window('t1',1,500,600),window('t2',2,650,700),window('t3',2,900,980),window('t4',3,1200,1280)],
    clips:[option('A','片段 A'),option('B','片段 B'),option('C','片段 C')],quoteFields:fieldsB}
});
const note=(midi,atMs,endMs,gainDrop=null)=>({midi,hz:440*2**((midi-69)/12),atMs,endMs,gain:.10,attackMs:10,releaseMs:20,wave:'sine',gainDrop});
const g=end=>[note(65,120,420),note(69,480,600),note(67,600,720),note(69,720,840),note(67,840,end),note(64,960,1260),note(62,1260,1380)];
const t=(starts,drop)=>[note(69,120,500),...[76,74,72,74].map((m,i)=>note(m,starts[i],starts[i+1]??1200,i===3?drop:null)),note(72,1200,1560)];
const schedules=freeze({
  guide:{A:g(900),B:g(960)},
  transfer:{
    A:t([600,650,700,750],{fromMs:760,toMs:800,gain:.04}),
    B:t([600,650,700,750],null),
    C:t([600,740,880,1020],{fromMs:1030,toMs:1060,gain:.04})
  }
});
const own=(o,k)=>Object.hasOwn(o,k);
const exact=(v,keys)=>v!==null&&typeof v==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(v))&&
  Reflect.ownKeys(v).length===keys.length&&keys.every(k=>own(Object.getOwnPropertyDescriptor(v,k)??{},'value'));
export const getStudy=id=>typeof id==='string'&&own(cases,id)?cases[id]:null;
const fields=['source','quoteA','quoteCondition','quoteModal','support','counter','window','reason','limit'];
export function emptyDraft(id){
  return getStudy(id)?freeze(Object.fromEntries([['caseId',id],...fields.map(k=>[k,null])])):null;
}
function options(s,k){
  if(s.quoteFields.some(q=>q.id===k))return s.quotes;
  return ({source:s.documents,support:s.clips,counter:s.clips,window:s.windows,reason:s.reasons,limit:s.limits})[k]??[];
}
const accepts=(s,k,v)=>v===null||options(s,k).some(o=>o.id===v);
const valid=(s,d)=>Boolean(s&&exact(d,['caseId',...fields])&&d.caseId===s.id&&fields.every(k=>accepts(s,k,d[k])));
export function update(id,d,action){
  const s=getStudy(id);
  if(!valid(s,d)||!exact(action,['field','value'])||!fields.includes(action.field)||!accepts(s,action.field,action.value))return null;
  return freeze({...d,[action.field]:action.value});
}
export function auditionPlan(id,clip){
  const s=getStudy(id);
  if(!s||typeof clip!=='string'||!s.clips.some(item=>item.id===clip))return null;
  return freeze({caseId:id,clip,durationMs:s.durationMs,events:schedules[id][clip]});
}
const target=s=>s.windows[2];
function observe(s,clip){
  const plan=auditionPlan(s.id,clip);
  if(!plan)return null;
  const w=target(s),o=s.score[1],hits=plan.events.filter(e=>e.atMs<w.endMs&&e.endMs>w.startMs);
  if(s.id==='guide'){
    if(!plan.events.some(e=>e.atMs===o.endMs&&e.midi===s.score[2].midi))return null;
    if(hits.some(e=>e.atMs<=w.startMs&&e.endMs===o.endMs))return 'fits';
    if(hits.length===0)return 'handoff-gap';
  }else if(hits.length===1&&hits[0].atMs<=w.startMs&&hits[0].endMs>=w.endMs){
    const n=hits[0];
    if(n.midi!==o.midi&&plan.events.some(e=>e.atMs>=w.endMs&&e.atMs<o.endMs))return 'ongoing-alternation';
    if(n.midi===o.midi&&n.endMs===o.endMs){
      if(n.gainDrop?.toMs<=w.startMs&&3*(n.gainDrop.toMs-o.startMs)<=o.endMs-o.startMs&&n.gainDrop.gain<n.gain)return 'fits';
      if(n.gainDrop===null)return 'quiet-level';
    }
  }
  return null;
}
export function grade(id,d){
  const s=getStudy(id);
  if(!valid(s,d))return null;
  const active=['source',...s.quoteFields.map(q=>q.id),'support','counter','window','reason','limit'];
  const complete=active.every(k=>d[k]!==null),source=d.source==='print-6';
  const quote=id==='guide'?d.quoteA==='q2':d.quoteA==='q5'&&d.quoteCondition==='q4'&&d.quoteModal==='q6';
  const support=observe(s,d.support)==='fits',counterFact=observe(s,d.counter),counter=counterFact!==null&&counterFact!=='fits';
  const window=d.window===target(s).id,reason=counter&&d.reason===counterFact,limit=d.limit==='local-only';
  return freeze({complete,source,quote,support,counter,window,reason,limit,passed:complete&&source&&quote&&support&&counter&&window&&reason&&limit});
}
