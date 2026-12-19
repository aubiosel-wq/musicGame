// Written score/word stress and synthetic timing-color practice, not sung IPA,
// an actual vocalist's pronunciation, a recording match, or course equivalence.
// Mutopia-2009/08/05-22, score mm.5–7 (only through "men"), engraved reference:
// https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=22
// David Adams, Italian Diction (2022), on word stress and cross-word vowels:
// https://doi.org/10.1093/oso/9780197639504.003.0002
const MUTOPIA='https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=22';
const LY='https://www.mutopiaproject.org/ftp/GiordanoG/caromioben/caromioben.ly';
const PDF='https://www.mutopiaproject.org/ftp/GiordanoG/caromioben/caromioben-a4.pdf';
const DICTION='https://doi.org/10.1093/oso/9780197639504.003.0002';
const MODES=[
 {id:'continuous',label:'一个起音，内部换元音'},
 {id:'reattack',label:'另起一次相同音高（对照）'},
 {id:'unsplit',label:'保留第一个元音（对照）'},
];
const STRESS_BASE=.12,STRESS_MARK=.18,PIANO_GAIN=.09;
const OPTIONS={
 contour:[{id:'same-relative-contour',label:'四个音高中心的相对次序与音程相同，实际音高不同'},
  {id:'exact-pitches',label:'四个音高与印刷声部完全同高'},
  {id:'different-order',label:'所比的四个音高中心顺序不同'}],
 scope:[{id:'not-vowel-boundaries',label:'只能比开头相对音高；不能据此确定元音或音节边界，也不是后段 mi~al 的证据'},
  {id:'confirms-mi-al',label:'这段录音可以证实后段 mi~al 的处理'},
  {id:'exact-syllable-clock',label:'音高就足以确定所有录音音节的准确切换时刻'}],
};
// Root's byte-pinned, independently checked trim identity; the separate native
// asset loader owns full attribution and actual decoded completion, not this clock.
const REFERENCE={
 id:'oneill-opening-contour',path:'/assets/aria-prosody-oneill-reference.mp3',
 sha256:'120a3780c2d8d3e8891de732946745d79a3f1e9fce2648a7a79efc4413081ed7',bytes:103724,
 sourceStartMs:21450,sourceEndMs:30000,nominalDurationMs:8550,
 scoreNoteIds:['n1','n2','n3','n4'],writtenMidi:[74,73,71,69],observedPitchCentresMidi:[64,63,61,59],
 observedScope:'opening-relative-pitch-centres-only',exactSyllableBoundaries:false,miAlEvidence:false,
};
const referenceMetadata=()=>({...REFERENCE,scoreNoteIds:[...REFERENCE.scoreNoteIds],writtenMidi:[...REFERENCE.writtenMidi],
 observedPitchCentresMidi:[...REFERENCE.observedPitchCentresMidi]});
const noteMap=(a,id,tickMs)=>a.map(([midi,startTick,endTick,text,token,scoreTick],i)=>({
 id:id+(i+1),midi,startTick,endTick,atMs:startTick*tickMs,durationMs:(endTick-startTick)*tickMs,text,token,scoreTick,
}));
function make({id,title,meter,tickMs,totalTicks,tailMs,source,words,tokens,sung,piano,answers,options,minVowelMs}){
 return {id,title,meter,tickMs,totalTicks,durationMs:totalTicks*tickMs+tailMs,source,words,
  tokens:tokens.map(([id,label,vowel])=>({id,label,vowel})),notes:noteMap(sung,id==='guide'?'n':'x',tickMs),
  piano:noteMap(piano,'p',tickMs),answers,splitOptions:options,minVowelMs};
}
const GUIDE_SOURCE={
 kind:'public-domain-vocal-score',label:'《Caro mio ben》Mutopia 声乐谱节选',
 edition:'Boosey & Hawkes 1903 经多版勘订，Peter Chubb 转录 Mutopia-2009/08/05-22',
 href:MUTOPIA,url:MUTOPIA,scoreUrl:PDF,lyUrl:LY,
 location:'声乐第 5 小节后半至第 7 小节 men（第 5 小节第三拍起算）；仅声乐音高、音符时值和下置文字',
 attribution:'Mutopia 版本将作曲归为 G. Giordano；不据此裁决其他归属',
 license:'Mutopia 标注 Public Domain；本室钢琴和试听为原创合成，非历史伴奏或录音',
};
const CASES={
 guide:make({id:'guide',title:'Caro mio ben · 原谱上找词重音与跨词元音',meter:'4/4',tickMs:150,totalTicks:32,tailMs:150,
  source:GUIDE_SOURCE,words:{phrase:'Caro mio ben, credimi almen',stressWord:'credimi',joinWords:'credimi｜almen'},
  tokens:[['ca','Ca','a'],['ro','ro','o'],['mio','mio','o'],['ben','ben','e'],
   ['cre','cre','e'],['di','di','i'],['mi','mi','i'],['al','al','a'],['men','men','e']],
  sung:[[74,0,4,'Ca','ca',8],[73,4,7,'ro','ro',12],[71,7,8,'mio','mio',15],[69,8,16,'ben','ben',16],
   [71,16,20,'cre','cre',24],[69,20,23,'di','di',28],[67,23,24,'mi ~ al','mi',31],[66,24,32,'men','men',32]],
  piano:[[50,0,2],[57,4,6],[54,8,11],[57,14,16],[55,16,18],[57,20,22],[50,24,27],[54,28,30]],
  answers:{syllable:'cre',stressNote:'n5',joinNote:'n7',first:'mi',second:'al',next:'n8',stressChoices:['cre','di','mi'],
   joinChoices:['di','mi','al','men']},options:[35,60,90,115],minVowelMs:55}),
 transfer:make({id:'transfer',title:'新谱：Canta ora piano',meter:'3/4',tickMs:105,totalTicks:18,tailMs:150,
  source:{kind:'original-transfer',label:'为本室写的原创新谱',edition:'原创示意',href:null,url:null,scoreUrl:null,lyUrl:null,
   location:'独立的新文字、拍号和声部；与真实录音无关',attribution:'本室原创',license:'不是 Caro mio ben 的另一个版本'},
  words:{phrase:'Canta ora piano',stressWord:'canta',joinWords:'canta｜ora'},
  tokens:[['can','can','a'],['ta','ta','a'],['o','o','o'],['ra','ra','a'],['pia','pia','a'],['no','no','o']],
  sung:[[65,0,2,'can','can',0],[67,2,5,'□ + □','ta',2],[64,5,9,'ra','ra',5],[62,9,12,'pia','pia',9],[65,12,17,'no','no',12]],
  piano:[[53,0,1],[60,4,5],[58,8,9],[53,12,14],[57,15,17]],
  answers:{syllable:'can',stressNote:'x1',joinNote:'x2',first:'ta',second:'o',next:'x3',stressChoices:['can','ta'],
   joinChoices:['can','ta','o','ra']},options:[40,100,160,245,280],minVowelMs:80}),
};
const FIND=id=>id==='guide'||id==='transfer'?CASES[id]:null;
const note=(s,key)=>s.notes.find(n=>n.id===key);
const token=(s,key)=>s.tokens.find(t=>t.id===key);
const cloneTokenList=(s,keys)=>keys.map(k=>({...token(s,k)}));
const deep=v=>{
 if(v&&typeof v==='object'&&!Object.isFrozen(v)){
  for(const m of Object.values(v))deep(m);
  Object.freeze(v);
 }
 return v;
};
export function getStudy(id){
 const s=FIND(id);
 if(!s)return null;
 return {id:s.id,title:s.title,meter:s.meter,tickMs:s.tickMs,totalTicks:s.totalTicks,durationMs:s.durationMs,
  source:{...s.source},words:{...s.words},notes:s.notes.map(({token,...n})=>({...n})),
  piano:s.piano.map(({token,scoreTick,text,...n})=>({...n})),
  tokens:s.tokens.map(t=>({...t})),stressChoices:cloneTokenList(s,s.answers.stressChoices),
  joinChoices:cloneTokenList(s,s.answers.joinChoices),modeOptions:MODES.map(x=>({...x})),splitOptions:[...s.splitOptions],
  reference:id==='guide'?referenceMetadata():null,
  referenceOptions:id==='guide'?Object.fromEntries(Object.entries(OPTIONS).map(([k,a])=>[k,a.map(x=>({...x}))])):null,
  references:[
   {title:'David Adams：Italian Diction（Oxford University Press）',href:DICTION},
   {title:id==='guide'?'Treccani：crédere（词条）':'Treccani：cantare（词条）',href:id==='guide'?
    'https://www.treccani.it/vocabolario/credere/':'https://www.treccani.it/vocabolario/cantare/'},
   {title:'Treccani：óra（副词）',href:'https://www.treccani.it/vocabolario/ora1/'},
  ],syntheticOnly:true,pronunciationAssessed:false};
}

const provenance=new WeakMap(),playable=new WeakMap(),receipts=new WeakMap();
const blank=id=>({study:id,stress:{syllable:null,note:null},join:{note:null,first:null,second:null,mode:null,splitMs:null},
 referenceContour:null,referenceScope:null});
const refField={'reference-contour':['referenceContour','contour'],'reference-scope':['referenceScope','scope']};
const hasOption=(key,value)=>OPTIONS[key].some(x=>x.id===value);
const legalMode=v=>MODES.some(m=>m.id===v);
const kindTarget={
 'stress-syllable':['stress','syllable'],'stress-note':['stress','note'],'join-note':['join','note'],
 first:['join','first'],second:['join','second'],mode:['join','mode'],split:['join','splitMs'],
};
function allowed(s,kind,value){
 return kind==='stress-syllable'?s.answers.stressChoices.includes(value):
  kind==='stress-note'||kind==='join-note'?!!note(s,value):
  kind==='first'||kind==='second'?s.answers.joinChoices.includes(value):
  kind==='mode'?legalMode(value):kind==='split'&&s.splitOptions.includes(value);
}
function read(s,raw){
 const d=blank(s.id);
 if(raw?.study!==s.id)return d;
 for(const [kind,[row,field]] of Object.entries(kindTarget)){
  const value=raw[row]?.[field];
  if(allowed(s,kind,value))d[row][field]=value;
 }
 if(s.id==='guide')for(const [field,key] of Object.values(refField))
  if(hasOption(key,raw[field]))d[field]=raw[field];
 return d;
}
const signature=d=>JSON.stringify([d.stress,d.join]);
function stampFor(draft,d){
 const key=signature(d);
 if(!draft||typeof draft!=='object'||draft.study!==d.study)return {key,stamp:{},session:{}};
 const old=provenance.get(draft),next=old?.id===d.study&&old.key===key?old:
  {id:d.study,key,stamp:{},session:old?.id===d.study?old.session:{}};
 provenance.set(draft,next);return next;
}
export function emptyDraft(id){
 if(!FIND(id))return null;
 const d=blank(id);stampFor(d,d);return d;
}
export function update(id,draft,action){
 const s=FIND(id);
 if(!s)return null;
 const d=read(s,draft),before=stampFor(draft,d),{kind,value}=action??{};
 if(Object.hasOwn(kindTarget,kind)&&(value===null||allowed(s,kind,value))){
  const [row,f]=kindTarget[kind];d[row][f]=value;
 }else if(id==='guide'&&Object.hasOwn(refField,kind)){
  const [field,key]=refField[kind];
  if(value===null||hasOption(key,value))d[field]=value;
 }
 const key=signature(d);provenance.set(d,{id,key,stamp:key===before.key?before.stamp:{},session:before.session});
 return d;
}
const written=d=>Object.values(d.stress).every(x=>x!==null)&&Object.values(d.join).every(x=>x!==null);
const piano=s=>s.piano.map(n=>({id:n.id,noteId:null,voice:'piano',midi:n.midi,atMs:n.atMs,durationMs:n.durationMs,gain:PIANO_GAIN,segments:[]}));
function segment(s,name,atMs,durationMs){
 return {token:name,vowel:token(s,name).vowel,atMs,durationMs};
}
function realize(s,d,scope){
 if(scope==='fixed')return {id:s.id,scope,kind:'synthetic',complete:true,durationMs:s.durationMs,
  stress:null,join:null,events:piano(s)};
 const j=d.join,r=d.stress,events=piano(s);
 for(const n of s.notes){
  const at=n.atMs,len=n.durationMs,gain=r.note===n.id?STRESS_MARK:STRESS_BASE;
  const make=(id,atMs,durationMs,segments)=>({id,noteId:n.id,voice:'vowel',midi:n.midi,atMs,durationMs,gain,segments});
  const active=n.id===j.note&&j.first!==null;
  const split=active&&j.second!==null&&typeof j.splitMs==='number'&&j.splitMs<len&&j.splitMs>0;
  if(split&&j.mode==='continuous'){
   events.push(make(n.id,at,len,[segment(s,j.first,at,j.splitMs),segment(s,j.second,at+j.splitMs,len-j.splitMs)]));
  }else if(split&&j.mode==='reattack'){
   events.push(make(n.id,at,j.splitMs,[segment(s,j.first,at,j.splitMs)]),
    make(n.id+'-reply',at+j.splitMs,len-j.splitMs,[segment(s,j.second,at+j.splitMs,len-j.splitMs)]));
  }else events.push(make(n.id,at,len,[segment(s,active?j.first:n.token,at,len)]));
 }
 const affected=events.filter(e=>e.noteId===j.note),times=affected.flatMap(e=>e.segments);
 const n=note(s,j.note),later=n&&s.notes[s.notes.indexOf(n)+1];
 const join={...j,switchAtMs:times.length===2?times[1].atMs:null,attackCount:affected.length,
  nextAtMs:later?.atMs??null};
 return {id:s.id,scope,kind:'synthetic',complete:written(d),durationMs:s.durationMs,stress:{...r},join,
  events:events.sort((a,b)=>a.atMs-b.atMs)};
}
export function auditionPlan(id,draft,scope='draft'){
 const s=FIND(id);
 if(!s||!['draft','fixed'].includes(scope))return null;
 const d=read(s,draft),current=stampFor(draft,d),plan=deep(realize(s,d,scope));
 if(scope==='draft'&&plan.complete)playable.set(plan,{id,scope:'draft',stamp:current.stamp});
 return plan;
}
export function recordingPlan(id,draft){
 if(id!=='guide')return null;
 const current=stampFor(draft,read(CASES.guide,draft));
 const plan=deep({id,scope:'recording',kind:'recording',durationMs:REFERENCE.nominalDurationMs,recording:referenceMetadata()});
 playable.set(plan,{id,scope:'recording',stamp:current.session});
 return plan;
}
export function recordAudition(plan,completed){
 const src=playable.get(plan);
 if(completed!==true||!src)return null;
 const proof=Object.freeze({});receipts.set(proof,src);return proof;
}
export function grade(id,draft,proof,recordingProof){
 const s=FIND(id);
 if(!s)return null;
 const d=read(s,draft),e=s.answers,current=stampFor(draft,d),r=realize(s,d,'draft'),g=receipts.get(proof);
 const lexicalPass=d.stress.syllable===e.syllable,anchorPass=d.stress.note===e.stressNote;
 const slotPass=d.join.note===e.joinNote,pairPass=d.join.first===e.first&&d.join.second===e.second;
 const actual=r.events.filter(x=>x.noteId===d.join.note),segments=actual.flatMap(x=>x.segments);
 const splitPass=segments.length===2&&segments.every(v=>v.durationMs>=s.minVowelMs);
 const continuityPass=actual.length===1&&segments.length===2&&segments[0].atMs+segments[0].durationMs===segments[1].atMs;
 const anchor=note(s,e.next),played=r.events.find(x=>x.noteId===e.next);
 const nextPass=played?.atMs===anchor.atMs&&played?.midi===anchor.midi;
 const heard=!!g&&g.id===s.id&&g.scope==='draft'&&g.stamp===current.stamp,done=written(d);
 const rehearsalPass=done&&lexicalPass&&anchorPass&&slotPass&&pairPass&&splitPass&&continuityPass&&nextPass&&heard;
 const referenceRequired=id==='guide',q=receipts.get(recordingProof);
 const referenceContourPass=referenceRequired&&d.referenceContour==='same-relative-contour';
 const referenceScopePass=referenceRequired&&d.referenceScope==='not-vowel-boundaries';
 const referenceHeard=referenceRequired&&q?.id===id&&q.scope==='recording'&&q.stamp===current.session;
 const referenceComplete=!referenceRequired||(d.referenceContour!==null&&d.referenceScope!==null);
 const referencePass=!referenceRequired||referenceContourPass&&referenceScopePass&&referenceHeard;
 return {id:s.id,complete:done&&referenceComplete,pass:rehearsalPass&&referencePass,
  lexicalPass,anchorPass,slotPass,pairPass,splitPass,continuityPass,nextPass,heard,rehearsalComplete:done,rehearsalPass,
  referenceRequired,referenceComplete,referenceContourPass,referenceScopePass,referenceHeard,referencePass,
  attackCount:r.join.attackCount,switchAtMs:r.join.switchAtMs,nextAtMs:anchor.atMs};
}
