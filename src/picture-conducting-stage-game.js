import {PICTURES,CUES,TEMPOS,METERS,LIVE_TOL,initialMap,beatMap,gradeMap,gradeGrid,picturedAt,tryCue,summarizeLive,gradePaper,inputTime,seconds} from './picture-conducting-stage-model.js';
import {createPictureTransport} from './picture-conducting-stage-audio.js';
import {mountPicture} from './picture-conducting-stage-scene.js';
const $=id=>document.getElementById('pc-'+id);
const sessions=Object.fromEntries(Object.keys(PICTURES).map(id=>[id,{draft:initialMap(),paper:{},live:null}]));
let shot='guide',kind=null,engine=null,serial=0,raf=0,displayTime=0,drawKey='';
const scene=()=>PICTURES[shot],state=()=>sessions[shot];
const transport=createPictureTransport(),stage=mountPicture($('canvas'),cue);
const lowMotion=matchMedia('(prefers-reduced-motion: reduce)');
if($('canvas').dataset.renderer==='unavailable'){$('canvas').hidden=true;$('fallback').hidden=false;}
const blockedName={
 invalid:'无效指令',quiet:'留白处',picture:'画面未到正确动作',offbeat:'不在对齐的拍点',
 piece:'材料不符',repeat:'重复指令',late:'处理时已错过发声窗口',
};
const option=(value,label)=>new Option(label,String(value));
const paperChoices=new Map();
for(const [id,definition] of Object.entries(CUES)){
 const button=document.createElement('button');button.type='button';button.dataset.cue=id;button.setAttribute('aria-disabled','true');
 button.textContent=definition.key+' · '+definition.name;
 button.addEventListener('pointerdown',e=>{if(e.button===0&&e.isPrimary!==false)cue(id,e);});
 button.addEventListener('click',e=>{if(e.detail===0)cue(id,e);});
 $('pads').append(button);
 const label=document.createElement('label');label.className='pc-paper-row';
 const select=document.createElement('select');label.append(definition.name,select);$('paper-fields').append(label);
 select.addEventListener('change',()=>{state().paper[id]=select.value===''?null:Number(select.value);clearPaperResult('非实时放置已改，需重新核对。');});
 paperChoices.set(id,select);
}
function clearPaperResult(message){const p=$('paper-result');delete p.dataset.passed;p.textContent=message;}
const mapInputs=scene().meters.map((_,i)=>{
 const group=document.createElement('fieldset'),legend=document.createElement('legend'),explain=document.createElement('p');
 const fields=document.createElement('div');fields.className='pc-fields';const meter=document.createElement('select'),bpm=document.createElement('select');
 meter.append(...METERS.map(m=>option(m,m+'/4')));bpm.append(...TEMPOS.map(n=>option(n,n+' BPM')));
 const measure=document.createElement('label'),speed=document.createElement('label');measure.append('拍号',meter);speed.append('速度',bpm);
 fields.append(measure,speed);group.append(legend,explain,fields);$('map-rows').append(group);
 group.addEventListener('change',()=>{
  halt('拍点图已改变；旧试听停止。');
  state().draft[i]={meter:Number(meter.value),bpm:Number(bpm.value)};
  state().live=null;$('map-result').textContent='拍点图已改，需重新核对。';delete $('map-result').dataset.passed;
  clearPaperResult('拍点图已改；拍号位置按新图显示。');render();
 });
 return {legend,explain,meter,bpm};
});
function pictureFrame(time,force=false){
 const data=scene(),m=picturedAt(data,time);
 displayTime=time;
 const next=data.id+':'+m.section+':'+(m.event?.time??'')+':'+m.before+':'+m.done+':'+(kind??'');
 if(force||!lowMotion.matches||next!==drawKey)stage.render({scene:data,time,isLive:Boolean(engine?.mode==='live')});
 if(force||next!==drawKey){
  drawKey=next;
  $('moment').textContent=m.before?'片头预备。':m.done?'画面结束。':
   '镜头 '+(m.section+1)+' · '+data.shots[m.section]+(m.event&&m.event.time>=data.anchors[m.section]?' · '+m.event.action:'');
 }
 // Visual clock is deliberately not a continuously announced ARIA live region.
 const digits=Math.max(0,time).toFixed(2)+' s';
 if($('clock').textContent!==digits)$('clock').textContent=digits;
}
function render(){
 const c=scene(),s=state(),grid=beatMap(c,s.draft);
 $('film-title').textContent=c.title;$('brief').textContent=c.briefing;$('hint').hidden=shot!=='guide';
 for(const id of Object.keys(PICTURES))$(id).setAttribute('aria-pressed',String(shot===id));
 for(const [i,row] of mapInputs.entries()){
  row.legend.textContent='小节 '+(i+1)+' · '+c.shots[i];
  row.explain.textContent='画面 '+seconds(c.anchors[i])+' → '+seconds(c.anchors[i+1])+'；合奏谱 '+c.meters[i]+' 个四分拍。';
  row.meter.value=String(s.draft[i].meter);row.bpm.value=String(s.draft[i].bpm);
 }
 for(const [id,select] of paperChoices){
  select.replaceChildren(option('','未放置'),...grid.beats.map(b=>option(b.index,'小节 '+(b.section+1)+' · 第 '+b.beat+' 拍 · '+seconds(b.at))));
  select.value=s.paper[id]===null||s.paper[id]===undefined?'':String(s.paper[id]);
 }
 const list=document.createElement('ol');
 const scheduled=[...c.events.map(e=>({...e,name:CUES[e.id].name})),{...c.quiet,name:'无新材料'}].sort((a,b)=>a.time-b.time);
 for(const e of scheduled){const li=document.createElement('li');li.textContent=seconds(e.time)+' · '+e.action+' · '+e.name;list.append(li);}
 $('events').replaceChildren(list);
 liveStatus();
 pictureFrame(displayTime,true);
}
function liveStatus(){
 const last=state().live,p=$('live-result');
 if(!last){delete p.dataset.passed;delete p.dataset.count;delete p.dataset.blocked;p.textContent='未完成实时交接。计入的是浏览器发出的提示，不是身体反应或真实指挥能力。';return;}
 const {outcome,blocked,mapReady,sounded}=last;
 p.dataset.passed=String(outcome.pass);p.dataset.count=String(outcome.count);p.dataset.blocked=String(outcome.blocked);
 if(!mapReady){
  p.textContent='拍点图未通过。本轮仅作试听；有 '+sounded+' 次提示发声，不计实时交接。';return;
 }
 const labels=[...new Set(blocked.map(x=>blockedName[x.reason]??blockedName.invalid))];
 p.textContent=(outcome.complete?'实时回合结束。':'实时回合未完成。')+' 实际发声交接 '+outcome.count+' / 3；已阻止 '+outcome.blocked+' 次'+(labels.length?'（'+labels.join('、')+'）':'')+'。';
}
function controls(){
 document.body.dataset.mode=kind??'idle';
 if(engine?.mode==='live')document.body.dataset.live='true';else delete document.body.dataset.live;
 $('stop').setAttribute('aria-disabled',String(!kind));
 for(const btn of $('pads').querySelectorAll('button'))btn.setAttribute('aria-disabled',String(engine?.mode!=='live'));
}
function halt(message=null,completed=false){
 ++serial;cancelAnimationFrame(raf);raf=0;
 if(engine?.mode==='live'){
  const {c,hits,blocked,mapReady}=engine;
  state().live={outcome:summarizeLive(c,hits,blocked,completed,mapReady),blocked,mapReady,sounded:hits.length};
 }
 transport.stop();kind=null;engine=null;controls();if(message)$('status').textContent=message;liveStatus();
 pictureFrame(displayTime,true);
}
function select(id){
 if(id===shot)return;halt('未开始。');shot=id;displayTime=0;$('paper').open=false;
 $('map-result').textContent='';delete $('map-result').dataset.passed;clearPaperResult('');render();
}
async function run(mode){
 halt();
 const ticket=serial,c=scene(),grid=beatMap(c,state().draft);
 kind=mode;displayTime=0;controls();pictureFrame(0,true);
 if(mode==='live'){state().live=null;liveStatus();}
 $('status').textContent=mode==='preview'?'原画预览：无声。':'正在建立拍点与画面共用的音频时钟…';
 try{
  const origin=mode==='preview'?performance.now()/1000:((await transport.start(grid,c.anchors.at(-1)))?.start??null);
  if(ticket!==serial||origin===null)return;
  const mapReady=gradeGrid(c,grid).pass;
  engine={mode,c,grid,origin,hits:[],blocked:[],mapReady};controls();
  if(mode==='live')$('status').textContent=(mapReady?'实时交接':'练习试听：拍点图未通过，暂不登记实时交接')+'。用键盘 1 / 2 / 3 或下方材料按钮。';
  if(mode==='click')$('status').textContent='播放拍点图：小节第一拍声音较高。';
  function tick(){
   if(ticket!==serial)return;
   const elapsed=(mode==='preview'?performance.now()/1000:transport.now())-origin,max=c.anchors.at(-1);
   pictureFrame(Math.min(max,Math.max(0,elapsed)));
   if(elapsed>=max+.08){
    halt(mode==='live'?'实时回合已结束。':'当前片段已结束。',true);return;
   }
   raf=requestAnimationFrame(tick);
  }
  tick();
 }catch{if(ticket===serial)halt('音频不可用，未开始实时检测。仍可无声看画面，或做非实时事件谱。');}
}
function cue(id,event){
 if(engine?.mode!=='live')return;
 const perf=performance.now(),now=transport.now(),play=engine;
 const t=inputTime(event.timeStamp,perf,performance.timeOrigin,now,play.origin);
 const result=tryCue(play.c,play.grid,play.hits,id,t);
 if(!result.accepted){play.blocked.push(result);return;}
 const beat=play.grid.beats[result.beat];
 const deadline=play.origin+Math.min(beat.at,result.target)+LIVE_TOL;
 // A native input may have been on time while an overloaded handler missed the available
 // sound window. Such a cue is neither sounded nor credited.
 if(!transport.material(id,deadline)){play.blocked.push({accepted:false,reason:'late'});return;}
 play.hits.push(result);
}
$('check').addEventListener('click',()=>{
 const g=gradeMap(scene(),state().draft),p=$('map-result');
 p.dataset.passed=String(g.pass);
 if(g.pass){p.textContent='拍点图通过：拍号与三个镜头区间吻合。';return;}
 p.textContent='检查拍号：'+(g.meter?'一致':'需修正')+'；交界偏差（毫秒，负数为提前）：'+g.errors.slice(1).map(x=>String(Math.round(x*1000))).join(' / ')+'。';
});
$('paper-check').addEventListener('click',()=>{
 const c=scene(),grid=beatMap(c,state().draft),p=$('paper-result');
 if(!gradeGrid(c,grid).pass){p.dataset.passed='false';p.textContent='当前拍点图未通过。可先编排，但不会登记谱表通过。';return;}
 const g=gradePaper(c,grid,state().paper);p.dataset.passed=String(g.pass);
 p.textContent=(g.pass?'谱表规划通过。':'谱表规划待复核。')+' 匹配 '+g.count+' / 3，错放 '+g.blocked+'。不属于实时交接。';
});
for(const id of Object.keys(PICTURES))$(id).addEventListener('click',()=>select(id));
for(const k of ['preview','click','live'])$(k).addEventListener('click',()=>run(k));
$('stop').addEventListener('click',()=>{if(kind)halt('已停止；中断回合不算完成。');});
document.addEventListener('keydown',e=>{
 if(!kind||e.defaultPrevented||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.target.closest?.('input,select,textarea,[contenteditable]:not([contenteditable="false"]),dialog[open]'))return;
 if(e.key==='Escape'){e.preventDefault();halt('已停止；中断回合不算完成。');return;}
 const code={1:'a',2:'b',3:'c'}[e.key];
 if(code&&!e.repeat&&engine?.mode==='live'){e.preventDefault();cue(code,e);}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&kind)halt('已切离页面；播放和交接停止。');});
window.addEventListener('pagehide',()=>halt());
$('paper').addEventListener('toggle',()=>{if($('paper').open&&kind)halt('已转入非实时事件谱，实时回合停止。');});
lowMotion.addEventListener?.('change',()=>pictureFrame(displayTime,true));
controls();render();
