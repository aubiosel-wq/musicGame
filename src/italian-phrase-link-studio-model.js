// Original, bounded connected-reading timing exercise, not a regional accent
// model, natural speech, vowel accuracy check, medical advice or sung standards.
// The handwritten phrase always retains its ordinary space and single t.
// Treccani prepositional "a" and raddoppiamento fonosintattico:
// https://www.treccani.it/vocabolario/a2/
// https://www.treccani.it/enciclopedia/fonetica-sintattica_%28Enciclopedia-dell%27Italiano%29/
// Di Benedetto et al., lexical vs syntactic gemination, doi:10.1121/10.0004987:
// https://pubmed.ncbi.nlm.nih.gov/34241125/

const TAKES=['a','b'];
const BRIEFS={
 a:{grammar:'article',label:'定冠词＋名词',closure:'short'},
 b:{grammar:'preposition',label:'介词＋名词',closure:'long'},
};
const RELEASES=[
 {id:'one',label:'一次释放'},
 {id:'two',label:'额外一次噪声（对照）'},
];
const range=(start,end)=>Array.from({length:end-start+1},(_,i)=>start+i);
const releaseOK=value=>RELEASES.some(a=>a.id===value);
const tokenOf=(s,value)=>s.tokens.find(t=>t.id===value);
function sound(id,voice,vowel,symbol,midi,atMs,endMs,tickMs){
 return {id,voice,vowel,symbol,midi,startTick:atMs/tickMs,endTick:endMs/tickMs,atMs,durationMs:endMs-atMs};
}
function tone(id,voice,vowel,symbol,midi,startTick,endTick,tickMs){
 return sound(id,voice,vowel,symbol,midi,startTick*tickMs,endTick*tickMs,tickMs);
}
function make(id,noun,title,meter,tickMs,totalTicks,first,second,beats,backing,burstMs,longTicks,marker,meanings){
 const tokens=['la','a'].map((key,index)=>({id:key,grammar:index?'preposition':'article',label:key,
  phrase:key+' '+noun,meaning:meanings[index],markerMidi:marker[index]}));
 const nextTick=second[3];
 const vowels=[tone('v1','vowel',...first,tickMs),tone('v2','vowel',...second,tickMs)];
 const piano=beats.map((at,i)=>tone('piano-'+(i+1),'piano',null,null,backing[i],at,at+2,tickMs));
 const band=([lo,hi])=>({minMs:lo*tickMs-burstMs,maxMs:hi*tickMs-burstMs});
 return {id,noun,title,meter,tickMs,totalTicks,durationMs:tickMs*totalTicks,tokens,vowels,piano,burstMs,nextTick,
  endSlots:range(nextTick-9,nextTick+1),onsetSlots:range(nextTick-1,nextTick+2),
  rubric:{short:band([2,3]),long:band(longTicks),releaseCount:1,writtenNextTick:nextTick}};
}
const CASES={
 guide:make('guide','tavola','同一个词首 t，换一个词签就要重新听','4/4',48,32,
  ['a','a',62,4,16],['a','a',64,16,28],[0,8,16,24],[50,53,57,53],22,[5,6],[55,58],
  ['桌子（定指）','在餐桌旁／就餐']),
 transfer:make('transfer','terra','换词和拍号：不改词首拼写，守住第二元音','3/4',44,32,
  ['a','a',65,5,20],['e','ɛ',63,20,29],[0,10,20],[48,55,60],24,[6,7],[56,60],
  ['土地／地面（定指）','在地上／向地面']),
};
const find=id=>id==='guide'||id==='transfer'?CASES[id]:null;
export function getStudy(id){
 const s=find(id);
 return s?{...s,tokens:s.tokens.map(a=>({...a})),
  vowels:s.vowels.map(a=>({...a})),piano:s.piano.map(a=>({...a})),briefs:{a:{...BRIEFS.a},b:{...BRIEFS.b}},
  endSlots:[...s.endSlots],onsetSlots:[...s.onsetSlots],releaseOptions:RELEASES.map(x=>({...x})),
  rubric:{...s.rubric,short:{...s.rubric.short},long:{...s.rubric.long}},
  readingConvention:'bounded-central-tuscan-connected-reading',syntheticOnly:true,pronunciationAssessed:false}:null;
}

const blank=id=>({id,token:null,firstEndTick:null,nextTick:null,release:null});
export function emptyDraft(id){
 return find(id)?{study:id,takes:TAKES.map(blank)}:null;
}
function read(s,draft){
 const out=emptyDraft(s.id);
 if(draft?.study!==s.id||!Array.isArray(draft.takes)||draft.takes.length!==TAKES.length)return out;
 out.takes=out.takes.map((expected,i)=>{
  const r=draft.takes[i];
  return r?.id===expected.id?{id:expected.id,token:tokenOf(s,r.token)?.id??null,
   firstEndTick:s.endSlots.includes(r.firstEndTick)?r.firstEndTick:null,
   nextTick:s.onsetSlots.includes(r.nextTick)?r.nextTick:null,
   release:releaseOK(r.release)?r.release:null}:expected;
 });
 return out;
}
export function update(id,draft,action){
 const s=find(id);
 if(!s)return null;
 const out=read(s,draft),{kind,take,value}=action??{},row=out.takes.find(t=>t.id===take);
 if(!row)return out;
 if(kind==='token'&&(value===null||tokenOf(s,value)))row.token=value;
 if(kind==='end'&&(value===null||s.endSlots.includes(value)))row.firstEndTick=value;
 if(kind==='onset'&&(value===null||s.onsetSlots.includes(value)))row.nextTick=value;
 if(kind==='release'&&(value===null||releaseOK(value)))row.release=value;
 return out;
}
function realize(s,row){
 const piano=s.piano.map(e=>({...e})),word=tokenOf(s,row?.token);
 const context=word?{token:word.id,grammar:word.grammar,phrase:word.phrase,meaning:word.meaning}:null;
 if(!row||!word||row.firstEndTick===null||row.nextTick===null||row.release===null)
  return {complete:row===null,context,closure:null,events:piano};
 const tick=s.tickMs,[v,w]=s.vowels,nextAtMs=row.nextTick*tick,expectedNextAtMs=w.atMs;
 const writtenFirstEndMs=row.firstEndTick*tick,actualFirstEndMs=Math.min(writtenFirstEndMs,nextAtMs);
 const primaryReleaseAtMs=nextAtMs-s.burstMs;
 const timing=row.release==='two'?[['release-extra',primaryReleaseAtMs-tick],['release',primaryReleaseAtMs]]:
  [['release',primaryReleaseAtMs]];
 const firstReleaseAtMs=timing[0][1],durationMs=Math.max(0,firstReleaseAtMs-actualFirstEndMs);
 const closure={startMs:actualFirstEndMs,endMs:Math.max(actualFirstEndMs,firstReleaseAtMs),durationMs,writtenFirstEndMs,
  actualFirstEndMs,firstReleaseAtMs,primaryReleaseAtMs,nextAtMs,expectedNextAtMs,nextOffsetMs:nextAtMs-expectedNextAtMs,
  releaseCount:timing.length,overlapsVowel:writtenFirstEndMs>firstReleaseAtMs};
 // An explicitly non-speech token chime, not the /l/ or a pronunciation of the
 // word. Backing piano stays separate; changing only the token only changes
 // this cue and the phrase, not the target /t/ burst or either vowel boundary.
 const marker={...tone('context-'+word.id,'context',null,null,word.markerMidi,2,3,tick),kind:'piano',token:word.id};
 const voices=[sound(v.id,'vowel',v.vowel,v.symbol,v.midi,v.atMs,actualFirstEndMs,tick),
  sound(w.id,'vowel',w.vowel,w.symbol,w.midi,nextAtMs,w.endTick*tick,tick)];
 const bursts=timing.map(([id,at])=>sound(id,'release',null,null,null,at,at+s.burstMs,tick));
 return {complete:true,context,closure,events:[...piano,marker,...voices,...bursts].sort((a,b)=>a.atMs-b.atMs)};
}
export function auditionPlan(id,mode='fixed',draft=null){
 const s=find(id);
 if(!s||(mode!=='fixed'&&!TAKES.includes(mode)))return null;
 const row=mode==='fixed'?null:read(s,draft).takes.find(r=>r.id===mode);
 return {id,mode,durationMs:s.durationMs,...realize(s,row)};
}
function check(s,row){
 const {complete,context,closure}=realize(s,row);
 const contextPass=context?.grammar===BRIEFS[row.id].grammar;
 const expected=context?s.rubric[context.grammar==='article'?'short':'long']:null;
 const closurePass=!!closure&&!!expected&&closure.durationMs>=expected.minMs&&closure.durationMs<=expected.maxMs;
 const beatPass=!!closure&&closure.nextAtMs===closure.expectedNextAtMs;
 const releasePass=!!closure&&closure.releaseCount===s.rubric.releaseCount;
 const orderedPass=!!closure&&!closure.overlapsVowel&&closure.durationMs>0;
 return {id:row.id,complete,pass:complete&&contextPass&&closurePass&&beatPass&&releasePass&&orderedPass,
  contextPass,closurePass,beatPass,releasePass,orderedPass,actualClosureMs:closure?.durationMs??null,
  releaseCount:closure?.releaseCount??null,actualFirstEndMs:closure?.actualFirstEndMs??null,
  writtenFirstEndMs:closure?.writtenFirstEndMs??null,actualNextAtMs:closure?.nextAtMs??null,nextOffsetMs:closure?.nextOffsetMs??null};
}
export function grade(id,draft){
 const s=find(id);
 if(!s)return null;
 const takes=read(s,draft).takes.map(row=>check(s,row));
 return {id,complete:takes.every(t=>t.complete),pass:takes.every(t=>t.pass),takes};
}
