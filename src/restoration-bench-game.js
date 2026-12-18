import {RATE,FRAMES,WINDOWS,WINDOW_SECONDS,ROOMS,METRICS,decodePCM16,exportWave,evaluateRestoration} from './restoration-bench-model.js';
import {restorationWorkerClient} from './restoration-bench-worker-client.js';
import {prepareRestoration,processRestoration} from './restoration-bench-worker.js';
import {restoredName,restorationManifest} from './restoration-bench-manifest.js';
import {restorationAudio} from './restoration-bench-audio.js';
import {mountRestoration} from './restoration-bench-scene.js';

const $=(id)=>document.getElementById('rb-'+id);
const canvas=$('canvas'),stage=mountRestoration(canvas,select);
if(canvas.dataset.renderer==='unavailable'){canvas.hidden=true;$('fallback').hidden=false;}
const state={
  room:ROOMS.guided,clean:null,raw:null,wet:null,stats:null,marked:[],selected:0,rawWave:null,rawSpectrum:null,wetWave:null,wetSpectrum:null,peaks:[],
};
const playControls=[...document.querySelectorAll('[data-play]')],settings=['frequency','intensity','patch','lowpass'];
const cells=[],status=$('audio'),result=$('result'),scores=$('scores');
let loadedVersion=0,operation=0,listening=null,changeTrack,request;
const worker=restorationWorkerClient();
const audio=restorationAudio(()=>{listening=null;status.textContent='试听结束。';refresh();});
const rangeLabel=(i)=>(i*WINDOW_SECONDS).toFixed(2)+'–'+((i+1)*WINDOW_SECONDS).toFixed(2)+' 秒';
const round=(n)=>n.toFixed(1);

function build(){
  for(let i=0;i<WINDOWS;i++){
    const button=document.createElement('button'),label=document.createElement('span'),pin=document.createElement('span');
    button.type='button';button.dataset.window=String(i);label.textContent=String(i+1).padStart(2,'0');
    button.append(label,pin);button.addEventListener('click',()=>select(i));
    $('segments').append(button);cells.push({button,pin});
  }
}
function paint(){
  const n=state.selected,spot=state.peaks[n];
  $('window').textContent='区段 '+(n+1)+' · '+rangeLabel(n)+(Number.isFinite(spot)?' · 尖峰指标 '+spot.toFixed(3):'');
  for(const [i,{button,pin}] of cells.entries()){
    const marked=state.marked.includes(i);
    pin.textContent=marked?'修':'·';
    button.dataset.marked=marked?'1':'0';button.setAttribute('aria-pressed',String(i===n));
    button.setAttribute('aria-label','区段 '+(i+1)+'，'+rangeLabel(i)+(marked?'，已标记':'，未标记'));
  }
  stage.render({selected:n,marked:state.marked,peaks:state.peaks});
  graphs();
}
function refresh(){
  const available=!!state.raw;
  $('run').disabled=$('mark').disabled=$('clear').disabled=!available;
  $('export').disabled=$('provenance').disabled=!state.stats?.passed;
  for(const key of settings)$(key).disabled=!available;
  $('mark').setAttribute('aria-pressed',String(state.marked.includes(state.selected)));
  for(const button of playControls){
    const mode=button.dataset.play;
    button.disabled=!available||((mode==='after'||mode==='segmentAfter')&&!state.wet);
    button.setAttribute('aria-pressed',String(mode===listening));
  }
}
function select(i){
  if(!Number.isInteger(i)||i<0||i>=WINDOWS)return;
  state.selected=i;paint();refresh();
}
const svg=(content,label)=>'<svg class="rb-plot" viewBox="0 0 464 118" role="img" aria-label="'+label+'">'+content+'</svg>';
function graphs(){
  if(!state.rawWave||!state.rawSpectrum){
    $('wave').textContent='未加载。';$('spectrum').textContent='未加载。';$('bands').textContent='';return;
  }
  const x=(i,len)=>16+i*432/Math.max(1,len-1),scale=Math.max(.14,...state.rawWave.map(w=>Math.max(Math.abs(w.high),Math.abs(w.low))));
  const wave=(data,cls,mid)=>'<path class="'+cls+'" d="'+data.map(({low,high},i)=>{
    const horiz=x(i,data.length).toFixed(2);return 'M'+horiz+' '+(mid-high/scale*21).toFixed(2)+'V'+(mid-low/scale*21).toFixed(2);
  }).join(' ')+'"/>';
  const plotWave=['<rect x="'+(16+432*state.selected/WINDOWS).toFixed(2)+'" y="2" width="'+(432/WINDOWS).toFixed(2)+'" height="91" fill="#baa17940"/>',
    '<path class="rb-gridline" d="M16 34H448M16 77H448"/>',wave(state.rawWave,'rb-before',34),
    state.wetWave?wave(state.wetWave,'rb-after',77):'', '<text x="16" y="111">0 s</text><text x="407" y="111">7.5 s</text>'];
  $('wave').innerHTML=svg(plotWave.join(''),'铜色：加干扰波形；绿色：当前修复波形。共同纵向比例。');
  const band=(data,cls)=>'<polyline class="'+cls+'" points="'+data.map(({level},i)=>x(i,data.length).toFixed(2)+','+(91-(Math.min(0,Math.max(-92,level))+92)*.84).toFixed(2)).join(' ')+'"/>';
  $('spectrum').innerHTML=svg('<path class="rb-gridline" d="M16 91H448 M16 52H448 M16 13H448"/>'+
    band(state.rawSpectrum,'rb-before')+(state.wetSpectrum?band(state.wetSpectrum,'rb-after'):'')+
    '<text x="16" y="111">32 Hz</text><text x="399" y="111">70 Hz</text>','铜色：带干扰低频；绿色：当前修复低频。');
  const val=(s,f)=>s.find(a=>a.hz===f)?.level;
  $('bands').textContent=[50,60].map(f=>f+' Hz '+round(val(state.rawSpectrum,f))+' dBFS'+(state.wetSpectrum?' → '+round(val(state.wetSpectrum,f))+' dBFS':'')).join(' · ');
}
function invalidate(message='修改后需重新处理；旧结果未导出。'){
  operation++;worker.cancelProcess();
  delete result.dataset.computeMode;
  state.wet=state.stats=state.wetWave=state.wetSpectrum=state.processing=null;
  result.textContent=message;delete result.dataset.passed;scores.replaceChildren();$('download').textContent='';
}
function stop(msg){
  changeTrack=(changeTrack??0)+1;audio.stop();listening=null;
  if(msg)status.textContent=msg;
  refresh();
}
async function load(room){
  loadedVersion++;const version=loadedVersion;worker.reset();request?.abort();request=new AbortController();
  stop();invalidate('未处理。核对会分别看嗡声、点击和琴声保留。');
  const ticket=operation,stillHere=()=>version===loadedVersion&&ticket===operation;
  delete $('proof').dataset.computeMode;
  Object.assign(state,{room,clean:null,raw:null,marked:[],selected:0,rawWave:null,rawSpectrum:null,peaks:[]});
  for(const [key,value] of Object.entries({frequency:'0',intensity:'balanced',patch:'precise'}))$(key).value=value;
  $('lowpass').checked=false;
  const guided=room.id==='guided';
  $('guided').setAttribute('aria-pressed',String(guided));$('transfer').setAttribute('aria-pressed',String(!guided));$('clean').hidden=!guided;
  $('case').textContent=room.label;$('mode').textContent=guided?'01 / GUIDED RESTORATION':'02 / DIFFERENT PERFORMANCE';
  $('brief').textContent=guided?'先听带干扰声，比较 50/60 Hz 的峰，再标记孤立点击。导练可听本次未加干扰的参考，但它不参与处理。':'另一段真实钢琴演奏，嗡声和点击条件也变了。没有未加干扰的试听或预标答案；从实际音频和测量开始。';
  $('proof').textContent='等待本地文件完整性校验。';status.textContent='读取真实钢琴录音。';paint();refresh();
  try{
    const res=await fetch(room.asset,{signal:request.signal});
    if(!res.ok)throw new Error('source unavailable');
    const bytes=await res.arrayBuffer();
    if(!globalThis.crypto?.subtle)throw new Error('source checksum unavailable');
    const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
    if(digest!==room.sha256)throw new Error('source hash mismatch');
    if(!stillHere())return;
    let prepared,kind='worker';
    try{prepared=await worker.load({generation:version,request:ticket,roomId:room.id,bytes});}
    catch(error){
      if(!stillHere()||error?.name==='AbortError')return;
      kind='fallback';await new Promise(r=>setTimeout(r,0));
      if(!stillHere())return;
      prepared=prepareRestoration(room,bytes);
    }
    if(!stillHere())return;
    Object.assign(state,prepared);
    $('proof').dataset.computeMode=kind;
    $('proof').textContent='源片段 SHA-256 与项目记录相符。';status.textContent='录音已加载。可开始对照试听。';paint();refresh();
  }catch{
    if(version!==loadedVersion)return;
    $('proof').textContent='无法加载或核验录音。请用本地启动的 localhost 或 HTTPS 页面重新打开。';
    status.textContent='音频未核验，本轮不处理或计分。';refresh();
  }
}
async function listen(key){
  if(listening===key){stop('已停止试听。');return;}
  stop();const stamp=changeTrack;
  const raw=key==='after'||key==='segmentAfter'?state.wet:key==='clean'?state.clean:state.raw;
  if(!raw)return;
  const slice=key.startsWith('segment');
  const offset=slice?state.selected*WINDOW_SECONDS:0,length=slice?WINDOW_SECONDS:FRAMES/RATE;
  try{
    if(!await audio.play(raw,{offset,length})||stamp!==changeTrack)return;
    listening=key;refresh();
    status.textContent=({raw:'正在试听带干扰的完整录音。',after:'正在试听修复后的完整录音。',clean:'正在试听未加干扰的真实导练片段。',
      segment:'正在试听选中的半秒带干扰区段。',segmentAfter:'正在试听选中的半秒修复区段。'})[key];
  }catch{if(stamp===changeTrack)status.textContent='浏览器无法发声。可核对样本处理，但不能把它当作实际听检。';}
}
function toggle(){
  if(!state.raw)return;
  stop();invalidate();
  const n=state.selected;
  state.marked=state.marked.includes(n)?state.marked.filter(i=>i!==n):[...state.marked,n].sort((a,b)=>a-b);
  paint();refresh();
}
function outcome(metrics,applied){
  const fields=[['hum','嗡声抑制'],['click','最差点击改善'],['music','琴声误差比'],['attack','最差起音保留比']];
  result.dataset.passed=String(metrics.passed);
  result.textContent=(metrics.passed?'通过：指标达标，可下载 WAV。':'未达标：请保留琴声并修掉主要干扰。')+' 实际插值 '+applied+' 段。';
  scores.replaceChildren(...fields.map(([key,label])=>{
    const li=document.createElement('li'),tag=document.createElement('strong');li.dataset.pass=String(metrics.checks[key]);li.dataset.metric=key;li.dataset.db=metrics[key].toFixed(6);
    tag.textContent=label+' · '+(metrics.checks[key]?'通过':'未通过');
    li.append(tag,document.createTextNode(round(metrics[key])+' dB / 要求 ≥ '+METRICS[key]+' dB'));return li;
  }));
  if(!metrics.checks.peak){
    const warning=document.createElement('li');warning.dataset.pass='false';warning.textContent='峰值超限或存在非有限样本。';scores.append(warning);
  }
}
async function process(){
  if(!state.raw)return;
  stop();invalidate('正在计算两声道修复样本。');refresh();
  const ticket=operation,generation=loadedVersion,room=state.room,stillHere=()=>ticket===operation&&generation===loadedVersion;
  const options={frequency:Number($('frequency').value),intensity:$('intensity').value,patch:$('patch').value,
    windows:state.marked.slice(),lowpass:$('lowpass').checked};
  try{
    let processed,kind='worker';
    try{processed=await worker.process({generation,request:ticket,roomId:room.id,options});}
    catch(error){
      if(!stillHere()||error?.name==='AbortError')return;
      kind='fallback';await new Promise(r=>setTimeout(r,0));
      if(!stillHere())return;
      processed=processRestoration(room,state.clean,state.raw,options);
    }
    if(!stillHere())return;
    const {patched,...output}=processed;
    Object.assign(state,output);
    state.processing={options,patches:patched};
    result.dataset.computeMode=kind;
    outcome(state.stats,patched.length);status.textContent='已生成新样本。试听前后版本，再按指标判断。';paint();refresh();
  }catch{
    if(!stillHere())return;
    invalidate('处理失败，未生成或核对音频。');refresh();
  }
}
function download(item,name){
  const url=URL.createObjectURL(item),a=document.createElement('a');
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),4000);
}
async function deliver(sidecar=false){
  if(!state.wet||!state.stats?.passed||!state.processing)return;
  const ticket=operation,room=state.room,processing=state.processing;
  try{
    const bytes=exportWave(state.wet),verified=decodePCM16(bytes);
    const score=evaluateRestoration(room,state.clean,state.raw,verified.channels);
    if(!score.passed)throw new Error('Encoded PCM failed quality threshold');
    if(sidecar){
      const sha256=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
      if(ticket!==operation)return;
      const data=restorationManifest({room,...processing,rawBytes:bytes.byteLength,sha256,score});
      download(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}),restoredName(room).replace(/\.wav$/,'.provenance.json'));
      $('download').textContent='已生成出处与处理记录；两份文件可用 SHA-256 对应。';
      return;
    }
    download(new Blob([bytes],{type:'audio/wav'}),restoredName(room));
    $('download').textContent='已生成并复核：24 kHz、16 位 PCM、双声道、180,000 帧，'+bytes.byteLength.toLocaleString('en-US')+' 字节。';
  }catch{$('download').textContent='未能核验这份导出，没有发起下载。';}
}
$('guided').addEventListener('click',()=>{if(state.room!==ROOMS.guided||!state.raw)load(ROOMS.guided);});
$('transfer').addEventListener('click',()=>{if(state.room!==ROOMS.transfer||!state.raw)load(ROOMS.transfer);});
$('mark').addEventListener('click',toggle);
$('clear').addEventListener('click',()=>{stop();invalidate();state.marked=[];paint();refresh();});
$('stop').addEventListener('click',()=>stop('已停止试听。'));
for(const input of settings)$(input).addEventListener('change',()=>{stop();invalidate();paint();refresh();});
for(const button of playControls)button.addEventListener('click',()=>listen(button.dataset.play));
$('run').addEventListener('click',process);$('export').addEventListener('click',()=>deliver());
$('provenance').addEventListener('click',()=>deliver(true));
$('segments').addEventListener('keydown',(e)=>{
  const n=Number(e.target.dataset.window),d={ArrowLeft:-1,ArrowRight:1,ArrowUp:-5,ArrowDown:5}[e.key];
  if(!Number.isInteger(n)||!d||e.altKey||e.ctrlKey||e.metaKey)return;
  e.preventDefault();const next=Math.max(0,Math.min(WINDOWS-1,n+d));select(next);cells[next].button.focus();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('切出页面，试听已停止。');});
window.addEventListener('pagehide',(e)=>{stop('离开教室，试听已停止。');if(!e.persisted)worker.reset();});
build();load(ROOMS.guided);
