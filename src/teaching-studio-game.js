import {GUIDE,TRANSFERS,cleanConfig,groups,measure,verify,makePlayback} from './teaching-studio-model.js';
import {mountStudio} from './teaching-studio-scene.js';

const $=(part)=>document.getElementById('teach-'+part);
const canvas=$('canvas'), reduce=matchMedia('(prefers-reduced-motion: reduce)');
let mode='guide',trial=0,work=GUIDE,cuts=[],cursor=1,baseline=null,practice=null,post=null,passedGuide=false;
const reviewed=new Set();
let scene,audio,job,epoch=0,frame=0,step=-1,active=[];
let renderedSize=0;
const next=()=>TRANSFERS.findIndex(({id})=>!reviewed.has(id));
const coached=()=>mode==='guide';
const config=()=>cleanConfig(work,{cuts,tempo:$('tempo').value,demo:$('demo').value});
const status=(s)=>{$('status').textContent=s;};
const audioStatus=(s)=>{$('audio').textContent=s;};
try{$('mute').checked=JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted===true;}catch{/* optional */}
const names={reference:'听目标',baseline:'听第一次尝试',practice:'听辅助试练',retest:'听第二次尝试'};
function mount(){
  try{scene=mountStudio(canvas);}catch{scene=undefined;}
  canvas.hidden=!scene?.available;$('fallback').hidden=!!scene?.available;
}
mount();
function paint(){
  // Grouping structures are removed from the audible matched-condition retest.
  const controlTrial=job?.kind==='retest';
  scene?.render({
    size:work.size,cuts:controlTrial?[]:cuts,cursor:controlTrial?null:cursor,
    active:controlTrial?[]:active,step:controlTrial?-1:step,reduced:reduce.matches,
  });
}
function countText(m){
  return '命中 '+m.hits+'/'+m.total+'，漏 '+(m.total-m.hits)+'，多击 '+m.extras.length+
    '，命中点平均绝对偏差 '+(m.mean===null?'未测得':m.mean+' 毫秒');
}
function render(){
  const opts=config();
  $('scope').textContent=coached()?'指导案例':'迁移案例 '+(trial+1);
  $('case').textContent=work.title;
  $('target-desc').textContent='目标：'+work.size+'/8 · '+groups(work,work.goal).join('+')+
    '。本轮等时八分格每分钟 '+Math.round(60/work.step)+' 格。';
  $('guide').setAttribute('aria-pressed',String(coached()));
  $('transfer').setAttribute('aria-pressed',String(!coached()));
  $('transfer').disabled=!passedGuide||(coached()&&next()<0);
  $('next').hidden=coached()||!post||next()<0;
  const controlsReady=!!baseline;
  $('plan').disabled=!controlsReady;
  if(renderedSize!==work.size){
    renderedSize=work.size;
    $('cuts').replaceChildren(...Array.from({length:work.size},(_,i)=>{
      const b=document.createElement('button');b.type='button';b.dataset.at=i;b.textContent=i+1;
      b.addEventListener('click',()=>setCut(i));return b;
    }));
  }
  for(const b of $('cuts').children){
    const i=Number(b.dataset.at);
    b.disabled=!i||!controlsReady;
    b.setAttribute('aria-pressed',String(!i||opts.cuts.includes(i)));
    b.setAttribute('aria-label',i?'在第 '+(i+1)+' 格设组首':'第 1 格，固定组首');
  }
  $('current-groups').textContent=opts.cuts.length?'你的分组辅助：'+groups(work,[0,...opts.cuts]).join('+')+'。':'未加分组辅助；仍可用速度或示范。';
  $('rate').textContent=opts.tempo+'%';
  $('tempo').setAttribute('aria-valuetext','原速的 '+opts.tempo+'%');
  $('practice').disabled=!controlsReady||!$('feedback').value.trim();
  $('retest').disabled=!practice;
  for(const [kind,label] of Object.entries(names))$(kind).textContent=job?.kind===kind?'停止播放':label;
  $('baseline-report').hidden=!baseline;
  $('practice-report').hidden=!practice;
  $('verify-report').hidden=!post;
  if(baseline){
    const m=measure(work,baseline);
    const lost=m.rows.filter(({error})=>error===null).map(({bar,slot})=>'第 '+(bar+1)+' 小节第 '+(slot+1)+' 格');
    const extra=m.extras.map(({bar,slot})=>'第 '+(bar+1)+' 小节第 '+(slot+1)+' 格');
    $('baseline-report').textContent='第一次：'+countText(m)+'。'+
      (lost.length?' 漏击：'+lost.join('、')+'。':'')+(extra.length?' 多击：'+extra.join('、')+'。':'');
  }
  if(practice)$('practice-report').textContent='辅助试练：'+countText(measure(work,practice))+
    '。这是改变过条件的练习，不计为复测。';
  if(post){
    const compared=verify(work,baseline,post);
    $('verify-report').dataset.improved=String(compared.improved);
    $('verify-report').textContent='原速、撤除辅助：'+countText(compared.repeat)+'。第一次 '+compared.initial.hits+
      '/'+compared.initial.total+' 命中，多击 '+compared.initial.extras.length+'；第二次 '+compared.repeat.hits+
      '/'+compared.repeat.total+' 命中，多击 '+compared.repeat.extras.length+'。'+
      (compared.improved?'已观察到可比的改善。':'这次没有观察到可比的改善。可调整方案再试。');
  }
  paint();
}
function resetPractice(){
  if(job?.kind==='practice'||job?.kind==='retest')stop('修改方案后，正在播放的尝试已停止。');
  if(practice||post)status('方案已改变。请重新试练，再用原条件复测。');
  practice=post=null;
  render();
}
function setCut(i){
  if(!baseline||i<=0||i>=work.size)return;
  cursor=i;
  cuts=cuts.includes(i)?cuts.filter((v)=>v!==i):[...cuts,i].sort((a,b)=>a-b);
  resetPractice();
}
function change(nextMode,n=0){
  if(nextMode===mode&&(coached()||n===trial))return;
  if(nextMode==='transfer'&&(!passedGuide||!TRANSFERS[n]||reviewed.has(TRANSFERS[n].id)))return;
  stop();
  mode=nextMode;trial=n;work=coached()?GUIDE:TRANSFERS[n];cuts=[];cursor=1;
  baseline=practice=post=null;
  $('tempo').value=100;$('demo').value='none';$('feedback').value='';$('observe').value='';
  status('');audioStatus('先听目标与练习生的第一次尝试。');render();
}

function currentTime(){
  const s=audio.getOutputTimestamp?.(),n=performance.now();
  return s?.contextTime>0&&s.performanceTime>0&&Math.abs(n-s.performanceTime)<1000?
    s.contextTime+(n-s.performanceTime)/1000:audio.currentTime;
}
function tone(run,event){
  const {seat,time}=event,when=run.start+time;
  const sounds={clock:[[560,.036,.047,'sine']],teacher:[[795,.17,.098,'triangle'],[1350,.055,.063,'sine']],
    learner:[[355,.29,.12,'triangle'],[690,.078,.061,'sine']]};
  for(const [freq,peak,length,type] of sounds[seat]){
    const osc=audio.createOscillator(),g=audio.createGain();
    osc.type=type;osc.frequency.value=freq;
    g.gain.setValueAtTime(.0001,when);g.gain.exponentialRampToValueAtTime(peak,when+.007);
    g.gain.exponentialRampToValueAtTime(.0001,when+length);
    osc.connect(g).connect(run.buses[seat]);osc.start(when);osc.stop(when+length+.013);
    osc.addEventListener('ended',()=>{osc.disconnect();g.disconnect();},{once:true});run.sources.push(osc);
  }
}
function stop(text){
  epoch++;cancelAnimationFrame(frame);
  if(job){
    const {master,sources}=job;
    master.gain.cancelScheduledValues(audio.currentTime);master.gain.setTargetAtTime(0,audio.currentTime,.008);
    for(const o of sources)try{o.stop(audio.currentTime+.035);}catch{/* ended */}
    setTimeout(()=>master.disconnect(),75);
  }
  job=undefined;step=-1;active=[];
  if(text)audioStatus(text);render();
}
async function play(kind){
  if(job?.kind===kind){stop('已停止播放。');return;}
  if($('mute').checked){audioStatus('排练室已静音。可取消静音再听。');$('mute').focus();return;}
  if(kind==='practice'&&(!baseline||!$('feedback').value.trim()))return;
  if(kind==='retest'&&!practice)return;
  const c=config();
  stop();
  const token=++epoch;
  try{
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)throw new Error('Web Audio unavailable');
    audio??=new Audio({latencyHint:'interactive'});
    if(audio.state!=='running')await audio.resume();
    if(token!==epoch||$('mute').checked||document.hidden)return;
    if(audio.state!=='running')throw new Error('audio suspension');
    const master=audio.createGain();master.gain.value=.59;master.connect(audio.destination);
    const buses=Object.fromEntries(['clock','teacher','learner'].map((id,i)=>{
      if(typeof audio.createStereoPanner!=='function')return [id,master];
      const p=audio.createStereoPanner();p.pan.value=[0,-.32,.32][i];p.connect(master);return [id,p];
    }));
    const plan=makePlayback(work,c,kind),run={kind,master,buses,plan,start:audio.currentTime+.16,sources:[]};job=run;
    for(const event of plan.events)tone(run,event);
    audioStatus(({reference:'正在听目标拍组。',baseline:'正在听第一次尝试。',practice:'正在听你安排的辅助试练。',retest:'正在原速复测，已移除所有分组与示范提示。'})[kind]);
    render();
    function tick(){
      if(run!==job||token!==epoch)return;
      const elapsed=currentTime()-run.start;
      if(elapsed>=plan.duration){
        if(kind==='baseline')baseline=plan.take;
        if(kind==='practice'){practice=plan.take;post=null;}
        if(kind==='retest'){
          post=plan.take;
          const measurement=verify(work,baseline,post);
          if(coached()&&measurement.improved)passedGuide=true;
          if(!coached())reviewed.add(work.id);
          status(measurement.improved?(coached()?'同条件复测改善，已解锁下一案例。':'同条件复测改善。'):
            '这次没有可比的改善。试着换一个方案，而不是只放慢节拍。');
        }
        stop('播放完成。');return;
      }
      if(elapsed>=0&&!reduce.matches&&kind!=='retest'){
        step=Math.floor(elapsed/plan.step)%work.size;
        active=[...new Set(plan.events.filter((e)=>elapsed>=e.time&&elapsed-e.time<.13&&e.seat!=='clock').map((e)=>e.seat))];
        paint();
      }
      frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
  }catch{stop('未能播放声音。请检查浏览器音频支持后再做听辨。');}
}
$('guide').addEventListener('click',()=>change('guide'));
$('transfer').addEventListener('click',()=>{if(coached())change('transfer',next());});
$('next').addEventListener('click',()=>{if(!coached()&&post&&next()>=0)change('transfer',next());});
for(const kind of Object.keys(names))$(kind).addEventListener('click',()=>play(kind));
$('tempo').addEventListener('input',resetPractice);
$('demo').addEventListener('change',resetPractice);
$('feedback').addEventListener('input',render);
$('mute').addEventListener('change',()=>stop($('mute').checked?'排练室已静音。':'排练室声音已开启。'));
canvas.addEventListener('pointerup',(e)=>{
  if(e.button!==0||!baseline)return;
  const i=scene?.pick(e.clientX,e.clientY);if(i!=null)setCut(i);
});
canvas.addEventListener('keydown',(e)=>{
  if(!baseline||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
    cursor=Math.max(1,Math.min(work.size-1,cursor+(e.key==='ArrowRight'?1:-1)));paint();
  }else if(e.key==='Enter'||e.key===' ')setCut(cursor);
  else return;
  e.preventDefault();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&job)stop('离开页面后已停止播放。');});
window.addEventListener('pagehide',()=>{stop();scene?.dispose();});
window.addEventListener('pageshow',(e)=>{if(e.persisted){mount();render();}});
reduce.addEventListener?.('change',()=>{if(reduce.matches){step=-1;active=[];}paint();});
if($('mute').checked)audioStatus('排练室沿用学院静音设置。可在此单独开启。');
render();
