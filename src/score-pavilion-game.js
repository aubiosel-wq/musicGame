import { PHRASES, KEYBOARD, noteName, hz, beatLength, isBlack, scoreReading } from './score-pavilion-model.js';
import { notationMarkup, descriptionOf } from './score-pavilion-notation.js';
import { mountPianoStage } from './score-pavilion-scene.js';
import { createAudioEventClock } from './timing-calibration-model.js';
import { mountTimingCalibration } from './timing-calibration.js';

const $ = (name) => document.getElementById('sp-' + name);
const el = {
  piece:$('piece'),tempo:$('tempo'),score:$('score'),desc:$('score-description'),keyContext:$('key-context'),
  instruction:$('instruction'),start:$('start'),demo:$('demo'),reset:$('reset'),mute:$('mute'),keys:$('keys'),
  status:$('status'),results:$('results'),resultTitle:$('result-title'),summary:$('summary'),detail:$('detail'),
};
const modeButtons=Array.from(document.querySelectorAll('[data-mode]'));
const octaves=Array.from(document.querySelectorAll('[data-octave]'));
let mode='guided',phrase=PHRASES.guided,octave=4,unlocked=false;
let phase='idle',attempts=[],anchor=null,guideIndex=-1,lit=null;
let generation=0,litTimer=0,timers=[];
let context,master;
const audioClock=createAudioEventClock(()=>context,{timestampToleranceMs:1300});
const calibration=mountTimingCalibration($('calibration'),{
  clock:audioClock,canApply:false,ensureAudio:async()=>await audio()?context:null,isMuted:()=>el.mute.checked,
  onStart:()=>{clearRun();setPhase('idle');redraw();announce('跟拍测量中，视奏已暂停。');},
});
const sources=new Set();
try{ el.mute.checked=JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted===true; }catch{ /* session only */ }
const scene=mountPianoStage(document.querySelector('.sp-canvas'),press);
const announce=(message)=>{el.status.textContent=message;};

function redraw(){
  const guide=phrase.guided&&guideIndex>=0?phrase.notes[guideIndex]?.pitch:null;
  scene.render({lit,guide});
  el.score.querySelectorAll('[data-score-index]').forEach((glyph)=>{
    glyph.classList.toggle('sp-guiding',phrase.guided&&Number(glyph.dataset.scoreIndex)===guideIndex);
  });
  for(const button of el.keys.querySelectorAll('[data-note]')){
    const n=Number(button.dataset.note);
    button.dataset.lit=String(n===lit);button.dataset.guide=String(n===guide);
  }
}

function setBank(bank){
  octave=bank;
  for(const b of octaves)b.setAttribute('aria-pressed',String(Number(b.dataset.octave)===bank));
  for(const b of el.keys.querySelectorAll('[data-note]')){
    const pitch=(bank+1)*12+Number(b.dataset.offset);
    b.dataset.note=String(pitch);
    b.setAttribute('aria-label','弹奏 '+noteName(pitch));
    b.querySelector('span').textContent=noteName(pitch);
  }
  redraw();
}

function setupKeys(){
  const reversed=new Map(Object.entries(KEYBOARD).map(([key,offset])=>[offset,key.at(-1)]));
  for(let offset=0;offset<12;offset++){
    const key=document.createElement('button');key.type='button';key.className='sp-key'+(isBlack(48+offset)?' sp-black':'');
    key.dataset.offset=String(offset);key.dataset.note='';
    const pitch=document.createElement('span'),hint=document.createElement('kbd');
    hint.textContent=reversed.get(offset);hint.setAttribute('aria-hidden','true');key.append(pitch,hint);
    key.addEventListener('click',(event)=>press(Number(key.dataset.note),event));
    el.keys.append(key);
  }
}

async function audio(){
  if(el.mute.checked)return false;
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)return false;
  try{
    if(!context){ context=new Audio({latencyHint:'interactive'});master=context.createGain();master.gain.value=.67;master.connect(context.destination); }
    if(context.state!=='running'){await context.resume();audioClock.markResume();}
    return context.state==='running'&&!el.mute.checked;
  }catch{return false;}
}

function sound(pitch,at,duration,level=.28,click=false){
  const voice=context.createGain();
  voice.connect(master);
  voice.gain.setValueAtTime(.0001,at);
  voice.gain.exponentialRampToValueAtTime(level,at+.009);
  voice.gain.exponentialRampToValueAtTime(level*.31,at+Math.min(.19,duration*.62));
  voice.gain.exponentialRampToValueAtTime(.0001,at+duration+.10);
  const partials=click?[[1,1]]:[[1,.79],[2,.16],[3,.05]];
  let remaining=partials.length;
  for(const [partial,mix] of partials){
    const osc=context.createOscillator(),gain=context.createGain();
    osc.frequency.value=(click?730:hz(pitch))*partial;gain.gain.value=mix;
    osc.connect(gain).connect(voice);sources.add(osc);
    osc.start(at);osc.stop(at+duration+.11);
    osc.addEventListener('ended',()=>{sources.delete(osc);osc.disconnect();gain.disconnect();if(!--remaining)voice.disconnect();},{once:true});
  }
}

function stopSounds(){
  if(!context)return;
  const now=context.currentTime;
  for(const osc of sources){try{osc.stop(now+.01);}catch{/* already ended */}}
}

function later(callback,ms){
  const version=generation;
  timers.push(setTimeout(()=>{if(version===generation)callback();},Math.max(0,ms)));
}
function clearRun(){
  generation++;
  timers.forEach(clearTimeout);timers=[];
  clearTimeout(litTimer);lit=null;stopSounds();guideIndex=-1;
}
function setPhase(next){
  phase=next;
  el.start.textContent=next==='armed'||next==='playing'?'结束并评分':'开始演奏';
  el.demo.textContent=next==='demo'?'停止示范':'试听示范';
  el.demo.disabled=next==='armed'||next==='playing';
}
function clearResults(){ el.results.hidden=true;el.detail.replaceChildren(); }
function select(next){
  calibration.cancel('测量停止。');
  if(!Object.hasOwn(PHRASES,next)|| (next==='transfer'&&!unlocked))return;
  clearRun();clearResults();mode=next;phrase=PHRASES[next];attempts=[];anchor=null;setPhase('idle');
  for(const button of modeButtons)button.setAttribute('aria-pressed',String(button.dataset.mode===next));
  el.piece.textContent=phrase.name;el.tempo.textContent=phrase.tempo+' BPM / 4⁄4';
  el.score.innerHTML=notationMarkup(phrase);
  el.score.setAttribute('aria-label',phrase.name+'，高音和低音谱表，两小节。也可展开位置列表。');
  el.keyContext.textContent=phrase.tonic+' 大调 · 4/4，'+phrase.tempo+' BPM。'+
    (phrase.tonic==='G'?'本曲的 F 依调号升半音。':'没有升降调号。');
  el.desc.replaceChildren(...phrase.notes.map((n)=>{const li=document.createElement('li');li.textContent=descriptionOf(n);return li;}));
  el.instruction.textContent=phrase.guided?
    '先跟着谱面和琴键提示演奏。第一音启动计时；之后听每拍提示，按乐谱控制音符之间的间隔。':
    '新谱换了调、速度和低音位置。计时从你的第一音开始。演奏中只播等距拍点，不亮答案。';
  el.demo.hidden=!phrase.guided;
  setBank(phrase.guided?4:3);
  announce('准备就绪。可先自由试弹。');
}

function anchorAt(time){
  anchor=time;
  setPhase('playing');
  const beat=beatLength(phrase);
  const version=generation;
  if(phrase.guided){
    phrase.notes.slice(1).forEach(({at},i)=>later(()=>{guideIndex=i+1;redraw();},at*beat*1000));
  }
  later(finish, (8*beat+.45)*1000);
  audio().then((enabled)=>{
    if(!enabled||version!==generation||phase!=='playing')return;
    const current=context.currentTime,elapsed=(audioClock.read().performanceMs/1000-anchor);
    for(let tick=1;tick<8;tick++){
      const at=current+tick*beat-elapsed;
      if(at>current+.035)sound(0,at,.043,tick===4?.16:.105,true);
    }
  });
  announce('演奏中。跟着谱面完成两小节。');
}

function press(pitch,event){
  if(calibration.busy()||!Number.isInteger(pitch)||pitch<48||pitch>71)return;
  // Relative-to-first-note measures deliberately stay in performance time.
  // Subtracting a device offset from already anchored intervals would bias them.
  const at=audioClock.read(event).performanceMs/1000;
  if(phase==='demo'){clearRun();setPhase('idle');}
  if(phase==='armed')anchorAt(at);
  if(phase==='playing')attempts.push({pitch,at});
  lit=pitch;clearTimeout(litTimer);litTimer=setTimeout(()=>{lit=null;redraw();},185);redraw();
  const version=generation;
  audio().then((enabled)=>{if(enabled&&version===generation)sound(pitch,context.currentTime+.006,.33);});
}

function startOrFinish(){
  calibration.cancel('测量停止。');
  if(phase==='playing'||phase==='armed'){finish();return;}
  clearRun();clearResults();attempts=[];anchor=null;guideIndex=phrase.guided?0:-1;
  setPhase('armed');redraw();audio();
  announce('等待你的第一个音，演奏后自动评分。');
}

async function demo(){
  calibration.cancel('测量停止。');
  if(phase==='demo'){clearRun();setPhase('idle');redraw();announce('试听已停止。');return;}
  if(!phrase.guided||phase!=='idle')return;
  clearRun();const version=generation;
  if(!await audio()||version!==generation){
    if(version===generation)announce(el.mute.checked?'琴阁已静音。':'浏览器无法启动音频。');
    return;
  }
  setPhase('demo');
  const beat=beatLength(phrase),start=context.currentTime+.052;
  for(const [i,{pitch,at,dur}] of phrase.notes.entries()){
    sound(pitch,start+at*beat,dur*beat*.88);
    later(()=>{guideIndex=i;lit=pitch;redraw();},(at*beat+.052)*1000);
  }
  announce('正在试听引导版本。');
  later(()=>{ clearRun();setPhase('idle');redraw();announce('试听结束。'); }, (8*beat+.22)*1000);
}

function finish(){
  clearRun();setPhase('idle');redraw();
  const result=scoreReading(phrase,attempts);
  el.resultTitle.textContent=result.passed?'通过 · 本轮视奏':'继续练习 · 本轮视奏';
  el.summary.textContent='音高 '+result.pitchHits+'/'+result.pitchTotal+' · 相对节奏 '+result.timeHits+'/'+result.timeTotal+
    ' · 多弹 '+result.extras+' 音';
  el.detail.replaceChildren(...result.details.map(({pitch,played,pitchOk,errorMs,timeOk,anchor:root},i)=>{
    const line=document.createElement('li');line.dataset.ok=String(pitchOk&&(root||timeOk));
    const time=root?'首音基准（不计节奏）':errorMs===null?'没有匹配起音':errorMs===0?'正拍':
      (errorMs>0?'晚 ':'早 ')+Math.abs(errorMs)+' 毫秒'+(timeOk?'（在容差内）':'');
    line.textContent='第 '+(i+1)+' 音：目标 '+noteName(pitch)+'，'+(played===null?'漏弹':'实弹 '+noteName(played))+'；'+time;
    return line;
  }));
  el.results.hidden=false;
  if(result.passed&&mode==='guided'&&!unlocked){
    unlocked=true;modeButtons.find((b)=>b.dataset.mode==='transfer').disabled=false;
    announce('引导练习通过，新谱挑战已解锁。');
  }else announce(result.passed?'本轮通过。':'本轮评分已更新。');
  el.resultTitle.focus();
}

el.start.addEventListener('click',startOrFinish);
el.demo.addEventListener('click',demo);
el.reset.addEventListener('click',()=>select(mode));
el.mute.addEventListener('change',()=>{if(el.mute.checked){stopSounds();calibration.cancel('测量因静音停止。');}announce(el.mute.checked?'已静音。仍可练习。':'已取消静音。');});
for(const b of modeButtons)b.addEventListener('click',()=>select(b.dataset.mode));
for(const b of octaves)b.addEventListener('click',()=>setBank(Number(b.dataset.octave)));
document.addEventListener('keydown',(event)=>{
  if(event.repeat||event.ctrlKey||event.altKey||event.metaKey||event.target.matches('input,textarea,select,[contenteditable=true]'))return;
  if(event.code==='Digit1'||event.code==='Digit2'){
    setBank(event.code==='Digit1'?3:4);event.preventDefault();return;
  }
  const offset=KEYBOARD[event.code];
  if(offset!==undefined){event.preventDefault();press(12*(octave+1)+offset,event);}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)calibration.cancel('测量因离开页面停止。');});
window.addEventListener('pagehide',()=>{calibration.cancel();clearRun();});
setupKeys();select('guided');
