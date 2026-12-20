import {getStudy,emptyDraft,update,evidence,grade,auditionPlan} from './choral-repertoire-model.js';
import {scheduleChoralRepertoire} from './choral-repertoire-hall-audio.js';
import {drawChoralRepertoireHall,hitChoralRepertoireHall} from './choral-repertoire-hall-scene.js';
const q=id=>document.getElementById('crh-'+id);
const c=q('canvas'),forced=matchMedia('(forced-colors: active)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const studies=[...document.querySelectorAll('[data-crh-study]')], views=[...document.querySelectorAll('[data-crh-view]')];
const stations={shelves:'曲目架',stage:'分部试听台',decision:'选曲席'};
const routes={shelves:['stage'],stage:['shelves','decision'],decision:['stage']};
const parts={upper:'上声部',lower:'下声部'},scopes={...parts,mix:'两部合听'};
const p=(tag,v)=>Object.assign(document.createElement(tag),{textContent:v});
const t=(id,v)=>{const n=q(id);if(n.textContent!==v)n.textContent=v;};
const note=n=>['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][n%12]+(Math.floor(n/12)-1);
const clock=(id,v)=>{q('clock').dataset.state=id;t('clock',v);};
let study,draft,station,next,selected,visible,mode,choice,windowId,viewpoint,sceneCursor,projection,opened,heard;
let ctx,handle=null,pending=false,sequence=0;
const paper=id=>study.cards.find(c=>c.id===id);
const item=id=>paper(id)?.label??'未选';
const bar=id=>study.windows.find(x=>x.id===id);
const eligible=()=>station==='shelves'?study.cards:study.cards.filter(c=>opened.has(c.id));
function fill(id,rows,placeholder,value){
 const n=q(id),opts=[new Option(placeholder,''),...rows.map(([v,label])=>new Option(label,v))];
 if(n.options.length!==opts.length||opts.some((o,i)=>o.value!==n.options[i]?.value||o.text!==n.options[i]?.text))n.replaceChildren(...opts);
 n.value=rows.some(([v])=>v===value)?value:'';
 return n.value;
}
function proof(){
 const entries=[...heard].sort();
 q('proof').dataset.heard=entries.join(',');
 t('proof',entries.length?'已完成试听：'+entries.map(e=>{const [id,scope]=e.split(':');return item(id)+' · '+scopes[scope];}).join('；')+'。不计为选曲或评分。':'尚无完整试听。');
}
function paint(){
 const focus=document.activeElement===c;projection=null;
 if(!forced.matches){
  c.hidden=false;
  try{projection=drawChoralRepertoireHall(c,study,{station,destination:next,viewpoint,view:viewpoint,
   selected,score:selected,visibleCard:visible,opened:[...opened],draft,
   focus:focus?sceneCursor:null,reducedMotion:reduced.matches});}catch{}
  if(projection?.available&&Array.isArray(projection.targets)){q('fallback').hidden=true;q('stage-keys').hidden=false;return;}
 }
 c.hidden=true;q('fallback').hidden=false;q('stage-keys').hidden=true;
 if(focus)q('station').focus({preventScroll:true});
}
function dossier(){
 const n=q('dossier'),s=paper(visible);
 if(!s){n.replaceChildren(p('p','先到曲目架，选一张谱卡再按翻阅。'));return;}
 const rows=[p('strong',s.label+'｜每小节 '+study.ticksPerBar+' 格')];
 for(const [part,name] of Object.entries(parts)){
  const list=p('ul','');
  for(const x of s[part]){
   const from=study.windows.find(w=>w.fromTick<=x.atTick&&x.atTick<w.toTick);
   const where=from?from.label+'第 '+(x.atTick-from.fromTick+1)+' 格':'总格 '+(x.atTick+1);
   list.append(p('li',where+'起 · '+note(x.midi)+' · 持续 '+(x.endTick-x.atTick)+' 格'));
  }
  rows.push(p('p',name),list);
 }
 n.replaceChildren(...rows);
}
function readout(){
 const n=q('draft');n.dataset.card=draft.card??'';n.dataset.window=draft.window??'';n.dataset.readCount=String(opened.size);
 n.replaceChildren(p('p','谱卡：'+item(draft.card)+' ｜ 引用：'+(bar(draft.window)?.label??'未选')));
}
function enable(){
 q('go').disabled=!next;
 q('read').disabled=station!=='shelves'||!selected||(visible===selected&&opened.has(selected));
 q('mode').disabled=station!=='stage'||!selected;
 q('play').disabled=station!=='stage'||!selected||!opened.has(selected)||pending||Boolean(handle);
 q('stop').disabled=!pending&&!handle;
 q('write').disabled=station!=='decision'||!choice||!windowId||(draft.card===choice&&draft.window===windowId);
 q('check').disabled=station!=='decision';
}
function refresh(){
 for(const id of Object.keys(stations))q(id+'-panel').hidden=station!==id;
 next=fill('station',routes[station].map(id=>[id,stations[id]]),'选择下一站，再确认到达',next);
 selected=fill('score',eligible().map(c=>[c.id,c.label]),station==='shelves'?'选择谱卡':'选择已翻阅的谱卡',selected);
 choice=fill('choice',study.cards.filter(c=>opened.has(c.id)).map(c=>[c.id,c.label]),'选择一张已阅谱卡',choice);
 windowId=fill('window',study.windows.map(w=>[w.id,w.label]),'选择引用小节',windowId);
 q('mode').value=mode;t('arrival','当前位置：'+stations[station]);
 dossier();readout();proof();enable();paint();
}
function resetResult(){const n=q('result');n.hidden=true;n.replaceChildren();delete n.dataset.pass;}
function invalidate(copy='已停止，本次不计完整试听。'){
 const was=Boolean(handle||pending);++sequence;pending=false;const h=handle;handle=null;h?.stop();
 if(was)clock('stopped',copy);return was;
}
function load(id){
 const s=getStudy(id);if(!s)return;
 invalidate();study=s;draft=emptyDraft(id);station='shelves';next=selected=visible=choice=windowId='';mode='mix';viewpoint='aisle';sceneCursor=null;opened=new Set();heard=new Set();
 const b=s.brief, span=x=>note(x.minMidi)+' 至 '+note(x.maxMidi);
 t('brief',s.title+'。本案声部写作区间：上声部 '+span(b.upper)+'，下声部 '+span(b.lower)+'。'+parts[b.entrant]+'须在'+parts[b.holder]+'已经持续时才新进入，同一小节内至少并行 '+b.minOverlapTicks+' 格；同时开始不算。不是现实的演唱建议。');
 for(const x of studies)x.setAttribute('aria-pressed',String(x.dataset.crhStudy===id));
 for(const x of views)x.setAttribute('aria-pressed',String(x.dataset.crhView===viewpoint));
 resetResult();clock('idle','尚未播放。');refresh();t('status','选一张谱卡，再明确翻阅。');
}
function select(kind,value){
 if(kind==='station'&&routes[station].includes(value)){
  next=value;q('station').value=next;sceneCursor={kind,value};enable();paint();t('status','已预选'+stations[value]+'。尚未移动。');
 }else if(kind==='score'&&eligible().some(x=>x.id===value)){
  if(value!==selected){const stopped=invalidate();selected=value;visible=opened.has(value)?value:'';if(!stopped)clock('idle','所选谱卡尚未开始试听。');}
  sceneCursor={kind,value};refresh();t('status','已选 '+item(value)+'；未翻阅新谱或写入选曲。');
 }
}
q('station').addEventListener('change',()=>{const v=q('station').value;if(v)select('station',v);else{next='';enable();paint();}});
q('score').addEventListener('change',()=>{const v=q('score').value;if(v)select('score',v);else{invalidate();selected=visible='';refresh();}});
q('go').addEventListener('click',()=>{
 if(!routes[station].includes(next))return;
 const was=invalidate('已经离开试听台，本次不计完整试听。');
 station=next;next='';sceneCursor=null;refresh();q('arrival').focus();
 if(!was)clock('idle','选已翻阅的谱卡后，可在试听台手动播放。');t('status','已到达'+stations[station]+'。');
});
q('read').addEventListener('click',()=>{
 if(station!=='shelves'||!paper(selected))return;
 opened.add(selected);visible=selected;refresh();t('status','已翻阅 '+item(selected)+'。没有试听或写入。');
});
q('mode').addEventListener('change',()=>{
 const v=q('mode').value;if(station!=='stage'||!Object.hasOwn(scopes,v)||v===mode)return;
 invalidate('已停止旧试听，新的声部不会自动开始。');mode=v;enable();
});
q('play').addEventListener('click',async()=>{
 if(station!=='stage'||pending||handle||!opened.has(selected))return;
 const take=selected,scope=mode,token=++sequence,plan=auditionPlan(study.id,take,scope),A=globalThis.AudioContext??globalThis.webkitAudioContext;
 if(!A||!plan){clock('unavailable','不能试听；仍可通过原谱的分声部音符时间完成选曲。');return;}
 document.dispatchEvent(new CustomEvent('overtone-choral-audition',{detail:'hall'}));
 pending=true;clock('pending','准备试听。');enable();
 try{
  if(!ctx||ctx.state==='closed'){
   ctx=new A({latencyHint:'interactive'});const instance=ctx;
   instance.addEventListener?.('statechange',()=>{if(ctx===instance&&handle&&instance.state!=='running'){invalidate('设备中断了播放，本次不计完整试听。');enable();}});
  }
  if(ctx.state!=='running')await ctx.resume();
  if(token!==sequence)return;
  if(ctx.state!=='running')throw Error('audio not running');
  pending=false;
  handle=scheduleChoralRepertoire(ctx,plan,{onEnd:reason=>{
   if(reason!=='ended'||token!==sequence)return;
   handle=null;heard.add(take+':'+scope);proof();clock('complete',item(take)+' · '+scopes[scope]+'已播完。');enable();
  }});
  if(!handle)throw Error('invalid score plan');
  clock('playing','正在试听 '+item(take)+' · '+scopes[scope]+'。');enable();
 }catch{
  if(token!==sequence)return;
  invalidate();clock('unavailable','没有成功播放；可重试或核对书面分声部。');enable();
 }
});
document.addEventListener('overtone-choral-audition',e=>{if(e.detail==='register'&&invalidate('附室另行试听；主厅已停止。'))enable();});
q('stop').addEventListener('click',()=>{invalidate();enable();});
q('choice').addEventListener('change',()=>{const v=q('choice').value;if(choice!==v){choice=v;windowId='';q('window').value='';enable();}});
q('window').addEventListener('change',()=>{windowId=q('window').value;enable();});
q('write').addEventListener('click',()=>{
 if(station!=='decision'||!opened.has(choice)||!bar(windowId))return;
 const pick=update(study.id,draft,{type:'card',value:choice});
 const d=pick&&update(study.id,pick,{type:'window',value:windowId});
 if(!d)return;
 draft=d;resetResult();readout();enable();paint();t('status','已写谱卡和引用小节；尚未核对。');
});
q('check').addEventListener('click',()=>{
 if(station!=='decision')return;
 const r=grade(study.id,draft),n=q('result');if(!r)return;
 const rows=[p('p',r.passed?'通过：谱卡与引用均符合本案写作区间和进入条件。':r.complete?'再核对声部区间、独立进入和具体引用。':'先写入谱卡及引用小节。')];
 for(const [k,label] of Object.entries({upper:'上声部区间',lower:'下声部区间',independent:'同小节独立进入',window:'所引用的小节'})){
  const line=p('p',label+'：'+(r[k]?'符合':'待复核'));line.dataset.criterion=k;line.dataset.ok=String(Boolean(r[k]));rows.push(line);
 }
 if(r.passed){
  const range=bar(draft.window),work=evidence(study.id,draft.card).witnesses.find(x=>x.windowId===draft.window);
  if(work)rows.push(p('p',range.label+'第 '+(work.entrantAtTick-range.fromTick+1)+' 格：'+parts[study.brief.entrant]+'进入，'+parts[study.brief.holder]+'仍在持续；同小节重叠 '+work.overlapTicks+' 格。'));
 }
 rows.push(p('p','只验本次虚构简报，不对真实学生、合唱或课程下结论。'));
 n.replaceChildren(...rows);n.hidden=false;n.dataset.pass=String(r.passed);n.focus();
});
q('reset').addEventListener('click',()=>load(study.id));
c.addEventListener('click',event=>{
 if(!projection||!event.isTrusted||event.button!==0)return;
 const r=c.getBoundingClientRect(),hit=hitChoralRepertoireHall(projection,event.clientX-r.left-c.clientLeft,event.clientY-r.top-c.clientTop);
 if(hit)select(hit.kind,hit.value);
});
c.addEventListener('keydown',event=>{
 if(event.altKey||event.ctrlKey||event.metaKey||!['ArrowLeft','ArrowRight'].includes(event.key))return;
 const items=projection?.targets?.filter(t=>t.kind==='station'?routes[station].includes(t.value):t.kind==='score'&&eligible().some(x=>x.id===t.value))??[];
 if(!items.length)return;
 const i=items.findIndex(t=>t.kind===sceneCursor?.kind&&t.value===sceneCursor?.value),step=event.key==='ArrowRight'?1:-1;
 const next=items[i<0?(step>0?0:items.length-1):(i+step+items.length)%items.length];
 event.preventDefault();select(next.kind,next.value);
});
c.addEventListener('focus',paint);c.addEventListener('blur',paint);
for(const b of studies)b.addEventListener('click',()=>{if(b.dataset.crhStudy!==study.id)load(b.dataset.crhStudy);});
for(const b of views)b.addEventListener('click',()=>{viewpoint=b.dataset.crhView;for(const x of views)x.setAttribute('aria-pressed',String(x===b));paint();});
for(const m of [forced,reduced])m.addEventListener?.('change',paint);
if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(c.parentElement);
else window.addEventListener('resize',paint);
function quit(){if(invalidate('离开页面已停止。'))enable();}
document.addEventListener('visibilitychange',()=>{if(document.hidden)quit();});
window.addEventListener('pagehide',quit);
window.addEventListener('pageshow',e=>{if(e.persisted)load('guide');});
load('guide');
