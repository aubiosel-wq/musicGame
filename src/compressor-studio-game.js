import {TASKS,DEFAULTS,RATIOS,MONITOR_PAD,fixedKnobs,probe,gradeCompression,audition} from './compressor-studio-model.js';
import {mountCompressor} from './compressor-studio-scene.js';
const get=id=>document.getElementById('cs-'+id),media=window.matchMedia('(prefers-reduced-motion: reduce)');
const status=get('status'),metrics=get('metrics'),outcome=get('result'),list=get('checks'),grid=get('data'),audioStatus=get('audio');
const controls={threshold:get('threshold'),ratio:get('ratio'),makeup:get('makeup')};
const option=(n,t)=>{const o=document.createElement('option');o.value=String(n);o.textContent=t;return o;};
for(const n of RATIOS)controls.ratio.append(option(n,n+':1'));
let mode='guide',task=TASKS[mode],knobs={...DEFAULTS},measured=null,result=null,first=null;
let ctx=null,monitor=null,pending=0,source=null;
const d=(x,dp=1)=>Number.isFinite(x)?(Math.abs(x)<.049?0:x).toFixed(dp).replace(/^-/,'−'):'—';
const signed=(x)=>x>.049?'+'+d(x):d(x);
function message(text,k=''){status.textContent=text;status.dataset.state=k;}
function renderScene(){
 get('canvas').dataset.csMotion=media.matches?'reduced':'static';
 scene.render({knobs,measurement:measured});
 get('state').textContent=result?(result.pass?'曲线验收通过':'已验收 · 需核对'):measured?'已采样 · 等待验收':'未扫当前设置';
}
function renderControls(){
 for(const k in controls)controls[k].value=String(knobs[k]);
 controls.threshold.setAttribute('aria-valuetext',d(knobs.threshold,0)+' dBFS');
 controls.makeup.setAttribute('aria-valuetext',signed(knobs.makeup)+' dB');
 get('threshold-value').textContent=d(knobs.threshold,0)+' dBFS';get('makeup-value').textContent=signed(knobs.makeup)+' dB';
 renderScene();
}
function update(k,v){
 const next=fixedKnobs({...knobs,[k]:v});
 if(knobs[k]===next[k])return;
 if(source){stop();audioStatus.textContent='参数已修改；重新试听可听到当前处理。';}
 knobs=next;measured=null;result=null;
 renderControls();renderProbe();renderResult();message('参数已变更。请重新运行 PCM 扫描。');
}
const scene=mountCompressor(get('canvas'),update);
if(!scene.available){get('canvas').hidden=true;get('fallback').hidden=false;}
for(const k in controls)controls[k].addEventListener(k==='ratio'?'change':'input',()=>update(k,Number(controls[k].value)));
function renderProbe(){
 grid.replaceChildren();get('target-header').hidden=!result;
 if(!measured){metrics.textContent='尚未扫描当前设置。扫过之后将显示采样峰值、曲线拐点估计和阈值上的斜率。';return;}
 metrics.textContent='稳态 PCM 采样峰值（dBFS）。估计拐点：'+(measured.knee===null?'没有可辨认的转折':d(measured.knee)+' dBFS')+
  '；阈值上方实测比率：'+d(measured.ratio,2)+':1。';
 const rows=result?.test??measured.test;
 for(const x of rows){
  const tr=document.createElement('tr');tr.dataset.level=String(x.nominal);
  const cells=[d(x.input),d(x.output),signed(x.gain)];
  if(result)cells.push(d(x.target));
  for(const s of cells){const td=document.createElement('td');td.textContent=s;tr.append(td);}
  grid.append(tr);
 }
}
const captions={
 knee:'拐点：两段稳态拟合的交点与目标阈值相符。',
 slope:'斜率：用两个高电平 PCM 探针核对的比率与工单相符。',
 below:'阈值以下：三处输入和输出保持相同。',
 boundary:'在指定阈值：采样峰值保持不变。',
 above:'阈值以上：各实测输出均符合规定比率。'
};
const retries={
 knee:'实测两段没有在指定阈值交会。',
 slope:'阈值上方的实测输出间隔不符合规定比率。',
 below:'阈值下的参考点发生了变化。检查独立输出增益与阈值。',
 boundary:'指定阈值处输出不等于输入。',
 above:'有阈值以上探针未达到计算输出；不能只匹配一个点。'
};
function renderResult(){
 list.replaceChildren();outcome.dataset.state=result?.pass?'pass':result?'retry':'';
 if(!result){outcome.textContent='尚未验收当前参数。'+(first?'迁移首答保留。':'');return;}
 const score=Object.values(result.checks).filter(Boolean).length;
 outcome.textContent=(result.pass?'工单通过。':'仍有检查未通过。')+' '+score+'/5 项。'+
  (mode==='transfer'?(result===first?' 这是首次回执。':' 复盘未覆盖首答 '+Object.values(first.checks).filter(Boolean).length+'/5。'):'');
 for(const [k,ok] of Object.entries(result.checks)){
  const li=document.createElement('li');li.dataset.check=k;li.dataset.pass=String(Boolean(ok));li.textContent=(ok?'通过：':'待核对：')+(ok?captions[k]:retries[k]);list.append(li);
 }
}
function load(preserveFirst=false){
 stop();task=TASKS[mode];knobs=mode==='guide'?{...DEFAULTS}:{threshold:-25,ratio:6,makeup:0};measured=null;result=null;if(!preserveFirst)first=null;
 for(const m of ['guide','transfer'])get(m).setAttribute('aria-pressed',String(mode===m));
 get('code').textContent=(mode==='guide'?'SINE / 01':'COMPLEX / 02')+' / 0 dB KNEE';
 get('title').textContent=task.name;
 get('brief').textContent='将阈值设为 '+d(task.threshold,0)+' dBFS、比率 '+task.ratio+':1。保持阈值下的输出不变，再检查新的高低电平探针。';
 get('coach').textContent=mode==='guide'?'例如比率 4:1 时，比阈值高 8 dB 的输入，只让输出高 2 dB。输出补偿不改变比率。':'本次换了输入信号、阈值、比率和测试点。用扫描的多个实测点核对，不用单个峰值作结论。';
 audioStatus.textContent='试听短声音只用于 A/B；正式验收依据数字采样，不依靠你设备的音量。';
 message('设定参数后运行 PCM 扫描。');renderControls();renderProbe();renderResult();
}
for(const m of ['guide','transfer'])get(m).addEventListener('click',()=>{if(mode!==m){mode=m;load();}});
get('reset').addEventListener('click',()=>load(true));
get('probe').addEventListener('click',()=>{
 measured=probe(task,knobs);result=null;renderScene();renderProbe();renderResult();
 message('PCM 扫描完成。可逐点查看或验收。');
});
get('submit').addEventListener('click',()=>{
 if(!measured){message('先用这些参数运行 PCM 扫描。','retry');return;}
 result=gradeCompression(task,measured);if(mode==='transfer'&&!first)first=result;
 message(result.pass?'通过：阈值、比率及阈值上下的测量吻合。':'请核对回执；只改输出增益不能修复曲线。',result.pass?'pass':'retry');
 renderProbe();renderResult();renderScene();
});
function stop(){++pending;if(source){try{source.stop();}catch{}source=null;}}
async function play(which){
 stop();const id=pending;
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw new Error('Web Audio unavailable');
  if(!ctx){ctx=new Audio();monitor=ctx.createGain();monitor.gain.value=MONITOR_PAD;monitor.connect(ctx.destination);}
  if(ctx.state!=='running')await ctx.resume();if(id!==pending)return;
  const packet=audition(task,knobs),samples=which==='A'?packet.dry:packet.wet;
  const b=ctx.createBuffer(1,samples.length,packet.sampleRate);b.copyToChannel(samples,0);
  const v=ctx.createBufferSource();source=v;v.buffer=b;v.connect(monitor);
  v.onended=()=>{v.disconnect();if(id!==pending)return;source=null;audioStatus.textContent='试听 '+which+' 已结束。';};
  v.start(ctx.currentTime+.043);
  audioStatus.textContent=which==='A'?'正在试听 A：原始 PCM。':'正在试听 B：同一素材按当前曲线处理后的 PCM。';
 }catch{if(id===pending){stop();audioStatus.textContent='没有音频输出；仍可用实际生成的 PCM 扫描完成工单。';}}
}
get('dry').addEventListener('click',()=>void play('A'));
get('wet').addEventListener('click',()=>void play('B'));
get('stop').addEventListener('click',()=>{stop();audioStatus.textContent='试听已停止。';});
media.addEventListener?.('change',renderScene);
window.addEventListener('pagehide',stop);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&source){stop();audioStatus.textContent='页面隐藏，试听停止。';}});
load();

// The optional patch bay has its own audio and draft. Do not replace old steady
// compression settings or an already collected transfer receipt.
const duckEntry=document.querySelector('#sdc-open'),duckRoot=document.querySelector('#sdc-root');
const curveBase=document.querySelector('#cs-base'),curveSkip=document.querySelector('.cs-skip');
let duckStudio=null,duckOpening=false,duckTicket=0;
if(duckEntry&&duckRoot&&curveBase&&curveSkip){
 function closeDuck(restore=false){
  ++duckTicket;
  if(!duckStudio||duckRoot.hidden)return;
  duckStudio.hide();curveBase.hidden=false;
  duckEntry.setAttribute('aria-expanded','false');
  curveSkip.href='#cs-main';curveSkip.textContent='跳到压缩曲线工作台';
  renderScene();
  if(restore)duckEntry.focus();
 }
 duckEntry.addEventListener('click',async()=>{
  if(duckOpening||!duckRoot.hidden)return;
  duckOpening=true;const ticket=++duckTicket;
  stop();audioStatus.textContent='压缩曲线台的试听已停止。';
  try{
   if(!duckStudio){
    const {mountSidechainDucking}=await import('./sidechain-ducking-game.js');
    duckStudio=mountSidechainDucking(duckRoot,{back:()=>closeDuck(true)});
   }
   if(ticket!==duckTicket||document.hidden)return;
   curveBase.hidden=true;duckEntry.setAttribute('aria-expanded','true');
   curveSkip.href='#sdc-transport';curveSkip.textContent='跳到外部侧链避让台';
   duckStudio.show();
  }catch{
   if(ticket!==duckTicket||document.hidden)return;
   closeDuck();curveBase.hidden=false;duckEntry.focus();
   audioStatus.textContent='暂时不能打开侧链台。原压缩工坊仍可继续使用。';
  }finally{duckOpening=false;}
 });
 function cold(){closeDuck();duckStudio?.resetVisit();}
 addEventListener('pagehide',cold);
 addEventListener('pageshow',e=>{if(e.persisted)cold();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&duckOpening)++duckTicket;});
}
