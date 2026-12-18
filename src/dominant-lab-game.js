import {CASES,VOICES,RANGES,pitchName,hz,appliedChord,targetChord,homeDominant,homeChord,cadencePalette,guidedDraft,assess,makePhrase} from './dominant-lab-model.js';
import {mountDominant} from './dominant-lab-scene.js';
const $=id=>document.getElementById('dl-'+id);
const make=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e;};
const editable=[[],[]],cols=['副属七','解决和弦'];
let index=0,active=[0,0],draft=[[],[]],tail=['',''],score=null,won=false,reviewed=false,unlocked=false;
let ac,master,frame=0,stamp=0,playing=[];
const c=()=>CASES[index];
const scene=mountDominant($('canvas'),$('fallback'),(j,i)=>{
  choose(j,i);editable[j][i].focus({preventScroll:true});
});
function academyMute(){
  try{return JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{return false;}
}
$('mute').checked=academyMute();
const say=t=>{$('audio').textContent=t;};
function paint(){
  scene.paint({draft,active,correct:score,labels:draft.map(row=>row.map(n=>pitchName(n,c())))});
}
function choose(j,i){
  active=[j,i];
  editable.forEach((col,k)=>col.forEach((s,v)=>s.dataset.active=String(k===j&&v===i)));
  $('active-play').disabled=!(Number.isInteger(draft[0][i])||Number.isInteger(draft[1][i]));
  paint();
}
function stop(msg){
  stamp++;cancelAnimationFrame(frame);frame=0;
  const old=playing;playing=[];
  for(const p of old){
    try{p.osc.stop(ac?.currentTime||0);}catch{/* already ended */}
    try{p.osc.disconnect();p.gain.disconnect();}catch{/* partial startup */}
  }
  $('stop').disabled=true;
  if(msg)say(msg);
}
async function audio(){
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)throw Error('unavailable');
  if(!ac||ac.state==='closed'){
    ac=new Audio();master=ac.createGain();master.gain.value=.79;master.connect(ac.destination);
  }
  if(ac.state!=='running')await ac.resume();
  if(ac.state!=='running')throw Error('cannot resume');
}
function note(m,i,start,len){
  const osc=ac.createOscillator(),gain=ac.createGain(),peak=i===0 ? .108 : i===3 ? .088 : .060;
  osc.type=i%2===0?'sine':'triangle';
  osc.frequency.value=hz(m);gain.gain.setValueAtTime(.0001,start);
  gain.gain.linearRampToValueAtTime(peak,start+.021);
  gain.gain.exponentialRampToValueAtTime(peak*.45,start+len*.74);
  gain.gain.exponentialRampToValueAtTime(.0001,start+len);
  osc.connect(gain);gain.connect(master);playing.push({osc,gain});
  osc.start(start);osc.stop(start+len+.01);
}
async function play(events,msg,voice=null){
  stop();
  if($('mute').checked){say('本场已静音。关闭静音后可试听，仍可编辑和声。');return;}
  const turn=stamp;
  try{await audio();}catch{if(turn===stamp)say('浏览器无法播放合成音频；编辑和声部核对仍可用。');return;}
  if(turn!==stamp)return;
  const t0=ac.currentTime+.074,end=events.at(-1).at+events.at(-1).dur;
  try{
    for(const event of events)event.voices.forEach((m,i)=>{
      if(Number.isInteger(m)&&(voice===null||voice===i))note(m,i,t0+event.at,event.dur*.92);
    });
  }catch{stop('音频无法启动。编辑与核对仍可用。');return;}
  $('stop').disabled=false;say(msg);
  function tick(){
    if(turn!==stamp)return;
    if(ac.currentTime-t0>=end+.035){stop('播放完成。');return;}
    frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
}
function clearScore(){
  score=null;won=false;$('feedback').hidden=true;$('next').hidden=true;
}
function progress(){
  const filled=draft.flat().filter(Number.isInteger).length, cadence=tail.filter(Boolean).length;
  $('submit').disabled=filled<8||cadence<2;
  $('progress').textContent='已填 '+filled+'/8 个声部音位，'+cadence+'/2 个原调终止位置。';
  $('a').disabled=$('b').disabled=index>0&&!reviewed;
  $('reference-note').textContent=index>0&&!reviewed?'先完成配法并核对；可试听你自己的声部，固定 A/B 示例暂时隐藏。':
    '两段示范的前半相同。A 随后回到原调；B 在新调继续准备并终止。听相同的临时到达怎样在后文得到不同解释。';
}
for(let i=0;i<4;i++){
  const row=make('div');row.className='dl-voice-row';
  row.append(make('span',VOICES[i]));
  for(let j=0;j<2;j++){
    const s=make('select');s.id='dl-note-'+j+'-'+i;s.setAttribute('aria-label',VOICES[i]+' · '+cols[j]);
    s.addEventListener('focus',()=>choose(j,i));s.addEventListener('change',()=>{
      stop();draft[j][i]=s.value===''?null:Number(s.value);clearScore();choose(j,i);progress();
    });
    editable[j][i]=s;row.append(s);
  }
  $('voices').append(row);
}
function reset(i){
  stop('试听时只播放你实际放入的音和结尾。');
  index=i;active=[0,0];reviewed=false;clearScore();
  const k=c();
  draft=i===0?guidedDraft(k):[Array(4).fill(null),Array(4).fill(null)];
  tail=['',''];
  $('case').textContent=(i===0?'配置引导':'独立主音化 '+i+'/'+(CASES.length-1))+' · '+k.home.name+' → '+targetChord(k).id+'（'+k.roman+'）';
  $('instruction').textContent=i===0?'草稿里改变了一个音，先听哪里卡住。'+k.hint:
    '换了原调与短暂目标。先找目标根音，再往上纯五度找它的属音，构造属七。听你的两列能不能解决，再接回原调。';
  for(let j=0;j<2;j++)for(let v=0;v<4;v++){
    const s=editable[j][v],[lo,hi]=RANGES[v];
    s.replaceChildren(new Option('— 空 —',''),...Array.from({length:hi-lo+1},(_,n)=>new Option(pitchName(lo+n,k),String(lo+n))));
    s.value=draft[j][v]==null?'':String(draft[j][v]);
  }
  const choices=cadencePalette(k);
  [0,1].forEach(j=>{$('tail-'+j).replaceChildren(new Option('请选择',''),...choices.map(ch=>new Option(ch.id+' · '+ch.tones.join('–'),ch.id)));});
  $('coach').setAttribute('aria-pressed',String(i===0));$('transfer').setAttribute('aria-pressed',String(i>0));
  $('transfer').disabled=!unlocked;choose(0,0);progress();
}
[0,1].forEach(j=>$('tail-'+j).addEventListener('change',()=>{stop();tail[j]=$('tail-'+j).value;clearScore();paint();progress();}));
$('draft-play').addEventListener('click',()=>play(makePhrase(c(),'draft',draft,tail),'播放原调、你的副属与解决，再播放你选的尾句。空位保持无声。'));
$('active-play').addEventListener('click',()=>{
  const voice=active[1];
  const events=draft.map((column,j)=>({at:j*.83,dur:.74,voices:column}));
  play(events,'正在独听 '+VOICES[voice]+' 的两端。',voice);
});
$('a').addEventListener('click',()=>play(makePhrase(c(),'brief'),'A：短暂到达侧站，结尾回原调。'));
$('b').addEventListener('click',()=>play(makePhrase(c(),'modulate'),'B：同样到侧站，接着在新调做前属、属、主的新终止。'));
$('stop').addEventListener('click',()=>stop('已停止。'));
$('mute').addEventListener('change',()=>stop($('mute').checked?'本场已静音。':'已取消本站静音。'));
$('coach').addEventListener('click',()=>{if(index>0)reset(0);});
$('transfer').addEventListener('click',()=>{if(index===0&&unlocked)reset(1);});
$('clear').addEventListener('click',()=>reset(index));
$('next').addEventListener('click',()=>{if(won&&index<CASES.length-1){reset(index+1);$('case').focus({preventScroll:true});}});
$('submit').addEventListener('click',()=>{
  if($('submit').disabled)return;
  stop();
  const k=c(),dom=appliedChord(k),target=targetChord(k);score=assess(k,draft,tail);
  reviewed=true;won=score.passed;
  if(won&&index===0){unlocked=true;$('transfer').disabled=false;}
  $('next').hidden=!(won&&index>0&&index<CASES.length-1);
  $('result').textContent=won?'副属解决正确，并已回原调':'首要问题见下方；可改单个声部重听';
  const move=(i)=>i<0?'未找到该和弦音':VOICES[i]+' '+pitchName(draft[0][i],k)+' → '+pitchName(draft[1][i],k);
  const domText='目标是 '+target.id+'；应用和弦 V⁷/'+k.roman+' 为 '+dom.id+'（'+dom.tones.join('–')+'）。';
  const texts=[
    (score.completeDominant&&score.completeTarget?'两个和弦的音组正确。':'检查两个音组；保持四声部齐全。')+domText,
    (score.lead?'临时导音正确上行：':'临时导音应上行半音：')+move(score.leadIndex)+'。',
    (score.seventhDown?'七音正确下行：':'七音应下行到目标三音：')+move(score.sevenIndex)+'（应'+(k.target.minor?'降两个':'降一')+'半音）。',
    score.bass&&score.order&&score.smooth?'低音走向、声部次序和跨度均满足本题。':'检查低音走向、相邻声部有没有交叉，以及每个声部的跨度（≤7 半音）。',
    (score.returnDom&&score.returnTonic?'确实回原调：':'尾句改用原调属七与主和弦：')+homeDominant(k).id+' → '+homeChord(k).id+'。比较 A 与 B 在这之后的终点。',
  ];
  $('result-items').replaceChildren(...texts.map(s=>make('li',s)));
  $('feedback').hidden=false;$('result').focus({preventScroll:true});progress();paint();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
window.addEventListener('pagehide',()=>stop());
reset(0);
