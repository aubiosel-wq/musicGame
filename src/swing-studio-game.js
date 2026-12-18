import {BEATS,CASES,TOLERANCE,label,ratio,plan,take,grade,snap} from './swing-studio-model.js';
import {mountSwing} from './swing-studio-scene.js';
const $=id=>document.getElementById('sw-'+id),el=(tag,t)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;return n;};
const c=()=>CASES[index],percent=p=>Number((p*100).toFixed(1))+'%';
let index=0,active=0,phases=Array(BEATS).fill(null),scored=null,heard=false,unlocked=false,passed=false;
let audio,master,serial=0,raf=0,nodes=[];
const visual=mountSwing($('canvas'),$('fallback'),{onPlace:set,onSelect:select});
try{$('mute').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* storage unavailable */}
const status=s=>{$('audio').textContent=s;};
function stop(s){
  serial++;cancelAnimationFrame(raf);raf=0;
  for(const {o,g} of nodes){try{o.stop(audio?.currentTime||0);}catch{/* ended */}try{o.disconnect();g.disconnect();}catch{/* partial setup */}}
  nodes=[];$('stop').disabled=true;if(s)status(s);
}
async function ensure(){
  const A=window.AudioContext||window.webkitAudioContext;if(!A)throw Error('unavailable');
  if(!audio||audio.state==='closed'){audio=new A();master=audio.createGain();master.gain.value=.82;master.connect(audio.destination);}
  if(audio.state!=='running')await audio.resume();
  if(audio.state!=='running')throw Error('suspended');
}
function note(e,at){
  const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=e.hz;o.type=e.shape;
  g.gain.setValueAtTime(.0001,at);g.gain.linearRampToValueAtTime(e.amp,at+.008);g.gain.exponentialRampToValueAtTime(.0001,at+e.dur);
  o.connect(g);g.connect(master);nodes.push({o,g});o.start(at);o.stop(at+e.dur+.004);
}
async function listen(mode,only=null){
  stop();
  if($('mute').checked){status('本场已静音；没有计入试听。');return;}
  const t=serial;
  try{await ensure();}catch{if(t===serial)status('无法启动音频，仍可编辑轨道，但听辨未计入。');return;}
  if(t!==serial)return;
  const events=take(c(),mode,phases,only),start=audio.currentTime+.080,end=events.at(-1).at+events.at(-1).dur;
  try{for(const e of events)note(e,start+e.at);}catch{stop('音频无法播放。');return;}
  $('stop').disabled=false;
  status((mode==='straight'?'均分':mode==='target'?'目标':'我的轨道')+' · '+(only===null?'正播放两小节；拍点和响度固定。':'正试听 '+label(only)+' 及下一个固定拍点。'));
  function tick(){
    if(t!==serial)return;
    if(audio.currentTime>=start+end+.026){
      if(mode==='target'&&only===null){heard=true;progress();}
      stop('播放结束。');return;
    }
    raf=requestAnimationFrame(tick);
  }
  raf=requestAnimationFrame(tick);
}
const boxes=Array.from({length:BEATS},(_,i)=>{
  const b=el('button');b.type='button';b.dataset.beat=String(i);
  b.addEventListener('click',()=>select(i));$('beats').append(b);return b;
});
function select(i){active=i;render();}
function clearReview(){scored=null;passed=false;$('feedback').hidden=true;$('next').hidden=true;}
function set(i,p){active=i;phases[i]=snap(p);clearReview();render();}
function progress(){
  const done=phases.filter(p=>p!==null).length;
  $('submit').disabled=done!==BEATS||!heard;
  $('progress').textContent='已放 '+done+'/'+BEATS+' 个反拍；'+(heard?'已完整听过目标。':'尚未完整听完目标。');
}
function render(){
  boxes.forEach((b,i)=>{
    b.setAttribute('aria-pressed',String(i===active));b.setAttribute('aria-label',label(i)+'：'+(phases[i]===null?'未放反拍':percent(phases[i])));
    b.replaceChildren(el('small',String(Math.floor(i/4)+1)+' · '+String(i%4+1)),el('strong',phases[i]===null?'＋':percent(phases[i])));
  });
  const p=phases[active];
  $('current').textContent=label(active)+' · 反拍在拍内的位置';
  $('position').value=String((p??.50)*100);
  $('position').setAttribute('aria-valuetext',p===null?'未放；移动后才算录入':percent(p));
  $('value').textContent=p===null?'该拍没有放上反拍。':percent(p)+' · 长短比约 '+ratio(p).toFixed(2)+':1。';
  $('remove').disabled=p===null;
  visual.paint({active,phases,scored});progress();
}
function enter(i){
  stop('先比较均分与目标。音量、拍柱与两小节长度保持固定。');
  index=i;active=0;phases=Array(BEATS).fill(null);heard=false;clearReview();
  $('case').textContent=(i===0?'长–短引导':'独立匹配 '+i+'/'+(CASES.length-1))+' · '+c().name+' / '+c().bpm+' BPM';
  const ms=Math.round(60000/c().bpm*TOLERANCE);
  $('task').textContent=(i===0?'引导目标每拍都是精确 2:1：反拍在拍长约 66.7% 处。把小车推到那附近，比较两套音。':
    '独立段换了速度和音色。各拍围绕长–短模型略有差别，不能一律放在同一位置。先听完整目标，再逐拍对照。')+
    ' 每拍允许偏差 ±4.3% 拍长（约 ±'+ms+' ms）。';
  $('coach').setAttribute('aria-pressed',String(i===0));$('transfer').setAttribute('aria-pressed',String(i>0));$('transfer').disabled=!unlocked;
  render();
}
$('position').addEventListener('input',e=>set(active,Number(e.target.value)/100));
$('earlier').addEventListener('click',()=>set(active,(phases[active]??.5)-.01));
$('later').addEventListener('click',()=>set(active,(phases[active]??.5)+.01));
$('remove').addEventListener('click',()=>{phases[active]=null;clearReview();render();});
$('reset').addEventListener('click',()=>{stop();phases.fill(null);active=0;clearReview();render();});
for(const k of ['straight','target','draft'])$(k).addEventListener('click',()=>listen(k));
$('target-beat').addEventListener('click',()=>listen('target',active));
$('draft-beat').addEventListener('click',()=>listen('draft',active));
$('stop').addEventListener('click',()=>stop('已停止，未完整播放的目标不计入。'));
$('mute').addEventListener('change',()=>stop($('mute').checked?'已静音。':'已取消静音。'));
$('coach').addEventListener('click',()=>{if(index)enter(0);});$('transfer').addEventListener('click',()=>{if(!index&&unlocked)enter(1);});
$('next').addEventListener('click',()=>{if(passed&&index<CASES.length-1){enter(index+1);$('case').focus({preventScroll:true});}});
$('submit').addEventListener('click',()=>{
  if($('submit').disabled)return;
  scored=grade(c(),plan(c(),phases));passed=scored.passed;
  if(passed&&!index){unlocked=true;$('transfer').disabled=false;}
  $('next').hidden=!(passed&&index>0&&index<CASES.length-1);
  $('result').textContent=passed?'八拍反拍都在容差内':'目标匹配 '+scored.hits+'/'+BEATS+' 拍';
  $('checks').replaceChildren(...scored.results.map((r,i)=>{
    const d=r.delta,grade=r.correct?'在容差内':d<0?'偏早':'偏晚';
    return el('li',label(i)+'：'+grade+'。你放在 '+percent(r.input)+'，目标 '+percent(c().target[i])+'。');
  }),el('li','检查拍柱和总长：'+(scored.lock?'所有拍点保持等距。':'拍点或小节总长不匹配。')));
  $('feedback').hidden=false;render();$('result').focus({preventScroll:true});
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
window.addEventListener('pagehide',()=>stop());
enter(0);
