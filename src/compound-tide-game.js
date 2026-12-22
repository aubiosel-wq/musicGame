import {CASES,TICKS,take,grade,slotLabel,tickSec} from './compound-tide-model.js';
import {mountTide} from './compound-tide-scene.js';
const $=id=>document.getElementById('ct-'+id),make=(tag,t)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;return n;};
let index=0,marks=new Set(),heard=false,reviewed=false,passed=false,unlocked=false,audio,main,run=0,frame=0,nodes=[];
const c=()=>CASES[index];
const stage=mountTide($('canvas'),$('fallback'),toggle);
const buttons=[];
for(let row=0;row<2;row++){
 const field=make('fieldset'),legend=make('legend','第 '+(row+1)+' 小节 · 六个八分格'),grid=make('div');grid.className='ct-grid';
 for(let i=0;i<6;i++){
  const k=row*6+i,b=make('button',String(i+1));b.type='button';b.dataset.tick=String(k);b.setAttribute('aria-label',slotLabel(k));
  b.addEventListener('click',()=>toggle(k));b.addEventListener('keydown',evt=>{
   if(evt.key!=='ArrowLeft'&&evt.key!=='ArrowRight')return;evt.preventDefault();
   buttons[Math.max(row*6,Math.min(row*6+5,k+(evt.key==='ArrowRight'?1:-1)))].focus();
  });buttons.push(b);grid.append(b);
 }
 field.append(legend,grid);$('grids').append(field);
}
try{$('mute').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* storage unavailable */}
const say=t=>{$('audio').textContent=t;};
function stop(t){
 run++;cancelAnimationFrame(frame);
 for(const {o,g} of nodes){try{o.stop(audio?.currentTime||0);}catch{/* ended */}try{o.disconnect();g.disconnect();}catch{/* partial */}}
 nodes=[];$('stop').disabled=true;if(t)say(t);
}
async function listen(kind){
 stop();if($('mute').checked){say('本厅已静音；没有计入试听。');return;}
 const v=run;
 try{
  const C=window.AudioContext||window.webkitAudioContext;
  if(!audio||audio.state==='closed'){audio=new C();main=audio.createGain();main.gain.value=.78;main.connect(audio.destination);}
  if(audio.state!=='running')await audio.resume();
  if(v!==run)return;
  const t0=audio.currentTime+.079;
  for(const n of take(c(),kind,[...marks])){
   const when=t0+n.at,o=audio.createOscillator(),g=audio.createGain();
   o.type=n.type;o.frequency.value=n.hz;g.gain.setValueAtTime(.0001,when);g.gain.linearRampToValueAtTime(n.amp,when+.010);
   g.gain.exponentialRampToValueAtTime(.0001,when+n.dur);o.connect(g);g.connect(main);nodes.push({o,g});o.start(when);o.stop(when+n.dur+.004);
  }
  const msg={phrase:'素材：低层脉搏与旋律一起响。',marked:'原来的高声部叠上你的大拍；没有替你补点。',grid:'每小节六个完全均匀的细分，没有大拍标记。',triple:'同样六个细分，比较 3/4 的三个四分拍。',compound:'同样六个细分，比较 6/8 的两个附点四分拍。'};
  say(msg[kind]);$('stop').disabled=false;
  function tick(){if(v!==run)return;
   if(audio.currentTime>=t0+TICKS*tickSec(c())){
    if(kind==='phrase'){heard=true;draw();}
    stop('播放结束。');return;
   }
   frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
 }catch{if(v===run)stop('无法播放音频；原生标记仍可使用。');}
}
const readyForContrast=()=>passed&&index>0&&index===CASES.length-1;
function clearReview(){passed=false;$('feedback').hidden=true;$('next').hidden=true;$('contrast-handoff').hidden=true;}
function toggle(k){if(marks.has(k))marks.delete(k);else marks.add(k);clearReview();draw();}
function draw(){
 buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(marks.has(i))));
 stage.paint([...marks]);$('submit').disabled=!heard;
 $('duple').disabled=index>0&&!reviewed;
 $('progress').textContent='第一小节 '+[...marks].filter(n=>n<6).length+' 枚；第二小节 '+[...marks].filter(n=>n>=6).length+' 枚。'+(heard?' 已完整听过素材。':' 请听完整素材。');
}
function reset(i){
 stop('先听完整素材，区别底层拍点和上方的重音。');index=i;marks.clear();heard=false;reviewed=false;clearReview();
 $('case').textContent=(i===0?'引导听拍':'独立标记 '+i+'/'+(CASES.length-1))+' · '+c().name+'（大拍='+c().bpm+' BPM）';
 $('task').textContent=i===0?'每小节两个大拍，脚跟只落两次。两次之间听得到三个细分。先把「六个等距点」「3/4」与「6/8」放在同一长度里比较。':
   '这是新旋律、不同速度和音色。上方更响的音有时不在大拍上；先听较低的、更有规律的拍层，再在每小节放两枚。';
 $('coach').setAttribute('aria-pressed',String(i===0));$('transfer').setAttribute('aria-pressed',String(i>0));$('transfer').disabled=!unlocked;draw();
}
for(const [id,mode] of [['phrase','phrase'],['marked','marked'],['grid','grid'],['triple','triple'],['duple','compound']])$(id).addEventListener('click',()=>listen(mode));
$('stop').addEventListener('click',()=>stop('已停止，未播完的素材不计入。'));
$('mute').addEventListener('change',()=>stop($('mute').checked?'已静音。':'已取消静音。'));
$('clear').addEventListener('click',()=>{marks.clear();clearReview();draw();});$('coach').addEventListener('click',()=>{if(index)reset(0);});
$('transfer').addEventListener('click',()=>{if(!index&&unlocked)reset(1);});$('next').addEventListener('click',()=>{if(passed&&index<CASES.length-1){reset(index+1);$('case').focus({preventScroll:true});}});
const why={correct:'第 1、4 个八分位置是两个附点四分拍的起点。',triple:'这一排是 2+2+2，共三个四分拍，和 3/4 比较一致。',subdivision:'你标了六个细分；六个八分音不等于六个大拍。',count:'这一小节必须只有两个大拍标记。',phase:'数量对了，但落点需要在两个三格组的开头。'};
$('submit').addEventListener('click',()=>{
 if($('submit').disabled)return;const s=grade([...marks]);passed=s.passed;reviewed=true;
 if(!index&&passed){unlocked=true;$('transfer').disabled=false;}
 $('result').textContent=passed?'两小节都找到 3+3':'细分、拍号与重音再分开听';
 $('proof').replaceChildren(...s.bars.map((x,i)=>make('li','第 '+(i+1)+' 小节：'+why[x.code])));
 $('feedback').hidden=false;$('next').hidden=!(passed&&index>0&&index<CASES.length-1);
 $('contrast-handoff').hidden=!readyForContrast();draw();$('result').focus({preventScroll:true});
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
window.addEventListener('pagehide',()=>stop());reset(0);

const blindEntry=$('blind-open'), blindContinue=$('blind-continue'), blindArea=document.querySelector('#ctb-root'), baseView=$('base'), oldTag=$('original-tag');
const skipLink=document.querySelector('.ct-skip');
let blindBench=null, openingBlind=null, blindOpener=null;
const canOpenBlind=opener=>opener===blindEntry||(opener===blindContinue&&readyForContrast());
function restoreBase(restoreFocus=false){
 const opener=blindOpener;
 blindOpener=null;baseView.hidden=false;oldTag.hidden=false;
 for(const button of [blindEntry,blindContinue])button.setAttribute('aria-expanded','false');
 skipLink.href='#ct-transport';skipLink.textContent='跳到试听与标记';
 if(restoreFocus&&opener)(canOpenBlind(opener)?opener:blindEntry).focus();
 draw();
}
function closeBlind(restoreFocus=false){
 if(!blindBench||blindArea.hidden)return;
 blindBench.hide();restoreBase(restoreFocus);
}
async function openBlind(event){
 const opener=event.currentTarget;
 if(openingBlind||!blindArea.hidden||!canOpenBlind(opener))return;
 const request={};openingBlind=request;stop('已停止播放。');
 try{
  if(!blindBench){
   const {mountTideMetricContrast}=await import('./compound-tide-metric-contrast-game.js');
   if(openingBlind!==request||document.hidden||!canOpenBlind(opener))return;
   blindBench=mountTideMetricContrast(blindArea,{leave:()=>closeBlind(true)});
  }
  if(document.hidden)return;
  stop();baseView.hidden=true;oldTag.hidden=true;
  blindOpener=opener;opener.setAttribute('aria-expanded','true');
  skipLink.href='#ctb-controls';skipLink.textContent='跳到盲听试听与标记';
  blindBench.show();
 }catch {
  if(openingBlind!==request)return;
  blindBench?.hide();restoreBase();
  say('暂时不能打开盲听台；原练习仍可继续。');
 }finally{if(openingBlind===request)openingBlind=null;}
}
blindEntry.addEventListener('click',openBlind);blindContinue.addEventListener('click',openBlind);
function coldBlind(){openingBlind=null;closeBlind();blindBench?.resetVisit();}
window.addEventListener('pagehide',coldBlind);
window.addEventListener('pageshow',event=>{if(event.persisted)coldBlind();});
