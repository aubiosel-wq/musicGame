import {CASES,AXES,emptyDraft,grade,makePlan,renderPcm} from './neapolitan-bridge-model.js';
import {createNeapolitanScene} from './neapolitan-bridge-scene.js';

const el=id=>document.getElementById('nb-'+id);
const press=(node,yes)=>node.setAttribute('aria-pressed',String(yes));
const root=el('app'),status=el('audio');
const info={
 structure:{name:'和弦工位',title:'选择和弦拼写',prompt:'比较两盘材料。降二级和弦的根音变了，但就算选对材料，也还没决定最低音。',grade:'和弦拼写'},
 seat:{name:'低音升降台',title:'确定最低声部',prompt:'决定要让根音还是三音站在整座桥的最低一层。试听计划会按这一选择安排声部。',grade:'最低声部'},
 path:{name:'上声部岔道',title:'安排最高声部到属和弦',prompt:'三条轨道到达同一个属和弦。看谁先到导音、谁经过中间一站，以及是否多留了原音。',grade:'上声部路线'},
};
const stageName={opening:'起点',arrangement:'准备和弦',approach:'过桥',dominant:'属和弦',tonic:'回到主和弦'};
const voiceName={bass:'低',tenor:'次中',alto:'中',soprano:'高'};
const scopes={mix:'四声部',upper:'最高声部'};
const SAMPLE_RATE=48000,blankNote='三处填完后可试听。',readyNote='点试听才发声。';
const roomState=item=>({item,station:'structure',draft:emptyDraft(),submission:null,first:null,heard:{mix:0,upper:0}});
const rooms=new Map(CASES.map(item=>[item.id,roomState(item)]));
let caseId='guide',epoch=0,ctx=null,currentPlayback=null,transportState='idle',renderedCase=null,plan=null;
const state=()=>rooms.get(caseId);
const busy=()=>transportState==='starting'||transportState==='playing';
const scene=createNeapolitanScene(el('stage'),el('frame'),{
 choose(id){
  if(id.startsWith('station-')){station(id.slice(8));return;}
  for(const field of AXES)if(id.startsWith('choice-'+field+'-')){
   choice(field,id.slice(('choice-'+field+'-').length));return;
  }
 },
 onMode(ok){el('fallback').hidden=ok;},
});

for(const id of rooms.keys())el(id).addEventListener('click',()=>changeCase(id));
for(const axis of AXES)el('station-'+axis).addEventListener('click',()=>station(axis));
for(const scope of Object.keys(scopes)){
 el('play-'+scope).addEventListener('click',event=>{if(event.isTrusted)void listen(scope);});
}
el('stop').addEventListener('click',()=>abort('已停止，未记为完整试听。'));
el('mute').addEventListener('change',()=>{
 const previous=busy(),yes=el('mute').checked;
 abort('静音或取消静音时，不保留正在进行的试听。');
 updateTransport(yes?'muted':previous?'stopped':'idle',yes?'静音已开启。草稿和判定仍可使用。':plan?readyNote:blankNote);
});
try{el('mute').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* Optional site preference. */}
el('assess').addEventListener('click',()=>{
 const row=state(),result=grade(caseId,row.draft);
 if(!result.ready)return;
 row.submission=result;row.first??=result;renderReceipt();
});
el('reset').addEventListener('click',()=>{
 const wasBusy=abort('已停止并清空本例。');
 rooms.set(caseId,roomState(state().item));el('hint').open=false;
 syncTransport(wasBusy,'已停止并清空本例。');render();
});
addEventListener('pagehide',()=>{
 abort('已离开，试听中止。');state().heard={mix:0,upper:0};updateTransport('idle',plan?readyNote:blankNote);
});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)abort('页面已隐藏，试听中止。');
});

function station(id){const row=state();if(!AXES.includes(id)||row.station===id)return;row.station=id;render();}
function options(axis){return state().item.choices[axis];}
function changeCase(id){
 if(caseId===id||!rooms.has(id))return;
 const wasBusy=abort('切换曲例，试听中止。');
 state().heard={mix:0,upper:0};caseId=id;state().heard={mix:0,upper:0};
 el('hint').open=false;syncTransport(wasBusy,'切换曲例，试听中止。');render();
}
function choice(field,id){
 const row=state();
 if(field!==row.station||!options(field).some(x=>x.id===id)||row.draft[field]===id)return;
 const wasBusy=abort('草稿已改动，旧试听中止。');
 row.draft={...row.draft,[field]:id};row.submission=null;row.heard={mix:0,upper:0};
 syncTransport(wasBusy,'草稿已改动，旧试听中止。');render();
}
function visibleControls(){
 if(renderedCase!==caseId){
  const rows=[];
  for(const axis of AXES){
   const group=document.createElement('div');
   group.className='nb-options';group.id='nb-options-'+axis;
   group.setAttribute('role','group');group.setAttribute('aria-label',info[axis].title);
   for(const option of options(axis)){
    const button=document.createElement('button');
    button.type='button';button.id='nb-choice-'+axis+'-'+option.id;
    Object.assign(button.dataset,{nbAxis:axis,nbValue:option.id});button.textContent=option.label;
    press(button,false);button.onclick=()=>choice(axis,option.id);group.append(button);
   }
   group.hidden=axis!==state().station;rows.push(group);
  }
  el('choices').replaceChildren(...rows);renderedCase=caseId;
 }
 const row=state();
 for(const axis of AXES){
  press(el('station-'+axis),row.station===axis);
  el('options-'+axis).hidden=row.station!==axis;
  for(const option of options(axis))press(el('choice-'+axis+'-'+option.id),row.draft[axis]===option.id);
 }
}
function renderReceipt(){
 const {first,submission}=state(),receipt=el('receipt');
 Object.assign(receipt.dataset,{state:submission?(submission.passed?'pass':'retry'):'idle',first:first?(first.passed?'pass':'retry'):''});
 el('grades').hidden=!submission;
 for(const axis of AXES){
  const field=el('grade-'+axis),ok=submission?.axes[axis];
  field.dataset.correct=ok===undefined?'':ok?'1':'0';
  field.textContent=submission?info[axis].grade+' · '+(ok?'相符':'请复核')+'。'+(submission.feedback?.[axis]||''):'';
 }
 el('first').hidden=!first;
 el('first').textContent=first?'首次完整提交：'+(first.passed?'通过':'需复核')+'。修改或换例不会改写这条结果。':'';
 el('feedback').textContent=!submission?(plan?'三处已填完，等待核对。':'三处填完后，才可核对当前曲例。'):
  submission.passed?'三处都与当前谱面的要求相符。试听可复核你实际写出的音列。':'回到标为「请复核」的工位。到达同一个属和弦，不代表过桥的过程一样。';
}
function renderScore(){
 const trace=el('trace');trace.hidden=!plan;el('score-empty').hidden=Boolean(plan);
 trace.replaceChildren(...(plan?.stages||[]).map(stage=>{
  const row=document.createElement('li'),name=document.createElement('small'),notes=document.createElement('div');
  Object.assign(row.dataset,{stage:stage.id,startMs:String(stage.startMs),endMs:String(stage.endMs)});
  name.textContent=stageName[stage.id];notes.className='nb-notes';
  for(const note of stage.notes){
   const span=document.createElement('span'),role=document.createElement('b');
   Object.assign(span.dataset,{voice:note.voice,midi:String(note.midi)});role.textContent=voiceName[note.voice];
   span.append(role,document.createTextNode(note.note));notes.append(span);
  }
  row.append(name,notes);return row;
 }));
}
function render(){
 const row=state();
 const {draft,item,station:s}=row;plan=makePlan(caseId,draft);
 Object.assign(root.dataset,{case:caseId,station:s},Object.fromEntries(AXES.map(axis=>[axis,draft[axis]||''])));
 for(const id of rooms.keys())press(el(id),id===caseId);
 visibleControls();
 el('hint').hidden=caseId!=='guide';
 el('desk-title').textContent=info[s].name;
 el('case-title').textContent=item.title;
 el('task').textContent=item.task;
 el('choice-title').textContent=info[s].title;
 el('prompt').textContent=info[s].prompt;
 for(const axis of AXES)el('draft-'+axis).textContent=options(axis).find(x=>x.id===draft[axis])?.label||'未放置';
 el('assess').disabled=!plan;
 for(const scope of Object.keys(scopes))el('play-'+scope).disabled=!plan;
 scene.render({draft,caseId,station:s});
 renderScore();renderReceipt();applyTransportFlags();
}
function applyTransportFlags(){
 const {heard}=state();
 Object.assign(status.dataset,{state:transportState,heard:String(Number(Boolean(heard.mix||heard.upper))),heardMix:String(heard.mix),heardUpper:String(heard.upper)});
}
function updateTransport(next,text,scope=''){
 transportState=next;status.dataset.scope=scope;applyTransportFlags();
 for(const id of Object.keys(scopes))press(el('play-'+id),id===scope&&busy());
 const stop=el('stop');
 if(!busy()&&document.activeElement===stop){
  const source=el('play-'+(scope||'mix'));(source.disabled?el('station-'+state().station):source).focus({preventScroll:true});
 }
 stop.disabled=!busy();status.textContent=text;
}
function syncTransport(wasBusy,message){
 const ready=AXES.every(axis=>state().draft[axis]);
 if(el('mute').checked)updateTransport('muted','静音已开启。草稿和判定仍可使用。');
 else updateTransport(wasBusy?'stopped':'idle',wasBusy?message:ready?readyNote:blankNote);
}
function deactivate(cut){
 const row=currentPlayback;currentPlayback=null;
 if(!row)return;
 row.source.removeEventListener('ended',row.handleEnd);
 if(cut)try{row.source.stop();}catch{/* already stopped or scheduling not completed */}
 try{row.source.disconnect();row.output.disconnect();}catch{/* partially connected */}
}
function abort(message){
 const was=busy(),scope=currentPlayback?.scope||status.dataset.scope;
 ++epoch;deactivate(true);
 if(was)updateTransport('stopped',message,scope);
 return was;
}
async function listen(scope){
 const draftPlan=plan,owner=state(),draft=owner.draft,ticket=++epoch;
 deactivate(true);
 if(el('mute').checked){updateTransport('muted','静音已开启，本次没有试听。');return;}
 if(!draftPlan||document.hidden)return;
 updateTransport('starting','准备试听：'+scopes[scope]+'。',scope);
 const owns=()=>ticket===epoch&&owner===state()&&owner.draft===draft&&!el('mute').checked&&!document.hidden;
 try{
  const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(!Audio)throw Error('Audio unavailable');
  if(!ctx||ctx.state==='closed'){
   const room=new Audio();ctx=room;
   room.addEventListener('statechange',()=>{
    if(currentPlayback?.context===room&&room.state!=='running')abort('音频时钟中断，未记为完整试听。');
   });
  }
  const room=ctx;if(room.state!=='running')await room.resume();
  if(!owns())return;
  if(room.state!=='running')throw Error('Audio context unavailable');
  const samples=renderPcm(draftPlan,SAMPLE_RATE,scope==='upper'?'soprano':'all');
  if(!samples.length)throw Error('Empty audition');
  const buffer=room.createBuffer(1,samples.length,SAMPLE_RATE);
  if(typeof buffer.copyToChannel==='function')buffer.copyToChannel(samples,0);else buffer.getChannelData(0).set(samples);
  const source=room.createBufferSource(),output=room.createGain(),start=room.currentTime+.045;
  const end=start+samples.length/SAMPLE_RATE;
  function handleEnd(event){
   if(!event.isTrusted||currentPlayback?.source!==source||!owns())return;
   if(room.state!=='running'||!Number.isFinite(room.currentTime)||room.currentTime+128/room.sampleRate<end){
    abort('音频播放中断，未记为完整试听。');return;
   }
   deactivate(false);owner.heard[scope]=1;
   updateTransport('ended',scopes[scope]+'已完整播放。试听不计分。',scope);
  }
  currentPlayback={scope,source,output,handleEnd,context:room};
  output.gain.value=.88;source.buffer=buffer;source.connect(output);output.connect(room.destination);
  source.addEventListener('ended',handleEnd,{once:true});source.start(start);
  updateTransport('playing','正在试听：'+scopes[scope]+'。',scope);
 }catch{
  if(ticket!==epoch)return;
  deactivate(true);updateTransport('unavailable','音频不可用。仍可用三处工位和显示的音列核对。',scope);
 }
}
syncTransport(false);render();
