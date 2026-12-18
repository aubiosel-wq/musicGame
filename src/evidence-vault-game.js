import {DOSSIERS,ROLES,CHECKS,gradeDossier,normalizeCursor,archiveAudio} from './evidence-vault-model.js';
import {mountVault} from './evidence-vault-scene.js';
const $=id=>document.getElementById('ev-'+id);
const modes=[...document.querySelectorAll('[data-packet]')];
const fields=['audio','detail','support','role','limit'];
const make=(tag,text,attrs={})=>{const e=document.createElement(tag);if(text!==null)e.textContent=text;for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;};
const empty=()=>({audio:'',detail:'',support:'',role:'',limit:'',mark:null,markSource:null,reflection:''});
const shelf={harbor:empty(),glass:empty()};
const sourcePoints=new Map(), buffers=new Map();
let packet=DOSSIERS.harbor,draft=shelf.harbor,active=null,unlocked=false,cursor=0,scene;
let context=null,playing=null,frame=0,generation=0;
const original=()=>packet.candidates.find(s=>s.id===active);
const typeLabel=(card)=>card.type==='audio'?'模拟录音':'模拟文献';
const timeLabel=(n)=>n.toFixed(2)+' 秒';
function mount(){
 scene=mountVault($('canvas'),openCard);$('canvas').hidden=!scene.available;$('fallback').hidden=scene.available;
}
function choose(el,items,format){
 el.replaceChildren(make('option','请选择…',{value:''}),...items.map((c,i)=>make('option',format(c,i),{value:c.id})));
}
function clearResult(){$('result').hidden=true;}
function renderFields(){
 for(const key of fields)$(key).value=draft[key]??'';
 $('reflection').value=draft.reflection;
 const mark=draft.mark;
 if(!Number.isFinite(mark))$('marked').textContent='尚无录音时间标记。可在展件播放器上标记。';
 else {
  const src=packet.candidates.find(c=>c.id===draft.markSource);
  $('marked').textContent='已记 '+(src?.title??'另一录音')+' / '+timeLabel(mark)+(draft.markSource!==draft.audio?'（与当前引用录音不一致）':'。');
 }
}
function cursorLine(at){
 cursor=normalizeCursor(at,packet.duration);$('cursor').value=cursor;
 $('cursor').setAttribute('aria-valuetext',timeLabel(cursor));$('time').textContent=timeLabel(cursor);
}
function playingLabel(){
 $('start').setAttribute('aria-pressed',String(Boolean(playing)));$('start').textContent=playing?'暂停试听':'从此处播放';
}
function stopAudio(remember=true){
 generation++;cancelAnimationFrame(frame);
 if(playing&&context){
  const old=playing,t=context.currentTime;
  playing=null;
  if(remember)cursorLine(old.offset+Math.max(0,t-old.start));
  old.gain.gain.cancelScheduledValues(t);old.gain.gain.setTargetAtTime(0,t,.012);
  try{old.node.stop(t+.075);}catch{}
  if(remember&&active)sourcePoints.set(active,cursor);
 }
 playingLabel();
}
async function play(){
 if(playing){stopAudio();$('object-status').textContent='试听已暂停，可拖动时间滑块或记下证据。';return;}
 const item=original();
 if(!item||item.type!=='audio')return;
 const token=++generation;
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)throw new Error('no audio');
  context??=new Audio({latencyHint:'interactive'});
  if(context.state!=='running')await context.resume();
  if(token!==generation||active!==item.id||document.hidden)return;
  if(context.state!=='running')throw new Error('suspended');
  const key=item.id+':'+context.sampleRate;
  if(!buffers.has(key)){
   const samples=archiveAudio(packet,item.id,context.sampleRate);
   if(!samples)throw new Error('unsupported simulated material');
   const buffer=context.createBuffer(1,samples.length,context.sampleRate);buffer.copyToChannel(samples,0);buffers.set(key,buffer);
  }
  if(cursor>=packet.duration-.01)cursorLine(0);
  const node=context.createBufferSource(),gain=context.createGain(),start=context.currentTime+.055,offset=cursor;
  node.buffer=buffers.get(key);gain.gain.value=.37;node.connect(gain).connect(context.destination);node.start(start,offset);
  node.addEventListener('ended',()=>{node.disconnect();gain.disconnect();},{once:true});
  playing={node,gain,start,offset};playingLabel();$('object-status').textContent='正在播放本地合成的档案音频。用「记下可听位置」保存时间。';
  const tick=()=>{
   if(generation!==token||!playing)return;
   const at=offset+Math.max(0,context.currentTime-start);
   if(at>=packet.duration){
    stopAudio(false);cursorLine(packet.duration);sourcePoints.set(item.id,cursor);
    $('object-status').textContent='试听结束。可拖回你听到变化的位置，再记下时间。';return;
   }
   cursorLine(at);frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);
 }catch{if(token===generation){stopAudio();$('object-status').textContent='未能播放声音。仍可打开「无声分析」核对起音与音尾。';}}
}
function openCard(id){
 const card=packet.candidates.find(c=>c.id===id);if(!card)return;
 stopAudio();
 active=id;
 for(const btn of $('cards').children)btn.setAttribute('aria-pressed',String(btn.dataset.card===active));
 $('object-kind').textContent=typeLabel(card)+' / '+card.date;
 $('object-title').textContent=card.title;
 $('object-origin').textContent='来源：'+card.origin;
 $('object-text').textContent=card.excerpt;
 $('play').hidden=card.type!=='audio';$('cite-text').hidden=card.type!=='text';
 $('cursor').max=packet.duration;
 cursorLine(sourcePoints.get(id)??0);
 $('transcript').open=false;
 const audio=packet.music[id];
 $('transcript-list').replaceChildren(...(audio?audio.starts.map((at,i)=>make('li',timeLabel(at)+' → '+timeLabel(at+audio.span[i]))):[]));
 $('object-status').textContent=card.type==='audio'?'此录音为游戏合成。播放可在任意位置暂停、续听或记下时间。':'阅读时间、作者和原用途，再判断是否能作为你的旁证。';
 scene?.render({packet,active});
}
function mark(){
 const card=original();if(card?.type!=='audio')return;
 if(playing&&context)cursorLine(playing.offset+Math.max(0,context.currentTime-playing.start));
 draft.mark=cursor;draft.markSource=card.id;draft.audio=card.id;
 clearResult();renderFields();
 $('object-status').textContent='已把 '+timeLabel(cursor)+'、'+card.title+' 写到证据链中。';
}
function buildCards(){
 $('cards').replaceChildren(...packet.candidates.map((card,i)=>{
  const button=make('button',null,{type:'button','data-card':card.id,'aria-pressed':'false'});
  button.append(make('b',String(i+1).padStart(2,'0')+' '+card.title),make('span',card.date+' · '+typeLabel(card)));
  button.addEventListener('click',()=>openCard(card.id));return button;
 }));
}
function movePacket(id){
 if(!DOSSIERS[id]||id==='glass'&&!unlocked)return;
 stopAudio();packet=DOSSIERS[id];draft=shelf[id];
 for(const m of modes)m.setAttribute('aria-pressed',String(m.dataset.packet===id));
 $('event').textContent=packet.event;
 $('claim-title').textContent=packet.title;
 $('question').textContent=packet.question;
 $('coach').hidden=!packet.coach;$('coach').textContent=packet.coach;
 choose($('audio'),packet.candidates.filter(c=>c.type==='audio'),s=>s.date+' · '+s.title);
 choose($('detail'),packet.options,o=>o.label);
 choose($('support'),packet.candidates.filter(c=>c.type==='text'),s=>s.date+' · '+s.title);
 choose($('role'),ROLES,o=>o.label);choose($('limit'),packet.restrictions,o=>o.label);
 clearResult();buildCards();renderFields();openCard(packet.candidates[0].id);
 $('status').textContent=id==='harbor'?'试听卷宗，或用原始时间表分析。把时间标记与一份独立文字见证连到工作台。':'这是不同的演奏问题和不同档案。不展示预判；请自己确定时间、材料和限制。';
}
function grade(){
 const result=gradeDossier(packet,draft);
 const feedback=result.checks.map(c=>make('li',(c.pass?'满足：':'未满足：')+CHECKS[c.id]));
 if(draft.reflection.trim())feedback.push(make('li','你的解释已保留；它不参与客观评分。'));
 $('result').hidden=false;$('result').dataset.state=result.pass?'pass':'retry';
 $('result-title').textContent=result.pass?'证据链可以支持这条有限主张':'证据链还缺支撑';
 $('results').replaceChildren(...feedback);
 if(result.pass&&packet.id==='harbor'){unlocked=true;$('transfer').disabled=false;}
 $('status').textContent=result.pass?(packet.id==='harbor'?'练习通过。可以进入玻璃厅校勘。':'独立卷宗通过。此结果不为任何真实历史事件背书。'):'按报告回到源材料修订。检查的是证据处理，不是你的审美。';
 $('result-title').focus({preventScroll:true});
}
for(const mode of modes)mode.addEventListener('click',()=>movePacket(mode.dataset.packet));
for(const key of fields)$(key).addEventListener('change',()=>{draft[key]=$(key).value;clearResult();renderFields();});
$('reflection').addEventListener('input',()=>{draft.reflection=$('reflection').value;});
$('cursor').addEventListener('input',()=>{
 const value=$('cursor').valueAsNumber;stopAudio(false);cursorLine(value);sourcePoints.set(active,cursor);
 $('object-status').textContent='已移到 '+timeLabel(cursor)+'。';
});
$('cite-text').addEventListener('click',()=>{
 const card=original();if(card?.type!=='text')return;draft.support=card.id;clearResult();renderFields();
 $('object-status').textContent='已把「'+card.title+'」加入旁证栏；还需判断独立性与作用。';
});
$('start').addEventListener('click',play);$('mark').addEventListener('click',mark);
$('grade').addEventListener('click',grade);$('reset').addEventListener('click',()=>{
 shelf[packet.id]=empty();draft=shelf[packet.id];clearResult();renderFields();
 $('status').textContent='已清空本卷的证据工作台，档案原件不受影响。';
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAudio();});
window.addEventListener('pagehide',()=>{stopAudio();scene?.dispose();});
window.addEventListener('pageshow',e=>{if(e.persisted){mount();scene?.render({packet,active});}});
mount();movePacket('harbor');
