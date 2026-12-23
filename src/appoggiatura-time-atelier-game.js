import {getStudy,emptyDraft,update,grade,auditionPlan} from './appoggiatura-time-atelier-model.js';
import {scheduleAppoggiaturaTime} from './appoggiatura-time-atelier-audio.js';
import {drawAppoggiaturaTimeAtelier,hitAppoggiaturaTimeAtelier} from './appoggiatura-time-atelier-scene.js';

const q=id=>document.getElementById('ata-'+id), canvas=q('canvas');
const cases=[...document.querySelectorAll('[data-ata-study]')],cams=[...document.querySelectorAll('[data-ata-view]')];
const forced=matchMedia('(forced-colors: active)'),reduce=matchMedia('(prefers-reduced-motion: reduce)');
const stations={score:'原谱台',divide:'分时台',review:'回听席'};
const boundaries={start:'倚音开始',resolve:'解决到主音',end:'主音结束'};
const criteria={ownerStart:'从书写主音处开始',ownerEnd:'保留书写主音终点',split:'本练习要求的时值比例',
 priorPreserved:'保留前一音',attack:'有新的倚音起音',bassAnchor:'倚音仍与固定低音对齐'};
const perf={before:'未加倚音的原谱',draft:'实际写下的草稿'};
const scopes={mix:'旋律与固定低音',melody:'单独旋律'};
const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const pitch=m=>names[m%12]+(Math.floor(m/12)-1);
const p=(tag,v)=>Object.assign(document.createElement(tag),{textContent:v});
const t=(id,v)=>{const node=q(id);if(node.textContent!==v)node.textContent=v;};
const tick=v=>Number.isInteger(v)?('时点 '+v):'未写';
let study,draft,station,next,opened,boundary,pendingTick,join,mode,heard,camera,cursor,projection,painting=false;
let context,handle,awaiting=false,serial=0,animation=null,clockTick=null,trillPanel;
const roomMute=q('muted');
try{roomMute.checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* Preference is optional. */}
const allowed=()=>station==='score'?(opened?['divide']:[]):station==='divide'?['score','review']:['divide'];
const selectedJoin=id=>study.joinOptions.find(x=>x.id===id);
const validTick=n=>Number.isInteger(n)&&n>=1&&n<=study.ending.start;
function fill(id,items,label,value){
 const n=q(id),opts=[new Option(label,''),...items.map(([k,label])=>new Option(label,String(k)))];
 if(n.options.length!==opts.length||opts.some((o,i)=>n.options[i]?.text!==o.text||n.options[i]?.value!==o.value))n.replaceChildren(...opts);
 n.value=value??'';
}
function source(){
 const n=q('reference'),links=p('ul','');
 for(const [name,url] of [['羽管键琴本科计划',study.source.course],['C. P. E. Bach · 此处分时规则',study.source.rule],
 ['关于提前占前一音的说明',study.source.borrowing],['关于适用边界和例外',study.source.exceptions]]){
  const a=p('a',name),li=p('li','');Object.assign(a,{href:url,target:'_blank',rel:'noopener noreferrer'});li.append(a);links.append(li);
 }
 n.replaceChildren(p('p','这是指定书面规则的原创练习，不模拟实际历史演奏。'),links);
}
function note(n){return pitch(n.midi)+'（时点 '+n.start+'–'+n.end+'）';}
function readout(){
 const n=q('score');
 if(!opened){n.replaceChildren(p('p','请先按“打开原谱时间”，不自动播放。'));return;}
 const bass=study.bass.map(note).join('、');
 n.replaceChildren(p('p','原谱：'+note(study.prior)+' → '+note(study.owner)+' → '+note(study.ending)+'。'),
  p('p','主音前写了小音符 '+pitch(study.owner.graceMidi)+'。原低音时轴：'+bass+'。'),
  p('p','拍号 '+study.meter+'；每格 '+study.tickMs+' 毫秒。'+study.brief));
}
function currentPlan(){return opened?auditionPlan(study.id,draft,'mix'):null;}
function draftView(){
 const n=q('draft');
 Object.assign(n.dataset,{start:draft.start??'',resolve:draft.resolve??'',end:draft.end??'',join:draft.join??'',read:String(opened)});
 n.replaceChildren(p('p',Object.entries(boundaries).map(([k,label])=>label+'：'+tick(draft[k])).join('；')+'。'),
  p('p','起音方式：'+(selectedJoin(draft.join)?.label??'未写')+'。'));
 const plan=currentPlan();
 if(!plan){n.append(p('p','尚无可按顺序播放的草稿。'));return;}
 const list=p('ul','');
 for(const e of plan.events.filter(x=>x.voice==='melody')){
  const from=(e.atMs-80)/study.tickMs,to=(e.endMs-80)/study.tickMs;
  list.append(p('li',pitch(e.midi)+'：时点 '+from+'–'+to+'。'));
 }
 n.append(list);
}
function proof(){
 const all=[...heard].sort();q('proof').dataset.heard=all.join(',');
 t('proof',all.length?'已完整回听：'+all.map(s=>{const [type,scope]=s.split(':');return perf[type]+' · '+scopes[scope];}).join('；')+'。这不是判分凭证。':'暂无完整回听。');
}
function enable(){
 q('go').disabled=!allowed().includes(next);
 q('read').disabled=station!=='score'||opened;
 q('write').disabled=station!=='divide'||!boundary||!validTick(pendingTick)||draft[boundary]===pendingTick;
 q('clear').disabled=station!=='divide'||!boundary||draft[boundary]===null;
 q('write-join').disabled=station!=='divide'||!selectedJoin(join)||draft.join===join;
 q('mode').disabled=station!=='review';
 q('play-before').disabled=station!=='review'||!opened||awaiting||Boolean(handle);
 q('play-draft').disabled=station!=='review'||!currentPlan()||awaiting||Boolean(handle);
 q('stop').disabled=!awaiting&&!handle;
 q('check').disabled=station!=='review';
}
function ready(kind){
 const n=q('stage-shell'),v=q('visual-status');
 if(n){n.dataset.renderer=kind;n.dataset.ready='true';}
 if(v){v.hidden=true;v.setAttribute('aria-busy','false');}
}
function paint(){
 if(painting||!study)return;
 painting=true;
 try{
  const hasFocus=document.activeElement===canvas;projection=null;
  if(!forced.matches){
   canvas.hidden=false;
   try{projection=drawAppoggiaturaTimeAtelier(canvas,study,{station,destination:next,allowedStations:allowed(),opened,
    boundary,pendingTick,draft,plan:currentPlan(),clockTick,camera,focus:hasFocus?cursor:null});}catch{}
   if(projection?.available&&Array.isArray(projection.targets)){
    canvas.tabIndex=0;canvas.removeAttribute('aria-hidden');q('fallback').hidden=true;q('stage-keys').hidden=false;ready('canvas');return;
   }
  }
  if(hasFocus)q('station').focus({preventScroll:true});
  canvas.hidden=true;canvas.tabIndex=-1;canvas.setAttribute('aria-hidden','true');
  q('fallback').hidden=false;q('stage-keys').hidden=true;ready('native');
 }finally{painting=false;}
}
function refresh(){
 for(const id of Object.keys(stations))q(id+'-panel').hidden=station!==id;
 if(!allowed().includes(next))next=null;
 fill('station',allowed().map(id=>[id,stations[id]]),'预选工作台，再确认到达',next);
 fill('boundary',Object.entries(boundaries),'选择要写的时点',boundary);
 fill('tick',boundary?Array.from({length:study.ending.start},(_,i)=>[i+1,tick(i+1)]):[],'预选时点',pendingTick);
 fill('join',study.joinOptions.map(o=>[o.id,o.label]),'预选起音方式',join);
 q('mode').value=mode;
 t('arrival','当前位置：'+stations[station]);readout();draftView();proof();enable();paint();
}
function clearResult(){const n=q('result');n.hidden=true;n.replaceChildren();delete n.dataset.pass;}
function phase(id,v){q('audio-status').dataset.state=id;t('audio-status',v);}
function stopClock(){
 if(animation!==null)cancelAnimationFrame(animation);animation=null;
 const visible=clockTick!==null;clockTick=null;if(visible)paint();
}
function stop(v='已停止，本次不计完整回听。'){
 const who=handle,active=awaiting||Boolean(who);serial++;handle=null;awaiting=false;who?.stop();stopClock();
 if(active)phase('stopped',v);return active;
}
function load(id){
 const s=getStudy(id);if(!s)return;
 stop();study=s;draft=emptyDraft(id);station='score';next=boundary=pendingTick=join=cursor=null;camera='side';mode='mix';opened=false;heard=new Set();
 for(const n of cases)n.setAttribute('aria-pressed',String(n.dataset.ataStudy===id));
 for(const n of cams)n.setAttribute('aria-pressed',String(n.dataset.ataView===camera));
 t('brief',s.title+'。把小音符放进书面时值所允许的位置。');source();clearResult();phase('idle','尚未播放。');refresh();t('status','先选择明确读原谱。');
}
function select(kind,value){
 if(kind==='station'&&allowed().includes(value)){
  next=value;cursor={kind,value};q('station').value=value;enable();paint();t('status','已预选下一站，尚未到达。');
 }else if(kind==='boundary'&&station==='divide'&&Object.hasOwn(boundaries,value)){
  boundary=value;pendingTick=draft[boundary];cursor={kind,value};refresh();t('status','已选时点类型，未写入。');
 }else if(kind==='step'&&station==='divide'&&boundary&&['prev','next'].includes(value)){
  pendingTick=Math.min(study.ending.start,Math.max(1,(pendingTick??1)+(value==='next'?1:-1)));
  q('tick').value=String(pendingTick);cursor={kind,value};enable();paint();t('status','时点 '+pendingTick+' 仅是预选。');
 }
}
q('station').addEventListener('change',()=>{const v=q('station').value;if(v)select('station',v);else{next=null;enable();paint();}});
q('go').addEventListener('click',()=>{
 if(!allowed().includes(next))return;
 stop('离开回听席，未计入本次回听。');station=next;next=cursor=null;
 refresh();q('arrival').focus();t('status','已到达 '+stations[station]+'。');
});
q('read').addEventListener('click',()=>{
 if(station!=='score'||opened)return;
 opened=true;refresh();q('score').focus();t('status','原谱已打开，没有自动播放。');
});
q('boundary').addEventListener('change',()=>{
 const v=q('boundary').value;if(v)select('boundary',v);else{boundary=pendingTick=cursor=null;refresh();}
});
q('tick').addEventListener('change',()=>{
 const v=q('tick').value;pendingTick=v===''?null:Number(v);enable();paint();
});
q('join').addEventListener('change',()=>{join=q('join').value||null;enable();});
function write(type,value){
 if(station!=='divide'||draft[type]===value)return;
 const updated=update(study.id,draft,{type,value});if(!updated)return;
 stop('已改草稿，之前的草稿试听失效。');
 for(const key of [...heard])if(key.startsWith('draft:'))heard.delete(key);
 draft=updated;clearResult();refresh();t('status','已更新草稿，不会自动回听或核对。');
}
q('write').addEventListener('click',()=>{if(boundary&&validTick(pendingTick))write(boundary,pendingTick);});
q('clear').addEventListener('click',()=>{if(boundary){pendingTick=null;write(boundary,null);}});
q('write-join').addEventListener('click',()=>{if(selectedJoin(join))write('join',join);});
q('mode').addEventListener('change',()=>{
 const v=q('mode').value;if(station!=='review'||!Object.hasOwn(scopes,v)||mode===v)return;
 stop('换回听范围后停止原播放。');mode=v;enable();
});
function reference(scope){
 const event=(voice,n)=>({voice,midi:n.midi,hz:440*2**((n.midi-69)/12),atMs:80+n.start*study.tickMs,
   endMs:80+n.end*study.tickMs,wave:'sine',gain:.09,attackMs:10,releaseMs:24});
 const events=[...[study.prior,study.owner,study.ending].map(n=>event('melody',n)),
   ...(scope==='mix'?study.bass.map(n=>event('bass',n)):[])];
 events.sort((a,b)=>a.atMs-b.atMs||Number(a.voice==='melody')-Number(b.voice==='melody'));
 return {caseId:study.id,scope,durationMs:160+study.ticks*study.tickMs,events};
}
function drawClock(){
 animation=null;if(!handle||reduce.matches){clockTick=null;return;}
 const phase=(context.currentTime-handle.start)*1000-80;
 clockTick=phase>=0&&phase<study.ticks*study.tickMs?phase/study.tickMs:null;
 paint();animation=requestAnimationFrame(drawClock);
}
function sharedContext(){
 const A=globalThis.AudioContext??globalThis.webkitAudioContext;
 if(!A)return null;
 if(!context||context.state==='closed'){
  context=new A({latencyHint:'interactive'});const own=context;
  own.addEventListener?.('statechange',()=>{
   if(context!==own||own.state==='running')return;
   if(handle){stop('设备中断播放。');enable();}
   trillPanel?.interruptActive();
  });
 }
 return context;
}
async function play(type){
 if(station!=='review'||!opened||awaiting||handle)return;
 const scope=mode,plan=type==='before'?reference(scope):auditionPlan(study.id,draft,scope);
 const A=globalThis.AudioContext??globalThis.webkitAudioContext,token=++serial;
 if(!A||!plan){phase('unavailable','草稿还不能播放；可先核对顺序。');return;}
 if(roomMute.checked){phase('muted','本房已静音，仍可核对书面分时。');return;}
 trillPanel?.stop('已切换到原倚音分时台的试听。');
 awaiting=true;phase('pending','准备回听。');enable();
 try{
  const ctx=sharedContext();
  if(ctx.state!=='running')await ctx.resume();
  if(token!==serial)return;
  if(context.state!=='running')throw Error('AudioContext not running');
  awaiting=false;handle=scheduleAppoggiaturaTime(context,plan,{onEnd(r){
   if(r!=='ended'||token!==serial)return;
   handle=null;stopClock();heard.add(type+':'+scope);proof();phase('complete',perf[type]+'回听结束。');enable();
  }});
  if(!handle)throw Error('Unplayable schedule');
  if(!reduce.matches)animation=requestAnimationFrame(drawClock);
  phase('playing','正在回听 '+perf[type]+'。');enable();
 }catch{if(token===serial){stop();phase('unavailable','暂不能播放；原谱和草稿的文字核对仍可用。');enable();}}
}
q('play-before').addEventListener('click',()=>play('before'));
q('play-draft').addEventListener('click',()=>play('draft'));
q('stop').addEventListener('click',()=>{stop();enable();});
roomMute.addEventListener('change',()=>{
 if(roomMute.checked){if(stop())phase('muted','本房已静音，试听已停止。');enable();}
});
q('check').addEventListener('click',()=>{
 if(station!=='review')return;
 const g=grade(study.id,draft),n=q('result');
 const head=g.passed?'通过这份书面分时练习。':g.valid?'请逐项复核。':g.complete?'起点、解决点与终点没有形成可播放顺序。':'请写齐三个时点与起音方式。';
 const rows=[p('p',head)];
 for(const [key,label] of Object.entries(criteria)){
  const line=p('p',label+'：'+(g[key]?'符合':'待复核'));Object.assign(line.dataset,{criterion:key,ok:String(g[key])});rows.push(line);
 }
 rows.push(p('p','只核对这两份历史规则示例的写法，不评价真实演奏。'));
 n.replaceChildren(...rows);n.hidden=false;n.dataset.pass=String(g.passed);n.focus();
});
q('reset').addEventListener('click',()=>load(study.id));
canvas.addEventListener('click',e=>{
 if(!projection||!e.isTrusted||e.button!==0)return;
 const rect=canvas.getBoundingClientRect();
 if(rect.width!==projection.w||rect.height!==projection.h)return;
 const h=hitAppoggiaturaTimeAtelier(projection,e.clientX-rect.left-canvas.clientLeft,e.clientY-rect.top-canvas.clientTop);
 if(h)select(h.kind,h.value);
});
canvas.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||!['ArrowLeft','ArrowRight','Enter',' '].includes(e.key))return;
 const options=projection?.targets??[];if(!options.length)return;
 const i=options.findIndex(x=>x.kind===cursor?.kind&&x.value===cursor?.value);
 if(e.key==='Enter'||e.key===' '){
  if(i<0||e.repeat)return;e.preventDefault();const x=options[i];select(x.kind,x.value);return;
 }
 const d=e.key==='ArrowRight'?1:-1,pick=options[i<0?(d>0?0:options.length-1):(i+d+options.length)%options.length];
 e.preventDefault();cursor={kind:pick.kind,value:pick.value};paint();
});
canvas.addEventListener('focus',paint);canvas.addEventListener('blur',paint);
for(const n of cases)n.addEventListener('click',()=>{if(n.dataset.ataStudy!==study.id)load(n.dataset.ataStudy);});
for(const n of cams)n.addEventListener('click',()=>{camera=n.dataset.ataView;for(const b of cams)b.setAttribute('aria-pressed',String(b===n));paint();});
forced.addEventListener?.('change',paint);reduce.addEventListener?.('change',()=>{if(reduce.matches)stopClock();else paint();});
if(typeof ResizeObserver==='function'){
 let resizeFrame=null;
 new ResizeObserver(()=>{
  // Updating canvas visibility can change the measured stage. Never do that
  // from inside observer delivery, where WebKit reports a resize cycle.
  if(resizeFrame===null)resizeFrame=requestAnimationFrame(()=>{resizeFrame=null;paint();});
 }).observe(canvas.parentElement);
}else window.addEventListener('resize',paint);
function quit(){if(stop('页面不在前台，回听已停止。'))enable();}
document.addEventListener('visibilitychange',()=>{if(document.hidden)quit();});
window.addEventListener('pagehide',quit);
window.addEventListener('pageshow',e=>{if(e.persisted)load('guide');});
load('guide');


// The optional score desk is loaded only when its native disclosure is opened.
const trillRoom=document.getElementById('trn-room'),trillHost=document.getElementById('trn-host');
if(trillRoom&&trillHost){
 let requested=false;
 const openTrill=()=>{
  if(!trillRoom.open||requested)return;
  requested=true;
  const status=p('p','正在打开双音颤音读谱台…');status.setAttribute('role','status');
  trillHost.replaceChildren(status);
  const sheet=document.createElement('link');
  sheet.rel='stylesheet';sheet.href=new URL('./trill-notation.css',import.meta.url).href;
  const styled=new Promise((resolve,reject)=>{
   sheet.addEventListener('load',resolve,{once:true});
   sheet.addEventListener('error',reject,{once:true});
  });
  document.head.append(sheet);
  Promise.all([styled,import('./trill-notation-game.js')]).then(([,trill])=>{
   trillPanel=trill.mountTrillNotation(trillRoom,trillHost,{
    mute:roomMute,context:sharedContext,claim(){
     const hadFocus=document.activeElement===q('stop');
     stop('已切换到颤音选练的试听。');enable();
     if(hadFocus&&q('stop').disabled)q('play-before').focus({preventScroll:true});
    },
   });
  }).catch(()=>{
   status.textContent='选练暂未加载，可刷新重试。原倚音分时台仍可使用。';
   trillHost.replaceChildren(status);
  });
 };
 trillRoom.addEventListener('toggle',openTrill);
 openTrill();
}
