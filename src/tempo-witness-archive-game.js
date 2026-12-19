import {getStudy,emptyDraft,update,auditionPlan,recordingPlan,recordAudition,grade} from './tempo-witness-archive-model.js';
import {PAPALIN_PRESTO} from './tempo-witness-media.js';
import {createTempoWitnessAudio} from './tempo-witness-archive-audio.js';
import {projectTempoWitnessArchive,hitTempoWitnessArchive,drawTempoWitnessArchive} from './tempo-witness-archive-scene.js';

const $=id=>document.getElementById('twa-'+id),canvas=$('canvas'),audio=createTempoWitnessAudio({recording:PAPALIN_PRESTO}),
 forced=matchMedia('(forced-colors: active)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const slots=['a','b'],scopes=['a','b','recording'],claimKeys=['observation','scope','recording','limit'];
const names={a:'合成脉冲 A',b:'合成脉冲 B',recording:'Papalin 后世演奏片段'};
const roleName=(s,k)=>s.roles.find(o=>o.id===k)?.label??'未归档',unitName=(s,k)=>s.units.find(o=>o.id===k)?.label??'没有写单位';
const row=()=>current().draft.cards.find(o=>o.id===card),current=()=>cases[id];
const newCase=k=>({draft:emptyDraft(k),receipts:{a:null,b:null,recording:null}});
const cases={guide:newCase('guide'),transfer:newCase('transfer')};
let id='guide',study=getStudy(id),card=study.cards[0].id,role=null,reading='a',draw2d=null,project=null,frame=0,tip=null,
 sequence=0,run=null,hiddenExit=false,muted=false,transferOpen=false;
const text=(o,v)=>{if(o.textContent!==v)o.textContent=v;};
const fmt=ms=>Number((ms/1000).toFixed(4))+' 秒';
function line(parent,tag,copy){const e=document.createElement(tag);e.textContent=copy;parent.append(e);return e;}
function link(parent,href,copy){
 if(typeof href==='string'&&/^https:\/\//.test(href)){
  const a=line(parent,'a',copy);a.href=href;a.target='_blank';a.rel='noopener noreferrer';
 }
}
function pick(select,options,value,placeholder){
 const o=options.map(([k,s])=>new Option(s,String(k)));
 if(placeholder!==undefined)o.unshift(new Option(placeholder,''));
 const signed=o.map(x=>x.value+'='+x.text).join('|');
 if(select.dataset.list!==signed){select.replaceChildren(...o);select.dataset.list=signed;}
 select.value=value===null?'':String(value);
}
const roleOptions=()=>study.roles.map(x=>[x.id,x.label]);
const units=()=>study.units.map(x=>[x.id,x.label]);
const sources=()=>study.cards.map((x,i)=>[x.id,String(i+1).padStart(2,'0')+' · '+x.title]);
function cardInputs(){
 pick($('study-source'),sources(),card);
 pick($('role'),roleOptions(),role,'选择后归档');
 $('commit').disabled=!role;$('clear').disabled=!row()?.role;$('reading-slot').value=reading;
 const c=study.cards.find(x=>x.id===card),date=c?.date?' · '+c.date:'';
 text($('selection'),(c?.title??'')+date+(role?' · 预选 '+roleName(study,role)+'（盖章才归档）':' · 尚未选择证言桌'));
}
function compareInputs(){
 for(const k of slots){
  const edit=current().draft.readings.find(o=>o.id===k);
  pick($(`${k}-source`),sources(),edit.source,'选择据此比较的来源');
  pick($(`${k}-number`),study.numbers.map(n=>[n,String(n)]),edit.bpm,'速度数字');
  pick($(`${k}-unit`),units(),edit.unit,'明确的音符单位');
 }
}
function claimInputs(){
 for(const k of claimKeys){
  pick($(k),study.claims[k].map(o=>[o.id,o.label]),current().draft.claim[k],'选择可作证的范围');
 }
 const labels=claimKeys.map(k=>study.claims[k].find(o=>o.id===current().draft.claim[k])?.label).filter(Boolean);
 text($('written-claim'),labels.length?'已写结论：'+labels.join('；'):'尚未写入结论。');
}
function sourceShelf(){
 const place=$('sources'),brief=$('brief');place.replaceChildren();
 text(brief,study.title+' · '+study.meter+'。'+(id==='guide'
  ?'不同时期证人写了什么？先把确实写载、解释与后世演奏分开。'
  :'有个档案留下数字，却没有留下音符单位。请把空白原样保留，再比较另外两种读法。'));
 study.cards.forEach((c,i)=>{
  const d=line(place,'details','');d.dataset.card=c.id;
  line(d,'summary',String(i+1).padStart(2,'0')+' · '+c.date+' · '+c.title);
  line(d,'p',c.detail);
  if(c.bpm!==null&&c.bpm!==undefined){
   const unit=c.unit?unitName(study,c.unit):null;
   line(d,'p','卡片所记：'+c.bpm+(unit?' · '+unit:' · 音符单位未写'));
  }
  link(d,c.href,'查阅史料出处 ↗');
  if(c.referenceHref&&c.referenceHref!==c.href){d.append(' ｜ ');link(d,c.referenceHref,'定位到研究对照页 ↗');}
 });
 const attr=$('recording-credit');attr.replaceChildren();
 if(id==='guide'){
  line(attr,'strong',PAPALIN_PRESTO.responsiveTitle);
  line(attr,'p','作曲：Ludwig van Beethoven；演奏与录音：'+PAPALIN_PRESTO.creator.replace('，2011','（IMSLP 上传条目标注 2011，不是已知的录音日期）')+'。'+PAPALIN_PRESTO.changes);
  link(attr,PAPALIN_PRESTO.sourcePage,'录音原出处 ↗');attr.append(' ｜ ');link(attr,PAPALIN_PRESTO.license,PAPALIN_PRESTO.licenseLabel+' ↗');
 }else line(attr,'p','题库的 Papalin 片段来自终乐章开场，不是这段进行曲。本案不播放或用它作证。');
}
function writtenCards(){
 const out=document.createElement('ul');
 const assigned=current().draft.cards.filter(c=>c.role);
 for(const c of assigned){
  const rr=line(out,'li',study.cards.find(k=>k.id===c.id).title+' → '+roleName(study,c.role));
  rr.dataset.card=c.id;rr.dataset.role=c.role;
 }
 if(!assigned.length)line(out,'li','还没有盖章归档的史料。');
 $('draft').replaceChildren(out);
}
function writtenComparisons(){
 const frag=document.createDocumentFragment();
 for(const k of slots){
  const row=current().draft.readings.find(v=>v.id===k),p=line(frag,'p','');
  p.dataset.reading=k;p.dataset.source=row.source??'';p.dataset.bpm=row.bpm??'';p.dataset.unit=row.unit??'';
  const plan=auditionPlan(id,current().draft,k);
  p.textContent=k.toUpperCase()+'｜'+(plan?row.bpm+' / '+unitName(study,row.unit)
   +'｜试算；所选出处 '+study.cards.find(c=>c.id===row.source).title+'（未核对） · 每单位 '+fmt(plan.unitMs)+' · 每八分 '+fmt(plan.eighthMs)+' · 每小节 '+fmt(plan.barMs):'还未写齐出处、数字与单位');
  if(plan){
   p.dataset.eighthMs=String(plan.eighthMs);p.dataset.unitEighths=String(plan.unitEighths);
  }
 }
 $('comparison').replaceChildren(frag);
}
function refreshProof(){
 const o=$('play-proof'),r=current().receipts;
 for(const k of scopes)o.dataset[k+'Complete']=String(!!r[k]);
 const q=['A：'+(r.a?'播完':'待播'),'B：'+(r.b?'播完':'待播')];if(id==='guide')q.push('后世录音：'+(r.recording?'播完':'待播'));
 text(o,'本案分别核对 · '+q.join(' ｜ '));
}
function availability(){
 $('stop').disabled=!run;
 $('play-a').disabled=muted||!auditionPlan(id,current().draft,'a');
 $('play-b').disabled=muted||!auditionPlan(id,current().draft,'b');
 $('play-recording').hidden=id!=='guide';
 $('play-recording').disabled=muted||id!=='guide';
 $('audio').dataset.active=String(!!run?.native);
 $('audio').dataset.mode=run?.mode??'';
 $('audio').dataset.durationMs=run?.native?String(run.native.durationMs):'';
}
function currentView(){
 return {study,card,role,reading,unit:$(reading+'-unit').value,assignments:current().draft.cards};
}
function draw(){
 if(!draw2d||hiddenExit||canvas.hidden)return;
 const w=canvas.clientWidth,h=canvas.clientHeight;
 if(!w||!h)return;
 const d=Math.max(1,Math.min(2,devicePixelRatio||1)),pw=Math.floor(w*d),ph=Math.floor(h*d);
 if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph;}
 draw2d.setTransform(pw/w,0,0,ph/h,0,0);
 const v=currentView(),mt=run?.native?.now();
 project=projectTempoWitnessArchive(w,h,v);
 drawTempoWitnessArchive(draw2d,project,{...v,plan:run?.plan??auditionPlan(id,current().draft,reading),playMs:!reduced.matches&&Number.isFinite(mt)&&mt>=0?mt:null});
}
function animated(){
 frame=0;if(!run?.native||hiddenExit||reduced.matches||document.hidden||!draw2d)return;
 draw();frame=requestAnimationFrame(animated);
}
function clearFrame(){if(frame)cancelAnimationFrame(frame);frame=0;}
function renderMode(){
 clearFrame();tip=null;
 if(forced.matches)draw2d=null;else if(!draw2d){try{draw2d=canvas.getContext('2d');}catch{draw2d=null;}}
 canvas.hidden=!draw2d;$('fallback').hidden=!!draw2d;$('stage-keys').hidden=!draw2d;
 if(draw2d){draw();if(run?.native&&!reduced.matches&&!hiddenExit&&!document.hidden)frame=requestAnimationFrame(animated);}
}
function stop(copy){
 sequence++;audio.stop();run=null;clearFrame();
 if(copy)text($('audio'),copy);
 availability();draw();
}
async function play(mode){
 if(muted||hiddenExit||document.hidden)return;
 const state=current(),plan=mode==='recording'?recordingPlan(id,state.draft):auditionPlan(id,state.draft,mode);
 if(!plan)return;
 stop();
 if(mode!=='recording'){reading=mode;$('reading-slot').value=reading;}
 const r={mode,plan,token:sequence,state,native:null};run=r;
 text($('audio'),'准备 '+names[mode]+'…');availability();draw();
 try{
  const native=await audio.play(plan,({completed})=>{
   if(run!==r||sequence!==r.token)return;
   run=null;clearFrame();
   const proof=r.native&&state===current()&&!muted&&!document.hidden&&!hiddenExit?recordAudition(plan,completed===true):null;
   if(proof)state.receipts[mode]=proof;
   text($('audio'),proof?'已完整播放 '+names[mode]+'，仅计入这个范围。':'试听中断；没有新的完整播放凭据。');
   refreshProof();availability();draw();
  });
  if(run!==r||sequence!==r.token)return;
  if(!native){stop('声音设备未就绪，本次没有完整凭据。');return;}
  r.native=native;text($('audio'),'正在试听 '+names[mode]);availability();draw();
  if(draw2d&&!reduced.matches)frame=requestAnimationFrame(animated);
 }catch{
  if(run===r&&sequence===r.token)stop('无法启动这次试听；没有新的完整播放凭据。');
 }
}
function clearResult(){
 const o=$('result');o.dataset.pass='';text(o,'');$('feedback').replaceChildren();
}
function activeCard(k){
 if(!study.cards.some(x=>x.id===k))return;
 card=k;role=row()?.role??null;cardInputs();draw();
}
function chooseRole(k){
 role=study.roles.some(x=>x.id===k)?k:null;cardInputs();draw();
}
function chooseSlot(k){
 if(slots.includes(k)){reading=k;$('reading-slot').value=k;draw();}
}
function chooseUnit(k){
 if(!study.units.some(x=>x.id===k))return;
 $(reading+'-unit').value=k;draw();
}
function stamp(v){
 if(v===row()?.role)return;
 current().draft=update(id,current().draft,{kind:'card',card,value:v});
 role=v;clearResult();cardInputs();writtenCards();draw();
}
function compare(){
 const s=current();let changed=false;
 for(const k of slots){
  const v={source:$(k+'-source').value||null,bpm:$(k+'-number').value?Number($(k+'-number').value):null,unit:$(k+'-unit').value||null};
  const before=s.draft.readings.find(o=>o.id===k);
  if(!Object.entries(v).some(([field,x])=>before[field]!==x))continue;
  for(const [kind,value] of Object.entries(v))if(before[kind]!==value)s.draft=update(id,s.draft,{kind,slot:k,value});
  s.receipts[k]=null;changed=true;
  if(run?.mode===k)stop('此组换算改了，已停止旧版；听完新版本才记入。');
 }
 if(changed){clearResult();compareInputs();writtenComparisons();refreshProof();availability();draw();}
}
function writeClaim(){
 for(const k of claimKeys)current().draft=update(id,current().draft,{kind:k,value:$(k).value||null});
 clearResult();claimInputs();
}
function check(){
 const g=grade(id,current().draft,current().receipts),out=$('feedback'),res=$('result');
 out.replaceChildren();
 if(!g)return;
 const lacks=!g.heardPass||!g.recordingPass;
 if(lacks){
  res.dataset.pass='';text(res,'请完整听完本案的两组换算'+(id==='guide'?'，以及单独的后世演奏片段。':'。本案不借用开场录音。'));
  return;
 }
 res.dataset.pass=String(g.pass);
 if(g.pass){
  text(res,id==='guide'?'同一单位下的数字冲突已归档；比较不等于证明作曲家意图中的唯一速度。现在可独立换案。':'保留了会话簿单位的空白，也把同时代写载、后来的读法与其他段落的证明范围分开。');
  if(id==='guide'){transferOpen=true;$('transfer').disabled=false;}
 }else{
  text(res,'目前还不能用这些证据支持已写结论。');
  if(g.rolesPass===false)line(out,'li','重新区分写载、缺项、推测、录音及其他段落。');
  if(g.numericPass===false||g.sourcePass===false)line(out,'li','重新比对两张来源的数字和音符单位，而不是只比较听到的快慢。');
  if(g.claimPass===false||g.conclusionPass===false)line(out,'li','重新核对结论所依据的差异、史料范围与仍存未知项。');
  if(!out.children.length)line(out,'li','检查确实写入了两组出处及单位，并为全部史料和结论作了独立归档。');
 }
}
function switchCase(k,force=false){
 if((k===id&&!force)||(k==='transfer'&&!transferOpen))return;
 if(k!==id)stop('已换史料案，上一段试听已停止。');
 id=k;study=getStudy(k);card=study.cards[0].id;role=row()?.role??null;reading='a';
 for(const c of ['guide','transfer'])$(c).setAttribute('aria-pressed',String(c===id));
 $('transfer').disabled=!transferOpen;
 clearResult();cardInputs();compareInputs();claimInputs();sourceShelf();writtenCards();writtenComparisons();refreshProof();availability();draw();
}
$('guide').onclick=()=>switchCase('guide');$('transfer').onclick=()=>switchCase('transfer');
$('study-source').onchange=()=>activeCard($('study-source').value);
$('role').onchange=()=>chooseRole($('role').value);
$('reading-slot').onchange=()=>chooseSlot($('reading-slot').value);
$('commit').onclick=()=>{if(role)stamp(role);};$('clear').onclick=()=>stamp(null);
for(const k of slots)$(k+'-unit').onchange=()=>chooseSlot(k);
$('write-comparison').onclick=compare;$('write-claim').onclick=writeClaim;
for(const k of scopes)$('play-'+k).onclick=()=>play(k);
$('stop').onclick=()=>stop('已停止；这次没有新的完整播放凭据。');
$('mute').onchange=()=>{muted=$('mute').checked;if(muted)stop('已静音并停止试听。');else{text($('audio'),'已取消静音；仍需主动选择播放。');availability();}};
$('check').onclick=check;
$('reset').onclick=()=>{stop('本案归档、换算、结论和播放凭据已清空。');cases[id]=newCase(id);switchCase(id,true);};
$('return-controls').addEventListener('click',e=>{e.preventDefault();$('role').focus();});
function target(e){
 if(!project)return null;
 const r=canvas.getBoundingClientRect();
 return hitTempoWitnessArchive(project,e.clientX-r.left-canvas.clientLeft,e.clientY-r.top-canvas.clientTop);
}
canvas.addEventListener('pointerdown',e=>{
 const t=e.isTrusted&&e.isPrimary&&e.button===0&&target(e);tip=t?{t,p:e.pointerId,x:e.clientX,y:e.clientY}:null;
});
canvas.addEventListener('pointerup',e=>{
 const a=tip;tip=null;
 if(!a||!e.isTrusted||e.pointerId!==a.p||Math.hypot(e.clientX-a.x,e.clientY-a.y)>12)return;
 const b=target(e);if(!b||b.kind!==a.t.kind||b.value!==a.t.value)return;
 if(b.kind==='card')activeCard(b.value);else if(b.kind==='role')chooseRole(b.value);
 else if(b.kind==='unit')chooseUnit(b.value);else if(b.kind==='reading')chooseSlot(b.value);
});
for(const e of ['pointerleave','pointercancel','blur'])canvas.addEventListener(e,()=>{tip=null;});
canvas.addEventListener('keydown',e=>{
 if(!e.isTrusted||e.altKey||e.ctrlKey||e.metaKey)return;
 const d=e.key==='ArrowUp'||e.key==='ArrowLeft'?-1:1,clamp=(x,a)=>Math.max(0,Math.min(a.length-1,x));
 let f=null;
 if(e.key==='ArrowUp'||e.key==='ArrowDown')f=()=>activeCard(study.cards[clamp(study.cards.findIndex(x=>x.id===card)+d,study.cards)].id);
 if(e.key==='ArrowLeft'||e.key==='ArrowRight')f=()=>chooseRole(study.roles[clamp(study.roles.findIndex(x=>x.id===role)+d,study.roles)].id);
 if(['1','2','3','4'].includes(e.key)&&study.units[Number(e.key)-1])f=()=>chooseUnit(study.units[Number(e.key)-1].id);
 if(['a','b'].includes(e.key.toLowerCase()))f=()=>chooseSlot(e.key.toLowerCase());
 if(e.key==='Enter')f=()=>($('commit').disabled?$('role'):$('commit')).focus();
 if(f){e.preventDefault();f();}
});
forced.addEventListener('change',renderMode);reduced.addEventListener('change',renderMode);
if(globalThis.ResizeObserver)new ResizeObserver(()=>draw()).observe(canvas);
window.addEventListener('resize',()=>draw(),{passive:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&run)stop('页面转入后台，试听已停止。');else if(!document.hidden)draw();});
window.addEventListener('pagehide',()=>{hiddenExit=true;tip=null;if(run)stop('离开时已经停止试听。');});
window.addEventListener('pageshow',()=>{hiddenExit=false;renderMode();});
switchCase(id,true);renderMode();
