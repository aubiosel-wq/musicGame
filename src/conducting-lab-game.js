import { ANCHOR,GATES,makeRound,beginTrace,keyboardTrace,keyStroke,traceStroke,gradeRound } from './conducting-lab-model.js';
import { mountConductingScene } from './conducting-lab-scene.js';

const $=id=>document.getElementById('cd-'+id);
const methodButtons=[...document.querySelectorAll('[data-input]')], modeButtons=[...document.querySelectorAll('[data-mode]')];
const preference=matchMedia('(prefers-reduced-motion: reduce)');
const keys={KeyP:'prep',Digit1:'one',Digit2:'two',Digit3:'three',Digit4:'four',KeyR:'R',KeyX:'C'};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const errors={order:'经过了顺序外的拍区。',repeat:'重复经过了上一拍。',jump:'轨迹出现大幅跳跃。',direction:'入拍方向或连续采样不符合示例轨迹。',lift:'中途松开了指挥棒。'};
let mode='guided',method='pointer',unlocked=false,silent=false,scene,context=null,run=null,seq=0,frame=0;
let position=ANCHOR,trail=[];
const fadingMasters=new Set();
const current=()=>run?.round??makeRound(mode);
function status(message){if($('status').textContent!==message)$('status').textContent=message;}
function refresh(){
 const r=current(),i=run?.trace?.index??0;
 scene?.render({guided:mode==='guided',active:Boolean(run&&method==='pointer'),strokes:r.strokes,next:r.strokes[i],pos:position,trail,reduced:preference.matches,sounding:run?.sounding});
}
function modeLabels(){
 const r=current();
 $('ticket').textContent='排练工单 / '+r.bpm+' BPM · '+r.first+'进入';
 $('title').textContent=mode==='guided'?'四拍入场与收束':'三拍弱起与截音';
 $('brief').textContent=mode==='guided'
  ? '听四个预备脉冲，最后一个脉冲抬起预备。随后从第一拍进入，完成两小节，再做收拍预备和截音。'
  : '速度换为 104 BPM。四个脉冲只用来校准速度：在最后一个脉冲作左侧预备，乐句以第 3 拍弱起（3、4、1、2、3、4），随后收束。舞台不会显示下一拍点。';
 $('instruction').textContent=method==='keys'?'P 预备；1 下、2 内、3 外、4 上；R 收拍预备，X 截音。此模式不评空间手势。'
  :'在圆环内按住，连续移动直到截音。预备的运动速度会影响虚拟乐团的力度，但不是评分项。';
 $('visual-note').textContent=mode==='guided'?'淡线指向当前目标；保持手势连续。':'实演没有轨迹目标或正确顺序标记。';
 $('keys').hidden=method!=='keys';
 for(const b of methodButtons){b.setAttribute('aria-pressed',String(b.dataset.input===method));if(b.dataset.input==='pointer')b.disabled=!scene?.available;}
 for(const b of modeButtons)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
}
function tone(out,at,hz,duration,level,type='sine'){
 const o=context.createOscillator(),g=context.createGain();
 o.type=type;o.frequency.value=hz;g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(level,at+.012);
 g.gain.exponentialRampToValueAtTime(level*.47,at+duration*.58);g.gain.exponentialRampToValueAtTime(.0001,at+duration);
 o.connect(g).connect(out);o.addEventListener('ended',()=>{o.disconnect();g.disconnect();},{once:true});o.start(at);o.stop(at+duration+.006);
 run?.nodes.push(o);
}
function time(event){
 if(!run)return -99;
 const t=Number.isFinite(event?.timeStamp)&&Math.abs(event.timeStamp-performance.now())<1000?event.timeStamp:performance.now();
 if(!context||run.start===null)return(t-run.wall)/1000;
 const stamp=context.getOutputTimestamp?.();
 if(stamp?.contextTime>0&&stamp.performanceTime>0&&Math.abs(t-stamp.performanceTime)<1000){
  return stamp.contextTime+(t-stamp.performanceTime)/1000-run.start;
 }
 return context.currentTime+(t-performance.now())/1000-run.start;
}
function hush(){
 if(!run?.band||!context)return;
 run.band.gain.setTargetAtTime(0,context.currentTime,.028);
 run.sounding=false;
}
function accepted(result){
 if(!result)return;
 if(!result.accepted){status(errors[result.error]??'这个动作没有被识别。');return;}
 const token=result.token,r=run.round;
 if(token==='P'||token==='Q')run.energy=clamp((result.velocity??2.25)/4,.38,1);
 else if(token==='R'){
  run.sounding=false;if(run.band&&context)run.band.gain.setTargetAtTime(.62,context.currentTime,.033);
 }else if(token==='C'){hush();}
 else {
  run.sounding=true;
  if(context&&run.band&&!silent){
   const at=context.currentTime+.023, idx=['one','two','three','four'].indexOf(token), midi=[48,52,55,53][idx];
   const notes=[midi,midi+7,midi+12+([0,3,0,4][idx])];
   notes.forEach((n,j)=>tone(run.band,at,440*2**((n-69)/12),Math.max(.14,r.beat*(j===0?1.18:.68)),(.09+j*.017)*run.energy,j===0?'sine':'triangle'));
  }
 }
 status('已记录 '+run.trace.index+' / '+r.strokes.length+' 个动作。');
}
function mount(){
 scene=mountConductingScene($('canvas'),{
  down(point,event){
   if(!run||method!=='pointer'||run.trace)return false;
   const trace=beginTrace(...point,time(event));if(!trace){status('请在青色起棒环内按下并保持。');return false;}
   run.trace=trace;position=point;trail=[point];refresh();return true;
  },
  move(point,event){
   if(!run||method!=='pointer'||!run.trace)return;
   position=point.map(n=>clamp(n,-1.12,1.12));trail.push(position);if(trail.length>18)trail.shift();
   const t=time(event);
   if(t>=run.round.beat*2.24)accepted(traceStroke(run.trace,run.round,...position,t));
   else{run.trace.last=position;run.trace.lastT=t;}
   refresh();
  },
  end(){
   if(!run||!run.trace||run.trace.index>=run.round.strokes.length)return;
   run.trace.errors.push({code:'lift',index:run.trace.index});status('手势中断。保持按住直到截音，或重启本轮。');
  },
 });
 $('canvas').hidden=!scene.available;$('fallback').hidden=scene.available;
 if(!scene.available)method='keys';
 modeLabels();refresh();
}
function resetRun(){
 seq++;cancelAnimationFrame(frame);
 const old=run;run=null;
 if(old?.master&&context){
  const at=context.currentTime;old.master.gain.setTargetAtTime(0,at,.025);
  for(const node of old.nodes)try{node.stop(at+.09);}catch{}
  const teardown=()=>{old.band?.disconnect();old.master.disconnect();};
  const retired={teardown,timer:0};fadingMasters.add(retired);
  retired.timer=setTimeout(()=>{fadingMasters.delete(retired);teardown();},145);
 }
 position=ANCHOR;trail=[];
 $('start').setAttribute('aria-pressed','false');$('start').textContent='启动排练';$('phase').textContent='待命';
 refresh();
}
// Preview uses its own AudioContext; its authorized handoff cannot overlap even the legacy fade.
export function stopHostForFermata(){
 const hadRun=Boolean(run);
 if(hadRun)resetRun();
 else seq++; // revoke a host start suspended at AudioContext.resume()
 for(const entry of fadingMasters){
  clearTimeout(entry.timer);entry.teardown();
 }
 fadingMasters.clear();
 if(hadRun)status('已暂停本轮排练，切换选练试听。');
}
function finish(){
 const active=run;if(!active)return;
 const grade=gradeRound(active.round,active.trace);
 resetRun();
 if(grade.pass&&mode==='guided'){unlocked=true;$('transfer').disabled=false;}
 $('result').hidden=false;$('result').dataset.state=grade.pass?'pass':'retry';
 $('result-title').textContent=grade.pass?'本轮通过':'本轮还有错位';
 $('summary').textContent=(active.method==='keys'?'键盘概念模式，不评价空间轨迹。':'示例轨迹模式，未校准实体设备延迟。')+
  ' 准时 '+grade.timed+' / '+active.round.strokes.length+'；轨迹或顺序错误 '+grade.errors.length+'；截音 '+(grade.closed?'命中':'未命中')+'。';
 const list=grade.hits.map((h,i)=>{
  const li=document.createElement('li');li.textContent=GATES[active.round.strokes[i]].title+'：'+(!h?'未记':(h.delta>=0?'+':'')+h.delta+' ms');return li;
 });
 if(grade.errors.length){const li=document.createElement('li');li.textContent=errors[grade.errors[0].code];list.push(li);}
 $('hits').replaceChildren(...list);
 status(grade.pass?(mode==='guided'?'排练通过。已解锁弱起挑战。':'弱起挑战通过。'):'可查看落点偏差，再重试。');
 $('result-title').focus({preventScroll:true});
}
async function start(){
 if(run){resetRun();status('主动停止，本轮未评分。');return;}
 const token=++seq,r=makeRound(mode);
 $('result').hidden=true;
 if(!silent){
  try{
   const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw new Error();
   context??=new Audio({latencyHint:'interactive'});
   if(context.state!=='running')await context.resume();
   if(context.state!=='running')throw new Error();
  }catch{if(token!==seq||document.hidden)return;silent=true;$('quiet').setAttribute('aria-pressed','true');$('quiet').textContent='开启声音';}
 }
 if(token!==seq||document.hidden)return;
 const master=context?.state==='running'&&!silent?context.createGain():null;
 const band=master?context.createGain():null;
 if(master){master.gain.value=.55;band.connect(master);master.connect(context.destination);}
 const startTime=master?context.currentTime+.18:null;
 run={round:r,method,trace:method==='keys'?keyboardTrace():null,nodes:[],master,band,start:startTime,wall:performance.now()+180,sounding:false,energy:.64};
 if(master){
  for(let t=0;t<4;t++)tone(master,startTime+t*r.beat,t===0?840:590,.069,t===0?.14:.10);
  if(mode==='guided')for(let t=4;t<r.strokes.length+2;t++)tone(master,startTime+t*r.beat,385,.048,.042);
 }
 $('start').textContent='结束本轮';$('start').setAttribute('aria-pressed','true');
 status('开始预备；保持按住起棒环或准备按键。');
 const animate=()=>{
  if(token!==seq||!run)return;
  const elapsed=time();
  if(elapsed>=r.duration){finish();return;}
  const t=Math.floor(elapsed/r.beat);
  const label=elapsed<0?'就位':t<4?'预备 '+(t+1)+' / 4':mode==='guided'?'排练中 · '+r.bpm+' BPM':'弱起挑战进行中';
  if($('phase').textContent!==label)$('phase').textContent=label;
  frame=requestAnimationFrame(animate);
 };
 refresh();frame=requestAnimationFrame(animate);
}
function keyboard(token,event){
 if(!run||method!=='keys')return;
 const t=time(event);
 if(t<run.round.beat*2.24)return;
 const key=token==='prep'?(mode==='guided'?'P':'Q'):token;
 accepted(keyStroke(run.trace,run.round,key,t));refresh();
}
for(const b of modeButtons)b.addEventListener('click',()=>{
 const next=b.dataset.mode;if(next==='transfer'&&!unlocked)return;
 resetRun();mode=next;$('result').hidden=true;modeLabels();refresh();status('新工单就绪。');
});
for(const b of methodButtons)b.addEventListener('click',()=>{
 const next=b.dataset.input;if(next==='pointer'&&!scene?.available)return;
 resetRun();method=next;$('result').hidden=true;modeLabels();refresh();status('已选择'+(method==='keys'?'键盘概念模式。':'连续手势模式。'));
});
for(const b of document.querySelectorAll('[data-key]'))b.addEventListener('click',e=>keyboard(b.dataset.key,e));
document.addEventListener('keydown',e=>{if(!keys[e.code]||e.repeat||e.altKey||e.metaKey||e.ctrlKey||method!=='keys'||!run)return;e.preventDefault();keyboard(keys[e.code],e);});
$('start').addEventListener('click',start);
$('quiet').addEventListener('click',()=>{
 silent=!silent;$('quiet').setAttribute('aria-pressed',String(silent));$('quiet').textContent=silent?'开启声音':'静音';
 if(run?.master&&context)run.master.gain.setTargetAtTime(silent?0:.55,context.currentTime,.025);
 status(silent?'已静音。':'已开启下一轮的虚拟合奏声音。');
});
preference.addEventListener?.('change',refresh);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&run){resetRun();status('离开时已停止本轮。');}});
window.addEventListener('pagehide',()=>{resetRun();scene?.dispose();});
window.addEventListener('pageshow',e=>{if(e.persisted)mount();});
mount();
