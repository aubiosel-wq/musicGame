import {CASES,VOICES,OBS,CONTROLS,location,pitchName,pair,grade,playPlan,GAP} from './interpretation-pleading-room-model.js';
import {audition} from './interpretation-pleading-room-audio.js';
import {mountDesk} from './interpretation-pleading-room-scene.js';
const $=id=>document.getElementById('ir-'+id);
const states=Object.fromEntries(Object.entries(CASES).map(([id,c])=>[id,{selected:c.notes[0].id,control:'raw',priority:'',preferred:'',observation:'',support:null,counter:null,notes:''}]));
let current='guide',playing=false,epoch=0,timer=0,trigger=null;
const c=()=>CASES[current],s=()=>states[current],audio=audition(),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const stage=mountDesk($('canvas'),(type,id)=>type==='note'?select(id):route(id));
if($('canvas').dataset.renderer==='unavailable'){$('canvas').hidden=true;$('fallback').hidden=false;}
const e=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
const pressed=(node,active)=>node.setAttribute('aria-pressed',String(active));
const nms=t=>Math.round(t*1000)+' ms';
const note=id=>c().notes.find(row=>row.id===id);
const display=(brief,n)=>VOICES[n.voice]+' · 格 '+n.on+' · '+location(brief,n.on)+' · '+pitchName(n.pitch);
const width=()=>c().beats*2;
const bar=()=>Math.floor(note(s().selected).on/width());
const localValues=(take,x)=>take+' · 实际起音 '+nms(x.event.on*c().step)+'，收音 '+nms(x[take.toLowerCase()].end*c().step)+'，线性增益 '+x[take.toLowerCase()].gain.toFixed(3)+'。';
function renderScene(){
 const st=s();
 stage.render({brief:c(),start:bar()*width(),selected:st.selected,support:st.support?.event,counter:st.counter?.event,
   control:st.control,playing:playing&&!reduced.matches});
}
function refreshNumbers(){
 const st=s(),x=pair(c(),st.selected,st.control);
 $('values').replaceChildren(e('li',localValues('A',x)),e('li',localValues('B',x)));
}
function renderSlot(){
 const st=s(),row=note(st.selected);
 $('slot').value=st.selected;$('selected').textContent=display(c(),row);
 $('bar').textContent='第 '+(bar()+1)+' / 2 小节';
 $('prev').disabled=bar()===0;$('next').disabled=bar()===1;
 refreshNumbers();renderScene();
}
function pins(){
 for(const k of ['support','counter']){
  const saved=s()[k];
  $(k).textContent=saved?display(c(),note(saved.event))+' · '+OBS[saved.observation]:'尚未放入证物。';
 }
 renderScene();
}
function controls(){
 for(const k of Object.keys(CONTROLS))pressed($(k),s().control===k);
 $('route').textContent={
  raw:'两版保留作者为本练习设置的实际收音和增益。',
  gate:'B 只复制 A 的收音时刻；B 的声部增益、两版起音与音高不变。',
  level:'B 只复制 A 的声部增益；B 的收音时刻、两版起音与音高不变。',
 }[s().control];
 refreshNumbers();renderScene();
}
function clear(text=''){
 const r=$('result');delete r.dataset.pass;delete r.dataset.controlled;r.textContent=text;$('errors').replaceChildren();
}
function render(){
 const brief=c(),s0=s();
 $('case').textContent=brief.title;$('meter').textContent=brief.beats+'/4 · '+brief.bpm+' BPM · 两个合成声部';
 $('hint').hidden=current!=='guide';
 for(const k of Object.keys(CASES))pressed($(k),current===k);
 $('score').replaceChildren(...brief.notes.map(x=>e('li',display(brief,x)+' · 书面 '+x.written+' 格')));
 $('slot').replaceChildren(...brief.notes.map(n=>new Option(display(brief,n),n.id)));
 for(const k of ['priority','preferred','observation','notes'])$(k).value=s0[k];
 pins();controls();renderSlot();
}
for(const [id,label] of Object.entries(OBS))$('observation').append(new Option(label,id));
function select(id){
 if(!note(id))return;
 s().selected=id;renderSlot();
}
function gotoBar(b){
 const min=b*width(),max=min+width();
 const next=c().notes.find(x=>x.on>=min&&x.on<max);
 if(next)select(next.id);
}
function route(key){
 if(!CONTROLS[key]||s().control===key)return;
 if(playing)stop('监听已停止。请重新播放新的对照。');
 s().control=key;clear();controls();
}
function stop(text=null,focus=false){
 ++epoch;audio.stop();clearTimeout(timer);timer=0;playing=false;
 const origin=trigger,shouldRestore=focus&&document.activeElement===$('stop');
 $('transport').hidden=true;trigger=null;
 if(shouldRestore&&origin?.isConnected)origin.focus({preventScroll:true});
 if(text)$('audio').textContent=text;
 renderScene();
}
function pin(key){
 const st=s();if(!OBS[st.observation]){clear('先在当前谱位选择一条原始 A/B 观察。');return;}
 st[key]={event:st.selected,observation:st.observation};
 // A pinned fact belongs to the score position it was selected for, not to subsequent cursor movement.
 pins();clear(key==='support'?'已放入一条支持。':'已放入一条对照。');
}
function submit(){
 const st=s(),r=grade(c(),st);clear();
 $('result').dataset.pass=String(r.pass);$('result').dataset.controlled=String(r.controlled);
 if(r.pass){
  $('result').textContent='这项读法的证物成立。原始对照中两条观察都存在；当前处理只消去支持线索，保留对方线索。这个结论不等于排定 A/B 的好坏。';
  return;
 }
 $('result').textContent='论证证物还没对齐。下面检查的是可观察的事实及其用途，不是你的喜好。';
 const items=[];
 if(!r.validPreference)items.push('选择一个关注重点和用来说明它的版本。');
 const messages={missing:'还未在一个具体起音格写入观察。',fact:'该声部与位置的原始 A/B 没有出现你标的方向或变化。',relevance:'这条观察确实存在，但不是这张证物该支持的那一边或该观察的属性。',same:'不能把同一事件同时当独立证物。'};
 for(const [key,title] of [['support','支持'],['counter','对照']])if(!r[key].pass)items.push(title+'：'+messages[r[key].reason]);
 if(r.support.pass&&r.counter.pass&&!r.controlled)items.push('当前路由还没有只消去支持线索并保留对照线索。');
 $('errors').replaceChildren(...items.map(x=>e('li',x)));
}
async function listen(order,local=false){
 const startedBy=document.activeElement,plan=playPlan(c(),order,s().control,local?s().selected:null),label=order.map(t=>t.toUpperCase()).join(' → ')+' · '+CONTROLS[s().control];
 stop();const token=epoch;trigger=startedBy;playing=true;
 $('transport').hidden=false;$('audio').textContent='正在启用音频…';renderScene();
 try{
  const zero=await audio.play(plan);if(zero===null||epoch!==token)return;
  $('audio').textContent='正在播放 '+label+'。';
  let last=-1;
  const update=()=>{
   if(epoch!==token)return;
   const elapsed=audio.now()-zero;
   if(elapsed>=plan.duration){stop('已播放：'+label+'。',true);return;}
   if(order.length===2&&elapsed>=0){
    const phase=elapsed<plan.span?0:elapsed<plan.span+GAP?1:2;
    if(phase!==last){last=phase;$('audio').textContent='A → B · '+CONTROLS[s().control]+' · '+['当前 A','对照间隔','当前 B'][phase]+'。';}
   }
   timer=setTimeout(update,Math.min(140,Math.max(35,(plan.duration-elapsed)*1000)));
  };
  update();
 }catch{if(epoch===token)stop('声音不可用。可用等价数字证据继续，这不记为听辨。',true);}
}
for(const id of Object.keys(CASES))$(id).addEventListener('click',()=>{
 if(id===current)return;
 stop('换案后未播放。');current=id;$('written').open=false;clear();render();
});
for(const k of Object.keys(CONTROLS))$(k).addEventListener('click',()=>route(k));
$('slot').addEventListener('change',ev=>select(ev.target.value));
$('prev').addEventListener('click',()=>gotoBar(0));$('next').addEventListener('click',()=>gotoBar(1));
for(const k of ['priority','preferred','observation'])$(k).addEventListener('change',ev=>{s()[k]=ev.target.value;if(k!=='observation')clear();});
$('notes').addEventListener('input',ev=>{s().notes=ev.target.value;});
$('pin-support').addEventListener('click',()=>pin('support'));$('pin-counter').addEventListener('click',()=>pin('counter'));
$('submit').addEventListener('click',submit);$('reset').addEventListener('click',()=>{s().support=s().counter=null;pins();clear('已清除两枚钉子。');});
$('play-a').addEventListener('click',()=>listen(['a']));$('play-b').addEventListener('click',()=>listen(['b']));
$('ab').addEventListener('click',()=>listen(['a','b']));$('local').addEventListener('click',()=>listen(['a','b'],true));
$('stop').addEventListener('click',()=>stop('已停止。谱与证物不变。',true));
document.addEventListener('keydown',ev=>{
 if(playing&&ev.key==='Escape'&&!ev.defaultPrevented&&!ev.altKey&&!ev.ctrlKey&&!ev.metaKey&&!ev.isComposing&&!ev.target.closest?.('input,select,textarea,[contenteditable]:not([contenteditable="false"]),dialog[open]')){
  ev.preventDefault();stop('已停止。谱与证物不变。',true);
 }
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)stop('已切离页面，监听停止。');});
window.addEventListener('pagehide',()=>stop());
reduced.addEventListener?.('change',renderScene);
render();
