// Original classroom-planning examples. This grades an authored cue/part/support
// configuration, not the movement or learning of a real student.
export const AXES=Object.freeze(['handoff','pattern','support']);
export const TRACKS=Object.freeze(['pulse','demonstrator','percussion']);
export const SCOPES=Object.freeze(['all',...TRACKS]);
const SHIFT=Object.freeze({early:-1,'on-time':0,late:1});
const VOICES=Object.freeze({
 pulse:Object.freeze({length:72,rise:5,fall:32,partials:Object.freeze([[1,1],[2,.27]].map(Object.freeze))}),
 demonstrator:Object.freeze({length:106,rise:4,fall:48,partials:Object.freeze([[1,1],[2.13,.38],[3.47,.21]].map(Object.freeze))}),
 percussion:Object.freeze({length:126,rise:3,fall:62,partials:Object.freeze([[1,1],[1.62,.29],[2.71,.14]].map(Object.freeze))}),
});

function freeze(value){
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){
  for(const item of Object.values(value))freeze(item);
  Object.freeze(value);
 }
 return value;
}
const books=freeze([
 {id:'guide',title:'引导工单 · 二拍踏步转木块',meter:'2/4',tempo:'四分音符 = 150',bpm:150,beatUnit:'四分音符',
  stepMs:200,slots:16,entrySlot:8,groupEvery:2,barEvery:4,
  task:'把前两小节的动作示范交给后两小节的木块。脚步维持每拍；新声部从第三小节首拍进入，保持动作中短而不匀的敲击间距。之后示范者不再替奏。',
  rhythms:{target:[0,2,3,6],'same-count':[0,2,4,6],flatten:[0,2,4]}},
 {id:'transfer',title:'迁移工单 · 三分拍步转木块',meter:'6/8',tempo:'附点四分音符约 111',bpm:60000/540,beatUnit:'附点四分音符',
  stepMs:180,slots:24,entrySlot:12,groupEvery:3,barEvery:6,
  task:'脚步现在每组三个等长小格才落一次。把这次新的动作型交给木块，从第三小节首拍进入；脚步仍在，动作示范者必须独立退场。',
  rhythms:{target:[0,2,3,8,9],'same-count':[0,1,3,8,9],flatten:[0,3,6,9]}},
]);
const byId=id=>books.find(c=>c.id===id)??null;
const opt=(id,label)=>({id,label});
const formatSlots=xs=>xs.map(i=>i+1).join('、');
function publicCase(c){
 const {id,title,meter,tempo,bpm,beatUnit,stepMs,slots,entrySlot,groupEvery,barEvery,task}=c;
 const handoff=[
  opt('early','整段第 '+entrySlot+' 格起'),
  opt('on-time','整段第 '+(entrySlot+1)+' 格起'),
  opt('late','整段第 '+(entrySlot+2)+' 格起'),
 ];
 const pattern=Object.entries(c.rhythms).map(([name,value])=>opt(name,'从入口数，第 '+formatSlots(value)+' 格敲击'));
 const support=[
  opt('withdraw','到交接线退场；脚步保留'),
  opt('double','示范按原示范节奏继续敲整句'),
  opt('entry-only','示范在交接线多敲一次'),
 ];
 // No fixed-position password; actual assessment is on cue, onset and support.
 if(id==='transfer'){
  handoff.unshift(handoff.pop());pattern.push(pattern.shift());support.reverse();
 }
 return {id,title,meter,tempo,bpm,beatUnit,stepMs,slots,entrySlot,groupEvery,barEvery,task,choices:{handoff,pattern,support}};
}
export const CASES=freeze(books.map(publicCase));
export const getCase=id=>CASES.find(c=>c.id===id)??null;
export const emptyDraft=()=>({handoff:null,pattern:null,support:null});
function valid(id,draft){
 const c=getCase(id);
 return Boolean(c&&draft&&typeof draft==='object'&&!Array.isArray(draft)&&
  Object.keys(draft).length===AXES.length&&AXES.every(axis=>Object.hasOwn(draft,axis)&&
   c.choices[axis].some(choice=>draft[axis]===choice.id)));
}
export function grade(id,draft){
 const axes={handoff:false,pattern:false,support:false};
 if(!valid(id,draft))return freeze({ready:false,passed:false,axes,feedback:{}});
 const c=byId(id);
 axes.handoff=draft.handoff==='on-time';
 axes.pattern=draft.pattern==='target';
 axes.support=draft.support==='withdraw';
 const picked=c.rhythms[draft.pattern];
 return freeze({ready:true,passed:AXES.every(a=>axes[a]),axes,feedback:{
  handoff:axes.handoff?'第三小节首拍接手，木块第一击和同一个主拍对齐。':
   '第一击出现在整段第 '+(c.entrySlot+SHIFT[draft.handoff]+1)+' 格，工单要求第 '+(c.entrySlot+1)+' 格；保持脚步不变，移动整个木块句。',
  pattern:axes.pattern?'从入口数，动作与木块的敲击格相同：'+formatSlots(picked)+'。脚步节拍没有替代其中的分格。':
   draft.pattern==='same-count'?'木块和动作的敲击次数相同，但落格不全相同。核对这条木块线是否保留了示范的间隔。':
    '只留下部分主拍会丢失动作里短的不等距间隔。不要把脚步和敲击线合成一条。',
  support:axes.support?'交接以后只保留背景脚步与木块声；示范音轨完全退出。':
   draft.support==='entry-only'?'交接处还有一次示范击；按本工单，从第一击起就必须只由木块承担。':
    '示范音轨还在后半段敲击。对照可以试听，但不能用这版作独立打击的证据。',
 }});
}
function build(c,draft){
 const {id,stepMs,slots,entrySlot,groupEvery,barEvery}=c,durationMs=slots*stepMs;
 const events=[],percussionEntrySlot=draft?entrySlot+SHIFT[draft.handoff]:null;
 const add=(track,slot,accent=false)=>{
  const startMs=slot*stepMs;
  const [frequency,gain]=track==='pulse'?(accent?[194,.068]:[148,.044]):
   track==='demonstrator'?[330,.088]:[520,.108];
  events.push({track,slot,startMs,endMs:startMs+VOICES[track].length,frequency,gain,accent});
 };
 for(let s=0;s<slots;s+=groupEvery)add('pulse',s,s%barEvery===0);
 for(const s of c.rhythms.target)add('demonstrator',s);
 if(draft){
  for(const s of c.rhythms[draft.pattern])add('percussion',percussionEntrySlot+s);
  if(draft.support==='entry-only')add('demonstrator',entrySlot);
  if(draft.support==='double')for(const s of c.rhythms.target)add('demonstrator',entrySlot+s);
 }
 events.sort((a,b)=>a.slot-b.slot||TRACKS.indexOf(a.track)-TRACKS.indexOf(b.track));
 return freeze({id,durationMs,stepMs,slots,entrySlot,percussionEntrySlot,groupEvery,barEvery,events});
}
export function makePlan(id,draft){
 return valid(id,draft)?build(byId(id),draft):null;
}
export function makeReferencePlan(id){
 const c=byId(id);return c?build(c,null):null;
}
export function renderPcm(plan,sampleRate=48000,scope='all'){
 if(!Number.isInteger(sampleRate)||sampleRate<8000||sampleRate>192000||!SCOPES.includes(scope))
  throw new RangeError('Unsupported movement handoff audio configuration');
 if(plan===null)return new Float32Array(0);
 const c=plan&&byId(plan.id),own=(o,k)=>Object.hasOwn(o,k);
 if(!c||plan.durationMs!==c.stepMs*c.slots||!Array.isArray(plan.events)||plan.events.length<8||plan.events.length>23)
  throw new TypeError('Invalid movement handoff audition plan');
 const frame=ms=>Math.round(ms*sampleRate/1000),limit=frame(plan.durationMs);
 const out=new Float32Array(limit);
 let beforeSlot=-1,beforeTrack=-1;
 for(const event of plan.events){
  const {track,slot,startMs,endMs,frequency,gain,accent}=event;
  const trackIndex=TRACKS.indexOf(track);
  if(!own(VOICES,track)||!Number.isInteger(slot)||slot<0||slot>=c.slots||slot<beforeSlot||
   (slot===beforeSlot&&trackIndex<=beforeTrack)||startMs!==slot*c.stepMs||
   endMs!==startMs+VOICES[track].length||endMs>plan.durationMs||typeof accent!=='boolean')
   throw new TypeError('Invalid movement handoff clock event');
  const [hz,level]=track==='pulse'?(accent?[194,.068]:[148,.044]):
   track==='demonstrator'?[330,.088]:[520,.108];
  if(hz!==frequency||level!==gain||(accent&&(track!=='pulse'||slot%c.barEvery!==0))||
   (track==='pulse'&&(slot%c.groupEvery!==0||accent!==(slot%c.barEvery===0))))
   throw new TypeError('Invalid movement handoff tone');
  beforeSlot=slot;beforeTrack=trackIndex;
  if(scope!=='all'&&track!==scope)continue;
  const first=frame(startMs),last=frame(endMs),voice=VOICES[track],rise=frame(voice.rise),fall=frame(voice.fall);
  const step=2*Math.PI*frequency/sampleRate;
  for(let i=first;i<last;i++){
   const offset=i-first,p=offset*step;
   const envelope=Math.min(1,offset/rise,(last-1-i)/fall);
   let sample=0;
   for(const [factor,weight] of voice.partials)sample+=weight*Math.sin(p*factor);
   out[i]+=sample*gain*envelope;
  }
 }
 return out;
}
