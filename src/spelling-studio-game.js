import {LETTERS,KEYS,PARTS,TRIALS,ACCIDENTALS,hz,midi,spell,keyText,signature,solution,toWrittenInput,assess,audioTake} from './spelling-studio-model.js';
import {printScore} from './spelling-studio-notation.js';
import {mountSpelling} from './spelling-studio-scene.js';
const $=id=>document.getElementById('ss-'+id);
const make=(tag,t)=>{const el=document.createElement(tag);if(t!=null)el.textContent=t;return el;};
let index=0,active=0,key='',notes=Array(6).fill(null),score=null,won=false,unlocked=false;
let audio,master,run=0,frame=0,nodes=[];
const trial=()=>TRIALS[index];
const stage=mountSpelling($('canvas'),$('fallback'),{
  select(i){select(i);slots[i]?.focus({preventScroll:true});},
  place(i,p){
    select(i);$('letter').value=p.letter;$('oct').value=String(p.octave);
    updateEditor();$('put').focus({preventScroll:true});
  },
});
const slots=Array.from({length:6},(_,i)=>{
  const b=make('button');b.type='button';b.dataset.slot=String(i);
  b.addEventListener('click',()=>select(i));$('slots').append(b);return b;
});
$('letter').replaceChildren(...LETTERS.map(l=>new Option(l,l)));
$('key').replaceChildren(new Option('选择记谱调号',''),...Object.keys(KEYS).map(k=>new Option(keyText(k),k)));
function storedMute(){
  try{return JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{return false;}
}
$('mute').checked=storedMute();
function say(s){$('audio').textContent=s;}
function stop(t){
  run++;cancelAnimationFrame(frame);frame=0;
  for(const n of nodes){
    try{n.o.stop(audio?.currentTime||0);}catch{/* already ended */}
    try{n.o.disconnect();n.g.disconnect();}catch{/* partial setup */}
  }
  nodes=[];$('stop').disabled=true;
  if(t)say(t);
}
async function ensure(){
  const A=window.AudioContext||window.webkitAudioContext;
  if(!A)throw Error('unavailable');
  if(!audio||audio.state==='closed'){
    audio=new A();master=audio.createGain();master.gain.value=.77;master.connect(audio.destination);
  }
  if(audio.state!=='running')await audio.resume();
  if(audio.state!=='running')throw Error('resume failed');
}
function schedule(m,length,at){
  const o=audio.createOscillator(),g=audio.createGain();o.type='triangle';o.frequency.value=m;
  g.gain.setValueAtTime(.0001,at);g.gain.linearRampToValueAtTime(.14,at+.019);
  g.gain.exponentialRampToValueAtTime(.049,at+length*.74);
  g.gain.exponentialRampToValueAtTime(.0001,at+length);
  o.connect(g);g.connect(master);nodes.push({o,g});
  o.start(at);o.stop(at+length+.01);
}
async function play(events,label,bAt=null){
  stop();
  if($('mute').checked){say('本场已静音；解除静音后可试听。编辑和拼写核对仍可用。');return;}
  const token=run;
  try{await ensure();}catch{if(run===token)say('无法播放音频；编辑和拼写核对仍可用。');return;}
  if(token!==run)return;
  const t0=audio.currentTime+.075,end=events.at(-1).at+events.at(-1).dur;
  try{for(const e of events)if(e.hz!=null)schedule(e.hz,e.dur*.91,t0+e.at);}
  catch{stop('音频无法启动。');return;}
  let bShown=false;
  say(label);$('stop').disabled=false;
  function tick(){
    if(token!==run)return;
    const elapsed=audio.currentTime-t0;
    if(bAt!=null&&!bShown&&elapsed>=bAt){say('B · 播放你写出的记谱音在该乐器上的实音。');bShown=true;}
    if(elapsed>=end+.08){stop('试听结束。相同的声音不保证拼写相同。');return;}
    frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
}
const editor=()=>toWrittenInput($('letter').value,$('oct').value,$('acc').value,key);
function updateEditor(){
  const t=trial(),orig=t.notes[active].pitch,preview=editor();
  $('current').textContent='第 '+(active+1)+' 音：实音谱写 '+spell(orig)+'；正在配置 '+spell(preview)+'。';
  $('remove').disabled=!notes[active];
  stage.paint({active,notes,ghost:preview,score});
}
function loadEditor(){
  const old=notes[active];
  $('letter').value=old?.letter??'C';$('oct').value=String(old?.octave??4);
  $('acc').value=old!=null&&old.alt!==(KEYS[key]?.table[old.letter]??0)?String(old.alt):'key';
}
function select(i){
  active=i;loadEditor();render();
}
function resetFeedback(){
  score=null;won=false;$('next').hidden=true;$('feedback').hidden=true;
}
function render(){
  const t=trial(),draft=t.notes.map((n,i)=>({...n,pitch:notes[i]}));
  for(const [i,b] of slots.entries()){
    b.replaceChildren(make('small',String(i+1).padStart(2,'0')),make('strong',spell(notes[i])));
    b.setAttribute('aria-pressed',String(i===active));
    b.setAttribute('aria-label','第 '+(i+1)+' 音，原实音 '+spell(t.notes[i].pitch)+'；已写 '+spell(notes[i]));
  }
  $('source-name').textContent=keyText(t.concert);$('written-name').textContent=keyText(key);
  $('source-score').innerHTML=printScore(t.notes,t.concert,active);
  $('written-score').innerHTML=printScore(draft,key,active);
  $('readable').replaceChildren(...t.notes.map((n,i)=>make('li','第 '+(i+1)+' 音，实音 '+spell(n.pitch)+'，'+(n.dur===1?'四分':'八分')+'；我的分谱 '+spell(notes[i])+'。')));
  const n=notes.filter(Boolean).length;
  $('b').disabled=$('compare').disabled=n===0;$('submit').disabled=n<6||key==='';
  const chroma=signature(key);
  $('key-signature').textContent=key?(chroma.length?'调号中的升降：'+chroma.map(x=>x.letter+ACCIDENTALS[x.alt+2]).join('、')+'。':'这个调号没有升降。'):'先选调号；未选时，“依此调号”暂按自然音计算。';
  $('progress').textContent='已写 '+n+'/6 音。调号：'+keyText(key)+'。';
  updateEditor();
}
function reset(i){
  stop('A 与 B 使用同一种合成音色；等音写法会发出相同声音。');
  index=i;notes=Array(6).fill(null);active=0;key=i===0?trial().written:'';resetFeedback();
  const t=trial(),part=PARTS[t.part];
  $('key').value=key;
  $('case').textContent=(i===0?'记谱引导':'独立分谱 '+i+'/'+(TRIALS.length-1))+' · '+t.title;
  $('direction').textContent='实音 '+keyText(t.concert)+' → '+part.name+'分谱。记谱向上 '+part.interval+'：字母向上 '+part.steps+
    ' 步（从原字母开始向上数），记谱音比实音高 '+part.semitones+' 个半音。'+
    (i===0?'例如实音 E4 应写 F♯4，不应写发声相同的 G♭4。':'先移主音字母确定调号，再按同样规则逐音移写。');
  $('coach').setAttribute('aria-pressed',String(i===0));$('transfer').setAttribute('aria-pressed',String(i>0));
  $('transfer').disabled=!unlocked;
  loadEditor();render();
}
$('key').addEventListener('change',()=>{key=$('key').value;resetFeedback();render();});
for(const id of ['letter','acc','oct'])$(id).addEventListener('change',updateEditor);
$('put').addEventListener('click',()=>{
  const p=editor();if(!p)return;
  notes[active]=p;resetFeedback();render();
});
$('remove').addEventListener('click',()=>{notes[active]=null;resetFeedback();loadEditor();render();});
$('test').addEventListener('click',()=>{
  const p=editor(),value=midi(p)-PARTS[trial().part].semitones;
  play([{at:0,dur:.66,hz:hz(value)}],'正在试听该记谱音所得到的实际音高。');
});
$('a').addEventListener('click',()=>play(audioTake(trial()),'A · 正在播放指挥实音。'));
$('b').addEventListener('click',()=>play(audioTake(trial(),notes),'B · 正在试听我的分谱发声。'));
$('compare').addEventListener('click',()=>{
  const t=trial(),a=audioTake(t),last=a.at(-1),offset=last.at+last.dur+.63;
  play([...a,...audioTake(t,notes).map(e=>({...e,at:e.at+offset}))],'A · 正在播放指挥实音；间隔后播放 B。',offset);
});
$('stop').addEventListener('click',()=>stop('已停止。'));
$('mute').addEventListener('change',()=>stop($('mute').checked?'已静音。':'已取消本站静音。'));
$('clear').addEventListener('click',()=>reset(index));
$('coach').addEventListener('click',()=>{if(index>0)reset(0);});
$('transfer').addEventListener('click',()=>{if(index===0&&unlocked)reset(1);});
$('next').addEventListener('click',()=>{if(won&&index<TRIALS.length-1){reset(index+1);$('case').focus({preventScroll:true});}});
$('submit').addEventListener('click',()=>{
  if($('submit').disabled)return;
  const t=trial(),s=solution(t);score=assess(t,notes,key);won=score.passed;
  if(won&&index===0){unlocked=true;$('transfer').disabled=false;}
  $('next').hidden=!(won&&index>0&&index<TRIALS.length-1);
  $('result').textContent=won?'实音、拼写与调号均正确':'实音与谱面分别核对';
  $('summary').replaceChildren(...[
    '实音正确 '+score.sound+'/6。',
    '字母、升降与记谱八度同时正确 '+score.spelling+'/6。',
    score.keyCorrect?'记谱调号正确：'+keyText(key)+'。':'记谱调号应是 '+keyText(t.written)+'，而不是 '+keyText(key)+'。',
  ].map(text=>make('li',text)));
  $('errors').replaceChildren(...score.cells.flatMap((cell,i)=>cell.spelling?[]:[
    '第 '+(i+1)+' 音：'+spell(t.notes[i].pitch)+' 应移写为 '+spell(s[i])+'。你写了 '+spell(cell.actual)+'。'+
      (cell.sound?'实音相同，但音程使用的字母或八度拼法不对。':'实际发声也不相同，请检查字母方向与升降。'),
  ]).map(text=>make('li',text)));
  $('feedback').hidden=false;updateEditor();$('result').focus({preventScroll:true});
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
window.addEventListener('pagehide',()=>stop());
reset(0);
