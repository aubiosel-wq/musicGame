export const VOICES=Object.freeze({upper:'上声部',lower:'低声部'});
export const OBS=Object.freeze({
 'a-gate':'A 先于 B 收音','b-gate':'B 先于 A 收音','a-level':'A 的该音声部增益更高','b-level':'B 的该音声部增益更高',
});
export const PRIORITIES=Object.freeze({gate:'句读：让一个声部的停顿更清楚',level:'接话：让一个声部的回应更显眼'});
export const CONTROLS=Object.freeze({raw:'原始 A/B',gate:'统一收音时刻',level:'统一声部增益'});
export const KEY_NAMES=['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const pitchName=m=>KEY_NAMES[m%12]+(Math.floor(m/12)-1);
export const hz=m=>440*2**((m-69)/12);
export const GAP=.31;
const deep=x=>{if(x&&typeof x==='object'&&!Object.isFrozen(x)){for(const v of Object.values(x))deep(v);Object.freeze(x);}return x;};
const create=(id,title,bpm,beats,upper,lower,change)=>deep({id,title,bpm,beats,end:4*beats,step:30/bpm,
 notes:[...upper.map(r=>['upper',...r]),...lower.map(r=>['lower',...r])]
  .map(([voice,on,written,pitch])=>({id:voice+'-'+on,voice,on,written,pitch})).sort((a,b)=>a.on-b.on||(a.voice==='upper'?-1:1)),
 change});
export const CASES=Object.freeze({
 guide:create('guide','石阶里的回信',100,4,[
  [0,2,64],[2,2,67],[4,2,69],[6,2,67],[8,2,65],[10,2,64],[12,2,62],[14,2,60],
 ],[
  [0,2,48],[2,2,55],[4,2,57],[6,2,55],[8,2,53],[10,2,55],[12,2,59],[14,2,48],
 ],{
  a:{'upper-2':{end:3.19},'upper-6':{end:6.95},'lower-4':{gain:.047},'lower-12':{gain:.047}},
  b:{'upper-2':{end:3.86},'upper-6':{end:7.84},'lower-4':{gain:.103},'lower-12':{gain:.103}},
 }),
 transfer:create('transfer','踏雪回廊',126,3,[
  [1,2,70],[3,2,74],[5,2,72],[7,2,69],[9,2,67],[11,1,65],
 ],[
  [0,3,53],[3,3,57],[6,2,60],[8,2,55],[10,2,53],
 ],{
  a:{'lower-3':{end:5.88},'lower-8':{end:9.88},'upper-1':{gain:.116},'upper-7':{gain:.116}},
  b:{'lower-3':{end:5},'lower-8':{end:9.05},'upper-1':{gain:.051},'upper-7':{gain:.051}},
 }),
});
const note=(brief,id)=>brief.notes.find(n=>n.id===id);
export function location(brief,on){
 const u=brief.beats*2,local=on%u;
 return '第 '+(Math.floor(on/u)+1)+' 小节 · '+(1+Math.floor(local/2))+(local%2?'&':'');
}
function realized(brief,e,take){
 const x=brief.change[take]?.[e.id]??{};
 return {end:x.end??(e.on+e.written-.12),gain:x.gain??(e.voice==='upper'?.088:.052)};
}
export function pair(brief,id,control='raw'){
 const e=note(brief,id);if(!e)return null;
 const a=realized(brief,e,'a'),rawB=realized(brief,e,'b'),b={...rawB};
 if(control==='gate')b.end=a.end;
 if(control==='level')b.gain=a.gain;
 return {event:e,a,b};
}
export function contrast(brief,id,kind,control='raw'){
 const row=pair(brief,id,control);if(!row)return null;
 const {event:e,a,b}=row;
 if(kind==='gate'){
  const next=brief.notes.find(n=>n.voice===e.voice&&n.on>e.on);
  if(!next||Math.max(a.end,b.end)>next.on)return null;
  const delta=(b.end-a.end)*brief.step;
  if(Math.abs(delta)<.040)return null;
  return {kind,take:delta>0?'a':'b',delta,after:next.on,gaps:[(next.on-a.end)*brief.step,(next.on-b.end)*brief.step]};
 }
 if(kind==='level'){
  const rate=a.gain/b.gain;const delta=20*Math.log10(rate);
  if(Math.abs(delta)<3)return null;
  // "Response exposed" is compared in an actual overlap with the other score voice.
  const partner=brief.notes.find(other=>{
   if(other.voice===e.voice)return false;
   const common=pair(brief,other.id,control);
   return other.on<=e.on&&Math.min(common.a.end,common.b.end,a.end,b.end)-e.on>.10/brief.step;
  });
  return partner?{kind,take:delta>0?'a':'b',delta,partner:partner.id}:null;
 }
 return null;
}
export function grade(brief,{priority,preferred,support,counter,control}){
 const validPreference=['gate','level'].includes(priority)&&['a','b'].includes(preferred);
 const validCard=(card,kind,take)=>{
  if(!card||!OBS[card.observation]||!note(brief,card.event))return {pass:false,reason:'missing'};
  const [letter,attribute]=card.observation.split('-');
  const observed=contrast(brief,card.event,attribute);
  if(!observed||observed.take!==letter)return {pass:false,reason:'fact'};
  if(kind!==attribute||take!==letter)return {pass:false,reason:'relevance'};
  return {pass:true,reason:null,kind:attribute,take:letter};
 };
 const s=validCard(support,priority,preferred),rivalKind=priority==='gate'?'level':'gate',rivalTake=preferred==='a'?'b':'a';
 const r=validCard(counter,rivalKind,rivalTake);
 const same=support?.event&&support.event===counter?.event;
 if(same){r.pass=false;r.reason='same';}
 const test=Boolean(s.pass&&r.pass&&control===priority&&!contrast(brief,support.event,priority,control)&&contrast(brief,counter.event,rivalKind,control)?.take===rivalTake);
 return {pass:Boolean(validPreference&&s.pass&&r.pass&&test),validPreference,support:s,counter:r,controlled:test};
}
export function bounds(brief,id){
 const e=note(brief,id);if(!e)return [0,brief.end];
 let around=Math.max(0,e.on-1.25),prior;
 do{prior=around;around=Math.min(prior,...brief.notes.filter(n=>n.on<prior&&n.on+n.written>prior).map(n=>n.on));}while(around!==prior);
 return [around,Math.min(brief.end,e.on+e.written+1.5)];
}
export function playPlan(brief,order,control='raw',local=null){
 const [start,end]=bounds(brief,local),span=(end-start)*brief.step,events=[];
 for(const [i,take] of order.entries()){
  const base=i*(span+GAP);
  for(const row of brief.notes){
   if(row.on<start||row.on>=end)continue;
   const x=pair(brief,row.id,control)[take];
   events.push({id:row.id,take,voice:row.voice,pitch:row.pitch,at:base+(row.on-start)*brief.step,
     off:base+(Math.min(end,x.end)-start)*brief.step,gain:x.gain});
  }
 }
 return {events,span,duration:order.length*span+Math.max(0,order.length-1)*GAP};
}
