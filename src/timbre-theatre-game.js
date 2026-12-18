import {SOURCES,IDS,CASES,mix,referenceMotif,contrastSample,sourceSample,planTone,evaluate,stampContour,seatOf,phraseDuration} from './timbre-theatre-model.js';
import {mountTheatre} from './timbre-theatre-scene.js';
const $=id=>document.getElementById('tt-'+id);
const create=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e;};
const makeChoices=()=>[new Option('请选择音色',''),...IDS.map(id=>new Option(SOURCES[id].name,id))];
const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)');
const audioStatus=s=>{$('audio').textContent=s;};
let index=0,active=0,answers=Array(4).fill(''),lit=new Set(),score=null,won=false,unlocked=false,heardMix=false,heardAnon=false;
let audio,master,nodes=[],frame=0,serial=0;
const rows=[],selects=[];
const c=()=>CASES[index];
function redraw(){
  scene.paint({
    seats:index===0||score?c().seats:null,
    lit:index===0&&!reduced?.matches?lit:null,answers,active,correct:score?.checks,
  });
}
const scene=mountTheatre($('canvas'),$('fallback'),{
  selectPhrase(i){setActive(i);selects[i]?.focus({preventScroll:true});},
  inspectSeat(id){auditionSource(id);},
});
function storedMute(){
  try{return JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{return false;}
}
$('mute').checked=storedMute();
function clearPlayback(){
  serial++;cancelAnimationFrame(frame);frame=0;$('stop').disabled=true;
  for(const node of nodes){
    try{node.osc.stop(audio?.currentTime||0);}catch{/* finished */}
    try{node.osc.disconnect();node.gain.disconnect();node.pan?.disconnect();}catch{/* startup interruption */}
  }
  nodes=[];
  if(lit.size){lit.clear();redraw();}
}
function stop(s){clearPlayback();if(s)audioStatus(s);}
async function initialize(){
  const A=window.AudioContext||window.webkitAudioContext;
  if(!A)throw new Error('No Web Audio');
  if(!audio||audio.state==='closed'){
    audio=new A();master=audio.createGain();master.gain.value=.71;master.connect(audio.destination);
  }
  if(audio.state!=='running')await audio.resume();
  if(audio.state!=='running')throw Error('Cannot resume audio');
}
function playNote(note,absolute){
  for(const partial of planTone(note)){
    const osc=audio.createOscillator(),amp=audio.createGain();
    osc.frequency.value=partial.frequency;osc.type='sine';
    amp.gain.setValueAtTime(0,absolute);
    amp.gain.linearRampToValueAtTime(partial.peak,absolute+partial.attack);
    amp.gain.exponentialRampToValueAtTime(Math.max(.0001,partial.hold),absolute+partial.settle);
    amp.gain.linearRampToValueAtTime(0,absolute+partial.end);
    osc.connect(amp);
    const pan=note.pan!==0&&typeof audio.createStereoPanner==='function'?audio.createStereoPanner():null;
    if(pan){pan.pan.value=note.pan;amp.connect(pan);pan.connect(master);}else amp.connect(master);
    nodes.push({osc,gain:amp,pan});
    osc.start(absolute);osc.stop(absolute+partial.end+.01);
  }
}
async function play(events,{label,credit=null,spot=false,duration=0}={}){
  stop();
  if($('mute').checked){audioStatus('本场已静音。请解除静音再听；静音不会计为已听。');return;}
  const token=serial;
  try{await initialize();}catch{if(token===serial)audioStatus('无法启动音频。音色练习需要可用的声音输出，未计听辨成绩。');return;}
  if(token!==serial)return;
  const t0=audio.currentTime+.063;
  const end=events.reduce((t,n)=>Math.max(t,n.at+Math.max(...planTone(n).map(p=>p.end))),duration);
  try{for(const n of events)playNote(n,t0+n.at);}
  catch{stop('此设备无法播放合成音频。未计听辨成绩。');return;}
  $('stop').disabled=false;audioStatus(label);
  const tick=()=>{
    if(token!==serial)return;
    const elapsed=audio.currentTime-t0;
    if(elapsed>=end+.02){
      if(credit==='mix')heardMix=true;
      if(credit==='anon')heardAnon=true;
      stop('播放完成。');renderProgress();return;
    }
    if(spot&&index===0&&!reduced?.matches){
      const next=new Set(events.filter(e=>e.at<=elapsed&&elapsed<e.at+e.dur).map(e=>e.source));
      if(next.size!==lit.size||[...next].some(id=>!lit.has(id))){lit=next;redraw();}
    }
    frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);
}
function auditionSource(id){
  const info=SOURCES[id];
  if(!info)return;
  play(sourceSample(id),{label:'正在播放 '+info.name+' 参考。'+(index===0?info.trait+'。':'可与样本或混合声部比较。'),spot:true});
}
function listen(kind,phrase=null){
  if(kind!=='all'&&index>0)return;
  const mono=!$('stereo').checked;
  play(mix(c(),{isolated:kind,phrase,mono}),{
    label:kind==='all'?(phrase==null?'正在播放四句合奏。请听原动机的节奏与轮廓。':'正在重听第 '+(phrase+1)+' 句的两条线。'):
      kind==='motif'?'只听正在接力的动机线。':'只听节奏不同的对照线。',
    credit:phrase==null&&kind==='all'?'mix':null,
    spot:true,duration:(phrase==null?4:1)*phraseDuration(c()),
  });
}
function setActive(i){
  active=i;rows.forEach((row,k)=>row.dataset.active=String(i===k));redraw();
}
function clearFeedback(){
  if(score){score=null;$('feedback').hidden=true;redraw();}
  won=false;$('next').hidden=true;
}
function renderProgress(){
  const n=answers.filter(Boolean).length+Number(Boolean($('sample').value)),heard=Number(heardMix)+Number(heardAnon);
  $('submit').disabled=n<5||heard<2;
  $('progress').textContent='已标记 '+n+'/5；完整听完 '+heard+'/2（合奏与匿名样本）。';
}
$('sample').replaceChildren(...makeChoices());
for(const [i,id] of IDS.entries()){
  const b=create('button','参考 '+SOURCES[id].name);b.type='button';b.dataset.source=id;
  b.addEventListener('click',()=>auditionSource(id));$('references').append(b);
}
for(let i=0;i<4;i++){
  const row=create('div'),label=create('label','第 '+(i+1)+' 句：动机音色'),select=create('select'),replay=create('button','重听第 '+(i+1)+' 句');
  row.className='tt-row';row.dataset.row=String(i);select.id='tt-line-'+i;label.htmlFor=select.id;
  select.replaceChildren(...makeChoices());
  select.addEventListener('focus',()=>setActive(i));
  select.addEventListener('change',()=>{
    answers[i]=select.value;clearFeedback();setActive(i);renderProgress();
  });
  replay.type='button';replay.addEventListener('click',()=>{setActive(i);listen('all',i);});
  row.append(label,select,replay);$('answers').append(row);rows.push(row);selects.push(select);
}
function changeCase(i){
  stop('默认所有席位居中播放；也可打开可选立体声。');
  index=i;answers=Array(4).fill('');heardMix=false;heardAnon=false;clearFeedback();
  for(const sel of selects)sel.value='';
  $('sample').value='';
  $('case').textContent=i===0?c().name:c().name+' · '+i+'/'+(CASES.length-1);
  $('task').textContent=i===0?
    '先单独听两条线。动机的三个音可移到不同高度，接力者会改变；对照线常与它重叠。':
    '换了动机、音高与座位。匿名音也换了音高。先用原动机找到轮廓，再在混合声部中辨认每句的接力者。';
  $('stage-hint').textContent=i===0?'可点台上的物件试听，也可用同名参考按钮。前沿四块铜牌对应四句。':'开演时三个席位保持中性，听觉答案不会出现在台上。前沿四块铜牌对应四句。';
  $('contour').textContent=i===0?'原动机的相对走向：'+stampContour(c())+'。':'先用中性音色的原动机作参照；不要根据席位或音区作答。';
  $('notes').open=i===0;$('isolate').hidden=i!==0;
  $('coach').setAttribute('aria-pressed',String(i===0));$('transfer').setAttribute('aria-pressed',String(i>0));
  $('transfer').disabled=!unlocked;
  setActive(0);renderProgress();
}
$('mix').addEventListener('click',()=>listen('all'));
$('reference').addEventListener('click',()=>play(referenceMotif(c()),{label:'正在用中性音色播放三音原动机。',duration:1.45*c().rate}));
$('motif').addEventListener('click',()=>listen('motif'));$('counter').addEventListener('click',()=>listen('counter'));
$('anon').addEventListener('click',()=>play(contrastSample(c()),{label:'正在播放匿名样本。台上不会提示答案。',credit:'anon'}));
$('sample').addEventListener('change',()=>{clearFeedback();renderProgress();});
$('stop').addEventListener('click',()=>stop('已停止。未播完的合奏或匿名样本不计入。'));
$('mute').addEventListener('change',()=>{if($('mute').checked)stop('本场已静音。');else audioStatus('已取消本场静音。');});
$('stereo').addEventListener('change',()=>stop($('stereo').checked?
  '已启用可选立体声；重听时可听座位方向。音色判断不依据左右。':'已切回居中播放；两条线的音高、音色和时间不变。'));
$('coach').addEventListener('click',()=>{if(index>0)changeCase(0);});
$('transfer').addEventListener('click',()=>{if(index===0&&unlocked)changeCase(1);});
$('next').addEventListener('click',()=>{if(won&&index<CASES.length-1){changeCase(index+1);$('case').focus({preventScroll:true});}});
$('submit').addEventListener('click',()=>{
  if($('submit').disabled)return;
  stop();
  score=evaluate(c(),answers,$('sample').value);won=score.passed;
  if(won&&index===0){unlocked=true;$('transfer').disabled=false;}
  $('next').hidden=!(won&&index>0&&index<CASES.length-1);
  $('feedback-title').textContent=won?'样本与四句接力均已听对':'动机接力 '+score.score+'/4 · '+(score.sample?'样本听对':'再比较样本');
  const messages=[(score.sample?'样本听对：':'匿名样本是：')+SOURCES[c().contrast].name+'。'+SOURCES[c().contrast].trait+'。',
    ...c().carriers.map((id,i)=>'第 '+(i+1)+' 句：'+(score.checks[i]?'正确，':'应是 ')+SOURCES[id].name+'（'+(seatOf(c(),id)+1)+' 席）。'),
    '同一个动机：'+stampContour(c())+'。再换成居中播放，检查结论是否仍成立。'];
  $('results').replaceChildren(...messages.map(s=>create('li',s)));
  $('feedback').hidden=false;$('feedback-title').focus({preventScroll:true});redraw();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
window.addEventListener('pagehide',()=>stop());
changeCase(0);
