// Original sung-timing illustration with synthesized vowel/noise roles, not
// spoken words, authentic diction, voice assessment, or measured singer timings.
// Esposito & Di Benedetto, JASA 106(4), primary speech study doi:10.1121/1.428056:
// https://pubmed.ncbi.nlm.nih.gov/10530028/
// Eastman 2025–26 Applied Music – Voice, IT 115 Italian Diction (p. 5):
// https://www.esm.rochester.edu/registrar/files/2025/08/Applied-Music-Voice.pdf#page=5
// Lexical labels: https://www.treccani.it/vocabolario/fato/ and /fatto2/;
// https://www.treccani.it/vocabolario/tuta/ and /tutto/ (feminine tutta).
const TAKES=['a','b'];
const RELEASES=[
 {id:'one',label:'一次释放'},
 {id:'two',label:'额外一次噪声（对照）'},
];
const range=(from,to)=>Array.from({length:to-from+1},(_,i)=>from+i);
const asRelease=value=>RELEASES.some(r=>r.id===value);
function event(id,voice,vowel,midi,atMs,endMs,tickMs){
 return {id,voice,vowel,midi,startTick:atMs/tickMs,endTick:endMs/tickMs,atMs,durationMs:endMs-atMs};
}
function tone(id,voice,vowel,midi,startTick,endTick,tickMs){
 return event(id,voice,vowel,midi,startTick*tickMs,endTick*tickMs,tickMs);
}
function make(id,title,meter,tickMs,totalTicks,burstMs,words,phones,pitches,nextTick,nextEnd,beats,backing,longBand){
 const [vowel1,vowel2]=phones;
 const vowels=[tone('v1','vowel',vowel1,pitches[0],0,nextTick,tickMs),
  tone('v2','vowel',vowel2,pitches[1],nextTick,nextEnd,tickMs)];
 const piano=beats.map((start,i)=>tone('piano-'+(i+1),'piano',null,backing[i],start,start+2,tickMs));
 const band=([lo,hi])=>({minMs:lo*tickMs-burstMs,maxMs:hi*tickMs-burstMs});
 return {id,title,meter,tickMs,totalTicks,durationMs:totalTicks*tickMs,words,vowels,piano,burstMs,nextTick,
  endSlots:range(nextTick-9,nextTick+1),onsetSlots:range(nextTick-1,nextTick+2),
  rubric:{short:band([2,3]),long:band(longBand),releaseCount:1,writtenNextTick:nextTick}};
}
const CASES={
 guide:make('guide','同一个拍点：短闭塞与长闭塞','4/4',55,32,26,
  {a:{text:'fato',meaning:'命运'},b:{text:'fatto',meaning:'事实／事件'}},['a','o'],[60,62],16,28,
  [0,8,16,24],[48,52,55,52],[5,6]),
 transfer:make('transfer','换元音、换拍号：仍守住第二元音的节拍','3/4',46,30,24,
  {a:{text:'tuta',meaning:'连体工作服'},b:{text:'tutta',meaning:'整个的（阴性单数）'}},['u','a'],[65,64],20,28,
  [0,10,20],[53,57,60],[6,7]),
};
const find=id=>id==='guide'||id==='transfer'?CASES[id]:null;
export function getStudy(id){
 const s=find(id);
 return s?{...s,words:{a:{...s.words.a},b:{...s.words.b}},
  vowels:s.vowels.map(a=>({...a})),piano:s.piano.map(a=>({...a})),
  endSlots:[...s.endSlots],onsetSlots:[...s.onsetSlots],releaseOptions:RELEASES.map(r=>({...r})),
  rubric:{...s.rubric,short:{...s.rubric.short},long:{...s.rubric.long}},
  syntheticOnly:true,pronunciationAssessed:false,initialConsonantsRendered:false}:null;
}

const blank=id=>({id,firstEndTick:null,nextTick:null,release:null});
export function emptyDraft(id){
 return find(id)?{study:id,takes:TAKES.map(blank)}:null;
}
function read(s,draft){
 const out=emptyDraft(s.id);
 if(draft?.study!==s.id||!Array.isArray(draft.takes)||draft.takes.length!==TAKES.length)return out;
 out.takes=out.takes.map((expected,i)=>{
  const row=draft.takes[i];
  return row?.id===expected.id?{id:expected.id,firstEndTick:s.endSlots.includes(row.firstEndTick)?row.firstEndTick:null,
   nextTick:s.onsetSlots.includes(row.nextTick)?row.nextTick:null,release:asRelease(row.release)?row.release:null}:expected;
 });
 return out;
}
export function update(id,draft,action){
 const s=find(id);
 if(!s)return null;
 const out=read(s,draft),{kind,take,value}=action??{},row=out.takes.find(t=>t.id===take);
 if(!row)return out;
 if(kind==='end'&&(value===null||s.endSlots.includes(value)))row.firstEndTick=value;
 if(kind==='onset'&&(value===null||s.onsetSlots.includes(value)))row.nextTick=value;
 if(kind==='release'&&(value===null||asRelease(value)))row.release=value;
 return out;
}

const isComplete=e=>e.firstEndTick!==null&&e.nextTick!==null&&e.release!==null;
function realize(s,row){
 const piano=s.piano.map(e=>({...e}));
 if(row===null||!isComplete(row))return {complete:row===null,closure:null,events:piano};
 const [v,w]=s.vowels,tick=s.tickMs,nextAtMs=row.nextTick*tick,expectedNextAtMs=w.atMs;
 const writtenFirstEndMs=row.firstEndTick*tick;
 // Invalid overlapping instructions never invent two vowel tones from one
 // synthetic part. Clip the earlier vowel only at the actual next onset;
 // a noise event on still-voiced material is an explicit bad placement.
 const actualFirstEndMs=Math.min(writtenFirstEndMs,nextAtMs),primaryAtMs=nextAtMs-s.burstMs;
 const releaseTimes=row.release==='two'?[['release-extra',primaryAtMs-tick],['release',primaryAtMs]]:[['release',primaryAtMs]];
 const firstReleaseAtMs=releaseTimes[0][1],actualClosureMs=Math.max(0,firstReleaseAtMs-actualFirstEndMs);
 const closure={startMs:actualFirstEndMs,endMs:Math.max(actualFirstEndMs,firstReleaseAtMs),durationMs:actualClosureMs,
  writtenFirstEndMs,actualFirstEndMs,firstReleaseAtMs,primaryReleaseAtMs:primaryAtMs,
  nextAtMs,expectedNextAtMs,nextOffsetMs:nextAtMs-expectedNextAtMs,
  releaseCount:releaseTimes.length,overlapsVowel:writtenFirstEndMs>firstReleaseAtMs};
 const voices=[
  event(v.id,'vowel',v.vowel,v.midi,v.atMs,actualFirstEndMs,tick),
  event(w.id,'vowel',w.vowel,w.midi,nextAtMs,w.endTick*tick,tick),
 ];
 const releases=releaseTimes.map(([id,at])=>event(id,'release',null,null,at,at+s.burstMs,tick));
 return {complete:true,closure,events:[...piano,...voices,...releases].sort((a,b)=>a.atMs-b.atMs)};
}
export function auditionPlan(id,mode='fixed',draft=null){
 const s=find(id);
 if(!s||(mode!=='fixed'&&!TAKES.includes(mode)))return null;
 const row=mode==='fixed'?null:read(s,draft).takes.find(r=>r.id===mode);
 return {id,mode,durationMs:s.durationMs,...realize(s,row)};
}
function check(s,row){
 const {complete,closure}=realize(s,row),expected=row.id==='a'?s.rubric.short:s.rubric.long;
 const closurePass=!!closure&&closure.durationMs>=expected.minMs&&closure.durationMs<=expected.maxMs;
 const beatPass=!!closure&&closure.nextAtMs===closure.expectedNextAtMs;
 const releasePass=!!closure&&closure.releaseCount===s.rubric.releaseCount;
 const orderedPass=!!closure&&!closure.overlapsVowel&&closure.durationMs>0;
 return {id:row.id,complete,pass:complete&&closurePass&&beatPass&&releasePass&&orderedPass,
  closurePass,beatPass,releasePass,orderedPass,actualClosureMs:closure?.durationMs??null,
  releaseCount:closure?.releaseCount??null,actualFirstEndMs:closure?.actualFirstEndMs??null,
  writtenFirstEndMs:closure?.writtenFirstEndMs??null,actualNextAtMs:closure?.nextAtMs??null,
  nextOffsetMs:closure?.nextOffsetMs??null};
}
export function grade(id,draft){
 const s=find(id);
 if(!s)return null;
 const takes=read(s,draft).takes.map(row=>check(s,row));
 return {id,complete:takes.every(t=>t.complete),pass:takes.every(t=>t.pass),takes};
}
