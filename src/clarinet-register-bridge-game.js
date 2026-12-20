import {getStudy,startingDraft,update,grade,auditionPlan} from './clarinet-register-bridge-model.js';
import {createClarinetBridgeTransport} from './clarinet-register-bridge-audio.js';
import {projectClarinetRegisterBridge,hitClarinetRegisterBridge,drawClarinetRegisterBridge} from './clarinet-register-bridge-scene.js';
const dom=k=>document.getElementById('crb-'+k);
const ui=Object.fromEntries(['canvas','stage-keys','fallback','start-body','start-register','write-start','body-tick','body','write-body','clear-body',
 'register-tick','register','write-register','clear-register','articulation','write-articulation','scope','play-before','play-draft','stop','visual-only','playhead',
 'proof','ledger','brief','check','reset','result','status'].map(k=>[k,dom(k)]));
const choices=[...document.querySelectorAll('[data-study]')];
const modeLabels={all:'合奏与下句',clarinet:'只听单簧管',band:'只听乐队与下句'},tracks={body:'按孔组合',register:'换区键'};
const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const note=m=>names[m%12]+(Math.floor(m/12)-1);
const motion=matchMedia('(prefers-reduced-motion: reduce)'),forced=matchMedia('(forced-colors: active)');
const audio=createClarinetBridgeTransport({interrupted:()=>stop('声音中断，未完成的呈现不记回执。')});
let study,draft,track='register',run=null,frame=0,pending=false,version=0,completed=null,ctx;
try{ctx=ui.canvas.getContext('2d');}catch{/* native controls remain usable */}
const set=(el,s)=>{if(el.textContent!==s)el.textContent=s;};
const el=(tag,value)=>{const x=document.createElement(tag);x.textContent=value;return x;};
const list=rows=>{const out=document.createElement('ul');out.append(...rows.map(r=>el('li',r)));return out;};
function controls(){ui.stop.disabled=!pending&&!run?.running;ui.check.disabled=!completed||pending||!!run?.running;}
function view(){return {track,draft,play:run?{plan:run.plan,elapsedMs:run.elapsed,visual:run.visual,completed:!run.running}:null,reducedMotion:motion.matches};}
function draw(){
 const usable=!!ctx&&!forced.matches,displaced=!usable&&document.activeElement===ui.canvas;
 ui.canvas.hidden=!usable;ui.canvas.tabIndex=usable?0:-1;ui['stage-keys'].hidden=!usable;ui.fallback.hidden=usable;
 if(displaced&&!document.hidden)ui.scope.focus({preventScroll:true});
 if(!usable)return;
 const {width:w,height:h}=ui.canvas.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);
 if(w<=0||h<=0)return;
 const a=Math.round(w*d),b=Math.round(h*d);
 if(ui.canvas.width!==a||ui.canvas.height!==b){ui.canvas.width=a;ui.canvas.height=b;}
 ctx.setTransform(d,0,0,d,0,0);const v=view();
 drawClarinetRegisterBridge(ctx,projectClarinetRegisterBridge(w,h,study,v),study,v);
}
function stop(reason='已停止；未完成的呈现不记回执。'){
 version++;audio.stop();cancelAnimationFrame(frame);run=null;pending=false;ui.proof.replaceChildren();set(ui.playhead,'尚未呈现。');
 if(reason)set(ui.status,reason);controls();if(study)draw();
}
function bodyLabel(k){return study.bodies.find(b=>b.id===k)?.label??'未选';}
function statesLabel(){return [bodyLabel(draft.startBody),draft.startRegister?'开':'关'];}
function showDraft(){
 const [body,reg]=statesLabel();
 ui.ledger.replaceChildren(list([
  '起始：'+body+'，换区键'+reg,
  '按孔组合变更：'+(draft.bodyChange?'第 '+draft.bodyChange.atTick+' 格，'+bodyLabel(draft.bodyChange.body):'未写变更'),
  '换区键变更：'+(draft.registerChange?'第 '+draft.registerChange.atTick+' 格，'+(draft.registerChange.active?'开':'关'):'未写变更'),
  '发音段：'+(draft.articulation==='continuous'?'一个连续合成声源':'两个合成声源，中间留空'),
  '谱面目标：'+study.score.map(s=>note(s.writtenMidi)+'（实际 '+note(s.concertMidi)+'）').join(' → '),
 ]));
}
function options(u,rows){u.replaceChildren(...rows.map(([k,label])=>new Option(label,String(k))));}
function setControls(){
 const optionsBody=study.bodies.map(b=>[b.id,b.label]),times=study.editTicks.map(t=>[t,t+' 格']);
 for(const item of ['start-body','body'])options(ui[item],optionsBody);
 for(const item of ['body-tick','register-tick'])options(ui[item],times);
 ui['start-body'].value=draft.startBody;ui['start-register'].value=draft.startRegister?'on':'off';
 ui['body-tick'].value=String(draft.bodyChange?.atTick??study.switchTick);ui.body.value=draft.bodyChange?.body??draft.startBody;
 ui['register-tick'].value=String(draft.registerChange?.atTick??study.switchTick);ui.register.value=(draft.registerChange?.active??draft.startRegister)?'on':'off';
 ui.articulation.value=draft.articulation;
}
function choose(id){
 stop('');study=getStudy(id);draft=startingDraft(id);completed=null;track='register';ui.scope.value='all';
 ui.result.hidden=true;ui.result.replaceChildren();
 for(const node of choices)node.setAttribute('aria-pressed',String(node.dataset.study===id));
 set(ui.brief,study.title+' · '+study.meter+' · 第 '+study.switchTick+' 格衔接两音。'+
   (id==='guide'?'这一次只分离换区键的作用，保持同一按孔组合。':'喉音起始已使用换区键；依原谱改换按孔组合，再听它返回合奏。'));
 set(ui.status,'先试听原稿，再写入要修改的开关或按孔组合。');
 setControls();showDraft();controls();draw();
}
function write(action,message,selected=track){
 const n=update(study.id,draft,action);
 if(!n){set(ui.status,'没有写入；请检查选择范围。');return;}
 if(JSON.stringify(n)===JSON.stringify(draft)){set(ui.status,'当前设置已与写入一致。');return;}
 stop('');draft=n;track=selected;completed=null;ui.result.hidden=true;ui.result.replaceChildren();
 showDraft();controls();draw();set(ui.status,message+'。重新呈现合奏后才核对本稿。');
}
function proof(p,done=false){
 const rows=p.events.map(e=>e.role==='clarinet'?
  '单簧管 '+e.startMs+'–'+e.endMs+' ms：'+e.steps.map(s=>s.atMs+' ms '+note(s.writtenMidi)+'（实际 '+note(s.midi)+'）').join(' → '):
  (e.role==='cue'?'固定下句':'乐队')+' '+e.startMs+'–'+e.endMs+' ms · '+note(e.midi));
 const stateRows=p.stateSteps.map(x=>x.atMs+' ms · '+bodyLabel(x.body)+' · 换区键'+(x.register?'开':'关'));
 ui.proof.replaceChildren(el('p',(done?'已呈现：':'当前呈现：')+modeLabels[p.scope]+' · '+(p.version==='before'?'原稿':'当前稿')),list(rows));
 if(stateRows.length)ui.proof.append(el('p','本次呈现中的控制状态'),list(stateRows));
}
async function playback(take){
 const plan=auditionPlan(study.id,draft,{version:take,scope:ui.scope.value});
 if(!plan)return;
 stop('');const owner=version,visual=ui['visual-only'].checked;pending=true;controls();
 set(ui.status,visual?'准备静默呈现。':'准备本机试听。');
 try{
  const now=visual?performance.now():0;
  const time=visual?{elapsedMs:()=>performance.now()-now}:await audio.start(plan,()=>owner===version&&!document.hidden);
  if(owner!==version)return;
  if(!time||document.hidden){stop('没有开始，不记回执。');return;}
  run={plan,visual,running:true,elapsed:null,last:null,gap:false};pending=false;controls();proof(plan);
  function tick(){
   if(owner!==version)return;
   if(document.hidden){stop('离开页面，未完成的不记回执。');return;}
   const t=time.elapsedMs();
   if(t===null||!Number.isFinite(t)){stop('声音时钟已停止，不记回执。');return;}
   run.elapsed=Math.min(plan.durationMs,t);
   if(visual&&0<=t&&t<plan.durationMs){
    if(run.last===null?t>300:t-run.last>300)run.gap=true;
    run.last=t;
   }
   if(t>=plan.durationMs){
    if(visual&&(run.gap||plan.durationMs-(run.last??0)>300)){stop('时间轴未完整呈现，请再试一次。');return;}
    run.running=false;audio.stop();
    if(plan.version==='draft'&&plan.scope==='all')completed=visual?'visual':'audio';
    set(ui.playhead,modeLabels[plan.scope]+' · '+(visual?'静默呈现完成':'本机试听完成'));
    proof(plan,true);set(ui.status,completed?'已完整呈现当前合奏，可核对这份草稿。':'只呈现了原稿或分轨；核对当前草稿需要合奏完整呈现。');
    controls();draw();
   }else{
    set(ui.playhead,modeLabels[plan.scope]+' · '+(t<0?'待起音':Math.floor(t/plan.tickMs)+' 格'));
    draw();frame=requestAnimationFrame(tick);
   }
  }
  frame=requestAnimationFrame(tick);
 }catch{if(owner===version)stop('本机声音不可用，可选择静默呈现。');}
}
function showGrade(){
 if(!completed||pending||run?.running)return;const r=grade(study.id,draft);
 const labels={before:'第一个音',after:'第二个音',timing:'两音的衔接时刻',mechanism:'本任务指定的控制分离',articulation:'连续合成声段'};
 ui.result.replaceChildren(el('h3',r.passed?'换区与合奏入口符合本案':'还有一项值得对照原谱'),
  list(Object.entries(labels).map(([k,label])=>(r[k]?'通过：':'待检查：')+label)),
  el('p',completed==='visual'?'这是静默核对，不表示听过。':'此处只检验名义按键、时序和合成声音，不评真实指法或吹奏。'));
 ui.result.hidden=false;ui.result.focus({preventScroll:true});ui.result.scrollIntoView({block:'nearest'});
}
for(const b of choices)b.addEventListener('click',()=>{if(b.dataset.study!==study.id)choose(b.dataset.study);});
ui['write-start'].addEventListener('click',()=>write({type:'start',body:ui['start-body'].value,register:ui['start-register'].value==='on'},'已写入起始状态'));
ui['write-body'].addEventListener('click',()=>write({type:'body',body:ui.body.value,atTick:Number(ui['body-tick'].value)},'已写入按孔组合变化','body'));
ui['clear-body'].addEventListener('click',()=>write({type:'body',body:null,atTick:null},'已撤回按孔组合变化','body'));
ui['write-register'].addEventListener('click',()=>write({type:'register',active:ui.register.value==='on',atTick:Number(ui['register-tick'].value)},'已写入换区键变化','register'));
ui['clear-register'].addEventListener('click',()=>write({type:'register',active:null,atTick:null},'已撤回换区键变化','register'));
ui['write-articulation'].addEventListener('click',()=>write({type:'articulation',value:ui.articulation.value},'已写入声段方式'));
ui['play-before'].addEventListener('click',()=>playback('before'));ui['play-draft'].addEventListener('click',()=>playback('draft'));
ui.stop.addEventListener('click',()=>stop());ui['visual-only'].addEventListener('change',()=>stop('呈现方式已选，下次主动试听才生效。'));
ui.check.addEventListener('click',showGrade);ui.reset.addEventListener('click',()=>choose(study.id));
ui.canvas.addEventListener('pointerup',e=>{
 if(ui.canvas.hidden||e.isPrimary===false||e.button!==0)return;
 const r=ui.canvas.getBoundingClientRect(),p=projectClarinetRegisterBridge(r.width,r.height,study,view());
 const hit=hitClarinetRegisterBridge(p,e.clientX-r.left,e.clientY-r.top);
 if(hit?.kind==='track'&&Object.hasOwn(tracks,hit.value)){track=hit.value;draw();set(ui.status,'只预选'+tracks[track]+'，尚未写入。');}
});
ui.canvas.addEventListener('keydown',e=>{
 if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter',' '].includes(e.key))return;
 e.preventDefault();
 if(e.key==='Enter'||e.key===' '){ui[track+'-tick'].focus();return;}
 track=e.key==='ArrowLeft'||e.key==='ArrowUp'?'body':'register';draw();set(ui.status,'只预选'+tracks[track]+'。');
});
for(const m of [motion,forced])m.addEventListener?.('change',draw);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('已离开页面，试听停止。');});
window.addEventListener('pagehide',()=>stop());
if(globalThis.ResizeObserver)new ResizeObserver(draw).observe(ui.canvas);else window.addEventListener('resize',draw);
choose('guide');
