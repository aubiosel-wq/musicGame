import {getStudy,referencePlan,demoPitch,grade} from './sightsinging-pitch-studio-model.js';
import {createSightsingingInput,createSightsingingReference} from './sightsinging-pitch-studio-input.js';
import {projectSightsingingSeats,hitSightsingingSeats,drawSightsingingSeats} from './sightsinging-pitch-studio-scene.js';

const $=id=>document.getElementById('sps-'+id),canvas=$('canvas');
const input=createSightsingingInput(),reference=createSightsingingReference();
const forced=matchMedia('(forced-colors: active)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const evidence={guide:[],transfer:[]};
const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
let id='guide',study=getStudy(id),note=0,mode='demo',state='idle',source='',progress=0;
let ctx,pointer=null,fit=null,token=0,sounding=false,lastPaint=-1;
try{ctx=canvas.getContext('2d',{alpha:false});}catch{}
const stateText={
 pass:'本次检测到的稳定音高符合本题。',
 retry:'检测到音高，但持续时间或与目标的一致度还不够；可再练。',
 'no-data':'没有得到足够可靠的音高，不判唱错。',
 incomplete:'输入提前结束，不作核对。',
 'not-practiced':'尚无本地麦克风结果。',
};
const put=(n,k,v)=>{const s=String(v??'');if(n.dataset[k]!==s)n.dataset[k]=s;};
const say=(n,v)=>{if(n.textContent!==v)n.textContent=v;};
const busy=()=>state==='requesting'||state==='capturing';
const rows=Array.from({length:3},(_,i)=>{
 const node=document.createElement('li');node.dataset.note=i;node.dataset.index=i;$('results').append(node);return node;
});
function draw(){
 if(!ctx||canvas.hidden||forced.matches)return;
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
 const dpr=Math.min(2,Math.max(1,devicePixelRatio||1)),bw=Math.round(w*dpr),bh=Math.round(h*dpr);
 if(canvas.width!==bw)canvas.width=bw;if(canvas.height!==bh)canvas.height=bh;
 ctx.setTransform(bw/w,0,0,bh/h,0,0);fit=projectSightsingingSeats(w,h,study);
 drawSightsingingSeats(ctx,fit,study,{note,progress,capturing:state==='capturing',reduced:reduced.matches});
}
function canvasAvailability(){
 const yes=Boolean(ctx&&!forced.matches);canvas.hidden=!yes;$('fallback').hidden=yes;$('stage-keys').hidden=!yes;if(yes)draw();
}
function score(){
 const root=$('score'),svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 480 112');svg.setAttribute('aria-hidden','true');
 const add=(tag,attrs,s)=>{
  const n=document.createElementNS(svg.namespaceURI,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
  if(s!==undefined)n.textContent=s;svg.append(n);return n;
 };
 for(let i=0;i<5;i++)add('line',{x1:25,x2:454,y1:69-i*7,y2:69-i*7,stroke:'#865f54','stroke-width':.85});
 add('text',{x:32,y:65,fill:'#593d42','font-size':31,'font-family':'serif'},'𝄞');
 add('line',{x1:454,x2:454,y1:41,y2:69,stroke:'#67494a'});
 const list=document.createElement('ul');
 for(const [i,n] of study.notes.entries()){
  const x=124+i*118,k=Number(n.pitch.at(-1))*7+'CDEFGAB'.indexOf(n.pitch[0])-30,y=69-k*3.5;
  for(let j=-2;j>=k;j-=2)add('line',{x1:x-9,x2:x+9,y1:69-j*3.5,y2:69-j*3.5,stroke:'#67494a','stroke-width':.78});
  const oval=add('ellipse',{cx:x,cy:y,rx:6,ry:3.8,fill:'#5b4051',transform:'rotate(-14 '+x+' '+y+')'});
  put(oval,'midi',n.midi);put(oval,'at',n.atMs);put(oval,'duration',n.durationMs);
  if(n.pitch.includes('♭')||n.pitch.includes('♯'))add('text',{x:x-17,y:y+4,fill:'#593d42','font-size':13},n.pitch.slice(1,-1));
  add('text',{x:x-14,y:102,fill:'#644955','font-size':13},n.pitch);
  const li=document.createElement('li');put(li,'note',i);put(li,'midi',n.midi);
  li.textContent='音位 '+(i+1)+' · '+n.pitch;list.append(li);
 }
 root.replaceChildren(svg,list);
}
function syncInputs(){
 $('note').value=note;
 $('guide').setAttribute('aria-pressed',String(id==='guide'));$('transfer').setAttribute('aria-pressed',String(id==='transfer'));
 $('demo-mode').setAttribute('aria-pressed',String(mode==='demo'));$('mic-mode').setAttribute('aria-pressed',String(mode==='mic'));
 $('demo').hidden=mode!=='demo';$('mic-panel').hidden=mode!=='mic';
 $('capture').disabled=busy()||mode!=='mic';$('reference').disabled=busy();$('reference-note').disabled=busy();
 $('demo-hear').disabled=busy();$('demo-submit').disabled=busy();
 $('stop').disabled=!busy()&&!sounding;
 $('capture-progress').hidden=state!=='capturing';$('capture-progress').value=progress;
 put($('input-status'),'inputState',state);put($('input-status'),'source',source);
 say($('selection'),'当前音位 '+(note+1)+' · '+study.notes[note].pitch+'。');
 for(const [i,row] of rows.entries()){
  const r=evidence[id][i];
  if(r){
   put(row,'status',r.status);put(row,'source',r.source);put(row,'pass',r.pass);
   put(row,'matchingFrames',r.matchingFrames);put(row,'voicedFrames',r.voicedFrames);
  }else for(const k of ['status','source','pass','matchingFrames','voicedFrames'])delete row.dataset[k];
  say(row,'音位 '+(i+1)+' · '+study.notes[i].pitch+'：'+stateText[r?.status??'not-practiced']);
 }
 draw();
}
function setReading(kind,origin,message){
 state=kind;source=origin;say($('input-status'),message);syncInputs();
}
function invalidateCheck(){
 const result=$('result');delete result.dataset.pass;delete result.dataset.source;result.textContent='';
}
function stopAll(){
 token++;reference.stop();input.stop();sounding=false;progress=0;lastPaint=-1;
}
function resetOptions(){
 $('note').replaceChildren(...study.notes.map((n,i)=>new Option((i+1)+' · '+n.pitch,i)));
 $('demo-pitch').replaceChildren(...Array.from({length:29},(_,i)=>{
  const m=i+48;return new Option(names[m%12]+(Math.floor(m/12)-1),m);
 }));
 $('demo-pitch').value=60;score();
}
function changeCase(next){
 if(next===id)return;
 stopAll();id=next;study=getStudy(next);note=0;resetOptions();invalidateCheck();say($('demo-result'),'');
 setReading('idle',mode==='demo'?'demo':'','换谱后不会自动试听，也不会开启麦克风。');
}
function chooseNote(index){
 if(index===note||!Number.isInteger(index)||!study.notes[index])return;
 const acoustic=busy();
 stopAll();note=index;say($('demo-result'),'');
 setReading(acoustic?'stopped':'idle',acoustic?'microphone':mode==='demo'?'demo':'',acoustic?'换音前已释放本地麦克风。':'已换音位，未播放。');
}
function chooseMode(next){
 if(next===mode)return;
 stopAll();mode=next;say($('demo-result'),'');
 setReading('idle',mode==='demo'?'demo':'',mode==='demo'?'无麦练习，不使用麦克风。':'麦克风还未启动；只有明确按下开启按钮才会请求。');
}
function listen(kind){
 if(busy()||document.hidden)return;
 stopAll();const version=token;
 const shape=kind==='whole'?referencePlan(id):kind==='note'?referencePlan(id,note):{
  durationMs:540,events:[{id:'demo',midi:Number($('demo-pitch').value),atMs:0,durationMs:440}],
 };
 const wording=kind==='demo'?'候选合成音':kind==='whole'?'三音谱面参考':'当前谱面参考音';
 sounding=true;setReading('idle',kind==='demo'?'demo':'reference','准备试听：'+wording+'。没有开启麦克风。');
 reference.play(shape,({completed})=>{
  if(version!==token)return;
  sounding=false;setReading('idle',kind==='demo'?'demo':'reference',completed?'试听结束：'+wording+'。':'参考音已停止。');
 }).then(ok=>{
  if(ok&&version===token&&sounding)say($('input-status'),'正在播放：'+wording+'。没有开启麦克风。');
 }).catch(()=>{
  if(version===token){sounding=false;setReading('idle',kind==='demo'?'demo':'reference','合成试听不可用，仍可读取固定谱面。');}
 });
}
function capture(event){
 if(!event.isTrusted||mode!=='mic'||busy()||document.hidden)return;
 stopAll();const version=token,cased=id,chosen=note;
 evidence[id][note]=null;invalidateCheck();
 input.start(id,note,{
  onState(kind){
   if(version!==token)return;
   if(kind==='requesting')setReading(kind,'microphone','等待浏览器麦克风授权；可以取消。一旦启动，会先静默准备。');
   else if(kind==='capturing')setReading(kind,'microphone','麦克风已启动；先安静准备。没有播放声音。');
   else if(kind==='denied')setReading(kind,'microphone','未授权麦克风。可切到「无麦练习」；它不会记为声学证据。');
   else if(kind==='unavailable')setReading(kind,'microphone','这个浏览器无法检查麦克风。可切到「无麦练习」。');
   else setReading('stopped','microphone','已释放本地麦克风。没有记入这次未完成的检查。');
  },
  onProgress(ms){
   if(version!==token||state!=='capturing')return;
   const next=Math.min(1,ms/study.attemptDurationMs);
   if(ms>=study.windowStartMs)say($('input-status'),'现在发当前音，保持自然。到时会自动关闭麦克风。');
   if(ms-lastPaint>67){progress=next;lastPaint=ms;$('capture-progress').value=progress;draw();}
  },
  onDone(result){
   if(version!==token||id!==cased||note!==chosen)return;
   evidence[id][note]=result;progress=0;
   setReading('complete','microphone',stateText[result?.status??'no-data']+' 麦克风已关闭。');
  },
 });
}
function check(){
 const report=grade(id,evidence[id]),n=$('result');
 const heard=report.notes.filter(row=>row.result);
 if(!heard.length){
  delete n.dataset.pass;delete n.dataset.source;
  say(n,'尚无麦克风检查结果，无麦练习不计入这一栏。');return;
 }
 put(n,'source','microphone');put(n,'pass',report.pass);
 say(n,report.pass?'本练习三个音的本地音高都达到设定范围。不代表视唱或演唱能力认证。':
  '当前达标 '+report.passed+' / '+report.count+' 个音。无可靠音高的项目不判唱错，可单独重试。');
}
$('guide').addEventListener('click',()=>changeCase('guide'));$('transfer').addEventListener('click',()=>changeCase('transfer'));
$('note').addEventListener('change',e=>chooseNote(Number(e.currentTarget.value)));
$('mic-mode').addEventListener('click',()=>chooseMode('mic'));$('demo-mode').addEventListener('click',()=>chooseMode('demo'));
$('capture').addEventListener('click',capture);
$('reference').addEventListener('click',()=>listen('whole'));$('reference-note').addEventListener('click',()=>listen('note'));
$('demo-hear').addEventListener('click',()=>{if(mode==='demo')listen('demo');});
$('demo-submit').addEventListener('click',()=>{
 if(mode!=='demo'||busy())return;const ans=demoPitch(id,note,Number($('demo-pitch').value));
 say($('demo-result'),ans.pitchMatch?'合成音与谱面同音高。这里只是无麦对照。':
  '所选 '+ans.pitch+'，当前谱面 '+ans.targetPitch+'。这里只是无麦对照。');
});
$('demo-pitch').addEventListener('change',()=>say($('demo-result'),''));
$('stop').addEventListener('click',()=>{
 const acoustic=busy();stopAll();
 setReading(acoustic?'stopped':'idle',acoustic?'microphone':'',acoustic?'已取消本地输入。不记入未完成的检查。':'已停止参考音。');
});
$('check').addEventListener('click',check);
$('return-controls').addEventListener('click',e=>{e.preventDefault();$('note').focus();});
function atPointer(e){
 if(!fit)return null;
 const r=canvas.getBoundingClientRect();return hitSightsingingSeats(fit,e.clientX-r.left-canvas.clientLeft,e.clientY-r.top-canvas.clientTop);
}
canvas.addEventListener('pointerdown',e=>{
 const t=e.isPrimary&&e.button===0?atPointer(e):null;
 pointer=t?{id:e.pointerId,index:t.index,x:e.clientX,y:e.clientY}:null;
});
canvas.addEventListener('pointerup',e=>{
 const a=pointer,t=atPointer(e);pointer=null;
 if(a&&a.id===e.pointerId&&t?.index===a.index&&Math.hypot(e.clientX-a.x,e.clientY-a.y)<13)chooseNote(t.index);
});
for(const n of ['pointercancel','pointerleave','blur'])canvas.addEventListener(n,()=>{pointer=null;});
canvas.addEventListener('keydown',e=>{
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();chooseNote((note+(e.key==='ArrowRight'?1:2))%3);}
 else if(e.key==='Enter'){e.preventDefault();$('note').focus();}
});
function leave(){
 if(!busy()&&!sounding)return;
 const acoustic=busy();stopAll();
 setReading(acoustic?'stopped':'idle',acoustic?'microphone':'',acoustic?'离开时已释放本地麦克风。没有记入未完成的检查。':'已停止参考音。');
}
window.addEventListener('pagehide',leave);document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();});
for(const a of document.querySelectorAll('.sps-nav a'))a.addEventListener('click',leave);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!e.defaultPrevented&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.isComposing&&(busy()||sounding)){
  e.preventDefault();$('stop').click();
 }
});
window.addEventListener('resize',draw,{passive:true});if(globalThis.ResizeObserver)new ResizeObserver(draw).observe(canvas);
forced.addEventListener?.('change',canvasAvailability);reduced.addEventListener?.('change',draw);
resetOptions();canvasAvailability();syncInputs();
