import {getStudy,emptyDraft,update,grade,auditionPlan} from './classroom-adaptation-studio-model.js';
import {scheduleClassroomAdaptation} from './classroom-adaptation-studio-audio.js';
import {drawClassroomAdaptationStudio,hitClassroomAdaptationStudio} from './classroom-adaptation-studio-scene.js';

const q=id=>document.getElementById('cas-'+id),canvas=q('canvas');
const cases=[...document.querySelectorAll('[data-cas-study]')], cameras=[...document.querySelectorAll('[data-cas-view]')];
const forced=matchMedia('(forced-colors: active)');
const stations={source:'资料架',compare:'对照桥',label:'标注台'};
const copies={reference:'中性参考击点',classroom:'原创课堂短句',mix:'共用一条时轴的两轨'};
const slotNames={first:'第 1 音',second:'第 2 音',third:'第 3 音'};
let study,draft,station,next,readingOpened,slot,position,source,scope,viewpoint,focus,projection,heard;
let ctx,runner=null,pending=false,generation=0;
const p=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
const t=(id,text)=>{const n=q(id);if(n.textContent!==text)n.textContent=text;};
const authored=()=>Object.values(draft.positions).filter(Number.isInteger).length;
const activeSlot=()=>study.slots.find(s=>s.id===slot);
const allowed=()=>station==='source'?(readingOpened?['compare']:[]):station==='compare'?(authored()===3?['source','label']:['source']):['compare'];
const tick=x=>Number.isInteger(x)?'第 '+(x+1)+' 格':'未写';
function fill(id,items,placeholder,value){
 const n=q(id), options=[new Option(placeholder,''),...items.map(([k,label])=>new Option(label,String(k)))];
 if(n.options.length!==options.length||options.some((o,i)=>n.options[i]?.value!==o.value||n.options[i]?.text!==o.text))n.replaceChildren(...options);
 n.value=value??'';
}
function draftView(){
 const n=q('draft');
 Object.assign(n.dataset,{...Object.fromEntries(Object.entries(draft.positions).map(([k,v])=>[k,v??''])),source:draft.source??'',scope:draft.scope??'',read:String(readingOpened)});
 const text=Object.entries(draft.positions).map(([id,k])=>slotNames[id]+'：'+tick(k)).join('；');
 const label=(kind,id)=>study.labelOptions[kind].find(o=>o.id===id)?.label??'未写';
 n.replaceChildren(p('p',text),p('p','资料：'+label('source',draft.source)),p('p','说明：'+label('scope',draft.scope)));
}
function proof(){
 const scopes=[...heard].sort(),n=q('proof');n.dataset.heard=scopes.join(',');
 t('proof',scopes.length?'已完成试听：'+scopes.map(s=>copies[s]).join('、')+'。这不是用谱许可、资料阅读证明或得分。':'尚无完整试听。');
}
function reading(){
 const n=q('reading');
 if(!readingOpened){n.replaceChildren(p('p','先明确打开本案资料卡。不会自动打开外部链接。'));return;}
 const r=study.reading,link=p('a','打开来源：'+r.title);
 Object.assign(link,{href:r.url,target:'_blank',rel:'noopener noreferrer'});
 n.replaceChildren(p('h3',r.title),p('p',r.context),p('p',r.rule),link);
}
function timeline(){
 const n=q('timeline');
 if(!readingOpened){n.replaceChildren(p('p','打开资料卡后可比较时轴。'));return;}
 const r=study.referenceTicks.map(tick).join('、');
 const notes=study.slots.map(s=>slotNames[s.id]+'：'+tick(draft.positions[s.id])).join('；');
 n.replaceChildren(p('p','参考击点：'+r+'。'),p('p','已写原创音：'+notes+'。'),
  p('p','共同时间轴：'+study.ticks+' 格，每格 '+study.tickMs+' 毫秒。标注不会改变声音。'));
}
function enable(){
 q('go').disabled=!allowed().includes(next);
 q('read').disabled=station!=='source'||readingOpened;
 q('place').disabled=station!=='compare'||!activeSlot()?.choices.includes(position)||draft.positions[slot]===position;
 q('write-label').disabled=station!=='label'||!source||!scope||(source===draft.source&&scope===draft.scope);
 q('check').disabled=station!=='label';
 for(const id of Object.keys(copies))q('play-'+id).disabled=station!=='compare'||pending||Boolean(runner)||(id!=='reference'&&authored()===0);
 q('stop').disabled=!pending&&!runner;
}
function paint(){
 const keyboard=document.activeElement===canvas;projection=null;
 if(!forced.matches){
  canvas.hidden=false;
  try{projection=drawClassroomAdaptationStudio(canvas,study,{station,destination:next,viewpoint,slot,position,draft,focus:keyboard?focus:null,allowedStations:allowed(),readingOpened});}catch{}
  if(projection?.available&&Array.isArray(projection.targets)){
   q('fallback').hidden=true;if(q('stage-keys'))q('stage-keys').hidden=false;return;
  }
 }
 canvas.hidden=true;q('fallback').hidden=false;if(q('stage-keys'))q('stage-keys').hidden=true;
 if(keyboard)q('station').focus({preventScroll:true});
}
function refresh(){
 for(const id of Object.keys(stations))q(id+'-panel').hidden=station!==id;
 if(!allowed().includes(next))next=null;
 fill('station',allowed().map(k=>[k,stations[k]]),'预选下一站，再明确走到',next);
 fill('slot',study.slots.map(s=>[s.id,slotNames[s.id]+' · '+s.label]),'选一枚原创音',slot);
 fill('position',(activeSlot()?.choices??[]).map(x=>[x,tick(x)]),'预选格位',position);
 fill('source-label',study.labelOptions.source.map(o=>[o.id,o.label]),'选资料出处',source);
 fill('scope-label',study.labelOptions.scope.map(o=>[o.id,o.label]),'选实际作品性质',scope);
 t('arrival','当前位置：'+stations[station]);
 reading();timeline();draftView();proof();enable();paint();
}
const phase=(id,copy)=>{q('audio-status').dataset.state=id;t('audio-status',copy);};
function stop(copy='已停止，本次试听未完成。'){
 const was=Boolean(runner||pending),old=runner;generation++;runner=null;pending=false;old?.stop();
 if(was)phase('stopped',copy);
 return was;
}
function clearResult(){
 const n=q('result');n.hidden=true;n.replaceChildren();delete n.dataset.pass;
}
function startCase(id){
 const s=getStudy(id);if(!s)return;
 stop();study=s;draft=emptyDraft(id);station='source';next=slot=position=source=scope=focus=null;viewpoint='bridge';readingOpened=false;heard=new Set();
 for(const x of cases)x.setAttribute('aria-pressed',String(x.dataset.casStudy===id));
 for(const x of cameras)x.setAttribute('aria-pressed',String(x.dataset.casView===viewpoint));
 clearResult();phase('idle','尚未播放。');t('brief',s.title+'。保留本次指定的节奏关系，并准确标清资料与原创范围。');refresh();t('status','先在资料架打开本案资料卡。');
}
function pick(kind,value){
 if(kind==='station'&&allowed().includes(value)){
  next=value;q('station').value=value;focus={kind,value};t('status','已预选 '+stations[value]+'；尚未前往。');
 }else if(kind==='position'&&station==='compare'&&activeSlot()?.choices.includes(value)){
  position=value;q('position').value=String(value);focus={kind,value};t('status','已预选 '+tick(value)+'；尚未写入。');
 }else return;
 enable();paint();
}
q('read').addEventListener('click',()=>{
 if(station!=='source'||readingOpened)return;
 readingOpened=true;refresh();q('reading').focus();t('status','资料卡已打开，不代表外部资料已阅读。');
});
q('station').addEventListener('change',()=>{const x=q('station').value;if(x)pick('station',x);else{next=null;enable();paint();}});
q('go').addEventListener('click',()=>{
 if(!allowed().includes(next))return;
 stop('已离开对照位置，未计本次试听。');station=next;next=focus=null;
 refresh();q('arrival').focus();t('status','已到达 '+stations[station]+'。');
});
q('slot').addEventListener('change',()=>{
 const id=q('slot').value;slot=study.slots.some(x=>x.id===id)?id:null;position=slot?draft.positions[slot]:null;focus=null;refresh();
});
q('position').addEventListener('change',()=>{
 const v=q('position').value;if(v!=='')pick('position',Number(v));else{position=null;enable();paint();}
});
q('place').addEventListener('click',()=>{
 if(station!=='compare'||!activeSlot()?.choices.includes(position))return;
 const proposed=update(study.id,draft,{type:'place',slot,value:position});
 if(!proposed||proposed===draft)return;
 stop('已改时点，之前的课堂试听不再适用。');heard.delete('classroom');heard.delete('mix');
 draft=proposed;clearResult();refresh();t('status',slotNames[slot]+'已写在 '+tick(position)+'；没有自动播放。');
});
for(const [id,setter] of [['source-label',v=>source=v],['scope-label',v=>scope=v]]){
 q(id).addEventListener('change',()=>{setter(q(id).value||null);enable();});
}
q('write-label').addEventListener('click',()=>{
 if(station!=='label'||!source||!scope)return;
 const a=update(study.id,draft,{type:'source',value:source}),b=a&&update(study.id,a,{type:'scope',value:scope});
 if(!b||b===draft)return;
 draft=b;clearResult();refresh();t('status','出处和性质已写下，声音和试听记录未变。');
});
q('check').addEventListener('click',()=>{
 if(station!=='label')return;
 const g=grade(study.id,draft),n=q('result');
 const lines=[p('p',g.passed?'通过这份课堂改编委托。':g.complete?'请分别复核时点关系、资料和作品性质。':'请完成三枚音的时点与两项标注。')];
 for(const [id,label] of Object.entries({placement:'时点关系',source:'引用正确的资料',scope:'原创课堂示意的范围'})){
  const line=p('p',label+'：'+(g[id]?'符合':'待复核'));Object.assign(line.dataset,{criterion:id,ok:String(Boolean(g[id]))});lines.push(line);
 }
 lines.push(p('p','只核对这次已说明的结构关系，不代表真实演出或整个传统。'));
 n.replaceChildren(...lines);n.dataset.pass=String(g.passed);n.hidden=false;n.focus();
});
async function play(kind){
 if(station!=='compare'||!Object.hasOwn(copies,kind)||runner||pending||kind!=='reference'&&authored()===0)return;
 const plan=auditionPlan(study.id,draft,kind),A=globalThis.AudioContext??globalThis.webkitAudioContext,seq=++generation;
 if(!A||!plan?.events?.length){phase('unavailable','不能播放；可以继续核对文字时轴。');return;}
 pending=true;phase('pending','准备试听。');enable();
 try{
  if(!ctx||ctx.state==='closed'){
   ctx=new A({latencyHint:'interactive'});const instance=ctx;
   instance.addEventListener?.('statechange',()=>{if(instance===ctx&&runner&&ctx.state!=='running'){stop('声音设备中断，本次未完成。');enable();}});
  }
  if(ctx.state!=='running')await ctx.resume();
  if(seq!==generation)return;
  if(ctx.state!=='running')throw Error('unavailable');
  pending=false;runner=scheduleClassroomAdaptation(ctx,plan,{onEnd(reason){
   if(seq!==generation||reason!=='ended')return;
   runner=null;heard.add(kind);proof();phase('complete',copies[kind]+'试听结束。');enable();
  }});
  if(!runner)throw Error('no audio');
  phase('playing','正在试听'+copies[kind]+'。');enable();
 }catch{if(seq===generation){stop();phase('unavailable','试听未能开始；仍可用文字时轴。');enable();}}
}
for(const id of Object.keys(copies))q('play-'+id).addEventListener('click',()=>play(id));
q('stop').addEventListener('click',()=>{stop();enable();});
q('reset').addEventListener('click',()=>startCase(study.id));
canvas.addEventListener('click',e=>{
 if(!projection||!e.isTrusted||e.button!==0)return;
 const r=canvas.getBoundingClientRect(), hit=hitClassroomAdaptationStudio(projection,e.clientX-r.left-canvas.clientLeft,e.clientY-r.top-canvas.clientTop);
 if(hit)pick(hit.kind,hit.value);
});
canvas.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||!['ArrowLeft','ArrowRight'].includes(e.key))return;
 const items=projection?.targets.filter(a=>a.kind==='station'?allowed().includes(a.value):station==='compare'&&activeSlot()?.choices.includes(a.value))??[];
 if(!items.length)return;
 const i=items.findIndex(a=>a.kind===focus?.kind&&a.value===focus?.value),d=e.key==='ArrowRight'?1:-1;
 const item=items[i<0?(d>0?0:items.length-1):(i+d+items.length)%items.length];
 e.preventDefault();pick(item.kind,item.value);
});
canvas.addEventListener('focus',paint);canvas.addEventListener('blur',paint);
for(const n of cases)n.addEventListener('click',()=>{if(n.dataset.casStudy!==study.id)startCase(n.dataset.casStudy);});
for(const n of cameras)n.addEventListener('click',()=>{viewpoint=n.dataset.casView;for(const b of cameras)b.setAttribute('aria-pressed',String(b===n));paint();});
forced.addEventListener?.('change',paint);
if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas.parentElement);
else window.addEventListener('resize',paint);
function quit(){if(stop('页面不在前台，已停止试听。'))enable();}
document.addEventListener('visibilitychange',()=>{if(document.hidden)quit();});
window.addEventListener('pagehide',quit);
window.addEventListener('pageshow',e=>{if(e.persisted)startCase('guide');});
startCase('guide');
