const freeze=value=>{if(value&&typeof value==='object'&&!Object.isFrozen(value)){for(const item of Object.values(value))freeze(item);Object.freeze(value);}return value;};
const section='https://versuch.cpebach.org/v-html/part-I/chapter-2/section-2/';
const source={
  course:'https://e-catalogue.jhu.edu/peabody/degree-diploma-programs/harpsichord-bachelor-music/',
  rule:section+'I-2-2-p11.html', borrowing:section+'I-2-2-p24.html', exceptions:section+'I-2-2-p16.html'
};
const note=(midi,start,end)=>({midi,start,end});
const reattack={id:'reattack',label:'按小音符重新触键'};
const merge={id:'merge',label:'同音直接延续，不重新触键'};
const cases=freeze({
  guide:{
    id:'guide', title:'导练 · 二拍子短句', brief:'按这一练习的长倚音规则，把小音符排进主音的书写时值；前一音与低音不应被挪动。',
    meter:'2/4',tickMs:180,ticks:16,barStarts:[0,8],beatStarts:[0,4,8,12],
    prior:note(67,0,4),owner:{...note(64,4,8),graceMidi:65},ending:note(62,9,16),
    bass:[note(55,0,4),note(60,4,8),note(55,8,16)],
    joinOptions:[reattack],source
  },
  transfer:{
    id:'transfer',title:'迁移 · 有弱起的复拍短句',brief:'弱起末音与小音符同高；按这一谱例原写的小音符重新起音，在附点主音的书写时值内完成解决。',
    meter:'6/8',tickMs:150,ticks:24,barStarts:[6,18],beatStarts:[0,6,12,18],
    prior:note(57,0,6),owner:{...note(59,6,12),graceMidi:57},ending:note(57,13,24),
    bass:[note(50,0,6),note(55,6,12),note(50,12,24)],
    joinOptions:[reattack,merge],source
  }
});
const own=(o,k)=>Object.hasOwn(o,k);
const exact=(value,keys)=>value!==null&&typeof value==='object'&&
  [Object.prototype,null].includes(Object.getPrototypeOf(value))&&Reflect.ownKeys(value).length===keys.length&&
  keys.every(key=>own(Object.getOwnPropertyDescriptor(value,key)??{},'value'));
export const getStudy=(id='guide')=>typeof id==='string'&&own(cases,id)?cases[id]:null;
const fields=['start','resolve','end','join'];
const limit=(s,value)=>Number.isSafeInteger(value)&&value>=1&&value<=s.ending.start;
const fieldOK=(s,type,value)=>value===null||(type==='join'?s.joinOptions.some(option=>option.id===value):limit(s,value));
const draftOK=(s,d)=>s&&exact(d,['caseId',...fields])&&d.caseId===s.id&&fields.every(k=>fieldOK(s,k,d[k]));
export function emptyDraft(id){
  const s=getStudy(id);
  return s?freeze({caseId:s.id,start:null,resolve:null,end:null,join:null}):null;
}
export function update(id,d,action){
  const s=getStudy(id);
  if(!draftOK(s,d)||!exact(action,['type','value'])||!fields.includes(action.type)||!fieldOK(s,action.type,action.value))return null;
  return freeze({...d,[action.type]:action.value});
}
function construct(s,d){
  const complete=Boolean(draftOK(s,d)&&fields.every(k=>d[k]!==null));
  const valid=complete&&d.start<d.resolve&&d.resolve<d.end&&(d.join!=='merge'||d.start<=s.prior.end);
  if(!valid)return {complete,valid:false};
  const prior=d.join==='merge'?note(s.prior.midi,s.prior.start,d.resolve):note(s.prior.midi,s.prior.start,Math.min(s.prior.end,d.start));
  const grace=d.join==='merge'?null:note(s.owner.graceMidi,d.start,d.resolve);
  const main=note(s.owner.midi,d.resolve,d.end);
  return {complete,valid,prior,grace,main,notes:[prior,...(grace?[grace]:[]),main,s.ending]};
}
export function grade(id,d){
  const s=getStudy(id),p=construct(s,d);
  const ownerStart=p.valid&&d.start===s.owner.start;
  const ownerEnd=p.valid&&p.main.end===s.owner.end;
  const span=p.valid?p.main.end-d.start:0, delay=p.valid?p.main.start-d.start:0;
  const split=p.valid&&(s.id==='guide'?2*delay===span:3*delay===2*span);
  const priorPreserved=p.valid&&p.prior.end>=s.prior.end;
  const attack=p.valid&&p.grace!==null;
  const bassAnchor=attack&&s.bass.some(b=>p.grace.start===b.start&&p.main.start<b.end&&b.start===s.owner.start);
  return freeze({complete:p.complete,valid:p.valid,ownerStart,ownerEnd,split,priorPreserved,attack,bassAnchor,
    passed:ownerStart&&ownerEnd&&split&&priorPreserved&&attack&&bassAnchor});
}
const leadMs=80,tailMs=80;
const hz=midi=>440*2**((midi-69)/12);
export function auditionPlan(id,d,scope='mix'){
  if(scope!=='melody'&&scope!=='mix')return null;
  const s=getStudy(id),p=construct(s,d);
  if(!p.valid)return null;
  const clock=tick=>leadMs+s.tickMs*tick;
  const event=(voice,n)=>({voice,midi:n.midi,hz:hz(n.midi),atMs:clock(n.start),endMs:clock(n.end),gain:.09,attackMs:10,releaseMs:24,wave:'sine'});
  const events=[...p.notes.map(n=>event('melody',n)),...(scope==='mix'?s.bass.map(n=>event('bass',n)):[])];
  events.sort((a,b)=>a.atMs-b.atMs||Number(a.voice==='melody')-Number(b.voice==='melody'));
  return freeze({caseId:s.id,scope,durationMs:clock(s.ticks)+tailMs,events});
}
