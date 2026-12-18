import {CASES,GUIDE,noteName,change,realize,assess,audioPlan,compare} from './damper-pedal-rail-model.js';
import {damperAudio} from './damper-pedal-rail-audio.js';
import {mountRail} from './damper-pedal-rail-scene.js';
const $=id=>document.getElementById('dp-'+id);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const state=Object.fromEntries(Object.keys(CASES).map(id=>[id,{selected:0,tool:'pick',draft:[],saved:null}]));
const title={dry:'无踏板',draft:'当前踏板',a:'保留 A 案',example:'导练的一种踏法'};
let current='guide',running=null,version=0,raf=0,timer=0,playingTick=null;
const score=()=>CASES[current],s=()=>state[current],audio=damperAudio();
const stage=mountRail($('canvas'),projected);
if($('canvas').dataset.renderer==='unavailable'){$('canvas').hidden=true;$('fallback').hidden=false;}
const p=(text,tag='p')=>{const node=document.createElement(tag);node.textContent=text;return node;};
const pressed=(node,on)=>node.setAttribute('aria-pressed',String(on));
const option=(n,t)=>new Option(t,String(n));
function timeWindow(t,c){
 const index=Math.floor(Math.min(t,c.end-1)/12),start=12*index;
 return {start,end:Math.min(c.end,start+12)};
}
function showRail(){
 const c=score(),st=s(),take=running?.draft??st.draft,trace=realize(c,take),w=timeWindow(playingTick??st.selected,c);
 $('window').textContent='格 '+w.start+'–'+w.end+' · '+c.tempo+' BPM';
 stage.render({brief:c,...w,selected:st.selected,draft:take,trace,active:reduced.matches?null:playingTick});
}
function trackTable(){
 const c=score(),trace=realize(c,s().draft);
 const table=document.createElement('table'),caption=p('当前草稿 · 固定琴键与实际声音截止','caption');table.append(caption);
 const head=table.createTHead(),h=head.insertRow();
 for(const label of ['音符','按键格','手离键格','发声截止格','手离后']){const th=p(label,'th');th.scope='col';h.append(th);}
 const body=table.createTBody();
 for(const n of trace.events){
  const row=body.insertRow();row.dataset.note=n.id;
  for(const [i,value] of [noteName(n.midi),n.on,n.up,n.end,n.tail?'踏板续响':'未延留'].entries()){
   const x=row.insertCell();x.dataset.kind=['pitch','on','up','end','effect'][i];x.textContent=String(value);
  }
 }
 return table;
}
function render(resetChoices=false){
 const c=score(),st=s();
 $('title').textContent=c.title;$('coach').hidden=current!=='guide';$('example').hidden=current!=='guide';$('a').disabled=!st.saved;
 $('task').textContent=c.tempo+' BPM。琴键按下与放开已固定。除了规定的低音连接，换和声时不许有上一段不相容的音继续响；最后的留白不得带尾音。';
 const rules=p('','ul');
 for(const section of c.sections)rules.append(p('格 '+section.at+'：'+section.label,'li'));
 for(const g of c.goals){
  const n=c.notes.find(n=>n.id===g.id);rules.append(p('格 '+n.on+' 起的 '+noteName(n.midi)+'，手在格 '+n.up+' 放开，须至少响至格 '+g.target+'。','li'));
 }
 $('rules').replaceChildren(rules);
 for(const k of Object.keys(CASES))pressed($(k),current===k);
 for(const k of ['pick','down','up'])pressed($('tool-'+k),st.tool===k);
 const old=st.draft.find(n=>n.tick===st.selected);
 $('selection').textContent='格 '+st.selected+'（'+(st.selected/4)+' 拍）'+(old?(old.down?' · 下踏':' · 抬踏'):' · 无接点');
 const w=timeWindow(st.selected,c);
 $('prev').disabled=w.start===0;$('next').disabled=w.end>=c.end;
 if(resetChoices)$('tick').replaceChildren(...Array.from({length:c.end+1},(_,i)=>option(i,'格 '+i+' · '+i/4+' 拍')));
 $('tick').value=String(st.selected);
 $('marks').textContent=st.draft.length?st.draft.map(m=>'格 '+m.tick+' '+(m.down?'下踏':'抬踏')).join(' · '):'当前没有踏板接点。';
 $('ledger').replaceChildren(trackTable());
 showRail();
}
function stop(text=null){
 ++version;audio.stop();cancelAnimationFrame(raf);clearTimeout(timer);raf=timer=0;running=null;playingTick=null;
 delete document.body.dataset.playing;$('stop').setAttribute('aria-disabled','true');
 if(text)$('audio').textContent=text;
 showRail();
}
function invalidate(){
 delete $('result').dataset.passed;delete $('result').dataset.compared;$('feedback').replaceChildren();$('result').textContent='';
}
function locate(n){s().selected=n;render();}
function act(value){
 if(document.body.dataset.playing)stop('已停止旧方案的试听。');
 s().draft=change(score(),s().draft,s().selected,value);invalidate();render();
 $('result').textContent=value===null?'已清除此格踏板接点。':'已写格 '+s().selected+' '+(value?'下踏':'抬踏')+'。';
}
function projected(tick){
 locate(tick);if(s().tool!=='pick')act(s().tool==='down');
}
function select(id){
 if(id===current)return;
 stop('未播放。');current=id;invalidate();$('result').textContent='已换短句；琴键、换和声时点和速度不同。';render(true);
}
const feedback=text=>p(text,'li');
function checkNow(){
 const g=assess(score(),s().draft),out=$('result'),items=[];
 delete out.dataset.compared;out.dataset.passed=String(g.pass);
 out.textContent=g.pass?'此案通过：低音连接、换和声清理、句尾留白都成立。':'此案还不能通过；请核对连接、旧和声和留白。';
 for(const bad of g.contacts)items.push(feedback(bad.type==='unreleased'?'片段结束仍未抬踏。':'格 '+bad.tick+'：无效或重复的接点。'));
 for(const m of g.misses)items.push(feedback(noteName(m.midi)+' 在格 '+m.end+' 止音；需要支撑到格 '+m.tick+'。'));
 for(const n of g.residue)items.push(feedback(noteName(n.midi)+' 在格 '+n.tick+' 后还响到 '+n.end+'，跨进'+(n.silence?'应静默的留白。':'不相容的新和声。')));
 $('feedback').replaceChildren(...items);
}
function compareNow(){
 const st=s(),out=$('result');
 if(!st.saved){out.textContent='先保留一套 A 案。';delete out.dataset.compared;return;}
 const r=compare(score(),st.saved,st.draft);
 delete out.dataset.passed;out.dataset.compared=String(r.pass);$('feedback').replaceChildren();
 out.textContent=r.pass?'两套都通过，且 '+r.different+' 个音的截止实际不同。按键时间和音高一样，可直接 A/B 试听。':
  !r.a||!r.b?'两套都须各自通过；干声或多踩而混响的方案不算。':'两个方案的实音截止没有变化；换一种仍满足和声的方案。';
}
async function listen(mode){
 stop();
 const st=s(),c=score(),key=version,d=mode==='a'?st.saved:mode==='dry'?[]:mode==='example'?GUIDE:st.draft;
 if(!d)return;
 const plan=audioPlan(c,d);
 document.body.dataset.playing='true';$('stop').setAttribute('aria-disabled','false');$('audio').textContent='正在启用音频时钟…';
 try{
  const begin=await audio.play(plan);if(!begin||key!==version)return;
  running={draft:d};$('audio').textContent='正在播放：'+title[mode]+'（原创合成示意）。';
  const frame=()=>{
   if(key!==version)return;
   const elapsed=audio.now()-begin.start;
   if(elapsed>=plan.duration){stop('已播放至末尾：'+title[mode]+'。');return;}
   const nowTick=Math.max(0,Math.min(c.end,Math.floor(elapsed/plan.unit)));
   if(nowTick!==playingTick){playingTick=nowTick;showRail();}
   if(reduced.matches)timer=setTimeout(frame,Math.min(260,Math.max(45,plan.unit*1000)));
   else raf=requestAnimationFrame(frame);
  };
  frame();
 }catch{if(key===version)stop('声音不可用；仍可核对下面的发声截止表。');}
}
for(const key of Object.keys(CASES))$(key).addEventListener('click',()=>select(key));
for(const key of Object.keys(title))$(key).addEventListener('click',()=>listen(key));
for(const k of ['pick','down','up'])$('tool-'+k).addEventListener('click',()=>{s().tool=k;render();});
$('tick').addEventListener('change',e=>locate(Number(e.target.value)));
$('prev').addEventListener('click',()=>locate(Math.max(0,timeWindow(s().selected,score()).start-12)));
$('next').addEventListener('click',()=>locate(Math.min(score().end,timeWindow(s().selected,score()).start+12)));
$('down').addEventListener('click',()=>act(true));$('up').addEventListener('click',()=>act(false));$('remove').addEventListener('click',()=>act(null));
$('check').addEventListener('click',checkNow);$('compare').addEventListener('click',compareNow);
$('save').addEventListener('click',()=>{s().saved=s().draft.map(x=>({...x}));invalidate();$('result').textContent='A 案已保留；接下来的编辑不会覆盖它。';render();});
$('reset').addEventListener('click',()=>{stop('未播放。');s().draft=[];invalidate();render();$('result').textContent='已清空踏板接点，原琴键谱不变。';});
$('stop').addEventListener('click',()=>{if(document.body.dataset.playing)stop('已停止；琴键与踏板稿不变。');});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!e.defaultPrevented&&!e.altKey&&!e.metaKey&&!e.ctrlKey&&!e.isComposing&&document.body.dataset.playing&&!e.target.closest?.('input,select,textarea,[contenteditable]:not([contenteditable="false"]),dialog[open]')){
  e.preventDefault();stop('已停止；琴键与踏板稿不变。');
 }
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&document.body.dataset.playing)stop('已切离页面，试听停止。');});
window.addEventListener('pagehide',()=>stop());
reduced.addEventListener?.('change',showRail);
render(true);
