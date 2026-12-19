// Documentary references link to the originating institutions only. The two
// written exercise score pairs below are original, with no borrowed audio,
// historical melody, temperament, pattern, or simulated performer identity.
const freeze=x=>{
 if(x&&typeof x==='object'&&!Object.isFrozen(x)){
  Object.values(x).forEach(freeze);Object.freeze(x);
 }
 return x;
};
const options=entries=>entries.map(([id,label])=>({id,label}));
const source=(id,kind,label,href,detail)=>({id,kind,label,href,detail});
const SOURCES=freeze([
 source('r-wagaku','notation','Tanishi｜《六段の調》箏样谱',
  'https://wagaku.jonkara.com/en/samples/#rokudan','现代应用样谱以一个箏谱声部展示竖谱与正派读法；不是不同演出的证据。'),
 source('e-geidai-percussion','performance','艺大｜《平调 越殿乐》打乐示范',
  'https://koizumi.geidai.ac.jp/asia/jp/japan/knw07/002210.html','该原站示范只演鞨鼓、乐太鼓、钲鼓三种打乐。不是完整管弦编制。'),
 source('r-ndl-1925','performance','国会图书馆｜《六段（上）》发行盘 15545',
  'https://ndlsearch.ndl.go.jp/books/R100000039-I1313924','1925 年 5 月发行的上片面；著录为萩冈松韵、千布丰势。发行时间不是作品起源，馆目未逐一标其乐器。'),
 source('e-geidai-1922','notation','艺大｜《越天乐：平调》手稿 HK1/II E(d)',
  'https://jmapps.ne.jp/geidailib/det.html?data_id=7811','东京音乐学校邦乐调查挂 1922 年 12 月五线谱初稿；是具版本的谱本，不是今日演出或创作日期。'),
 source('e-wagaku','notation','Tanishi｜《越殿乐》三管样谱',
  'https://wagaku.jonkara.com/en/samples/#etenraku','现代应用样谱展示篳篥、龙笛、笙三份明治撰定谱式；该卡不认定所选模式，也不是全体管弦总谱。'),
 source('r-geidai-kinko-tozan','notation','艺大｜《六段の調》尺八唱谱对照',
  'https://koizumi.geidai.ac.jp/asia/jp/japan/shakuhachi/000379.html','同曲的琴古流与都山流尺八唱谱对照；不是对应箏指法，也不是演奏样片。'),
 source('e-geidai-sho','performance','艺大｜《平调 越殿乐》笙单项示范',
  'https://koizumi.geidai.ac.jp/asia/jp/japan/sho/002266.html','原站的第二段是《越殿乐》的笙单项示范，视频标题注明平调；第一段是另一作品《酒胡子》。不是可叠合的整团分轨。'),
 source('r-ndl-1949','performance','国会图书馆｜《六段（上）》发行盘 A488',
  'https://ndlsearch.ndl.go.jp/books/R100000039-I2913325','1949 年 2 月发行的上片面；著录久本玄智与星田一山（尺八）。不能把《六段》一概当作箏独奏。'),
]);
const EXTERNAL=freeze([
 {id:'senzoku-rokudan',label:'洗足｜《六段の調》演出与导读',
  href:'https://senzoku-online.jp/traditional/English/contents/01-koto.html',
  detail:'请在曲库中选《六段の調》。曲库讲解六段与余音，作品成立时间不详。'},
 {id:'geidai-kangen',label:'艺大｜管弦的风、弦、打乐岗位',
  href:'https://koizumi.geidai.ac.jp/asia/jp/japan/knw07/002209.html',
  detail:'列有乐箏、琵琶、三管和三种打乐；页首管弦曲目是《酒胡子》，不是《越殿乐》。'},
 {id:'jac-etenraku',label:'日本艺术文化振兴会｜《越殿乐》的结构',
  href:'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc22/en/appreciate/kangen/s1.html',
  detail:'有三种模式和不同重复编排；页面中的 2002 年东京乐所是另一场具名演出。'},
]);
const SEATS=freeze([
 {id:'left',label:'左侧席',x:-2.15,z:0.40,pan:-.56},
 {id:'right',label:'右侧席',x:2.15,z:.40,pan:.56},
]);
const SLOTS=freeze(options([
 ['rScore','六段｜谱本'],['rAudio','六段｜演出或唱片'],
 ['eScore','越殿乐｜谱本'],['eAudio','越殿乐｜演出或示范'],
]));
const PARTS=freeze(options([['line','移动声部'],['bed','持续音簇']]));
const SCOPES=freeze(options([
 ['a-full','原作 A｜拨弦组'],['b-full','原作 B｜整组'],['b-without-bed','原作 B｜撤走持续音簇'],
]));
const SCOPE_IDS=SCOPES.map(x=>x.id);
const scopeOptions=options([
 ['local-role-not-tradition','只比较本练习中实际发声的岗位，不推定真实曲目谱本、完整编制或流派。'],
 ['pluck-proves-work','两段出现同一种拨弦，足以辨认曲名与流派。'],
 ['link-proves-listening','打开原站链接便能证明已听完真实演出。'],
]);
function windowRows(list){return list.map(([id,startMs,endMs])=>({id,startMs,endMs,label:`${startMs}–${endMs} ms`}));}
const STUDIES=freeze({
 guide:{
  id:'guide',label:'导引｜余音转入叠层',durationMs:3800,
  brief:'先对照箏样谱、15545 上片面、三管样谱和笙示范。本练习在 A 已完全止音、B 仍持续有移动声部和音簇的时窗采证。',
  seatingBrief:'本练习把移动声部放在左侧席，持续音簇放右侧席；这是实验座位，不是传统固定座次。',
  sourceBrief:{rScore:'箏的现代样谱',rAudio:'15545 上片面',eScore:'三管现代样谱',eAudio:'笙单项视频'},
  targetSeats:{line:'left',bed:'right'},
  refs:{rScore:'r-wagaku',rAudio:'r-ndl-1925',eScore:'e-wagaku',eAudio:'e-geidai-sho'},
  windows:windowRows([['w1',250,410],['w2',1950,2070],['w3',1580,1660]]),
  claims:{
   date:options([['origin-1925','1925 年是《六段》的创作时间。'],['release-not-origin','1925 年是所列唱片的发行年，不能由此确定曲目起源。'],['same-session','发行月也是可确认的演奏录音月。']]),
   performance:options([['whole-kangen','是完整管弦的同场演出。'],['archival-stem','是另一场合奏中可以同步叠放的录音分轨。'],['only-sho','原站所选视频只演笙这一岗位，不能代替整团。']]),
   scope:scopeOptions,
  },
  claimAnswers:{date:'release-not-origin',performance:'only-sho',scope:'local-role-not-tradition'},
  pluck:[[64,180,520],[69,820,1170],[67,1580,1920],[65,2260,2680],[62,3100,3520]],
  line:[[69,420,940],[74,1060,1570],[72,1780,2400],[76,2590,3450]],
  bed:[[[64,71,76],300,1690],[[62,67,74],1720,3550]],
 },
 transfer:{
  id:'transfer',label:'换例｜相同拨弦下的岗位',durationMs:4200,
  brief:'换读两流派尺八唱谱、A488 上片面、平调五线谱初稿和三种打乐示范。找 A 与 B 同一拨弦都在响，而 B 另有移动声部与持续音簇完整重叠的时窗。',
  seatingBrief:'本次对调位置：移动声部在右侧席，持续音簇在左侧席。两段共用的拨弦不搬动。',
  sourceBrief:{rScore:'琴古流与都山流尺八唱谱',rAudio:'A488 上片面',eScore:'具名平调五线谱初稿',eAudio:'三种打乐示范'},
  targetSeats:{line:'right',bed:'left'},
  refs:{rScore:'r-geidai-kinko-tozan',rAudio:'r-ndl-1949',eScore:'e-geidai-1922',eAudio:'e-geidai-percussion'},
  windows:windowRows([['w1',2780,2870],['w2',1140,1250],['w3',2050,2190]]),
  claims:{
   date:options([['same-session','1922 年是这段原站打乐视频的录制时间。'],['origin-1922','1922 年是《越殿乐》的创作时间。'],['manuscript-not-origin','1922 年是所列五线谱初稿的著录日期，不能据此确定曲目起源。']]),
   performance:options([['three-percussion-only','原站示范所列三种打乐；不能据此断定作品没有管、弦。'],['same-as-sho','与笙示范是同一可同步叠放的分轨。'],['whole-kangen','是完整管弦；听不见的声部不属于作品。']]),
   scope:scopeOptions,
  },
  claimAnswers:{date:'manuscript-not-origin',performance:'three-percussion-only',scope:'local-role-not-tradition'},
  pluck:[[60,160,490],[65,920,1265],[63,1995,2260],[67,2695,3010],[62,3525,3835]],
  line:[[66,520,945],[74,1280,1640],[69,1950,2350],[72,2490,2910],[67,3290,3730]],
  bed:[[[57,64,74],460,1275],[[62,65,72],1410,2440],[[59,64,71],2920,3980]],
 },
});
const DRAFT_META=new WeakMap(),PLAN_META=new WeakMap(),PROOF_META=new WeakMap();
const lookup=(a,key)=>a.find(o=>o.id===key);
const own=(o,key)=>Object.hasOwn(o,key);
const descriptor=id=>typeof id==='string'&&own(STUDIES,id)?STUDIES[id]:null;
const slotIds=SLOTS.map(x=>x.id),partIds=PARTS.map(x=>x.id),claimIds=['date','performance','scope'];
const pairs=(keys,values=null)=>Object.fromEntries(keys.map(k=>[k,values?.[k]??null]));

export function getStudy(id){
 const c=descriptor(id);
 if(!c)return null;
 const {label,durationMs,brief,seatingBrief,sourceBrief,targetSeats,windows,claims}=c;
 return freeze({id,label,durationMs,brief,seatingBrief,sourceBrief,targetSeats,windows,claims,
  sources:SOURCES,sourceSlots:SLOTS,seats:SEATS,parts:PARTS,scopes:SCOPES,external:EXTERNAL});
}
function draft(id,fields,meta){
 const out=freeze({
  study:id,sources:pairs(slotIds,fields?.sources),seats:pairs(partIds,fields?.seats),
  witness:fields?.witness??null,claims:pairs(claimIds,fields?.claims),
 });
 DRAFT_META.set(out,meta??{epoch:{},seating:{}});
 return out;
}
const verified=(id,d)=>DRAFT_META.get(d)&&d.study===id?DRAFT_META.get(d):null;
export function emptyDraft(id){return descriptor(id)?draft(id):null;}
export function update(id,current,action){
 const c=descriptor(id),m=verified(id,current),{kind,slot,value}=action??{};
 if(!c||!m)return null;
 if(kind==='witness'&&(value===null||lookup(c.windows,value)))return current.witness===value?
  current:draft(id,{...current,witness:value},m);
 const table={
  source:{key:'sources',slots:slotIds,choices:()=>SOURCES},
  seat:{key:'seats',slots:partIds,choices:()=>SEATS},
  claim:{key:'claims',slots:claimIds,choices:k=>c.claims[k]},
 };
 if(!own(table,kind))return current;
 const {key,slots,choices}=table[kind];
 if(!slots.includes(slot)||!(value===null||lookup(choices(slot),value))||current[key][slot]===value)return current;
 return draft(id,{...current,[key]:{...current[key],[slot]:value}},kind==='seat'?{epoch:m.epoch,seating:{}}:m);
}
const sound=(id,stem,midi,atMs,endMs,gain,pan)=>({id,stem,midi,atMs,durationMs:endMs-atMs,gain,pan});
const played=(c,d,scope)=>{
 const events=c.pluck.map(([n,a,b],i)=>sound('p'+(i+1),'pluck',n,a,b,.132,0));
 if(scope==='a-full')return events;
 const pan=stem=>lookup(SEATS,d.seats[stem])?.pan??0;
 c.line.forEach(([n,a,b],i)=>events.push(sound('l'+(i+1),'line',n,a,b,.103,pan('line'))));
 if(scope==='b-full')c.bed.forEach(([chord,a,b],i)=>chord.forEach((n,j)=>
  events.push(sound('h'+(i+1)+'-'+(j+1),'bed',n,a,b,.037,pan('bed')))));
 return events.sort((a,b)=>a.atMs-b.atMs);
};
export function auditionPlan(id,d,scope='a-full'){
 const c=descriptor(id),m=verified(id,d);
 if(!c||!m||!SCOPE_IDS.includes(scope))return null;
 const plan=freeze({study:id,scope,durationMs:c.durationMs,events:played(c,d,scope)});
 PLAN_META.set(plan,{id,scope,epoch:m.epoch,seating:scope==='a-full'?null:m.seating});
 return plan;
}
// The controller calls this only after actual native completion. The pure
// receipt cannot observe playback, provider browsing or human listening.
export function recordAudition(plan,completed){
 const m=PLAN_META.get(plan);
 if(!m||completed!==true)return null;
 const proof=Object.freeze({});
 PROOF_META.set(proof,m);
 return proof;
}
function heard(id,m,scope,proof){
 const p=PROOF_META.get(proof);
 return !!p&&p.id===id&&p.scope===scope&&p.epoch===m.epoch
  &&p.seating===(scope==='a-full'?null:m.seating);
}
function witnessPass(c,d){
 const w=lookup(c.windows,d.witness);
 if(!w)return false;
 const {startMs:a,endMs:b}=w;
 const overlaps=e=>e.atMs<b&&e.atMs+e.durationMs>a;
 const holds=e=>e.atMs<=a&&e.atMs+e.durationMs>=b;
 const aFull=played(c,d,'a-full'),bFull=played(c,d,'b-full'),control=played(c,d,'b-without-bed');
 if(!bFull.some(e=>e.stem==='line'&&holds(e))||!bFull.some(e=>e.stem==='bed'&&holds(e))
  ||control.some(e=>e.stem==='bed'&&overlaps(e)))return false;
 if(c.id==='guide')return !aFull.some(overlaps);
 // Require the very same event, not merely a matched pitch class or activity.
 const aPluck=aFull.find(e=>e.stem==='pluck'&&holds(e));
 return !!aPluck&&[bFull,control].every(events=>events.some(e=>
  Object.keys(aPluck).every(k=>e[k]===aPluck[k])));
}
export function grade(id,d,proofs={}){
 const c=descriptor(id),m=verified(id,d);
 if(!c||!m)return null;
 const sourceChecks=Object.fromEntries(slotIds.map(k=>[k,c.refs[k]===d.sources[k]]));
 const seatChecks=Object.fromEntries(partIds.map(k=>[k,c.targetSeats[k]===d.seats[k]]));
 const sourcePass=Object.values(sourceChecks).every(Boolean),seatingPass=Object.values(seatChecks).every(Boolean);
 const datePass=d.claims.date===c.claimAnswers.date,performancePass=d.claims.performance===c.claimAnswers.performance,
  scopePass=d.claims.scope===c.claimAnswers.scope,witness=witnessPass(c,d);
 const auditions=Object.fromEntries(SCOPE_IDS.map(scope=>[scope,heard(id,m,scope,proofs?.[scope])]));
 const full=Object.values(auditions).every(Boolean);
 const complete=[d.sources,d.seats,d.claims].every(o=>Object.values(o).every(v=>v!==null))&&d.witness!==null;
 return freeze({study:id,complete,sourceChecks,sourcePass,seatChecks,seatingPass,witnessPass:witness,
  datePass,performancePass,scopePass,auditions,heard:full,authenticListeningVerified:false,
  pass:complete&&sourcePass&&seatingPass&&witness&&datePass&&performancePass&&scopePass&&full});
}
