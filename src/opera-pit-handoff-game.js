import {getStudy,startingDraft,update,grade,auditionPlan} from './opera-pit-handoff-model.js';
import {createOperaHandoffTransport} from './opera-pit-handoff-audio.js';
import {projectOperaPitHandoff,hitOperaPitHandoff,drawOperaPitHandoff} from './opera-pit-handoff-scene.js';
const $=k=>document.getElementById('oph-'+k);
const ui=Object.fromEntries(['canvas','stage-keys','fallback','take','scope','play-before','play-draft','stop','visual-only','playhead','proof','brief','ledger','check','reset','status','result'].map(k=>[k,$(k)]));
const cases=[...document.querySelectorAll('[data-study]')];
const slotName={support1:'第一处承接',support2:'第二处承接',prep:'静默准备',launch:'唱段开拍'};
const modeLabels={all:'台上与乐池',stage:'只呈现台上',pit:'只呈现乐池'};
const roles={voice:'台词音型','pit':'承接音型','pit-fixed':'独立乐池','number-melody':'唱段旋律','number-bass':'唱段低音',ready:'台上就绪',prep:'静默准备',launch:'唱段开拍'};
const $slot=(fields,slot)=>$(fields+'-'+slot),slots=Object.keys(slotName);
const motion=matchMedia('(prefers-reduced-motion: reduce)'),forced=matchMedia('(forced-colors: active)');
const audio=createOperaHandoffTransport({interrupted:()=>stop('声音中断，未完成的呈现不记回执。')});
let study,draft,slot='support1',run=null,frame=0,epoch=0,pending=false,records=new Map(),ctx,shownSignalCount=-1,thirdUnlocked=false;
try{ctx=ui.canvas.getContext('2d');}catch{/* same original procedural work in native forms */}
const set=(node,content)=>{if(node.textContent!==content)node.textContent=content;};
const el=(tag,s)=>{const e=document.createElement(tag);e.textContent=s;return e;};
const list=rows=>{const n=document.createElement('ul');n.append(...rows.map(s=>el('li',s)));return n;};
const takeName=k=>study.takes.find(x=>x.id===k)?.title??'本次';
const anchorName=k=>study.anchors.find(x=>x.id===k)?.label??'未写';
const eligible=()=>study&&study.takes.every(t=>records.has(t.id))&&!pending&&!run?.running;
function controls(){
 ui.stop.disabled=!pending&&!run?.running;ui.check.disabled=!eligible();
 const third=[...ui.take.options].find(o=>o.value==='c');
 if(third){
  third.disabled=!thirdUnlocked;third.hidden=!thirdUnlocked;
  if(!thirdUnlocked&&ui.take.value==='c')ui.take.value='a';
 }
}
function view(){
 return {slot,draft,play:run?{plan:run.plan,elapsedMs:run.elapsed,visual:run.visual,completed:!run.running}:null,reducedMotion:motion.matches};
}
function draw(){
 const visible=!!ctx&&!forced.matches,displaced=!visible&&document.activeElement===ui.canvas;
 ui.canvas.hidden=!visible;ui['stage-keys'].hidden=!visible;ui.fallback.hidden=visible;ui.canvas.tabIndex=visible?0:-1;
 if(displaced&&!document.hidden)ui.take.focus({preventScroll:true});
 if(!visible)return;
 const {width:w,height:h}=ui.canvas.getBoundingClientRect();if(w<=0||h<=0)return;const d=Math.min(devicePixelRatio||1,2),cw=Math.round(w*d),ch=Math.round(h*d);
 if(ui.canvas.width!==cw||ui.canvas.height!==ch){ui.canvas.width=cw;ui.canvas.height=ch;}
 ctx.setTransform(d,0,0,d,0,0);const v=view();
 drawOperaPitHandoff(ctx,projectOperaPitHandoff(w,h,study,v),study,v);
}
function stop(message='已停止；未完成的呈现不记回执。'){
 epoch++;audio.stop();cancelAnimationFrame(frame);pending=false;run=null;shownSignalCount=-1;
 set(ui.playhead,'未呈现。');ui.proof.replaceChildren();
 if(message)set(ui.status,message);
 controls();if(study)draw();
}
function showDraft(){
 ui.ledger.replaceChildren(list(slots.map(k=>{
  const b=draft[k];return slotName[k]+'：'+(b?anchorName(b.anchor)+(b.anchor==='absolute'?'第 '+b.offset+' 格':'（偏移 '+(b.offset>0?'+':'')+b.offset+' 格）'):'未写入');
 }).concat(['当前稿已完整呈现：'+(study.takes.filter(t=>records.has(t.id)).map(t=>t.title+(records.get(t.id)==='visual'?'（静默）':'')).join('、')||'尚无')])));
}
function values(element,rows,placeholder=null){
 element.replaceChildren();
 if(placeholder)element.append(new Option(placeholder,''));
 for(const [k,t] of rows)element.append(new Option(t,String(k)));
}
function setOffsets(key,anchor,offset=null){
 const dest=$slot('offset',key);
 values(dest,(anchor==='absolute'?study.absoluteTicks:study.offsets).map(x=>[x,(anchor==='absolute'?'第 ':'')+x+' 格']),'选时格');
 if(offset!==null)dest.value=String(offset);
}
function setSlot(key){
 const v=draft[key],field=$slot('anchor',key);
 values(field,study.anchors.map(a=>[a.id,a.label]),'选时间来源');
 field.value=v?.anchor??'';setOffsets(key,field.value,v?.offset??null);
}
function choose(id){
 stop('');study=getStudy(id);draft=startingDraft(id);records=new Map();slot='support1';thirdUnlocked=false;
 ui.result.hidden=true;ui.result.replaceChildren();
 for(const x of cases)x.setAttribute('aria-pressed',String(x.dataset.study===id));
 values(ui.take,study.takes.map(t=>[t.id,t.title]));ui.scope.value='all';
 for(const k of slots)setSlot(k);
 set(ui.brief,study.title+' · 唱段定拍 '+study.meter+'。'+(id==='guide'?
  '先跟当场两次台词收束安排承接，再给准备和正式开拍；复排的台词时长会变。':
  '这一轮乐池要带出下一句。辨认哪些时点应跟着固定谱点，第三轮会移动乐池的整段时轴。'));
 set(ui.status,'先呈现原稿，再试写四个时间来源。');showDraft();draw();controls();
}
function commit(key,clear=false){
 const anchor=$slot('anchor',key).value,offset=$slot('offset',key).value;
 if(!clear&&(!anchor||offset==='')){set(ui.status,'先选择来源和时格。');return;}
 const next=update(study.id,draft,{type:'bind',slot:key,anchor:clear?null:anchor,offset:clear?null:Number(offset)});
 if(!next){set(ui.status,'该选择没有写入。');return;}
 if(JSON.stringify(next)===JSON.stringify(draft)){set(ui.status,'与已写入设置相同。');return;}
 stop('');draft=next;slot=key;records=new Map();ui.result.hidden=true;ui.result.replaceChildren();
 if(clear)setSlot(key);
 showDraft();draw();controls();
 set(ui.status,slotName[key]+(clear?'已清除':'已写入')+'。旧回执已清空。'+(thirdUnlocked?'第三轮仍可重听；正式核对要把当前稿各轮都呈现一遍。':'先用新稿重新呈现该案的各轮排练。'));
}
function proof(){
 if(!run)return;
 const p=run.plan,elapsed=run.elapsed??-1;
 const observed=p.signals.filter(s=>s.atMs<=elapsed),done=!run.running;
 const observedNames={'support1:0':'首个承接和弦起音','support2:0':'第二个承接和弦起音','number-pickup':'唱段弱起','number-melody:0:0':'首拍旋律','number-bass:0':'首拍低音'};
 const scored=p.events.filter(e=>Object.hasOwn(observedNames,e.id)&&e.startMs<=elapsed);
 const visible=observed.length+4*scored.length;
 if(visible===shownSignalCount&&!done)return;
 shownSignalCount=visible;
 const rows=[...observed.map(s=>[s.atTick,roles[s.role]+'（无声）']),...scored.map(e=>[e.atTick,observedNames[e.id]])]
  .sort((a,b)=>a[0]-b[0]).map(([tick,label])=>label+' · 第 '+tick+' 格');
 ui.proof.replaceChildren(el('p',(done?'已呈现：':'正在呈现：')+takeName(p.take)+' · '+modeLabels[p.scope]));
 if(rows.length)ui.proof.append(list(rows));
 if(done){
  const sections=[['台词式音高轮廓',['voice']],['承接与固定乐池',['pit','pit-fixed']],['有拍号的新段',['number-melody','number-bass']]];
  const actual=sections.flatMap(([label,allowed])=>{
   const notes=p.events.filter(x=>allowed.includes(x.role));
   return notes.length?[label+'：'+Math.min(...notes.map(x=>x.atTick))+'–'+Math.max(...notes.map(x=>x.endTick))+' 格，'+notes.length+' 个音符']: [];
  });
  if(actual.length)ui.proof.append(list(actual));
  ui.proof.append(el('p','已呈现声部事件 '+p.events.length+' 个；准备与开拍信号不作为音符输出。'));
 }
}
async function playback(takeVersion){
 if(ui.take.value==='c'&&!thirdUnlocked){set(ui.status,'先完整呈现当前稿的 A、B 两轮合奏。');return;}
 const plan=auditionPlan(study.id,draft,{take:ui.take.value,scope:ui.scope.value,version:takeVersion});
 if(!plan)return;
 stop('');const owns=epoch,visual=ui['visual-only'].checked;
 if(!visual&&!plan.events.length){set(ui.status,'当前范围没有已排程的声音；若要查看信号可选静默呈现。');return;}
 pending=true;controls();set(ui.status,visual?'准备静默呈现。':'准备本机试听。');
 try{
  const t=visual?performance.now():0;
  const time=visual?{elapsedMs:()=>performance.now()-t}:await audio.start(plan,()=>epoch===owns&&!document.hidden);
  if(owns!==epoch)return;
  if(!time||document.hidden){stop('没有启动，不记回执。');return;}
  pending=false;run={plan,visual,running:true,elapsed:null,last:null,gap:false};controls();proof();
  function tick(){
   if(owns!==epoch)return;
   if(document.hidden){stop('离开页面，未完成的呈现不记回执。');return;}
   const now=time.elapsedMs();
   if(now===null||!Number.isFinite(now)){stop('声音时钟已停止，本次无回执。');return;}
   run.elapsed=Math.min(now,plan.durationMs);
   if(visual&&now>=0&&now<plan.durationMs){
    if(run.last===null?now>360:now-run.last>360)run.gap=true;
    run.last=now;
   }
   if(now>=plan.durationMs){
    if(visual&&(run.gap||plan.durationMs-(run.last??0)>360)){stop('静默时间轴没有完整呈现；请再试一次。');return;}
    run.running=false;audio.stop();
    if(plan.version==='draft'&&plan.scope==='all')records.set(plan.take,visual?'visual':'audio');
    const newThird=!thirdUnlocked&&study.takes.some(t=>t.id==='c')&&records.has('a')&&records.has('b');
    if(newThird)thirdUnlocked=true;
    set(ui.playhead,takeName(plan.take)+' · '+(visual?'静默呈现完成':'试听完成'));proof();showDraft();controls();draw();
    set(ui.status,eligible()?'本案整套当前稿已呈现，可核对。':newThird?'第三轮 C 已可选，需要你自己开始。':'可继续呈现其他轮；分轨与原稿不替代当前稿完整回执。');
   }else{
    set(ui.playhead,takeName(plan.take)+' · '+(now<0?'待起音':'第 '+Math.floor(now/plan.tickMs)+' 格'));
    proof();draw();frame=requestAnimationFrame(tick);
   }
  }
  frame=requestAnimationFrame(tick);
 }catch{if(owns===epoch)stop('本机声音不可用，可主动选择静默呈现。');}
}
function check(){
 if(!eligible())return;
 const g=grade(study.id,draft),labels={first:'第一处承接',second:'第二处承接',preparation:'准备与弱起顺序',launchWindow:'唱段首拍',clear:'留出交接空间'};
 ui.result.replaceChildren(el('h3',g.passed?'这些排练稿都完成了交接':'还有交接点要核对'),el('p',g.authority?'每一项都绑定到本案负责的来源。':'有项目绑定的来源不符合本案约定。听起来对齐的一轮，不代表其他轮也跟得上。'));
 for(const row of g.takes)ui.result.append(el('h4',takeName(row.id)),list(Object.entries(labels).map(([k,name])=>(row[k]?'顺利：':'待检查：')+name)));
 ui.result.append(el('p',[...records.values()].includes('visual')?'包含静默呈现，不声称实际听过。':'软件核对不代表真人舞台或乐池验收。'));
 ui.result.hidden=false;ui.result.focus({preventScroll:true});ui.result.scrollIntoView({block:'nearest'});
}
for(const b of cases)b.addEventListener('click',()=>{if(b.dataset.study!==study.id)choose(b.dataset.study);});
for(const k of slots){
 $slot('anchor',k).addEventListener('change',()=>{setOffsets(k,$slot('anchor',k).value);slot=k;draw();});
 $slot('offset',k).addEventListener('focus',()=>{slot=k;draw();});
 $slot('bind',k).addEventListener('click',()=>commit(k));
 $slot('clear',k).addEventListener('click',()=>commit(k,true));
}
ui['play-before'].addEventListener('click',()=>playback('before'));ui['play-draft'].addEventListener('click',()=>playback('draft'));
ui.stop.addEventListener('click',()=>stop());ui['visual-only'].addEventListener('change',()=>stop('呈现方式已选，下次主动开启。'));
ui.check.addEventListener('click',check);ui.reset.addEventListener('click',()=>choose(study.id));
ui.canvas.addEventListener('pointerup',e=>{
 if(ui.canvas.hidden||e.isPrimary===false||e.button!==0)return;
 const b=ui.canvas.getBoundingClientRect();
 const target=hitOperaPitHandoff(projectOperaPitHandoff(b.width,b.height,study,view()),e.clientX-b.left,e.clientY-b.top);
 if(target?.kind==='slot'&&Object.hasOwn(slotName,target.value)){slot=target.value;draw();set(ui.status,'已预选'+slotName[slot]+'，未写入。');}
});
ui.canvas.addEventListener('keydown',e=>{
 if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Enter',' '].includes(e.key))return;
 e.preventDefault();
 if(e.key==='Enter'||e.key===' '){$slot('anchor',slot).focus();return;}
 slot=slots[(slots.indexOf(slot)+(['ArrowLeft','ArrowUp'].includes(e.key)?3:1))%slots.length];
 draw();set(ui.status,'已预选'+slotName[slot]+'，未写入。');
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('已离开页面，声音已停止。');});
window.addEventListener('pagehide',()=>stop());
for(const m of [motion,forced])m.addEventListener?.('change',draw);
if(globalThis.ResizeObserver)new ResizeObserver(draw).observe(ui.canvas);else window.addEventListener('resize',draw);
choose('guide');
