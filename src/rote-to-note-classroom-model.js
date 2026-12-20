// Original classroom rhythms. These are bounded project examples, not course
// materials, human observation, or a claim that notation must always use ties.
const freezeStudy=(id,title,meter,tickMs,groupTicks,barTicks)=>Object.freeze({
 id,title,meter,tickMs,groupTicks,barTicks,ticks:2*barTicks,countTicks:barTicks,
 pitchMin:60,pitchMax:69,spanOptions:Object.freeze([1,2,3]),pulseOptions:Object.freeze([1,2,3]),
});
const guide=freezeStudy('guide','回声地毯','2/4',250,2,4);
const transfer=freezeStudy('transfer','双步新谱','6/8',220,3,6);
const reference=Object.freeze({
 guide:Object.freeze([[0,2,60],[3,6,67],[7,8,64]].map(Object.freeze)),
 transfer:Object.freeze([[1,2,62],[2,5,62],[6,9,69],[10,12,65]].map(Object.freeze)),
});
const TAIL_MS=120;
const hasFields=(x,fields)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===fields.length&&fields.every(key=>Object.hasOwn(x,key));
const position=(s,at)=>Number.isInteger(at)&&at>=0&&at<s.ticks;
const inPitch=(s,midi)=>Number.isInteger(midi)&&midi>=s.pitchMin&&midi<=s.pitchMax;
const tileEnd=t=>t.at+t.ticks;

export function getStudy(id){return id==='guide'?guide:id==='transfer'?transfer:null;}
function freezeDraft(pulse,tiles){
 return Object.freeze({pulse,tiles:Object.freeze(tiles.map(t=>Object.freeze({...t})))});
}
export function emptyDraft(id){return getStudy(id)?freezeDraft(null,[]):null;}
function validTile(s,t){
 if(t?.kind==='attack'){
  if(!hasFields(t,['at','ticks','kind','midi'])||!inPitch(s,t.midi))return false;
 }else if((t?.kind!=='carry'&&t?.kind!=='rest')||!hasFields(t,['at','ticks','kind']))return false;
 return position(s,t.at)&&s.spanOptions.includes(t.ticks)&&tileEnd(t)<=s.ticks;
}
function validDraft(s,d){
 if(!hasFields(d,['pulse','tiles'])||!(d.pulse===null||s.pulseOptions.includes(d.pulse))||
  !Array.isArray(d.tiles)||d.tiles.length>s.ticks)return false;
 let end=0;
 for(const t of d.tiles){
  if(!validTile(s,t)||t.at<end)return false;
  end=tileEnd(t);
 }
 return true;
}
export function update(id,draft,action){
 const s=getStudy(id);
 if(!s||!validDraft(s,draft))return null;
 switch(action?.type){
  case 'pulse': {
   if(!hasFields(action,['type','value'])||!(action.value===null||s.pulseOptions.includes(action.value)))return null;
   return freezeDraft(action.value,draft.tiles);
  }
  case 'erase': {
   if(!hasFields(action,['type','at'])||!position(s,action.at))return null;
   return freezeDraft(draft.pulse,draft.tiles.filter(t=>t.at!==action.at));
  }
  case 'tile': {
   const keys=action.kind==='attack'?['type','at','ticks','kind','midi']:['type','at','ticks','kind'];
   if(!hasFields(action,keys))return null;
   const {type,...tile}=action;
   if(!validTile(s,tile))return null;
   const tiles=draft.tiles.filter(t=>t.at!==tile.at).concat(tile).sort((a,b)=>a.at-b.at);
   return validDraft(s,{pulse:draft.pulse,tiles})?freezeDraft(draft.pulse,tiles):null;
  }
  default:return null;
 }
}

function compile(s,tiles){
 const events=[],orphans=[],written=Array(s.ticks).fill(false);
 let active=null;
 for(const t of tiles){
  written.fill(true,t.at,tileEnd(t));
  if(t.kind==='rest'){active=null;continue;}
  if(t.kind==='attack'){
   active={at:t.at,end:tileEnd(t),midi:t.midi};
   events.push(active);
  }else if(active?.end===t.at)active.end=tileEnd(t);
  else{orphans.push(t.at);active=null;}
 }
 return {events,orphans,written};
}
const asEvents=rows=>rows.map(([at,end,midi])=>({at,end,midi}));
const pitches=(s,events)=>{
 const out=Array(s.ticks).fill(null);
 for(const event of events)out.fill(event.midi,event.at,event.end);
 return out;
};
// Explicit show-every-beat convention for score cards; several valid partitions.
export function grade(id,draft){
 const s=getStudy(id);
 if(!s||!validDraft(s,draft))return null;
 const target=asEvents(reference[id]),c=compile(s,draft.tiles),want=pitches(s,target),heard=pitches(s,c.events);
 const pulse=draft.pulse===s.groupTicks,coverage=c.written.every(Boolean);
 const notation=draft.tiles.every(t=>Math.floor(t.at/s.groupTicks)===Math.floor((tileEnd(t)-1)/s.groupTicks));
 const links=c.orphans.length===0,attacks=target.length===c.events.length&&target.every((r,i)=>r.at===c.events[i].at);
 const sounding=want.every((m,i)=>m===heard[i]);
 return Object.freeze({pulse,coverage,notation,links,attacks,sounding,passed:pulse&&coverage&&notation&&links&&attacks&&sounding});
}

const spec=Object.freeze({
 count:Object.freeze({midi:84,durationMs:44,gain:.06,wave:'sine'}),
 pulse:Object.freeze({midi:79,durationMs:44,gain:.06,wave:'sine'}),
 phrase:Object.freeze({gain:.17,wave:'triangle'}),
});
const freq=midi=>440*2**((midi-69)/12);

export function auditionPlan(id,draft=null,scope='call'){
 const s=getStudy(id);
 if(!s||!['call','readback','pulse'].includes(scope)||(scope!=='call'&&!validDraft(s,draft)))return null;
 const countMs=s.countTicks*s.tickMs,durationMs=(s.countTicks+s.ticks)*s.tickMs+TAIL_MS;
 const list=[];
 function push(role,atTick,midi,ms){
  const startMs=countMs+atTick*s.tickMs;
  list.push(Object.freeze({id:role+':'+atTick,role,atTick,midi,hz:freq(midi),startMs,endMs:startMs+ms,
   durationMs:ms,gain:spec[role].gain,wave:spec[role].wave}));
 }
 for(let at=-s.countTicks;at<0;at+=s.groupTicks)push('count',at,spec.count.midi,spec.count.durationMs);
 if(scope==='pulse'&&draft.pulse!==null){
  for(let at=0;at<s.ticks;at+=draft.pulse)push('pulse',at,spec.pulse.midi,spec.pulse.durationMs);
 }
 if(scope!=='pulse'){
  const rows=scope==='call'?asEvents(reference[id]):compile(s,draft.tiles).events;
  for(const r of rows)push('phrase',r.at,r.midi,(r.end-r.at)*s.tickMs);
 }
 return Object.freeze({id,scope,durationMs,countMs,events:Object.freeze(list)});
}
