import {RIGHT,EXERCISES,COUNT_IN,nameOf,hz,twoHandPlan,audition,neutralClicks,gradePerformance} from './two-hand-lab-model.js';
import {renderMeasure,beatWords,textNote} from './two-hand-lab-notation.js';
import {mountTwoHands} from './two-hand-lab-scene.js';
import {createAudioEventClock} from './timing-calibration-model.js';
const $=id=>document.getElementById('th-'+id);
const create=(tag,text)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;return el;};
const info=window.matchMedia?.('(prefers-reduced-motion: reduce)');
const keyMap=new Map([['KeyF','left'],...RIGHT.map(note=>[note.code,note.midi])]);
const activeNotes=new Map(),buttons=new Map([['left',$('left-key')]]);
const local=getLocalMute();$('mute').checked=local;
let index=0,level=EXERCISES[0],plan=twoHandPlan(level),unlocked=false,won=false,attempted=false;
let audio,master,round=null,pending=false,version=0,frame=0,nodes=new Set(),guide=null;
const clock=createAudioEventClock(()=>audio);
const scene=mountTwoHands($('canvas'),$('fallback'),pointerDown);
function getLocalMute(){
  try{return JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{return false;}
}
const status=s=>{$('status').textContent=s;};
function redraw(){
  const pressed=new Set(activeNotes.values());
  for(const [v,b] of buttons)b.classList.toggle('th-down',pressed.has(v));
  scene.paint({plan,pedalIndex:[48,50,52,53,55].indexOf(level.pedal),pressed,guide});
}
function drawGuide(g){
  guide=g;
  $('score').querySelectorAll('.th-guided').forEach(n=>n.classList.remove('th-guided'));
  if(g)for(const [voice,seq] of Object.entries(g))for(const i of seq){
    $('score').querySelectorAll('.th-tone[data-voice="'+voice+'"][data-index="'+i+'"]:not([data-tied])').forEach(n=>n.classList.add('th-guided'));
  }
  redraw();
}
function refresh(){
  $('stop').disabled=!round&&!pending;
  $('start').disabled=Boolean(round)||pending;
  const refLock=index>0&&!attempted;
  for(const id of ['left-ref','right-ref','both-ref'])$(id).disabled=refLock||pending||Boolean(round);
  $('ref-note').textContent=refLock?'独立轮只给原谱与中性拍点；演完一次才解锁 A/B 回放。':'A/B 来自下方同一份原谱，分别听两只手或叠起来对照。';
}
function release(){if(activeNotes.size){activeNotes.clear();redraw();}}
function stop(message){
  version++;frame&&cancelAnimationFrame(frame);frame=0;round=null;pending=false;
  for(const node of nodes){
    try{node.osc.stop(audio?.currentTime||0);}catch{/* already ended */}
    try{node.osc.disconnect();node.gain.disconnect();}catch{/* initialization failure */}
  }
  nodes.clear();release();drawGuide(null);refresh();
  if(message)status(message);
}
async function getAudio(){
  const AC=window.AudioContext||window.webkitAudioContext;
  if(!AC)throw Error('Web Audio not supported');
  if(!audio||audio.state==='closed'){
    audio=new AC();master=audio.createGain();master.gain.value=.8;master.connect(audio.destination);
  }
  if(audio.state!=='running'){await audio.resume();clock.markResume(audio);}
  if(audio.state!=='running')throw Error('Audio suspended');
  return audio;
}
function tone(frequency,start,length,voice){
  const osc=audio.createOscillator(),gain=audio.createGain(),peak=voice==='click' ? .074 : voice==='left' ? .126 : .103;
  osc.type=voice==='left'?'sine':voice==='right'?'triangle':'sine';
  osc.frequency.value=frequency;
  gain.gain.setValueAtTime(.0001,start);
  gain.gain.linearRampToValueAtTime(peak,start+.009);
  gain.gain.exponentialRampToValueAtTime(peak*.35,start+length*.60);
  gain.gain.exponentialRampToValueAtTime(.0001,start+length);
  osc.connect(gain);gain.connect(master);
  const n={osc,gain};nodes.add(n);
  osc.addEventListener('ended',()=>{nodes.delete(n);osc.disconnect();gain.disconnect();},{once:true});
  osc.start(start);osc.stop(start+length+.01);
}
function press(id,value,event){
  if(activeNotes.has(id))return;
  if(!$('mute').checked)document.dispatchEvent(new Event('th-start-audio'));
  activeNotes.set(id,value);redraw();
  const voice=value==='left'?'left':'right',midi=value==='left'?level.pedal:value;
  if(round?.type==='play'){
    const sample=clock.read(event),when=sample.seconds-round.start;
    if(when >= -plan.tolerance && when<=plan.duration&&round.taps[voice].length<96){
      round.sources.add(sample.source);round.taps[voice].push({midi,second:when});
    }
  }
  if($('mute').checked)return;
  if(audio?.state==='running')tone(hz(midi),audio.currentTime+.007,.167,voice);
  else if(!round&&!pending){
    const token=version;
    getAudio().then(()=>{if(token===version&&!$('mute').checked&&activeNotes.has(id))tone(hz(midi),audio.currentTime+.007,.167,voice);}).catch(()=>status('无法播放合成音，未开始计时。'));
  }
}
function up(id){if(activeNotes.delete(id))redraw();}
function pointerDown(event,value,target=event.currentTarget){
  if(event.button!==0)return;
  event.preventDefault();
  try{target.setPointerCapture(event.pointerId);}catch{/* keyboard and synthesized pointer fallbacks */}
  press('p'+event.pointerId,value,event);
}
function wireButton(btn,value){
  btn.addEventListener('pointerdown',e=>pointerDown(e,value,btn));
  btn.addEventListener('click',e=>{
    if(e.detail!==0)return;
    const id='native'+value;
    press(id,value,e);setTimeout(()=>up(id),100);
  });
}
wireButton($('left-key'),'left');
for(const n of RIGHT){
  const b=create('button');
  b.className='th-pad';b.type='button';b.dataset.hand='right';b.dataset.midi=String(n.midi);
  b.setAttribute('aria-keyshortcuts',n.key);
  b.append(create('strong',n.note),create('small',n.key));
  $('right-keys').append(b);buttons.set(n.midi,b);wireButton(b,n.midi);
}
for(const type of ['pointerup','pointercancel','lostpointercapture']){
  document.addEventListener(type,event=>up('p'+event.pointerId),true);
}
document.addEventListener('keydown',event=>{
  if(!keyMap.has(event.code)||event.target?.closest?.('#osk-room')||event.ctrlKey||event.metaKey||event.altKey||event.target?.matches?.('input:not([type="checkbox"]), select, textarea, [contenteditable="true"]'))return;
  event.preventDefault();
  if(!event.repeat)press('k'+event.code,keyMap.get(event.code),event);
});
document.addEventListener('keyup',event=>{if(keyMap.has(event.code))up('k'+event.code);});
function cancelForFocusLoss(){
  if(round||pending)stop('已离开演奏窗口，本轮取消。可以从预备拍重新开始。');else release();
}
window.addEventListener('blur',cancelForFocusLoss);
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelForFocusLoss();});
window.addEventListener('pagehide',()=>stop());
async function begin(type,part='both'){
  if(round||pending||$('mute').checked||(type==='ref'&&index>0&&!attempted))return;
  document.dispatchEvent(new Event('th-start-audio'));
  if(type==='play'){
    scoreShown(false);won=false;$('next').hidden=true;
  }
  stop();pending=true;const v=version;refresh();
  status('正在准备声音与计时…');
  try{
    await getAudio();
    if(version!==v)return;
    const ahead=audio.currentTime+.18, start=ahead+(type==='play'?COUNT_IN*plan.beat:0);
    round={type,part,start,taps:{left:[],right:[]},sources:new Set(),lastMessage:'',lastGuide:''};
    if(type==='play'){
      for(const click of neutralClicks(plan))tone(click.frequency,start+click.second,.056,'click');
    }else{
      for(const n of audition(plan,part))tone(n.frequency,start+n.second,n.length,n.voice);
    }
    pending=false;refresh();
    frame=requestAnimationFrame(tick);
  }catch{
    if(version===v)stop('浏览器无法启动 Web Audio。可看谱与操作键位，但不能进行计时评分。');
  }
}
function tick(){
  const p=round;if(!p)return;
  const now=clock.read().seconds-p.start;
  if(now>=plan.duration+.035){
    if(p.type==='ref'){stop('示范结束。');return;}
    const report=gradePerformance(plan,p.taps),sources=[...p.sources];stop();showScore(report,sources);return;
  }
  let label;
  if(p.type==='ref')label='正在听谱面示范：'+(p.part==='left'?'左手':p.part==='right'?'右手':'双手叠放')+'。';
  else if(now<0)label='预备拍'+(now < -plan.beat?' 1':' 2')+'。听到两拍后，从第一小节开始。';
  else label='演奏中 · 第 '+Math.min(2,1+Math.floor(now/(4*plan.beat)))+' 小节。';
  if(p.lastMessage!==label){p.lastMessage=label;status(label);}
  if(index===0&&!info?.matches){
    const on={left:[],right:[]};
    for(const hand of ['left','right'])if(p.part==='both'||p.part===hand){
      on[hand]=plan[hand].filter(t=>now>=0&&Math.abs(now-t.second)<Math.min(.11,plan.tolerance)).map(t=>t.index);
    }
    const str=on.left.join(',')+'|'+on.right.join(',');
    if(str!==p.lastGuide){p.lastGuide=str;drawGuide(on);}
  }
  frame=requestAnimationFrame(tick);
}
function scoreShown(show){$('feedback').hidden=!show;}
function showScore(r,sources){
  attempted=true;won=r.passed;refresh();
  if(won&&index===0){unlocked=true;$('transfer').disabled=false;}
  $('next').hidden=!(won&&index>0&&index<EXERCISES.length-1);
  $('result').textContent=won?'双手保持独立 · 本段通过':'依照分项结果再试';
  const sentences=[
    '左手：'+r.left.hits+'/'+plan.left.length+' 个起音在窗内，音高正确 '+r.left.pitches+'，额外触键 '+r.left.extras+'。',
    '右手：'+r.right.hits+'/'+plan.right.length+' 个起音在窗内，音高正确 '+r.right.pitches+'，额外触键 '+r.right.extras+'。',
    '右手反拍前后，左手脉搏保持 '+r.pulses+'/'+r.efforts.length+' 处。',
    '同拍双手相遇 '+r.together+'/'+r.entries.length+' 处（各音正确，两键相差 ≤95 ms）。',
  ];
  if(sources.length!==1||sources[0]!=='output')sentences.push('本轮'+(sources.length?'含当前时间回退估计':'没有可记录的触键时钟')+'。');
  const rows=Object.entries({左手:r.left,右手:r.right}).flatMap(([hand,x])=>x.details.map(d=>{
    const stamp=beatWords(d.target.at),m=nameOf(d.target.midi);
    return hand+' · '+stamp+' · '+m+'：'+(d.tap?(d.ms===0?'对拍':String(Math.abs(d.ms))+' ms '+(d.ms<0?'偏早':'偏晚'))+
      (d.pitched?'，音高正确。':'，实际弹了 '+nameOf(d.tap.midi)+'。'):'漏音或超出起音容差。');
  }));
  for(const p of r.efforts.filter(p=>!p.kept))rows.push('左手 '+beatWords(p.beat)+' 至下一拍，没有确认在右手反拍两侧保持脉搏。');
  $('result-lines').replaceChildren(...sentences.map(text=>create('li',text)));
  $('tap-lines').replaceChildren(...rows.map(text=>create('li',text)));
  scoreShown(true);$('result').focus({preventScroll:true});
  status('本轮结束。可用 A/B 复听，或重新演奏。');
}
function enter(i){
  stop();index=i;level=EXERCISES[i];plan=twoHandPlan(level);attempted=false;won=false;scoreShown(false);
  $('tempo').textContent=level.bpm;$('case').textContent=(i===0?'分手引导':'独立读谱 '+i+'/'+(EXERCISES.length-1))+' · '+level.name;
  $('instruction').textContent=i===0?'听 A 找稳拍，听 B 找跨过拍点的切分，再试合手。演奏时高亮只在本关出现。':
    '左手与右手按各自的谱表读。这一段改了音型、速度或低音；演奏没有目标音或位置高亮。';
  $('pedal').textContent=nameOf(level.pedal);
  $('score').innerHTML=renderMeasure(plan,0)+renderMeasure(plan,1);
  $('text-left').textContent='低音谱表：两小节都是每拍弹 '+nameOf(level.pedal)+'，总计八个四分音符。右手谱为：';
  $('text-right').replaceChildren(...plan.right.map(e=>create('li',textNote(e))));
  $('tolerance').textContent='起音窗口：目标 ±'+Math.round(plan.tolerance*1000)+' ms。通过需两手全部起音及音高正确、没有额外键；各同拍双手相差不超过 95 ms。右手弱半拍两边都有左手谱音时，这两次左手起音仍相隔一拍（允许 ±115 ms）。';
  $('coach').setAttribute('aria-pressed',String(i===0));$('transfer').setAttribute('aria-pressed',String(i>0));
  $('transfer').disabled=!unlocked;$('next').hidden=true;
  drawGuide(null);refresh();
  status(i===0?'先听 A 和 B，再试着在统一拍点上合起来。':'先看大谱表或文字谱，准备好后从预备拍开始。');
}
$('coach').addEventListener('click',()=>{if(index)enter(0);});
$('transfer').addEventListener('click',()=>{if(!index&&unlocked)enter(1);});
$('next').addEventListener('click',()=>{if(won&&index<EXERCISES.length-1){enter(index+1);$('case').focus({preventScroll:true});}});
$('start').addEventListener('click',()=>{if($('mute').checked){status('本场已静音，解除静音后可开始计时。');return;}begin('play');});
// Opening the other monitor or using its editor never starts sound.
// An explicit audition releases the old pending/active graph before resuming.
document.addEventListener('osk-start-audio',()=>{
  if(round||pending||nodes.size||activeNotes.size)stop('已切换到多谱号选练的试听。');
});
$('stop').addEventListener('click',()=>stop('已停止。不完整的演奏不计分。'));
$('mute').addEventListener('change',()=>stop($('mute').checked?'本场已静音。':'已取消本站静音。'));
for(const [button,part] of [['left-ref','left'],['right-ref','right'],['both-ref','both']])$(button).addEventListener('click',()=>{
  if($('mute').checked){status('本场已静音，解除静音后可听示范。');return;}begin('ref',part);
});
enter(0);
