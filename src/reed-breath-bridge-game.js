import {ROUNDS,revise,assess,schedule} from './reed-breath-bridge-model.js';
import {PAGE_SIZE,mountReedBridge} from './reed-breath-bridge-scene.js';
import {reedBridgeAudio} from './reed-breath-bridge-audio.js';
const $=id=>document.getElementById('rb-'+id);
const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
const names=['甲','乙'];
const makes=()=>({draft:[[],[]],part:0,t:0,base:0,a:null});
const states=Object.fromEntries(Object.keys(ROUNDS).map(id=>[id,makes()]));
const audio=reedBridgeAudio(),reduce=matchMedia('(prefers-reduced-motion: reduce)');
let mode='guide',token=0,animation=0,playing=false,play=null,owner=null;
const r=()=>ROUNDS[mode],s=()=>states[mode];
const stage=mountReedBridge($('canvas'),(i,t)=>select(i,t));
if(!stage){$('canvas').hidden=true;$('fallback').hidden=false;}
try{$('muted').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* optional preference */}
const draftCopy=d=>d.map(rows=>rows.slice());
function paint(){
 const q=s();stage?.render({round:r(),draft:q.draft,base:q.base,selection:{i:q.part,t:q.t},play});
}
function editing(){
 const q=s(),current=q.draft[q.part].includes(q.t);
 $('part').value=String(q.part);$('tick').value=String(q.t);
 $('view').textContent='格 '+q.base+'–'+(Math.min(q.base+PAGE_SIZE,r().end)-1);
 $('prev').setAttribute('aria-disabled',String(q.base===0));
 $('next').setAttribute('aria-disabled',String(q.base+PAGE_SIZE>=r().end));
 $('cursor').textContent='正在检查 '+names[q.part]+' 声部 · 格 '+q.t+(current?'（已标换气）':'（未标换气）')+'。';
 $('place').textContent=current?'撤回此换气':'写入 2 格换气';
 const update=names.map((n,i)=>n+'：'+(q.draft[i].length?q.draft[i].map(t=>t+'–'+(t+2)).join('、'):'暂无')).join('；')+'。右界格不属于前一个换气。';
 if($('draft').textContent!==update)$('draft').textContent=update;
 $('play-a').disabled=q.a===null;
 paint();
}
function select(i,t){
 const q=s();
 q.part=i;q.t=Math.max(0,Math.min(r().end-1,t));
 q.base=Math.floor(q.t/PAGE_SIZE)*PAGE_SIZE;
 editing();
}
function span(a,b){return a+'–'+b;}
function nom(m){
 return ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][m%12]+(Math.floor(m/12)-1);
}
function clearGrade(){
 $('result').textContent='';delete $('result').dataset.pass;$('details').replaceChildren();
}
function sheet(){
 const a=r(),q=s();
 for(const k of Object.keys(ROUNDS))$(k).setAttribute('aria-pressed',String(mode===k));
 $('title').textContent=a.title+' · '+a.meter+'/4 · '+a.bpm+' BPM';
 $('score').replaceChildren(...a.pitches.map(([x,y,m])=>el('li','格 '+span(x,y)+'：'+nom(m))),
   el('li','原谱休止 '+span(...a.shared)+'：两位必须同时保持安静。'));
 const pre='格号从 0 起，每格是一八分音符，区间含开始，不含结束。谱上共同休止格 '+span(...a.shared)+' 不计为额外个人换气。';
 const plan=a.phrases.map(([x,y,n,max])=>'段 '+span(x,y)+'：每人须标 '+n+' 个 2 格换气，前后都留声音；不可一直演奏超过 '+max+' 格。');
 const protectedSlots=names.map((n,i)=>n+' 不能在格 '+a.protectedTicks[i].join('、')+' 中间离场').join('；');
 $('rules').replaceChildren(...[pre,...plan,protectedSlots+'。这是该案固定的突出音，不是一般性的木管规则。',
   '旋律本来应响的每一格都要有人继续演奏。两个换气不能相互覆盖，一人的两次也不能连接成一个长空洞。'].map(t=>el('li',t)));
 $('exercise').hidden=mode!=='guide';
 $('coach').textContent=mode==='guide'?'试把导练的错误草稿放到轨上：两人都在同一个地方换气时，乐句会意外断开。把几处换气错开，再对照甲／乙单独与两人合起来。':'没有预填方案。先找共同休止，再看各人的不可离场格和两段不同约束；换位后仍保持旋律连贯。';
 $('tick').replaceChildren(...Array.from({length:a.end},(_,t)=>new Option('格 '+t+(t>=a.shared[0]&&t<a.shared[1]?' · 共同休止':''),String(t))));
 q.base=Math.floor(q.t/PAGE_SIZE)*PAGE_SIZE;editing();
}
function stop(message='',restore=false){
 token++;audio.stop();playing=false;play=null;
 if(animation)cancelAnimationFrame(animation);animation=0;
 if(restore&&document.activeElement===$('stop')&&owner?.isConnected&&!owner.disabled)owner.focus({preventScroll:true});
 owner=null;$('stop').disabled=true;
 if(message)$('status').textContent=message;
 paint();
}
async function start(d,source,trigger){
 stop();const my=token;
 if($('muted').checked){$('status').textContent='已静音：没有启动音频。可以用同一张谱和检验规则继续。';return;}
 owner=trigger;playing=true;$('stop').disabled=false;$('status').textContent='正在启动 '+source+'。';
 const audience=$('solo').value==='both'?null:Number($('solo').value);
 try{
  const clock=await audio.play(schedule(r(),d,audience),()=>{if(my===token)stop(source+' 播放结束。',true);});
  if(!clock||my!==token)return;
  $('status').textContent='正在试听 '+source+' · '+(audience===null?'两人':names[audience])+'。';
  if(!stage||reduce.matches)return;
  const step=r().step;
  const tick=()=>{
   animation=0;if(my!==token)return;
   const t=Math.floor(clock.elapsed()/step);
   if(t!==play){play=t;paint();}
   animation=requestAnimationFrame(tick);
  };
  animation=requestAnimationFrame(tick);
 }catch{if(my===token)stop('浏览器无法播放音频。仍可编辑谱面，或重试试听。',true);}
}
function navigate(dir){
 const q=s(),next=q.base+dir*PAGE_SIZE;
 if(next>=0&&next<r().end)select(q.part,next);
}
function change(id){
 if(id===mode||id==='transfer'&&$('transfer').disabled)return;
 stop('已换场，试听需再次启动。');mode=id;clearGrade();sheet();
}
function explain(x){
 const i=names[x.i];
 if(x.code==='slot')return i+'：格 '+x.start+' 的换气压到谱例边界或共同休止。';
 if(x.code==='exposed')return i+'：格 '+x.start+' 的换气遮住了固定的突出音。';
 if(x.code==='self-gap')return i+'：与格 '+x.start+' 相接的两个换气没有声音隔开。';
 if(x.code==='count')return i+'：第 '+(x.j+1)+' 段目前 '+x.k+' 个换气，需要 '+x.count+' 个。';
 if(x.code==='limit')return i+'：第 '+(x.j+1)+' 段连续发声 '+x.max+' 格，超过本练习的 '+x.cap+' 格限制。';
 return '合奏格 '+x.t+' 本应持续，但两条声部都静默。';
}
$('prev').addEventListener('click',()=>navigate(-1));$('next').addEventListener('click',()=>navigate(1));
$('part').addEventListener('change',()=>select(Number($('part').value),s().t));
$('tick').addEventListener('change',()=>select(s().part,Number($('tick').value)));
$('place').addEventListener('click',()=>{
 if(playing)stop('草稿变化，旧试听已停止。');
 const q=s();q.draft=revise(r(),q.draft,q.part,q.t);clearGrade();editing();
});
$('reset').addEventListener('click',()=>{
 if(playing)stop('旧试听已停止。');
 s().draft=[[],[]];clearGrade();editing();
});
$('exercise').addEventListener('click',()=>{
 if(playing)stop('已停止旧试听。');
 s().draft=[[6,23],[6,23]];clearGrade();editing();
});
for(const m of Object.keys(ROUNDS))$(m).addEventListener('click',()=>change(m));
$('play').addEventListener('click',e=>start(s().draft,'当前草稿',e.currentTarget));
$('save-a').addEventListener('click',()=>{
 s().a=draftCopy(s().draft);$('status').textContent='已保留 A。修改草稿不会改变它。';editing();
});
$('play-a').addEventListener('click',e=>{if(s().a)start(s().a,'保留的 A',e.currentTarget);});
$('stop').addEventListener('click',()=>stop('试听已停止。',true));
$('solo').addEventListener('change',()=>{if(playing)stop('已换监听对象。按试听继续。',true);});
$('muted').addEventListener('change',()=>{if(playing)stop('试听已停止。');});
$('grade').addEventListener('click',()=>{
 const report=assess(r(),s().draft);
 $('result').dataset.pass=String(report.pass);
 $('result').textContent=report.pass?'此计划保持了旋律接力，也保留了谱面的共同休止。':'还有换气位置或旋律接力不合要求。按下面格号修订。';
 $('details').replaceChildren(...(report.pass?report.stats.flatMap((parts,i)=>parts.map((v,j)=>el('li',names[i]+' 第 '+(j+1)+' 段最长连续 '+v.max+' 格，未超过 '+v.cap+' 格。'))):report.issues.map(x=>el('li',explain(x)))));
 if(report.pass&&mode==='guide')$('transfer').disabled=false;
});
addEventListener('keydown',e=>{if(e.key==='Escape'&&playing){e.preventDefault();stop('试听已停止。',true);}});
document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();stage?.cancel();}else stage?.restore();});
addEventListener('pagehide',()=>{stop();stage?.cancel();});
addEventListener('pageshow',()=>stage?.restore());
sheet();
