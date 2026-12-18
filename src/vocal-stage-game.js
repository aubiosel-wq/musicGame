import { TEXTS, beatSeconds, frequency, makeDraft, rhythmPlan, assessText } from './vocal-stage-model.js';
import { mountVocalStage } from './vocal-stage-scene.js';

const $=(id)=>document.getElementById('vs-'+id);
const el={
  text:$('text-title'),premise:$('premise'),live:$('live'),syllables:$('syllables'),
  active:$('active'),length:$('length'),accent:$('accent'),rest:$('rest'),meters:$('meters'),
  submit:$('submit'),reset:$('reset'),example:$('example'),accompaniment:$('accompaniment'),
  mute:$('mute'),status:$('status'),feedback:$('feedback'),result:$('result'),checks:$('checks'),
};
const tabs=Array.from(document.querySelectorAll('[data-text]'));
const transport=Array.from(document.querySelectorAll('[data-play]'));
let mode='guided',text=TEXTS[mode],draft=makeDraft(text),active=0,unlocked=false;
let context,round,epoch=0;
try{el.mute.checked=JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted===true;}catch{/* session only */}
const scene=mountVocalStage(document.querySelector('.vs-canvas'),choose);
const say=(message)=>{el.status.textContent=message;};
function draw(plan=rhythmPlan(text,draft),playing=-1){
  scene.render({plan,active,playing});
  for(const b of el.syllables.querySelectorAll('[data-index]')) b.dataset.lit=String(Number(b.dataset.index)===playing);
}
function clearFeedback(){el.feedback.hidden=true;el.checks.replaceChildren();}
function stop(){
  epoch++;
  if(round){
    const old=round;round=null;old.timers.forEach(clearTimeout);
    const now=context.currentTime;
    old.master.gain.cancelScheduledValues(now);old.master.gain.setTargetAtTime(0,now,.012);
    for(const source of old.sources){try{source.stop(now+.06);}catch{/* ended */}}
    setTimeout(()=>old.master.disconnect(),112);
  }
  for(const button of transport)button.setAttribute('aria-pressed','false');
  el.live.textContent='待排演';draw();
}
function choose(index){
  if(!Number.isInteger(index)||index<0||index>=draft.length)return;
  if(round)stop();
  active=index;refresh();say('已选择第 '+(index+1)+' 个音节。');
}
function renderButtons(){
  el.syllables.replaceChildren(...text.tokens.map(({text:word},i)=>{
    const b=document.createElement('button');b.type='button';b.className='vs-button';b.dataset.index=String(i);
    const label=document.createElement('strong');label.textContent=word;label.lang='en';
    const setting=document.createElement('span');
    b.append(label,setting);b.addEventListener('click',()=>choose(i));return b;
  }));
}
function refresh(){
  const item=draft[active],plan=rhythmPlan(text,draft);
  el.active.textContent='音节 '+(active+1)+' · '+text.tokens[active].text;
  el.length.value=String(item.length);el.rest.value=String(item.rest);
  el.rest.disabled=active===draft.length-1;
  el.accent.checked=item.accent;
  el.meters.textContent='当前全句 '+plan.total/2+' 拍 · 每分钟 '+text.tempo+' 拍（含句内休止）';
  for(const b of el.syllables.querySelectorAll('[data-index]')){
    const index=Number(b.dataset.index),entry=draft[index];
    b.setAttribute('aria-pressed',String(index===active));
    b.querySelector('span').textContent=entry.length/2+' 拍'+(entry.accent?' · 强':'')+(entry.rest?' · 休':'');
    b.setAttribute('aria-label','选择第 '+(index+1)+' 个音节 '+text.tokens[index].text+'，'+entry.length/2+
      ' 拍'+(entry.accent?'，有力度强调':'')+(entry.rest?'，后休止 '+entry.rest/2+' 拍':''));
  }
  draw(plan);
}
function change(values,message){
  stop();clearFeedback();Object.assign(draft[active],values);refresh();say(message);
}
function select(name){
  if(!Object.hasOwn(TEXTS,name)||(name==='transfer'&&!unlocked))return;
  stop();clearFeedback();mode=name;text=TEXTS[name];draft=makeDraft(text);active=0;
  for(const b of tabs)b.setAttribute('aria-pressed',String(b.dataset.text===name));
  el.example.hidden=!text.example;
  el.text.textContent=text.english;el.premise.textContent=text.premise;
  renderButtons();refresh();say('准备就绪。可先听 A，再改写 B。');
}
async function activate(){
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)throw new Error('Audio unavailable');
  context??=new Audio({latencyHint:'interactive'});
  if(context.state!=='running')await context.resume();
  if(context.state!=='running')throw new Error('Playback blocked');
}
function tone(packet,where,at,duration,gainValue,type){
  const osc=context.createOscillator(),gain=context.createGain();
  osc.type=type;osc.frequency.value=where;
  gain.gain.setValueAtTime(.0001,at);
  gain.gain.exponentialRampToValueAtTime(gainValue,at+.022);
  gain.gain.exponentialRampToValueAtTime(gainValue*.48,at+duration*.64);
  gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
  osc.connect(gain).connect(packet.master);
  osc.start(at);osc.stop(at+duration+.017);
  packet.sources.push(osc);
  osc.addEventListener('ended',()=>{osc.disconnect();gain.disconnect();},{once:true});
}
async function play(kind){
  if(round?.kind===kind){stop();say('试听已停止。');return;}
  stop();
  if(el.mute.checked){say('本剧场已静音。请先取消静音。');return;}
  const version=epoch;
  try{
    await activate();
    if(version!==epoch)return;
    const settings=kind==='original'?text.base:kind==='example'?text.example:draft;
    if(!settings)return;
    const plan=rhythmPlan(text,settings),start=context.currentTime+.068,master=context.createGain();
    master.gain.value=.73;master.connect(context.destination);
    const packet=round={kind,master,timers:[],sources:[]};
    const name={original:'A · 等时原稿',draft:'B · 草稿',example:'引导示范'}[kind];
    el.live.textContent=name;draw(plan);
    for(const b of transport)b.setAttribute('aria-pressed',String(b.dataset.play===kind));
    for(const e of plan.events){
      const at=start+e.start*plan.seconds,dur=e.length*plan.seconds*.94;
      tone(packet,frequency(e.token.note),at,dur,e.accent?.245:.134,'triangle');
      tone(packet,frequency(e.token.note)*2,at,dur*.83,e.accent?.035:.012,'sine');
      packet.timers.push(setTimeout(()=>{
        if(round===packet){draw(plan,e.index);el.live.textContent=name+' · '+e.token.text;}
      },68+e.start*plan.seconds*1000));
      if(e.rest)packet.timers.push(setTimeout(()=>{
        if(round===packet){draw(plan,-1);el.live.textContent=name+' · 换气留白';}
      },68+e.stop*plan.seconds*1000));
    }
    if(el.accompaniment.checked){
      const chords=mode==='guided'?[[50,57,62],[45,52,57]]:[[53,60,65],[48,55,60]];
      for(let i=0;i<Math.ceil(plan.total/8);i++){
        const remaining=(plan.total-i*8)*plan.seconds;
        const at=start+i*beatSeconds(text)*4,dur=Math.min(remaining,beatSeconds(text)*3.9);
        for(const pitch of chords[i%chords.length])tone(packet,frequency(pitch),at,dur,.046,'sine');
      }
    }
    packet.timers.push(setTimeout(()=>{if(round===packet){stop();say('试听结束。');}}, (plan.total*plan.seconds+.20)*1000));
    say('正在播放 '+name+'。');
  }catch{
    if(version===epoch){stop();say('浏览器无法开启音频。仍可编辑及检验草稿。');}
  }
}
function grade(){
  stop();
  const result=assessText(text,draft);
  el.feedback.hidden=false;
  el.result.textContent=result.passed?'通过 · 台词与旋律相互支持':'继续排演 · 听看轻重与停连';
  el.checks.replaceChildren(...result.checks.map(({pass,label,detail})=>{
    const li=document.createElement('li');li.dataset.pass=String(pass);
    li.textContent=(pass?'通过：':'待调整：')+label+(!pass&&detail?'。'+detail:'');return li;
  }));
  if(result.passed&&mode==='guided'&&!unlocked){
    unlocked=true;tabs.find((b)=>b.dataset.text==='transfer').disabled=false;say('引导通过，已解锁新句子。');
  } else say(result.passed?'本次文本设置通过。':'评价已更新。');
  el.result.focus();
}
el.length.addEventListener('change',()=>change({length:Number(el.length.value)},'已调整音节时值。'));
el.rest.addEventListener('change',()=>{if(active<draft.length-1)change({rest:Number(el.rest.value)},'已调整音节后休止。');});
el.accent.addEventListener('change',()=>change({accent:el.accent.checked},'已调整音节力度。'));
el.accompaniment.addEventListener('change',()=>{stop();say(el.accompaniment.checked?'下次试听会有伴奏。':'下次只听音节音符。');});
el.mute.addEventListener('change',()=>{stop();say(el.mute.checked?'已静音。':'已取消静音。');});
el.submit.addEventListener('click',grade);el.reset.addEventListener('click',()=>select(mode));
for(const b of tabs)b.addEventListener('click',()=>select(b.dataset.text));
for(const b of transport)b.addEventListener('click',()=>play(b.dataset.play));
el.syllables.addEventListener('keydown',(event)=>{
  if(event.key!=='ArrowRight'&&event.key!=='ArrowLeft')return;
  event.preventDefault();
  const i=(active+draft.length+(event.key==='ArrowRight'?1:-1))%draft.length;
  choose(i);el.syllables.querySelector('[data-index="'+i+'"]').focus();
});
window.addEventListener('pagehide',stop);
select('guided');
