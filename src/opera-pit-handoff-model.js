// Original opera rehearsal material. No historical score, recording, speech,
// or live singer is modeled. Directions are local rehearsal contracts.
const TICK_MS=100,TAIL_TICKS=3,PICKUP_TICKS=2;
const slots=Object.freeze(['support1','support2','prep','launch']);
const scopes=Object.freeze(['all','stage','pit']);
const takes=Object.freeze([
 Object.freeze({id:'a',title:'初排 A'}),Object.freeze({id:'b',title:'复排 B'}),Object.freeze({id:'c',title:'第三轮 C'}),
]);
const option=(id,label)=>Object.freeze({id,label});
const anchorList=Object.freeze([
 option('line1','第一句净收音'),option('line2','第二句净收音'),option('ready','台上准备就绪'),
 option('pit1','乐池谱点一'),option('pit2','乐池谱点二'),option('number','谱面新段第一拍'),
 option('absolute','固定时轴格（不随来源）'),
]);
const ints=(a,b)=>Object.freeze(Array.from({length:b-a+1},(_,i)=>a+i));
const offsets=ints(-4,6),absoluteTicks=ints(2,120);
const note=(id,role,atTick,endTick,midi)=>Object.freeze({id,role,atTick,endTick,midi});
const authored=(role,rows)=>Object.freeze(rows.map(([at,end,midi],i)=>note(role+':'+i,role,at,end,midi)));
function take(anchors,voice,pit=[]){
 return Object.freeze({anchors:Object.freeze(anchors),voice:authored('voice',voice),pit:authored('pit-fixed',pit)});
}
const guideTakes=Object.freeze({
 a:take({line1:31,line2:61,ready:72},[[6,11,65],[14,19,67],[24,31,64],[42,47,65],[49,53,67],[56,61,65]]),
 b:take({line1:37,line2:69,ready:80},[[7,13,65],[17,22,67],[29,37,64],[47,51,65],[55,61,67],[65,69,65]]),
});
const transferTakes=Object.freeze({
 a:take({line1:40,line2:71,ready:80,pit1:30,pit2:55,number:90},
  [[33,36,67],[37,40,65],[58,62,66],[64,71,62]],[[35,38,69],[61,65,64]]),
 b:take({line1:42,line2:75,ready:84,pit1:30,pit2:55,number:90},
  [[34,38,67],[39,42,65],[59,63,66],[66,75,62]],[[35,38,69],[61,65,64]]),
 c:take({line1:45,line2:79,ready:88,pit1:34,pit2:59,number:94},
  [[37,42,67],[43,45,65],[62,66,66],[69,79,62]],[[39,42,69],[65,69,64]]),
});
function makeNumber(beatCount,melody,roots,pickup){
 const rows=[note('number-pickup','number-melody',-PICKUP_TICKS,0,pickup)];
 melody.forEach((phrase,bar)=>{
  const start=bar*beatCount*5;
  rows.push(note('number-bass:'+bar,'number-bass',start,start+beatCount*5-1,roots[bar]));
  phrase.forEach((midi,beat)=>{
   const at=start+beat*5;
   rows.push(note('number-melody:'+bar+':'+beat,'number-melody',at,at+(bar===melody.length-1&&beat===beatCount-1?5:4),midi));
  });
 });
 return Object.freeze(rows);
}
const guideNumber=makeNumber(3,[
 [65,69,67],[65,60,65],[67,70,69],[67,64,65],
 [72,69,67],[65,67,69],[67,64,62],[69,67,65],
],[41,45,46,48,41,38,48,41],60);
const transferNumber=makeNumber(4,[
 [62,65,69,67],[65,64,62,57],[65,69,67,65],
 [64,67,70,69],[65,64,61,57],[65,64,62,62],
],[50,46,53,43,45,50],57);
const bind=(anchor,offset)=>Object.freeze({anchor,offset});
const blank=()=>Object.fromEntries(slots.map(slot=>[slot,null]));
const fixed=d=>Object.freeze(Object.fromEntries(slots.map(k=>[k,d[k]===null?null:bind(d[k].anchor,d[k].offset)])));
const baseline=Object.freeze({
 guide:fixed({support1:bind('absolute',31),support2:bind('absolute',62),prep:bind('absolute',73),launch:bind('absolute',76)}),
 transfer:fixed({support1:bind('line1',0),support2:bind('line2',0),prep:bind('ready',1),launch:bind('ready',4)}),
});
const guideStudy=Object.freeze({
 id:'guide',title:'让台词交给乐池',meter:'3/4',tickMs:TICK_MS,numberBeatTicks:5,numberBars:8,numberTicks:120,pickupTicks:PICKUP_TICKS,
 slots,anchors:Object.freeze(anchorList.filter(a=>!a.id.startsWith('pit')&&a.id!=='number')),takes:Object.freeze(takes.slice(0,2)),offsets,absoluteTicks,
});
const transferStudy=Object.freeze({
 id:'transfer',title:'让乐池带出下一句',meter:'4/4',tickMs:TICK_MS,numberBeatTicks:5,numberBars:6,numberTicks:120,pickupTicks:PICKUP_TICKS,
 slots,anchors:anchorList,takes,offsets,absoluteTicks,
});
const score=Object.freeze({
 guide:Object.freeze({details:guideTakes,number:guideNumber,minimum:90,chords:Object.freeze([[48,52,55,58],[53,57,60]].map(Object.freeze))}),
 transfer:Object.freeze({details:transferTakes,number:transferNumber,minimum:98,chords:Object.freeze([[50,53,57],[45,49,52,55]].map(Object.freeze))}),
});
const authorities=Object.freeze({
 guide:Object.freeze(['line1','line2','ready','ready']),transfer:Object.freeze(['pit1','pit2','ready','number']),
});
const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
export function getStudy(id){return id==='guide'?guideStudy:id==='transfer'?transferStudy:null;}
export function emptyDraft(id){return getStudy(id)?fixed(blank()):null;}
export function startingDraft(id){return getStudy(id)?baseline[id]:null;}
function validBind(s,v){
 return v===null||(exact(v,['anchor','offset'])&&s.anchors.some(a=>a.id===v.anchor)&&
  (v.anchor==='absolute'?absoluteTicks:offsets).includes(v.offset));
}
const validDraft=(s,d)=>exact(d,slots)&&slots.every(k=>validBind(s,d[k]));
export function update(id,draft,action){
 const s=getStudy(id);
 if(!s||!validDraft(s,draft)||!exact(action,['type','slot','anchor','offset'])||action.type!=='bind'||!slots.includes(action.slot))return null;
 const {anchor,offset}=action,next=anchor===null&&offset===null?null:bind(anchor,offset);
 return validBind(s,next)?fixed({...draft,[action.slot]:next}):null;
}
const resolve=(details,b)=>b===null?null:b.anchor==='absolute'?b.offset:details.anchors[b.anchor]+b.offset;
const clock=(d,detail)=>Object.fromEntries(slots.map(k=>[k,resolve(detail,d[k])]));
export function grade(id,draft){
 const s=getStudy(id);
 if(!s||!validDraft(s,draft))return null;
 const complete=slots.every(k=>draft[k]!==null);
 const authority=slots.every((k,i)=>draft[k]?.anchor===authorities[id][i]);
 const rows=s.takes.map(({id:takeId})=>{
  const detail=score[id].details[takeId],c=clock(draft,detail),a=detail.anchors;
  const {support1,support2,prep,launch}=c,pickup=launch===null?null:launch-PICKUP_TICKS;
  const supports=id==='guide'?[a.line1,a.line2]:[a.pit1,a.pit2];
  const admits=(t,i)=>t!==null&&t>=supports[i]&&t<=supports[i]+(id==='guide'?1:0);
  const first=admits(support1,0),second=admits(support2,1);
  const preparation=prep!==null&&pickup!==null&&prep>a.ready&&prep<pickup;
  const launchWindow=launch!==null&&(id==='guide'?launch===a.ready+4||launch===a.ready+5:launch===a.number);
  const clear=pickup!==null&&pickup>=a.ready&&pickup>=a.line2&&support2!==null&&prep!==null&&support2+2<=prep;
  return Object.freeze({id:takeId,first,second,preparation,launchWindow,clear,passed:first&&second&&preparation&&launchWindow&&clear});
 });
 return Object.freeze({complete,authority,takes:Object.freeze(rows),passed:complete&&authority&&rows.every(r=>r.passed)});
}

const voices=Object.freeze({
 voice:[.14,'triangle',-.27],pit:[.065,'triangle',.22],
 'pit-fixed':[.10,'sine',.22],'number-melody':[.15,'triangle',-.18],'number-bass':[.10,'sine',.22],
});
const freq=midi=>440*2**((midi-69)/12);
export function auditionPlan(id,draft,options){
 const s=getStudy(id),{version,scope,take:takeId}=options??{};
 if(!s||!exact(options,['version','scope','take'])||!['before','draft'].includes(version)||!scopes.includes(scope)||
  !s.takes.some(t=>t.id===takeId))return null;
 const used=version==='before'?baseline[id]:draft;
 if(!validDraft(s,used))return null;
 const source=score[id],detail=source.details[takeId],at=clock(used,detail);
 const full=[...detail.voice,...detail.pit];
 for(const [i,slot] of ['support1','support2'].entries())if(at[slot]!==null){
  for(const [j,midi] of source.chords[i].entries())full.push(note(slot+':'+j,'pit',at[slot],at[slot]+2,midi));
 }
 if(at.launch!==null)for(const n of source.number)full.push(note(n.id,n.role,n.atTick+at.launch,n.endTick+at.launch,n.midi));
 const publicSignals=[['stage-ready','ready',detail.anchors.ready],['prep','prep',at.prep],['launch','launch',at.launch]];
 const signals=Object.freeze(publicSignals.filter(([, ,tick])=>tick!==null).map(([id,role,atTick])=>Object.freeze({id,role,atTick,atMs:atTick*TICK_MS})).sort((a,b)=>a.atTick-b.atTick));
 const isStage=n=>n.role==='voice'||n.role==='number-melody';
 const events=Object.freeze(full.filter(n=>scope==='all'||isStage(n)===(scope==='stage')).sort((a,b)=>a.atTick-b.atTick||a.id.localeCompare(b.id,'en')).map(n=>{
  const [gain,wave,pan]=voices[n.role],startMs=n.atTick*TICK_MS,endMs=n.endTick*TICK_MS;
  return Object.freeze({...n,hz:freq(n.midi),startMs,endMs,durationMs:endMs-startMs,gain,wave,pan});
 }));
 const durationTicks=Math.max(source.minimum,...full.map(n=>n.endTick),...signals.map(n=>n.atTick))+TAIL_TICKS;
 return Object.freeze({id,take:takeId,version,scope,tickMs:TICK_MS,durationMs:durationTicks*TICK_MS,events,signals});
}
