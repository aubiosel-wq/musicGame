// Original instructional miniatures, not an edition or a recording.
// Local stage speeds and implement handoff are game parameters, not physical limits.
const freeze=value=>{
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};

const TICK=250, TICKS=24;
const floor={minX:-2.75,maxX:2.75,minZ:-.75,maxZ:1.75};
const rack={minX:-1.55,maxX:-.45,minZ:-.36,maxZ:.50};
const nodes={home:{x:0,z:0},north:{x:0,z:1},
  bend:{x:-2,z:1},west:{x:-2,z:0},east:{x:2,z:0}};
const distance=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
const setupTicks=1;
const route=(id,label,keys)=>{
  const path=keys.map(key=>nodes[key]);
  let length=0;
  const segments=path.slice(0,-1).map((from,i)=>{
    const to=path[i+1],at=length;
    length+=distance(from,to);
    return {from,to,atTick:at,endTick:length};
  });
  return {id,label,keys,path,segments,travelTicks:length,readyTicks:length+setupTicks};
};
const stage=freeze({floor,rack,nodes,radius:.22,setupTicks,
  unitsPerTick:1,routes:{east:route('east','东台位',['home','east']),
    west:route('west','西台位',['home','north','bend','west'])}});

function makeEvent(id,role,soundKey,atTick,endTick,midi,wave,gain,attackMs,releaseMs){
  return {id,role,soundKey,atTick,endTick,startMs:atTick*TICK,endMs:endTick*TICK,
    durationMs:(endTick-atTick)*TICK,midi,hz:midi===null?null:440*2**((midi-69)/12),
    wave,gain,attackMs,releaseMs};
}
function cymbal(at,end,i,gain){
  return makeEvent('c'+(i+1),'cymbal','cymbal',at,end,null,null,gain,6,(end-at)*TICK-6);
}
const guideCymbal=Array.from({length:16},(_,i)=>{
  const at=8+i/2;
  return cymbal(at,i===15?18:at+1.5,i,i%2?.047:.056);
});
const transferCymbal=[cymbal(8,18,0,.13)];

function cue(id,label,t,end,midi,wave,writtenMidi=midi){
  return {id,label,atTick:t,endTick:end,midi,writtenMidi,wave,silent:midi===null};
}
const bounds=(free,entry)=>({hand:{atTick:8,endTick:free},
  cymbalEndsAt:18,
  reentry:{id:'snare-entry',instrument:'snare',label:'小军鼓 · 单击',atTick:entry,endTick:entry+1}});
function makeStudy(id,title,kind,free,entry,windowStart,cymbalEvents,cues){
  return freeze({id,title,meter:'4/4',tickMs:TICK,ticks:TICKS,durationMs:TICKS*TICK,barTicks:8,
    kind,stage,...bounds(free,entry),cueWindowStart:windowStart,
    departures:Array.from({length:15},(_,i)=>i+8),cueCandidates:cues,cymbalEvents});
}
const STUDIES=freeze({
  guide:makeStudy('guide','导练 · 滚奏收手后换器','roll',16,22,19,guideCymbal,[
    cue('early','圆号',12,13,58,'triangle'),
    cue('cello','大提琴',19,20,55,'triangle'),
    cue('oboe','双簧管',20,21,72,'square'),
    cue('cue-copy','打击分谱 · 小字提示',20,21,null,null,72),
  ]),
  transfer:makeStudy('transfer','迁移 · 余振中换器','let-ring',9,20,15,transferCymbal,[
    cue('early','中提琴',12,13,60,'triangle'),
    cue('flute','长笛',15,16,76,'sine'),
    cue('bassoon','大管',17,18,50,'triangle'),
    cue('cue-copy','打击分谱 · 小字提示',17,18,null,null,50),
  ]),
});
export const getStudy=id=>typeof id==='string'&&Object.hasOwn(STUDIES,id)?STUDIES[id]:null;
const fields=['pad','departureTick','cueId'];
const record=(object,keys)=>Boolean(object&&typeof object==='object'
  &&(Object.getPrototypeOf(object)===Object.prototype||Object.getPrototypeOf(object)===null)
  &&Reflect.ownKeys(object).length===keys.length&&keys.every(k=>Object.hasOwn(object,k)));
const padOk=pad=>typeof pad==='string'&&Object.hasOwn(stage.routes,pad);
const cueById=(study,id)=>study.cueCandidates.find(n=>n.id===id);
function valid(study,draft){
  return record(draft,fields)&&(draft.pad===null||padOk(draft.pad))
    &&(draft.departureTick===null||study.departures.includes(draft.departureTick))
    &&(draft.cueId===null||Boolean(cueById(study,draft.cueId)));
}
export const emptyDraft=id=>getStudy(id)?freeze({pad:null,departureTick:null,cueId:null}):null;

export function update(id,draft,action){
  const c=getStudy(id);
  if(!c||!valid(c,draft)||!record(action,['type','value']))return null;
  const {type,value}=action;
  let field;
  if(type==='pad')field='pad';
  else if(type==='depart')field='departureTick';
  else if(type==='cue')field='cueId';
  else return null;
  const next={...draft,[field]:value};
  return !valid(c,next)?null:value===draft[field]?draft:freeze(next);
}

export function grade(id,draft){
  const c=getStudy(id);
  if(!c||!valid(c,draft))return null;
  const route=stage.routes[draft.pad]??null;
  const proposal=draft.departureTick!==null, chosen=cueById(c,draft.cueId);
  const stageReady=route!==null;
  const holdReleased=proposal&&draft.departureTick>=c.hand.endTick;
  const arrivalTick=stageReady&&holdReleased?draft.departureTick+route.travelTicks:null;
  const readyTick=arrivalTick===null?null:arrivalTick+stage.setupTicks;
  const source=Boolean(chosen&&!chosen.silent&&chosen.atTick>=c.cueWindowStart
    &&chosen.endTick<=c.reentry.atTick);
  const readyForCue=source&&readyTick!==null&&readyTick<=chosen.atTick;
  const reentry=readyTick!==null&&readyTick<=c.reentry.atTick;
  const complete=stageReady&&proposal&&Boolean(chosen);
  const missedReason=!complete?'unfinished':!holdReleased?'hands-occupied'
    :!reentry?'late-for-entry':!source?'cue-not-live-in-window':!readyForCue?'late-for-cue':null;
  return freeze({complete,holdReleased,stage:stageReady,source,readyForCue,reentry,
    passed:complete&&holdReleased&&stageReady&&source&&readyForCue&&reentry,arrivalTick,readyTick,missedReason});
}

export function walkAt(id,draft,absoluteMs){
  const c=getStudy(id),result=grade(id,draft);
  if(!c||!result||!Number.isFinite(absoluteMs)||absoluteMs<0||absoluteMs>c.durationMs)return null;
  const tick=absoluteMs/c.tickMs,at=draft.departureTick;
  if(!result.stage||at===null)return freeze({...nodes.home,phase:'home',pad:draft.pad,travelFraction:0,segment:null});
  if(!result.holdReleased)
    return freeze({...nodes.home,phase:tick<at?'home':'blocked',pad:draft.pad,travelFraction:0,segment:null});
  const r=stage.routes[draft.pad],elapsed=tick-at;
  if(elapsed<0)return freeze({...nodes.home,phase:'home',pad:draft.pad,travelFraction:0,segment:null});
  if(elapsed>=r.travelTicks)
    return freeze({...nodes[draft.pad],phase:tick>=result.readyTick?'ready':'setup',
      pad:draft.pad,travelFraction:1,segment:null});
  const segment=r.segments.findIndex(s=>elapsed<s.endTick);
  const {from,to,atTick,endTick}=r.segments[segment];
  const fraction=(elapsed-atTick)/(endTick-atTick);
  return freeze({x:from.x+(to.x-from.x)*fraction,z:from.z+(to.z-from.z)*fraction,
    phase:'walking',pad:draft.pad,travelFraction:elapsed/r.travelTicks,segment});
}

export function auditionPlan(id,draft=null,scope='score'){
  const c=getStudy(id);
  if(!c||!['score','draft','sources'].includes(scope))return null;
  const result=scope==='draft'?grade(id,draft):null;
  if(scope==='draft'&&!result)return null;
  const sources=c.cueCandidates.filter(q=>!q.silent).map(q=>
    makeEvent(q.id,'source','tone',q.atTick,q.endTick,q.midi,q.wave,.083,9,19));
  const entryPlayed=scope==='score'||Boolean(result?.reentry);
  const n=c.reentry,entry=makeEvent(n.id,'snare','snare',n.atTick,n.endTick,null,null,.135,4,132);
  const events=[...(scope==='sources'?[]:c.cymbalEvents),...sources,...(entryPlayed?[entry]:[])]
    .sort((a,b)=>a.atTick-b.atTick||a.id.localeCompare(b.id));
  return freeze({id,scope,durationMs:c.durationMs,tickMs:c.tickMs,events,entryPlayed});
}
