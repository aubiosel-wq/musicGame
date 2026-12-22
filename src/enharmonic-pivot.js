import {AXES,CASES,emptyDraft,grade,makePlan,makePivotPlan,renderPcm} from './enharmonic-pivot-model.js';
import {createPivotScene} from './enharmonic-pivot-scene.js';

const el=id=>document.getElementById('ep-'+id);
const press=(node,yes)=>node.setAttribute('aria-pressed',String(yes));
const root=el('app'),status=el('audio');
const info={
 spelling:{name:'等音谱签',title:'决定枢纽的谱面拼写',prompt:'两种谱签在本例都驱动同样的四个实音。按工单要求选择功能相符的记法，而不是从孤立的音频猜拼写。',grade:'等音谱签'},
 path:{name:'四声部轨道',title:'给枢纽接上实际的后续',prompt:'选择声部线要接往哪一边。改谱签不会改变接法；路线才决定下一些实际音高。',grade:'四声部轨道'},
 confirmation:{name:'终止栈桥',title:'决定抵达以后如何继续',prompt:'把首次抵达和后续确认分开。如果只到第一站就停，后面的拍位会保留为空。',grade:'终止确认'},
};
const stageName={pivot:'同一实音枢纽','path-a':'解决第一站','path-b':'解决第二站',arrival:'首次抵达','confirm-a':'确认第 1 站','confirm-b':'确认第 2 站',close:'终止落点'};
const voiceName={bass:'低声部',tenor:'次中声部',alto:'中声部',soprano:'高声部'};
const scopes={pivot:'固定枢纽',draft:'完整草稿'};
const RATE=48000,readyNote='可以对照固定枢纽和完整草稿。',blankNote='可以先只听枢纽，三处填完后再听完整草稿。';
const blankHeard=()=>({pivot:0,draft:0});
const roomState=item=>({item,station:'spelling',draft:emptyDraft(),plan:null,submission:null,first:null,heard:blankHeard()});
const rooms=new Map(CASES.map(item=>[item.id,roomState(item)]));
const pivots=new Map(CASES.map(item=>[item.id,makePivotPlan(item.id)]));
let caseId='guide',epoch=0,ctx=null,currentPlayback=null,transportState='idle',renderedCase=null;
const state=()=>rooms.get(caseId);
const busy=()=>transportState==='starting'||transportState==='playing';
const scene=createPivotScene(el('stage'),el('frame'),{
 choose(id){
  if(id.startsWith('station-')){station(id.slice(8));return;}
  for(const field of AXES){
   const prefix='choice-'+field+'-';
   if(id.startsWith(prefix)){choice(field,id.slice(prefix.length));return;}
  }
 },
 onMode(ok){el('fallback').hidden=ok;},
});

for(const id of rooms.keys())el(id).addEventListener('click',()=>changeCase(id));
for(const axis of AXES)el('station-'+axis).addEventListener('click',()=>station(axis));
for(const scope of Object.keys(scopes))el('play-'+scope).addEventListener('click',event=>{if(event.isTrusted)void listen(scope);});
el('stop').addEventListener('click',()=>abort('已停止，未记为完整试听。'));
el('mute').addEventListener('change',()=>{
 const wasBusy=abort('静音设置已改变，试听中止。');
 syncTransport(wasBusy,'试听已取消。');
});
try{el('mute').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* Optional site preference. */}
el('assess').addEventListener('click',()=>{
 const row=state(),result=grade(caseId,row.draft);
 if(!result.ready||!row.plan)return;
 row.submission={result,plan:row.plan};row.first??=result;
 renderReceipt();
});
el('reset').addEventListener('click',()=>{
 const wasBusy=abort('已停止并清空本例。');
 rooms.set(caseId,roomState(state().item));el('hint').open=false;
 render();syncTransport(wasBusy,'已停止并清空本例。');
});
addEventListener('pagehide',()=>{
 abort('已离开，试听中止。');state().heard=blankHeard();syncTransport(false);
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)abort('页面已隐藏，试听中止。');});

function station(id){
 const row=state();if(!AXES.includes(id)||row.station===id)return;
 row.station=id;render();
}
function options(axis){return state().item.choices[axis];}
function changeCase(id){
 if(caseId===id||!rooms.has(id))return;
 const wasBusy=abort('切换曲例，试听中止。');
 state().heard=blankHeard();caseId=id;state().heard=blankHeard();el('hint').open=false;
 render();syncTransport(wasBusy,'切换曲例，试听中止。');
}
function choice(field,id){
 const row=state();
 if(field!==row.station||!options(field).some(x=>x.id===id)||row.draft[field]===id)return;
 const affected=status.dataset.scope==='draft';
 const wasBusy=affected&&abort('草稿已改动，旧试听中止。');
 row.draft={...row.draft,[field]:id};row.plan=makePlan(caseId,row.draft);row.submission=null;row.heard.draft=0;
 render();
 if(!busy()&&(affected||transportState==='idle'))syncTransport(wasBusy,'草稿已改动，旧试听中止。');
}
function visibleControls(){
 if(renderedCase!==caseId){
  const rows=AXES.map(axis=>{
   const group=document.createElement('div');group.className='ep-options';group.id='ep-options-'+axis;
   group.setAttribute('role','group');group.setAttribute('aria-label',info[axis].title);
   for(const option of options(axis)){
    const button=document.createElement('button');button.type='button';button.id='ep-choice-'+axis+'-'+option.id;
    Object.assign(button.dataset,{epAxis:axis,epValue:option.id});button.textContent=option.label;
    button.addEventListener('click',()=>choice(axis,option.id));group.append(button);
   }
   return group;
  });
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
 const {first,submission,plan}=state(),result=submission?.result,receipt=el('receipt');
 Object.assign(receipt.dataset,{state:result?(result.passed?'pass':'retry'):'idle',first:first?(first.passed?'pass':'retry'):''});
 el('grades').hidden=!result;
 for(const axis of AXES){
  const field=el('grade-'+axis),ok=result?.axes[axis];
  field.dataset.correct=ok===undefined?'':ok?'1':'0';
  field.textContent=result?info[axis].grade+' · '+(ok?'相符':'请复核')+'。'+(result.feedback?.[axis]||''):'';
 }
 el('first').hidden=!first;
 el('first').textContent=first?'首次完整提交：'+(first.passed?'通过':'需复核')+'。修改草稿不会改写这条结果。':'';
 el('feedback').textContent=!result?(plan?'三处已填完，等待核对。':'三处填完后，才可核对当前曲例。'):
  result.passed?'该谱签、实际路线和后续终止都与工单相符。':'回到标为「请复核」的工位。孤立音响、初次抵达、后续确认是不同证据。';
 renderScore(submission?.plan);
}
function renderScore(plan){
 el('result').hidden=!plan;el('score-empty').hidden=Boolean(plan);
 el('trace').replaceChildren(...(plan?.stages||[]).map(stage=>{
  const row=document.createElement('li'),name=document.createElement('small'),notes=document.createElement('div');
  Object.assign(row.dataset,{stage:stage.id,startMs:String(stage.startMs),endMs:String(stage.endMs)});
  name.textContent=stageName[stage.id];notes.className='ep-notes';
  for(const note of stage.notes){
   const span=document.createElement('span'),role=document.createElement('b');
   Object.assign(span.dataset,{voice:note.voice,midi:String(note.midi)});role.textContent=voiceName[note.voice];
   span.append(role,document.createTextNode(note.note));notes.append(span);
  }
  if(!stage.notes.length)notes.textContent='无再发音';
  row.append(name,notes);return row;
 }));
}
function render(){
 const {draft,item,station:s,plan}=state();
 Object.assign(root.dataset,{case:caseId,station:s},Object.fromEntries(AXES.map(axis=>[axis,draft[axis]||''])));
 for(const id of rooms.keys())press(el(id),id===caseId);
 visibleControls();el('hint').hidden=caseId!=='guide';
 el('desk-title').textContent=info[s].name;el('case-title').textContent=item.title;el('task').textContent=item.task;
 el('choice-title').textContent=info[s].title;el('prompt').textContent=info[s].prompt;
 for(const axis of AXES)el('draft-'+axis).textContent=options(axis).find(x=>x.id===draft[axis])?.label||'未放置';
 el('assess').disabled=!plan;el('play-draft').disabled=!plan;
 scene.render({draft,plan,choices:item.choices,station:s,pivot:pivots.get(caseId).stages[0].notes});renderReceipt();applyTransportFlags();
}
function applyTransportFlags(){
 const {heard}=state();
 Object.assign(status.dataset,{state:transportState,heard:String(Number(Boolean(heard.pivot||heard.draft))),heardPivot:String(heard.pivot),heardDraft:String(heard.draft)});
}
function updateTransport(next,text,scope=''){
 transportState=next;status.dataset.scope=scope;applyTransportFlags();
 for(const id of Object.keys(scopes))press(el('play-'+id),id===scope&&busy());
 const stop=el('stop');
 if(!busy()&&document.activeElement===stop){
  const button=el('play-'+(scope||'pivot'));(button.disabled?el('play-pivot'):button).focus({preventScroll:true});
 }
 stop.disabled=!busy();status.textContent=text;
}
function syncTransport(wasBusy,message){
 if(el('mute').checked)updateTransport('muted','静音已开启。草稿和核对仍可使用。');
 else updateTransport(wasBusy?'stopped':'idle',wasBusy?message:state().plan?readyNote:blankNote);
}
function deactivate(cut){
 const row=currentPlayback;currentPlayback=null;
 if(!row)return;
 row.source.removeEventListener('ended',row.handleEnd);
 if(cut)try{row.source.stop();}catch{/* Already stopped, or scheduling not completed. */}
 try{row.source.disconnect();row.output.disconnect();}catch{/* Partially connected. */}
}
function abort(message){
 const wasBusy=busy(),scope=currentPlayback?.scope||status.dataset.scope;
 ++epoch;deactivate(true);
 if(wasBusy)updateTransport('stopped',message,scope);
 return wasBusy;
}
async function listen(scope){
 const owner=state(),draft=owner.draft,ticket=++epoch,plan=scope==='pivot'?pivots.get(caseId):owner.plan;
 deactivate(true);
 if(el('mute').checked){updateTransport('muted','静音已开启，本次没有试听。');return;}
 if(!plan||document.hidden)return;
 updateTransport('starting','准备试听：'+scopes[scope]+'。',scope);
 const owns=()=>ticket===epoch&&owner===state()&&(scope==='pivot'||owner.draft===draft)&&!el('mute').checked&&!document.hidden;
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
  const samples=renderPcm(plan,RATE);
  if(!samples.length)throw Error('Empty audition');
  const buffer=room.createBuffer(1,samples.length,RATE);
  if(typeof buffer.copyToChannel==='function')buffer.copyToChannel(samples,0);else buffer.getChannelData(0).set(samples);
  const source=room.createBufferSource(),output=room.createGain(),start=room.currentTime+.045,end=start+samples.length/RATE;
  function handleEnd(event){
   if(!event.isTrusted||currentPlayback?.source!==source||!owns())return;
   if(room.state!=='running'||!Number.isFinite(room.currentTime)||room.currentTime+128/room.sampleRate<end){
    abort('音频播放中断，未记为完整试听。');return;
   }
   deactivate(false);owner.heard[scope]=1;updateTransport('ended',scopes[scope]+'已完整播放。试听不计分。',scope);
  }
  currentPlayback={scope,source,output,handleEnd,context:room};
  output.gain.value=.88;source.buffer=buffer;source.connect(output);output.connect(room.destination);
  source.addEventListener('ended',handleEnd,{once:true});source.start(start);
  updateTransport('playing','正在试听：'+scopes[scope]+'。',scope);
 }catch{
  if(ticket!==epoch)return;
  deactivate(true);updateTransport('unavailable','音频不可用。仍可填写工单，并在提交后核对实际音列。',scope);
 }
}
syncTransport(false);render();
