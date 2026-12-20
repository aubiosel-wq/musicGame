import {getStudy,emptyDraft,update,grade,auditionPlan} from './english-source-counterclaim-model.js';
import {createEnglishSourceTransport} from './english-source-counterclaim-audio.js';
import {projectEnglishSourceCounterclaim,drawEnglishSourceCounterclaim,hitEnglishSourceCounterclaim} from './english-source-counterclaim-scene.js';

const $=id=>document.getElementById('esc-'+id);
const text=(id,value)=>{const el=$(id);if(el&&el.textContent!==value)el.textContent=value;};
const canvas=$('canvas'),visual=$('visual-only'),forced=matchMedia('(forced-colors: active)'),motion=matchMedia('(prefers-reduced-motion: reduce)');
const cases=[...document.querySelectorAll('[data-esc-case]')];
let ctx;try{ctx=canvas.getContext('2d');}catch{}
let caseId,study,draft,station,destination,openedDocument,active=null,epoch=0,frame=0,clockMs=null,projection;
let receipts=new Map();
const audio=createEnglishSourceTransport(()=>{if(active){stop();text('audio-status','呈现中断；本次不记。');}});
const quoteIds=new Set(['quoteA','quoteCondition','quoteModal']);
const claimKeys=['support','counter','window','reason','limit'];
const picker={source:'source',anchor:'anchor',quote:'excerpt',sample:'sample',window:'window',support:'support',counter:'counter',reason:'reason',limit:'cap'};
const value=name=>$(picker[name]??name)?.value||null;
const m=n=>Number.isFinite(n)?n+' 毫秒':'未检查';
const op=(items=[])=>[new Option('未选择',''),...items.map(e=>new Option(e.label??e.text??e.id,e.id))];
function paint(){
 if(canvas.hidden||!ctx||!study)return;
 const r=canvas.getBoundingClientRect(),w=Math.round(r.width),h=Math.round(r.height);
 if(w<2||h<2)return;
 const s=Math.min(Math.max(devicePixelRatio||1,1),1.5,1280/w);
 if(canvas.width!==Math.round(w*s)||canvas.height!==Math.round(h*s)){canvas.width=Math.round(w*s);canvas.height=Math.round(h*s);}
 ctx.setTransform(s,0,0,s,0,0);
 const recent=receipts.get(value('sample'));
 const visiblePlan=active?.plan??(recent?auditionPlan(caseId,value('sample')):null);
 const view={station,destination,allowedStations:['source','review'],openedDocument,quoteId:value('quote'),anchor:value('anchor'),sampleId:value('sample'),windowId:value('window'),visiblePlan,draft,clockMs,camera:$('camera')?.value??'side',focus:document.activeElement?.id??''};
 projection=projectEnglishSourceCounterclaim(w,h,study,view);drawEnglishSourceCounterclaim(ctx,projection,study,view);
}
function syncPassage(){
 const area=$('passage'),link=$('source-link');area.replaceChildren();
 if(link){link.hidden=openedDocument!=='print-6';if(link.hidden)link.removeAttribute('href');else link.href=study.citation.leaf;}
 if(!openedDocument){area.textContent='尚未打开一份文本。';return;}
 const doc=study.documents.find(x=>x.id===openedDocument);
 if(!doc)return;
 const p=document.createElement('p');p.textContent=doc.description;area.append(p);
 if(openedDocument!=='print-6')return;
 const list=document.createElement('ol');
 for(const quote of study.quotes){
  const li=document.createElement('li');
  const q=document.createElement('q');q.lang='en';q.textContent=quote.text;
  li.append(document.createTextNode(quote.id.toUpperCase()+' · '+quote.section+' '),q);list.append(li);
 }
 area.append(list);
}
function visibleTimeline(){
 const area=$('event-timeline');if(!area)return;
 const clip=value('sample'),plan=active?.plan??(receipts.get(clip)?.mode===visual.checked?auditionPlan(caseId,clip):null);
 const key=plan?caseId+':'+plan.clip:'';
 if(area.dataset.sample===key)return;
 area.dataset.sample=key;area.replaceChildren();
 if(!plan){area.textContent='选定样本并明确呈现后，才显示实际事件。';return;}
 const list=document.createElement('ol');
 for(const e of plan.events){
  const li=document.createElement('li'),drop=e.gainDrop;
  Object.assign(li.dataset,{startMs:e.atMs,endMs:e.endMs,midi:e.midi});
  let detail='';
  if(drop){Object.assign(li.dataset,{gainDropStart:drop.fromMs,gainDropEnd:drop.toMs,gainDropTo:drop.gain});
   detail='；数字电平在 '+m(drop.fromMs)+' 至 '+m(drop.toMs)+' 从 '+e.gain+' 变为 '+drop.gain;}
  li.textContent=m(e.atMs)+' 至 '+m(e.endMs)+'：音高号 '+e.midi+'，数字电平 '+e.gain+detail+'。';
  list.append(li);
 }
 area.append(list);
}
function proof(){
 const a=receipts.get(draft.support),b=receipts.get(draft.counter);
 const ready=Boolean(a&&b&&a.mode===b.mode&&a.mode===visual.checked);
 $('check').disabled=Boolean(active)||!ready||!grade(caseId,draft)?.complete;
 $('stop').disabled=!active;
 $('play').disabled=!value('sample')||Boolean(active);
 const labels=[...receipts].map(([id,r])=>id+'（'+(r.mode?'视觉呈现':'软件试听')+'）');
 text('proof',labels.length?'本案已完成：'+labels.join('、')+'。':'尚无本案呈现凭据。');
 visibleTimeline();
}
function render(){
 const root=$('source-panel');root.hidden=station!=='source';$('review-panel').hidden=station!=='review';
 $('write-source').disabled=!openedDocument||openedDocument!==value('source')||draft.source===openedDocument;
 $('write-citation').disabled=openedDocument!=='print-6'||value('source')!=='print-6'||draft.source!=='print-6'||!value('quote')||!quoteIds.has(value('anchor'));
 $('write-claim').disabled=!claimKeys.every(value);
 const chosen=[draft.source,...study.quoteFields.map(f=>draft[f.id]),...claimKeys.map(k=>draft[k])].filter(Boolean);
 text('draft',chosen.length?'已写：'+chosen.join(' · '):'尚未写入。');
 proof();paint();
}
function stop(repaint=true){epoch++;cancelAnimationFrame(frame);active=null;clockMs=null;audio.stop();text('event-clock','时间尺待命。');if(repaint&&draft){proof();paint();}}
function clearResult(){const r=$('result');r.hidden=true;r.replaceChildren();delete r.dataset.passed;}
function choose(id){
 study=getStudy(id);if(!study)return;
 stop(false);caseId=id;draft=emptyDraft(id);station=destination='source';openedDocument=null;receipts=new Map();
 for(const x of cases)x.setAttribute('aria-pressed',String(x.dataset.escCase===id));
 $('station').value='source';
 for(const [key,items] of [['source',study.documents],['anchor',study.quoteFields],['excerpt',[]],['sample',study.clips],['support',study.clips],['counter',study.clips],['window',study.windows.map(w=>({...w,label:w.id.toUpperCase()+' · 第 '+w.measure+' 小节 · '+m(w.startMs)+' 至 '+m(w.endMs)}))],['reason',study.reasons],['cap',study.limits]])$(key).replaceChildren(...op(items));
 text('arrival','已在原文桌。');
 text('audio-status','尚未播放。');
 text('status',study.brief);
 clearResult();syncPassage();render();
}
function setDraft(next){
 if(!next||next===draft)return;
 draft=next;clearResult();render();
}
function aim(name,v){
 const sel=$(picker[name]??name);
 if(!sel||!Array.from(sel.options).some(o=>o.value===String(v)))return;
 sel.value=v;sel.dispatchEvent(new Event('change',{bubbles:true}));
}
function stageAction(hit){
 if(!hit)return;
 const name={station:'station',quote:'quote',sample:'sample',window:'window'}[hit.kind];
 if(name)aim(name,hit.value);
}
function advance(run){
 if(active!==run)return;
 const t=run.clock();
 if(document.hidden||!Number.isFinite(t)){stop();text('audio-status','呈现中断；本次不记。');return;}
 if(t>=run.plan.durationMs){
  const ok=run.required.every(i=>run.seen.has(i))&&run.windows.every(w=>run.seenWindows.has(w.id));
  if(ok)receipts.set(run.plan.clip,{mode:run.visual});
  stop();text('audio-status',ok?'本样本已完整呈现。':'未见证整段样本，本次不记。');return;
 }
 for(const [i,w] of run.plan.events.entries())if(t>=w.atMs&&t<w.endMs)run.seen.add(i);
 for(const w of run.windows)if(t>=w.startMs+5&&t<w.endMs-5)run.seenWindows.add(w.id);
 clockMs=Math.max(0,t);text('event-clock',t<0?'等待原定起音。':'已到 '+Math.floor(clockMs/50)*50+' 毫秒。');paint();frame=requestAnimationFrame(()=>advance(run));
}
async function play(){
 const p=auditionPlan(caseId,value('sample'));
 if(!p)return;
 stop();const token=epoch;
 const run=active={plan:p,visual:visual.checked,required:p.events.map((_,i)=>i),seen:new Set(),windows:study.windows,seenWindows:new Set()};
 proof();text('audio-status',run.visual?'正在仅看时间图；不创建声响。':'正在开启合成试听。');
 try{
  if(run.visual){const t0=performance.now();run.clock=()=>performance.now()-t0;}
  else{const handle=await audio.start(p);if(active!==run||epoch!==token)return;if(!handle)throw Error('Audio unavailable');run.clock=handle.elapsedMs;}
  advance(run);
 }catch{if(active===run){stop();text('audio-status','声音不可用；可重试，或明确切换为仅看时间图。');}}
}
function check(){
 if($('check').disabled)return;
 const score=grade(caseId,draft),r=$('result'),h=document.createElement('h3'),ul=document.createElement('ul');
 h.tabIndex=-1;h.textContent=score.passed?'所引原文与本次对照吻合':'证据链需要修订';
 for(const [k,label] of [['source','证本身份'],['quote','相关原文'],['support','支持样本'],['counter','对照样本'],['window','对照时间窗'],['reason','可以听／看的差别'],['limit','结论边界']]){
  const li=document.createElement('li');li.textContent=label+'：'+(score[k]?'吻合':'需复查');ul.append(li);
 }
 const s=document.createElement('p');s.textContent='这里验证原句支持什么、合成示例有什么，不评价历史实演、现实听众感受或语言水平。';
 r.replaceChildren(h,ul,s);r.hidden=false;r.dataset.passed=String(score.passed);h.focus();
}
$('station').addEventListener('change',()=>{destination=value('station');paint();});
$('go').addEventListener('click',()=>{if(!['source','review'].includes(destination))return;const moving=station!==destination;if(active&&moving){stop(false);text('audio-status','已换工作台；未完成的呈现不记。');}station=destination;text('arrival',station==='source'?'已在原文桌。':'已在核实桌。');render();if(moving)$('arrival').focus();});
$('source').addEventListener('change',()=>{openedDocument=null;$('excerpt').replaceChildren(...op());syncPassage();render();});
$('read').addEventListener('click',()=>{
 if(!study.documents.some(d=>d.id===value('source')))return;
 openedDocument=value('source');$('excerpt').replaceChildren(...op(openedDocument==='print-6'?study.quotes.map(q=>({id:q.id,label:q.id.toUpperCase()+' · '+q.section})):[]));syncPassage();render();
});
$('write-source').addEventListener('click',()=>{
 if($('write-source').disabled)return;
 let next=update(caseId,draft,{field:'source',value:openedDocument});
 if(next!==draft)for(const f of study.quoteFields)next=update(caseId,next,{field:f.id,value:null});
 setDraft(next);
});
$('write-citation').addEventListener('click',()=>{if(!$('write-citation').disabled)setDraft(update(caseId,draft,{field:value('anchor'),value:value('quote')}));});
$('write-claim').addEventListener('click',()=>{
 if($('write-claim').disabled)return;
 let next=draft;for(const field of claimKeys)next=update(caseId,next,{field,value:value(field)});setDraft(next);
});
$('sample').addEventListener('change',()=>{if(active&&active.plan.clip!==value('sample')){stop(false);text('audio-status','已换样本；未完成的呈现不记。');}render();});
for(const key of ['anchor','excerpt','support','counter','window','reason','cap','camera'])$(key)?.addEventListener('change',render);
$('play').addEventListener('click',()=>void play());
$('stop').addEventListener('click',()=>{stop();text('audio-status','已停止，未完成的呈现不记。');});
$('check').addEventListener('click',check);
$('reset').addEventListener('click',()=>choose(caseId));
visual.addEventListener('change',()=>{stop(false);receipts=new Map();clearResult();render();});
for(const b of cases)b.addEventListener('click',()=>{if(b.dataset.escCase!==caseId)choose(b.dataset.escCase);});
canvas.addEventListener('click',e=>{const r=canvas.getBoundingClientRect();if(projection)stageAction(hitEnglishSourceCounterclaim(projection,e.clientX-r.left,e.clientY-r.top));});
function hide(){if(active){stop();text('audio-status','离开时已停止；未完成的呈现不记。');}}
function prefs(){
 const hadFocus=document.activeElement===canvas, available=Boolean(ctx&&!forced.matches);
 canvas.hidden=!available;canvas.tabIndex=available?0:-1;
 canvas.setAttribute('aria-hidden',String(!available));$('fallback').hidden=available;
 if($('stage-keys'))$('stage-keys').hidden=!available;
 const shell=$('stage-shell');if(shell){shell.dataset.visual=available?'canvas':'native';shell.dataset.renderer=shell.dataset.visual;shell.dataset.ready='true';shell.setAttribute('aria-busy','false');}
 text('visual-status',available?'场景已就绪；同样操作可用原生控件。':'原生控件已就绪；可读取完整时间表。');
 if(hadFocus&&!available){const heading=$('stage-title');heading?.focus({preventScroll:true});}
 paint();
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)hide();});
window.addEventListener('pagehide',hide);
forced.addEventListener('change',prefs);motion.addEventListener('change',paint);
if(ctx&&typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas);
prefs();choose('guide');
