import {getStudy,report,emptyDraft,update,grade,auditionPlan} from './choir-register-model.js';
import {scheduleChoralRepertoire} from './choral-repertoire-hall-audio.js';
import {drawChoirRegisterContrast,hitChoirRegisterContrast} from './choir-register-contrast-scene.js';
const q=id=>document.getElementById('crt-'+id);
const hub=q('root'),canvas=q('canvas'),forced=matchMedia('(forced-colors: active)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const studies=[...document.querySelectorAll('[data-crt-study]')],views=[...document.querySelectorAll('[data-crt-view]')];
const voices={upper:'上声部',lower:'下声部'},modes={...voices,mix:'两部合听'};
const tone=n=>['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][n%12]+(Math.floor(n/12)-1);
const clock=(id,v)=>{q('clock').dataset.state=id;t('clock',v);};
const p=(tag,v)=>Object.assign(document.createElement(tag),{textContent:v});
const t=(id,v)=>{const n=q(id);if(n.textContent!==v)n.textContent=v;};
let study,draft,selected,visible,choice,voice,inside,voiced,mode,viewpoint,projection,opened,heard,ctx,handle,pending=false,seq=0;
const score=id=>study.cards.find(c=>c.id===id);
const caption=id=>score(id)?.label??'未选';
const display=x=>x==null?'未填':String(x);
function fill(id,items,placeholder,value){
 const n=q(id),opts=[new Option(placeholder,''),...items.map(([value,label])=>new Option(label,value))];
 if(n.options.length!==opts.length||opts.some((o,i)=>o.value!==n.options[i]?.value||o.text!==n.options[i]?.text))n.replaceChildren(...opts);
 n.value=items.some(([v])=>String(value)===String(v))?String(value):'';
 return n.value;
}
function paint(){
 if(hub.hidden)return;
 const focus=document.activeElement===canvas;
 projection=null;
 if(!forced.matches){
  canvas.hidden=false;
  try{projection=drawChoirRegisterContrast(canvas,study,{score:selected,selected,visibleCard:visible,opened:[...opened],viewpoint,view:viewpoint,draft,focus:focus&&selected?{kind:'score',value:selected}:null,reducedMotion:reduced.matches});}catch{}
  if(projection?.available&&Array.isArray(projection.targets)){q('fallback').hidden=true;q('stage-keys').hidden=false;return;}
 }
 canvas.hidden=true;q('fallback').hidden=false;q('stage-keys').hidden=true;
 if(focus)q('score').focus({preventScroll:true});
}
function updateProof(){
 const done=[...heard].sort();q('proof').dataset.heard=done.join(',');
 t('proof',done.length?'完整试听：'+done.map(x=>{const [id,m]=x.split(':');return caption(id)+' · '+modes[m];}).join('；')+'。试听不等于核对。':'尚无完整试听。');
}
function showDossier(){
 const n=q('dossier'),s=score(visible);
 if(!s){n.replaceChildren(p('p','先选择并翻阅一张谱卡。'));return;}
 const rows=[p('strong',s.label+'｜起始格从 1 算起。')];
 for(const [v,name] of Object.entries(voices)){
  const list=p('ul','');
  for(const note of s[v])list.append(p('li','第 '+(note.atTick+1)+' 格起 · '+tone(note.midi)+' · 持续 '+(note.endTick-note.atTick)+' 格'));
  rows.push(p('p',name),list);
 }
 n.replaceChildren(...rows);
}
function showDraft(){
 const n=q('draft');
 for(const k of ['card','voice','inside','voiced'])n.dataset[k]=String(draft[k]??'');
 n.dataset.readCount=String(opened.size);
 n.replaceChildren(p('p','谱卡：'+caption(draft.card)+'｜引用：'+(voices[draft.voice]??'未选')+'｜指定声区 '+display(draft.inside)+' 格／实际发声 '+display(draft.voiced)+' 格'));
}
function controls(){
 const ids=study.cards.map(c=>[c.id,c.label]);
 selected=fill('score',ids,'请选择要翻阅的谱卡',selected);
 choice=fill('choice',ids.filter(([id])=>opened.has(id)),'请选择已翻阅的谱卡',choice);
 voice=fill('voice',Object.entries(voices),'请选择用于作证的声部',voice);
 const total=study.ticksPerBar*3,nums=Array.from({length:total+1},(_,i)=>[i,i+' 格']);
 fill('inside',nums,'在指定声区的格数',inside);
 fill('voiced',nums.filter(([n])=>n>0),'实际发声的格数',voiced);
 q('mode').value=mode;
 q('read').disabled=!selected||(opened.has(selected)&&visible===selected);
 q('mode').disabled=!visible;
 q('play').disabled=!visible||pending||Boolean(handle);
 q('stop').disabled=!handle&&!pending;
 q('voice').disabled=!choice;
 q('inside').disabled=!choice||!voice;
 q('voiced').disabled=!choice||!voice;
 q('write').disabled=!choice||!voice||inside==null||voiced==null||inside>voiced
  ||(draft.card===choice&&draft.voice===voice&&draft.inside===inside&&draft.voiced===voiced);
}
function refresh(){controls();showDossier();showDraft();updateProof();paint();}
function hideResult(){const n=q('result');n.hidden=true;n.replaceChildren();delete n.dataset.pass;}
function invalidate(copy='已停止，不计为完整试听。'){
 const was=Boolean(handle||pending);++seq;pending=false;const previous=handle;handle=null;previous?.stop();
 if(was)clock('stopped',copy);
 return was;
}
function load(id){
 const s=getStudy(id);if(!s)return;
 invalidate();study=s;draft=emptyDraft(id);selected=visible=choice=voice='';inside=voiced=null;mode='mix';viewpoint='bench';opened=new Set();heard=new Set();
 const span=b=>tone(b.minMidi)+' 至 '+tone(b.maxMidi);
 const L=study.limits,B=study.bands;
 t('brief',s.title+'。硬性音域：上 '+span(L.upper)+'，下 '+span(L.lower)+'。指定声区：上 '+span(B.upper)+'，下 '+span(B.lower)+'。两部都须在指定声区至少唱到各自发声时长的三分之二；不计休止。以造成差异的声部作证。');
 for(const x of studies)x.setAttribute('aria-pressed',String(x.dataset.crtStudy===id));
 for(const x of views)x.setAttribute('aria-pressed',String(x.dataset.crtView===viewpoint));
 hideResult();clock('idle','尚未试听。');refresh();t('status','比较两张棚内短谱的发声格数。');
}
function select(id){
 if(!score(id))return;
 if(id!==selected){invalidate('旧谱卡已停，不会自动听新谱。');selected=id;visible=opened.has(id)?id:'';}
 refresh();t('status','已预选 '+caption(id)+'，没有翻阅新谱或写入。');
}
q('open').addEventListener('click',()=>{
 if(!hub.hidden)return;
 hub.hidden=false;q('open').setAttribute('aria-expanded','true');refresh();q('title').focus();
});
q('back').addEventListener('click',()=>{
 invalidate('关闭对照后已停止试听。');hub.hidden=true;q('open').setAttribute('aria-expanded','false');q('open').focus();
});
q('score').addEventListener('change',()=>{
 const v=q('score').value;
 if(v)select(v);else{invalidate();selected=visible='';refresh();}
});
q('read').addEventListener('click',()=>{
 if(!score(selected)||hub.hidden)return;
 opened.add(selected);visible=selected;refresh();t('status','已翻阅 '+caption(selected)+'。');
});
q('choice').addEventListener('change',()=>{
 const v=q('choice').value;
 if(v!==choice){choice=v;voice='';inside=voiced=null;controls();}
});
q('voice').addEventListener('change',()=>{
 const v=q('voice').value;
 if(v!==voice){voice=v;inside=voiced=null;controls();}
});
for(const [id,save] of [['inside',v=>{inside=v;}],['voiced',v=>{voiced=v;}]])q(id).addEventListener('change',()=>{
 const v=q(id).value;save(v===''?null:Number(v));controls();
});
q('write').addEventListener('click',()=>{
 if(hub.hidden||!opened.has(choice)||!voice||inside==null||voiced==null||inside>voiced)return;
 let d=draft;for(const [type,value] of Object.entries({card:choice,voice,voiced,inside})){
  d=update(study.id,d,{type,value});if(!d)return;
 }
 draft=d;hideResult();showDraft();controls();paint();t('status','已写谱卡、声部和两组时长；尚未核对。');
});
q('check').addEventListener('click',()=>{
 if(hub.hidden)return;
 const r=grade(study.id,draft),n=q('result');if(!r)return;
 const rows=[p('p',r.passed?'通过：全程音域和声区所占时长是两项不同的检查。':r.complete?'再核对指定声区的持续格数；音符个数不等于发声时长。':'先把谱卡、声部和两组时长完整写入。')];
 for(const [k,v] of Object.entries({hardRange:'硬性音域',coverage:'两部声区占比',witnessVoice:'造成差异的声部',counts:'所报的确切时长'})){
  const row=p('p',v+'：'+(r[k]?'符合':'待核'));row.dataset.criterion=k;row.dataset.ok=String(Boolean(r[k]));rows.push(row);
 }
 if(r.passed){
  const detail=report(study.id,draft.card)[draft.voice];
  rows.push(p('p',voices[draft.voice]+'有 '+detail.insideTicks+'／'+detail.voicedTicks+' 格发声在指定声区内；休止不算。'));
 }
 n.replaceChildren(...rows);n.hidden=false;n.dataset.pass=String(r.passed);n.focus();
});
q('mode').addEventListener('change',()=>{
 const v=q('mode').value;if(!Object.hasOwn(modes,v)||v===mode)return;
 invalidate('已停止上一试听，不会自动开始新声部。');mode=v;controls();
});
q('play').addEventListener('click',async()=>{
 if(hub.hidden||!opened.has(visible)||pending||handle)return;
 const id=visible,scope=mode,plan=auditionPlan(study.id,id,scope),A=globalThis.AudioContext??globalThis.webkitAudioContext;
 if(!plan||!A){clock('unavailable','不能试听，仍可核对书面时值。');return;}
 document.dispatchEvent(new CustomEvent('overtone-choral-audition',{detail:'register'}));
 const token=++seq;pending=true;controls();clock('pending','准备试听。');
 try{
  if(!ctx||ctx.state==='closed'){
   ctx=new A({latencyHint:'interactive'});const instance=ctx;instance.addEventListener?.('statechange',()=>{
    if(instance===ctx&&handle&&instance.state!=='running'){invalidate('设备中断了试听，本次不计。');controls();}
   });
  }
  if(ctx.state!=='running')await ctx.resume();
  if(token!==seq)return;
  if(ctx.state!=='running')throw Error('audio unavailable');
  pending=false;
  handle=scheduleChoralRepertoire(ctx,plan,{onEnd:reason=>{
   if(reason!=='ended'||token!==seq)return;
   handle=null;heard.add(id+':'+scope);clock('complete',caption(id)+' · '+modes[scope]+'试听完毕。');updateProof();controls();
  }});
  if(!handle)throw Error('invalid plan');
  clock('playing','正在试听 '+caption(id)+' · '+modes[scope]+'。');controls();
 }catch{
  if(token!==seq)return;
  invalidate();clock('unavailable','本次未能试听，未记完成。可重试或读谱。');controls();
 }
});
document.addEventListener('overtone-choral-audition',e=>{if(e.detail==='hall'&&invalidate('主厅另行试听；本对照已停止。'))controls();});
q('stop').addEventListener('click',()=>{invalidate();controls();});
q('reset').addEventListener('click',()=>load(study.id));
for(const x of studies)x.addEventListener('click',()=>{if(x.dataset.crtStudy!==study.id)load(x.dataset.crtStudy);});
for(const x of views)x.addEventListener('click',()=>{viewpoint=x.dataset.crtView;for(const y of views)y.setAttribute('aria-pressed',String(y===x));paint();});
canvas.addEventListener('click',e=>{
 if(!projection||!e.isTrusted||e.button!==0)return;
 const r=canvas.getBoundingClientRect(),target=hitChoirRegisterContrast(projection,e.clientX-r.left-canvas.clientLeft,e.clientY-r.top-canvas.clientTop);
 if(target?.kind==='score')select(target.value);
});
canvas.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.altKey||e.metaKey||!['ArrowLeft','ArrowRight'].includes(e.key))return;
 const ids=projection?.targets?.filter(t=>t.kind==='score').map(t=>t.value)??[];if(!ids.length)return;
 const i=ids.indexOf(selected),d=e.key==='ArrowRight'?1:-1;
 e.preventDefault();select(ids[i<0?(d===1?0:ids.length-1):(i+d+ids.length)%ids.length]);
});
for(const x of [forced,reduced])x.addEventListener?.('change',paint);
canvas.addEventListener('focus',paint);canvas.addEventListener('blur',paint);
if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas.parentElement);
else window.addEventListener('resize',paint);
const quit=()=>{if(invalidate('离开页面后已停止试听。'))controls();};
document.addEventListener('visibilitychange',()=>{if(document.hidden)quit();});
window.addEventListener('pagehide',quit);
window.addEventListener('pageshow',e=>{if(e.persisted){hub.hidden=true;q('open').setAttribute('aria-expanded','false');load('guide');}});
load('guide');
