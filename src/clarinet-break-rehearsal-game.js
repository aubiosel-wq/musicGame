import {getStudy,emptyDraft,update,windowProof,grade,auditionPlan} from './clarinet-break-rehearsal-model.js';
import {scheduleClarinetBreak} from './clarinet-break-rehearsal-audio.js';
import {drawClarinetBreakRehearsal,hitClarinetBreakRehearsal} from './clarinet-break-rehearsal-scene.js';

const q=id=>document.getElementById('cbr-'+id), canvas=q('canvas');
const cases=[...document.querySelectorAll('[data-cbr-study]')];
const cameras=[...document.querySelectorAll('[data-cbr-camera],[data-cbr-view]')];
const fixed=matchMedia('(forced-colors: active)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const stations={score:'读谱架',bench:'两音试听桥',log:'练习单'};
const scopes={part:'全段原谱',excerpt:'所选两音 · 原速',practice:'已写两音 · 慢速'};
const conn={slur:'连奏线',reattack:'两次分别起音',rest:'中间有休止'};
const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const pitch=m=>names[m%12]+(Math.floor(m/12)-1);
const p=(tag,v)=>Object.assign(document.createElement(tag),{textContent:v});
const t=(id,v)=>{const n=q(id);if(n.textContent!==v)n.textContent=v;};
const cameraOf=n=>n.dataset.cbrCamera??n.dataset.cbrView;
const qb={part:'play-original',excerpt:'play-excerpt',practice:'play-focus'};
let study,draft,station,next,card,windowId,exercise,camera,cursor,projection,opened,heard;
let ctx,handle=null,pending=false,serial=0,animation=null,playingPlan=null,clockTick=null;
const choice=id=>study.cards.find(c=>c.id===id);
const win=id=>study.windows.find(x=>x.id===id);
const drill=id=>study.exercises.find(x=>x.id===id);
const eligible=()=>station==='score'?study.cards:study.cards.filter(c=>opened.has(c.id));
const allowed=()=>station==='score'?(opened.size?['bench']:[]):station==='bench'?['score','log']:['bench'];
const usable=()=>Boolean(card&&opened.has(card));
const draftMatches=()=>Boolean(draft.exercise&&draft.card===card&&draft.window===windowId);
function fill(id,items,label,v){
 const n=q(id),options=[new Option(label,''),...items.map(([id,label])=>new Option(label,id))];
 if(n.options.length!==options.length||options.some((o,i)=>n.options[i]?.value!==o.value||n.options[i]?.text!==o.text))n.replaceChildren(...options);
 n.value=v??'';
}
function readout(){
 const n=q('draft');
 Object.assign(n.dataset,{card:draft.card??'',window:draft.window??'',exercise:draft.exercise??'',readCount:String(opened.size)});
 n.replaceChildren(p('p','谱卡：'+(choice(draft.card)?.label??'未写')+' ｜ 两音窗：'+(win(draft.window)?.label??'未写')),
  p('p','练习：'+(drill(draft.exercise)?.label??'未写')));
}
function dossier(){
 const n=q('score'),c=usable()?choice(card):null;
 if(!c){n.replaceChildren(p('p','请在读谱架先翻阅一张谱卡。只选择不会翻开原谱。'));return;}
 const rows=[p('h3',c.label+' · 原谱与实音')];
 for(let i=0;i<study.windows.length;i++){
  const w=study.windows[i],notes=c.notes.slice(i*2,i*2+2),joined=c.joins[i];
  rows.push(p('p',w.label+'：'+conn[joined.connection]));
  const list=p('ul','');
  for(const a of notes)list.append(p('li','第 '+(a.atTick+1)+' 格开始，持续 '+(a.endTick-a.atTick)+' 格；写音 '+pitch(a.writtenMidi)+'，实音 '+pitch(a.concertMidi)+'。'));
  if(notes[1].atTick>notes[0].endTick)list.append(p('li','两个音之间实际留空 '+(notes[1].atTick-notes[0].endTick)+' 格。'));
  rows.push(list);
 }
 n.replaceChildren(...rows);
}
function proof(){
 const all=[...heard].sort(),n=q('proof');n.dataset.heard=all.join(',');
 t('proof',all.length?'已完成试听：'+all.map(k=>{const [id,s,w]=k.split(':');return choice(id)?.label+' '+scopes[s]+(w?' '+win(w)?.label:'');}).join('；')+'。不计为通过或真人实奏。':'尚无完整试听。');
}
function ready(kind){
 const outer=q('stage-shell'),inner=q('visual-status');
 if(outer){outer.dataset.renderer=kind;outer.dataset.ready='true';}
 if(inner){
  inner.hidden=true;inner.setAttribute('aria-busy','false');
 }
}
let painting=false;
function paint(){
 if(painting||!study)return;
 painting=true;
 try{
  const hasFocus=document.activeElement===canvas;projection=null;
  if(!fixed.matches){
   canvas.hidden=false;
   try{projection=drawClarinetBreakRehearsal(canvas,study,{station,destination:next,allowedStations:allowed(),opened:usable(),
    openedCard:usable()?card:null,windowId,draft,clockTick,camera,focus:hasFocus?cursor:null});}catch{}
   if(projection?.available&&Array.isArray(projection.targets)){
    canvas.tabIndex=0;canvas.removeAttribute('aria-hidden');
    q('fallback').hidden=true;q('stage-keys').hidden=false;ready('canvas');return;
   }
  }
  if(hasFocus)q('station').focus({preventScroll:true});
  canvas.hidden=true;canvas.tabIndex=-1;canvas.setAttribute('aria-hidden','true');q('fallback').hidden=false;q('stage-keys').hidden=true;ready('native');
 }finally{painting=false;}
}
function enable(){
 q('go').disabled=!allowed().includes(next);
 q('read').disabled=station!=='score'||!card||opened.has(card);
 q('window').disabled=!usable()||station==='score';
 q('exercise').disabled=!usable()||!windowId||station!=='log';
 q('write').disabled=station!=='log'||!usable()||!windowId||!exercise||(draft.card===card&&draft.window===windowId&&draft.exercise===exercise);
 q('check').disabled=station!=='log';
 const playing=pending||Boolean(handle);
 for(const id of Object.keys(qb))q(qb[id]).disabled=station!=='bench'||!usable()||playing||(id==='excerpt'&&!windowId)||(id==='practice'&&!draftMatches());
 q('stop').disabled=!playing;
}
function refresh(){
 for(const id of Object.keys(stations))q(id+'-panel').hidden=id!==station;
 if(!allowed().includes(next))next=null;
 fill('station',allowed().map(x=>[x,stations[x]]),'选择下一站，再走到',next);
 fill('card',eligible().map(x=>[x.id,x.label]),'选择谱卡',card);
 fill('window',usable()&&station!=='score'?study.windows.map(x=>[x.id,x.label]):[],'预选一处片段',windowId);
 fill('exercise',study.exercises.map(x=>[x.id,x.label]),'预选练习法',exercise);
 t('arrival','当前位置：'+stations[station]);dossier();readout();proof();enable();paint();
}
function phase(s,v){q('audio-status').dataset.state=s;t('audio-status',v);}
function clearResult(){const n=q('result');n.hidden=true;n.replaceChildren();delete n.dataset.pass;}
function finishPaint(){
 if(animation!==null)cancelAnimationFrame(animation);
 animation=null;
 const had=clockTick!==null;clockTick=null;playingPlan=null;
 if(had)paint();
}
function stop(copy='已停止，不记完整试听。'){
 const was=Boolean(handle||pending),old=handle;serial++;handle=null;pending=false;old?.stop();finishPaint();
 if(was)phase('stopped',copy);return was;
}
function startCase(id){
 const s=getStudy(id);if(!s)return;
 stop();study=s;draft=emptyDraft(id);station='score';next=card=windowId=exercise=cursor=null;camera='level';opened=new Set();heard=new Set();
 for(const n of cases)n.setAttribute('aria-pressed',String(n.dataset.cbrStudy===id));
 for(const n of cameras)n.setAttribute('aria-pressed',String(cameraOf(n)===camera));
 t('brief',s.title+'。找出原谱明确要求连奏、且两音之间没有休止的换区处，再写下保留原谱的两音练习。');
 clearResult();phase('idle','尚未播放。');refresh();t('status','在读谱架选一张谱卡，明确翻阅后再比较。');
}
function select(kind,value){
 if(kind==='station'&&allowed().includes(value)){
  next=value;q('station').value=value;cursor={kind,value};t('status','预选 '+stations[value]+'，尚未走到。');
 }else if(kind==='window'&&station!=='score'&&usable()&&win(value)){
  if(windowId!==value){
   stop('换片段后停止原来的试听。');windowId=value;exercise=draft.card===card&&draft.window===value?draft.exercise:null;
  }
  cursor={kind,value};q('window').value=value;fill('exercise',study.exercises.map(x=>[x.id,x.label]),'预选练习法',exercise);
  t('status','预选 '+win(value).label+'，没有写入或自动播放。');
 }else return;
 enable();paint();
}
q('station').addEventListener('change',()=>{const v=q('station').value;if(v)select('station',v);else{next=null;enable();paint();}});
q('go').addEventListener('click',()=>{
 if(!allowed().includes(next))return;
 stop('离开试听桥，未计本次播放。');station=next;next=cursor=null;
 if(!eligible().some(x=>x.id===card)){card=null;windowId=exercise=null;}
 refresh();q('arrival').focus();t('status','已到达 '+stations[station]+'。');
});
q('card').addEventListener('change',()=>{
 const v=q('card').value||null;
 if(v!==card){
  stop('换谱后停止旧声音。');card=v;windowId=draft.card===card?draft.window:null;exercise=draft.card===card?draft.exercise:null;cursor=null;refresh();
  t('status','已预选谱卡；选择不算阅读或写入。');
 }
});
q('read').addEventListener('click',()=>{
 if(station!=='score'||!choice(card)||opened.has(card))return;
 opened.add(card);refresh();q('score').focus();t('status','谱卡已打开；未开始播放。');
});
q('window').addEventListener('change',()=>{
 const v=q('window').value;if(v)select('window',v);
 else{stop();windowId=exercise=null;refresh();}
});
q('exercise').addEventListener('change',()=>{exercise=q('exercise').value||null;enable();});
function make(card,window,mode){
 let d=update(study.id,emptyDraft(study.id),{type:'card',value:card});
 if(d&&window)d=update(study.id,d,{type:'window',value:window});
 if(d&&mode)d=update(study.id,d,{type:'exercise',value:mode});
 return d;
}
q('write').addEventListener('click',()=>{
 if(station!=='log'||!usable()||!windowId||!exercise)return;
 const proposed=make(card,windowId,exercise);if(!proposed)return;
 const old=draft;
 if(old.card===proposed.card&&old.window===proposed.window&&old.exercise===proposed.exercise)return;
 if(old.card!==proposed.card||old.window!==proposed.window)for(const k of heard)if(k.includes(':practice:'))heard.delete(k);
 draft=proposed;clearResult();refresh();t('status','已写谱卡、两音窗及练习法。未自动核对。');
});
q('check').addEventListener('click',()=>{
 if(station!=='log')return;
 const g=grade(study.id,draft),n=q('result');
 const out=[p('p',g.passed?'通过这份换区练习单。':g.complete?'请把以下要求分别复核。':'先写下谱卡、两音窗和练习法。')];
 for(const [id,label] of Object.entries({direction:'指定的升降方向',crossing:'写音确实跨区',adjacent:'两音相邻，没有休止',slur:'原谱写明连奏',exercise:'练习保留原谱连接'})){
  const el=p('p',label+'：'+(g[id]?'符合':'待复核'));Object.assign(el.dataset,{criterion:id,ok:String(g[id])});out.push(el);
 }
 const proof=g.passed?windowProof(study.id,draft.card,draft.window):null;
 if(proof)out.push(p('p','写音 '+proof.written.map(pitch).join(' → ')+'；实音 '+proof.concert.map(pitch).join(' → ')+'。'));
 out.push(p('p','只核对这张原创短谱，不评价真实吹奏。'));n.replaceChildren(...out);n.hidden=false;n.dataset.pass=String(g.passed);n.focus();
});
function repaintClock(){
 animation=null;
 if(!handle||!playingPlan||reduced.matches){clockTick=null;return;}
 const interval=playingPlan.scope==='part'?null:win(playingPlan.window);
 const absolute=(interval?.fromTick??0)+((ctx.currentTime-handle.start)*1000-80)/(study.tickMs*(playingPlan.scope==='practice'?1.5:1));
 const high=interval?.toTick??study.ticks;
 const at=absolute>=(interval?.fromTick??0)&&absolute<high?absolute:null;
 if(at!==clockTick){clockTick=at;paint();}
 animation=requestAnimationFrame(repaintClock);
}
async function play(id){
 if(station!=='bench'||!usable()||pending||handle||id==='practice'&&!draftMatches())return;
 const data=id==='practice'?draft:make(card,id==='part'?null:windowId,null);
 const plan=data&&auditionPlan(study.id,data,id),A=globalThis.AudioContext??globalThis.webkitAudioContext,token=++serial;
 if(!A||!plan){phase('unavailable','没有可用的试听；文字原谱仍可核对。');return;}
 pending=true;phase('pending','准备试听。');enable();
 try{
  if(!ctx||ctx.state==='closed'){
   ctx=new A({latencyHint:'interactive'});const current=ctx;
   current.addEventListener?.('statechange',()=>{if(ctx===current&&handle&&ctx.state!=='running'){stop('音频中断，本次未完成。');enable();}});
  }
  if(ctx.state!=='running')await ctx.resume();
  if(token!==serial)return;
  if(ctx.state!=='running')throw Error('AudioContext not running');
  pending=false;handle=scheduleClarinetBreak(ctx,plan,{onEnd(r){
   if(token!==serial||r!=='ended')return;
   handle=null;finishPaint();heard.add(plan.card+':'+plan.scope+(plan.window?':'+plan.window:''));proof();
   phase('complete',scopes[id]+'已结束。');enable();
  }});
  if(!handle)throw Error('Plan not playable');
  playingPlan=plan;
  if(!reduced.matches)animation=requestAnimationFrame(repaintClock);
  phase('playing','正在试听 '+scopes[id]+'。');enable();
 }catch{if(token===serial){stop();phase('unavailable','没有成功播放，可改用原谱或重试。');enable();}}
}
for(const [id,key] of Object.entries(qb))q(key).addEventListener('click',()=>play(id));
q('stop').addEventListener('click',()=>{stop();enable();});
q('reset').addEventListener('click',()=>startCase(study.id));
canvas.addEventListener('click',e=>{
 if(!projection||!e.isTrusted||e.button!==0)return;
 const r=canvas.getBoundingClientRect(),hit=hitClarinetBreakRehearsal(projection,e.clientX-r.left-canvas.clientLeft,e.clientY-r.top-canvas.clientTop);
 if(hit)select(hit.kind,hit.value);
});
canvas.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||!['ArrowLeft','ArrowRight'].includes(e.key))return;
 const items=projection?.targets.filter(t=>t.kind==='station'?allowed().includes(t.value):station!=='score'&&usable()&&win(t.value))??[];
 if(!items.length)return;
 const i=items.findIndex(x=>x.kind===cursor?.kind&&x.value===cursor?.value),delta=e.key==='ArrowRight'?1:-1;
 const hit=items[i<0?(delta>0?0:items.length-1):(i+items.length+delta)%items.length];
 e.preventDefault();select(hit.kind,hit.value);
});
canvas.addEventListener('focus',paint);canvas.addEventListener('blur',paint);
for(const b of cases)b.addEventListener('click',()=>{if(b.dataset.cbrStudy!==study.id)startCase(b.dataset.cbrStudy);});
for(const b of cameras)b.addEventListener('click',()=>{camera=cameraOf(b);for(const v of cameras)v.setAttribute('aria-pressed',String(v===b));paint();});
fixed.addEventListener?.('change',paint);reduced.addEventListener?.('change',()=>{if(reduced.matches)finishPaint();else paint();});
if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas.parentElement);
else window.addEventListener('resize',paint);
function quit(){if(stop('页面不在前台，试听已停止。'))enable();}
document.addEventListener('visibilitychange',()=>{if(document.hidden)quit();});
window.addEventListener('pagehide',quit);
window.addEventListener('pageshow',e=>{if(e.persisted)startCase('guide');});
startCase('guide');
