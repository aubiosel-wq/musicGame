// Original synthetic profiles, not speech labels or measured vocal anatomy.
// Basis: UNSW Music Acoustics source/filter exposition, Joe Wolfe, Maëva
// Garnier and John Smith: https://phys.unsw.edu.au/jw/voice.html
// Juilliard's vocal arts context is broad, not a claim of course equivalence:
// https://www.juilliard.edu/music/vocal-arts
// The model takes the useful source/filter simplification literally for this
// device. A human voice is not the device: couplings, variation and perception
// are intentionally outside scope. Source events are always fixed.
const freeze=x=>{
 if(x&&typeof x==='object'&&!Object.isFrozen(x)){
  Object.values(x).forEach(freeze);Object.freeze(x);
 }
 return x;
};
const ARM=['f1','f2'];
const pitches=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const noteName=m=>pitches[m%12]+(Math.floor(m/12)-1);
export const pitchHz=m=>440*2**((m-69)/12);
export const TOLERANCE=.020;
export const BANDS=freeze([
 {id:'f1',label:'较低共振区',lo:350,hi:660,values:[350,370,390,410,430,480,520,560,620,660]},
 {id:'f2',label:'较高共振区',lo:1080,hi:2180,values:[1080,1180,1320,1520,1600,1640,1680,1720,1760,1980,2060,2140,2180]}
]);
export const LEVELS=freeze([
 {id:'soft',label:'轻声',rms:.025},
 {id:'normal',label:'标准',rms:.045},
 {id:'clear',label:'较高音量',rms:.060}
]);
export const EVIDENCE=freeze(['audio-comparison','numeric-comparison']);
const MEASUREMENT=freeze({units:'Hz',cutoff:4800,maxPartial:24,filter:[
 {sigma:100,strength:1},{sigma:155,strength:.92},{center:2850,sigma:245,strength:.16}
],floor:.075,exponent:.78,maxLoss:TOLERANCE});
const original=(id,title,ms,score)=>({
 id,title,seconds:ms/1000,bands:BANDS,levels:LEVELS,
 notes:score.map(([start,end,midi],i)=>({id:'n'+(i+1),midi,hz:pitchHz(midi),start:start/1000,end:end/1000,note:noteName(midi)}))
});
// Only public score and generic controls go to the view. There is no case-
// specific expected spectrum, answer marker or expected axis in either object.
export const CASES=freeze({
 guide:original('guide','双音小径',2300,[[150,950,50],[1250,2100,57]]),
 transfer:original('transfer','三音回廊',3200,[[200,920,55],[1200,1910,62],[2200,2970,58]])
});
const PRIVATE=freeze({
 guide:{anchor:{f1:520,f2:1180},target:{f1:520,f2:1680},axis:'f2',allowHz:40,probe:[1490,1890]},
 transfer:{anchor:{f1:620,f2:2060},target:{f1:390,f2:2060},axis:'f1',allowHz:20,probe:[240,475]}
});
function resolve(c){
 if(c==='guide'||c===CASES.guide)return CASES.guide;
 if(c==='transfer'||c===CASES.transfer)return CASES.transfer;
 throw new TypeError('Unknown original source-filter exercise');
}
export const publicMeta=c=>resolve(c);
const permitted=(arm,hz)=>BANDS.find(b=>b.id===arm)?.values.includes(hz)===true;
const valid=(c,draft)=>Boolean(draft?.caseId===c.id&&
 (draft.axis===null||ARM.includes(draft.axis))&&ARM.every(arm=>permitted(arm,draft[arm])));
export function newDraft(c){
 const source=resolve(c),{f1,f2}=PRIVATE[source.id].anchor;
 return freeze({caseId:source.id,axis:null,f1,f2});
}
export function put(c,draft,action){
 const source=resolve(c);
 const now=valid(source,draft)?{caseId:source.id,axis:draft.axis,f1:draft.f1,f2:draft.f2}:newDraft(source);
 if(action?.kind==='axis'&&(action.axis===null||ARM.includes(action.axis)))
  return freeze({...now,axis:action.axis});
 if(action?.kind==='band'&&ARM.includes(action.band)&&permitted(action.band,action.hz))
  return freeze({...now,[action.band]:action.hz});
 return freeze(now);
}
const gaussian=(hz,center,sigma)=>Math.exp(-.5*((hz-center)/sigma)**2);
// Signed real sine coefficients starting with DC zero. This intentionally
// samples a smooth envelope only at the integer, still-locked harmonic bins.
function coefficients(hz,profile){
 const spec=MEASUREMENT,[low,high,upper]=spec.filter;
 const n=Math.min(spec.maxPartial,Math.floor(spec.cutoff/hz));
 const raw=Array(n+1).fill(0);
 for(let k=1;k<=n;k++){
  const q=k*hz;
  raw[k]=(spec.floor+low.strength*gaussian(q,profile.f1,low.sigma)+
   high.strength*gaussian(q,profile.f2,high.sigma)+upper.strength*gaussian(q,upper.center,upper.sigma))*k**(-spec.exponent);
 }
 const norm=Math.hypot(...raw);
 return raw.map(x=>x/norm);
}
const dot=(x,y)=>x.reduce((s,n,i)=>s+n*y[i],0);
const loss=(x,y)=>Math.max(0,1-dot(x,y));
const bandPower=(hz,amp,[lo,hi])=>amp.reduce((s,a,i)=>s+((lo<=i*hz&&i*hz<=hi)?a*a:0),0);
function report(c,draft){
 const p=PRIVATE[c.id],chosen=valid(c,draft);
 const other=p.axis==='f1'?'f2':'f1';
 const selected=chosen?draft[p.axis]:null;
 const sign=Math.sign(p.target[p.axis]-p.anchor[p.axis]);
 const rows=c.notes.map(e=>{
  const shape=chosen?coefficients(e.hz,draft):null,ref=coefficients(e.hz,p.target);
  return {id:e.id,midi:e.midi,difference:shape?loss(shape,ref):null,
   spectralMatch:Boolean(shape&&loss(shape,ref)<=TOLERANCE+1e-12)};
 });
 const checks={
  integrity:chosen,
  axis:chosen&&draft.axis===p.axis,
  untouched:chosen&&draft[other]===p.anchor[other],
  direction:chosen&&Math.sign(selected-p.anchor[p.axis])===sign,
  placement:chosen&&Math.abs(selected-p.target[p.axis])<=p.allowHz,
  profile:rows.every(r=>r.spectralMatch)
 };
 return {checks,rows};
}
export function grade(c,draft,{evidence='audio-comparison'}={}){
 const source=resolve(c);
 if(!EVIDENCE.includes(evidence))throw new TypeError('Unknown source-filter evidence route');
 const {checks,rows}=report(source,draft);
 const issues=Object.keys(checks).filter(k=>!checks[k]).map(code=>({code}));
 return freeze({pass:!issues.length,checks,issues,rows,evidence,
  hearingVerified:false,voiceVerified:false,performanceMeasured:false});
}
// Call only as explicit numerical-route opt-in, not during blind view mount.
// Values are chosen for this local synthetic experiment, not vowel targets for a person.
export function numericEvidence(c){
 const source=resolve(c),p=PRIVATE[source.id];
 return freeze({evidence:'numeric-comparison',sourceFilter:MEASUREMENT,
  anchor:p.anchor,target:p.target,axis:p.axis,allowHz:p.allowHz,band:[...p.probe],
  rows:source.notes.map(e=>{
   const original=coefficients(e.hz,p.anchor),reference=coefficients(e.hz,p.target);
   return {id:e.id,midi:e.midi,hz:e.hz,original,reference,
    beforePower:bandPower(e.hz,original,p.probe),afterPower:bandPower(e.hz,reference,p.probe)};
  }),hearingVerified:false,voiceVerified:false,performanceMeasured:false});
}
// All three modes schedule exactly the same notes. Render amp as imag/sine
// PeriodicWave amplitudes with disableNormalization:true, real all zero,
// then multiply by gain. This gives target RMS over complete raw periods
// before in-note envelopes, not perceived loudness or real output-device RMS.
// In particular never add an envelope/reverb tail beyond end.
export function auditionPlan(c,draft=null,{mode='reference',level='normal'}={}){
 const source=resolve(c),profile=PRIVATE[source.id],trim=LEVELS.find(l=>l.id===level);
 if(!['anchor','reference','draft'].includes(mode)||!trim)throw new TypeError('Unknown source-filter audition mode');
 const knobs=mode==='anchor'?profile.anchor:mode==='reference'?profile.target:valid(source,draft)?draft:null;
 const gain=Math.SQRT2*trim.rms;
 const events=knobs?source.notes.map(n=>({id:n.id,midi:n.midi,hz:n.hz,start:n.start,end:n.end,
  amp:coefficients(n.hz,knobs),gain})):[];

 return freeze({seconds:source.seconds,mode,level,targetRms:trim.rms,events});
}
