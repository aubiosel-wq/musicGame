import {COUNT,VOICES,RANGES,STUDY,placeNote,gradeBoth,playback,newOrder} from './inner-voice-chamber-model.js';
import {mountChamber} from './inner-voice-chamber-scene.js';
import {noteName} from './music.js';
const $=id=>document.getElementById('iv-'+id);
const modes=[...document.querySelectorAll('[data-mode]')],voices=[...document.querySelectorAll('[data-voice]')];
const sources=[...document.querySelectorAll('[data-source]')],drafts=[...document.querySelectorAll('[data-draft]')];
const prefers=matchMedia('(prefers-reduced-motion: reduce)');
const names={upper:'高声部',lower:'低声部'};
const labels={missing:'缺少起音',extra:'多余起音',pitch:'音高不符',length:'时值不符',invalid:'超出可写范围',overlap:'同声部重叠'};
const empty=()=>({upper:[],lower:[]});
const make=(tag,text,attributes={})=>{const e=document.createElement(tag);if(text!==null)e.textContent=text;for(const [k,v] of Object.entries(attributes))e.setAttribute(k,v);return e;};
let mode='guided',phrase=STUDY,practice=empty(),transfer=null,bank=[],voice='upper',selected=0;
let unlocked=false,grade=null,context=null,playing=null,seq=0,frame=0,beat=-1,scene;
const answer=()=>mode==='guided'?practice:transfer.written;
function messages(text){if($('status').textContent!==text)$('status').textContent=text;}
function addPacket(){
 const last=transfer?.phrase.id;
 if(!bank.length){bank=newOrder();if(bank[0].id===last)[bank[0],bank[1]]=[bank[1],bank[0]];}
 transfer={phrase:bank.shift(),written:empty(),attempts:0,heard:false};
}
function build(){
 const [min,max]=RANGES[voice];
 $('steps').replaceChildren(...Array.from({length:COUNT},(_,at)=>{
  const field=make('fieldset',null,{class:'iv-step','data-step':at});
  field.append(make('legend','第 '+(1+Math.floor(at/2))+' 拍'+(at%2?' &':'')));
  const pitch=make('select',null,{id:'iv-note-'+at,'aria-label':names[voice]+' 第 '+(at+1)+' 格音高'});
  const length=make('select',null,{id:'iv-length-'+at,'aria-label':names[voice]+' 第 '+(at+1)+' 格时值'});
  pitch.append(make('option','—',{value:''}),...Array.from({length:max-min+1},(_,i)=>make('option',noteName(min+i),{value:min+i})));
  for(const [v,caption] of [[1,'八分 · 1 格'],[2,'四分 · 2 格'],[3,'附点四分 · 3 格']])length.append(make('option',caption,{value:v}));
  for(const [caption,e] of [['音高',pitch],['时值',length]]){
   const l=make('label',caption,{for:e.id});l.append(e);field.append(l);e.addEventListener('focus',()=>{selected=at;refresh();});
  }
  pitch.addEventListener('change',()=>edit(voice,at,pitch.value===''?null:Number(pitch.value)));
  length.addEventListener('change',()=>{const n=answer()[voice].find(x=>x.at===at);if(n)edit(voice,at,n.pitch,Number(length.value));});
  return field;
 }));
}
function refresh(){
 const written=answer(), selectedNote=written[voice].find(n=>n.at===selected);
 $('inspect').textContent=names[voice]+' · 第 '+(selected+1)+' 格：'+(selectedNote?noteName(selectedNote.pitch)+'，'+selectedNote.length+' 格时值。':written[voice].some(n=>n.at<selected&&n.at+n.length>selected)?'上一音的延音；不可重叠插入。':'空。');
 for(const field of $('steps').children){
  const at=Number(field.dataset.step),n=written[voice].find(x=>x.at===at);
  $('note-'+at).value=n?String(n.pitch):'';$('length-'+at).value=n?String(n.length):'1';
  $('length-'+at).disabled=!n;
  field.dataset.active=String(at===selected);field.dataset.playing=String(at===beat);
  field.dataset.error=String(Boolean(grade?.[voice].issues.some(x=>x.at===at)));
 }
 for(const b of voices)b.setAttribute('aria-pressed',String(b.dataset.voice===voice));
 const guided=mode==='guided';
 scene?.render({written,active:voice,selected,beat,referencePlaying:playing?.kind==='source',guided,
  hints:guided?{upper:phrase.upper.map(n=>n.at),lower:phrase.lower.map(n=>n.at)}:{upper:[],lower:[]},
  result:grade,name:noteName,reduced:prefers.matches});
}
function edit(which,at,pitch,length){
 if(!VOICES.includes(which)||at<0||at>=COUNT)return;
 if(voice!==which){voice=which;build();}
 const state=answer();selected=at;
 if(pitch===null)state[voice]=state[voice].filter(n=>n.at!==at);
 else{
  const old=state[voice].find(n=>n.at===at),next=placeNote(state[voice],voice,{at,pitch,length:length??old?.length??1});
  if(!next){messages('该音会跨出小节或与同声部的延音重叠。先缩短时值或移除相邻起音。');refresh();return;}
  state[voice]=next;
 }
 grade=null;$('result').hidden=true;
 if(playing?.kind==='draft')stop('已停止回放，便于编辑。');
 messages('已调整'+names[voice]+'第 '+(at+1)+' 格。');
 refresh();
}
function playbackLabels(kind='',part=''){
 for(const b of sources)b.setAttribute('aria-pressed',String(kind==='source'&&b.dataset.source===part));
 for(const b of drafts)b.setAttribute('aria-pressed',String(kind==='draft'&&b.dataset.draft===part));
 $('stop').disabled=!kind;
}
function stop(message){
 seq++;cancelAnimationFrame(frame);beat=-1;
 if(playing&&context){
  const {master,nodes}=playing,at=context.currentTime;
  playing=null;master.gain.setTargetAtTime(0,at,.02);
  for(const node of nodes)try{node.stop(at+.07);}catch{}
  setTimeout(()=>master.disconnect(),120);
 }
 playbackLabels();if(message)$('audio-status').textContent=message;refresh();
}
function osc(master,start,hz,duration,amp,type){
 const node=context.createOscillator(),g=context.createGain();
 node.type=type;node.frequency.value=hz;
 g.gain.setValueAtTime(.0001,start);
 g.gain.exponentialRampToValueAtTime(amp,start+.012);
 g.gain.exponentialRampToValueAtTime(amp*.71,start+duration*.67);
 g.gain.exponentialRampToValueAtTime(.0001,start+duration);
 node.connect(g).connect(master);node.addEventListener('ended',()=>{node.disconnect();g.disconnect();},{once:true});
 node.start(start);node.stop(start+duration+.007);playing.nodes.push(node);
}
async function play(kind,part){
 if(kind==='source'&&mode==='transfer'&&part!=='both')return;
 if(playing?.kind===kind&&playing.part===part){stop('已停止。');return;}
 stop();
 const plan=playback(kind==='source'?phrase:{...answer(),bpm:phrase.bpm},part,{scoredReference:kind==='source'&&mode==='transfer'});
 if(!plan?.events.length){$('audio-status').textContent='当前答案没有音符。';return;}
 const token=++seq;
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw new Error();
  context??=new Audio({latencyHint:'interactive'});if(context.state!=='running')await context.resume();
  if(token!==seq||document.hidden)return;
  if(context.state!=='running')throw new Error();
  const master=context.createGain();master.gain.value=.55;master.connect(context.destination);
  const start=context.currentTime+.11;playing={kind,part,master,nodes:[]};
  for(let i=0;i<plan.count;i++)osc(master,start+i*plan.step,i===0?760:530,.052,.09,'sine');
  for(const n of plan.events){
   const f=440*2**((n.pitch-69)/12), startNote=start+(n.at+plan.count)*plan.step, duration=plan.step*n.length*.93;
   const timbre=plan.matchedTimbre||n.voice==='lower'?'triangle':'sine';
   osc(master,startNote,f,duration,.19,timbre);
   osc(master,startNote,f*2,duration,.038,'sine');
  }
  playbackLabels(kind,part);
  $('audio-status').textContent=kind==='source'?'正在播放原句。两次预备点击后开始；原句音符不会在屏幕上闪动。':'正在回听你的答案。高亮只对应你已写下的时间。';
  refresh();
  const tick=()=>{
   if(seq!==token)return;
   const elapsed=context.currentTime-start;
   if(elapsed>=plan.duration){
    if(kind==='source'&&mode==='transfer'&&part==='both')transfer.heard=true;
    stop('播放完毕。');return;
   }
   if(kind==='draft'){
    const now=Math.floor(elapsed/plan.step)-plan.count;
    if(now>=0&&now!==beat){beat=now;refresh();}
   }
   frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);
 }catch{if(seq===token)stop('无法播放音频。请检查浏览器播放权限。');}
}
function modeLabel(){
 const guided=mode==='guided';
 $('ticket').textContent=(guided?'导引 / ':'盲听 / ')+phrase.id.toUpperCase();
 $('title').textContent=phrase.title;
 $('key').textContent=phrase.key+' · '+phrase.bpm+' BPM';
 $('brief').textContent=guided?'聆听高、低声部各自的起音。虚线只提示原句起音格，不提示音高或时值。两声部各有自己的停顿。':
  '新的调性、速度及进出时机。只能听未标记的完整原句，同音色且居中；可分别回听自己的答案。';
 $('hint').hidden=!guided;$('hint').textContent='先完整听，再独听一条声部。两个声音可以同时进入，也可以一条延音时另一条开始。';
 for(const b of sources)b.hidden=!guided&&b.dataset.source!=='both';
 for(const b of modes)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
}
function change(next){
 if(!['guided','transfer'].includes(next)||next==='transfer'&&!unlocked)return;
 stop();mode=next;if(mode==='transfer'&&!transfer)addPacket();
 phrase=mode==='guided'?STUDY:transfer.phrase;voice='upper';selected=0;grade=null;
 $('result').hidden=true;$('next').hidden=mode==='guided'||!transfer?.attempts;
 modeLabel();build();refresh();
 messages(mode==='guided'?'从一起听或单声部听开始。':'请完整播放原句，再提交独立听写。');
}
function score(){
 if(mode==='transfer'&&!transfer.heard){messages('先完整听一次双声部原句。单独回听答案不算。');return;}
 const initial=mode==='transfer'&&!transfer.attempts;
 if(mode==='transfer')transfer.attempts++;
 grade=gradeBoth(phrase,answer());
 if(grade.pass&&mode==='guided'){unlocked=true;$('transfer').disabled=false;}
 $('result').hidden=false;$('result').dataset.state=grade.pass?'pass':'retry';
 $('result-title').textContent=grade.pass?'两条声部均吻合':'有需要调整的声部';
 $('feedback').replaceChildren(...VOICES.flatMap(v=>{
  const item=grade[v],sum=make('p',names[v]+'：起音 '+item.onsets+'/'+item.expected+'；音高 '+item.pitches+'/'+item.expected+'；时值 '+item.lengths+'/'+item.expected+'。');
  const list=make('ul',null);
  for(const i of item.issues)list.append(make('li','第 '+(i.at+1)+' 格：'+labels[i.code]+'。'));
  return item.issues.length?[sum,list]:[sum];
 }));
 if(mode==='transfer')$('next').hidden=false;
 messages(mode==='transfer'
  ? initial?'首次盲听已验收。若修订此题，后续只记为复盘。':'本次为已看过反馈的复盘，不计首次盲听。'
  : grade.pass?'导引通过。已解锁不分声部播放的不同原句。':'按各声部报告调整；起音、音高与时值分别统计。');
 refresh();$('result-title').focus({preventScroll:true});
}
for(const m of modes)m.addEventListener('click',()=>change(m.dataset.mode));
for(const b of voices)b.addEventListener('click',()=>{voice=b.dataset.voice;build();refresh();});
for(const b of sources)b.addEventListener('click',()=>play('source',b.dataset.source));
for(const b of drafts)b.addEventListener('click',()=>play('draft',b.dataset.draft));
$('stop').addEventListener('click',()=>stop('已停止。'));
$('grade').addEventListener('click',score);
$('clear').addEventListener('click',()=>{answer()[voice]=[];grade=null;$('result').hidden=true;messages('已清空'+names[voice]+'。');refresh();});
$('next').addEventListener('click',()=>{addPacket();change('transfer');$('note-0').focus();});
prefers.addEventListener?.('change',refresh);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('离开页面时已停止试听。');});
window.addEventListener('pagehide',()=>{stop();scene?.dispose();});
function mount(){scene=mountChamber($('canvas'),edit);$('canvas').hidden=!scene.available;$('fallback').hidden=scene.available;}
window.addEventListener('pageshow',e=>{if(e.persisted){mount();refresh();}});
build();mount();change('guided');
