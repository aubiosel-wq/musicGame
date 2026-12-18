export const CELLS=Object.freeze([
 {id:'01',room:0,material:'P',version:'home'},
 {id:'02',room:0,material:'TR',version:'out'},
 {id:'03',room:0,material:'S',version:'away'},
 {id:'04',room:1,material:'D',version:'return-pedal'},
 {id:'05',room:2,material:'P',version:'home'},
 {id:'06',room:2,material:'TR',version:'recast'},
 {id:'07',room:2,material:'S',version:'home'}
].map(Object.freeze));
export const ROOMS=Object.freeze([
 {label:'呈示',en:'EXPOSITION',color:'#a7f3e5'},
 {label:'展开',en:'DEVELOPMENT',color:'#ffc08e'},
 {label:'再现',en:'RECAPITULATION',color:'#cdccff'}
].map(Object.freeze));
export const CLIP_BEATS=8;
export const SOURCE=Object.freeze(['p','trV','sV','dev','p','trI','sI']);
export const PALETTE=Object.freeze(['p','trV','sV','dev','trI','sI','sIV','devWrong']);
const keys=['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const keyName=midi=>keys[(midi%12+12)%12];
export const midiHz=m=>440*2**((m-69)/12);
const frozen=arr=>Object.freeze(arr.map(v=>Object.freeze(v)));
export const STUDIES=Object.freeze({
 guide:Object.freeze({id:'guide',name:'晨光小奏鸣曲',file:'MATINEE / 01',tonic:50,bpm:128,
  p:frozen([[0,.5,0],[.5,.5,4],[1,1,7],[2,.5,9],[2.5,.5,7],[3,1,5],[4,1,2],[5,1,-1],[6,2,0]]),
  s:frozen([[0,1.5,4],[1.5,.5,2],[2,1,0],[3,1,-3],[4,1,2],[5,1,-1],[6,2,0]]),
  minorKeys:Object.freeze([9,2]),pivotTurn:5
 }),
 transfer:Object.freeze({id:'transfer',name:'向海小奏鸣曲',file:'OFFSHORE / 02',tonic:51,bpm:144,
  p:frozen([[0,1.5,7],[1.5,.5,4],[2,1,5],[3,.5,9],[3.5,.5,5],[4,.75,2],[4.75,.25,5],[5,1,-1],[6,2,0]]),
  s:frozen([[0,.75,4],[.75,.25,7],[1,1,4],[2,1.5,0],[3.5,.5,4],[4,.5,2],[4.5,.5,5],[5,1,2],[6,2,0]]),
  minorKeys:Object.freeze([2,9]),pivotTurn:2
 })
});
const MAJ=[0,4,7],MIN=[0,3,7],DOM7=[0,4,7,10];
const ch=(beat,root,triad)=>({beat,root,triad});
const CATALOG=Object.freeze({
 p:Object.freeze({material:'P',version:'home',label:'P：主调主部',tip:'短动机；主调属七到主和弦。'}),
 trV:Object.freeze({material:'TR',version:'out',label:'TR：转向属调',tip:'主部片段启动；第二小节引入属调的导音。'}),
 sV:Object.freeze({material:'S',version:'away',label:'S：属调副部',tip:'副部轮廓；收在属于属调自己的主和弦。'}),
 dev:Object.freeze({material:'D',version:'return-pedal',label:'展开：准备主调回归',tip:'主部片段先在两个小调上变形，再停在主调的属和弦。'}),
 trI:Object.freeze({material:'TR',version:'recast',label:'TR：改写，不离开主调',tip:'开头与呈示部连接相近，第二小节改为确认主调。'}),
 sI:Object.freeze({material:'S',version:'home',label:'S：主调副部',tip:'副部原轮廓移到主调，最后落在主调主音。'}),
 sIV:Object.freeze({material:'S',version:'other',label:'S：下属调副本',tip:'副部轮廓正确，但收尾不在本工单要求的调。'}),
 devWrong:Object.freeze({material:'D',version:'wrong-pedal',label:'展开：错误的返场准备',tip:'发展动机不变，但停在另一调的属和弦。'})
});
function primary(study){
 return {melody:study.p,changes:[ch(0,0,MAJ),ch(2,5,MAJ),ch(4,7,DOM7),ch(6,0,MAJ)]};
}
function second(study,target){
 return {melody:study.s.map(([b,d,p])=>[b,d,p+target]),changes:[ch(0,target,MAJ),ch(2,target+9,MIN),ch(4,target+7,DOM7),ch(6,target,MAJ)]};
}
function bridge(study,target){
 const start=study.p.filter(([b])=>b<2);
 return {melody:[...start,[2,.5,target+5],[2.5,.5,target+2],[3,1,target+5],[4,1,target+2],[5,.5,target-1],[5.5,.5,target+study.pivotTurn],[6,1,target],[7,1,target]],
  changes:[ch(0,0,MAJ),ch(2,target+2,MIN),ch(4,target+7,DOM7),ch(6,target,MAJ)]};
}
function development(study,target){
 const [k1,k2]=study.minorKeys;
 const cells=study.p.filter(([b])=>b<2),variant=(root,at)=>cells.map(([b,d,p])=>[at+b,d,root+(p===4?3:p)]);
 return {melody:[...variant(k1,0),...variant(k2,2),[4,1,target+2],[5,.5,target+5],[5.5,.5,target+2],[6,2,target+7]],
  changes:[ch(0,k1,MIN),ch(2,k2,MIN),ch(4,target+7,DOM7),ch(6,target+7,MAJ)]};
}
function score(study,k){
 if(k==='p')return primary(study);
 if(k==='sV')return second(study,7);
 if(k==='sI')return second(study,0);
 if(k==='sIV')return second(study,5);
 if(k==='trV')return bridge(study,7);
 if(k==='trI')return bridge(study,0);
 if(k==='dev')return development(study,0);
 if(k==='devWrong')return development(study,7);
 return null;
}
const octWindow=(n,lo)=>lo+((n-lo)%12+12)%12;
export function clip(study,k){
 const s=score(study,k);if(!s)return null;
 const bass=[],harm=[],bed=s.changes.map((h,i)=>({...h,end:s.changes[i+1]?.beat??CLIP_BEATS,bass:octWindow(study.tonic+h.root,40)}));
 for(const h of bed){
  const d=h.end-h.beat,root=study.tonic+h.root;
  bass.push({beat:h.beat,length:d,pitch:h.bass,layer:'bass'});
  for(const [i,step] of h.triad.entries())harm.push({beat:h.beat,length:d,pitch:octWindow(root+step,52)+(i===3?12:0),layer:'harmony'});
 }
 const melody=s.melody.map(([beat,length,n])=>({beat,length,pitch:study.tonic+12+n,layer:'melody'}));
 const ending=bed.at(-1),pre=bed.at(-2);
 return {id:k,...CATALOG[k],notes:[...melody,...bass,...harm],melody,bed,endBassClass:(study.tonic+ending.root)%12,
  arrival:(ending.root%12+12)%12,
  authenticCadence:((pre.root-ending.root)%12+12)%12===7&&pre.triad.includes(10)&&ending.triad[1]===4&&melody.at(-1).pitch%12===((study.tonic+ending.root)%12+12)%12};
}
export function createDeck(study,random=Math.random){
 const order=study.id==='guide'?['sIV','trV','p','dev','sI','devWrong','sV','trI']:[...PALETTE];
 if(study.id!=='guide')for(let i=order.length-1;i>0;i--){const j=Math.min(i,Math.max(0,Math.floor(random()*(i+1))));[order[i],order[j]]=[order[j],order[i]];}
 return order.map((id,i)=>({label:String.fromCharCode(65+i),clip:clip(study,id)}));
}
export function compile(study,ids,{melodyOnly=false}={}){
 const piece=[];
 ids.forEach((id,i)=>{
  const item=clip(study,id);if(!item)return;
  for(const e of melodyOnly?item.melody:item.notes)piece.push({...e,beat:e.beat+i*CLIP_BEATS,cell:i});
 });
 return {notes:piece.sort((a,b)=>a.beat-b.beat),bpm:study.bpm,beats:ids.length*CLIP_BEATS};
}
export function gradeSonata(study,deck,board,labels){
 const cells=CELLS.map((target,i)=>{
  const entry=deck.find(t=>t.label===board[i]),heard=entry?.clip;
  const material=heard?.material===target.material;
  const harmony=heard?.version===target.version;
  return {i,placed:Boolean(heard),material,harmony,pass:material&&harmony};
 });
 const labelsGrade={exposition:labels?.exposition==='V',recapitulation:labels?.recapitulation==='I'};
 return {cells,themeScore:cells.filter(x=>x.material).length,harmonyScore:cells.filter(x=>x.harmony).length,
  labels:labelsGrade,pass:cells.every(c=>c.pass)&&Object.values(labelsGrade).every(Boolean)};
}
export function tonicReference(study){
 const beat=0,length=2,m=study.tonic;
 return {bpm:study.bpm,beats:2.1,notes:[
  {beat,length,pitch:m-12,layer:'bass'},
  ...MAJ.map(n=>({beat,length,pitch:m+n,layer:'harmony'})),
  {beat,length,pitch:m+12,layer:'melody'}
 ]};
}
