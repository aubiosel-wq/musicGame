import {getStudy,emptyDraft,update,preview,grade} from './live-settlement-model.js';
import {projectLiveSettlementExchange,hitLiveSettlementExchange,drawLiveSettlementExchange} from './live-settlement-exchange-scene.js';

const q=id=>document.getElementById('lse-'+id);
const option=(id,label)=>new Option(label,id);
const text=(id,v)=>{const n=q(id);if(n&&n.textContent!==v)n.textContent=v;};
const create=(tag,value)=>Object.assign(document.createElement(tag),{textContent:value});
const c=q('canvas'),reduced=matchMedia('(prefers-reduced-motion: reduce)'),forced=matchMedia('(forced-colors: active)');
const views=[...document.querySelectorAll('[data-lse-view]')],studies=[...document.querySelectorAll('[data-lse-study]')];
let study,draft,projection,ctx,viewpoint='intake',destination='',sourceId='',recordId='',laneId='',branchId='';
const station=id=>study.stations.find(s=>s.id===id);
const record=id=>study.records.find(s=>s.id===id);
const lane=id=>study.lanes.find(x=>x.id===id);
const branch=id=>study.branchOptions.find(x=>x.id===id);
const units=n=>n.toLocaleString('zh-CN')+' '+study.unitLabel;
const approvals={producer:'主办方',artist:'艺人方'};

function fill(id,items,hint,value=''){
 const n=q(id);n.replaceChildren(option('',hint),...items.map(x=>option(x.id,x.label)));
 n.value=items.some(x=>x.id===value)?value:'';
}
function paint(){
 projection=null;const had=document.activeElement===c;
 if(!forced.matches){
  c.hidden=false;
  try{ctx??=c.getContext('2d');}catch{ctx=null;}
  if(ctx){
   const w=c.clientWidth,h=c.clientHeight,view={viewpoint,draft,destination:destination||null,reducedMotion:reduced.matches};
   const p=projectLiveSettlementExchange(w,h,study,view);
   if(p?.available!==false&&p?.targets){
    const d=Math.min(devicePixelRatio||1,2),x=Math.round(w*d),y=Math.round(h*d);
    if(c.width!==x)c.width=x;if(c.height!==y)c.height=y;
    ctx.setTransform(x/w,0,0,y/h,0,0);projection=p;
    drawLiveSettlementExchange(ctx,p,study,view);
    q('fallback').hidden=true;q('keys').hidden=false;return;
   }
  }
 }
 c.hidden=true;q('fallback').hidden=false;q('keys').hidden=true;
 if(had)q('station').focus({preventScroll:true});
}
function showRecord(){
 const r=record(recordId||sourceId),n=q('selected-record');
 if(!r){n.textContent='先选择本站可取阅的凭据、或已经领取的凭据。';return;}
 const lines=[r.label+' · '+r.showId,r.description];
 if(r.quantity!==undefined)lines.push('数量 '+r.quantity);
 if(r.unitCents!==undefined)lines.push('单张票面 '+units(r.unitCents));
 if(r.amountCents!==undefined)lines.push('凭据金额 '+units(r.amountCents));
 if(r.purchaseId)lines.push('关联原凭据：'+record(r.purchaseId).label);
 if(r.frontScans!==undefined)lines.push('前区扫描 '+r.frontScans+'，侧区扫描 '+r.balconyScans+'，赠票扫描 '+r.compScans+'。');
 if(r.approvals)lines.push('已有签核：'+r.approvals.map(x=>approvals[x]).join('、'));
 lines.push('当前栏：'+(lane(draft.lanes[r.id])?.label??'未入栏'));
 n.replaceChildren(...lines.map(x=>create('p',x)));
}
function live(){
 const values=preview(study.id,draft);
 const fields=[
 ['票面',units(values.faceCents)],['原票面退款',units(values.refundCents)],
 ['另列平台费用',units(values.feesCents)],['可扣费用',units(values.costCents)],['待证费用',units(values.holdCents)],
 ['排除费用',units(values.excludedCents)],['分成基数',units(values.netCents)],['分成候选额',units(values.shareCents)],
 ['保底候选额',units(values.guaranteeCents)],['按当前入栏算出的较高额（不是核准）',units(values.payoutCents)],
 ['退票后付费票数',String(values.paidOutstanding)],['赠票签发数',String(values.compIssued)],
 ['实到人数',values.admitted+'（付费 '+values.paidScans+' / 赠票 '+values.compScans+'）'],
 ['已入栏',values.postedCount+' / '+study.records.length],
 ];
 q('preview').replaceChildren(...fields.map(([key,value])=>{
  const row=create('p',''),label=create('strong',key+'：');row.append(label,value);return row;
 }));
 const manifest=q('draft');
 if(manifest)manifest.replaceChildren(...draft.collected.map(id=>create('li',record(id).label+'：'+(lane(draft.lanes[id])?.label??'未入栏'))));
}
function enable(){
 q('enter').disabled=!destination;
 q('collect').disabled=!sourceId||draft.collected.includes(sourceId);
 q('post').disabled=!recordId||!laneId||draft.lanes[recordId]===laneId;
 q('clear').disabled=!recordId||lane(draft.lanes[recordId])?.station!==draft.station;
 q('choose-branch').disabled=draft.station!=='close'||!branchId||branchId===draft.branch;
 q('check').disabled=draft.station!=='close';
}
function refresh(){
 const here=station(draft.station);
 text('arrival','当前位置：'+here.label+'。'+(draft.branch?' 已写结算分支：'+branch(draft.branch).label+'。':''));
 fill('station',here.next.map(station),'选择下一处，再按到达',destination);destination=q('station').value;
 fill('source',study.records.filter(x=>x.source===here.id),'选择本站原始凭据',sourceId);sourceId=q('source').value;
 fill('record',draft.collected.map(record),'选择已领取的凭据',recordId);recordId=q('record').value;
 fill('lane',study.lanes.filter(x=>x.station===here.id),'选择本站入账栏',laneId);laneId=q('lane').value;
 fill('branch',here.id==='close'?study.branchOptions:[],'到结算台后可选分支',branchId);branchId=q('branch').value;
 showRecord();live();enable();paint();
}
function resetResult(){
 const n=q('result');n.hidden=true;n.replaceChildren();delete n.dataset.pass;
}
function commit(action,message,focus=false){
 const next=update(study.id,draft,action);
 if(!next){text('status','当前站点或凭据不支持这个操作。');return;}
 if(next===draft)return;
 draft=next;
 if(action.type==='enter'){destination=sourceId=laneId=branchId='';}
 if(action.type==='collect'){recordId=action.recordId;sourceId='';}
 resetResult();refresh();text('status',message);
 if(focus)q('arrival').focus();
}
function load(id){
 const s=getStudy(id);if(!s)return;
 study=s;draft=emptyDraft(id);destination=sourceId=recordId=laneId=branchId='';viewpoint='intake';
 for(const b of views)b.setAttribute('aria-pressed',String(b.dataset.lseView===viewpoint));
 for(const b of studies)b.setAttribute('aria-pressed',String(b.dataset.lseStudy===id));
 text('brief',study.title+' · 编号 '+study.showId+' · 本题保底 '+units(study.guaranteeCents)+
  '，分成条件 '+study.ratioBps+' 个基点（'+(study.ratioBps/100)+'%）。');
 resetResult();refresh();text('status','在前厅选择要去的柜台；选中不等于到达或领取。');
}
q('station').addEventListener('change',()=>{destination=q('station').value;enable();paint();});
q('source').addEventListener('change',()=>{sourceId=q('source').value;if(sourceId){recordId='';q('record').value='';}enable();showRecord();});
q('record').addEventListener('change',()=>{recordId=q('record').value;if(recordId){sourceId='';q('source').value='';}enable();showRecord();});
q('lane').addEventListener('change',()=>{laneId=q('lane').value;enable();});
q('branch').addEventListener('change',()=>{branchId=q('branch').value;enable();});
q('enter').addEventListener('click',()=>{if(destination)commit({type:'enter',station:destination},'已抵达 '+station(destination).label+'。',true);});
q('collect').addEventListener('click',()=>{if(sourceId)commit({type:'collect',recordId:sourceId},'已领取原始凭据；尚未送入账栏。');});
q('post').addEventListener('click',()=>{if(recordId&&laneId)commit({type:'post',recordId,lane:laneId},'已记到本站账栏。');});
q('clear').addEventListener('click',()=>{if(recordId)commit({type:'clear',recordId},'从原账栏取回，凭据仍在手中。');});
q('choose-branch').addEventListener('click',()=>{if(branchId)commit({type:'chooseBranch',value:branchId},'只写了结算分支；没有付款。');});
q('reset').addEventListener('click',()=>load(study.id));
q('check').addEventListener('click',()=>{
 const out=q('result'),r=grade(study.id,draft);if(!r)return;
 const lines=[
  r.passed?'当前案例的凭据与结算分支均相符。':'尚不能核准这个虚构案例。',
  '凭据：'+(r.routingCorrect?'每份都在对应账栏。':'核对当前来源与入账栏。'),
  '所写分支：'+(r.branchCorrect?'符合本题的虚构约定。':'尚未写出与本题虚构约定相符的分支。'),
 ];
 if(r.incompleteRecordIds.length)lines.push('未入栏 '+r.incompleteRecordIds.length+' 份。');
 if(r.wrongRecordIds.length)lines.push('待复查：'+r.wrongRecordIds.map(id=>record(id).label).join('、')+'。');
 lines.push('这是练习反馈，不是实务付款、合规或学校评定。');
 out.replaceChildren(...lines.map(x=>create('p',x)));out.hidden=false;out.dataset.pass=String(r.passed);out.focus();
});
function selectPath(id){
 if(!station(draft.station).next.includes(id)){
  text('status','这些站点之间要先回前厅；选择未写入。');return;
 }
 destination=id;q('station').value=id;enable();paint();text('status','预选：'+station(id).label+'；按到达才移动。');
}
c.addEventListener('click',event=>{
 if(!projection||!event.isTrusted||event.button!==0)return;
 const r=c.getBoundingClientRect(),t=hitLiveSettlementExchange(projection,event.clientX-r.left-c.clientLeft,event.clientY-r.top-c.clientTop);
 if(t?.kind==='station')selectPath(t.value);
});
c.addEventListener('keydown',event=>{
 if(event.ctrlKey||event.metaKey||event.altKey||!['ArrowLeft','ArrowRight'].includes(event.key))return;
 const next=station(draft.station).next,index=next.indexOf(destination);
 const add=event.key==='ArrowLeft'?-1:1;
 const i=index<0?(add===1?0:next.length-1):(index+add+next.length)%next.length;
 event.preventDefault();selectPath(next[i]);
});
for(const b of views)b.addEventListener('click',()=>{
 viewpoint=b.dataset.lseView;for(const x of views)x.setAttribute('aria-pressed',String(x===b));paint();
});
for(const b of studies)b.addEventListener('click',()=>{if(b.dataset.lseStudy!==study.id)load(b.dataset.lseStudy);});
forced.addEventListener?.('change',paint);reduced.addEventListener?.('change',paint);
if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(c.parentElement);
else window.addEventListener('resize',paint);
window.addEventListener('pageshow',e=>{if(e.persisted)load('guide');});
load('guide');
