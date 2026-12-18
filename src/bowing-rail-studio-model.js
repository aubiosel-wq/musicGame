// Original score and a virtual rail, never real technique or performance.
// Course context: Berklee CM-231. Philharmonia's Violin/Bowing resource
// describes frog-to-point / point-to-frog and the limits of hearing direction.
// Andy Brick / Stevens HMU397A notes on ordinary one-bow legato and Ai-Wei
// Chang, UNT DMA 2014 p.12 n.30, support terminology; all quotas are local.
// Synthesis deliberately does not translate the two direction signs into sound.
const freeze=value=>{
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    for(const item of Object.values(value))freeze(item);
    Object.freeze(value);
  }
  return value;
};
export const DIRECTIONS=freeze(['D','U']);
export const RAIL=freeze([0,12]);
export const MAX_TRAVEL=7;
export const MIN_RETAKE_TICKS=2;
export const MAX_STROKES=24;
const TICKS=24;
const int=(n,lo,hi)=>Number.isInteger(n)&&lo<=n&&n<=hi;
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const own=(x,k)=>Object.hasOwn(x,k);
const NAMES=['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const nameOf=n=>int(n,0,127)?NAMES[n%12]+(Math.floor(n/12)-1):null;
export const midiHz=n=>440*2**((n-69)/12);
const toNotes=(part,ns)=>ns.map(([start,end,midi],index)=>({id:part+'-'+index,start,end,midi,note:nameOf(midi),rest:midi===null}));
const asc=x=>[...new Set(x)].sort((a,b)=>a-b);
function build(id,title,{key,meter,bpm,tickMillis,barTicks,initial,rest,score:original,support:low,bowGroups}){
  const score=toNotes('bow',original),support=toNotes('support',low),tones=score.filter(n=>!n.rest);
  return freeze({id,title,key,meter,bpm,tickMillis,tickSeconds:tickMillis/1000,ticks:TICKS,seconds:TICKS*tickMillis/1000,
    barTicks,bars:Array.from({length:TICKS/barTicks},(_,i)=>({id:i+1,start:i*barTicks,end:(i+1)*barTicks})),
    rail:RAIL,initial,rest,minRetakeTicks:MIN_RETAKE_TICKS,maxTravel:MAX_TRAVEL,maxStrokes:MAX_STROKES,
    score,support,groups:bowGroups.map(([start,end,printedDirection])=>{
      const noteIds=tones.filter(n=>start<=n.start&&n.end<=end).map(n=>n.id);
      return {start,end,printedDirection,slur:noteIds.length>1,noteIds};
    }),strokeStarts:asc(tones.map(n=>n.start)),strokeEnds:asc(tones.map(n=>n.end)),
    retakeTicks:Array.from({length:TICKS+1},(_,i)=>i),
  });
}
export const CASES=freeze({
  guide:build('guide','导练 · 弓根折返',{
    key:"D major",
    meter:"4/4",
    bpm:100,
    tickMillis:300,
    barTicks:8,
    initial:2,
    rest:[10,14],
    score:[[0,2,62],[2,4,66],[4,6,64],[6,8,69],[8,10,67],[10,14,null],[14,16,66],[16,18,64],[18,20,62],[20,22,64],[22,24,62]],
    support:[[0,4,50],[4,8,57],[8,12,55],[12,16,57],[16,20,50],[20,24,50]],
    bowGroups:[[0,4,"D"],[4,6,null],[6,10,"D"],[14,18,"D"],[18,22,null],[22,24,"D"]],
  }),
  transfer:build('transfer','独立场 · 弓尖再接',{
    key:"F major",
    meter:"3/4",
    bpm:75,
    tickMillis:400,
    barTicks:6,
    initial:10,
    rest:[9,12],
    score:[[0,1,67],[1,3,69],[3,4,70],[4,6,69],[6,9,67],[9,12,null],[12,14,65],[14,15,69],[15,17,67],[17,18,65],[18,20,64],[20,24,65]],
    support:[[0,6,53],[6,12,48],[12,18,53],[18,24,48]],
    bowGroups:[[0,3,"U"],[3,6,null],[6,9,"U"],[12,17,"U"],[17,20,null],[20,24,"U"]],
  }),
});
function named(which){
  if(which==='guide'||which===CASES.guide)return CASES.guide;
  if(which==='transfer'||which===CASES.transfer)return CASES.transfer;
  throw new TypeError('Unknown bowing score');
}
export const publicMeta=which=>named(which);
export const emptyDraft=()=>({strokes:[],retake:null});
const span=(a,b)=>a.start<b.end&&b.start<a.end;
const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,32}$/.test(id);
const typedMove=(c,s)=>object(s)&&int(s.start,0,c.ticks-1)&&int(s.end,1,c.ticks)&&s.end>s.start&&
  int(s.from,...RAIL)&&int(s.to,...RAIL);
const typedStroke=(c,s)=>typedMove(c,s)&&validId(s.id)&&DIRECTIONS.includes(s.dir);
const strokeFields=({id,start,end,from,to,dir})=>({id,start,end,from,to,dir});
const retakeFields=({start,end,from,to})=>({start,end,from,to});
const denied=(draft,reason)=>({ok:false,draft,reason});
const accepted=draft=>({ok:true,draft,reason:null});
const draftArray=d=>Array.isArray(d?.strokes)?d.strokes:[];

export function appendStroke(which,draft,stroke){
  const c=named(which);
  if(!Array.isArray(draft?.strokes)||!typedStroke(c,stroke))return denied(draft,'stroke-input');
  const strokes=[...draft.strokes];
  const index=strokes.findIndex(s=>s?.id===stroke.id);
  if(index<0&&strokes.length>=MAX_STROKES)return denied(draft,'stroke-limit');
  if(index<0)strokes.push(strokeFields(stroke));
  else strokes[index]=strokeFields(stroke);
  return accepted({strokes,retake:draft.retake??null});
}
export function removeStroke(draft,id){
  return {strokes:draftArray(draft).filter(s=>s?.id!==id),retake:draft?.retake??null};
}
export function setRetake(which,draft,retake){
  const c=named(which);
  if(!Array.isArray(draft?.strokes)||(retake!==null&&!typedMove(c,retake)))return denied(draft,'retake-input');
  return accepted({strokes:[...draft.strokes],retake:retake===null?null:retakeFields(retake)});
}
const movement=s=>s.to-s.from;
const stepSign=dir=>dir==='D'?1:-1;
const travelOk=s=>Math.abs(movement(s))>=Math.ceil((s.end-s.start)/2)&&Math.abs(movement(s))<=MAX_TRAVEL;
const shapeSignOk=s=>movement(s)*stepSign(s.dir)>0;
const byTime=(a,b)=>a.start-b.start||a.end-b.end||(a.id===b.id?0:a.id<b.id?-1:1);
const onScore=(c,s)=>c.strokeStarts.includes(s.start)&&c.strokeEnds.includes(s.end)&&
  !span(s,{start:c.rest[0],end:c.rest[1]});
const ownsNote=(s,n)=>s.start<=n.start&&n.end<=s.end;

// Draft checks do not compare playback waveforms or judge the player.
// Parsed strokes remain candidate trajectories: the visible origin/endpoints
// may contradict markings and slurs, and the player can submit such a draft.
function inspect(which,draft){
  const c=named(which),issues=[],input=draftArray(draft);
  const issue=(section,code,tick,details={})=>issues.push({section,code,tick,...details});
  if(!object(draft)||!Array.isArray(draft.strokes)||!own(draft,'retake'))issue('input','draft-input',0);
  if(input.length>MAX_STROKES)issue('input','stroke-limit',0,{max:MAX_STROKES});
  const ids=new Set(),strokes=[];
  for(const [index,s] of input.slice(0,MAX_STROKES).entries()){
    if(!typedStroke(c,s)){issue('input','stroke-input',int(s?.start,0,c.ticks-1)?s.start:null,{index});continue;}
    if(ids.has(s.id)){issue('input','stroke-id-duplicate',s.start,{id:s.id,index});continue;}
    ids.add(s.id);
    strokes.push(strokeFields(s));
  }
  strokes.sort(byTime);
  const retake=draft?.retake===null?null:typedMove(c,draft?.retake)?retakeFields(draft.retake):null;
  if(object(draft)&&draft.retake!==null&&!retake)issue('input','retake-input',null);
  const sounding=c.score.filter(n=>!n.rest),scorePins=[];
  const rest={start:c.rest[0],end:c.rest[1]};
  const strokeIssue=(section,code,s,extra={})=>issue(section,code,s.start,{id:s.id,...extra});
  for(const s of strokes){
    if(!c.strokeStarts.includes(s.start))strokeIssue('coverage','stroke-start',s);
    if(!c.strokeEnds.includes(s.end))strokeIssue('coverage','stroke-end',s,{end:s.end});
    if(span(s,rest))strokeIssue('coverage','stroke-crosses-rest',s,{rest:c.rest});
    if(onScore(c,s))scorePins.push(s);
    if(!shapeSignOk(s))strokeIssue('direction','motion-sign',s);
    if(!travelOk(s))strokeIssue('rail','stroke-travel',s,{min:Math.ceil((s.end-s.start)/2),max:MAX_TRAVEL,actual:Math.abs(movement(s))});
  }
  for(const n of sounding){
    const who=scorePins.filter(s=>ownsNote(s,n));
    if(who.length===0)issue('coverage','score-note-uncovered',n.start,{noteId:n.id});
    if(who.length>1)issue('coverage','score-note-overlap',n.start,{noteId:n.id,strokes:who.map(s=>s.id)});
  }
  for(const g of c.groups){
    const base=scorePins.find(s=>s.start===g.start);
    if(!base)issue('notation','new-bow-boundary',g.start,{noteId:g.noteIds[0]});
    if(g.slur)for(const s of scorePins.filter(x=>g.start<x.start&&x.start<g.end))
      strokeIssue('notation','protected-slur',s,{groupStart:g.start,groupEnd:g.end});
    if(base&&g.printedDirection&&base.dir!==g.printedDirection)
      strokeIssue('direction','printed-direction',base,{expected:g.printedDirection,actual:base.dir});
  }
  const first=scorePins.find(s=>s.start===0);
  if(first&&first.from!==c.initial)strokeIssue('rail','initial-position',first,{expected:c.initial,actual:first.from});
  for(const [i,s] of scorePins.entries()){
    const n=scorePins[i+1];
    if(!n)continue;
    if(span(s,n)){strokeIssue('coverage','stroke-overlap',n,{other:s.id});continue;}
    if(s.end!==n.start)continue;
    if(s.to!==n.from)strokeIssue('rail','rail-discontinuity',n,{other:s.id,carried:s.to,requested:n.from});
    if(s.dir===n.dir)strokeIssue('direction','adjacent-alternation',n,{other:s.id});
  }
  const before=scorePins.filter(s=>s.end===rest.start).at(-1);
  const after=scorePins.find(s=>s.start===rest.end);
  if(retake){
    const problem=(code,fields={})=>issue('retake',code,retake.start,fields);
    if(retake.start<rest.start||retake.end>rest.end)problem('retake-rest',{rest:c.rest,end:retake.end});
    if(retake.end-retake.start<MIN_RETAKE_TICKS)problem('retake-duration',{min:MIN_RETAKE_TICKS,actual:retake.end-retake.start});
    if(before&&after&&(retake.from!==before.to||retake.to!==after.from))
      problem('retake-position',{carried:before.to,requested:after.from});
    if(after&&movement(retake)*stepSign(after.dir)>=0)problem('retake-direction',{dir:after.dir});
  }
  if(!retake&&before&&after){
    if(before.dir===after.dir)issue('retake','retake-required',rest.start,{end:rest.end});
    if(before.to!==after.from)strokeIssue('rail','rest-teleport',after,{other:before.id,carried:before.to,requested:after.from});
  }
  const checks=Object.fromEntries(['input','coverage','notation','direction','rail','retake'].map(key=>[
    key,!issues.some(x=>x.section===key),
  ]));
  if(!before||!after)checks.retake=false;
  return {c,scorePins,report:{pass:Object.values(checks).every(Boolean),checks,issues,strokes:strokes.map(s=>({...s,
    issues:issues.filter(i=>i.id===s.id).map(i=>i.code)})),
    retake:retake?{...retake,issues:issues.filter(i=>i.section==='retake').map(i=>i.code)}:null}};
}
export const grade=(which,draft)=>inspect(which,draft).report;

function pitchEvent(c,n){
  const secs=t=>t*c.tickMillis/1000;
  return {id:n.id,midi:n.midi,hz:midiHz(n.midi),startTick:n.start,endTick:n.end,start:secs(n.start),end:secs(n.end)};
}
export function auditionPlan(which,draft,{mode='draft',part='both'}={}){
  const c=named(which);
  if(!['draft','plain'].includes(mode))throw new TypeError('Unknown bowing audition mode');
  if(!['both','bow','support'].includes(part))throw new TypeError('Unknown bowing audition part');
  const notes=c.score.filter(n=>!n.rest),segments=[],omissions=[];
  const support=part==='bow'?[]:c.support.map(n=>pitchEvent(c,n));
  if(part!=='support'){
    const [left,right]=c.rest;
    // Plain reference teaches the immutable writing only. It groups the two
    // sounding islands, not the marked right-arm route or required boundaries.
    const pins=mode==='plain'?[{start:0,end:left},{start:right,end:c.ticks}]:
      inspect(c,draft).scorePins.filter(s=>shapeSignOk(s)&&travelOk(s));
    const visited=new Set();
    for(const s of pins){
      const pitches=notes.filter(n=>ownsNote(s,n));
      if(!pitches.length||pitches.some(n=>visited.has(n.id)))continue;
      for(const n of pitches)visited.add(n.id);
      segments.push({id:'bow:'+s.start+'-'+s.end,startTick:s.start,endTick:s.end,start:s.start*c.tickMillis/1000,
        end:s.end*c.tickMillis/1000,pitches:pitches.map(n=>pitchEvent(c,n))});
    }
    for(const n of notes)if(!visited.has(n.id))omissions.push({id:n.id,code:'no-usable-stroke'});
  }
  return {mode,part,seconds:c.seconds,segments,support,omissions};
}
