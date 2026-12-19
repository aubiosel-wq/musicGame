// Original local sonifications of typed archive benches; no historical audio or
// melody, image, 78 rpm source ingested, nor a real performer assessment.
const NDL='https://ndlsearch.ndl.go.jp/books/';
const EXHIBIT='https://www.ndl.go.jp/kaleido/entry/24/1.html';
const MIYAGI='https://miyagikai.gr.jp/about/';
const ARTS='https://www2.ntj.jac.go.jp/dglib/contents/learn/edc29/kiku/genre/sankyoku/soukyoku/index.html';
const BOARDS=[{id:'a',label:'A 展台',title:'A 展台'},{id:'b',label:'B 展台',title:'B 展台'}];
const toOptions=list=>list.map(([id,label])=>({id,label}));
const PEOPLE=toOptions([
 ['miyagi','宫城道雄'],['yoshida','吉田晴风'],['chemet','Renée Chemet（ルネ・シュメー）'],
 ['wakahara','若原孤山'],['yatsuhashi','八桥检校'],['none','该目录项不列此角色'],
]);
const OPT={
 zone:toOptions([['record','唱片目录展台'],['score','印刷版本展台']]),
 workCredit:toOptions([['miyagi-composer','宫城道雄〔作曲〕'],['yatsuhashi-tune','八桥检校〔調〕'],
  ['yatsuhashi-catalogue-composer','八桥检校〔作曲：唱片目录著录〕'],['chemet-composer','Renée Chemet〔作品作曲〕']]),
 kotoCredit:PEOPLE,partnerCredit:PEOPLE,editorCredit:PEOPLE,
 instrument:toOptions([['none','本展台不安置第二件演奏乐器'],['shakuhachi','尺八'],['violin','小提琴']]),
 publication:toOptions([['1930-12','1930 年 12 月'],['1932','1932 年'],['1913','大正 2 年（1913）'],
  ['19--','[19--] · 出版确年未载'],['1929','1929 年'],['2009','2009 年（数字制作）']]),
 coverage:toOptions([['side-one','只引用目录项「一」，不是整部作品'],['side-two','只引用目录项「二」，不是整部作品'],
  ['one-edition','只引用这份印刷出版项'],['one-disc','只引用这份唱片目录项'],['whole-work','已复原整部作品的演出／时长']]),
};
const CLAIM={
 workDate:toOptions([['1929','作品 1929 年作曲'],['unknown','作品确切起源日期不详'],['1930-12','作品在 1930 年 12 月作曲'],
  ['1932','作品在 1932 年作曲'],['1913','作品在 1913 年首创'],['2009','作品在 2009 年首创']]),
 origin:toOptions([['credited-composer','作品作曲归宫城道雄；编曲不是另一作曲者'],
  ['attributed-unresolved','保留八桥传统归属，但精确起源不详'],['proved-first-author','目录已证明无前身、且确定为第一作者'],
  ['debunked-attribution','存在前身就足以否定任何传统归属']]),
 session:toOptions([['not-established','仅据所选目录，不能确定演奏录音现场日期'],
  ['publication-is-session','首发／出版字段就是录音现场日期'],['digital-is-session','数字制作日期就是录音现场日期']]),
 scope:toOptions([['catalogued-items-only','仅重建所选书目与角色；不合成原录音、全曲或跨流派结论'],
  ['all-traditions','凭这组唱片概括不同流派传承'],['full-work','凭一面或一个书目确定全曲和完整演奏']]),
};
const CLAIM_KEYS=Object.keys(CLAIM),ROLE_KEYS=['workCredit','kotoCredit','partnerCredit','editorCredit','instrument'];
const FIELDS=['item','zone',...ROLE_KEYS,'publication','coverage'];
const ITEMS={
 guide:[
  {id:'g-1319027',archiveId:'1319027',pid:'1319027',bibId:null,accession:'13106',
   href:NDL+'R100000039-I1319027',title:'春の海（一）',zone:'record',carrier:'Victor 13106 · 一',
   publication:'1930-12',publisher:'ビクター',digitizedAt:'2009-02-28',sessionDate:null,coverage:'side-one',
   workCredit:'miyagi-composer',kotoCredit:'miyagi',partnerCredit:'yoshida',editorCredit:'none',instrument:'shakuhachi',
   detail:'国立国会图书馆 PID 1319027。宫城道雄作曲且奏箏；吉田晴风奏尺八。出版字段不等于演奏现场日期。'},
  {id:'g-1333952',archiveId:'1333952',pid:'1333952',bibId:null,accession:'13220',
   href:NDL+'R100000039-I1333952',title:'春の海（二）',zone:'record',carrier:'Victor 13220 · 二',
   publication:'1932',publisher:'ビクター',digitizedAt:'2009-02-28',sessionDate:null,coverage:'side-two',
   workCredit:'miyagi-composer',kotoCredit:'miyagi',partnerCredit:'chemet',editorCredit:'chemet',instrument:'violin',
   detail:'国立国会图书馆 PID 1333952。宫城道雄作曲、奏箏；Renée Chemet 编曲、奏小提琴。与 13106 不拼成一份唱片。'},
 ],
 transfer:[
  {id:'t-000000543481',archiveId:'000000543481',pid:'922199',bibId:'000000543481',accession:'特115-916',
   href:NDL+'R100000002-I000000543481',title:'六段調 : 筝曲',zone:'score',carrier:'大正 2 年印刷本 · 特115-916',
   publication:'1913',publisher:'管弦界雑誌社',digitizedAt:'2009-03-31',sessionDate:null,coverage:'one-edition',
   workCredit:'yatsuhashi-tune',kotoCredit:'none',partnerCredit:'none',editorCredit:'wakahara',instrument:'none',
   detail:'书目 000000543481／PID 922199。大正 2 年出版；八橋検校「調」、若原孤山「訳」是该项原署名，不推出演奏者或额外改订。'},
  {id:'t-024395963',archiveId:'024395963',pid:null,bibId:'024395963',accession:'NK-3007',
   href:NDL+'R100000002-I024395963',title:'六段 筝曲',zone:'record',carrier:'VICTOR NK-3007 · 78 rpm',
   publication:'19--',publisher:'VICTOR',digitizedAt:null,sessionDate:null,coverage:'one-disc',
   workCredit:'yatsuhashi-catalogue-composer',kotoCredit:'miyagi',partnerCredit:'none',editorCredit:'none',instrument:'none',
   detail:'书目 024395963；出版字段为 [19--]，并未给确年。目录著录八橋檢校「作曲」、宫城道雄「演奏」。不等于确认作品第一作者。'},
 ],
};
const CASES={
 guide:{id:'guide',title:'同一作品的两份唱片目录',work:'春の海（Haru no Umi）',durationMs:1500,items:ITEMS.guide,
  result:{workDate:'1929',origin:'credited-composer',session:'not-established',scope:'catalogued-items-only'}},
 transfer:{id:'transfer',title:'区分印刷版本与唱片记载',work:'六段／六段調（Rokudan no Shirabe）',durationMs:1960,items:ITEMS.transfer,
  result:{workDate:'unknown',origin:'attributed-unresolved',session:'not-established',scope:'catalogued-items-only'}},
};
const LOWER=[[48,0,240],[55,320,200],[52,640,250],[57,960,210]];
const UPPER=[[72,160,260],[74,480,250],[69,800,260],[71,1120,220]];
const SECTIONS=[55,60,58,65,62,67].map((midi,i)=>[midi,i*320,142]);
const CONTEXTS=[
 {id:'ndl',title:'国立国会图书馆专题：箏のしらべ',href:EXHIBIT},
 {id:'miyagi',title:'宫城道雄官方网站：作品与生涯',href:MIYAGI},
 {id:'arts',title:'日本艺术文化振兴会：箏曲与段物',href:ARTS},
];
const find=id=>id==='guide'||id==='transfer'?CASES[id]:null;
const legal=(items,id)=>items.some(a=>a.id===id);
const findItem=(s,id)=>s.items.find(x=>x.id===id);
const copyOptions=o=>Object.fromEntries(Object.entries(o).map(([k,a])=>[k,a.map(x=>({...x}))]));
const deep=o=>{
 if(o&&typeof o==='object'&&!Object.isFrozen(o)){for(const a of Object.values(o))deep(a);Object.freeze(o);}
 return o;
};
export function getStudy(id){
 const s=find(id);
 return s?{id:s.id,title:s.title,work:s.work,durationMs:s.durationMs,boards:BOARDS.map(x=>({...x})),
  items:s.items.map(i=>({...i,label:i.title+' · '+i.archiveId})),
  choices:{...copyOptions(OPT),item:s.items.map(i=>({id:i.id,label:i.title+' · '+i.archiveId}))},
  claims:copyOptions(CLAIM),contexts:CONTEXTS.map(c=>({...c})),syntheticOnly:true,historicalMatchAssessed:false}:null;
}

const traceBook=new WeakMap(),plans=new WeakMap(),receiptBook=new WeakMap();
const empty=(keys)=>Object.fromEntries(keys.map(k=>[k,null]));
function blank(s){
 return {study:s.id,boards:BOARDS.map(b=>({id:b.id,...empty(FIELDS)})),claim:empty(CLAIM_KEYS)};
}
function fieldOK(s,k,v){return k==='item'?!!findItem(s,v):Object.hasOwn(OPT,k)&&legal(OPT[k],v);}
function read(s,draft){
 const d=blank(s);
 if(draft?.study!==s.id)return d;
 if(Array.isArray(draft.boards)&&draft.boards.length===BOARDS.length)d.boards=d.boards.map((before,i)=>{
  const raw=draft.boards[i];
  if(raw?.id!==before.id)return before;
  for(const k of FIELDS)if(fieldOK(s,k,raw[k]))before[k]=raw[k];
  return before;
 });
 for(const k of CLAIM_KEYS)if(legal(CLAIM[k],draft.claim?.[k]))d.claim[k]=draft.claim[k];
 return d;
}
function snapshot(d,old){
 return {study:d.study,boards:Object.fromEntries(d.boards.map(b=>{
  const signature=JSON.stringify(FIELDS.map(k=>b[k])),before=old?.study===d.study?old.boards[b.id]:null;
  return [b.id,{signature,stamp:signature===before?.signature?before.stamp:{}}];
 }))};
}
function revisions(raw,d){
 if(!raw||typeof raw!=='object'||raw.study!==d.study)return snapshot(d);
 const next=snapshot(d,traceBook.get(raw));
 traceBook.set(raw,next);
 return next;
}
export function emptyDraft(id){
 const s=find(id);
 if(!s)return null;
 const d=blank(s);traceBook.set(d,snapshot(d));return d;
}
export function update(id,draft,action){
 const s=find(id);
 if(!s)return null;
 const d=read(s,draft),before=revisions(draft,d),{board,kind,value}=action??{},row=d.boards.find(r=>r.id===board);
 if(row&&FIELDS.includes(kind)&&(value===null||fieldOK(s,kind,value)))row[kind]=value;
 else if(board==null&&Object.hasOwn(CLAIM,kind)&&(value===null||legal(CLAIM[kind],value)))d.claim[kind]=value;
 traceBook.set(d,snapshot(d,before));return d;
}
const hasPerson=id=>id!==null&&id!=='none';
const complete=row=>FIELDS.every(k=>row[k]!==null);
function synth(s,row){
 const emit=(seq,label,voice,actor,sections=false)=>seq.map(([midi,atMs,durationMs],i)=>({
  id:label+'-'+(i+1),voice,part:label,actor,midi,atMs,durationMs,section:sections?i+1:null,
 }));
 if(s.id==='transfer'){
  if(row.zone==='score'&&hasPerson(row.editorCredit))return emit(SECTIONS,'section','score',null,true);
  if(row.zone==='record'&&hasPerson(row.kotoCredit))return emit(SECTIONS,'section','koto',row.kotoCredit,true);
  return [];
 }
 if(row.zone==='score'&&hasPerson(row.editorCredit))return emit(LOWER,'lower','score',null);
 if(row.zone!=='record')return [];
 const lower=hasPerson(row.kotoCredit)?emit(LOWER,'lower','koto',row.kotoCredit):[];
 const upper=hasPerson(row.partnerCredit)&&(row.instrument==='shakuhachi'||row.instrument==='violin')
  ?emit(UPPER,'upper',row.instrument,row.partnerCredit):[];
 return [...lower,...upper].sort((a,b)=>a.atMs-b.atMs);
}
export function auditionPlan(id,draft,board='a'){
 const s=find(id);
 if(!s||!legal(BOARDS,board))return null;
 const d=read(s,draft),source=revisions(draft,d),row=d.boards.find(b=>b.id===board),item=findItem(s,row.item);
 const exhibit={...row,archiveId:item?.archiveId??null,title:item?.title??null};
 const plan=deep({id,board,kind:'synthetic',complete:complete(row),durationMs:s.durationMs,exhibit,events:synth(s,row)});
 if(plan.complete&&plan.events.length)plans.set(plan,{id,board,stamp:source.boards[board].stamp});
 return plan;
}
export function recordAudition(plan,completed){
 const signed=plans.get(plan);
 if(completed!==true||!signed)return null;
 const proof=Object.freeze({});receiptBook.set(proof,signed);return proof;
}
function recognized(proof,id,board,stamp){
 const got=receiptBook.get(proof);
 return !!got&&got.id===id&&got.board===board&&got.stamp===stamp;
}
function evidence(s,row,proof,source){
 const chosen=findItem(s,row.item);
 // The modeled credits and independent artifact identity can disagree even if
 // both sound exactly like an accepted role surface. Publication and coverage
 // get their own checks rather than using appearance or down-stream sound.
 const roleItem=s.items.find(i=>ROLE_KEYS.every(key=>row[key]===i[key]));
 const record=roleItem??chosen;
 const itemPass=!!roleItem&&chosen?.id===roleItem.id,rolesPass=!!roleItem;
 const zonePass=!!record&&row.zone===record.zone,publicationPass=!!record&&row.publication===record.publication;
 const coveragePass=!!record&&row.coverage===record.coverage;
 const heard=recognized(proof,s.id,row.id,source.boards[row.id].stamp),done=complete(row);
 return {id:row.id,item:row.item,complete:done,itemPass,rolesPass,zonePass,publicationPass,coveragePass,heard,
  pass:done&&itemPass&&rolesPass&&zonePass&&publicationPass&&coveragePass&&heard};
}
export function grade(id,draft,proofs={}){
 const s=find(id);
 if(!s)return null;
 const d=read(s,draft),source=revisions(draft,d);
 const boards=d.boards.map(b=>evidence(s,b,proofs?.[b.id],source));
 const claims=Object.fromEntries(CLAIM_KEYS.map(k=>[k,d.claim[k]===s.result[k]]));
 const claimPass=Object.values(claims).every(Boolean),heardPass=boards.every(b=>b.heard);
 const pairPass=s.items.every(i=>d.boards.some(b=>b.item===i.id));
 const done=boards.every(b=>b.complete)&&CLAIM_KEYS.every(k=>d.claim[k]!==null);
 return {id,complete:done,pass:done&&boards.every(b=>b.pass)&&pairPass&&claimPass,
  boards,pairPass,claims,claimPass,heardPass};
}
