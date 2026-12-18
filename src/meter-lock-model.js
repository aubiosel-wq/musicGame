export const BARTICKS=5;
export const GROUPINGS=Object.freeze({2:Object.freeze([2,3]),3:Object.freeze([3,2])});
export const SCENARIOS=Object.freeze({
 guide:Object.freeze({id:'guide',name:'日间联锁',code:'QUAY / 01',before:2,after:3,step:.400,oldBars:2,newBars:4,entryBar:0,entryGroup:1,window:.085}),
 transfer:Object.freeze({id:'transfer',name:'夜间联锁',code:'LOCK / 02',before:3,after:2,step:.320,oldBars:2,newBars:4,entryBar:1,entryGroup:0,window:.070})
});
export const VOICE=Object.freeze({
 off:Object.freeze({pitch:563,type:'sine',gain:.074,length:.042}),
 bar:Object.freeze({pitch:165,type:'sine',gain:.233,length:.086}),
 group:Object.freeze({pitch:248,type:'triangle',gain:.166,length:.071}),
 change:Object.freeze({pitch:749,type:'triangle',gain:.114,length:.049}),
 latch:Object.freeze({pitch:938,type:'triangle',gain:.114,length:.049})
});
export function regroup(sc,split){
 const first=BARTICKS*sc.oldBars;
 const order=GROUPINGS[split]??GROUPINGS[sc.before],take=[];
 for(let b=0;b<sc.newBars;b++)for(let g=0;g<2;g++){
  if(b<sc.entryBar||b===sc.entryBar&&g<sc.entryGroup)continue;
  const tick=first+b*BARTICKS+(g===1?order[0]:0);
  take.push({tick,seconds:tick*sc.step,bar:b+1,group:g+1});
 }
 return {targets:take,splitValid:split===sc.after,firstTick:first,duration:(sc.oldBars+sc.newBars)*BARTICKS*sc.step+.105,window:sc.window};
}
const put=(list,at,kind)=>list.push({at,kind,...VOICE[kind]});
export function scoredAudio(sc){
 const list=[],first=BARTICKS*sc.oldBars,end=first+BARTICKS*sc.newBars;
 for(let tick=0;tick<end;tick++)put(list,(tick+.5)*sc.step,'off');
 for(let tick=0;tick<first;tick+=BARTICKS){put(list,tick*sc.step,'bar');put(list,(tick+sc.before)*sc.step,'group');}
 // This metal click is a switch announcement before the new bridge, not a response cue.
 put(list,(first-.20)*sc.step,'change');
 return {events:list.sort((a,b)=>a.at-b.at),duration:end*sc.step+.105};
}
export function previewAudio(sc,split){
 const events=[];
 for(let t=0;t<5*2;t++){
  put(events,(t+.5)*sc.step,'off');
  if(t%5===0)put(events,t*sc.step,'bar');
  if(t%5===split)put(events,t*sc.step,'group');
 }
 return {events:events.sort((a,b)=>a.at-b.at),duration:10*sc.step+.11};
}
export function reviewAudio(sc){
 const base=scoredAudio(sc),answers=regroup(sc,sc.after).targets;
 for(const t of answers)put(base.events,t.seconds,'latch');
 return {...base,events:base.events.sort((a,b)=>a.at-b.at)};
}
export function gradeRoom(sc,taps,{split=sc.after,overflow=0}={}){
 const plan=regroup(sc,split),bins=plan.targets.map(()=>[]),stray=[];
 for(const [i,tap]of taps.entries()){
  const time=typeof tap==='number'?tap:tap?.time;
  if(!Number.isFinite(time)){stray.push({i,time:null,reason:'invalid'});continue;}
  const k=plan.targets.findIndex(e=>Math.abs(e.seconds-time)<=plan.window+1e-9);
  if(k>=0)bins[k].push({i,time});else stray.push({i,time,reason:time<plan.targets[0].seconds?'early':'outside'});
 }
 const targets=plan.targets.map((t,i)=>{
  const hits=bins[i];
  const offsets=hits.map(h=>Math.round(1000*(h.time-t.seconds)));
  if(hits.length>1){
   // Ambiguous targets receive zero credit. A second press can never rescue a first.
   for(const x of hits.slice(1))stray.push({...x,reason:'duplicate'});
   return {...t,state:'repeated',offsets};
  }
  return {...t,state:hits.length===1?'hit':'missed',offsets};
 });
 const hit=targets.filter(t=>t.state==='hit').length;
 const missed=targets.filter(t=>t.state==='missed').length;
 const repeated=targets.filter(t=>t.state==='repeated').length;
 const decision=hit===targets.length&&stray.length===0&&overflow===0&&plan.splitValid;
 return {targets,hit,missed,repeated,extras:stray,overflow,pass:decision,splitValid:plan.splitValid};
}
