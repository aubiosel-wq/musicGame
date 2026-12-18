import {ROOMS,LOW_HZ,DETAIL_HZ,clamp,linear,decibels,roomPoint,initialSettings,summarize,gradeRoom,sourceSamples} from './mix-control-room-model.js';
import {mountMixScene} from './mix-control-room-scene.js';

const $=(id)=>document.getElementById('mx-'+id);
const rooms=[...document.querySelectorAll('[data-room]')],chains=[...document.querySelectorAll('[data-chain]')];
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const signed=(n,d=1)=>(n>0?'+':'')+n.toFixed(d).replace('-','−');
const level=(n,unit='dB')=>Number.isFinite(n)?signed(n)+' '+unit:'−∞ '+unit;
const panLabel=(p)=>p===0?'中央':(p<0?'左 ':'右 ')+Math.round(Math.abs(p)*100)+'%';
const Q_DB=20*Math.log10(Math.SQRT1_2);
const items=['sx','sz','mx','mz','gain','cutoff','pan'];
const checkNames={
 spacing:'声源和拾音点的模型有效距离',echo:'反射 / 直达的相对电平',peak:'B 链解析峰上界',low:'55 Hz 低频压制',
 detail:'225 Hz 主体保留',pan:'声像位置',
};
let roomID='practice', settings=initialSettings(roomID), chain='B', unlocked=false;
let context=null, buffer=null, playing=null, scene=null, request=0, frame=0, meterSeries=[];
const currentRoom=()=>ROOMS[roomID];
const stats=()=>summarize(currentRoom(),settings);
const option=(name)=>name==='sx'?settings.source[0]:name==='sz'?settings.source[1]:name==='mx'?settings.mic[0]:name==='mz'?settings.mic[1]:settings[name];
const valueText=(name,value)=>name==='gain'?level(value):name==='cutoff'?value.toFixed(0)+' Hz':name==='pan'?panLabel(value):value.toFixed(2)+' m';
function say(text){if($('status').textContent!==text)$('status').textContent=text;}
function mount(){
 scene=mountMixScene($('canvas'),(name,point)=>{settings[name]=point;afterEdit();});
 $('canvas').hidden=!scene.available;$('fallback').hidden=scene.available;
}
function text(id,value){$(id).textContent=value;}
function model(p){
 text('dist',p.paths.distance.toFixed(2)+' m');
 text('direct',level(p.paths.directDb,'dBFS'));
 text('echo',level(p.paths.echoDb));
 text('delay',p.paths.delayMs.toFixed(2)+' ms');
 text('peak',level(p.peakDb,'dBFS'));
 if(!playing){text('low',level(p.lowDb));text('detail',level(p.detailDb));text('eq-label','模拟估算');}
}
function refresh(){
 const room=currentRoom(), p=stats();
 text('room-label',room.width.toFixed(1)+' × '+room.depth.toFixed(1)+' m');
 for(const name of items){
  const input=$(name),v=option(name);
  if(['sx','mx'].includes(name))input.max=room.width-.25;
  if(['sz','mz'].includes(name))input.max=room.depth-.25;
  input.value=v;const out=valueText(name,v);text(name+'-out',out);input.setAttribute('aria-valuetext',out);
 }
 model(p);
 text('live-chain',chain+' · '+(chain==='A'?'旁通':'处理'));
 for(const b of chains)b.setAttribute('aria-pressed',String(b.dataset.chain===chain));
 $('play').setAttribute('aria-pressed',String(Boolean(playing)));
 text('play',playing?'停止播放':'播放测试素材');
 scene?.render({room,settings,paths:p.paths,playing:Boolean(playing),reduced:reduce.matches});
}
function objectives(){
 const r=currentRoom();
 text('title',r.name);
 text('brief',roomID==='practice'?'交付清楚、居中的模拟素材；先处理录音位置造成的反射，再修饰信号。':'新房间反射更强，要求更远离正中并保留更多电平余量。按工单设置，不提供目标位置或通过标记。');
 $('hint').hidden=roomID==='transfer';
 const rows=[
  '声源与拾音点至少相距 0.50 m，避免用近距上限代替摆位。',
  '首反射相对直达 ≤ '+level(r.maxEcho)+'；以干声更清楚为目的。',
  'B 链估算峰上界 '+level(r.headroom[0],'dBFS')+' 至 '+level(r.headroom[1],'dBFS')+'；为后续处理留余量。',
  '55 Hz 衰减到 '+level(r.lowMax)+' 或以下，同时 225 Hz ≥ '+level(r.detailMin)+'。',
  '声像 '+panLabel(r.pan[0])+' 至 '+panLabel(r.pan[1])+'。',
 ];
 $('goals').replaceChildren(...rows.map(t=>{const li=document.createElement('li');li.textContent=t;return li;}));
}
function clearMeter(){
 meterSeries=[];$('meter').value=0;text('live','— dBFS');
}
function afterEdit(){
 $('result').hidden=true;
 meterSeries=[];
 updateAudio();
 refresh();
}
function setControl(name,v){
 const map={sx:['source',0],sz:['source',1],mx:['mic',0],mz:['mic',1]}[name];
 if(map){const a=[...settings[map[0]]];a[map[1]]=v;settings[map[0]]=roomPoint(...a,currentRoom());}
 else settings[name]=v;
 afterEdit();
}
function setChain(value){
 if(!['A','B'].includes(value)||value===chain)return;
 chain=value;clearMeter();updateAudio();refresh();
 say(value==='A'?'监听 A：同一位置的录音，旁通增益、高通和声像。':'监听 B：应用增益、高通和声像。');
}
function selectRoom(value){
 if(!ROOMS[value]||value==='transfer'&&!unlocked)return;
 stopAudio();
 roomID=value;settings=initialSettings(value);chain='B';$('result').hidden=true;
 for(const b of rooms)b.setAttribute('aria-pressed',String(b.dataset.room===value));
 objectives();refresh();
 say(value==='practice'?'新工单：先比较路径与电平，再调整 B 链。':'玻璃副控间已就绪。目标不同；根据测量设置，不靠提示灯。');
}
function score(){
 const {checks,pass}=gradeRoom(currentRoom(),settings);
 if(pass&&roomID==='practice'){unlocked=true;$('transfer').disabled=false;}
 $('result').hidden=false;$('result').dataset.state=pass?'pass':'retry';
 text('result-title',pass?'工单验收通过':'有目标尚未满足');
 $('checks').replaceChildren(...checks.map(c=>{const li=document.createElement('li');li.textContent=(c.pass?'满足：':'未满足：')+checkNames[c.id];return li;}));
 say(pass?roomID==='practice'?'近场录音通过。已解锁不同反射、EQ 和声像要求的副控间。':'副控间验收通过。只验证给定目标，不代表真实房间校准。':'请按工单继续调整。验收使用同一组解析目标，不把听感喜好算作失败。');
 $('result-title').focus({preventScroll:true});
}
function ramp(p,value){
 const at=context.currentTime;
 if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(at);else p.cancelScheduledValues(at);
 p.setTargetAtTime(value,at,.025);
}
function updateAudio(){
 if(!playing)return;
 const response=stats(),v=playing;
 ramp(v.direct.gain,response.paths.directAmp);
 ramp(v.echo.gain,response.paths.echoAmp);
 ramp(v.delay.delayTime,response.paths.delayMs/1000);
 ramp(v.trim.gain,linear(settings.gain));
 ramp(v.filter.frequency,settings.cutoff);
 ramp(v.panner.pan,settings.pan);
 ramp(v.a.gain,chain==='A'?1:0);
 ramp(v.b.gain,chain==='B'?1:0);
}
function measureResponse(v){
 const gains=new Float32Array(2),phases=new Float32Array(2);
 v.filter.getFrequencyResponse(new Float32Array([LOW_HZ,DETAIL_HZ]),gains,phases);
 text('low',level(decibels(gains[0])));text('detail',level(decibels(gains[1])));text('eq-label','数字滤波器系数响应');
}
function renderMeter(v,token,time){
 if(playing!==v||token!==request)return;
 let peak=0;
 for(const analyzer of v.analyzers){
  analyzer.getFloatTimeDomainData(v.samples);
  for(let j=0;j<v.samples.length;j++)peak=Math.max(peak,Math.abs(v.samples[j]));
 }
 meterSeries.push([time,peak]);meterSeries=meterSeries.filter(([t])=>time-t<500);
 if(time-v.lastUI>87){
  const top=Math.max(0,...meterSeries.map(x=>x[1]));
  $('meter').value=clamp(top,0,1);
  text('live',level(decibels(top),'dBFS'));
  measureResponse(v);v.lastUI=time;
 }
 frame=requestAnimationFrame(t=>renderMeter(v,token,t));
}
function stopAudio(){
 request++;cancelAnimationFrame(frame);
 if(playing&&context){
  const v=playing;playing=null;
  ramp(v.volume.gain,0);
  try{v.input.stop(context.currentTime+.11);}catch{}
  setTimeout(()=>{for(const node of v.nodes)node.disconnect();},180);
 }
 clearMeter();
 refresh();
}
async function startAudio(){
 if(playing){stopAudio();say('监听已停止；可以继续调整或验收。');return;}
 const token=++request;
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)throw new Error();
  context??=new Audio({latencyHint:'interactive'});
  if(context.state!=='running')await context.resume();
  if(token!==request||document.hidden)return;
  if(context.state!=='running')throw new Error();
  if(!buffer){
   const samples=sourceSamples(context.sampleRate);
   buffer=context.createBuffer(1,samples.length,context.sampleRate);buffer.copyToChannel(samples,0);
  }
  const roomModel=stats();
  const input=context.createBufferSource(),direct=context.createGain(),echo=context.createGain(),delay=context.createDelay(.18);
  const dry=context.createGain(),trim=context.createGain(),filter=context.createBiquadFilter(),panner=context.createStereoPanner();
  const a=context.createGain(),b=context.createGain(),sum=context.createGain(),split=context.createChannelSplitter(2);
  const analyzers=[context.createAnalyser(),context.createAnalyser()];
  const protection=context.createDynamicsCompressor(), volume=context.createGain();
  input.buffer=buffer;input.loop=true;direct.gain.value=roomModel.paths.directAmp;echo.gain.value=roomModel.paths.echoAmp;
  delay.delayTime.value=roomModel.paths.delayMs/1000;
  trim.gain.value=linear(settings.gain);filter.type='highpass';filter.frequency.value=settings.cutoff;filter.Q.value=Q_DB;panner.pan.value=settings.pan;
  a.gain.value=chain==='A'?1:0;b.gain.value=chain==='B'?1:0;
  input.connect(direct).connect(dry);input.connect(delay).connect(echo).connect(dry);
  dry.connect(a).connect(sum);dry.connect(trim).connect(filter).connect(panner).connect(b).connect(sum);
  sum.connect(split);analyzers.forEach((node,i)=>{node.fftSize=2048;split.connect(node,i);});
  protection.threshold.value=-10;protection.knee.value=10;protection.ratio.value=12;protection.attack.value=.005;protection.release.value=.18;
  volume.gain.value=0;sum.connect(protection).connect(volume).connect(context.destination);
  const v={input,direct,echo,delay,trim,filter,panner,a,b,volume,analyzers,samples:new Float32Array(2048),lastUI:0,
   nodes:[input,direct,echo,delay,dry,trim,filter,panner,a,b,sum,split,...analyzers,protection,volume]};
  playing=v;
  input.start(context.currentTime+.045);ramp(volume.gain,.32);
  refresh();say('正在播放本地合成素材。A/B 共用录音位置；B 通过实际滤波器和声像。');
  frame=requestAnimationFrame(t=>renderMeter(v,token,t));
 }catch{
  if(token===request){stopAudio();say('浏览器未能开启完整音频路径。仍可用模型验收并比较设置。');}
 }
}
for(const name of items)$(name).addEventListener('input',()=>setControl(name,$(name).valueAsNumber));
for(const b of rooms)b.addEventListener('click',()=>selectRoom(b.dataset.room));
for(const b of chains)b.addEventListener('click',()=>setChain(b.dataset.chain));
$('play').addEventListener('click',startAudio);$('grade').addEventListener('click',score);
$('reset').addEventListener('click',()=>{settings=initialSettings(roomID);afterEdit();say('已恢复当前房间初始设置。');});
reduce.addEventListener?.('change',refresh);
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopAudio();say('离开页面时监听停止。');}});
window.addEventListener('pagehide',()=>{stopAudio();scene?.dispose();});
window.addEventListener('pageshow',(event)=>{if(event.persisted){mount();refresh();}});
mount();selectRoom('practice');
