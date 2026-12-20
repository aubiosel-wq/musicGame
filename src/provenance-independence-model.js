// Original fictional listening/observation claims, not findings about a real event.
const freeze=x=>{
 if(x&&typeof x==='object'&&!Object.isFrozen(x)){
  Object.values(x).forEach(freeze);Object.freeze(x);
 }
 return x;
};
const IDS=['a','b','edition','digest','opposed','gap'], FIRST='firsthand', GAP='unresolved';
const findings=freeze([
 {id:'settled',label:'已坐实，不再有分歧'},
 {id:'supported-but-disputed',label:'有独立支持，但仍有直接异议'},
 {id:'refuted',label:'已排除这一说法'}
]);
function make(id,title,claim,order,rows,editionParent){
 const records=order.map(key=>{
  const [title,publisher,excerpt,clue]=rows[key];
  return {id:key,title,publisher,excerpt,clue};
 });
 return {publicStudy:{id,title,claim,records,findings},
  links:{a:FIRST,b:FIRST,edition:editionParent,digest:'edition',opposed:FIRST,gap:GAP},
  stance:{a:'agrees',b:'agrees',edition:'agrees',digest:'agrees',opposed:'contradicts',gap:'agrees'}};
}
const CASES=freeze({
 guide:make('guide','导练 · 雾港首场的礼铃',
  '雾港合奏夜首场入奏前的静候段，舞台礼铃恰响了两次。',
  ['edition','a','gap','opposed','b','digest'],{
   a:['北台随手簿','雾港档案室','我在北台值守，静候段内听见舞台礼铃响了两次。',
    '署名为北台值守者。入奏后即签记，未阅别人记录，隔日才交档案室。'],
   b:['前排场记','雾港档案室','我在前排独自记下：首场静候时，同一礼铃先后响了两次。',
    '另一位场记当晚封存原页，未与北台人员或编辑交换记录。'],
   edition:['本埠演出通讯','潮汛通讯社','首场静候时，舞台礼铃响了两次。',
    '编注：铃声一段只据《北台随手簿》排印；编者不在场。'],
   digest:['港湾晚报剪页','港湾晚报社','首场响了两次舞台礼铃。',
    '页脚：由《本埠演出通讯》的铃声记录摘写，未另采资料。'],
   opposed:['舞台铃员值勤单','雾港舞台组','从静候开始到首场入奏，我亲手敲了这只铃一次；没有第二声。',
    '铃员此时一直守在同一只舞台礼铃旁，散场后才把自己的页交值班主管。'],
   gap:['无署名卡片','未载','“静候段，两响。”',
    '卡角缺失。未见作者、出处或借阅记录，无法判定是亲历还是抄写。']
  },'a'),
 transfer:make('transfer','迁移 · 栖桥夜排的提示声',
  '栖桥弦乐夜排第 3 遍入奏前，约定的那一声提示由中提琴奏出。',
  ['b','opposed','digest','a','edition','gap'],{
   a:['左席监听回条','栖桥资料处','第三遍的约定提示一响，我看见是中提琴席先下弓。',
    '左席监听员当场独自封条，未读讨论稿；之后才捐入资料处。'],
   b:['排练监听简记','栖桥资料处','第 3 遍入奏前，我听见并看见中提琴给了约定提示。',
    '右席听记员在现场独立写下，未见左席回条；隔天交同一资料处。'],
   edition:['排练纪要付印页','栖桥夜排编辑组','约定的第 3 遍提示音由中提琴奏出。',
    '页后校记：器乐提示段是《排练监听简记》的转写，不采别的听记。'],
   digest:['弦乐社例会摘要','溪岸弦乐社','第 3 遍前的提示来自中提琴。',
    '例会纪要标注：这句摘自《排练纪要付印页》，无人回访现场。'],
   opposed:['低弦员个人笔记','低弦排练组','第 3 遍前约定的提示是我用大提琴拉的，中提琴没奏那个提示。',
    '大提琴手独立记下自己演奏的这一声，笔记早于资料处收档。'],
   gap:['旧节目夹散页','未载','“三遍前，中提琴提示。”',
    '页码断开，无署名、出版号、借阅号或来件说明，不能找出形成过程。']
  },'b')
});
const lookup=id=>typeof id==='string'&&Object.hasOwn(CASES,id)?CASES[id]:null;
export const getStudy=id=>lookup(id)?.publicStudy??null;
const selections=['supportA','supportB','objection','gap','finding'], owned=new WeakSet();
function wrap(d){freeze(d);owned.add(d);return d;}
export function emptyDraft(id){
 return lookup(id)?wrap({caseId:id,links:Object.fromEntries(IDS.map(key=>[key,null])),
  supportA:null,supportB:null,objection:null,gap:null,finding:null}):null;
}
const same=(id,d)=>owned.has(d)&&d.caseId===id;
function shape(a,keys){
 if(!a||typeof a!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(a)))return false;
 const p=Object.getOwnPropertyDescriptors(a);
 return Reflect.ownKeys(p).length===keys.length&&keys.every(k=>Object.hasOwn(p,k)&&Object.hasOwn(p[k],'value'));
}
function follow(links,start){
 const path=[],seen=new Set();
 for(let id=start;;){
  if(!IDS.includes(id)||seen.has(id))return null;
  path.push(id);seen.add(id);
  const parent=links[id];
  if(parent===FIRST)return {state:FIRST,path,root:id};
  if(parent===GAP||parent===null)return {state:parent??'incomplete',path,root:null};
  id=parent;
 }
}
export function trace(id,d,record){
 return same(id,d)&&IDS.includes(record)?freeze(follow(d.links,record)):null;
}
export function update(id,d,action){
 if(!same(id,d)||!action||!Object.hasOwn(action,'type'))return null;
 const kind=Object.getOwnPropertyDescriptor(action,'type').value;
 if(kind==='link'){
  if(!shape(action,['type','record','value']))return null;
  const {record,value}=action;
  if(!IDS.includes(record)||value===record||(value!==null&&value!==FIRST&&value!==GAP&&!IDS.includes(value)))return null;
  if(d.links[record]===value)return d;
  const links={...d.links,[record]:value};
  return follow(links,record)?wrap({...d,links}):null;
 }
 if(!selections.includes(kind)||!shape(action,['type','value']))return null;
 const {value}=action;
 if(value!==null&&!(kind==='finding'?findings.some(x=>x.id===value):IDS.includes(value)))return null;
 const other=kind==='supportA'?'supportB':kind==='supportB'?'supportA':null;
 if(value!==null&&other&&d[other]===value)return null;
 return d[kind]===value?d:wrap({...d,[kind]:value});
}
export function grade(id,d){
 if(!same(id,d))return null;
 const c=lookup(id),complete=IDS.every(key=>d.links[key]!==null)&&selections.every(k=>d[k]!==null);
 const wrongLinks=IDS.filter(key=>d.links[key]!==null&&d.links[key]!==c.links[key]);
 const linksCorrect=wrongLinks.length===0&&IDS.every(k=>d.links[k]!==null);
 function agreeingRoot(key){
  if(c.stance[key]!=='agrees')return null;
  const root=follow(c.links,key)?.root;
  return root&&c.stance[root]==='agrees'?root:null;
 }
 const a=agreeingRoot(d.supportA),b=agreeingRoot(d.supportB);
 const supports=Boolean(a&&b&&a!==b);
 const objection=c.stance[d.objection]==='contradicts'&&c.links[d.objection]===FIRST;
 const gap=d.gap!==null&&c.links[d.gap]===GAP;
 const finding=d.finding==='supported-but-disputed';
 return freeze({complete,linksCorrect,wrongLinks,supports,objection,gap,finding,
  passed:complete&&linksCorrect&&supports&&objection&&gap&&finding});
}
