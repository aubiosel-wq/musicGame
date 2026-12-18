import {SCENES,FRAME,FIELDS,MARKS,GUIDE_BLOCKING,blank,complete,at,heard,judge,take,compare} from './duet-blocking-studio-model.js';
import {duetTransport} from './duet-blocking-studio-audio.js';
import {mountDuet} from './duet-blocking-studio-scene.js';
const $=id=>document.getElementById('db-'+id);
const states=Object.fromEntries(Object.keys(SCENES).map(id=>[id,{plan:blank(),saved:null,field:'opening',time:0}]));
const modeLabel={neutral:'不带走位的固定旋律',live:'当前走位',a:'保留的 A 案','guide-a':'导练 A 案'};
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let id='guide',playState=null,version=0,raf=0,frameKey='';
const config=()=>SCENES[id],s=()=>states[id];
const sound=duetTransport(),stage=mountDuet($('canvas'),place);
if($('canvas').dataset.renderer==='unavailable'){$('canvas').hidden=true;$('fallback').hidden=false;}
const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
const button=(id,text,callback)=>{const b=el('button',text);b.type='button';b.dataset.key=id;b.addEventListener('click',callback);return b;};
const fields=Object.fromEntries(FIELDS.map(key=>{
 const node=button(key,FRAME[key],()=>choose(key));$('marks').append(node);return [key,node];
}));
const cells=Object.fromEntries(Object.keys(MARKS).map(key=>{
 const node=button(key,key,()=>place(key));$('floor').append(node);return [key,node];
}));
const t=x=>x.toFixed(2);
const noteName=p=>['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][p%12]+(Math.floor(p/12)-1);
const pressed=(node,on)=>node.setAttribute('aria-pressed',String(on));
function sceneTime(time,force=false){
 const c=config(),st=s(),d=playState?.plan??st.plan,neutral=playState?.mode==='neutral';
 const actual=c.script.find(x=>time>=x[0]&&time<x[1]);
 const displayed=(actual?actual[2]:time>=c.end?'片段结束。':'此处无对白字幕。');
 if($('captions').textContent!==displayed)$('captions').textContent=displayed;
 $('position').textContent=t(time)+' 拍 · '+(c.id==='guide'?'中央检视席':'右侧检视席');
 if(!playState)$('scrub').value=String(time);
 else $('scrub').value=String(reduced.matches?Math.floor(time):time);
 const key=id+':'+(playState?.mode??'manual')+':'+Math.floor(time*1.5)+':'+displayed+':'+st.field;
 if(force||!playState||!reduced.matches||key!==frameKey){
  frameKey=key;stage.render({scene:c,plan:d,time,field:st.field,drawRoles:!neutral,rays:!neutral});
 }
}
function render(){
 const c=config(),st=s(),plan=st.plan;
 $('case').textContent=c.label;$('hint').hidden=id!=='guide';$('guide-a').hidden=id!=='guide';$('a').disabled=!complete(c,st.saved);
 $('rules').textContent=c.tempo+' BPM。'+c.names[c.lead]+'先说唱，'+c.names[c.reply]+'从'+(c.id==='guide'?'左':'右')+'翼进入。先声文本保护 '+t(c.protected[0])+'–'+t(c.protected[1])+
   ' 拍；应答的首音 '+t(c.response)+' 拍，两人转向尾声位置的窗口为 '+t(c.transit[0])+'–'+t(c.transit[1])+' 拍。';
 $('script').replaceChildren(...c.script.map(([a,b,text])=>el('li',t(a)+'–'+t(b)+' 拍 · '+text)));
 const notes=el('ul','');notes.append(...c.score.map(n=>el('li',t(n.at)+' 拍 · '+c.names[n.role]+' · '+noteName(n.pitch)+' · 持续 '+t(n.length)+' 拍')));
 $('score').replaceChildren(notes);
 for(const key of Object.keys(SCENES))pressed($(key),id===key);
 for(const [key,btn] of Object.entries(fields)){
  const role=key==='opening'||key==='leadClose'?c.lead:c.reply;
  btn.textContent=FRAME[key].split(' · ')[0]+' · '+c.names[role]+(plan[key]?' · '+plan[key]:'');
  pressed(btn,key===st.field);
 }
 for(const [key,b] of Object.entries(cells))pressed(b,plan[st.field]===key);
 const options=[new Option('未选择',''),...c.entries.map((x,i)=>new Option(t(x)+' 拍出发；'+t(x+c.entrySpan)+' 拍到位',String(i)))];
 $('entry').replaceChildren(...options);$('entry').value=plan.entry===null?'':String(plan.entry);
 $('operation').textContent='正在放置：'+FRAME[st.field];$('scrub').max=String(c.end);
 sceneTime(playState?.time??st.time,true);
}
function stop(msg=null){
 ++version;sound.stop();cancelAnimationFrame(raf);raf=0;playState=null;
 $('stop').setAttribute('aria-disabled','true');delete document.body.dataset.playing;
 if(msg)$('audio').textContent=msg;sceneTime(s().time,true);
}
function clearGrade(){
 delete $('result').dataset.passed;delete $('result').dataset.compared;$('feedback').replaceChildren();
}
function choose(field){
 s().field=field;
 if(!playState){
  const c=config(),entry=s().plan.entry;
  s().time=field==='opening'?c.protected[0]:field==='reply'?Math.max(c.response,c.entries[entry??1]+c.entrySpan):c.transit[1]+.16;
 }
 render();
}
function place(mark){
 if(!Object.hasOwn(MARKS,mark))return;
 if(document.body.dataset.playing)stop('已停止旧方案播放。');
 s().plan={...s().plan,[s().field]:mark};clearGrade();render();
 $('result').textContent='已放置 '+FRAME[s().field]+'：'+mark+'。';
}
function switchCase(k){
 if(k===id)return;stop('未播放。');id=k;clearGrade();$('result').textContent='已换场；文本、翼侧、景片和检视席不同。';render();
}
const issueLabels={
 entry:'来者在应答首音时仍未到位。',
 'flat-path':'移动直线穿过了固定景片。',
 travel:'在分配的时间内移动超出模型距离预算。',
 separation:'两条移动轨迹的最小间距不够，不能以起止点不重合代替全程安全。',
 partners:'两人的对看线被景片切断，或尾声站得过近。',
 level:'从指定检视席算出的代理增益低于本练习阈值。',
 view:'该拍的角色视线被景片或另一角色挡住。',
 protected:'保护台词窗口内出现遮挡；不能用尾声音量抵消。',
};
function checkNow(){
 const c=config(),result=judge(c,s().plan),p=$('result');
 clearGrade();p.dataset.passed=String(result.pass);
 p.textContent=result.pass?'当前案通过。固定乐谱不变，移动、台词窗、检视席和对看均合约束。':
  result.complete?'当前案尚未通过。以下是这个模型查到的冲突。':'还需四个点位和一个翼侧起步时点。';
 for(const item of result.issues){
  const li=el('li',t(item.at)+' 拍'+(item.role?' · '+c.names[item.role]:'')+'：'+issueLabels[item.id]);li.dataset.issue=item.id;$('feedback').append(li);
 }
}
function checkBoth(){
 const c=config(),st=s(),proof=compare(c,st.saved,st.plan);
 $('result').dataset.compared=String(proof.pass);delete $('result').dataset.passed;$('feedback').replaceChildren();
 $('result').textContent=proof.pass?'A/B 双案通过。至少一个固定音的代理增益发生变化，试比较同一拍的声音；谱面没有移音或换时。':
  !st.saved?'先保留一份 A 案。':!proof.priorValid||!proof.currentValid?'A 和当前案都要各自通过，才能形成两种可比较的走位。':
  '两案各自通过，但相对增益变化不足。换一个不遮挡文本的点位再比较。';
 if(proof.pass){
  const n=c.score[proof.index];
  $('feedback').append(el('li',t(n.at)+' 拍 · '+c.names[n.role]+'：实音、起音、时值相同；代理增益差 '+proof.change.toFixed(2)+'（相对单位，不是分贝）。'));
 }
}
async function audition(mode){
 stop();const c=config(),st=s(),ticket=version,d=mode==='a'?st.saved:mode==='guide-a'?GUIDE_BLOCKING:st.plan;
 if(mode!=='neutral'&&!complete(c,d)){$('audio').textContent='先填齐四个点位与起步时点，再试听此方案。';return;}
 const p=take(c,d,{neutral:mode==='neutral'});document.body.dataset.playing='true';$('stop').setAttribute('aria-disabled','false');
 $('audio').textContent='正在启用音频时钟…';
 try{
  const begin=await sound.play(p);if(ticket!==version||!begin)return;
  playState={mode,plan:d,time:0};$('audio').textContent='正在播放：'+modeLabel[mode]+'（字幕是原词，声音不是唱词）。';
  function spin(){
   if(ticket!==version)return;
   const elapsed=sound.now()-begin.start;
   if(elapsed>=p.duration){stop('已播放至末尾：'+modeLabel[mode]+'。');return;}
   playState.time=Math.max(0,elapsed/p.step);sceneTime(playState.time);raf=requestAnimationFrame(spin);
  }
  sceneTime(0,true);spin();
 }catch{if(ticket===version)stop('音频不可用。可用拍次预览、字幕和走位规则继续核对。');}
}
for(const key of Object.keys(SCENES))$(key).addEventListener('click',()=>switchCase(key));
for(const key of Object.keys(modeLabel))$(key).addEventListener('click',()=>audition(key));
$('scrub').addEventListener('input',event=>{const beat=Number(event.target.value);if(document.body.dataset.playing)stop('切回手动拍次，已停止播放。');s().time=beat;sceneTime(s().time,true);});
$('entry').addEventListener('change',event=>{
 if(document.body.dataset.playing)stop('已停止旧方案播放。');
 s().plan={...s().plan,entry:event.target.value===''?null:Number(event.target.value)};clearGrade();$('result').textContent='已设置翼侧起步。';render();
});
$('submit').addEventListener('click',checkNow);
$('save').addEventListener('click',()=>{
 const st=s();
 if(!complete(config(),st.plan)){$('result').textContent='先填齐四个点位与起步时点，再保留 A 案。';return;}
 st.saved={...st.plan};clearGrade();$('result').textContent='此方案已保留为 A 案；之后的改动不会覆盖它。';render();
});
$('compare').addEventListener('click',checkBoth);
$('clear').addEventListener('click',()=>{stop('未播放。');s().plan=blank();s().time=0;clearGrade();$('result').textContent='当前方案已清空；保留的 A 案不变。';render();});
$('stop').addEventListener('click',()=>{if(document.body.dataset.playing)stop('已停止；方案不变。');});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!e.defaultPrevented&&!e.isComposing&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&document.body.dataset.playing&&!e.target.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"]),dialog[open]')){
  e.preventDefault();stop('已停止；方案不变。');
 }
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&document.body.dataset.playing)stop('已切离页面，播放停止。');});
window.addEventListener('pagehide',()=>stop());
reduced.addEventListener?.('change',()=>sceneTime(playState?.time??s().time,true));
render();
