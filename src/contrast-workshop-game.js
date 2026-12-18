import {CASES,CELLS,SCALE,VOICES,blank,name,formatSlot,grade,score,firstMove} from './contrast-workshop-model.js';
import {mountWorkshop} from './contrast-workshop-scene.js';
const $=id=>document.getElementById('cw-'+id);
const make=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e;};
const movement={'-1':'下行',0:'同音',1:'上行'};
const drafts=CASES.map(blank),checks=CASES.map(()=>null);
let study=0,unlocked=false,context,master,epoch=0,frame=0,voices=[],segment=null;
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const room=mountWorkshop($('canvas'),$('fallback'),(i,n)=>update(i,drafts[study][i]===n?null:n));
const boxes=[];
for(let i=0;i<CELLS;i++){
 const label=make('label'),span=make('span',formatSlot(i)),sel=make('select');
 sel.id='cw-cell-'+i;
 sel.addEventListener('change',()=>update(i,sel.value===''?null:Number(sel.value)));
 label.append(span,sel);$('grid').append(label);boxes.push(sel);
}
function audioText(t){$('audio').textContent=t;}
try{$('mute').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* inherited mute optional */}
function stage(){room.paint(CASES[study],drafts[study],motion.matches?null:segment);}
function stop(msg){
 ++epoch;cancelAnimationFrame(frame);
 for(const {osc,gain} of voices){
  try{osc.stop(context.currentTime);}catch{/* already stopped */}
  try{osc.disconnect();gain.disconnect();}catch{/* partial schedule */}
 }
 voices=[];segment=null;
 $('stop').disabled=true;stage();if(msg)audioText(msg);
}
function tone(when,hz,type,peak,attack,length){
 const osc=context.createOscillator(),gain=context.createGain();
 osc.type=type;osc.frequency.value=hz;
 gain.gain.setValueAtTime(.0001,when);
 gain.gain.linearRampToValueAtTime(peak,when+attack);
 gain.gain.exponentialRampToValueAtTime(.0001,when+length);
 osc.connect(gain);gain.connect(master);voices.push({osc,gain});
 osc.start(when);osc.stop(when+length+.002);
}
async function listen(kind){
 stop();
 if($('mute').checked){audioText('已静音；请取消静音，再试听。');return;}
 const stamp=epoch;
 try{
  if(!context||context.state==='closed'){
   const Audio=window.AudioContext||window.webkitAudioContext;
   context=new Audio();master=context.createGain();master.gain.value=.8;master.connect(context.destination);
  }
  if(context.state!=='running')await context.resume();
  if(stamp!==epoch)return;
  const c=CASES[study],v=VOICES[c.voice],take=score(c,drafts[study],kind),t0=context.currentTime+.08;
  for(const n of take.notes){
   const t=t0+n.at;
   tone(t,n.hz,v.type,n.peak,v.attack,n.length);
   tone(t,n.hz*v.overtone,'sine',n.peak*v.mix,v.attack*.7,n.length*.71);
  }
  const msg={sample:'试听未改动的主题 A。',edit:'试听你自己写的 B 段。',full:'按固定小节演奏 A → B → A；两次主题完全相同。'};
  audioText(msg[kind]);$('stop').disabled=false;
  function tick(){
   if(stamp!==epoch)return;
   const t=context.currentTime-t0;
   if(t>=take.duration){stop('播放结束。');return;}
   const label=t<0?null:(take.segments.findLast(s=>s.start<=t)?.label??null);
   if(label!==segment){segment=label;stage();}
   frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
 }catch{if(stamp===epoch)stop('浏览器无法播放音频；仍可使用谱面和规则核对。');}
}
function resetView(){
 const c=CASES[study];stop('先听 A，再录入 B，最后连听三段。');
 $('case').textContent=(study?'独立创作 '+study+'/'+(CASES.length-1):'引导作曲')+' · '+c.title+'（'+c.key+' · '+c.bpm+' BPM）';
 $('task').textContent=study?'换了主题、调、速度和声音。仍用同样的规则写新 B；可以重听或查看 A，不提供 B 的答案。':'先感受 A 的前两个音与八分格起音；B 不必换调。写完后连听三段，留意什么时候听到了同一主题。';
 $('source').textContent='固定 A（每格一个八分位置）：'+c.a.map(n=>n===null?'休':name(c,n)).join(' · ')+'。开头'+movement[firstMove(c.a)]+'。';
 $('hint').open=!study;
 for(const sel of boxes)sel.replaceChildren(new Option('休止',''),...SCALE.map((_,n)=>new Option(name(c,n)+' · '+(n+1)+' 级',String(n))));
 $('coach').setAttribute('aria-pressed',String(study===0));
 $('transfer').setAttribute('aria-pressed',String(study>0));
 render();
}
function update(i,n){
 stop('草稿已修改；试听会使用最新 B 段。');
 drafts[study][i]=n;checks[study]=null;render();
}
function render(){
 const c=CASES[study],b=drafts[study],count=b.filter(n=>n!==null).length;
 boxes.forEach((box,i)=>{box.value=b[i]===null?'':String(b[i]);box.parentElement.classList.toggle('cw-filled',b[i]!==null);});
 $('b').disabled=count===0;$('transfer').disabled=!unlocked;
 $('edit-status').textContent='B 段：'+count+' 个起音、'+(CELLS-count)+' 个休止；结束时间锁定在第四拍后。';
 const s=checks[study];
 $('feedback').hidden=!s;$('next').hidden=!(s?.pass&&study===1);
 if(s){
  $('result').textContent=s.pass?'通过三项对比检查':'对比还不够明显，试着改写 B';
  const desc=s.draftMove===null?'还听不到两个起音':movement[s.draftMove];
  const details=[
   [s.phrase,'可辨识的 B：'+s.count+' 个短音，需要 3 至 7 个。'],
   [s.rhythm,'节奏位置：'+s.changes.length+' 格不同，至少 2 格。'+(s.changes.length?' 差异：'+s.changes.map(formatSlot).join('、')+'。':' 音高与音色的改变不计入起音位置。')],
   [s.shape,'开头走向：A '+movement[s.sourceMove]+'，B '+desc+'。目标是方向相反。'],
  ];
  $('proof').replaceChildren(...details.map(([ok,t])=>make('li',(ok?'达标：':'待改：')+t)));
  $('listen-note').textContent=s.pass?'完整试听：B 在中间改变，随后 A 按原音高、节奏、音色和音量回到舞台。这不评价音乐写得好不好。':'改一个条件后，可先试听 B，再完整演奏比较。';
 }
 stage();
}
for(const [id,kind] of [['a','sample'],['b','edit'],['full','full']])$(id).addEventListener('click',()=>listen(kind));
$('stop').addEventListener('click',()=>stop('已停止。'));
$('mute').addEventListener('change',()=>stop($('mute').checked?'已静音。':'已取消静音。'));
$('clear').addEventListener('click',()=>{drafts[study]=blank();checks[study]=null;stop('已清空 B 段。');render();});
$('coach').addEventListener('click',()=>{if(study){study=0;resetView();$('case').focus();}});
$('transfer').addEventListener('click',()=>{if(unlocked&&!study){study=1;resetView();$('case').focus();}});
$('next').addEventListener('click',()=>{if(study===1&&checks[1]?.pass){study=2;resetView();$('case').focus();}});
$('check').addEventListener('click',()=>{
 const s=checks[study]=grade(CASES[study],drafts[study]);if(s.pass&&!study)unlocked=true;render();$('result').focus({preventScroll:true});
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('已离开页面，播放停止。');});
window.addEventListener('pagehide',()=>stop());motion.addEventListener?.('change',stage);
resetView();
