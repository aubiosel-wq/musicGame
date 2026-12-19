import {getStudy,emptyDraft,update,auditionPlan,recordAudition,grade} from './interpretation-rehearsal-pair-model.js';
import {createInterpretationRehearsalAudio} from './interpretation-rehearsal-pair-audio.js';
import {INTERPRETATION_BANK_SIZE as BANK,projectInterpretationRehearsal,hitInterpretationRehearsal,drawInterpretationRehearsal} from './interpretation-rehearsal-pair-scene.js';

const $=id=>document.getElementById('irp-'+id);
const canvas=$('canvas'),audio=createInterpretationRehearsalAudio(),forced=matchMedia('(forced-colors: active)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const names={dry:'近场听音间',hall:'木饰反射厅'},axes={timing:'局部起音偏移',accent:'层次力度',gate:'收音时长'},
 fields={timing:'deltaMs',accent:'level',gate:'durationMs'},lists={timing:'timingMs',accent:'levels',gate:'gateMs'},
 parts={upper:'上声部',lower:'下声部'},windows={exchange:'对答重叠窗',pause:'下一入口前静区'},
 directions={louder:'对答声更突出',softer:'让对声更突出', 'clears-reflection':'最后反射已退出静区'};
const scopeName={fixed:'固定谱面（近场）',full:'当前写入',direct:'只听直达',control:'本厅单项对照'};
const fresh=study=>({draft:emptyDraft(study),proof:{dry:{full:null,control:null},hall:{full:null,control:null}}});
const cases={guide:fresh('guide'),transfer:fresh('transfer')};
const pitch=n=>['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][n%12]+(Math.floor(n/12)-1);
const format=(a,n)=>a==='accent'?String(n):((a==='timing'&&n>0?'+':'')+n+' ms');
let id='guide',study=getStudy(id),room='dry',axis='timing',note=study.notes[1].id,value=null,noteBank=0,valueBank=0,
 transferOpen=false,stage=null,projection=null,raf=0,pointer=null,playing=null,version=0,leaving=false;
let muted=false;
const own=()=>cases[id],row=()=>own().draft.stations.find(s=>s.id===room);
const notes=()=>study.notes.filter(n=>n.atMs<study.anchors.downbeatMs&&(axis!=='timing'||n.atMs!==study.notes[0].atMs));
const values=()=>study.choices[lists[axis]];
const trusted=e=>e.isTrusted===true;
const text=(node,s)=>{if(node.textContent!==s)node.textContent=s;};
function select(el,elements,current,placeholder){
 const opts=elements.map(([v,s])=>{const o=document.createElement('option');o.value=String(v);o.textContent=s;return o;});
 if(placeholder!==undefined){const o=document.createElement('option');o.value='';o.textContent=placeholder;opts.unshift(o);}
 const label=opts.map(o=>o.value+'\\'+o.textContent).join('|');
 if(el.dataset.options!==label){el.replaceChildren(...opts);el.dataset.options=label;}
 el.value=current===null?'':String(current);
}
function bankOptions(items){return Array.from({length:Math.ceil(items.length/BANK)},(_,i)=>[i,'第 '+(i+1)+' 组 · '+(i*BANK+1)+'–'+Math.min(items.length,(i+1)*BANK)]);}
function applyPending(){
 const edit=row()[axis];value=edit.note===note?edit[fields[axis]]:null;
 noteBank=Math.max(0,Math.floor(notes().findIndex(n=>n.id===note)/BANK));
 valueBank=value===null?0:Math.max(0,Math.floor(values().indexOf(value)/BANK));
}
function syncInputs(){
 select($('room'),Object.entries(names),room);select($('field'),Object.entries(axes),axis);
 select($('note'),notes().map(n=>[n.id,n.id.toUpperCase()+' · '+pitch(n.midi)+' '+parts[n.part]]),note);
 select($('value'),values().map(n=>[n,format(axis,n)]),value,'选择后写入');
 select($('note-bank'),bankOptions(notes()),noteBank);select($('value-bank'),bankOptions(values()),valueBank);
 $('commit').disabled=value===null||!note;
 $('clear').disabled=row()[axis].note===null;
 text($('selection'),names[room]+' · '+String(note).toUpperCase()+' · '+axes[axis]+(value===null?'，尚未预选':'，预选 '+format(axis,value)+'（写入后生效）'));
}
function line(parent,tag,s){
 const n=document.createElement(tag);n.textContent=s;parent.append(n);return n;
}
function fixedScore(){
 const a=study.anchors,q=study.notes.find(n=>n.id===a.downbeatNote),noteLabel=x=>x.toUpperCase();
 const guides=study.guideBands;
 const target=k=>noteLabel(a[k]);
 const copy=guides?'导练：从 '+target('previousNote')+' 到 '+target('timingNote')+' 稍放开间距，让 '+target('accentNote')+' 比同窗的 '+target('compareNote')+' 更突出，再收短 '+target('gateNote')+'。':
  '独立换谱：缩紧开头两次起音间距，让对答里的较低声部更突出；较高的音后退但不消失。收短固定入口前最后一个音，连最后一次模型反射也要退出静区。';
 text($('brief'),study.title+' · '+study.meter+'。固定下一入口 '+noteLabel(q.id)+'（'+q.atMs+' ms）；静区 '+a.pauseStartMs+'–'+a.downbeatMs+' ms。'+copy);
 const ul=document.createElement('ul');
 for(const n of study.notes){
  const li=line(ul,'li',noteLabel(n.id)+' · '+parts[n.part]+' '+pitch(n.midi)+' · '+n.atMs+' → '+(n.atMs+n.durationMs)+' ms · 力度 '+n.level);
  li.dataset.note=n.id;li.dataset.midi=n.midi;li.dataset.atMs=n.atMs;li.dataset.durationMs=n.durationMs;
 }
 $('score').replaceChildren(ul);
 if(guides){
  const el=line($('score'),'details','');el.dataset.guideScaffold='true';line(el,'summary','展开导练允许范围');
  for(const [station,b] of Object.entries(guides)){
   const [lo,hi]=b.timing,band=(v,unit)=>v.join(' 至 ')+(unit?' '+unit:'');
   line(el,'p',names[station]+'：起音延后 '+band([lo,hi],'ms')+'，对答力度 '+band(b.level,'')+'，收音时长 '+band(b.gate,'ms')+'。');
  }
 }
}
function proofUI(){
 const p=own().proof,t=$('play-proof');
 t.dataset.dryComplete=String(!!p.dry.full);t.dataset.dryContrast=String(!!p.dry.control);
 t.dataset.hallComplete=String(!!p.hall.full);t.dataset.hallContrast=String(!!p.hall.control);
 const badge=x=>'当前'+(x.full?' ✓':' 待听')+' / 单项对照'+(x.control?' ✓':' 待听');
 text(t,'完整听辨 · 近场 '+badge(p.dry)+' · 反射厅 '+badge(p.hall));
}
function writeSummary(){
 const frag=document.createDocumentFragment();
 for(const s of own().draft.stations){
  const plan=auditionPlan(id,s.id,own().draft),m=plan.metrics,sec=document.createElement('section');sec.dataset.station=s.id;
  line(sec,'h3',names[s.id]);
  for(const k of Object.keys(axes)){
   const edit=s[k],v=edit[fields[k]];
   sec.dataset[k+'Note']=edit.note??'';sec.dataset[k+'Value']=v===null?'':String(v);
   line(sec,'p',axes[k]+'：'+(edit.note?edit.note.toUpperCase()+' · '+format(k,v):'未写'));
  }
  sec.dataset.quiet=m.pause.soundedClear?'clear':m.pause.dryClear?'reflection':'direct';
  sec.dataset.directGateEndMs=String(m.pause.directGateEndMs);sec.dataset.reflectedGateEndMs=m.pause.reflectedGateEndMs??'';
  line(sec,'p','当前实效：前后起音间隔 '+m.timing.spacingMs+' ms · 对答力度 '+m.accent.level+' / '+m.accent.compareLevel+' · 静区'+(m.pause.soundedClear?'无计划声':m.pause.dryClear?'仍有反射':'仍有直达声'));
  frag.append(sec);
 }
 $('drafts').replaceChildren(frag);proofUI();
}
function setReasonInputs(){
 const q=row().rationale;
 select($('witness'),study.notes.map(n=>[n.id,n.id.toUpperCase()+' · '+parts[n.part]]),q.note,'选择谱片');
 select($('reason-part'),Object.entries(parts),q.part,'选择声部');
 select($('reason-window'),Object.entries(windows),q.window,'选择窗口');
 select($('reason'),Object.entries(directions),q.direction,'选择变化');
 reasonButton();
 text($('written-reason'),names[room]+'：'+(q.note&&q.part&&q.window&&q.direction?q.note.toUpperCase()+' · '+parts[q.part]+' · '+windows[q.window]+' · '+directions[q.direction]:'还没有写入完整理由'));
}
function reasonButton(){$('reason-commit').disabled=!['witness','reason-part','reason-window','reason'].every(k=>$(k).value);}
function result(s='',g=null){
 const e=$('result');text(e,s);e.dataset.pass=g?String(g.pass):'';e.dataset.dry=g?String(g.stations[0].pass):'';e.dataset.hall=g?String(g.stations[1].pass):'';
}
function clearResult(){result();$('feedback').replaceChildren();}
function transport(){
 $('stop').disabled=!playing;
 for(const k of ['reference','play-room','play-direct','play-contrast'])$(k).disabled=muted;
 $('audio').dataset.active=String(!!playing?.run);
 $('audio').dataset.mode=playing?.scope??'';
 $('audio').dataset.station=playing?.station??'';
}
function draw(){
 if(!stage||leaving||canvas.hidden)return;
 const w=canvas.clientWidth,h=canvas.clientHeight;
 if(!w||!h)return;
 const dpr=Math.max(1,Math.min(2,window.devicePixelRatio||1)),pw=Math.floor(w*dpr),ph=Math.floor(h*dpr);
 if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph;}
 stage.setTransform(pw/w,0,0,ph/h,0,0);
 const p=projection=projectInterpretationRehearsal(w,h,{study:{...study,notes:notes()},noteBank,valueBank,values:values()});
 const active=playing,mtime=active?.run?.now(),live=Number.isFinite(mtime)&&mtime>=0&&!reduced.matches,plan=active?.plan??auditionPlan(id,room,own().draft);
 drawInterpretationRehearsal(stage,p,{study,station:active?.station??room,plan,mode:active?.scope??'full',
  playMs:live?mtime:null,playingEvents:live?plan.events:[],note,value,valueLabel:n=>format(axis,n),
  edited:Object.keys(axes).map(k=>row()[k].note).filter(Boolean)});
}
function animation(){
 raf=0;if(!playing?.run||leaving||document.hidden||reduced.matches||!stage)return;
 draw();raf=requestAnimationFrame(animation);
}
function renderMode(){
 pointer=null;
 if(forced.matches){stage=null;}
 else if(!stage){try{stage=canvas.getContext('2d');}catch{stage=null;}}
 canvas.hidden=!stage;$('fallback').hidden=!!stage;$('stage-keys').hidden=!stage;
 if(raf){cancelAnimationFrame(raf);raf=0;}
 if(stage){draw();if(playing?.run&&!reduced.matches&&!document.hidden&&!leaving)raf=requestAnimationFrame(animation);}
}
function stop(message){
 version++;audio.stop();playing=null;
 if(raf){cancelAnimationFrame(raf);raf=0;}
 if(message)text($('audio'),message);
 transport();draw();
}
async function play(scope){
 if(muted||leaving||document.hidden)return;
 const station=scope==='fixed'?'dry':room,draft=own().draft,state=own(),plan=auditionPlan(id,station,draft,{scope});
 stop();const token=version,runState={token,scope,station,plan,run:null,state};
 playing=runState;text($('audio'),'准备：'+names[station]+' · '+scopeName[scope]);transport();
 try{
  const run=await audio.play(plan,({completed})=>{
   if(playing!==runState||version!==token)return;
   const accepted=completed===true&&runState.run&&state===own()&&!muted&&!document.hidden&&!leaving;
   playing=null;if(raf){cancelAnimationFrame(raf);raf=0;}
   const receipt=accepted?recordAudition(plan,true):null;
   if(receipt)state.proof[station][scope]=receipt;
   text($('audio'),accepted?'已播完 '+names[station]+' · '+scopeName[scope]+(receipt?'，当次写入的听辨已记下。':scope==='fixed'||scope==='direct'?'，这一试听不代替核对。':'，草稿尚未写完，不记为当前版听辨。'):'播放中断；没有新听辨记录。');
   proofUI();transport();draw();
  });
  if(playing!==runState||version!==token)return;
  if(!run){playing=null;transport();draw();return;}
  runState.run=run;text($('audio'),'正在试听 '+names[station]+' · '+scopeName[scope]);transport();draw();
  if(stage&&!document.hidden&&!reduced.matches)raf=requestAnimationFrame(animation);
 }catch{
  if(version===token&&playing===runState)stop('这次无法启动合成音频；仍可查看谱面和静区，试听未记入。');
 }
}
function setRoom(k){
 if(k===room||!Object.hasOwn(names,k))return false;
 if(playing)stop('已换听位，上一试听已停；两厅草稿独立保留。');
 room=k;applyPending();syncInputs();setReasonInputs();draw();return true;
}
function setAxis(k){
 if(!Object.hasOwn(axes,k))return;
 axis=k;if(!notes().some(n=>n.id===note))note=notes()[0]?.id??null;
 applyPending();syncInputs();draw();
}
function setNote(k){
 if(!notes().some(n=>n.id===k))return;
 note=k;applyPending();syncInputs();draw();
}
function setValue(n){
 value=values().includes(n)?n:null;
 if(value!==null)valueBank=Math.floor(values().indexOf(value)/BANK);
 syncInputs();draw();
}
function write(k,v){
 const key=fields[k],previous=row()[k],d=update(id,own().draft,{station:room,kind:k,note,value:v});
 const next=d.stations.find(r=>r.id===room)[k];
 if(previous.note===next.note&&previous[key]===next[key])return;
 if(playing?.station===room&&playing.scope!=='fixed')stop('实际发声写入已变，停下旧试听。请重听此厅的当前版和单项对照。');
 own().draft=d;own().proof[room]={full:null,control:null};
 applyPending();clearResult();syncInputs();writeSummary();draw();
}
function useCase(k,force=false){
 if((k===id&&!force)||(k==='transfer'&&!transferOpen))return;
 if(id!==k)stop('已换谱；上一谱面的实际声音已停。');
 id=k;study=getStudy(id);room='dry';axis='timing';note=notes()[0].id;applyPending();
 $('guide').setAttribute('aria-pressed',String(id==='guide'));
 $('transfer').setAttribute('aria-pressed',String(id==='transfer'));
 $('transfer').disabled=!transferOpen;
 clearResult();syncInputs();fixedScore();writeSummary();setReasonInputs();draw();
}
function check(){
 const g=grade(id,own().draft,own().proof),out=$('feedback');out.replaceChildren();
 if(!g.complete){result('先在两个听位分别写入起音、力度与收音。');return;}
 if(g.stations.some(t=>!t.heardPass)){
  result('核对前需在每厅各听完当前版与单项对照；停止、只听直达或听固定谱面不算。');
  for(const t of g.stations)if(!t.heardPass)line(out,'li',names[t.id]+'待听：'+[!t.fullHeard?'当前版':'',!t.controlHeard?'单项对照':''].filter(Boolean).join('与'));
  return;
 }
 if(own().draft.stations.some(t=>Object.values(t.rationale).some(v=>v===null))){result('请为每厅写入一个完整可核对的听辨理由。');return;}
 const diagnoses={timingPass:'指定音的局部间距',accentPass:'两声部同时在场的相对力度',gatePass:'指定谱片的收音',pausePass:'下一入口前的实际静区',rationalePass:'理由是否对应本厅单项对照'};
 for(const t of g.stations){
  const missing=Object.entries(diagnoses).filter(([k])=>!t[k]).map(([,s])=>s);
  line(out,'li',names[t.id]+'：'+(missing.length?'再检查 '+missing.join('、')+'。':'本厅实际写入、听辨和理由相符。'));
 }
 result(g.pass?'两个听位的实际比较与理由都已对上。'+(id==='guide'?' 现在可独立换谱。':' 同一写定谱面可以有多种合适做法。'):'已有两厅的听辨记录；还有证据未对上。',g);
 if(g.pass&&id==='guide'){transferOpen=true;$('transfer').disabled=false;}
}
$('guide').onclick=()=>useCase('guide');$('transfer').onclick=()=>useCase('transfer');
$('room').onchange=()=>setRoom($('room').value);
$('field').onchange=()=>setAxis($('field').value);
$('note').onchange=()=>setNote($('note').value);
$('value').onchange=()=>setValue($('value').value===''?null:Number($('value').value));
$('note-bank').onchange=()=>{noteBank=Number($('note-bank').value);draw();};
$('value-bank').onchange=()=>{valueBank=Number($('value-bank').value);draw();};
$('commit').onclick=()=>{if(value!==null)write(axis,value);};
$('clear').onclick=()=>write(axis,null);
for(const [k,scope] of Object.entries({reference:'fixed','play-room':'full','play-direct':'direct','play-contrast':'control'}))$(k).onclick=()=>play(scope);
$('stop').onclick=()=>stop('已停止；本次没有新听辨记录。');
$('mute').onchange=()=>{muted=$('mute').checked;if(muted)stop('静音已开，正在播放的直达和反射已停。');else{text($('audio'),'静音已关。选择试听才会发声。');transport();}};
$('check').onclick=check;
$('reset').onclick=()=>{stop('此谱草稿和听辨记录已清空。');cases[id]=fresh(id);useCase(id,true);};
for(const k of ['witness','reason-part','reason-window','reason'])$(k).onchange=reasonButton;
$('reason-commit').onclick=()=>{
 const [note,part,window,direction]=['witness','reason-part','reason-window','reason'].map(k=>$(k).value);
 if(note&&part&&window&&direction){
  own().draft=update(id,own().draft,{station:room,kind:'rationale',value:{note,part,window,direction}});
  clearResult();setReasonInputs();proofUI();
 }
};
$('return-controls').addEventListener('click',e=>{e.preventDefault();$('value').focus();});
function findHit(e){
 if(!projection)return null;
 const r=canvas.getBoundingClientRect();
 return hitInterpretationRehearsal(projection,e.clientX-r.left-canvas.clientLeft,e.clientY-r.top-canvas.clientTop);
}
canvas.addEventListener('pointerdown',e=>{
 const t=e.isPrimary&&e.button===0&&trusted(e)&&findHit(e);pointer=t?{id:e.pointerId,x:e.clientX,y:e.clientY,t}:null;
});
canvas.addEventListener('pointerup',e=>{
 const a=pointer;pointer=null;
 if(!a||!trusted(e)||e.pointerId!==a.id||Math.hypot(e.clientX-a.x,e.clientY-a.y)>12)return;
 const b=findHit(e);if(!b||b.kind!==a.t.kind||b.value!==a.t.value)return;
 if(b.kind==='room')setRoom(b.value);
 else if(b.kind==='note')setNote(b.value);
 else setValue(b.value);
});
for(const e of ['pointerleave','pointercancel','blur'])canvas.addEventListener(e,()=>{pointer=null;});
canvas.addEventListener('keydown',e=>{
 if(!trusted(e)||e.altKey||e.ctrlKey||e.metaKey)return;
 const ns=notes(),vs=values(),ni=ns.findIndex(n=>n.id===note),vi=vs.indexOf(value);
 const clamp=(n,len)=>Math.max(0,Math.min(n,len-1));
 let fn;
 if(e.key==='1'||e.key==='2')fn=()=>setRoom(e.key==='1'?'dry':'hall');
 else if(e.key==='ArrowUp'||e.key==='ArrowDown')fn=()=>setNote(ns[clamp(ni+(e.key==='ArrowUp'?-1:1),ns.length)].id);
 else if(e.key==='ArrowLeft'||e.key==='ArrowRight')fn=()=>setValue(vs[clamp(vi+(e.key==='ArrowLeft'?-1:1),vs.length)]);
 else if(e.key==='Home'||e.key==='End')fn=()=>setValue(vs[e.key==='Home'?0:vs.length-1]);
 else if(e.key==='Enter')fn=()=>($('commit').disabled?$('value'):$('commit')).focus();
 if(fn){e.preventDefault();fn();}
});
forced.addEventListener('change',renderMode);reduced.addEventListener('change',renderMode);
if(globalThis.ResizeObserver)new ResizeObserver(()=>draw()).observe(canvas);
window.addEventListener('resize',()=>draw(),{passive:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)stop('页面已隐藏，试听已停；没有新听辨记录。');else if(!document.hidden)draw();});
window.addEventListener('pagehide',()=>{leaving=true;pointer=null;if(playing)stop('离开时已停下试听。');});
window.addEventListener('pageshow',()=>{leaving=false;renderMode();});
useCase(id,true);transport();renderMode();
