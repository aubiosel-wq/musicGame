// All positions are exact eighth-note cells. A held cell never schedules another attack.
export const FORMS=Object.freeze(['text','board']);
export const ALLOCATIONS=Object.freeze(['text','board','both']);
export const KINDS=Object.freeze(['rest','attack','hold']);
export const NOTE_RANGE=Object.freeze({min:57,max:76});
export const FORM_NAMES=Object.freeze({text:'文字时间谱',board:'高对比图形谱',both:'同时预留文字与图形'});
export const KIND_NAMES=Object.freeze({rest:'休止',attack:'起音',hold:'沿用上一音'});
const cell=(kind,pitch=null)=>Object.freeze({kind,pitch});
const R=()=>cell('rest'), A=n=>cell('attack',n), H=n=>cell('hold',n);
const freezeRows=rows=>Object.freeze(rows.map(Object.freeze));
const station=(id,name,need,forms,slots,pending=false)=>Object.freeze({id,name,need,forms:Object.freeze(forms),slots:Object.freeze(slots),pending});
const lab=(m)=>Object.freeze({...m,score:Object.freeze(m.score),groups:Object.freeze(m.groups),
  repairs:Object.freeze({text:freezeRows(m.repairs.text),board:freezeRows(m.repairs.board)}),
  capacity:Object.freeze({text:2,board:1}),
});
export const LABS=Object.freeze({
  guide:lab({
    id:'guide',title:'回声回廊',caption:'两小节 C 大调 · 4/4 · 每格一枚八分音符',tonal:'C 大调',beats:4,bpm:104,
    score:[A(60),H(60),R(),A(64),H(64),R(),A(67),H(67),H(67),H(67),A(67),R(),A(64),H(64),A(65),H(65)],
    repairs:{text:[[3,A(65)],[5,A(64)]],board:[[8,A(67)],[10,H(67)]]},
    groups:[
      station('window','窗边席','只有逐格文字播报可用；上半轮才能到场。',['text'],[1]),
      station('upper','看台席','使用黑白大谱板，必须能区分符号；两轮均可。',['board'],[1,2]),
      station('center','中庭席','文字与图形都能用；只参加下半轮。',['text','board'],[2]),
    ],
  }),
  transfer:lab({
    id:'transfer',title:'雾灯小径',caption:'两小节 F 大调 · 3/4 · 新跨线位置',tonal:'F 大调',beats:3,bpm:92,
    score:[A(65),H(65),A(69),H(69),R(),A(62),H(62),H(62),A(70),A(70),H(70),R()],
    repairs:{text:[[4,H(69)],[8,A(71)],[9,H(71)]],board:[[2,R()],[3,A(69)],[6,A(62)],[11,H(70)]]},
    groups:[
      station('north','北廊席','下半轮才有大字黑白投影；本席须用图形。',['board'],[2]),
      station('quiet','静读席','本席只取可逐格读取的文字；两轮均可。',['text'],[1,2]),
      station('bench','回廊席','未确认可用材料。两轮均可；同时预留两份，不能替本席判断偏好。',['both'],[1,2],true),
      station('arrival','后到席','只参加下半轮；本席只取文字。',['text'],[2]),
    ],
  }),
});
export function position(lab,at){
  const size=lab.beats*2,inBar=at%size;
  return {bar:1+Math.floor(at/size),beat:1+Math.floor(inBar/2),half:inBar%2};
}
export function beatLabel(lab,at){
  const {bar,beat,half}=position(lab,at);
  return '第 '+bar+' 小节 · '+beat+(half?' 后半拍':' 正拍');
}
export const pitchName=n=>['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][n%12]+(Math.floor(n/12)-1);
export function normalizeCell(value){
  if(value?.kind==='rest')return R();
  if((value?.kind!=='attack'&&value?.kind!=='hold')||!Number.isInteger(value.pitch)||value.pitch<NOTE_RANGE.min||value.pitch>NOTE_RANGE.max)return null;
  return cell(value.kind,value.pitch);
}
export function blank(lab){
  const drafts=Object.fromEntries(FORMS.map(f=>[f,lab.score.map(x=>({...x}))]));
  for(const f of FORMS)for(const [i,replacement] of lab.repairs[f])drafts[f][i]={...replacement};
  return {drafts,assignments:Object.fromEntries(lab.groups.map(g=>[g.id,{form:'',slot:0}]))};
}
// Rests terminate a note. An explicit attack always starts a new event, even at the same pitch.
export function eventLedger(cells){
  const events=[],orphans=[],invalid=[];
  let active=null;
  for(const [at,raw] of cells.entries()){
    const note=normalizeCell(raw);
    if(!note){invalid.push(at);active=null;continue;}
    if(note.kind==='rest'){active=null;continue;}
    if(note.kind==='attack'){active={at,pitch:note.pitch,ticks:1};events.push(active);continue;}
    if(active&&active.pitch===note.pitch)active.ticks++;
    else {orphans.push(at);active=null;}
  }
  return {events,orphans,invalid};
}
export function assessForm(lab,raw){
  const slots=Array.isArray(raw)?raw:[];
  const cells=Array.from({length:lab.score.length},(_,i)=>slots[i]);
  const badLength=slots.length!==lab.score.length;
  const ledger=eventLedger(cells);
  const errors={rest:[],pitch:[],entry:[],link:ledger.orphans.slice(),invalid:ledger.invalid.slice()};
  for(const [at,expected] of lab.score.entries()){
    const got=normalizeCell(cells[at]);if(!got)continue;
    if((expected.kind==='rest')!==(got.kind==='rest')){errors.rest.push(at);continue;}
    if(got.kind==='rest')continue;
    if(got.pitch!==expected.pitch)errors.pitch.push(at);
    if(got.kind!==expected.kind)errors.entry.push(at);
  }
  return {pass:!badLength&&Object.values(errors).every(x=>x.length===0),errors,badLength,events:ledger.events,orphans:ledger.orphans};
}
const resources=id=>id==='both'?FORMS:FORMS.includes(id)?[id]:[];
export function grade(lab,plan){
  const forms=Object.fromEntries(FORMS.map(f=>[f,assessForm(lab,plan?.drafts?.[f])]));
  const use={1:{text:0,board:0},2:{text:0,board:0}};
  for(const g of lab.groups){
    const a=plan?.assignments?.[g.id];
    if(a?.slot===1||a?.slot===2)for(const id of resources(a.form))use[a.slot][id]++;
  }
  const groups=lab.groups.map(g=>{
    const a=plan?.assignments?.[g.id];
    const form=g.forms.includes(a?.form),slot=g.slots.includes(a?.slot);
    const reserved=resources(a?.form);
    const capacity=Boolean(use[a?.slot]&&reserved.length&&reserved.every(f=>use[a.slot][f]<=lab.capacity[f]));
    const evidence=Boolean(reserved.length&&reserved.every(f=>forms[f].pass));
    return {id:g.id,form,slot,capacity,evidence,pending:g.pending,pass:form&&slot&&capacity&&evidence};
  });
  return {forms,groups,use,pass:FORMS.every(f=>forms[f].pass)&&groups.every(g=>g.pass)};
}
// The same clock/timbre makes encoded differences audible. Invalid holds are not silently repaired.
export function audible(lab,score){
  const step=(60/lab.bpm)/2,ledger=eventLedger(score);
  return {
    duration:lab.score.length*step+.12,orphans:ledger.orphans,events:ledger.events.map(n=>({
      at:n.at,pitch:n.pitch,time:n.at*step,length:n.ticks*step,hz:440*2**((n.pitch-69)/12),
    })),
  };
}
