import {AXES,CASES,emptyDraft,grade,makePlan,makeReferencePlan,renderPcm} from './movement-percussion-handoff-model.js';
import {createMovementScene} from './movement-percussion-handoff-scene.js';

const el=id=>document.getElementById('mp-'+id);
const app=el('app'),status=el('audio'),playback=el('playback');
const press=(node,on)=>node.setAttribute('aria-pressed',String(on));
const specs={
 handoff:{name:'交接踏板',legend:'摆放交接踏板',prompt:'按同一条脚步时间线，选学生席位从哪一格接手。',grade:'交接时点'},
 pattern:{name:'学生击点',legend:'挑选学生击点卡',prompt:'比较起音所在的分格。分格数不等于击打数，击打数相同也不等于节奏相同。',grade:'击点位置'},
 support:{name:'示范退场',legend:'安排示范者何时退出',prompt:'中性的踏步脉冲可以继续；示范者的实际敲击是另一条轨。',grade:'独立作答'},
};
const tracks={pulse:'步点脉冲',demonstrator:'教师示范',percussion:'学生打击'};
const scopes={
 reference:{label:'听固定预备',name:'固定预备',source:'all'},
 draft:{label:'听全班草稿',name:'全班草稿',source:'all'},
 pulse:{label:'只听步点',name:tracks.pulse,source:'pulse'},
 demonstrator:{label:'只听教师',name:tracks.demonstrator,source:'demonstrator'},
 percussion:{label:'只听学生',name:tracks.percussion,source:'percussion'},
};
const trackIds=Object.keys(tracks),scopeIds=Object.keys(scopes),RATE=48000;
const noHeard=()=>Object.fromEntries(scopeIds.map(id=>[id,0]));
const rowFor=item=>({item,station:'handoff',draft:emptyDraft(),plan:null,submission:null,first:null,heard:noHeard()});
const byCase=new Map(CASES.map(item=>[item.id,rowFor(item)]));
const reference=new Map(CASES.map(item=>[item.id,makeReferencePlan(item.id)]));
let caseId='guide',renderedCase=null,ctx=null,current=null,epoch=0,transport='idle';
const row=()=>byCase.get(caseId),busy=()=>transport==='starting'||transport==='playing';
const idleNote='可以先听固定预备。填完三处后解锁草稿分听。';
const scene=createMovementScene(el('stage'),el('frame'),{
 choose(id){
  if(id.startsWith('station-')){ station(id.slice(8));return; }
  for(const axis of AXES){
   const prefix='choice-'+axis+'-';
   if(id.startsWith(prefix)){ choose(axis,id.slice(prefix.length));return; }
  }
 },
 onMode(ok){el('fallback').hidden=ok;},
});

for(const id of scopeIds){
 const button=document.createElement('button');button.type='button';
 button.id='mp-play-'+id;button.textContent=scopes[id].label;press(button,false);playback.append(button);
 button.addEventListener('click',e=>{if(e.isTrusted)void listen(id);});
}
const stop=document.createElement('button');stop.type='button';stop.id='mp-stop';stop.textContent='停止';stop.disabled=true;
stop.addEventListener('click',()=>abort('已停止，未记为完整试听。'));playback.append(stop);
const muteLabel=document.createElement('label'),mute=document.createElement('input');
muteLabel.className='mp-mute';mute.type='checkbox';mute.id='mp-mute';muteLabel.append(mute,' 静音');playback.append(muteLabel);
try{mute.checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* Optional site preference. */}
mute.addEventListener('change',()=>{
 const cut=abort('静音设置已改变，试听中止。');
 syncTransport(cut,'旧试听已取消。');
});
for(const id of byCase.keys())el(id).addEventListener('click',()=>switchCase(id));
for(const id of AXES)el('station-'+id).addEventListener('click',()=>station(id));
el('assess').addEventListener('click',()=>{
 const owner=row(),result=grade(caseId,owner.draft);
 if(!result.ready||!owner.plan)return;
 owner.submission={result,plan:owner.plan};owner.first??=result;
 renderReceipt();
});
el('reset').addEventListener('click',()=>{
 const cut=abort('清空本例，试听已停止。');
 byCase.set(caseId,rowFor(row().item));
 el('hint').open=false;render();syncTransport(cut,'清空本例，试听已停止。');
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)abort('页面已隐藏，试听中止。');});
addEventListener('pagehide',()=>{
 abort('已离开教室，试听中止。');row().heard=noHeard();syncTransport(false);
});

function switchCase(id){
 if(caseId===id||!byCase.has(id))return;
 const cut=abort('切换工单，试听已中止。');
 row().heard=noHeard();caseId=id;row().heard=noHeard();
 el('hint').open=false;render();syncTransport(cut,'切换工单，试听已中止。');
}
function station(id){
 const owner=row();if(!AXES.includes(id)||id===owner.station)return;
 owner.station=id;render();
}
function choose(axis,id){
 const owner=row();
 if(owner.station!==axis||!owner.item.choices[axis].some(choice=>choice.id===id)||owner.draft[axis]===id)return;
 const affects=status.dataset.scope!==''&&status.dataset.scope!=='reference';
 const cut=affects&&abort('草稿已改动，旧试听已中止。');
 owner.draft={...owner.draft,[axis]:id};
 owner.plan=makePlan(caseId,owner.draft);owner.submission=null;
 for(const key of scopeIds)if(key!=='reference')owner.heard[key]=0;
 render();
 if(!busy()&&(affects||transport==='idle'))syncTransport(cut,'草稿已改动，旧试听已中止。');
}
function placeControls(){
 const {item,station:s,draft}=row();
 if(renderedCase!==caseId){
  const groups=AXES.map(axis=>{
   const group=document.createElement('div');group.className='mp-options';group.id='mp-options-'+axis;
   group.setAttribute('role','group');group.setAttribute('aria-label',specs[axis].legend);
   for(const option of item.choices[axis]){
    const button=document.createElement('button');
    button.id='mp-choice-'+axis+'-'+option.id;button.type='button';button.textContent=option.label;
    button.dataset.mpAxis=axis;button.dataset.mpValue=option.id;
    button.addEventListener('click',()=>choose(axis,option.id));group.append(button);
   }
   return group;
  });
  el('choices').replaceChildren(...groups);renderedCase=caseId;
 }
 for(const axis of AXES){
  press(el('station-'+axis),axis===s);el('options-'+axis).hidden=axis!==s;
  for(const option of item.choices[axis])press(el('choice-'+axis+'-'+option.id),draft[axis]===option.id);
 }
}
function renderReceipt(){
 const {first,submission,plan}=row(),result=submission?.result,receipt=el('receipt');
 Object.assign(receipt.dataset,{state:result?(result.passed?'pass':'retry'):'idle',first:first?(first.passed?'pass':'retry'):''});
 el('grades').hidden=!result;
 for(const axis of AXES){
  const line=el('grade-'+axis),ok=result?.axes[axis];
  line.dataset.correct=ok===undefined?'':ok?'1':'0';
  line.textContent=result?specs[axis].grade+' · '+(ok?'相符':'请复核')+'。'+(result.feedback?.[axis]||''):'';
 }
 el('first').hidden=!first;
 el('first').textContent=first?'首次完整提交：'+(first.passed?'通过':'需复核')+'。更改当前草稿不会改写这条结果。':'';
 el('feedback').textContent=!result?(plan?'三处已填完，等待核对。':'三处写完后，才可核对当前工单。'):
  result.passed?'交接点、学生击点与独立段都符合工单。':'回到标为「请复核」的工位。分开核对进入、击点与教师是否仍在示范。';
 renderTrace(submission?.plan);
}
function renderTrace(plan){
 const result=el('result'),trace=el('trace');
 result.hidden=!plan;el('score-empty').hidden=Boolean(plan);
 if(!plan){delete result.dataset.entrySlot;delete result.dataset.durationMs;delete result.dataset.percussionEntrySlot;trace.replaceChildren();return;}
 Object.assign(result.dataset,{entrySlot:String(plan.entrySlot),durationMs:String(plan.durationMs),percussionEntrySlot:String(plan.percussionEntrySlot??plan.events.find(event=>event.track==='percussion')?.slot??'')});
 trace.replaceChildren(...trackIds.map(id=>{
  const item=document.createElement('li'),label=document.createElement('small'),positions=document.createElement('p');
  const slots=plan.events.filter(event=>event.track===id).map(event=>event.slot);
  item.dataset.actor=id;item.dataset.slots=slots.join(',');
  label.textContent=tracks[id];positions.className='mp-places';
  positions.textContent=slots.length?slots.map(n=>n+1).join('、'):'无起音';
  item.append(label,positions);return item;
 }));
}
function render(){
 const {item,station:s,draft,plan}=row();
 Object.assign(app.dataset,{case:caseId,station:s},Object.fromEntries(AXES.map(axis=>[axis,draft[axis]||''])));
 for(const id of byCase.keys())press(el(id),id===caseId);
 el('hint').hidden=caseId!=='guide';
 el('desk-title').textContent=specs[s].name;el('case-title').textContent=item.title;
 el('task').textContent=item.meter+' · '+item.tempo+'。'+item.task;
 el('choice-title').textContent=specs[s].legend;el('prompt').textContent=specs[s].prompt;
 placeControls();
 for(const axis of AXES)el('draft-'+axis).textContent=item.choices[axis].find(choice=>choice.id===draft[axis])?.label||'未放置';
 el('assess').disabled=!plan;
 for(const id of scopeIds)el('play-'+id).disabled=id!=='reference'&&!plan;
 const prep=reference.get(caseId);
 const movement=prep.events.filter(event=>event.track==='demonstrator').map(event=>event.slot+1);
 el('reference-grid').textContent='可读动作线：预备从第 1 格计，示范动作出现在第 '+movement.join('、')+' 格。每拍分 '+item.groupEvery+' 格。';
 scene.render({item,station:s,draft,plan,reference:prep});renderReceipt();heardFlags();
}
function heardFlags(){
 const {heard}=row();
 status.dataset.state=transport;status.dataset.heard=String(+Object.values(heard).some(Boolean));
 for(const id of scopeIds)status.dataset['heard'+id[0].toUpperCase()+id.slice(1)]=String(heard[id]);
}
function updateTransport(next,message,scope=''){
 transport=next;status.dataset.scope=scope;heardFlags();
 for(const id of scopeIds)press(el('play-'+id),busy()&&scope===id);
 if(!busy()&&document.activeElement===stop){
  const prev=el('play-'+(scope||'reference'));(prev.disabled?el('play-reference'):prev).focus({preventScroll:true});
 }
 stop.disabled=!busy();status.textContent=message;
}
function syncTransport(cut,message){
 if(mute.checked)updateTransport('muted','静音开启。仍可填写和核对草稿。');
 else updateTransport(cut?'stopped':'idle',cut?message:row().plan?'草稿已就绪，可对照混合与单轨。':idleNote);
}
function clear(cut){
 const active=current;current=null;
 if(!active)return;
 active.source.removeEventListener('ended',active.ended);
 if(cut)try{active.source.stop();}catch{/* Native source may already have stopped. */}
 try{active.source.disconnect();active.gain.disconnect();}catch{/* May be partially connected. */}
}
function abort(message){
 const cut=busy(),scope=current?.scope??status.dataset.scope;
 ++epoch;clear(true);
 if(cut)updateTransport('stopped',message,scope);
 return cut;
}
async function listen(scope){
 const owner=row(),draft=owner.draft,isReference=scope==='reference';
 const plan=isReference?reference.get(caseId):owner.plan,ticket=++epoch;
 clear(true);
 if(mute.checked){updateTransport('muted','静音开启，本次没有试听。');return;}
 if(!plan||document.hidden)return;
 const label=scopes[scope].name;
 updateTransport('starting','准备试听：'+label+'。',scope);
 const owns=()=>ticket===epoch&&row()===owner&&!document.hidden&&!mute.checked&&(isReference||owner.draft===draft);
 try{
  const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(!Audio)throw new Error('Audio unavailable');
  if(!ctx||ctx.state==='closed'){
   const clock=new Audio();ctx=clock;
   clock.addEventListener('statechange',()=>{
    if(current?.clock===clock&&clock.state!=='running')abort('音频时钟中断，未记为完整试听。');
   });
  }
  const clock=ctx;if(clock.state!=='running')await clock.resume();
  if(!owns())return;
  if(clock.state!=='running')throw new Error('Clock did not resume');
  const samples=renderPcm(plan,RATE,scopes[scope].source);
  if(!samples.length)throw new Error('Empty audio timeline');
  const buffer=clock.createBuffer(1,samples.length,RATE);
  if(typeof buffer.copyToChannel==='function')buffer.copyToChannel(samples,0);else buffer.getChannelData(0).set(samples);
  const source=clock.createBufferSource(),gain=clock.createGain(),start=clock.currentTime+.045,end=start+buffer.duration;
  function ended(event){
   if(!event.isTrusted||current?.source!==source||!owns())return;
   if(clock.state!=='running'||!Number.isFinite(clock.currentTime)||clock.currentTime+128/clock.sampleRate<end){
    abort('音频播放中断，未记为完整试听。');return;
   }
   clear(false);owner.heard[scope]=1;updateTransport('ended',label+'已完整播放。试听不计分。',scope);
  }
  current={scope,clock,source,gain,ended};
  gain.gain.value=.88;source.buffer=buffer;source.connect(gain);gain.connect(clock.destination);
  source.addEventListener('ended',ended,{once:true});source.start(start);
  updateTransport('playing','正在试听：'+label+'。',scope);
 }catch{
  if(ticket!==epoch)return;
  clear(true);updateTransport('unavailable','音频不可用。仍可填写工单，并在提交后检查实际起音。',scope);
 }
}
syncTransport(false);render();
