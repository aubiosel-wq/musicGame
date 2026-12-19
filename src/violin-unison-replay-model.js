// Detached review of the completed, scoped synthetic audition schedule, not
// a recording, score rubric, answer, mastery or second completion mechanism.
import {getStudy} from './violin-unison-handoff-model.js';

const CHAIRS=['p1','p2','p3','p4'];
const MODES=['a','b','fixed'];
const PLAN_LIMIT=40; // Same event limit as the room's audio transport.
const clocks=Object.fromEntries(['guide','transfer'].map(id=>{
 const {seamTick,tickMs,durationMs}=getStudy(id); // Only the public score clock.
 return [id,Object.freeze({seamMs:seamTick*tickMs,tickMs,durationMs})];
}));
const deskOf=p=>Math.floor(CHAIRS.indexOf(p)/2)+1;
function chooseChairs(scope,player,desk){
 if(scope==='all'&&player===null&&desk===null)return CHAIRS;
 if(scope==='player'&&desk===null&&CHAIRS.includes(player))return [player];
 if(scope==='desk'&&player===null&&(desk===1||desk===2))return CHAIRS.filter(p=>deskOf(p)===desk);
 return null;
}
function spanOf(event,clock,mode){
 if(!event||!CHAIRS.includes(event.player)||event.desk!==deskOf(event.player)||
  event.voice!==(mode==='fixed'?'reference':'violin')||
  !Number.isInteger(event.midi)||event.midi<52||event.midi>88||
  typeof event.id!=='string'||event.id.length<1||event.id.length>80||
  !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(event.id)||!event.id.endsWith('-'+event.player)||
  typeof event.tiedAcross!=='boolean'||!Number.isInteger(event.startTick)||!Number.isInteger(event.endTick)||
  event.startTick<0||event.endTick<=event.startTick||
  event.atMs!==event.startTick*clock.tickMs||
  event.durationMs!==(event.endTick-event.startTick)*clock.tickMs)return null;
 const {atMs:startMs,durationMs,id:eventId,phase,part,midi,tiedAcross}=event;
 const endMs=startMs+durationMs,seam=clock.seamMs;
 if(!Number.isFinite(endMs)||endMs>clock.durationMs)return null;
 if(phase==='pre'){
  if(!['low','high'].includes(part)||!(startMs<seam)||(tiedAcross?!(endMs>seam):endMs>seam))return null;
 }else if(phase==='unis'){
  if(part!=='unison'||tiedAcross||!(endMs>seam))return null;
 }else if(phase==='tail'){
  if(part!=='unison'||tiedAcross||!(startMs>seam))return null;
 }else return null; // A visual preparation cue is not a rendered note.
 return Object.freeze({eventId,phase,part,midi,startMs,endMs,tiedAcross});
}
function summarize(player,spans,seamMs){
 spans.sort((a,b)=>a.startMs-b.startMs||a.endMs-b.endMs);
 if(spans.some((span,i)=>i>0&&span.startMs<spans[i-1].endMs))return null;
 const seamSpans=spans.filter(span=>span.tiedAcross||span.phase==='unis');
 if(seamSpans.length>1)return null;
 const span=seamSpans[0],offsetMs=span?span.startMs-seamMs:null;
 const kind=!span?'omitted':span.tiedAcross?'held':offsetMs<0?'early':offsetMs>0?'late':'exact';
 return Object.freeze({player,desk:deskOf(player),kind,eventId:span?.eventId??null,startMs:span?.startMs??null,
  endMs:span?.endMs??null,offsetMs,spans:Object.freeze(spans)});
}
export function makeViolinUnisonReplay(options){
 const {completed,plan,mode,scope,player=null,desk=null,seamMs}=options??{};
 if(completed!==true||!MODES.includes(mode)||!Object.hasOwn(clocks,plan?.id))return null;
 const clock=clocks[plan.id],chairs=chooseChairs(scope,player,desk);
 if(!chairs||clock.seamMs!==seamMs||clock.durationMs!==plan.durationMs||
  plan.mode!==(mode==='fixed'?'fixed':'draft')||
  !Array.isArray(plan.events)||!plan.events.length||plan.events.length>PLAN_LIMIT)return null;
 const spans=new Map(chairs.map(p=>[p,[]]));
 const unique=new Set();
 for(const event of plan.events){
  if(!spans.has(event?.player))return null; // Caller must supply only actual scoped playback.
  const span=spanOf(event,clock,mode);
  if(!span||unique.has(span.eventId))return null;
  unique.add(span.eventId);
  spans.get(event.player).push(span);
 }
 const rows=chairs.map(p=>summarize(p,spans.get(p),seamMs));
 return rows.every(Boolean)?Object.freeze({study:plan.id,mode,scope,player,desk,seamMs,
  durationMs:plan.durationMs,rows:Object.freeze(rows)}):null;
}
