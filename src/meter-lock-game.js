import {SCENARIOS,regroup,scoredAudio,previewAudio,reviewAudio,gradeRoom} from './meter-lock-model.js';
import {mountMeterLock} from './meter-lock-scene.js';
import {createAudioEventClock} from './timing-calibration-model.js';
const get=id=>document.getElementById('ml-'+id),media=window.matchMedia('(prefers-reduced-motion: reduce)');
const canvas=get('canvas'),handle=get('hit'),status=get('status'),report=get('report'),list=get('events'),count=get('count');
let mode='guide',sc=SCENARIOS[mode],split=sc.before,last=null,first=null,active=null,pending=false,flash=false,seq=0;
let audio=null,out=null,sounds=new Set(),roundTimer=0,flashTimer=0;
const clock=createAudioEventClock(()=>audio);
const formatted=n=>n>=0?'+'+n+' ms':n+' ms';
function say(s,k=''){status.textContent=s;status.dataset.state=k;}
function paint(){
 const armed=active?.kind==='score';
 canvas.dataset.mlSpeech='no-target-cues';canvas.dataset.mlMotion=media.matches?'reduced':'full';
 handle.dataset.captured=String(flash&&!media.matches);handle.dataset.open=String(last?.pass===true);
 const caption=armed?'正式联锁，不显示目标拍点':'五格桥面 · 已布置 '+split+'+'+(5-split);
 if(get('stage-note').textContent!==caption)get('stage-note').textContent=caption;
 scene.render({split,armed,open:last?.pass===true,reduced:media.matches,flash});
}
function controls(){
 const busy=pending||Boolean(active);
 for(const x of ['split-2','split-3','preview-old','preview-new','start','review'])get(x).disabled=busy;
 get('stop').disabled=!busy;
 handle.setAttribute('aria-disabled',String(active?.kind!=='score'));
 get('preview-new').hidden=mode==='transfer'&&!first;
 get('review').hidden=mode==='transfer'?!first:!last;
 get('review-note').textContent=mode==='transfer'&&!first?'首次完成后开放带答案的复盘音频。':'完整得分以无提示正式联锁为准，复盘闸响不计分。';
}
function renderResult(){
 list.replaceChildren();get('reference').textContent='';report.dataset.state=last?.pass?'pass':last?'retry':'';
 if(!last){report.textContent='尚无当前回执。'+(first?'迁移首轮已保留。':'');controls();paint();return;}
 const {hit,targets,missed,repeated,extras,overflow,pass,sources}=last;
 const early=extras.filter(e=>e.reason==='early').length,duplicate=extras.filter(e=>e.reason==='duplicate').length;
 report.textContent=(pass?'闸桥开启。':'闸桥保持锁定。')+'到位 '+hit+'/'+targets.length+' · 漏入 '+missed+' · 重复窗口 '+repeated+' · 多入 '+(extras.length+overflow)+
  (mode==='transfer'?(last===first?'。这是首轮。':'。复盘不覆盖首轮 '+first.hit+'/'+first.targets.length+'。'):'。');
 for(const t of targets){
  const item=document.createElement('li');item.dataset.mark=t.state;
  item.textContent='新组第 '+t.bar+' 小节第 '+t.group+' 主拍：'+(t.state==='hit'?'到位 '+formatted(t.offsets[0]):t.state==='missed'?'漏入':'重复 '+t.offsets.map(formatted).join(' / '));
  list.append(item);
 }
 get('reference').textContent='多入明细：过早 '+early+'、同窗重复 '+duplicate+'、其他窗外 '+(extras.length-early-duplicate+overflow)+'。计时取自'+
  (sources.length===1&&sources[0]==='output'?'浏览器输出时钟':sources.length===1?'浏览器音频时钟回退':sources.length?'浏览器混合计时':'无输入')+'，未校准实体设备。';
 controls();paint();
}
function stop(){
 ++seq;clearTimeout(roundTimer);clearTimeout(flashTimer);flash=false;
 for(const o of sounds){try{o.stop();}catch{}}
 sounds.clear();active=null;pending=false;controls();paint();
}
function choose(k){
 if(active||pending||split===k)return;
 split=k;last=null;count.textContent='';
 for(const id of [2,3])get('split-'+id).setAttribute('aria-pressed',String(id===k));
 say(k===sc.after?'已装好新接缝。现在可启动正式联锁。':'当前接缝还不是工单要求的新分组。',k===sc.after?'':'retry');
 renderResult();
}
function setup(){
 sc=SCENARIOS[mode];split=sc.before;last=null;first=null;count.textContent='';
 for(const k of ['guide','transfer'])get(k).setAttribute('aria-pressed',String(k===mode));
 for(const k of [2,3])get('split-'+k).setAttribute('aria-pressed',String(k===split));
 get('code').textContent=sc.code+' / 5/8 / 八分音符 ≈ '+Math.round(60/sc.step)+' / 分';
 get('title').textContent=sc.name;
 get('brief').textContent='两小节预备 '+sc.before+'+'+(5-sc.before)+'，切换为 '+sc.after+'+'+(5-sc.after)+'。从新组第 '+(sc.entryBar+1)+' 小节第 '+(sc.entryGroup+1)+' 主拍开始，保持到第四小节结束。';
 say('先切换接缝，再听旧组预备。');
 renderResult();
}
const scene=mountMeterLock(canvas,choose,register);
if(!scene.available){canvas.hidden=true;get('fallback').hidden=false;}
for(const k of [2,3])get('split-'+k).addEventListener('click',()=>choose(k));
for(const k of ['guide','transfer'])get(k).addEventListener('click',()=>{if(k!==mode){stop();mode=k;setup();}});
function oscillate(event,start){
 const t=start+event.at,o=audio.createOscillator(),g=audio.createGain();
 o.type=event.type;o.frequency.setValueAtTime(event.pitch,t);
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(event.gain,t+.008);
 g.gain.exponentialRampToValueAtTime(.0001,t+event.length-.006);
 g.gain.linearRampToValueAtTime(0,t+event.length);o.connect(g).connect(out);
 o.onended=()=>sounds.delete(o);sounds.add(o);o.start(t);o.stop(t+event.length);
}
async function launch(token){
 const score=token==='score',before=token==='old',demo=token==='review';
 if(active||pending)return;
 if(score&&split!==sc.after){say('正式联锁须先装好指定的新接缝。','retry');return;}
 if(mode==='transfer'&&!first&&!score&&!before)return;
 const mine=++seq;pending=true;controls();
 const trial=sc,savedSplit=split;
 if(score){last=null;count.textContent='已记录 0 次';renderResult();}
 say('准备音频。');
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw new Error('Web Audio unavailable');
  if(!audio){audio=new Audio();out=audio.createGain();out.gain.value=.83;out.connect(audio.destination);}
  if(audio.state!=='running'){await audio.resume();clock.markResume(audio);}
  if(seq!==mine)return;
  const plan=score?scoredAudio(trial):demo?reviewAudio(trial):previewAudio(trial,before?trial.before:trial.after);
  const start=audio.currentTime+.15;
  for(const e of plan.events)oscillate(e,start);
  active={kind:token,start,plan,trial,split:savedSplit,taps:[],overflow:0,sources:new Set()};pending=false;controls();paint();
  say(score?'计时联锁进行中。先听旧组，不要在预备拍扣闸。':demo?'正在回放参考闸响，不记录输入。':'正在试听分组，不计分。');
  if(score)handle.focus({preventScroll:true});
  const finish=()=>{
   if(seq!==mine||!active)return;
   const remain=active.start+active.plan.duration-clock.read().seconds;
   if(remain>.015){roundTimer=window.setTimeout(finish,Math.max(31,remain*1000));return;}
   const run=active;stop();
   if(score){
    last={...gradeRoom(run.trial,run.taps,{split:run.split,overflow:run.overflow}),sources:[...run.sources]};
    if(mode==='transfer'&&!first)first=last;
    say(last.pass?'联锁成立，闸桥开启。':'闸桥未开，请查看逐拍回执。',last.pass?'':'retry');renderResult();
   }else say(demo?'参考回放结束，不计分。':'分组试听结束。');
  };
  roundTimer=window.setTimeout(finish,(start+plan.duration-audio.currentTime+.022)*1000);
 }catch{
  if(seq!==mine)return;
  stop();say('无法启动实际音频，本轮没有计分。','retry');
 }
}
function register(event){
 const run=active;if(run?.kind!=='score')return;
 const timestamp=clock.read(event),time=timestamp.seconds-run.start;
 if(!Number.isFinite(time))return;
 // An armed round captures even premature presses; the grader treats all out-of-window presses as stray.
 if(run.taps.length<120)run.taps.push({time});else run.overflow++;
 run.sources.add(timestamp.source);
 count.textContent='已记录 '+(run.taps.length+run.overflow)+' 次';
 if(!media.matches){flash=true;paint();clearTimeout(flashTimer);flashTimer=window.setTimeout(()=>{flash=false;paint();},113);}
}
handle.addEventListener('pointerdown',e=>{
 if(e.button!==0||e.isPrimary===false||active?.kind!=='score')return;
 e.preventDefault();handle.focus({preventScroll:true});register(e);
});
const isStrikeKey=e=>[' ','Spacebar','Enter'].includes(e.key);
handle.addEventListener('keydown',e=>{
 if(!isStrikeKey(e))return;
 e.preventDefault();if(!e.repeat)register(e);
});
// Some browsers still synthesize a button click from Space release after a canceled
// keydown. Cancel that default at its source; don't debounce real separate strikes
// or discard a standalone non-pointer activation.
handle.addEventListener('keyup',e=>{if(isStrikeKey(e))e.preventDefault();});
handle.addEventListener('click',e=>{if(e.detail===0)register(e);});
for(const [k,t]of [['preview-old','old'],['preview-new','new'],['start','score'],['review','review']])get(k).addEventListener('click',()=>void launch(t));
get('stop').addEventListener('click',()=>{stop();count.textContent='';say('已停止，未生成新回执。');});
media.addEventListener?.('change',paint);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(active||pending)){stop();count.textContent='';say('页面隐藏，本轮未计分。');}});
window.addEventListener('pagehide',stop);
setup();
