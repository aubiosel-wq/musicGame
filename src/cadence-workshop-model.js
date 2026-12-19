// Bounded experiments in harmonic-melodic deviation and phrase grouping.
// No score, recording, or example is copied from any cited publication.
const freeze=value=>{
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    Object.values(value).forEach(freeze);Object.freeze(value);
  }
  return value;
};
export const TAKES=freeze(['a','b']);
export const PARTS=freeze(['all','bass','soprano']);
export const VOICES=freeze(['bass','soprano']);
export const OUTCOMES=freeze(['deceptive','evaded']);
export const GROUPINGS=freeze(['backward','forward']);
export const EVIDENCE=freeze(['notated','playback-comparison','audio-comparison']);
const NAMES=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const ROLE_ORDER={bass:0,soprano:1,inner:2};
const GAIN={bass:.092,soprano:.105,inner:.040};
const pc=n=>((n%12)+12)%12;
export const noteName=m=>NAMES[pc(m)]+(Math.floor(m/12)-1);
export const midiHz=m=>440*2**((m-69)/12);
const times=(meter,tick)=>{
  const size=meter*2,local=tick%size;
  return '第 '+(1+Math.floor(tick/size))+' 小节第 '+(1+Math.floor(local/2))+' 拍'+(local%2?'后半':'');
};
const takeChoices=freeze(TAKES.map(take=>({id:take,label:'原声 '+take.toUpperCase()})));
function make(id,title,key,meter,tickMs){
  const barCount=4,tickCount=meter*barCount*2,durationMs=tickCount*tickMs;
  return {id,title,key,meter,barCount,tickCount,tickMs,durationMs,seconds:durationMs/1000,takes:takeChoices,
    ticks:Array.from({length:tickCount},(_,tick)=>({tick,startMs:tick*tickMs,label:times(meter,tick)}))};
}
export const CASES=freeze({
  guide:make('guide','同一低音，两种句法','C 大调',4,240),
  transfer:make('transfer','换拍换调后的落点','E♭ 大调',3,310),
});
const guideBass=[[0,4,48],[4,8,52],[8,12,53],[12,16,55],[16,20,57],[20,22,53],[22,24,55],[24,32,48]];
const guideInner=[[55,64],[55,60],[57,60],[62,65],[60,64],[57,60],[62,65],[55,64]];
const guideLead=[[0,2,67],[2,4,69],[4,6,67],[6,8,64],[8,10,69],[10,12,72],[12,14,74],[14,16,71]];
const heldBassLead=[[0,3,51],[3,6,55],[6,9,56],[9,12,58]];
const heldBassReturn=[[15,16,44],[16,18,46],[18,24,51]];
const heldSopLead=[[0,2,70],[2,3,72],[3,5,70],[5,6,67],[6,8,72],[8,9,75],[9,10,77],[10,12,74]];
const heldInnerLead=[[58,67],[58,63],[60,63],[62,65]],heldInnerReturn=[[48,63],[53,62],[55,58]];
const SOURCE=freeze({
  guide:{
    a:{bass:guideBass,inner:guideInner,soprano:[...guideLead,[16,19,72],[20,21,69],[21,22,72],[22,23,74],[23,24,71],[24,28,72],[29,30,67],[30,32,72]]},
    b:{bass:guideBass,inner:guideInner,soprano:[...guideLead,[16,17,76],[17,18,72],[18,20,69],[20,22,72],[22,23,74],[23,24,71],[24,29,72],[30,32,72]]},
  },
  transfer:{
    a:{bass:[...heldBassLead,[12,15,51],...heldBassReturn],inner:[...heldInnerLead,[55,63],...heldInnerReturn],
      soprano:[...heldSopLead,[12,13,82],[13,14,79],[14,15,75],[15,16,72],[16,17,77],[17,18,74],[18,21,75],[22,24,75]]},
    b:{bass:[...heldBassLead,[12,15,48],...heldBassReturn],inner:[...heldInnerLead,[56,63],...heldInnerReturn],
      soprano:[...heldSopLead,[12,14,75],[15,16,72],[16,17,77],[17,18,74],[18,21,75],[21,22,70],[22,23,67],[23,24,75]]},
  },
});
// These expectations refer to authored grouping and first closure of any kind,
// not a universal chord-only classifier. The later PAC is audible in all takes.
const TARGET=freeze({
  guide:{a:{promised:16,actual:16,outcome:'deceptive',grouping:'backward'},b:{promised:16,actual:24,outcome:'evaded',grouping:'forward'}},
  transfer:{a:{promised:12,actual:18,outcome:'evaded',grouping:'forward'},b:{promised:12,actual:12,outcome:'deceptive',grouping:'backward'}},
});
function resolve(which){
  if(which==='guide'||which===CASES.guide)return CASES.guide;
  if(which==='transfer'||which===CASES.transfer)return CASES.transfer;
  throw new TypeError('Unknown original cadence case');
}
function takeID(take){
  if(!TAKES.includes(take))throw new TypeError('Unknown original cadence take');
  return take;
}
export const publicMeta=which=>resolve(which);

const prefix={bass:'b',soprano:'s',inner:'i'};
function notes(c,take){
  const {bass,soprano,inner}=SOURCE[c.id][take];
  const material={bass,soprano,inner:bass.flatMap(([at,end],i)=>inner[i].map(midi=>[at,end,midi]))};
  return Object.fromEntries(Object.entries(material).map(([role,events])=>[role,events.map(([at,endTick,midi],i)=>{
    const scoreStartMs=at*c.tickMs,scoreEndMs=endTick*c.tickMs;
    return {id:prefix[role]+i,role,midi,note:noteName(midi),hz:midiHz(midi),at,endTick,scoreStartMs,scoreEndMs,
      startMs:scoreStartMs,endMs:scoreEndMs,start:scoreStartMs/1000,end:scoreEndMs/1000,gain:GAIN[role]};
  })]));
}
const SCORES=freeze(Object.fromEntries(Object.values(CASES).map(c=>[c.id,Object.fromEntries(TAKES.map(t=>[t,notes(c,t)]))])));
function sortNotes(a,b){
  return a.startMs-b.startMs||ROLE_ORDER[a.role]-ROLE_ORDER[b.role]||a.at-b.at||Number(a.id.slice(1))-Number(b.id.slice(1));
}
const signature=['promised','actual','outcome','grouping','bassBefore','bassAt','sopranoBefore','sopranoAt'];
const shape=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(n=>Object.hasOwn(v,n));
const has=(v,list)=>v===null||list.includes(v);
const tickOK=(c,tick)=>tick===null||Number.isInteger(tick)&&tick>=0&&tick<c.tickCount;
const eventOK=(c,take,voice,eventId)=>eventId===null||SCORES[c.id][take][voice].some(e=>e.id===eventId);
export function newDraft(which,take='a'){
  const c=resolve(which),t=takeID(take);
  return freeze({caseId:c.id,take:t,...Object.fromEntries(signature.map(k=>[k,null]))});
}
export const clear=(which,take='a')=>newDraft(which,take);
function valid(c,d){
  return Boolean(shape(d,['caseId','take',...signature])&&c.id===d.caseId&&TAKES.includes(d.take)&&
    tickOK(c,d.promised)&&tickOK(c,d.actual)&&has(d.outcome,OUTCOMES)&&has(d.grouping,GROUPINGS)&&
    VOICES.every(v=>eventOK(c,d.take,v,d[v+'Before'])&&eventOK(c,d.take,v,d[v+'At'])));
}
const set=(d,key,v)=>d[key]===v?d:freeze({...d,[key]:v});
export function put(which,draft,action){
  const c=resolve(which),d=valid(c,draft)?draft:newDraft(c);
  if(action?.kind==='marker'&&['promised','actual'].includes(action.marker)&&tickOK(c,action.tick))return set(d,action.marker,action.tick);
  if(action?.kind==='outcome'&&has(action.outcome,OUTCOMES))return set(d,'outcome',action.outcome);
  if(action?.kind==='grouping'&&has(action.grouping,GROUPINGS))return set(d,'grouping',action.grouping);
  if(action?.kind==='evidence'&&VOICES.includes(action.voice)&&['before','at'].includes(action.edge)&&
    eventOK(c,d.take,action.voice,action.eventId))
    return set(d,action.voice+(action.edge==='before'?'Before':'At'),action.eventId);
  return d;
}
function rawTrajectories(c,take,first){
  return Object.fromEntries(VOICES.map(role=>{
    const events=SCORES[c.id][take][role];
    const prior=events.find(n=>n.at<first&&n.endTick===first);
    const arrival=events.find(n=>n.at===first);
    if(!prior||!arrival)throw new TypeError('Original example lacks a complete promised event trajectory');
    return [role,[prior.id,arrival.id]];
  }));
}
export function grade(which,draft,{evidence='notated'}={}){
  const c=resolve(which);
  if(!EVIDENCE.includes(evidence))throw new TypeError('Unknown local cadence evidence');
  const integrity=valid(c,draft),d=integrity?draft:newDraft(c),f=TARGET[c.id][d.take];
  const motion=rawTrajectories(c,d.take,f.promised);
  const checks={integrity,complete:signature.every(k=>d[k]!==null),
    promised:d.promised===f.promised,actual:d.actual===f.actual,outcome:d.outcome===f.outcome,grouping:d.grouping===f.grouping,
    bassTrajectory:d.bassBefore===motion.bass[0]&&d.bassAt===motion.bass[1],
    sopranoTrajectory:d.sopranoBefore===motion.soprano[0]&&d.sopranoAt===motion.soprano[1]};
  return freeze({pass:Object.values(checks).every(Boolean),checks,caseId:c.id,take:d.take,evidence,
    hearingVerified:false,performanceMeasured:false});
}
export function evidenceOptions(which,take='a',voice){
  const c=resolve(which),t=takeID(take);
  if(!VOICES.includes(voice))throw new TypeError('Unknown cadence evidence voice');
  return freeze(SCORES[c.id][t][voice].map(({id,at,endTick,scoreStartMs,scoreEndMs})=>({
    id,at,end:endTick,startMs:scoreStartMs,endMs:scoreEndMs,label:times(c.meter,at),
  })));
}
export function auditionPlan(which,{take='a',part='all',startTick=0,endTick:requestedEnd}={}){
  const c=resolve(which),t=takeID(take),endTick=requestedEnd??c.tickCount;
  if(!PARTS.includes(part)||!Number.isInteger(startTick)||!Number.isInteger(endTick)||
      startTick<0||endTick>c.tickCount||startTick>=endTick)
    throw new TypeError('Unknown local cadence audition scope');
  const originMs=startTick*c.tickMs,durationMs=(endTick-startTick)*c.tickMs,through=originMs+durationMs;
  const tracks=SCORES[c.id][t],all=part==='all'?Object.values(tracks).flat():tracks[part];
  const events=all.filter(e=>e.at<endTick&&e.endTick>startTick).map(e=>{
    const startMs=Math.max(originMs,e.scoreStartMs)-originMs,endMs=Math.min(through,e.scoreEndMs)-originMs;
    return {...e,startMs,endMs,start:startMs/1000,end:endMs/1000};
  }).sort(sortNotes);
  return freeze({caseId:c.id,take:t,part,startTick,endTick,originMs,durationMs,seconds:durationMs/1000,events});
}
export function symbolicEvidence(which,take='a'){
  const c=resolve(which),t=takeID(take);
  const p=auditionPlan(c,{take:t});
  return freeze({caseId:c.id,take:t,evidence:'notated',events:p.events,hearingVerified:false});
}
