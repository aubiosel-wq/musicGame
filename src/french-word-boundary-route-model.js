// Original synthetic timing exercise; not a speech render, a performance
// recording, a credential, or a duration rule for French singing.
// Lexical basis: Académie française, 11 June 2026 (les [z] hommes):
// https://www.academie-francaise.fr/lharceleur-ou-le-harceleur
// OQLF h muet/aspiré:
// https://vitrinelinguistique.oqlf.gouv.qc.ca/fiche-gdt/fiche/26559533/h-muet
// https://vitrinelinguistique.oqlf.gouv.qc.ca/22203/la-prononciation/prononciation-de-certaines-lettres/la-prononciation-du-h-aspire
// The IPA symbol z denotes a voiced alveolar fricative; the sound here is only
// a synthetic timed cue with low voicing and noise, not a native pronunciation sample.
const freeze=x=>{
 if(x&&typeof x==='object'&&!Object.isFrozen(x)){Object.values(x).forEach(freeze);Object.freeze(x);}
 return x;
};
const LANES=['a','b'];
const NOTE=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const noteName=m=>NOTE[m%12]+(Math.floor(m/12)-1);
export const hz=midi=>440*2**((midi-69)/12);
export const DECISIONS=freeze(['link','no-link']);
export const EVIDENCE=freeze(['comparison','notated']);
export const MARKER_MS=60;
export const EDGE_GAP_MS=freeze({min:4,max:12});
const parts=['all','vowel','piano','bridge'];
const ms=x=>x/1000;
const eventsFrom=(type,rows)=>rows.map(([startMs,endMs,midi],i)=>({
 id:type+(i+1),midi,hz:hz(midi),note:noteName(midi),startMs,endMs,start:ms(startMs),end:ms(endMs)
}));
function make(id,title,durationMs,texts,nucleus,piano,rail,detents){
 const lanes=LANES.map((id,i)=>({id,text:texts[i]}));
 const notes=eventsFrom('v',nucleus);
 return freeze({id,title,durationMs,seconds:ms(durationMs),lanes,nucleus:notes,piano:eventsFrom('p',piano),
  window:{fromMs:notes[0].endMs,toMs:notes[1].startMs,railStartMs:rail[0],railEndMs:rail[1]},
  detents,markerMs:MARKER_MS});
}
export const CASES=freeze({
 guide:make('guide','两音：词界的桥',1350,['les hommes','les harpes'],
  [[180,704,60],[780,1210,64]],[[0,120,48],[200,430,55],[840,1020,52]],
  [660,840],[680,700,706,708,716,722,744,780]),
 transfer:make('transfer','三音：交换词界位置',1400,['les hiboux','les hivers'],
  [[200,627,67],[700,920,65],[990,1320,69]],[[0,140,55],[250,440,62],[780,910,60],[1020,1290,55]],
  [590,770],[595,620,629,631,636,644,663,700])
});
const HARD_H='https://vitrinelinguistique.oqlf.gouv.qc.ca/22203/la-prononciation/prononciation-de-certaines-lettres/la-prononciation-du-h-aspire';
const PRIVATE=freeze({
 guide:{seed:62061,referenceMs:708,
  a:{word:'hommes',class:'h-muet',decision:'link',colors:['e','open-o'],
   dictionary:'https://www.academie-francaise.fr/lharceleur-ou-le-harceleur'},
  b:{word:'harpes',class:'h-aspire',decision:'no-link',colors:['e','a'],
   dictionary:'https://www.dictionnaire-academie.fr/article/A9H0216'}},
 transfer:{seed:61282,referenceMs:631,
  a:{word:'hiboux',class:'h-aspire',decision:'no-link',colors:['e','i','u'],
   dictionary:'https://www.dictionnaire-academie.fr/article/A9H0658'},
  b:{word:'hivers',class:'h-muet',decision:'link',colors:['e','i','open-e'],
   dictionary:'https://vitrinelinguistique.oqlf.gouv.qc.ca/fiche-gdt/fiche/26559533/h-muet'}}
});
function resolve(c){
 if(c==='guide'||c===CASES.guide)return CASES.guide;
 if(c==='transfer'||c===CASES.transfer)return CASES.transfer;
 throw new TypeError('Unknown original French boundary exercise');
}
export const publicMeta=c=>resolve(c);
const empty=()=>({decision:null,startMs:null});
export const newDraft=c=>freeze({caseId:resolve(c).id,rows:{a:empty(),b:empty()}});
export const clear=c=>newDraft(c);
function valid(c,draft){
 return Boolean(draft?.caseId===c.id&&LANES.every(lane=>{
  const r=draft.rows?.[lane];
  return Boolean(r&&(r.decision===null||DECISIONS.includes(r.decision))&&
   (r.startMs===null||(r.decision==='link'&&c.detents.includes(r.startMs))));
 }));
}
export function put(which,draft,action){
 const c=resolve(which);
 const from=valid(c,draft)?draft:newDraft(c);
 const authored=Object.fromEntries(LANES.map(k=>[k,{decision:from.rows[k].decision,startMs:from.rows[k].startMs}]));
 if(LANES.includes(action?.lane)){
  const lane=action.lane;
  if(action.kind==='decision'&&(action.decision===null||DECISIONS.includes(action.decision))){
   const {decision}=action;
   authored[lane]={decision,startMs:decision==='link'?authored[lane].startMs:null};
  }else if(action.kind==='place'&&c.detents.includes(action.startMs)){
   authored[lane]={decision:'link',startMs:action.startMs};
  }
 }
 return freeze({caseId:c.id,rows:authored});
}
const markerFor=r=>r?.decision==='link'&&Number.isInteger(r.startMs)?
 {startMs:r.startMs,endMs:r.startMs+MARKER_MS}:null;
export function grade(which,draft,{evidence='comparison'}={}){
 const c=resolve(which),p=PRIVATE[c.id],integrity=valid(c,draft);
 if(!EVIDENCE.includes(evidence))throw new TypeError('Unknown French liaison evidence route');
 const rows=Object.fromEntries(LANES.map(lane=>{
  const row=integrity?draft.rows[lane]:empty(),marker=markerFor(row);
  const before=marker?marker.startMs-c.window.fromMs:null;
  const after=marker?c.window.toMs-marker.endMs:null;
  const placement=Boolean(marker&&[before,after].every(n=>n>=EDGE_GAP_MS.min&&n<=EDGE_GAP_MS.max));
  const over=marker?c.nucleus.filter(n=>n.startMs<marker.endMs&&marker.startMs<n.endMs).map(n=>n.id):[];
  return [lane,{lane,decision:row.decision,marker,lexicalClass:p[lane].class,required:p[lane].decision,
   explicit:row.decision==='no-link'||(row.decision==='link'&&Boolean(marker)),
   lexical:row.decision===p[lane].decision,placement,beforeMs:before,afterMs:after,
   overlapNucleus:over,protectedSilence:p[lane].decision!=='no-link'||!marker}];
 }));
 const actual=Object.values(rows),tokens=actual.filter(r=>r.marker);
 const checks={integrity,explicit:actual.every(r=>r.explicit),lexical:actual.every(r=>r.lexical),
  count:tokens.length===1,placement:tokens.length>0&&tokens.every(r=>r.placement),
  uncoveredVowel:actual.every(r=>r.overlapNucleus.length===0),
  blockedSilence:actual.every(r=>r.protectedSilence)};
 const issues=Object.entries(checks).filter(([,good])=>!good).map(([code])=>({code}));
 return freeze({pass:issues.length===0,checks,rows,issues,evidence,hearingVerified:false,
  pronunciationVerified:false,performanceMeasured:false});
}
export function lexicalEvidence(which){
 const c=resolve(which),p=PRIVATE[c.id];
 return freeze({evidence:'notated',lanes:c.lanes.map(l=>({id:l.id,text:l.text,word:p[l.id].word,
  class:p[l.id].class,decision:p[l.id].decision,dictionary:p[l.id].dictionary})),
  noHSource:HARD_H,hearingVerified:false,pronunciationVerified:false,performanceMeasured:false});
}
function bridge(c,lane,p,marker){
 return {id:'z',stem:'bridge',kind:'voiced-frication',lane,symbol:'z',
  startMs:marker.startMs,endMs:marker.endMs,start:ms(marker.startMs),end:ms(marker.endMs),
  carrierHz:c.nucleus[1].hz,noiseLoHz:2200,noiseHiHz:5200,seed:p.seed,
  carrierGain:.016,noiseGain:.033,fadeMs:5};
}
// Rendering choices never write, stretch, delay or mute original score stems.
// Wrong butt-joints really schedule the marker over the existing vowels; the
// voices are not postponed in order to make even an incorrect bridge sound tidy.
export function auditionPlan(which,draft=null,{mode='reference',lane='a',part='all'}={}){
 const c=resolve(which),p=PRIVATE[c.id];
 if(!['reference','draft','bare'].includes(mode)||!LANES.includes(lane)||!parts.includes(part))
  throw new TypeError('Unknown French word-boundary audition');
 const active=(r)=>part==='all'||part===r,events=[];
 if(active('vowel'))for(const [i,n] of c.nucleus.entries())events.push({
  ...n,lane,stem:'vowel',kind:'nucleus',color:p[lane].colors[i],gain:.15
 });
 if(active('piano'))for(const n of c.piano)events.push({...n,lane,stem:'piano',kind:'piano',gain:.06});
 if(active('bridge')){
  const marker=mode==='bare'?null:mode==='reference'?
   (p[lane].decision==='link'?{startMs:p.referenceMs,endMs:p.referenceMs+MARKER_MS}:null):
   valid(c,draft)?markerFor(draft.rows[lane]):null;
  if(marker)events.push(bridge(c,lane,p,marker));
 }
 events.sort((a,b)=>a.startMs-b.startMs||a.stem.localeCompare(b.stem));
 return freeze({seconds:c.seconds,mode,lane,part,events});
}
