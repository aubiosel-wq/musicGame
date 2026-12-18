const Q=(label,symbol,a,b,notes)=>Object.freeze({label,symbol,intervals:Object.freeze([a,b]),notes:Object.freeze(notes)});
export const TRIADS=Object.freeze({
 major:Q('大三和弦','M',4,3,[0,4,7]),
 minor:Q('小三和弦','m',3,4,[0,3,7]),
 diminished:Q('减三和弦','°',3,3,[0,3,6]),
 augmented:Q('增三和弦','+',4,4,[0,4,8])
});
export const QUALITIES=Object.freeze(Object.keys(TRIADS));
export const COLORS=Object.freeze(['#a8e8f5','#f8d39f','#e5b9ec']);
export const TONES=Object.freeze({
 glass:Object.freeze([0,1,.17,.26,.05,.10,.03]),
 reed:Object.freeze([0,1,.37,.25,.14,.10,.08]),
 bell:Object.freeze([0,1,.41,.08,.25,.065,.035])
});
export const ROOTS=Object.freeze([48,51,55,58,60]);
export const SLOTS=Object.freeze([null,Object.freeze([2,5]),Object.freeze([5,10])]);
const PC=['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const pc=m=>(m%12+12)%12;
export const noteName=n=>PC[pc(n)]+(Math.floor(n/12)-1);
export const hertz=n=>440*2**((n-69)/12);
export const TEST_BEFORE=.09,CHORD_LENGTH=1.19;
export function triadFromRoot(key,quality){return TRIADS[quality]?.notes.map(n=>key+n)??[];}
export function classify(notes){
 if(notes.length!==3||!notes.every(n=>Number.isInteger(n)))return {quality:null,roots:[]};
 const pcs=new Set(notes.map(pc));if(pcs.size!==3)return{quality:null,roots:[]};
 const hits=[];
 for(const q of QUALITIES)for(const r of pcs)if(TRIADS[q].notes.every(n=>pcs.has(pc(r+n))))hits.push([q,r]);
 return {quality:hits[0]?.[0]??null,roots:hits.map(x=>x[1]).sort((a,b)=>a-b)};
}
export const buildNotes=(root,sizes)=>[root,root+sizes[1],root+sizes[2]];
const recipes=Object.freeze([
 Object.freeze({idx:0,timbre:'glass',bassBase:51,space:Object.freeze([0,0,0])}),
 Object.freeze({idx:1,timbre:'reed',bassBase:48,space:Object.freeze([0,0,1])}),
 Object.freeze({idx:2,timbre:'bell',bassBase:53,space:Object.freeze([0,1,1])})
]);
function seeded(seed){
 let x=seed>>>0||32459;
 return ()=>{x=(1664525*x+1013904223)>>>0;return x/4294967296;};
}
function shuffle(values,random){
 const o=[...values];for(let i=o.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[o[i],o[j]]=[o[j],o[i]];}return o;
}
export function voiceAtBass(quality,bass,inversion,spacing){
 const key=TRIADS[quality].notes,order=key.slice(inversion).concat(key.slice(0,inversion));
 return order.map((n,i)=>bass+pc(n-order[0])+12*spacing[i]);
}
export function newTrialSet(seed){
 const r=seeded(seed),conditions=shuffle(recipes,r);
 const transpose=Math.floor(r()*12)-4,items=[];
 for(const [block,recipe] of conditions.entries())for(const quality of QUALITIES){
  const bass=recipe.bassBase+transpose,notes=voiceAtBass(quality,bass,recipe.idx,recipe.space);
  items.push({block,quality,pitches:Object.freeze(notes),bass,
   timbre:recipe.timbre,voicing:recipe.space,inversion:quality==='augmented'?null:recipe.idx});
 }
 // Balance each acoustic condition without exposing contiguous, rotated
 // quality cycles. Conditions and qualities are interleaved in presentation.
 function order(left,played=[]){
  if(!left.length)return played;
  const prev=played.at(-1),before=played.at(-2);
  for(const [i,trial] of left.entries()){
   if(trial.quality===prev?.quality||(trial.block===prev?.block&&trial.block===before?.block))continue;
   const path=order(left.filter((_,j)=>j!==i),[...played,trial]);
   if(path)return path;
  }
  return null;
 }
 const decks=order(shuffle(items,r));
 return Object.freeze(decks.map((trial,i)=>Object.freeze({id:i+1,...trial})));
}
export function scoreSet(trials,answers){
 const complete=trials.length===answers.length&&trials.every((_,i)=>QUALITIES.includes(answers[i]));
 const rows=trials.map((t,i)=>Object.freeze({id:t.id,expected:t.quality,answered:answers[i]??null,pass:t.quality===answers[i]}));
 const totals=Object.fromEntries(QUALITIES.map(q=>[q,{correct:rows.filter(x=>x.expected===q&&x.pass).length,n:rows.filter(x=>x.expected===q).length}]));
 return {complete,rows,totals,correct:rows.filter(x=>x.pass).length,pass:complete&&rows.every(x=>x.pass)};
}
export function contrastAtReview(trial){
 const classification=classify(trial.pitches);
 if(trial.quality==='augmented'){
  // Pick a convenient same-pitch-class anchor for a review contrast, not a root diagnosis.
  return {comparison:triadFromRoot(trial.bass,'augmented'),root:null,classification};
 }
 const r=classification.roots[0],base=trial.bass-pc(trial.bass-r);
 return {comparison:triadFromRoot(base,trial.quality),root:base,classification};
}
export function soundPlan(pitches,timbre,{solo=null,arpeggio=false}={}){
 const entries=pitches.map((pitch,i)=>({i,pitch,start:arpeggio?i*.246:0,seconds:arpeggio?.84:CHORD_LENGTH,timbre}));
 const notes=solo==null?entries:entries.filter(x=>x.i===solo);
 return {notes,duration:Math.max(.9,...notes.map(n=>n.start+n.seconds))+.075};
}
