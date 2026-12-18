import {CASES,blank,pool,note,label,grade,take,length} from './suspension-workshop-model.js';
import {mountBridge} from './suspension-workshop-scene.js';
const $=id=>document.getElementById('su-'+id),make=(t,s)=>{const e=document.createElement(t);if(s!=null)e.textContent=s;return e;};
const drafts=CASES.map(blank);
let index=0,complete=false,unlocked=false,audio,master,token=0,runTimer,nodes=[];
const current=()=>CASES[index],draft=()=>drafts[index];
const room=mountBridge($('canvas'),$('fallback'),(slot,row)=>{
 if(slot==='tie'){setTie(!draft().tie);return;}
 const pitch=pool(current())[row];
 setNote(slot,draft().notes[slot]===pitch?null:pitch);
});
const selects=[],labels=[];
for(let i=0;i<3;i++){
 const l=make('label'),s=make('span'),b=make('select');b.id='su-note-'+i;
 b.addEventListener('change',()=>setNote(i,b.value===''?null:Number(b.value)));
 l.append(s,b);$('edit').append(l);selects.push(b);labels.push(s);
}
function clearReview(){complete=false;$('feedback').hidden=true;}
function setNote(i,v){draft().notes[i]=v;stop('听新版草稿时，将使用当前音高。');clearReview();paint();}
function setTie(v){draft().tie=v;stop();clearReview();paint();}
function paint(){
 const c=current(),s=draft(),[p,d]=s.notes,match=p!==null&&p===d;
 selects.forEach((b,i)=>{b.value=s.notes[i]??'';b.parentElement.classList.toggle('su-set',s.notes[i]!==null);});
 $('tie').checked=s.tie;$('tied').disabled=$('attack').disabled=!match;
 $('transfer').disabled=!unlocked;$('next').hidden=!(complete&&index===1);
 $('status').textContent=s.tie?(match?'延音线相连；强拍上同音持续，不另起音。':'延音线已选，但两端必须是同一个明确音高。试听会分别起音。'):'未加延音线；强拍上有音时，会重新起音。';
 room.paint(c,s);
}
function reset(i){
 index=i;stop('听定旋律，再写上声部。');clearReview();
 const c=current(),s=draft(),p=pool(c);
 $('title').textContent=(i?'独立写作 '+i+'/'+(CASES.length-1):'引导写作')+' · '+c.name+'（'+c.key+' 大调，'+c.beats+'/'+c.unit+'，每拍 '+c.bpm+'）';
 $('cantus').textContent='定旋律（固定低声部）：第 1 小节 '+note(c,c.bass[0])+' → 第 2 小节 '+note(c,c.bass[1])+'。';
 $('task').textContent=i?'定旋律、调和拍号已经更换。不要照抄音名；重新找准备音、强拍音程和解决音。':'比较准备处和次小节首拍：即使上方的音不变，低音一换，音程就会改变。写一种合法的延留，再听「延音／重奏」。';
 $('rules').open=!i;$('guide').setAttribute('aria-pressed',String(!i));$('transfer').setAttribute('aria-pressed',String(Boolean(i)));
 ['准备 · 第 1 小节第 '+(c.prepare+1)+' 拍','延留 · 第 2 小节第 1 拍','解决 · 第 2 小节第 '+(c.resolve+1)+' 拍'].forEach((t,k)=>labels[k].textContent=t);
 selects.forEach((b,k)=>{
  b.replaceChildren(new Option('选择音高',''),...p.map(m=>new Option(note(c,m),String(m))));
  b.value=s.notes[k]??'';
 });
 paint();
}
try{$('mute').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* no storage */}
function stop(msg){
 token++;clearTimeout(runTimer);
 for(const {o,g} of nodes){try{o.stop(audio.currentTime);o.disconnect();g.disconnect();}catch{/* ended */}}
 nodes=[];$('stop').disabled=true;if(msg)$('audio').textContent=msg;
}
async function listen(mode){
 stop();
 if($('mute').checked){$('audio').textContent='已静音。';return;}
 const stamp=token;
 try{
  if(!audio||audio.state==='closed'){
   const A=window.AudioContext||window.webkitAudioContext;
   audio=new A();master=audio.createGain();master.gain.value=.76;master.connect(audio.destination);
  }
  if(audio.state!=='running')await audio.resume();
  if(stamp!==token)return;
  const c=current(),beat=60/c.bpm,t0=audio.currentTime+.08;
  for(const n of take(c,draft(),mode)){
   const t=t0+n.beat*beat,end=t0+n.until*beat,o=audio.createOscillator(),g=audio.createGain();
   const v=n.voice==='bass'?.123:.158;
   o.frequency.value=n.hz;o.type=n.type;
   g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(v,t+.014);
   g.gain.setValueAtTime(v*.81,end-.032);g.gain.exponentialRampToValueAtTime(.0001,end);
   o.connect(g);g.connect(master);nodes.push({o,g});o.start(t);o.stop(end);
  }
  $('audio').textContent={bass:'只听低声部：第一小节和第二小节各一个固定音。',draft:'按你写的音高与延音线试听。',tied:'对照：上声部持续，第二小节第一拍只有低音重新起奏。',attack:'对照：上声部改为重奏；其他音高、起点和速度不变。'}[mode];
  $('stop').disabled=false;runTimer=setTimeout(()=>{if(stamp===token)stop('试听结束。');},(length(c)*beat+.12)*1000);
 }catch{if(stamp===token)stop('浏览器无法播放，仍可阅读谱位并核对练习。');}
}
for(const k of ['bass','draft','tied','attack'])$(k).addEventListener('click',()=>listen(k));
$('stop').addEventListener('click',()=>stop('已停止。'));
$('mute').addEventListener('change',()=>stop($('mute').checked?'已静音。':'已取消静音。'));
$('tie').addEventListener('change',()=>setTie($('tie').checked));
$('guide').addEventListener('click',()=>{if(index){reset(0);$('title').focus();}});
$('transfer').addEventListener('click',()=>{if(!index&&unlocked){reset(1);$('title').focus();}});
$('next').addEventListener('click',()=>{if(index===1&&complete){reset(2);$('title').focus();}});
$('clear').addEventListener('click',()=>{drafts[index]=blank();stop('草稿已清空。');clearReview();paint();});
$('grade').addEventListener('click',()=>{
 const c=current(),j=grade(c,draft()),[a,b,d]=j.intervals;
 complete=j.pass;if(!index&&j.pass)unlocked=true;
 $('result').textContent=j.pass?'找到 '+j.kind+' 延留：保持同一音，再向下级进':'继续检查延留的四个条件';
 const desc=[
  [j.prep,'准备：与原低音构成 '+label(a)+'，须为本练习允许的协和单音程。'],
  [j.linked,'过线：同一音高加延音线；两次同音起奏不合要求。'],
  [j.accent,'强拍：现为 '+label(b)+'；本题只收上方纯四度或大小七度。'],
  [j.end,'解决：现为 '+label(d)+'；从强拍下行一个本调相邻音，到相应的三度或六度。'],
 ];
 $('proof').replaceChildren(...desc.map(([v,t])=>make('li',(v?'达标：':'待改：')+t)));
 $('feedback').hidden=false;paint();$('result').focus({preventScroll:true});
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('已离开页面，试听停止。');});
window.addEventListener('pagehide',()=>stop());
reset(0);
