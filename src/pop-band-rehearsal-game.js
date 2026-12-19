import { getStudy, startingDraft, update, grade, auditionPlan } from './pop-band-rehearsal-model.js';
import { createBandLessonTransport } from './pop-band-rehearsal-audio.js';
import { projectPopBandRehearsal, hitPopBandRehearsal, drawPopBandRehearsal } from './pop-band-rehearsal-scene.js';

const get=k=>document.getElementById('pbr-'+k);
const text=(k,v)=>{const e=get(k);if(e&&e.textContent!==v)e.textContent=v;};
const canvas=get('canvas'), motion=matchMedia('(prefers-reduced-motion: reduce)'), forced=matchMedia('(forced-colors: active)');
const modes=[...document.querySelectorAll('[data-study]')], stationSelect=get('station');
const fieldSelect=get('field'), valueSelect=get('value'), visual=get('visual-only');
const keys=['drums','bass','keys'];
const roles={drums:'鼓组 · 原节奏',bass:'低音 · 可编辑',keys:'键盘 · 原入口'};
const fieldNames={onset:'起音格',duration:'保持格数',pitch:'音高'};
const fields=[...[0,1].flatMap(i=>Object.entries(fieldNames).map(([name,label])=>['n'+i+'-'+name,'第 '+(i+1)+' 段 · '+label])),
 ['mode','教师示范怎样进入']];
const tone=m=>['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][m%12]+(Math.floor(m/12)-1);
let ctx, projection;
try { ctx=canvas.getContext('2d'); } catch { /* native controls */ }
try { visual.checked=JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted===true; } catch { /* project is not stored */ }

let id='guide', study=getStudy(id), draft=startingDraft(id), station='bass', field='n0-onset';
let mixPlan=auditionPlan(id,draft,'mix');
let active=null, revision=0, transportEpoch=0, frame=0, evidence=null;
const transport=createBandLessonTransport(()=>{
 if(active){stop();text('status','音频中断，本次没有留下可核对的播放。请手动重试。');}
});
function options(target,rows,picked){
 target.replaceChildren(...rows.map(([value,label])=>{
  const o=document.createElement('option');o.value=String(value);o.textContent=label;return o;
 }));
 if(rows.some(([v])=>String(v)===String(picked)))target.value=String(picked);
}
function redraw(){
 if(!ctx||canvas.hidden)return;
 const {width,height}=canvas.getBoundingClientRect();
 if(width<2||height<2)return;
 const w=Math.round(width),h=Math.round(height),dpr=Math.max(1,Math.min(1.65,devicePixelRatio||1,1440/w));
 const pixels=[Math.round(w*dpr),Math.round(h*dpr)];
 if(canvas.width!==pixels[0]||canvas.height!==pixels[1]){canvas.width=pixels[0];canvas.height=pixels[1];}
 ctx.setTransform(dpr,0,0,dpr,0,0);
 const view={station,activeStation:station,draft,plan:mixPlan,play:active?.picture??null,reducedMotion:motion.matches,forcedColors:forced.matches};
 projection=projectPopBandRehearsal(w,h,study,view);
 drawPopBandRehearsal(ctx,projection,study,view);
}
function roleProof(plan=mixPlan,scope='draft'){
 if(!plan){text('role-proof','尚没有可呈现的声部。');return;}
 const size=role=>plan.events.filter(e=>e.role===role).length;
 const when=role=>[...new Set(plan.events.filter(e=>e.role===role).map(e=>{
  const t=(e.atMs-plan.learnerStartMs)/study.tickMs;
  const end=(e.endMs-plan.learnerStartMs)/study.tickMs;
  return t+'→'+end;
 }))].join('、');
 const beatStarts=plan.events.filter(e=>e.role==='beat').map(e=>(e.atMs-plan.learnerStartMs)/study.tickMs);
 const base=['鼓组 '+size('beat')+' 次'+(beatStarts.length?'（起音 '+beatStarts.join('、')+' 格）':''),'键盘 '+size('keys')+' 个音'+(size('keys')?('（'+when('keys')+' 格）'):'') ,
  '低音 '+size('learner')+' 个音'+(size('learner')?('（学员段 '+when('learner')+' 格）'):'')];
 const demo=size('teacher-demo'),echo=size('teacher-shadow'),count=size('count');
 if(count)base.push('预备拍 '+count+' 次');
 if(demo)base.push('教师先示范 '+demo+' 个音（'+when('teacher-demo')+' 格，合奏从 0 格起）');
 if(echo)base.push('教师和低音在目标段同步 '+echo+' 个音（'+when('teacher-shadow')+' 格），不算学员独立完成');
 const prefix=scope==='draft'?'当前草稿声部：':visual.checked?'谱表呈现，不是试听：':'本轮播放计划：';
 text('role-proof',prefix+base.join('；')+'。');
}
function showProof(){
 const v=visual.checked, complete=grade(id,draft)?.complete;
 const ok=Boolean(evidence&&evidence.revision===revision&&evidence.visual===v);
 get('check').disabled=!complete||!ok||Boolean(active);
 get('stop').disabled=!active;
 text('play-proof',ok?(v?'当前谱稿与完整配合图已呈现；不计试听。':'已完整播放当前合奏；是否独立仍需检查。'):
   '只有完整呈现当前合奏才可检查，分声部预览不能代替。');
}
function stop(){
 transportEpoch++;cancelAnimationFrame(frame);active=null;transport.stop();
 showProof();text('playhead','合奏计时待命。');roleProof();redraw();
}
function clearEvidence(){
 stop();revision++;evidence=null;
 const r=get('result');r.hidden=true;r.replaceChildren();
 delete r.dataset.passed;delete r.dataset.modality;
 showProof();
}
function detail(){
 if(field==='mode')return {type:'mode',current:draft.mode,options:study.modes.map(m=>[m.id,m.label])};
 const [lo,type]=field.split('-'),index=Number(lo.slice(1)),s=study.slots[index];
 const list=s[type+'Options'];
 return {index,type,current:draft.events[index][type],options:list.map(x=>[x,type==='pitch'?tone(x):String(x)+' 格'])};
}
function buttons(){
 const {current}=detail();
 get('commit').disabled=valueSelect.value===''||String(current)===valueSelect.value;
 get('clear').disabled=current===null;
}
function sync(){
 stationSelect.value=station;
 fieldSelect.value=field;
 const d=detail();
 options(valueSelect,[['','未设置'],...d.options],d.current??'');
 buttons();redraw();
}
function showDraft(){
 const ul=get('draft');
 const rows=draft.events.map((entry,i)=>{
  const li=document.createElement('li');
  li.textContent=study.slots[i].label+'：'+(entry.pitch===null?'未写音高':tone(entry.pitch))+
    ' · '+(entry.onset===null?'未定起音':('第 '+entry.onset+' 格起'))+
    ' · '+(entry.duration===null?'未定时值':('保持 '+entry.duration+' 格'));
  return li;
 });
 const mode=document.createElement('li');
 mode.textContent='教师角色：'+(study.modes.find(m=>m.id===draft.mode)?.label??'未选择');rows.push(mode);
 ul.replaceChildren(...rows);
}
function brief(){
 const w=study.windows;
 const clock=study.label+' · '+study.meter+' · 每格 '+study.tickMs+' 毫秒。';
 const keysWindow='键盘专属入口为第 '+w.keysEntry.startTick+' 格起、持续 '+(w.keysEntry.endTick-w.keysEntry.startTick)+' 格。';
 if(id==='guide')text('summary',clock+keysWindow+'预备用第 '+w.pickup.onsets.join(' 或 ')+' 格，最晚第 '+w.pickup.stopTick+
   ' 格收音；回应可从第 '+w.response.onsets.join(' 或 ')+' 格进入，至少保持 2 格、最晚第 '+w.response.stopTick+
   ' 格结束。示范音高：'+study.slots.map(s=>s.label+' '+s.harmonyPitches.map(tone).join(' 或 ')).join('；')+'。');
 else text('summary',clock+keysWindow+'先在第一小节的弱分拍预备、键盘入场前收音；等键盘入口结束再回应，至少保持两格，不盖过固定尾音。两段分别用本题指定的 A 小三和弦、G 小三和弦的低区根音或三音。');
 roleProof();
 text('mode-note',id==='guide'?'先听带原有错误的乐队草稿，再选择修订动作与教师示范方式。':
   '迁移：换了节拍、速度和配合位置，保留原始草稿错误供你重新定位。');
}
function choose(next){
 if(!['guide','transfer'].includes(next))return;
 id=next;study=getStudy(id);draft=startingDraft(id);mixPlan=auditionPlan(id,draft,'mix');station='bass';field='n0-onset';
 clearEvidence();
 for(const b of modes)b.setAttribute('aria-pressed',String(b.dataset.study===id));
 options(stationSelect,keys.map(k=>[k,roles[k]]),station);
 options(fieldSelect,fields,field);
 brief();sync();showDraft();
 text('status','选择一个工位或直接编辑低音，再显式播放。');
}
function commit(clear){
 const {type,index}=detail(), raw=clear?'':valueSelect.value;
 const value=raw===''?null:type==='mode'?raw:Number(raw);
 const next=update(id,draft,{type,index,value});
 if(!next||next===draft){text('status','草稿未改变。');return;}
 draft=next;mixPlan=auditionPlan(id,draft,'mix');clearEvidence();sync();showDraft();valueSelect.focus({preventScroll:true});
 text('status','已写入当前练习草稿。上个版本的播放不用于本版检查。');
}
function filterPlan(scope){
 if(scope!=='keys')return auditionPlan(id,draft,scope);
 const plan=auditionPlan(id,draft,'mix');
 return plan&&{...plan,events:plan.events.filter(e=>e.role==='keys')};
}
function complete(run){
 if(active!==run||run.revision!==revision||document.hidden)return;
 const ok=run.scope==='mix'&&run.witness&&run.eligible;
 if(ok)evidence={revision,visual:run.visual};
 stop();
 text('status',ok?'当前合奏已完整呈现，可检查各条证据。':
   run.scope==='mix'&&!run.eligible?'试听诊断结束。写完两个音并选定教师方式，再开始可核对的合奏。':
   run.scope==='mix'?'没有呈现完整的目标段，不计本次证据；可手动重试。':'分轨比较结束，不计作完整合奏。');
}
function tick(run){
 if(active!==run)return;
 const t=run.clock();
 if(!Number.isFinite(t)||document.hidden){
  stop();text('status','当前播放中断或页面已离开，本轮不记证据。');return;
 }
 if(t>=run.plan.durationMs){complete(run);return;}
 const current=(t-run.plan.learnerStartMs)/study.tickMs;
 const cell=Math.floor(current);
 run.picture={plan:run.plan,elapsedMs:t,tick:current,ms:t,scope:run.scope,station};
 text('playhead',current<0?'目标合奏之前的准备段。':current>=study.tickCount?
  '目标合奏已结束，正在收尾。':'合奏时间尺 · 第 '+cell+' / '+study.tickCount+' 格。');
 redraw();
 if(run.scope==='mix'&&current>=study.windows.response.startTick&&current<study.windows.response.endTick)run.witness=true;
 frame=requestAnimationFrame(()=>tick(run));
}
async function play(scope){
 const plan=filterPlan(scope), v=visual.checked;
 if(!plan||!plan.events.length){
  text('status','此刻没有可播放事件；请先选择示范方式或写入所需音符。');return;
 }
 stop();
 const token=transportEpoch,run={scope,revision,plan,visual:v,witness:false,
  eligible:grade(id,draft)?.complete===true,picture:null};
 active=run;showProof();roleProof(plan,scope);
 text('status',v?'正在呈现本轮谱表。':'正在开启声音…');
 try{
  if(v){const start=performance.now();run.clock=()=>performance.now()-start;}
  else{
   const output=await transport.start(plan);
   if(token!==transportEpoch||active!==run)return;
   if(!output)throw Error('No audio plan');
   run.clock=output.elapsedMs;
  }
  if(token!==transportEpoch||active!==run||document.hidden){if(active===run)stop();return;}
  tick(run);
 }catch{
  if(active!==run)return;
  stop();text('status','无法打开声音。可重试，或显式选择只核对谱表。');
 }
}
function result(){
 if(get('check').disabled)return;
 const score=grade(id,draft), pane=get('result'), title=document.createElement('h3'), list=document.createElement('ul');
 title.textContent=(visual.checked?'谱表／排练方案核对':'软件合奏核对')+' · '+(score.passed?'符合本题约束':'继续修订');
 for(const [label,good] of [['预备低音起音',score.setup],['键盘入口后的回应起音',score.window],
  ['预备收音与回应时值',score.release],['两段低音的音高',score.pitch],['目标段没有教师同步重叠',score.independent]]){
  const li=document.createElement('li');li.textContent=label+'：'+(good?'符合':'需修订');list.append(li);
 }
 const note=document.createElement('p');
 note.textContent='教师同步示范可以帮助排练，但本题不把覆盖在学生声部上的示范当成独立完成。这是程序里的模拟排练，不评真实学生、课堂教学效果或教师资历。';
 pane.replaceChildren(title,list,note);pane.dataset.passed=String(score.passed);
 pane.dataset.modality=visual.checked?'visual':'audio';pane.hidden=false;
 title.tabIndex=-1;title.focus({preventScroll:true});title.scrollIntoView({block:'nearest'});
}
function pickStation(value){
 if(!keys.includes(value))return;
 station=value;sync();
 text('status',roles[value]+'。分轨可作比较，不作为检查结果。');
}
for(const b of modes)b.addEventListener('click',()=>choose(b.dataset.study));
stationSelect.addEventListener('change',()=>pickStation(stationSelect.value));
fieldSelect.addEventListener('change',()=>{field=fieldSelect.value;sync();});
valueSelect.addEventListener('change',buttons);
get('commit').addEventListener('click',()=>commit(false));
get('clear').addEventListener('click',()=>commit(true));
get('reset').addEventListener('click',()=>choose(id));
get('check').addEventListener('click',result);
visual.addEventListener('change',()=>clearEvidence());
for(const [key,scope] of [['play-clock','clock'],['play-keys','keys'],['play-learner','solo'],['play-full','mix']])
 get(key)?.addEventListener('click',()=>play(scope));
get('stop').addEventListener('click',()=>{stop();text('status','已停止；本次未完成部分不记为证据。');});
canvas.addEventListener('click',event=>{
 if(!projection||active)return;
 const r=canvas.getBoundingClientRect();
 const hit=hitPopBandRehearsal(projection,event.clientX-r.left,event.clientY-r.top);
 if(hit?.kind==='station')pickStation(hit.value);
});
canvas.addEventListener('keydown',event=>{
 if(!['ArrowLeft','ArrowRight'].includes(event.key)||active)return;
 event.preventDefault();
 pickStation(keys[(keys.indexOf(station)+(event.key==='ArrowLeft'?2:1))%3]);
});
const leave=()=>{if(active){stop();text('status','离开页面已停止，返回后请手动播放。');}};
window.addEventListener('pagehide',leave);
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();});
function preference(){
 const hidden=!ctx||forced.matches;
 canvas.hidden=hidden;get('fallback').hidden=!hidden;
 if(get('stage-keys'))get('stage-keys').hidden=hidden;
 redraw();
}
forced.addEventListener('change',preference);motion.addEventListener('change',redraw);
if(ctx&&typeof ResizeObserver==='function')new ResizeObserver(redraw).observe(canvas);
else window.addEventListener('resize',redraw);
preference();choose('guide');
