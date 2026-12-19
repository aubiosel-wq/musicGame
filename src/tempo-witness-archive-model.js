// Original record cards and arithmetic pulse exercises. No archived page image,
// original Beethoven notes, historical sound inference, or computed composer intent.
const BOOK='https://resolver.staatsbibliothek-berlin.de/SBB0002379800000000';
const MAINZ='https://bibliothek.mainz.de/en/wissenschaftliche-stadtbibliothek/veranstaltungenausstellungen/beethovenbriefe-virtuelle-ausstellung';
const CAECILIA='https://nbn-resolving.org/urn:nbn:de:bvb:12-bsb10598359-1';
const PAPER='https://ora.ox.ac.uk/objects/uuid%3Ad3f8c956-be7c-4064-bde9-9cdb387fb0a8';
const PAPER_FILE=PAPER+'/files/sp8418p07c';
const COMMONS='https://commons.wikimedia.org/wiki/File%3APMLP01607-Symphony_No.9%2C_Op.125_%28Beethoven%2C_Ludwig_van%29%2C_IV_Presto.ogg';
const H='dotted-half',Q='dotted-quarter';
const MOVEMENT='presto',MARCH='alla-marcia';
const SLOTS=['a','b'],NUMBERS=[66,84,96];
const UNITS=[{id:Q,label:'附点四分音符',eighths:3},{id:H,label:'附点二分音符',eighths:6}];
const ROLES=[
 {id:'written',label:'本段文献：数字与音符单位都写明'},
 {id:'missing',label:'本段文献：数字在，单位缺'},
 {id:'proposal',label:'后来解释／假说'},
 {id:'recording',label:'本段的后来演奏录音'},
 {id:'other-section',label:'不是本段的材料'},
];
const CLAIMS={
 observation:[{id:'different-number',label:'同一音符单位，数字不相同'},
  {id:'different-unit',label:'同一数字，试算的音符单位不同'},{id:'same-tempo',label:'比较结果相同'}],
 scope:[{id:'documented-not-intent',label:'报告文献和解释的分别，保留意图的不确定性'},
  {id:'composer-intent',label:'据此确定作曲家的唯一意图'},{id:'majority-vote',label:'用材料数量确定真值'}],
 recording:[{id:'this-performance-only',label:'只说明这一份演奏录音所包含的片段'},
  {id:'not-this-passage',label:'该录音截取的是另一段，不能引用到本段'},
  {id:'recording-proves-history',label:'以录音确定历史演法或手稿'}],
 limit:[{id:'dependency-unknown',label:'传写依赖和差异原因尚不能确证'},
  {id:'blank-unit-unresolved',label:'空白单位仍未知，不能从另一个来源补写为原文'},
  {id:'newer-is-true',label:'较晚材料自动否定较早材料'},{id:'absence-is-disproof',label:'缺失单位足以否定此速度'}],
};
const CLAIM_KEYS=Object.keys(CLAIMS);
const RECORDING={
 id:'papalin-presto-opening',src:'/assets/tempo-witness-papalin-presto.mp3',
 title:'Papalin：第九交响曲末乐章 Presto 开头（2011 年上传）',
 credit:'作曲：Ludwig van Beethoven；演奏版本：Papalin，竖笛合奏与合唱编配（2011 年上传）',
 sourceHref:COMMONS,license:'CC BY-SA 3.0',licenseHref:'https://creativecommons.org/licenses/by-sa/3.0/',
 trimStartMs:700,trimEndMs:9260,contentDurationMs:8560,containerDurationMs:8594,
 changes:'从 Commons Ogg 截取并转码 MP3，未作速度或音高处理。',
 passage:MOVEMENT,sampleRate:44100,channels:2,
};
function card(id,role,passage,title,date,detail,href,bpm=null,unit=null,referenceHref=null){
 return {id,role,passage,title,date,detail,href,bpm,unit,referenceHref};
}
const CASES={
 guide:{
  id:'guide',title:'末乐章开头 · Presto（惊怖号角）',meter:'3/4',passage:MOVEMENT,
  cards:[
   card('g-book','written',MOVEMENT,'柏林《谈话簿》122','1826-09-27','Karl 手迹；fols. 11v–12r，开头 Presto 的速度清单。',BOOK,66,H,PAPER_FILE+'#page=3'),
   card('g-letter','written',MOVEMENT,'致 B. Schott’s Sons 信（美因茨）','1826-10-13','Hs III 71, no. 23。Karl 执笔、贝多芬签名；同一早期数字也见于献呈本。',MAINZ,66,H,PAPER_FILE+'#page=3'),
   card('g-caecilia','written',MOVEMENT,'Schott《Caecilia》VI/22，第 158 页','1827','公开发表的速度清单，与早期文献的数字不一致。',CAECILIA,96,H,PAPER_FILE+'#page=4'),
   card('g-baensch','proposal',MOVEMENT,'Otto Baensch：排字错误假说','1925','Baensch 解释印行的 96 可能由 66 误排，支持早期数字；这不是已证原因。',PAPER_FILE+'#page=12',66,H),
   card('g-noorduin','proposal',MOVEMENT,'Marten Noorduin：重审 96','2021','以其他 Presto 及当时资料作比较，认为 96 可合理尝试，并不证实更改过程或唯一意图。',PAPER_FILE+'#page=12',96,H),
   card('g-papalin','recording',MOVEMENT,'Papalin：后来的竖笛／人声录音','2011 年上传','当前只有 Presto 开头的较短片段；不转录其节拍器数字，不代表 1820 年代演奏。',COMMONS),
   card('g-march','other-section',MARCH,'Schott 清单：另一个段落的 84','1827','Alla Marcia 的同一作品、另一段；不能拿来判定开头 Presto。',CAECILIA,84,Q,PAPER_FILE+'#page=4'),
  ],
  witnessGroups:[['g-book','g-letter'],['g-caecilia']],
  marks:[[66,H],[96,H]],
  result:{observation:'different-number',scope:'documented-not-intent',recording:'this-performance-only',limit:'dependency-unknown'},
  recording:RECORDING,
 },
 transfer:{
  id:'transfer',title:'末乐章较后处 · Alla Marcia（土耳其进行曲）',meter:'6/8',passage:MARCH,
  cards:[
   card('t-book','missing',MARCH,'柏林《谈话簿》122','1826-09-27','同一谈话簿的进行曲条目；有数字 84，但该条没有填音符单位。',BOOK,84,null,PAPER_FILE+'#page=4'),
   card('t-letter','written',MARCH,'致 B. Schott’s Sons 信（美因茨）','1826-10-13','Hs III 71, no. 23。信中此条的单位已经写出；不是谈话簿缺失单位的直接证据。',MAINZ,84,Q,PAPER_FILE+'#page=3'),
   card('t-caecilia','written',MARCH,'Schott《Caecilia》VI/22，第 158 页','1827','印行版进行曲的清楚标记，并非另一音符单位的原文。',CAECILIA,84,Q,PAPER_FILE+'#page=4'),
   card('t-noorduin','proposal',MARCH,'Hermann Beck 的读法，Noorduin 转述并比较','20 世纪／2021','基于进行曲和相关主题对比，尝试附点二分音符 84；承担解释角色，不是抄录。',PAPER_FILE+'#page=4',84,H),
   card('t-papalin','other-section',MOVEMENT,'Papalin：Presto 开头截段','2011 年上传','同一末乐章中的另一段；本室截段未播放到 Alla Marcia。',COMMONS),
   card('t-presto','other-section',MOVEMENT,'早期信中的 Presto 标记','1826-10-13','此条说的是开头，而非进行曲，即便属于同一乐章。',MAINZ,66,H,PAPER_FILE+'#page=3'),
  ],
  witnessGroups:[['t-letter','t-caecilia'],['t-noorduin']],
  marks:[[84,Q],[84,H]],
  result:{observation:'different-unit',scope:'documented-not-intent',recording:'not-this-passage',limit:'blank-unit-unresolved'},
  recording:null,
 },
};
const PHRASE=[60,67,64,62,65,69].map((midi,i)=>({midi,durationEighths:[.72,.56,.70,.64,.53,.78][i]}));
const deep=v=>{
 if(v&&typeof v==='object'&&!Object.isFrozen(v)){for(const item of Object.values(v))deep(item);Object.freeze(v);}
 return v;
};
const find=id=>id==='guide'||id==='transfer'?CASES[id]:null;
const forId=(s,id)=>s.cards.find(c=>c.id===id);
const unitFor=id=>UNITS.find(u=>u.id===id);
const legal=(items,id)=>items.some(e=>e.id===id);
const byOptions=keys=>Object.fromEntries(keys.map(k=>[k,CLAIMS[k].map(v=>({...v}))]));
export function getStudy(id){
 const s=find(id);
 return s?{id:s.id,title:s.title,meter:s.meter,passage:s.passage,
  cards:s.cards.map(({role,...c})=>({...c})),roles:ROLES.map(x=>({...x})),units:UNITS.map(x=>({...x})),
  numbers:[...NUMBERS],claims:byOptions(CLAIM_KEYS),recording:s.recording?{...s.recording}:null,
  pattern:PHRASE.map(x=>({...x})),patternBars:2,syntheticScore:'original-arithmetic-pattern'}:null;
}
const blankClaim=()=>Object.fromEntries(CLAIM_KEYS.map(k=>[k,null]));
const blankReading=id=>({id,source:null,bpm:null,unit:null});
const traces=new WeakMap(),auditable=new WeakMap(),receipts=new WeakMap();

function blank(s){
 return {study:s.id,cards:s.cards.map(c=>({id:c.id,role:null})),readings:SLOTS.map(blankReading),claim:blankClaim()};
}
function read(s,draft){
 const d=blank(s);
 if(draft?.study!==s.id)return d;
 if(Array.isArray(draft.cards)&&draft.cards.length===s.cards.length)d.cards=d.cards.map((blankCard,i)=>{
  const raw=draft.cards[i];
  return raw?.id===blankCard.id&&legal(ROLES,raw.role)?{id:raw.id,role:raw.role}:blankCard;
 });
 if(Array.isArray(draft.readings)&&draft.readings.length===SLOTS.length)d.readings=d.readings.map((expected,i)=>{
  const raw=draft.readings[i];
  return raw?.id===expected.id?{id:expected.id,source:forId(s,raw.source)?.id??null,
   bpm:NUMBERS.includes(raw.bpm)?raw.bpm:null,unit:unitFor(raw.unit)?.id??null}:expected;
 });
 for(const key of CLAIM_KEYS)if(legal(CLAIMS[key],draft.claim?.[key]))d.claim[key]=draft.claim[key];
 return d;
}
function trace(d,prior){
 return {id:d.study,session:prior?.id===d.study?prior.session:{},readings:Object.fromEntries(d.readings.map(reading=>{
  const key=JSON.stringify([reading.source,reading.bpm,reading.unit]),old=prior?.id===d.study?prior.readings[reading.id]:null;
  return [reading.id,{key,stamp:key===old?.key?old.stamp:{}}];
 }))};
}
function current(draft,d){
 if(!draft||typeof draft!=='object'||draft.study!==d.study)return trace(d);
 const v=trace(d,traces.get(draft));traces.set(draft,v);return v;
}
export function emptyDraft(id){
 const s=find(id);
 if(!s)return null;
 const d=blank(s);traces.set(d,trace(d));return d;
}
export function update(id,draft,action){
 const s=find(id);
 if(!s)return null;
 const d=read(s,draft),before=current(draft,d),{kind,card,slot,value}=action??{};
 const row=d.readings.find(r=>r.id===slot);
 if(kind==='card'&&(value===null||legal(ROLES,value))){
  const widget=d.cards.find(c=>c.id===card);
  if(widget)widget.role=value;
 }else if(row&&kind==='source'&&(value===null||forId(s,value)))row.source=value;
 else if(row&&kind==='bpm'&&(value===null||NUMBERS.includes(value)))row.bpm=value;
 else if(row&&kind==='unit'&&(value===null||unitFor(value)))row.unit=value;
 else if(Object.hasOwn(CLAIMS,kind)&&(value===null||legal(CLAIMS[kind],value)))d.claim[kind]=value;
 traces.set(d,trace(d,before));return d;
}

function compile(s,reading){
 const {source,bpm,unit}=reading,u=unitFor(unit);
 if(!source||!bpm||!u)return null;
 const unitMs=60000/bpm,eighthMs=unitMs/u.eighths,totalEighths=12,barMs=6*eighthMs;
 const events=[];
 const push=(id,voice,midi,atEighth,durationEighths,durationMs=durationEighths*eighthMs)=>
  events.push({id,voice,midi,atEighth,durationEighths,atMs:atEighth*eighthMs,durationMs});
 for(let i=0;i<totalEighths;i++){
  const p=PHRASE[i%6];push('phrase-'+i,'phrase',p.midi,i,p.durationEighths);
  if(i%u.eighths===0){
   const ms=Math.min(36,eighthMs*.32);push('pulse-'+i,'pulse',84,i,ms/eighthMs,ms);
  }
 }
 return {id:s.id,slot:reading.id,kind:'synthetic',source,bpm,unit,unitEighths:u.eighths,unitMs,eighthMs,barMs,totalEighths,
  durationMs:totalEighths*eighthMs+100,events};
}
export function auditionPlan(id,draft,slot='a'){
 const s=find(id);
 if(!s||!SLOTS.includes(slot))return null;
 const d=read(s,draft),source=current(draft,d),plan=compile(s,d.readings.find(r=>r.id===slot));
 if(!plan)return null;
 deep(plan);auditable.set(plan,{id,slot,stamp:source.readings[slot].stamp});return plan;
}
export function recordingPlan(id,draft){
 const s=find(id);
 if(!s?.recording)return null;
 const source=current(draft,read(s,draft));
 const plan=deep({id,kind:'recording',durationMs:s.recording.containerDurationMs,recording:{...s.recording}});
 auditable.set(plan,{id,slot:'recording',stamp:source.session});return plan;
}
export function recordAudition(plan,completed){
 const receipt=auditable.get(plan);
 if(completed!==true||!receipt)return null;
 const proof=Object.freeze({});receipts.set(proof,receipt);return proof;
}
function heard(proof,id,slot,stamp){
 const r=receipts.get(proof);
 return !!r&&r.id===id&&r.slot===slot&&r.stamp===stamp;
}
export function grade(id,draft,proofs={}){
 const s=find(id);
 if(!s)return null;
 const d=read(s,draft),source=current(draft,d);
 const cards=d.cards.map((a,i)=>({id:a.id,role:a.role,pass:a.role===s.cards[i].role}));
 const slots=d.readings.map(r=>{
  const i=s.marks.findIndex(([n,u])=>r.bpm===n&&r.unit===u);
  return {id:r.id,source:r.source,bpm:r.bpm,unit:r.unit,numericPass:i>=0,
   sourcePass:i>=0&&s.witnessGroups[i].includes(r.source),
   heard:heard(proofs?.[r.id],id,r.id,source.readings[r.id].stamp)};
 });
 const numericPass=slots.every(r=>r.numericPass)&&
  (s.marks[0][0]!==s.marks[1][0]?slots[0].bpm!==slots[1].bpm:slots[0].unit!==slots[1].unit);
 const sourcePass=slots.every(r=>r.sourcePass);
 const rolesPass=cards.every(c=>c.pass),observations=Object.fromEntries(CLAIM_KEYS.map(k=>[k,d.claim[k]===s.result[k]]));
 const claimPass=Object.values(observations).every(Boolean),heardPass=slots.every(r=>r.heard);
 const recordingRequired=!!s.recording,recordingHeard=recordingRequired&&heard(proofs?.recording,id,'recording',source.session);
 const recordingPass=!recordingRequired||recordingHeard;
 const complete=d.cards.every(c=>c.role!==null)&&d.readings.every(r=>r.source!==null&&r.bpm!==null&&r.unit!==null)&&
  CLAIM_KEYS.every(k=>d.claim[k]!==null);
 return {id,complete,pass:complete&&rolesPass&&numericPass&&sourcePass&&claimPass&&heardPass&&recordingPass,
  rolesPass,cards,slots,numericPass,sourcePass,claimPass,observations,heardPass,recordingRequired,recordingHeard,recordingPass};
}
