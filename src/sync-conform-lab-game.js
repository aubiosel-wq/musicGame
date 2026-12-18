import {CASES,LABELS,TOLERANCE,MODES,blank,shape,secs,fit,assess,planAudio,soundPeek} from './sync-conform-lab-model.js';
import {mountConform} from './sync-conform-lab-scene.js';
const $=id=>document.getElementById('sc-'+id),mk=(tag,t)=>{const e=document.createElement(tag);if(t!=null)e.textContent=t;return e;};
let index=0,active=0,unlocked=false,report=null,context,master,serial=0,frame=0,nodes=[],cursor=null,playing=false;
const banks=CASES.map(blank),cards=[],menus=[],motion=matchMedia('(prefers-reduced-motion: reduce)');
const c=()=>CASES[index],d=()=>banks[index];
const scene=mountConform($('canvas'),$('fallback'),(kind,k)=>kind==='picture'?pick(k):map(active,k));
for(const [i,label] of LABELS.entries()){
 const b=mk('button',label),lb=mk('label',label+(i===0||i===3?' · 拟合锚点':' · 独立检查')),m=mk('select');
 b.type='button';b.dataset.picture=String(i);
 b.addEventListener('click',()=>pick(i));
 b.addEventListener('keydown',e=>{
  if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return;
  e.preventDefault();const i2=Math.max(0,Math.min(3,i+(e.key==='ArrowRight'?1:-1)));pick(i2);cards[i2].focus();
 });
 m.id='sc-pair-'+i;m.addEventListener('change',()=>map(i,m.value));
 lb.append(m);$('picture').append(b);$('pairs').append(lb);cards.push(b);menus.push(m);
}
$('mode').replaceChildren(new Option('选择处理方式',''),...Object.entries(MODES).map(([k,t])=>new Option(t,k)));
$('mode').addEventListener('change',()=>{d().mode=$('mode').value;change();});
function pick(i){active=i;paint();}
function map(i,k){d().pairs[i]=k;active=i;change();}
function change(){report=null;$('feedback').hidden=true;stop('草稿改变了，可再次试听。');paint();}
function reset(i){
 index=i;active=0;report=null;$('feedback').hidden=true;stop('先识别板点的击簇，再配对首击。');
 $('title').textContent=c().name+'（'+c().fps+' fps）';
 $('brief').textContent=i===0?'先找 A、D 两端，比较原轨声音都迟多少。再各配一处中间板点；如果只平移已对齐，就不改变音轨跨度。':
  '换了帧率、板点顺序和录音位置。按实际标记独立配四组；只比较头尾不能保证中间没有残差。';
 $('rules').open=!i;
 $('guide').setAttribute('aria-pressed',String(!i));$('transfer').setAttribute('aria-pressed',String(Boolean(i)));
 for(const m of menus)m.replaceChildren(new Option('待配录音候选',''),...c().peaks.map(p=>new Option(p.id+' · '+secs(p.at)+' · '+shape(p.pulses),p.id)));
 $('peaks').replaceChildren(...c().peaks.map(p=>{
  const row=mk('div'),button=mk('button','试听 '+p.id);
  button.type='button';button.dataset.peek=p.id;button.addEventListener('click',()=>listen('peek',p.id));
  row.append(mk('span',p.id+' · '+secs(p.at)+' · '+shape(p.pulses)),button);return row;
 }));
 paint();
}
function draw(){scene.paint(c(),d(),active,motion.matches?null:cursor);}
function paint(){
 const x=c(),r=d(),f=r.mode?fit(x,r,r.mode):null;
 cards.forEach((b,i)=>{
  const row=x.picture[i];b.textContent=row.label+' · '+row.frame+' 帧';b.setAttribute('aria-pressed',String(active===i));
  b.setAttribute('aria-label',row.label+' 帧号 '+row.frame+'；'+secs(row.at)+'；'+row.shape);
 });
 menus.forEach((m,i)=>m.value=r.pairs[i]);$('mode').value=r.mode;
 $('active').textContent='当前 '+LABELS[active]+'：画轨第 '+x.picture[active].frame+' 帧，'+secs(x.picture[active].at)+'，'+x.picture[active].shape+'。';
 $('transfer').disabled=!unlocked;$('next').hidden=!(report?.pass&&index===1);
 $('apply').disabled=!f;
 $('window').textContent=f?'当前板点：试听草稿两轨':'当前板点：试听未校正两轨';
 const n=r.pairs.filter(Boolean).length;
 $('preview').textContent='已配 '+n+'/4 组。'+(f?
  (r.mode==='hold'?'暂缓草稿显示首尾拟合供诊断，不是已交付修正。':'草稿采用 时间 =（录音秒 - 偏移）÷ 倍率。')+
  ' 录音偏移 '+secs(f.offset)+'；录音／画轨倍率 '+f.rate.toFixed(6)+'。':
  '请选择处理方式并配齐所需锚点，再试听映射。');
 draw();
}
$('guide').addEventListener('click',()=>{if(index){reset(0);$('title').focus();}});
$('transfer').addEventListener('click',()=>{if(!index&&unlocked){reset(1);$('title').focus();}});
$('next').addEventListener('click',()=>{if(index===1&&report?.pass){reset(2);$('title').focus();}});
$('clear').addEventListener('click',()=>{banks[index]=blank();change();});
$('check').addEventListener('click',()=>{
 report=assess(c(),d());if(report.pass&&!index)unlocked=true;
 $('result').textContent=report.pass?'通过：'+MODES[report.expected]:'本次校正还不能交付';
 let lines;
 if(!report.complete)lines=['配对还不能作为证据。核对是不是同一个击簇、同一个首击；候选不能重复作为不同画轨板点。'];
 else{
  const render=(tag,data)=>tag+'：'+data.residuals.map((x,i)=>LABELS[i]+' '+(x>0?'+':'')+Math.round(x*1000)+' ms').join('，')+'。';
  if(index>0&&!report.pass){
   const method=d().mode==='slide'?report.slide:report.stretch;
   lines=[
    d().mode?render('目前草稿残差',method):'请先选择本次处理方式。',
    '请单独核验 B、C，不把首尾对齐当成整段证明。容许值为 ±'+Math.round(TOLERANCE*1000)+' ms；只选择证据支持的最小改动。若全段无法通过，暂缓交付。'
   ];
  }else lines=[
   render('只平移残差',report.slide),render('首尾拟合后的残差',report.stretch),
   '核验以 B、C 为保留检查点；阈值 ±'+Math.round(TOLERANCE*1000)+' ms。'+
   (report.expected==='hold'?'中段不能以同一倍率交付；这不等于已经查明故障原因。':
    report.expected==='slide'?'平移已足够，统一变速没有必要。':'两处中段支持本次统一倍率；并未验证真实媒资全段。'),
  ];
 }
 $('proof').replaceChildren(...lines.map(s=>mk('li',s)));$('feedback').hidden=false;paint();$('result').focus({preventScroll:true});
});
try{$('mute').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* no storage */}
function stop(msg){
 serial++;cancelAnimationFrame(frame);
 for(const {o,g} of nodes){try{o.stop(context.currentTime);o.disconnect();g.disconnect();}catch{/* source ended */}}
 nodes=[];playing=false;cursor=null;$('stop').disabled=true;if(msg)$('audio').textContent=msg;draw();
}
async function listen(mode,focus=null){
 stop();if($('mute').checked){$('audio').textContent='已静音；可读瞬态和时间对照。';return;}
 const a=mode==='peek'?soundPeek(c(),focus):planAudio(c(),d(),mode,focus);
 if(!a){$('audio').textContent='无法计算草稿，请先配对拟合锚点。';return;}
 const ticket=serial;
 try{
  if(!context||context.state==='closed'){
   const A=window.AudioContext||window.webkitAudioContext;
   context=new A();master=context.createGain();master.gain.value=.76;master.connect(context.destination);
  }
  if(context.state!=='running')await context.resume();if(ticket!==serial)return;
  const t0=context.currentTime+.075;
  for(const e of a.events){
   const when=t0+e.at,end=when+e.dur,osc=context.createOscillator(),gain=context.createGain();
   osc.type=e.type;osc.frequency.value=e.hz;
   gain.gain.setValueAtTime(.0001,when);gain.gain.linearRampToValueAtTime(e.amp,when+Math.min(.006,e.dur/3));
   gain.gain.exponentialRampToValueAtTime(.0001,end);
   osc.connect(gain);gain.connect(master);nodes.push({o:osc,g:gain});osc.start(when);osc.stop(end);
  }
  playing=true;$('stop').disabled=false;
  $('audio').textContent=mode==='peek'?'录音候选 '+focus+' 的局部击簇。':
   mode==='raw'?'同时试听画轨参考与原始录音。':
    d().mode==='hold'?'只试听首尾拟合的诊断草稿，尚未交付。':'同时试听画轨参考与实际映射后的录音草稿。';
  function tick(){
   if(ticket!==serial)return;
   const t=context.currentTime-t0;
   if(t>=a.duration){stop('试听结束。');return;}
   if(mode!=='peek'&&!motion.matches&&t>=0){cursor=a.from+t;draw();}
   frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
 }catch{if(ticket===serial)stop('浏览器无法试听；仍可用瞬态表与秒值证据。');}
}
$('raw').addEventListener('click',()=>listen('raw'));
$('apply').addEventListener('click',()=>listen('candidate'));
$('window').addEventListener('click',()=>listen($('apply').disabled?'raw':'candidate',active));
$('stop').addEventListener('click',()=>stop('已停止。'));
$('mute').addEventListener('change',()=>stop($('mute').checked?'已静音。':'已取消静音。'));
motion.addEventListener?.('change',draw);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('已离开页面，试听停止。');});
document.addEventListener('keydown',e=>{
 if(playing&&e.key==='Escape'&&!e.defaultPrevented&&!e.isComposing&&!e.altKey&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&
  !e.target?.closest?.('input,select,textarea,[contenteditable],dialog,[role="dialog"]')&&!document.querySelector('dialog[open],[aria-modal="true"]:not([hidden])')){
  e.preventDefault();stop('已停止。');
 }
});
window.addEventListener('pagehide',()=>stop());reset(0);
