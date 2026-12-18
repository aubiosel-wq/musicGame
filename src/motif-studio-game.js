import {
 STEPS,BPM,MIN,MAX,DEMO,PRACTICE,validNote,putNote,phraseIssues,relation,
 transformPhrase,assessTransformation,transferOrder,playbackPlan,midiScore,
} from './motif-studio-model.js';
import { mountMotifScene } from './motif-studio-scene.js';
import { noteName } from './music.js';
import { encodeMidi } from './score-export.js';
import { downloadFile } from './download.js';

const $=id=>document.getElementById('ms-'+id);
const transport=[...document.querySelectorAll('[data-play]')], tabs=[...document.querySelectorAll('[data-track]')];
const modes=[...document.querySelectorAll('[data-mode]')], reduce=matchMedia('(prefers-reduced-motion: reduce)');
const inputs=Array.from({length:MAX-MIN+1},(_,i)=>MIN+i);
const explanations={count:'至少三个起音',shape:'至少两个不同音高',bounds:'避免错位或重叠'};
const errors={missing:'该有起音的位置还空着。',extra:'这个位置原句没有起音。',duration:'时值和原句不一致。',pitch:'没有满足指定的音高变换。'};
let mode='compose', track='A', A=[], B=[], practice=[], transfer=null, queue=[], selected=0, assessment=null;
let clickedGrade=false, transferOpen=false, context=null, voice=null, seq=0, frame=0, shownBeat=-1, canvas;
const pickRule=()=>[PRACTICE,{kind:'T',value:-3},{kind:'T',value:1},{kind:'T',value:-1}]
 .find(rule=>transformPhrase(A,rule).every(validNote))??null;
const composed=()=>!phraseIssues(A).length&&!phraseIssues(B).length;
const source=()=>mode==='transfer'?transfer.notes:A;
const target=()=>mode==='practice'?practice:mode==='transfer'?transfer.written:B;
const current=()=>mode==='compose'?(track==='A'?A:B):target();
const reference=()=>mode==='compose'?(track==='A'?B:A):source();
const ruleLabel=(r)=>r.kind==='I'?'以 '+noteName(r.value)+' 为轴镜像（不改变时间顺序）':
 '整体'+(r.value>0?'上移':'下移')+' '+Math.abs(r.value)+' 个半音';
function make(tag,text,attributes={}){
 const e=document.createElement(tag);if(text!==null)e.textContent=text;for(const [k,v] of Object.entries(attributes))e.setAttribute(k,v);return e;
}
function nextTransfer(){
 const last=transfer?.id;
 if(!queue.length){queue=transferOrder();if(last===queue[0].id)[queue[0],queue[1]]=[queue[1],queue[0]];}
 const data=queue.shift();
 transfer={...data,written:[]};
}
function useMode(next){
 if(!['compose','practice','transfer'].includes(next))return;
 if(next==='practice'&&(!composed()||!pickRule())||next==='transfer'&&!transferOpen)return;
 stopPlay();mode=next;selected=0;assessment=null;
 if(mode==='transfer'&&!transfer)nextTransfer();
 for(const n of modes)n.setAttribute('aria-pressed',String(mode===n.dataset.mode));
 $('tracks').hidden=mode!=='compose';$('intent-label').hidden=mode!=='compose';$('export').hidden=mode!=='compose';$('hint').hidden=mode==='transfer';
 $('ticket').textContent=mode==='compose'?'创作工单 / TWO PHRASES':mode==='practice'?'分析工单 / TRANSPOSITION':'独立工单 / '+transfer.id.toUpperCase();
 $('title').textContent=mode==='compose'?'一问一答':mode==='practice'?'把 A 放到新音区':transfer.title;
 $('brief').textContent=mode==='compose'?'开头与回应各写一小节，每句至少 3 个起音、2 个不同音高。你可以重用节奏或轮廓，也可以刻意改变它们。':
  '在时间轨上重写原句：'+ruleLabel(mode==='practice'?pickRule():transfer.rule)+'。保留每个起音位置、时值和空隙。';
 $('hint').textContent=mode==='compose'?'尝试保持节奏、改变音高，或保留两个音的方向后换一个不同的尾音。':
  '淡蓝音符是你写下的原始 A，不是答案。每个音的半音位移必须相同。';
 $('grade').textContent=mode==='compose'?'查看两句关系':'检验变换';
 transport[0].textContent=mode==='compose'?'听开头 A':'听原句';transport[1].textContent=mode==='compose'?'听回应 B':'听我的变换';transport[2].textContent=mode==='compose'?'连听 A → B':'原句 → 我的变换';
 $('status').textContent=mode==='compose'?'设计两句后，再查看变化。':mode==='practice'?'先回听原句，再沿相同节奏填入新音高。':'本轮没有逐格提示；你可以先听给定原句，再提交自己的变换。';
 $('result').hidden=true;$('next').hidden=true;
 refresh();
}

function updateResult(title,rows,pass){
 $('result-title').textContent=title;
 $('result').dataset.state=pass?'pass':'needs-work';
 $('results').replaceChildren(...rows.map(r=>make('li',r)));
 $('result').hidden=false;
 $('result-title').focus({preventScroll:true});
}
function score(){
 if(mode==='compose'){
  clickedGrade=true;
  const a=phraseIssues(A), b=phraseIssues(B), relationReport=relation(A,B);
  if(a.length||b.length){
   updateResult('乐句还没写满',[...a.map(i=>'开头 A：'+explanations[i]),...b.map(i=>'回应 B：'+explanations[i])],false);return;
  }
  const l=[
   '你的意图：'+($('intent').value==='related'?'延续与呼应':'形成对比')+'。',
   '节奏（起音和时值）：'+(relationReport.rhythmSame?'相同。':'不同。'),
   '旋律方向：'+(relationReport.directionSame?'相同。':'不同。'),
   '相邻有向音程：'+(relationReport.intervalSame?'相同。':'不同。'),
   relationReport.identical?'这是完整重复；可听听只改变最后一个音会发生什么。':'这是可听的关系描述，不是艺术质量分数。',
  ];
  if(!pickRule())l.push('当前 A 横跨整个音域。要进入移调练习，可把最边缘的音向内收一点。');
  updateResult('两句关系已读出',l,true);
  $('status').textContent=pickRule()?'写作完成。已解锁变换练习；你的两句可导出。':'写作完成。若要进入移调练习，请先缩小 A 的音域。';
 }else{
  assessment=assessTransformation(source(),target(),mode==='practice'?pickRule():transfer.rule);
  const result=assessment;
  if(result.pass&&mode==='practice')transferOpen=true;
  $('next').hidden=!(result.pass&&mode==='transfer');
  updateResult(result.pass?'变换验收通过':'还有位置需要调整',[
   '节奏（起音、时值与空隙）：'+(result.rhythmOK?'保留。':'有变化。'),
   '有向音高变换：'+(result.pitchOK?'符合工单。':'未完全符合工单。'),
   ...result.issues.map(({code,at})=>'第 '+(at+1)+' 格：'+errors[code]),
   ...(result.pass?['对照回听。正确变换只定义指定关系，不替你决定整首作品如何发展。']:[]),
  ],result.pass);
  $('status').textContent=result.pass?(mode==='practice'?'已解锁独立迁移。':'本轮通过。可换另一组节奏和要求。'):'根据反馈修整；系统不会直接填答案。';
 }
 refresh();
}
function setCurrent(notes){
 if(mode==='compose'){if(track==='A')A=notes;else B=notes;}
 else if(mode==='practice')practice=notes;
 else transfer.written=notes;
}
function clearFeedback(){assessment=null;$('result').hidden=true;$('next').hidden=true;}
function edit(at,pitch,length){
 if(!Number.isInteger(at)||at<0||at>=STEPS)return;
 const previous=current().find(n=>n.at===at);
 selected=at;
 if(pitch===null){setCurrent(current().filter(n=>n.at!==at));}
 else{
  const result=putNote(current(),{at,pitch,length:length??previous?.length??1});
  if(!result){
    $('status').textContent='这个时值会跨出小节，或与相邻音重叠。请先缩短时值或清空相邻起音。';refresh();return;
  }
  setCurrent(result);
 }
 clearFeedback();
 if(voice)stopPlay('已停止，以便编辑。');
 $('status').textContent='第 '+(at+1)+' 格：'+(pitch===null?'清空起音。':'放入 '+noteName(pitch)+'。');
 refresh();
}
function buildEditor(){
 $('steps').replaceChildren(...Array.from({length:STEPS},(_,at)=>{
  const field=make('fieldset',null,{class:'ms-step','data-step':at});
  field.append(make('legend',at%2?'第 '+(1+Math.floor(at/2))+' 拍 &':'第 '+(1+Math.floor(at/2))+' 拍'));
  const pitch=make('select',null,{id:'ms-note-'+at,'aria-label':'第 '+(at+1)+' 格音高'});
  const length=make('select',null,{id:'ms-length-'+at,'aria-label':'第 '+(at+1)+' 格时值'});
  pitch.append(make('option','—',{value:''}),...inputs.map(n=>make('option',noteName(n),{value:n})));
  length.append(make('option','八分 · 1 格',{value:1}),make('option','四分 · 2 格',{value:2}));
  for(const [caption,el] of [['音高',pitch],['时值',length]]){
   const l=make('label',caption,{for:el.id});l.append(el);field.append(l);
   el.addEventListener('focus',()=>{selected=at;refresh();});
  }
  pitch.addEventListener('change',()=>edit(at,pitch.value===''?null:Number(pitch.value)));
  length.addEventListener('change',()=>{const n=current().find(it=>it.at===at);if(n)edit(at,n.pitch,Number(length.value));});
  return field;
 }));
}
function refresh(){
 const own=current(), ref=reference();
 const n=own.find(n=>n.at===selected);
 const isSustain=own.some(n=>n.at<selected&&n.at+n.length>selected);
 $('inspect').textContent='当前第 '+(selected+1)+' 格：'+(n?noteName(n.pitch)+' · '+n.length+' 格时值。':isSustain?'上一音延音通过；需要先缩短才能放新音。':'未放置起音。');
 $('layer').textContent=mode==='compose'?(track==='A'?'开头 A':'回应 B')+' · 可编辑':'我的变换 · 可编辑';
 $('practice').disabled=!clickedGrade||!composed()||!pickRule();
 $('transfer').disabled=!transferOpen;
 $('export').disabled=!A.length||!B.length;
 $('demo').disabled=!!A.length;
 for(const b of tabs)b.setAttribute('aria-pressed',String(b.dataset.track===track));
 for(const field of $('steps').children){
  const at=Number(field.dataset.step), item=own.find(n=>n.at===at);
  $('note-'+at).value=item?String(item.pitch):'';
  $('length-'+at).value=item?String(item.length):'1';$('length-'+at).disabled=!item;
  field.dataset.active=String(selected===at);
  field.dataset.playing=String(shownBeat===at);
  field.dataset.error=String(Boolean(assessment?.issues.some(i=>i.at===at)));
 }
 canvas?.render({current:own,reference:ref,selected,beat:shownBeat,grade:assessment,name:noteName,reduced:reduce.matches,axis:mode==='transfer'&&transfer.rule.kind==='I'?transfer.rule.value:null});
}
function setTransport(part){
 for(const b of transport)b.setAttribute('aria-pressed',String(b.dataset.play===part));
 $('stop').disabled=!part;
}
function stopPlay(message){
 seq++;cancelAnimationFrame(frame);shownBeat=-1;
 if(voice&&context){
  const {master,nodes}=voice,t=context.currentTime;
  master.gain.cancelScheduledValues(t);master.gain.setTargetAtTime(0,t,.012);
  for(const osc of nodes)try{osc.stop(t+.07);}catch{}
  setTimeout(()=>master.disconnect(),110);voice=null;
 }
 setTransport(null);if(message)$('play-status').textContent=message;refresh();
}
async function play(part){
 if(voice?.part===part){stopPlay('已停止。');return;}
 stopPlay();
 const phrases=part==='both'?[source(),target()]:part==='source'?[source()]:[target()];
 const plan=playbackPlan(phrases);
 if(!plan.events.length){$('play-status').textContent='这个乐句没有音符。';return;}
 const token=++seq;
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)throw new Error();
  context??=new Audio({latencyHint:'interactive'});
  if(context.state!=='running')await context.resume();
  if(token!==seq||document.hidden)return;
  if(context.state!=='running')throw new Error();
  const master=context.createGain();master.gain.value=.48;master.connect(context.destination);
  const start=context.currentTime+.12,nodes=[];voice={master,nodes,part};
  for(const event of plan.events){
   const at=start+event.at*plan.step, duration=event.length*plan.step*.92, hz=440*2**((event.pitch-69)/12);
   const isAnswer=mode==='compose'&&(event.phrase===1||part==='answer');
   const timbre=isAnswer?[[1,.19,'triangle'],[3,.02,'sine']]:[[1,.22,'sine'],[2,.06,'sine']];
   for(const [multiple,peak,type] of timbre){
    const osc=context.createOscillator(), gain=context.createGain();
    osc.frequency.value=hz*multiple;osc.type=type;
    gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(peak,at+.017);
    gain.gain.exponentialRampToValueAtTime(peak*.43,at+duration*.47);
    gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
    osc.connect(gain).connect(master);osc.addEventListener('ended',()=>{osc.disconnect();gain.disconnect();},{once:true});osc.start(at);osc.stop(at+duration+.008);nodes.push(osc);
   }
  }
  setTransport(part);$('play-status').textContent='正在播放。'+BPM+' BPM · 每格一个八分音符。';
  const tick=()=>{
   if(seq!==token)return;
   const elapsed=context.currentTime-start;
   if(elapsed>=plan.duration){stopPlay('试听完毕。');return;}
   const b=Math.floor(elapsed/plan.step);
   const activePhrase=part==='both'?(b>=STEPS?'target':'source'):part==='answer'?'target':'source';
   const editing=mode==='compose'&&track==='A'?'source':'target';
   const newBeat=b>=0&&activePhrase===editing?b%STEPS:-1;
   if(newBeat!==shownBeat){shownBeat=newBeat;refresh();}
   frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);
 }catch{if(seq===token)stopPlay('无法播放音频。仍可继续写作和规则检查。');}
}
for(const b of modes)b.addEventListener('click',()=>useMode(b.dataset.mode));
for(const b of tabs)b.addEventListener('click',()=>{track=b.dataset.track;selected=0;refresh();});
for(const b of transport)b.addEventListener('click',()=>play(b.dataset.play));
$('demo').addEventListener('click',()=>{if(A.length)return;A=DEMO.map(n=>({...n}));track='A';selected=0;clearFeedback();refresh();$('status').textContent='已放入开放示范 A。现在可以改写它，或者给它写一句不同的回应。';});
$('grade').addEventListener('click',score);
$('next').addEventListener('click',()=>{nextTransfer();useMode('transfer');$('note-0').focus();});
$('clear').addEventListener('click',()=>{setCurrent([]);assessment=null;clearFeedback();stopPlay('已清空当前乐句。');$('status').textContent='当前乐句已清空。';});
$('export').addEventListener('click',()=>{
 if(!A.length||!B.length)return;
 const result=downloadFile(encodeMidi(midiScore([A,B]),'Overtone Motif A B',BPM),'Overtone Motif A B','mid');
 setTimeout(()=>URL.revokeObjectURL(result.url),1000);
 $('status').textContent='已生成本地 MIDI：两小节 A → B，保留实际音高、时值和空隙。';
});
$('stop').addEventListener('click',()=>stopPlay('已停止。'));
function mount(){canvas=mountMotifScene($('canvas'),edit);$('canvas').hidden=!canvas.available;$('fallback').hidden=canvas.available;}
reduce.addEventListener?.('change',refresh);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopPlay('离开页面时已停止播放。');});
window.addEventListener('pagehide',()=>{stopPlay();canvas?.dispose();});
window.addEventListener('pageshow',event=>{if(event.persisted){mount();refresh();}});
buildEditor();mount();useMode('compose');
