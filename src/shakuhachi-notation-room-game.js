import {TABLE,CASES,blank,holes,fingering,grade,score} from './shakuhachi-notation-room-model.js';
import {mountReadingRoom} from './shakuhachi-notation-room-scene.js';
const $=id=>document.getElementById('sr-'+id),make=(t,s)=>{const e=document.createElement(t);if(s!=null)e.textContent=s;return e;};
const drafts=CASES.map(blank),cards=[],knobs=[];
let iCase=0,selected=0,passed=false,unlocked=false,ctx,main,serial=0,timer,nodes=[];
const c=()=>CASES[iCase],draft=()=>drafts[iCase],cell=()=>draft()[selected];
const scene=mountReadingRoom($('canvas'),$('fallback'),(type,i)=>{
 if(type==='card')pick(i);
 if(type==='hole')toggle(i);
 if(type==='cut')cut();
});
const desc=m=>holes(m).flatMap((v,i)=>v?[String(i+1)]:[]).join('、')||'无（全闭）';
for(const [glyph,p] of Object.entries(TABLE))$('chart-data').append(make('li',glyph+'：开孔 '+desc(p.mask)+'；合成音高 '+p.name+'。'));
for(let i=0;i<8;i++){
 const b=make('button');b.dataset.slot=String(i);b.type='button';
 b.addEventListener('click',()=>pick(i));
 b.addEventListener('keydown',e=>{
  const d={ArrowDown:1,ArrowUp:-1,ArrowLeft:4,ArrowRight:-4}[e.key];
  if(d===undefined)return;
  const next=i+d;if(next<0||next>=8)return;
  e.preventDefault();pick(next);cards[next].focus();
 });$('cards').append(b);cards.push(b);
}
for(let i=0;i<5;i++){
 const b=make('button');b.type='button';b.id='sr-hole-'+(i+1);
 b.addEventListener('click',()=>toggle(i));$('holes').append(b);knobs.push(b);
}
function pick(i){selected=i;paint();}
function change(v){
 draft()[selected]=v;passed=false;$('feedback').hidden=true;
 stop('已更新本格，试听会使用新方案。');paint();
}
function toggle(i){const d=cell();change({kind:'tone',mask:(d.mask??0)^(1<<i),cut:d.kind==='tone'&&d.cut});}
function cut(){if(cell().kind==='tone')change({...cell(),cut:!cell().cut});}
function place(i){return (i<4?'右':'左')+'栏第 '+(i%4+1)+' 格';}
function paint(){
 const d=cell(),[glyph,units]=c().cells[selected];
 cards.forEach((b,i)=>{
  const [g,num]=c().cells[i],x=draft()[i];
  b.textContent=(i+1)+' · '+g+' / '+num;
  b.setAttribute('aria-pressed',String(i===selected));
  b.setAttribute('aria-label',place(i)+'，'+g+'，'+num+' 单位，'+(x.kind?'已编辑':'待编辑'));
  b.classList.toggle('sr-edited',Boolean(x.kind));
 });
 $('current').textContent=place(selected)+'：'+glyph+'（'+units+' 单位）';
 for(const [i,b] of knobs.entries()){
  const open=Boolean(d.mask&(1<<i));
  b.setAttribute('aria-pressed',String(open));
  b.textContent=(i===4?'背面五孔':'正面第 '+(i+1)+' 孔')+' · '+(open?'开':'闭');
 }
 $('cut').disabled=d.kind!=='tone';$('cut').setAttribute('aria-pressed',String(d.cut));
 const f=fingering(d.mask);
 $('state').textContent=d.kind==='rest'?'此格为休止，不吹奏。':d.kind==='tone'?
 ('开孔 '+desc(d.mask)+'。'+(f?'本模拟音高 '+f.name+'。':'此组合超出本练习范围，试听留空。')+(d.cut?' 已标四孔分界。':'')):'尚未填写。全闭是一个发音指法，不同于休止。';
 $('sheet').disabled=iCase>0&&!passed;$('chart').hidden=iCase>0&&!passed;
 $('transfer').disabled=!unlocked;
 $('next').hidden=!(passed&&iCase===1);
 scene.paint(c(),selected,d);
}
function reset(i){
 iCase=i;selected=0;passed=false;$('feedback').hidden=true;stop('先按右栏、再按左栏读谱。');
 $('title').textContent=(i?'独立排练 '+i+'/'+(CASES.length-1):'引导读谱')+' · '+c().title+'（'+c().bpm+' BPM）';
 $('task').textContent=i?'新的曲句使用相同字组，休止位置与同音边界有所变化；独立填写，核对后可听谱面示意。':'对照图表填每格；ハ 不是接着在 チ 的孔图上多开一孔。看到紧邻两个 チ，把四孔分界放在后一个。';
 $('guide').setAttribute('aria-pressed',String(!i));$('transfer').setAttribute('aria-pressed',String(Boolean(i)));$('chart').open=!i;
 paint();
}
$('closed').addEventListener('click',()=>change({kind:'tone',mask:0,cut:false}));
$('rest').addEventListener('click',()=>change({kind:'rest',mask:null,cut:false}));
$('cut').addEventListener('click',cut);
$('wipe').addEventListener('click',()=>change({kind:'',mask:null,cut:false}));
$('guide').addEventListener('click',()=>{if(iCase){reset(0);$('title').focus();}});
$('transfer').addEventListener('click',()=>{if(unlocked&&!iCase){reset(1);$('title').focus();}});
$('next').addEventListener('click',()=>{if(iCase===1&&passed){reset(2);$('title').focus();}});
$('check').addEventListener('click',()=>{
 const g=grade(c(),draft());passed=g.pass;if(passed&&!iCase)unlocked=true;
 $('result').textContent=passed?'整段孔位、休止与分界均通过':'请逐格复核孔位和连续音';
 $('proof').replaceChildren(...g.cells.map((x,i)=>{
  const what=(!x.kind?'未找到正确的吹奏／休止状态。':!x.shape?'孔位不符；本练习图例开孔 '+desc(x.want.mask)+'。':'孔位／休止正确。');
  return make('li',place(i)+' '+x.glyph+'：'+what+(!x.cut?' 检查是否紧接同一个 チ，而不是在休止之后。':x.want.cut?' 第四孔分界正确。':''));
 }));
 $('feedback').hidden=false;paint();$('result').focus({preventScroll:true});
});
try{$('mute').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* no storage */}
function stop(msg){
 serial++;clearTimeout(timer);
 for(const {o,g} of nodes){try{o.stop(ctx.currentTime);o.disconnect();g.disconnect();}catch{/* ended */}}
 nodes=[];$('stop').disabled=true;if(msg)$('audio').textContent=msg;
}
async function playback(mode){
 stop();if($('mute').checked){$('audio').textContent='已静音。';return;}
 const token=serial;
 try{
  if(!ctx||ctx.state==='closed'){
   const Audio=window.AudioContext||window.webkitAudioContext;
   ctx=new Audio();main=ctx.createGain();main.gain.value=.74;main.connect(ctx.destination);
  }
  if(ctx.state!=='running')await ctx.resume();if(token!==serial)return;
  const data=score(c(),draft(),mode),base=ctx.currentTime+.075;
  for(const n of data.events){
   const o=ctx.createOscillator(),g=ctx.createGain(),t=base+n.start,end=base+n.end;
   o.type=n.type;o.frequency.value=n.hz;
   const a=g.gain;a.setValueAtTime(.0001,t);a.linearRampToValueAtTime(.16,t+.018);
   for(const cut of n.cuts){const t=base+cut;a.setValueAtTime(.16,t-.019);a.linearRampToValueAtTime(.047,t);a.linearRampToValueAtTime(.16,t+.027);}
   a.setValueAtTime(.15,end-.035);a.exponentialRampToValueAtTime(.0001,end);
   o.connect(g);g.connect(main);nodes.push({o,g});o.start(t);o.stop(end);
  }
  $('audio').textContent=mode==='sheet'?'谱面合成示意，不是原乐器录音。':'播放填写的孔位：未知指法留空；连续 チ 的指孔分界以音量小凹口模拟。';
  $('stop').disabled=false;
  timer=setTimeout(()=>{if(token===serial)stop('试听结束。');},(data.duration+.12)*1000);
 }catch{if(token===serial)stop('浏览器无法播放；仍可只用读谱与孔位练习。');}
}
$('play').addEventListener('click',()=>playback('draft'));$('sheet').addEventListener('click',()=>playback('sheet'));
$('stop').addEventListener('click',()=>stop('已停止。'));
$('mute').addEventListener('change',()=>stop($('mute').checked?'已静音。':'已取消静音。'));
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('离开页面，已停止。');});
window.addEventListener('pagehide',()=>stop());
reset(0);

// The gesture annex has its own study, draft and audio; existing notation
// fingering, feedback, unlock and mute state stay where they were.
const gestureEntry=document.querySelector('#spg-open'),gestureRoot=document.querySelector('#spg-root');
const notationBase=document.querySelector('#sr-base'),srSkip=document.querySelector('.sr-skip');
let gestureRoom=null,gestureOpening=false,gestureTicket=0;
if(gestureEntry&&gestureRoot&&notationBase&&srSkip){
 function closeGesture(restore=false){
  ++gestureTicket;
  if(!gestureRoom||gestureRoot.hidden)return;
  gestureRoom.hide();notationBase.hidden=false;
  gestureEntry.setAttribute('aria-expanded','false');
  srSkip.href='#sr-desk';srSkip.textContent='跳到原生谱面与孔位编辑器';
  paint();
  if(restore)gestureEntry.focus();
 }
 gestureEntry.addEventListener('click',async()=>{
  if(gestureOpening||!gestureRoot.hidden)return;
  gestureOpening=true;const ticket=++gestureTicket;
  stop('读谱课的试听已停止。');
  try{
   if(!gestureRoom){
    const {mountShakuhachiPitchGesture}=await import('./shakuhachi-pitch-gesture-game.js');
    gestureRoom=mountShakuhachiPitchGesture(gestureRoot,{back:()=>closeGesture(true)});
   }
   if(ticket!==gestureTicket||document.hidden)return;
   notationBase.hidden=true;gestureEntry.setAttribute('aria-expanded','true');
   srSkip.href='#spg-transport';srSkip.textContent='跳到尺八音高姿态台';
   gestureRoom.show({visualOnly:$('mute').checked});
  }catch{
   if(ticket!==gestureTicket||document.hidden)return;
   closeGesture();notationBase.hidden=false;gestureEntry.focus();
   $('audio').textContent='姿态台暂时不可用；原读谱课仍可继续。';
  }finally{gestureOpening=false;}
 });
 function coldGesture(){closeGesture();gestureRoom?.resetVisit();}
 addEventListener('pagehide',coldGesture);
 addEventListener('pageshow',e=>{if(e.persisted)coldGesture();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&gestureOpening)++gestureTicket;});
}
