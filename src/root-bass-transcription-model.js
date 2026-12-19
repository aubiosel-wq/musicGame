// A bounded original dictation of complete, unambiguous major/minor triads.
// This module does not measure a person's hearing or infer spelling from PCM.
const freeze=value=>{
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    Object.values(value).forEach(freeze);Object.freeze(value);
  }
  return value;
};
const SZ=4,GATE=620,DURATION=3800,LEAD=150,CLIP=GATE+2*LEAD;
const REF_START=160,REF_DURATION=940;
export const TAKES=freeze(['a','b']);
export const ROLES=freeze(['bass','root']);
export const RELATIONS=freeze(['same','moves']);
export const EVIDENCE=freeze(['audio-comparison','notated']);
const CHROMA=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const SPELLINGS=freeze([
  ['C',0],['C♯',1],['D♭',1],['D',2],['D♯',3],['E♭',3],['E',4],['F',5],
  ['F♯',6],['G♭',6],['G',7],['G♯',8],['A♭',8],['A',9],['A♯',10],['B♭',10],['B',11],
].map(([id,pc])=>({id,pc})));
const PC_BY_SPELLING=new Map(SPELLINGS.map(({id,pc})=>[id,pc]));
export const pitchClass=midi=>((midi%12)+12)%12;
export const midiHz=midi=>440*2**((midi-69)/12);
export const noteName=(midi,spelling=CHROMA[pitchClass(midi)])=>spelling+(Math.floor(midi/12)-1);
export const spellingOptions=midi=>Number.isInteger(midi)?
  SPELLINGS.filter(n=>n.pc===pitchClass(midi)).map(n=>n.id):[];
const ranges=freeze({
  bass:Array.from({length:30},(_,i)=>i+40),
  root:Array.from({length:24},(_,i)=>i+48),
});
const slots=freeze([280,1050,2150,2920].map((atMs,index)=>({
  id:'s'+index,index,pair:Math.floor(index/2),atMs,endMs:atMs+GATE,label:'第 '+(index+1)+' 个位置',
})));
const pairs=freeze(['I','II'].map((pair,i)=>({id:'p'+i,slots:[i*2,i*2+1],label:'比较 '+pair})));
const choices=freeze(TAKES.map(id=>({id,label:'原声 '+id.toUpperCase()})));
function make(id,title,key,referenceMidi) {
  const spelling=CHROMA[pitchClass(referenceMidi)];
  return {id,title,key,durationMs:DURATION,seconds:DURATION/1000,slotGateMs:GATE,slots,pairs,takes:choices,
    reference:{midi:referenceMidi,spelling,name:noteName(referenceMidi,spelling),hz:midiHz(referenceMidi)},
    bassPitches:ranges.bass,rootPitches:ranges.root,spellings:SPELLINGS};
}
export const CASES=freeze({
  guide:make('guide','双轨听写 · 原声练习','C 大调',60),
  transfer:make('transfer','另一把调的双轨听写','D 小调（属和弦用升 C）',62),
});
// Whole three-note source collections, not an encoded answer order. The full
// set is closed over, leaving only neutral clocks in the public/visual view.
const SOURCE=freeze({
  guide:{
    a:[[55,60,64],[55,59,62],[57,60,65],[48,53,57]],
    b:[[43,52,60],[43,50,59],[45,53,60],[60,69,77]],
  },
  transfer:{
    a:[[50,55,58],[46,50,55],[57,62,65],[57,61,64]],
    b:[[62,70,79],[58,67,74],[45,53,62],[45,52,61]],
  },
});
const QUALITIES=freeze({major:[0,4,7],minor:[0,3,7]});
const INVERSIONS=freeze(['root-position','first-inversion','second-inversion']);
function fromPitches(midi) {
  const pcs=new Set(midi.map(pitchClass)),matches=[];
  if(midi.length!==3||pcs.size!==3)throw new TypeError('Only complete unambiguous original triads are allowed');
  for(const root of pcs)for(const [quality,steps] of Object.entries(QUALITIES)){
    const members=steps.map(step=>pitchClass(root+step));
    if(members.every(member=>pcs.has(member)))matches.push({root,quality,members});
  }
  if(matches.length!==1)throw new TypeError('Original triad must yield one local root');
  const {root,quality,members}=matches[0],bass=Math.min(...midi),degree=members.indexOf(pitchClass(bass));
  return {root,quality,bass,inversion:INVERSIONS[degree]};
}
const derived=freeze(Object.fromEntries(Object.entries(SOURCE).map(([id,takes])=>
  [id,Object.fromEntries(TAKES.map(take=>[take,takes[take].map(fromPitches)]))])));
function resolve(which){
  if(which==='guide'||which===CASES.guide)return CASES.guide;
  if(which==='transfer'||which===CASES.transfer)return CASES.transfer;
  throw new TypeError('Unknown original root/bass transcription case');
}
function takeID(take){
  if(!TAKES.includes(take))throw new TypeError('Unknown source registration');
  return take;
}
export const publicMeta=which=>resolve(which);
const empty=()=>({bass:null,root:null});
export function newDraft(which,take='a'){
  const c=resolve(which);
  return freeze({caseId:c.id,take:takeID(take),pins:Array.from({length:SZ},empty),
    relations:Array.from({length:pairs.length},empty)});
}
export const clear=(which,take='a')=>newDraft(which,take);
const shape=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&
  keys.every(k=>Object.hasOwn(v,k));
const rel=choice=>choice===null||RELATIONS.includes(choice);
function validPin(value,role){
  return value===null||(shape(value,['midi','spelling'])&&ranges[role].includes(value.midi)&&
    (value.spelling===null||PC_BY_SPELLING.get(value.spelling)===pitchClass(value.midi)));
}
function valid(c,d){
  return Boolean(shape(d,['caseId','take','pins','relations'])&&d.caseId===c.id&&TAKES.includes(d.take)&&
    Array.isArray(d.pins)&&d.pins.length===SZ&&slots.every(({index:i})=>
      shape(d.pins[i],ROLES)&&ROLES.every(role=>validPin(d.pins[i][role],role)))&&
    Array.isArray(d.relations)&&d.relations.length===pairs.length&&pairs.every((_,i)=>
      shape(d.relations[i],ROLES)&&ROLES.every(role=>rel(d.relations[i][role]))));
}
export function put(which,draft,action){
  const c=resolve(which),d=valid(c,draft)?draft:newDraft(c);
  const role=action?.role;
  if(!ROLES.includes(role))return d;
  if(action.kind==='pin'&&Number.isInteger(action.slot)&&slots[action.slot]){
    const {slot,midi,spelling=null}=action,parsed=midi===null?null:{midi,spelling};
    const previous=d.pins[slot][role];
    if(!validPin(parsed,role)||(parsed?.midi===previous?.midi&&parsed?.spelling===previous?.spelling))return d;
    const pins=d.pins.slice();pins[slot]={...pins[slot],[role]:parsed};
    return freeze({...d,pins});
  }
  if(action.kind==='relation'&&Number.isInteger(action.pair)&&pairs[action.pair]&&rel(action.relation)){
    const {pair,relation}=action;
    if(d.relations[pair][role]===relation)return d;
    const relations=d.relations.slice();relations[pair]={...relations[pair],[role]:relation};
    return freeze({...d,relations});
  }
  return d;
}
const relation=(left,right)=>left===right?'same':'moves';
export function grade(which,draft,{evidence='notated'}={}){
  if(!EVIDENCE.includes(evidence))throw new TypeError('Unknown transcription evidence route');
  const c=resolve(which),integrity=valid(c,draft),d=integrity?draft:newDraft(c);
  const expected=derived[c.id][d.take];
  const rows=expected.map((n,slot)=>{
    const {bass,root}=d.pins[slot];
    const bassMidi=bass!==null&&bass.midi===n.bass;
    const bassClass=bass!==null&&pitchClass(bass.midi)===pitchClass(n.bass);
    const rootClass=root!==null&&pitchClass(root.midi)===n.root;
    const bassSpelling=bassClass?bass.spelling===CHROMA[pitchClass(n.bass)]:null;
    const rootSpelling=rootClass?root.spelling===CHROMA[n.root]:null;
    return {slot,bassMidi,bassClass,rootClass,bassSpelling,rootSpelling,
      expected:{bassMidi:n.bass,bassSpelling:CHROMA[pitchClass(n.bass)],rootClass:n.root,
        rootSpelling:CHROMA[n.root],quality:n.quality,inversion:n.inversion}};
  });
  const comparisons=pairs.map(({slots:[a,b]},i)=>{
    const truth={bass:relation(expected[a].bass,expected[b].bass),root:relation(expected[a].root,expected[b].root)};
    const claim=d.relations[i];
    const labels=Object.fromEntries(ROLES.map(role=>[role,claim[role]===truth[role]]));
    const grounded={bass:labels.bass&&rows[a].bassMidi&&rows[b].bassMidi,
      root:labels.root&&rows[a].rootClass&&rows[b].rootClass};
    return {pair:i,truth,claim,labels,grounded};
  });
  const checks={
    integrity,complete:d.pins.every(p=>ROLES.every(role=>p[role]!==null&&p[role].spelling!==null))&&
      d.relations.every(r=>ROLES.every(role=>r[role]!==null)),
    bassMidi:rows.every(r=>r.bassMidi),bassClass:rows.every(r=>r.bassClass),
    rootClass:rows.every(r=>r.rootClass),spelling:rows.every(r=>r.bassSpelling===true&&r.rootSpelling===true),
    relationLabels:comparisons.every(r=>ROLES.every(role=>r.labels[role])),
    relationsGrounded:comparisons.every(r=>ROLES.every(role=>r.grounded[role])),
  };
  return freeze({pass:Object.values(checks).every(Boolean),caseId:c.id,take:d.take,checks,rows,comparisons,evidence,
    hearingVerified:false,performanceMeasured:false});
}
function tone(id,role,midi,scoreStartMs,scoreEndMs,origin,sourceSlot,gain,spelling=null){
  const startMs=scoreStartMs-origin,endMs=scoreEndMs-origin;
  return {id,role,midi,hz:midiHz(midi),scoreStartMs,scoreEndMs,startMs,endMs,start:startMs/1000,end:endMs/1000,
    slot:sourceSlot,gain,spelling};
}
export function auditionPlan(which,draft=null,{take=draft?.take??'a',mode='source',part='all',slot=null}={}){
  const c=resolve(which),id=takeID(take);
  if(!['source','draft','reference'].includes(mode)||
     (mode==='draft'?!['all',...ROLES].includes(part):part!=='all')||
     !(slot===null||Number.isInteger(slot)&&slots[slot])||
     (mode==='reference'&&slot!==null))throw new TypeError('Unknown local audition scope');
  const timeOriginMs=slot===null?0:slots[slot].atMs-LEAD,
    durationMs=mode==='reference'?REF_DURATION:slot===null?DURATION:CLIP;
  const d=valid(c,draft)&&draft.take===id?draft:null;
  const events=[];
  if(mode==='reference'){
    events.push(tone('reference','reference',c.reference.midi,REF_START,REF_START+GATE,0,null,.065,c.reference.spelling));
  }else for(const row of slots){
    const {index,atMs,endMs}=row;
    if(slot!==null&&slot!==index)continue;
    if(mode==='source'){
      SOURCE[c.id][id][index].forEach((midi,i)=>
        events.push(tone(row.id+':'+i,'source',midi,atMs,endMs,timeOriginMs,index,.065)));
    }else if(d){
      for(const role of ROLES){
        if(part!=='all'&&part!==role)continue;
        const pin=d.pins[index][role];
        if(pin!==null)events.push(tone(row.id+':'+role,role,pin.midi,atMs,endMs,timeOriginMs,index,.065,pin.spelling));
      }
    }
  }
  return freeze({caseId:c.id,take:id,mode,part,slot,timeOriginMs,durationMs,seconds:durationMs/1000,events});
}
// Explicit symbolic route only. Actual notes and written coordinates, never
// the inferred root, inversion label, pair answer, or a role-decoded stem.
export function symbolicEvidence(which,take='a'){
  const c=resolve(which),id=takeID(take);
  return freeze({caseId:c.id,take:id,evidence:'notated',durationMs:DURATION,hearingVerified:false,
    rows:slots.map(({index,atMs,endMs,id:slotId})=>({slot:index,slotId,atMs,endMs,
      notes:SOURCE[c.id][id][index].map(midi=>{
        const spelling=CHROMA[pitchClass(midi)];
        return {midi,spelling,name:noteName(midi,spelling)};
      })}))});
}
