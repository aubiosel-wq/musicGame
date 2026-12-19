import {STOPS,readShowcase,tokenOK} from './showcase-journey-model.js';
import {
  SCENARIOS,PHRASES,SUPPORT_SLOTS,SUPPORT_RANGE,ORIGINAL,
  assessArrangement,arrangementPlan,noteName
} from './arrangement-atelier-model.js';

// One small separate same-session sidecar. The current route authorizes
// access; this editable material establishes neither completion nor a grade.
export const ARRANGEMENT_HANDOFF_KEY='overtone-showcase-arrangement-handoff-v1';
const ROOM='arrangement-atelier',SCENARIO='transfer',VERSION=1,LIMIT=4096;
const FIELDS=['version','room','scenario','token','draft'];
const TRANSFER=SCENARIOS.transfer;
const PLAYERS=new Map(TRANSFER.players.map(p=>[p.id,p]));
const MODES=['melody','support','all'];
const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,fields)=>object(v)&&Reflect.ownKeys(v).length===fields.length&&fields.every(k=>Object.hasOwn(v,k));
const exactArray=(v,length)=>Array.isArray(v)&&v.length===length&&Reflect.ownKeys(v).length===length+1&&
  Array.from({length},(_,i)=>i).every(i=>Object.hasOwn(v,i));

export function canUseArrangementHandoff(routeState,token){
  if(!tokenOK(token))return false;
  const route=readShowcase(routeState);
  return route?.token===token && STOPS.length===3 && route.done.length===STOPS.length &&
    STOPS.every((stop,i)=>stop.id===route.done[i]);
}

function parse(raw){
  try{
    if(typeof raw==='string')return raw.length<=LIMIT?JSON.parse(raw):null;
    return object(raw)?raw:null;
  }catch{return null;}
}

export function belongsToArrangementHandoff(raw,token){
  if(!tokenOK(token))return false;
  const record=parse(raw);
  return object(record) && record.version===VERSION && record.room===ROOM && record.scenario===SCENARIO && record.token===token;
}

function canonicalDraft(raw){
  if(!exact(raw,['spans','support'])||!exactArray(raw.spans,PHRASES.length)||
    !exactArray(raw.support,SUPPORT_SLOTS.length))return null;
  const spans=Array.from(raw.spans),support=Array.from(raw.support);
  if(!spans.every(s=>exact(s,['owners','octaves'])&&s.octaves===0&&exactArray(s.owners,1)&&
    typeof s.owners[0]==='string'&&PLAYERS.has(s.owners[0])))return null;
  if(!support.every(s=>{
    if(!exact(s,['player','pitch']))return false;
    if(s.player===''&&s.pitch===null)return true;
    const player=PLAYERS.get(s.player),p=s.pitch;
    return !!player&&Number.isInteger(p)&&p>=Math.max(SUPPORT_RANGE[0],player.range[0])&&
      p<=Math.min(SUPPORT_RANGE[1],player.range[1]);
  }))return null;
  const draft={
    spans:spans.map(s=>({owners:[s.owners[0]],octaves:0})),
    support:support.map(s=>({player:s.player,pitch:s.pitch}))
  };
  const report=assessArrangement(TRANSFER,draft);
  if(!report.passed||!report.contour.exact||report.contour.matched!==ORIGINAL.length)return null;
  return draft;
}

export function createArrangementHandoff(routeState,token,draft){
  if(!canUseArrangementHandoff(routeState,token))return null;
  const checked=canonicalDraft(draft);
  return checked?{version:VERSION,room:ROOM,scenario:SCENARIO,token,draft:checked}:null;
}

export function readArrangementHandoff(raw,routeState,token){
  if(!canUseArrangementHandoff(routeState,token))return null;
  const x=parse(raw);
  if(!exact(x,FIELDS)||x.version!==VERSION||x.room!==ROOM||x.scenario!==SCENARIO||x.token!==token)return null;
  return createArrangementHandoff(routeState,token,x.draft);
}

export function encodeArrangementHandoff(record,routeState,token){
  const checked=readArrangementHandoff(record,routeState,token);
  return checked?JSON.stringify(checked):null;
}

export function arrangementHandoffPlan(raw,routeState,token,mode='all'){
  if(!MODES.includes(mode))return null;
  const checked=readArrangementHandoff(raw,routeState,token);
  return checked?arrangementPlan(TRANSFER,checked.draft,mode):null;
}

export function arrangementHandoffInspection(raw,routeState,token){
  const plan=arrangementHandoffPlan(raw,routeState,token);
  if(!plan)return null;
  const events=plan.events.map(e=>({
    i:e.i,kind:e.kind,player:e.player,playerName:PLAYERS.get(e.player).name,pitch:e.pitch,pitchName:noteName(e.pitch),
    at:e.at,len:e.len,seconds:e.seconds,length:e.length,
  }));
  return {scenario:SCENARIO,beat:plan.beat,duration:plan.duration,events,
    melody:events.filter(e=>e.kind==='melody'),support:events.filter(e=>e.kind==='support')};
}
