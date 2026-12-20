import { BRIEFS, SECTIONS, PANS, effectiveDb, dbGain, posName, shifted, noteName, pitchHz, setupFor, gradeStage } from './orchestra-stage-model.js';
import { mountOrchestraStage } from './orchestra-stage-scene.js';

const $=(id)=>document.getElementById('orch-'+id);
const el={
  brief:$('brief'),goal:$('goal'),hint:$('hint'),parts:$('parts'),active:$('active'),level:$('level'),
  levelValue:$('level-value'),shift:$('shift'),range:$('range'),seats:$('seats'),submit:$('submit'),
  status:$('status'),reset:$('reset'),result:$('result'),checks:$('checks'),feedback:$('feedback'),
  view:$('view-label'),mute:$('mute'),example:$('example'),
};
const tabs=Array.from(document.querySelectorAll('[data-brief]'));
const transport=Array.from(document.querySelectorAll('[data-play]'));
let mode='guided',brief=BRIEFS.guided,setup=setupFor(brief),active=0,unlocked=false;
let context,packet,generation=0;
const scene=mountOrchestraStage(document.querySelector('.orch-canvas'),chooseSeat);
const announce=(message)=>{el.status.textContent=message;};
try{el.mute.checked=JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted===true;}catch{/* local settings only */}

const draw=(version=setup,sounding=[])=>scene.render({setup:version,active,sounding});
function buttons(){
  for(const [i,section] of SECTIONS.entries()){
    const button=document.createElement('button');
    button.type='button';button.className='orch-button orch-part';
    button.dataset.section=String(i);button.style.setProperty('--section-color',section.color);
    const name=document.createElement('strong'),detail=document.createElement('span');
    name.textContent=section.label;button.append(name,detail);
    button.addEventListener('click',()=>{ if(active!==i){stop();active=i;refresh();} });
    el.parts.append(button);
  }
  for(let row=2;row>=0;row--)for(let seat=0;seat<4;seat++){
    const button=document.createElement('button');
    button.type='button';button.className='orch-button';button.dataset.seat=String(seat);button.dataset.row=String(row);
    const coord=document.createElement('span'),occupants=document.createElement('small');
    coord.textContent='ABCD'[seat]+(row+1);button.append(coord,occupants);
    button.addEventListener('click',()=>chooseSeat(seat,row));
    el.seats.append(button);
  }
}
function refresh(){
  const state=setup[active];
  el.active.textContent='编辑 '+SECTIONS[active].label;
  el.level.value=String(state.level);el.shift.value=String(state.shift);
  el.levelValue.value=state.level+' dB';
  el.level.setAttribute('aria-valuetext',state.level+' 分贝');
  const notes=shifted(brief,active,state.shift).filter((n)=>n!==null);
  el.range.textContent='本句音域 '+noteName(Math.min(...notes))+'–'+noteName(Math.max(...notes))+
    ' · '+posName(state)+' · 有效电平 '+effectiveDb(state)+' dB';
  for (const button of el.parts.querySelectorAll('button')){
    const i=Number(button.dataset.section),section=SECTIONS[i],p=setup[i];
    button.setAttribute('aria-pressed',String(i===active));
    button.querySelector('strong').textContent=section.label+(i===brief.lead?' · 主奏':'');
    button.querySelector('span').textContent=posName(p)+' · '+p.level+' dB';
  }
  for(const button of el.seats.querySelectorAll('button')){
    const row=Number(button.dataset.row),seat=Number(button.dataset.seat);
    const ids=setup.flatMap((s,i)=>s.row===row&&s.seat===seat?[i]:[]);
    button.setAttribute('aria-pressed',String(row===state.row&&seat===state.seat));
    const label=posName({row,seat}),names=ids.map((i)=>SECTIONS[i].label).join('、');
    button.setAttribute('aria-label','放置到 '+label+(names?'，当前 '+names:'，空座'));
    button.querySelector('small').textContent=ids.length>1?'叠座':ids.length?SECTIONS[ids[0]].short:'空';
  }
  draw();
}
function clearFeedback(){el.feedback.hidden=true;el.checks.replaceChildren();}
function stop(){
  generation++;
  if(packet){
    const old=packet;packet=null;old.timers.forEach(clearTimeout);
    const now=context.currentTime;
    old.master.gain.cancelScheduledValues(now);old.master.gain.setTargetAtTime(0,now,.011);
    for(const source of old.sources){try{source.stop(now+.045);}catch{/* source already stopped */}}
    setTimeout(()=>old.master.disconnect(),105);
  }
  for(const button of transport)button.setAttribute('aria-pressed','false');
  el.view.textContent='舞台上的草稿';draw();
}
function mutate(change,notice){
  stop();clearFeedback();Object.assign(setup[active],change);refresh();announce(notice);
}
function chooseSeat(seat,row){
  if(!Number.isInteger(seat)||seat<0||seat>3||!Number.isInteger(row)||row<0||row>2)return;
  mutate({seat,row},SECTIONS[active].label+' · '+posName({seat,row})+'。');
}
function select(name){
  if(!Object.hasOwn(BRIEFS,name)||(name==='transfer'&&!unlocked))return;
  stop();clearFeedback();mode=name;brief=BRIEFS[name];setup=setupFor(brief);active=brief.lead;
  for (const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.brief===mode));
  el.brief.textContent=brief.title;el.goal.textContent=brief.goal;
  el.hint.textContent=brief.hint??'';el.hint.hidden=!brief.hint;el.example.hidden=!brief.example;
  refresh();announce('准备就绪。先听 A，再安排你的 B。');
}

// Simplified spectra, different attacks and independent stereo/level buses.
const settings=[
  {partials:[[1,.62],[2,.20],[3,.12],[5,.06]],attack:.048,hold:.63},
  {partials:[[1,.83],[2,.11],[3,.06]],attack:.031,hold:.50},
  {partials:[[1,.69],[2,.20],[3,.08],[4,.03]],attack:.078,hold:.60},
  {partials:[[1,.72],[2,.15],[3,.09],[4,.04]],attack:.067,hold:.72},
];
async function activate(){
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)throw new Error('Audio unavailable');
  context??=new Audio({latencyHint:'interactive'});
  if(context.state!=='running')await context.resume();
  if(context.state!=='running')throw new Error('Audio blocked');
}
function noteSound(round,index,pitch,at,duration,bus){
  const instrument=settings[index],env=context.createGain();
  env.connect(bus);
  env.gain.setValueAtTime(.0001,at);
  env.gain.exponentialRampToValueAtTime(.49,at+instrument.attack);
  env.gain.exponentialRampToValueAtTime(.49*instrument.hold,at+duration*.54);
  env.gain.exponentialRampToValueAtTime(.0001,at+duration+.08);
  let count=instrument.partials.length;
  for(const [partial,amplitude] of instrument.partials){
    const osc=context.createOscillator(),level=context.createGain();
    osc.type='sine';osc.frequency.value=pitchHz(pitch)*partial;level.gain.value=amplitude;
    osc.connect(level).connect(env);
    osc.start(at);osc.stop(at+duration+.10);round.sources.push(osc);
    osc.addEventListener('ended',()=>{osc.disconnect();level.disconnect();if(!--count)env.disconnect();},{once:true});
  }
}
async function audition(kind){
  if(packet?.kind===kind){stop();announce('试听已停止。');return;}
  stop();
  if(el.mute.checked){announce('本厅已静音。请先取消静音。');return;}
  const version=generation;
  try{
    await activate();
    if(version!==generation)return;
    const rendition=kind==='original'?brief.initial:kind==='reference'?brief.example:setup;
    const order=kind==='solo'?[active]:[0,1,2,3];
    const master=context.createGain();master.gain.value=.74;master.connect(context.destination);
    const round=packet={kind,timers:[],sources:[],master};
    const beat=60/brief.tempo,start=context.currentTime+.064;
    const tracks=rendition.map(({shift},i)=>shifted(brief,i,shift));
    for(const i of order){
      const pan=context.createStereoPanner?.(),gain=context.createGain();
      gain.gain.value=dbGain(effectiveDb(rendition[i]));
      if(pan){pan.pan.value=PANS[rendition[i].seat];gain.connect(pan).connect(master);}
      else gain.connect(master);
      tracks[i].forEach((pitch,step)=>{
        if(pitch!==null)noteSound(round,i,pitch,start+step*beat,beat*(i===1?.81:.94),gain);
      });
    }
    const title={original:'A · 原始布局',draft:'B · 草稿布局',solo:'独听 '+SECTIONS[active].label,reference:'引导示范'}[kind];
    el.view.textContent=title;draw(rendition);
    for(const b of transport)b.setAttribute('aria-pressed',String(b.dataset.play===kind));
    announce('正在播放 '+title+'。');
    for(let step=0;step<8;step++){
      round.timers.push(setTimeout(()=>{if(packet===round)draw(rendition,order.filter((i)=>tracks[i][step]!==null));},64+step*beat*1000));
    }
    round.timers.push(setTimeout(()=>{if(packet===round){stop();announce('试听结束。');}},(8*beat+.18)*1000));
  }catch{
    if(version===generation){stop();announce('浏览器无法播放音频。仍可换座与提交。');}
  }
}
function grade(){
  stop();const result=gradeStage(brief,setup);
  el.feedback.hidden=false;
  el.result.textContent=result.passed?'通过 · 合奏层次清楚':'继续调整 · 有待解决的声部关系';
  el.checks.replaceChildren(...result.checks.map(({pass,label,detail})=>{
    const li=document.createElement('li');li.dataset.pass=String(pass);
    li.textContent=(pass?'通过：':'待调整：')+label+(!pass&&detail?'。'+detail:'');return li;
  }));
  if(result.passed&&mode==='guided'&&!unlocked){
    unlocked=true;tabs.find((b)=>b.dataset.brief==='transfer').disabled=false;announce('晨曲通过，晚风已解锁。');
  }else announce(result.passed?'本轮任务通过。':'任务评价已更新。');
  el.result.focus();
}
el.level.addEventListener('input',()=>mutate({level:Number(el.level.value)},'已调整 '+SECTIONS[active].label+' 的音量。'));
el.shift.addEventListener('change',()=>mutate({shift:Number(el.shift.value)},'已调整 '+SECTIONS[active].label+' 的音区。'));
el.mute.addEventListener('change',()=>{stop();announce(el.mute.checked?'已静音。':'已取消静音。');});
el.submit.addEventListener('click',grade);el.reset.addEventListener('click',()=>select(mode));
for(const button of tabs)button.addEventListener('click',()=>select(button.dataset.brief));
for(const button of transport)button.addEventListener('click',()=>audition(button.dataset.play));
window.addEventListener('pagehide',stop);
buttons();select('guided');

const changeEntry=document.querySelector('#pcw-open'), changeRoot=document.querySelector('#pcw-root');
const oldStage=document.querySelector('#orch-base'), oldSkip=document.querySelector('.orch-skip');
let changeBench=null,loadingChange=false,changeRevision=0;
function closeChangeBench(wantsFocus=false){
 changeRevision++;
 if(!changeBench||changeRoot.hidden)return;
 changeBench.hide();oldStage.hidden=false;
 changeEntry.setAttribute('aria-expanded','false');
 oldSkip.href='#orch-console';oldSkip.textContent='跳到配器控件';
 if(wantsFocus)changeEntry.focus();
 draw();
}
changeEntry.addEventListener('click',async()=>{
 if(loadingChange||!changeRoot.hidden)return;
 const ticket=++changeRevision;loadingChange=true;stop();
 try{
  if(!changeBench){
   const {mountPercussionChangeWalk}=await import('./percussion-change-walk-game.js');
   changeBench=mountPercussionChangeWalk(changeRoot,{back:()=>closeChangeBench(true)});
  }
  if(document.hidden||ticket!==changeRevision)return;
  oldStage.hidden=true;changeEntry.setAttribute('aria-expanded','true');
  oldSkip.href='#pcw-transport';oldSkip.textContent='跳到换位试听';
  changeBench.show({visualOnly:el.mute.checked});
 }catch{
  closeChangeBench();oldStage.hidden=false;changeEntry.focus();
  announce('暂时无法打开打击席；现有配器练习仍可继续。');
 }finally{loadingChange=false;}
});
function coldChangeBench(){closeChangeBench();changeBench?.resetVisit();}
addEventListener('pagehide',coldChangeBench);
addEventListener('pageshow',event=>{if(event.persisted)coldChangeBench();});
