// Original synthetic study of one design property documented by Michael Tenzer
// in Gusti Putu Madé Geria's Theory for Balinese Gamelan (2024), esp. §§4.6, 4.11:
// https://www.mtosmt.org/issues/mto.24.30.4/mto.24.30.4.tenzer.php
// Local A/B ranges and fixed single attacks are our own pedagogical contract,
// not universal roles, a reconstruction, authentic tuning, or a timbre claim.
// No actual instrument ability, ethnographic interpretation or hearing is scored.
const freeze=x=>{
 if(x&&typeof x==='object'&&!Object.isFrozen(x)){
  Object.values(x).forEach(freeze);Object.freeze(x);
 }
 return x;
};
const KEYS=['L','M','H'];
const RACKS=['A','B'];
const metric=(v)=>v/1000;
export const PARTS=freeze(['full','composite','lower','A','B']);
export const VOICES=freeze([{id:'A',label:'A 架',keys:['L','M']},{id:'B',label:'B 架',keys:['M','H']}]);
export const EVIDENCE=freeze(['audio-comparison','notated']);
const make=(id,title,stepMs,count,gateMs,lowGateMs,hz)=>freeze({
 id,title,step:metric(stepMs),seconds:metric(stepMs*count),stepMs,tickCount:count,
 gate:metric(gateMs),lowerGate:metric(lowGateMs),ticks:Array.from({length:count},(_,i)=>i),
 pitches:KEYS.map((id,i)=>({id,label:['低音 L','共用中音 M','高音 H'][i],hz:hz[i]})),
 voices:VOICES,parts:PARTS
});
export const CASES=freeze({
 guide:make('guide','三音交织 · 看两架怎样接力',180,16,112,141,[280,330,403]),
 transfer:make('transfer','换音区、换间距 · 重新分配',152,18,96,121,[314,376,455])
});
const FIXTURE=freeze({
 guide:{
  composite:[[0,'L'],[1,'M'],[2,'H'],[3,'M'],[4,'L'],[5,'M'],[6,'H'],[7,'M'],[9,'L'],[10,'M'],[11,'H'],[12,'M']],
  lower:[[0,'H'],[2,'H'],[3,'H'],[6,'H'],[10,'M'],[12,'M']]
 },
 transfer:{
  composite:[[0,'M'],[1,'H'],[2,'M'],[4,'L'],[5,'M'],[6,'H'],[8,'M'],[9,'L'],[10,'H'],[12,'M'],[14,'L'],[15,'H']],
  lower:[[0,'L'],[1,'H'],[6,'L'],[8,'M'],[14,'L'],[15,'H']]
 }
});
function resolve(c){
 if(c==='guide'||c===CASES.guide)return CASES.guide;
 if(c==='transfer'||c===CASES.transfer)return CASES.transfer;
 throw new TypeError('Unknown original interlocking exercise');
}
export const publicMeta=c=>resolve(c);
export const newDraft=c=>freeze({caseId:resolve(c).id,rows:[],witness:{cue:null,landing:null}});
const tickOk=(c,t)=>Number.isInteger(t)&&t>=0&&t<c.tickCount;
const rowOk=(c,r)=>Boolean(r&&RACKS.includes(r.voice)&&tickOk(c,r.tick)&&KEYS.includes(r.pitch));
const slot=(voice,tick)=>voice+':'+tick;
const markers=['cue','landing'];
function read(c,draft){
 const rows=new Map(),witness={cue:null,landing:null},issues=[];
 if(draft==null)return {rows,witness,issues};
 if(draft.caseId!==c.id||!Array.isArray(draft.rows)||draft.rows.length>2*c.tickCount){
  issues.push({code:'invalid-draft'});return {rows,witness,issues};
 }
 const seen=new Set();
 for(const record of draft.rows){
  if(!rowOk(c,record)){issues.push({code:'invalid-note'});continue;}
  const {voice,tick,pitch}=record,key=slot(voice,tick);
  if(seen.has(key)){rows.delete(key);issues.push({code:'duplicate-cell',voice,tick});continue;}
  seen.add(key);rows.set(key,{voice,tick,pitch});
 }
 for(const point of markers){
  const t=draft.witness?.[point];
  if(t===undefined||t===null)continue;
  if(tickOk(c,t))witness[point]=t;
  else issues.push({code:'invalid-witness',point});
 }
 return {rows,witness,issues};
}
function commit(c,rows,witness){
 return freeze({caseId:c.id,rows:[...rows.values()].sort((a,b)=>a.tick-b.tick||a.voice.localeCompare(b.voice)),witness});
}
export function put(which,draft,action){
 const c=resolve(which),{rows,witness}=read(c,draft);
 if(action?.kind==='note'&&RACKS.includes(action.voice)&&tickOk(c,action.tick)){
  const {voice,tick,pitch}=action,key=slot(voice,tick);
  if(pitch===null)rows.delete(key);
  else if(KEYS.includes(pitch))rows.set(key,{voice,tick,pitch});
 }else if(action?.kind==='witness'&&markers.includes(action.point)&&(action.tick===null||tickOk(c,action.tick))){
  witness[action.point]=action.tick;
 }
 return commit(c,rows,witness);
}
export function clear(c){return newDraft(c);}
const allowed=(row)=>VOICES.find(v=>v.id===row.voice)?.keys.includes(row.pitch)===true;
const matching=(fixture)=>{
 const phrase=new Map(fixture.composite);
 return fixture.lower.filter(([tick,pitch])=>phrase.get(tick)===pitch).map(([tick])=>tick);
};
export function grade(which,draft,{evidence='audio-comparison'}={}){
 const c=resolve(which),fixture=FIXTURE[c.id];
 if(!EVIDENCE.includes(evidence))throw new TypeError('Unknown interlocking evidence route');
 const {rows,witness,issues}=read(c,draft),original=new Map(fixture.composite);
 const checks={integrity:issues.length===0,count:rows.size===original.size,coverage:true,overlap:true,pitch:true,
  silence:true,roles:true,sharedMiddle:true,cue:false,landing:false};
 if(!checks.count)issues.push({code:'wrong-attack-count'});
 const fail=(key,code,extra={})=>{checks[key]=false;issues.push({code,...extra});};
 const ticks=c.ticks.map(tick=>{
  const notes=RACKS.map(v=>rows.get(slot(v,tick))).filter(Boolean),expected=original.get(tick)??null;
  if(expected===null&&notes.length)fail('silence','protected-quiet-cell',{tick});
  if(expected!==null&&!notes.length)fail('coverage','missed-attack',{tick});
  if(notes.length>1)fail('overlap','simultaneous-attacks',{tick});
  if(expected!==null&&notes.length&&notes.some(n=>n.pitch!==expected))fail('pitch','wrong-composite-tone',{tick});
  for(const note of notes)if(!allowed(note))fail('roles','wrong-owner-band',note);
  return {tick,expected,notes};
 });
 const bothMid=RACKS.map(v=>[...rows.values()].some(n=>n.voice===v&&n.pitch==='M'&&original.get(n.tick)==='M'));
 if(!bothMid.every(Boolean))fail('sharedMiddle','middle-not-shared',{rack:bothMid[0]?'B':bothMid[1]?'A':null});
 const coincident=matching(fixture),intended={cue:coincident[0],landing:coincident.at(-1)},lower=new Map(fixture.lower);
 const proof=Object.fromEntries(markers.map(point=>{
  const picked=witness[point],n=picked===null?null:ticks[picked];
  const note=n?.notes?.length===1?n.notes[0]:null;
  // A mark must be fixed to the notated study's first/last *matching* point
  // and its physical authored draft strike, not any arbitrary similar pulse.
  const mach=Boolean(note&&n.expected===note.pitch&&lower.get(picked)===note.pitch);
  const ok=Boolean(mach&&allowed(note)&&picked===intended[point]);
  if(!ok)fail(point,picked===null?'missing-witness':'wrong-witness',{point,tick:picked});
  else checks[point]=true;
  return [point,{picked,expected:intended[point],match:mach,validOwner:allowed(note??{}),ok}];
 }));
 return freeze({pass:Object.values(checks).every(Boolean),checks,issues,ticks,proof,evidence,
  hearingVerified:false,performanceMeasured:false});
}
function event(c,id,voice,tick,pitch){
 const lower=voice==='lower',start=tick*c.stepMs,p=c.pitches.find(q=>q.id===pitch);
 const lengthMs=Math.round((lower?c.lowerGate:c.gate)*1000);
 return {id,voice,tick,pitch,hz:p.hz/(lower?2:1),start:metric(start),end:metric(start+lengthMs),
  gain:lower?.066:.155,timbre:lower?'lower-neutral':'bar-neutral'};
}
// Composite reference is *one* neutral line, not the secretly canonical A/B
// performance. Both authored racks play the same reference bar timbre in
// composite mixing; selecting A or B auditions only that person's draft.
export function auditionPlan(which,draft=null,{mode='reference',part='full'}={}){
 const c=resolve(which),fixture=FIXTURE[c.id];
 if(!['reference','draft'].includes(mode)||!PARTS.includes(part)||(mode==='reference'&&RACKS.includes(part)))
  throw new TypeError('Unknown or unavailable interlock audition');
 const events=[];
 if(part==='full'||part==='lower')for(const [i,[tick,pitch]] of fixture.lower.entries())
  events.push(event(c,'lower-'+(i+1),'lower',tick,pitch));
 if(part!=='lower'){
  if(mode==='reference'){
   for(const [tick,pitch] of fixture.composite)events.push(event(c,'reference-'+tick,'composite',tick,pitch));
  }else{
   const {rows}=read(c,draft);
   for(const {voice,tick,pitch} of rows.values()){
    if(RACKS.includes(part)&&part!==voice)continue;
    events.push(event(c,voice+'-'+tick,voice,tick,pitch));
   }
  }
 }
 events.sort((a,b)=>a.tick-b.tick||a.voice.localeCompare(b.voice));
 return freeze({seconds:c.seconds,mode,part,events});
}
// Explicit notation/reading alternative. Grade equality is a local schedule
// fact, not evidence someone heard pitches. No canonical rack assignment.
export function notationEvidence(c){
 const source=resolve(c),f=FIXTURE[source.id],active=new Set(f.composite.map(([tick])=>tick)),expected=matching(f);
 return freeze({evidence:'notated',composite:f.composite.map(([tick,pitch])=>({tick,pitch})),
  lower:f.lower.map(([tick,pitch])=>({tick,pitch})),quiet:source.ticks.filter(t=>!active.has(t)),
  cue:expected[0],landing:expected.at(-1),hearingVerified:false,performanceMeasured:false});
}
