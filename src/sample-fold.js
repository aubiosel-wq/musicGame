import {
  SAMPLE_FOLD_CASES, createSampleFoldDraft, gradeSampleFold, getSampleFoldSamples,
  getSampleFoldMonitorHz, renderSampleFold,
} from './sample-fold-model.js';
import { prepareSceneHitRegions } from './scene-hit-regions.js';

const element=id=>document.getElementById('sf-'+id);
const text=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
const pressed=(node,on)=>node.setAttribute('aria-pressed',String(on));
const caseIds=['guide','transfer'];
const kinds=['source','base','proposed'];
const names={source:'原输入',base:'原时钟模型',proposed:'拟换时钟模型'};
const rounds=Object.fromEntries(caseIds.map(id=>[id,{draft:createSampleFoldDraft(),receipt:null,first:null,heard:0,evidence:false}]));
let caseId='guide', context=null, source=null, token=0, audioState='idle', audioKind='', sceneHits=null;
const canvas=element('stage'),fallback=element('fallback');
let painter=null,frame=0;
try{painter=canvas.getContext('2d');}catch{/* the native projection is equivalent */}
const forced=matchMedia('(forced-colors: active)');
const current=()=>rounds[caseId];
const scenario=()=>SAMPLE_FOLD_CASES[caseId];
const busy=()=>audioState==='starting'||audioState==='playing';
const completed=()=>current().draft.clockHz!==null&&current().draft.frequencyHz!==null;

function transport(state,copy,kind=''){
  audioState=state;audioKind=kind;
  const audio=element('audio');
  Object.assign(audio.dataset,{state,kind,heard:String(current().heard)});
  text(audio,copy);
  for(const k of kinds)pressed(element('play-'+k),busy()&&k===kind);
  element('play-proposed').disabled=current().draft.clockHz===null;
  if(!busy()&&document.activeElement===element('stop')){
    const next=kind&& !element('play-'+kind).disabled ? element('play-'+kind):element('play-source');
    next.focus({preventScroll:true});
  }
  element('stop').disabled=!busy();
}
function disconnect(stop=true){
  const last=source;source=null;
  if(!last)return;
  last.onended=null;
  if(stop)try{last.stop();}catch{/* may not have started */}
  try{last.disconnect();}catch{/* may already be disconnected */}
}
function interrupt(copy){
  ++token;
  const was=busy(), kind=audioKind;
  disconnect();
  if(was)transport('stopped',copy,kind);
  return was;
}
async function listen(kind){
  const id=caseId, clock=current().draft.clockHz;
  if(kind==='proposed'&&clock===null)return;
  const nonce=++token;
  disconnect();
  transport('starting','正在准备'+names[kind]+'……',kind);
  try{
    const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(!Audio)throw new Error('No AudioContext');
    if(!context||context.state==='closed'){
      context=new Audio();
      context.addEventListener('statechange',event=>{
        if(event.target===context&&audioState==='playing'&&context.state!=='running')
          interrupt('音频时钟中断，未记为完成试听。');
      });
    }
    if(context.state!=='running')await context.resume();
    if(nonce!==token||id!==caseId||kind==='proposed'&&clock!==current().draft.clockHz)return;
    if(context.state!=='running')throw new Error('Audio context not running');
    const node=context.createBufferSource();
    source=node;
    node.buffer=renderSampleFold(context,id,kind,clock);
    node.connect(context.destination);
    node.onended=()=>{
      if(nonce!==token||source!==node||id!==caseId)return;
      disconnect(false);current().heard++;
      transport('ended',names[kind]+'已自然播完；试听不计分。',kind);
    };
    node.start();
    transport('playing','正在试听'+names[kind]+'；实际播放频率是模型中的解析音。',kind);
  }catch{
    if(nonce!==token)return;
    disconnect();
    transport('unavailable','音频不可用。可展开采样表核对读数；未计为试听。',kind);
  }
}

const path=(g,points,fill,stroke,width=1)=>{
  g.beginPath();g.moveTo(...points[0]);
  for(const point of points.slice(1))g.lineTo(...point);
  g.closePath();
  if(fill){g.fillStyle=fill;g.fill();}
  if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke();}
};
function line(g,x,y,x2,y2,color,width=1){
  g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);
  g.strokeStyle=color;g.lineWidth=width;g.stroke();
}
function label(g,value,x,y,color,font='700 11px system-ui',align='left'){
  g.fillStyle=color;g.font=font;g.textAlign=align;g.textBaseline='middle';
  g.fillText(value,x,y);
}
function module(g,{x,y,w,h,value,kind},selected){
  const l=x-w/2,r=x+w/2,t=y-h/2+4,b=y+h/2-5, d=6;
  const color=selected?'#a2f9eb':kind==='frequency'?'#a1bad9':'#efc5ff';
  path(g,[[l,b],[r,b],[r-d,b+d],[l+d,b+d]],'#0c1928','#3b5070');
  path(g,[[l,t],[l+5,t-d],[r-5,t-d],[r,t]],selected?'#396a73':'#3a4b68',color);
  const gradient=g.createLinearGradient(0,t,0,b);
  gradient.addColorStop(0,selected?'#255765':kind==='frequency'?'#1d3b57':'#3c375b');
  gradient.addColorStop(1,selected?'#184553':'#152330');
  path(g,[[l,t],[r,t],[r,b],[l,b]],gradient,color,selected?2:1);
  line(g,l+5,b-3,r-5,b-3,selected?'#66d6c4':'#6d82a0');
  label(g,String(value)+' Hz',x,y-1,'#f3f8ff','700 12px system-ui','center');
  if(selected)label(g,'●',l+7,t+7,'#d1fff4','700 6px system-ui');
}
function showNative(){
  canvas.dataset.targets='[]';canvas.hidden=true;fallback.hidden=false;
}
function draw(){
  sceneHits=null;
  if(!painter||forced.matches)return showNative();
  canvas.hidden=false;
  // The stage has an outline, not a border. Its CSS rect is the painted box.
  const {width:w,height:h}=canvas.getBoundingClientRect();
  const slot=(w-26)/3,targetW=Math.min(112,slot-7),fy=225,cy=h-29;
  if(targetW<44||h<300)return showNative();
  const g=painter,s=scenario(),d=current().draft;
  const rows=[['frequency',s.frequencyChoices,fy],['clock',s.clockChoices,cy]];
  const targets=rows.flatMap(([kind,choices,y])=>choices.map((value,i)=>({
    kind,value,x:13+(i+.5)*slot,y,w:targetW,h:48,
  })));
  const idFor=t=>t.kind+':'+t.value;
  const regions=prepareSceneHitRegions(targets.map(t=>({...t,id:idFor(t)})),{width:w,height:h,origin:'center'});
  if(!regions)return showNative();
  fallback.hidden=true;
  const scale=Math.min(window.devicePixelRatio||1,2.5);
  const px=Math.round(w*scale),py=Math.round(h*scale);
  if(canvas.width!==px)canvas.width=px;
  if(canvas.height!==py)canvas.height=py;
  g.setTransform(px/w,0,0,py/h,0,0);
  g.clearRect(0,0,w,h);
  const sky=g.createLinearGradient(0,0,w,h);
  sky.addColorStop(0,'#10253b');sky.addColorStop(.64,'#101b32');sky.addColorStop(1,'#231b36');
  g.fillStyle=sky;g.fillRect(0,0,w,h);
  label(g,'OVERTONE / ALIAS CHAMBER',14,17,'#a9e7df',w<220?'700 9px system-ui':'750 11px system-ui');
  const left=16,right=w-16,top=39,bottom=134,mid=(top+bottom)/2;
  path(g,[[left-5,top-6],[right-7,top-6],[right+1,bottom+13],[left-2,bottom+13]],'#112840','#55718f');
  path(g,[[left-2,bottom+13],[right+1,bottom+13],[right-9,bottom+19],[left+7,bottom+19]],'#172438','#486181');
  const samples=getSampleFoldSamples(caseId,s.baseClockHz,s.inputHz);
  const end=samples.at(-1).timeMs;
  const X=t=>left+t*(right-left-7)/end, Y=v=>mid-v*36;
  for(const v of [-1,-.5,0,.5,1])line(g,left,Y(v),right-7,Y(v),v===0?'#6584a2':'#31506b');
  for(const {timeMs} of samples)line(g,X(timeMs),top,X(timeMs),bottom,'#375779');
  const curve=(frequency,color,dash=[])=>{
    g.beginPath();g.setLineDash(dash);
    for(let p=0;p<=210;p++){
      const t=end*p/210,y=Y(Math.cos(2*Math.PI*frequency*t/1000));
      if(p===0)g.moveTo(X(t),y);else g.lineTo(X(t),y);
    }
    g.lineWidth=2;g.strokeStyle=color;g.stroke();g.setLineDash([]);
  };
  curve(s.inputHz,'#9ff5e7');
  if(d.frequencyHz!==null)curve(d.frequencyHz,'#ffc797',[5,4]);
  for(const {timeMs,value} of samples){
    const x=X(timeMs), y=Y(value);
    path(g,[[x,y-4],[x+4,y],[x,y+4],[x-4,y]],'#fff0cb','#153048');
  }
  const rail=163;
  line(g,left,rail,right-7,rail,'#847398',2);
  const f=d.clockHz;
  if(f!==null){
    const count=Math.floor(f*end/1000)+1;
    for(let i=0;i<count;i++){
      const x=X(1000*i/f);
      line(g,x,rail-4,x,rail+4,'#efd1ff',1.6);
    }
  }
  label(g,f===null?'拟换时钟 · 尚未安装':'新时钟采样率 · '+f+' Hz',left,176,'#ecd7fd');
  label(g,'01  原时钟的候选频率',left,192,'#c0d7ed');
  label(g,'02  拟换时钟',left,cy-31,'#ecd7fd');
  for(const [kind,,y] of rows){
    const leftX=13+slot/2,endX=13+2.5*slot;
    line(g,leftX,y+25,endX,y+25,kind==='frequency'?'#486786':'#665588',2);
    for(const shape of targets.filter(t=>t.kind===kind))
      module(g,shape,(kind==='frequency'?d.frequencyHz:d.clockHz)===shape.value);
  }
  sceneHits={width:w,height:h,regions,options:new Map(targets.map(t=>[idFor(t),t]))};
  canvas.dataset.targets=JSON.stringify(targets);
}
function renderSamples(){
  const s=scenario(), d=current().draft;
  const sourceSamples=getSampleFoldSamples(caseId,s.baseClockHz,s.inputHz);
  const test=d.frequencyHz===null?null:getSampleFoldSamples(caseId,s.baseClockHz,d.frequencyHz);
  const tbody=element('samples').tBodies[0], rows=[];
  for(const [i,sample] of sourceSamples.entries()){
    const tr=document.createElement('tr');
    for(const value of [sample.timeMs.toFixed(3),sample.value.toFixed(4),test?test[i].value.toFixed(4):'—']){
      const td=document.createElement('td'); td.textContent=value;tr.append(td);
    }
    rows.push(tr);
  }
  tbody.replaceChildren(...rows);
  const compare=test?sourceSamples.every((sample,i)=>Math.abs(sample.value-test[i].value)<1e-10):null;
  text(element('evidence-note'),test
    ? '当前候选 '+d.frequencyHz+' Hz；这 '+sourceSamples.length+' 点'+(compare?'一致':'并不全部一致')+'。仅有样本相同，不证明候选就是原输入，也不保证它在原时钟频带内。'
    : '这些是已知源音的离散读数。选一个候选后才显示同一时刻的另一列。');
}
const outcome=result=>result.passed?'pass':'revise';
function renderReceipt(){
  const {receipt,first,draft}=current();
  const s=scenario(), node=element('receipt'), verdict=receipt?outcome(receipt):'idle';
  Object.assign(node.dataset,{state:verdict,frequency:receipt?(receipt.frequency?'pass':'fail'):'',
    clock:receipt?(receipt.clock?'pass':'fail'):'',first:first?outcome(first):''});
  text(element('feedback'),receipt
    ? '低频解释'+(receipt.frequency?'正确':'需修订')+'；新时钟'+(receipt.clock?'留有严格带宽':'需修订')+'。'
    : '两个选择互不替代，选好后再核对。');
  const rule=element('explanation');
  rule.hidden=!receipt;
  if(receipt){
    const base=getSampleFoldMonitorHz(caseId,'base');
    const summary='原时钟下，'+base+' Hz 的零相位余弦既匹配取样，又严格低于 '+s.baseClockHz/2+' Hz 的带边。样本相同不认定原输入就是低频。';
    const clockCopy=draft.clockHz===2*s.inputHz
      ? '这枚时钟恰好两倍；虽然已知零相位余弦可能留下交替值，但其他相位不一定可区别。'
      : '要给未知相位留出范围，时钟必须严格高于 '+(2*s.inputHz)+' Hz。';
    text(rule,summary+' '+clockCopy);
  }else text(rule,'');
  const firstNode=element('first');
  firstNode.hidden=!first;
  text(firstNode,first?'本工单首次核对：'+(first.passed?'通过':'需修订')+'。重新填写不会改写这段记录。':'');
}
function update(){
  const d=current().draft, s=scenario();
  Object.assign(element('draft').dataset,{frequency:d.frequencyHz??'',clock:d.clockHz??''});
  text(element('draft'),'候选频率：'+(d.frequencyHz===null?'未放入':d.frequencyHz+' Hz')+
    ' · 拟换时钟：'+(d.clockHz===null?'未安装':d.clockHz+' Hz'));
  for(const value of s.frequencyChoices)pressed(element('freq-'+value),d.frequencyHz===value);
  for(const value of s.clockChoices)pressed(element('clock-'+value),d.clockHz===value);
  element('play-proposed').disabled=d.clockHz===null;
  element('submit').disabled=!completed();
  renderReceipt();
  if(current().evidence)renderSamples();
  draw();
}
function choose(kind,value){
  const s=scenario(),d=current().draft;
  const key=kind==='frequency'?'frequencyHz':'clockHz';
  if(!(kind==='frequency'?s.frequencyChoices:s.clockChoices).includes(value)||d[key]===value)return;
  d[key]=value;current().receipt=null;
  if(kind==='clock'&&audioKind==='proposed'&&busy())interrupt('拟换时钟改变，旧试听已停止，未记为完成。');
  update();
}
function buildButtons(group,kind,choices){
  const buttons=choices.map(value=>{
    const button=document.createElement('button');
    button.id='sf-'+(kind==='frequency'?'freq':'clock')+'-'+value;
    button.type='button';button.textContent=value+' Hz';
    button.addEventListener('click',()=>choose(kind,value));
    return button;
  });
  element(group).replaceChildren(...buttons);
}
function setCase(id){
  if(!caseIds.includes(id))return;
  const changed=caseId!==id;
  if(changed)interrupt('已切换工单，旧试听未记为完成。');
  caseId=id;element('main').dataset.case=id;
  for(const other of caseIds)pressed(element(other),id===other);
  const s=scenario();
  text(element('brief-title'),s.title);
  text(element('case-summary'),'已知输入 '+s.inputHz+' Hz，原时钟 '+s.baseClockHz+' Hz。'+s.goal);
  element('help').hidden=id!=='guide';
  if(changed)element('help').open=false;
  element('evidence').open=current().evidence;
  if(!current().evidence)element('samples').tBodies[0].replaceChildren();
  buildButtons('frequencies','frequency',s.frequencyChoices);
  buildButtons('clocks','clock',s.clockChoices);
  update();
  transport('idle','主动按下试听才播放，不计入评分。');
}
for(const id of caseIds)element(id).addEventListener('click',()=>{if(id!==caseId)setCase(id);});
for(const kind of kinds)element('play-'+kind).addEventListener('click',()=>listen(kind));
element('stop').addEventListener('click',()=>interrupt('已手动停止；未记为完成试听。'));
element('submit').addEventListener('click',()=>{
  if(!completed())return;
  current().receipt=gradeSampleFold(caseId,current().draft);
  if(!current().first)current().first=current().receipt;
  renderReceipt();
});
element('reset').addEventListener('click',()=>{
  current().draft=createSampleFoldDraft();current().receipt=null;
  if(audioKind==='proposed')interrupt('已清除时钟；未记为完成试听。');
  update();
});
element('evidence').addEventListener('toggle',event=>{
  current().evidence=event.target.open;
  if(event.target.open)renderSamples();
  else element('samples').tBodies[0].replaceChildren();
});
canvas.addEventListener('click',event=>{
  if(!sceneHits||canvas.hidden||forced.matches)return;
  const rect=canvas.getBoundingClientRect();
  if(rect.width!==sceneHits.width||rect.height!==sceneHits.height)return;
  const id=sceneHits.regions.pick(event.clientX-rect.left,event.clientY-rect.top);
  const hit=sceneHits.options.get(id);
  if(hit)choose(hit.kind,hit.value);
});
// Switching to or from the native view changes observed layout. Do that in a
// frame, not during ResizeObserver delivery.
const queueDraw=()=>{
  if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw();});
};
if(globalThis.ResizeObserver){
  const observer=new ResizeObserver(queueDraw);
  observer.observe(canvas.parentElement);
  observer.observe(canvas);
}else addEventListener('resize',queueDraw);
forced.addEventListener?.('change',draw);
addEventListener('pagehide',()=>interrupt('已离开页面，试听中断。'));
document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt('页面不可见，试听中断。');});
setCase(caseId);

// Keep the spectrum comparison out of the room's loading and audio paths.
const windowRoom=document.getElementById('spw-room'),windowHost=document.getElementById('spw-host');
if(windowRoom&&windowHost){
 let requested=false;
 const openWindowLab=()=>{
  if(!windowRoom.open||requested)return;
  requested=true;
  const status=document.createElement('p');status.setAttribute('role','status');
  status.textContent='正在打开频谱窗观测台…';windowHost.replaceChildren(status);
  const stylesheet=document.createElement('link');stylesheet.rel='stylesheet';
  stylesheet.href=new URL('./spectrum-window.css',import.meta.url).href;
  const ready=new Promise((resolve,reject)=>{
   stylesheet.addEventListener('load',resolve,{once:true});
   stylesheet.addEventListener('error',reject,{once:true});
  });
  document.head.append(stylesheet);
  Promise.all([ready,import('./spectrum-window-game.js')]).then(([,lab])=>{
   lab.mountSpectrumWindow(windowRoom,windowHost);
  }).catch(()=>{
   status.textContent='选练暂未加载，可刷新重试。原采样折返实验台仍可使用。';
   windowHost.replaceChildren(status);
  });
 };
 windowRoom.addEventListener('toggle',openWindowLab);openWindowLab();
}
