import {AXES,CASES,emptyDraft,grade,makePlan,makeReferencePlan,renderPcm} from './horn-stop-studio-model.js';
import {createHornScene} from './horn-stop-studio-scene.js';

const el=id=>document.getElementById('hs-'+id);
const root=el('app'),status=el('audio');
const press=(node,yes)=>node.setAttribute('aria-pressed',String(yes));
const stationInfo={
 hand:{name:'喇叭口手位',label:'选喇叭口手位',lead:'看号口遮挡范围，再选工单要求的音色。常规开音也保持日常右手位置。',grade:'手位与音色'},
 finger:{name:'指法升降台',label:'预置指法对应的谱音',lead:'升降台只选通常手位下对应该指法的谱音。它不是实音，也不表示阀门编号。',grade:'实音与参考对齐'},
 prediction:{name:'预测发声',label:'判断接收端会听到什么',lead:'把你的预测标在固定参考线的上面、旁边或下面。可以先试听，再选关系。',grade:'实音关系判断'},
};
const scopeLabel={reference:'目标实音',draft:'参考和草稿'};
const SAMPLE_RATE=48000;
const blankHeard=()=>({reference:0,draft:0});
const makeRoom=item=>({item,station:'hand',draft:emptyDraft(),heard:blankHeard(),first:null,submission:null});
const rooms=new Map(CASES.map(item=>[item.id,makeRoom(item)]));
let caseId='guide',renderedCase=null,draftPlan=null,ctx=null,epoch=0,playing=null,transport='idle';
const owner=()=>rooms.get(caseId);
const busy=()=>transport==='starting'||transport==='playing';
const idleText=()=>makePlan(caseId,owner().draft)?'点试听听参考，或比较你的草稿。':'只听参考可直接开始。选手位和指法后可以比较。';
const scene=createHornScene(el('stage'),el('frame'),{
 choose(id){
  if(id.startsWith('station-'))selectStation(id.slice(8));
  else for(const a of AXES){
   const prefix='choice-'+a+'-';
   if(id.startsWith(prefix)){selectChoice(a,id.slice(prefix.length));break;}
  }
 },
 onMode(ok){el('fallback').hidden=ok;},
});

for(const key of rooms.keys())el(key).addEventListener('click',()=>selectCase(key));
for(const a of AXES)el('station-'+a).addEventListener('click',()=>selectStation(a));
for(const s of Object.keys(scopeLabel))el('play-'+s).addEventListener('click',e=>{if(e.isTrusted)void listen(s);});
el('stop').addEventListener('click',()=>abort('已手动停止；本次不记完整试听。'));
el('mute').addEventListener('change',()=>{
 const muted=el('mute').checked;
 abort('试听已取消。');
 showAudio(muted?'muted':'idle',muted?'静音开启。仍可填写和核对工单。':idleText());
});
try{el('mute').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* Optional setting. */}

el('assess').addEventListener('click',()=>{
 const row=owner(),report=grade(caseId,row.draft);
 if(!report.ready)return;
 row.submission={report,plan:makePlan(caseId,row.draft)};
 row.first??=report;
 renderGrades();
});
el('reset').addEventListener('click',()=>{
 abort('当前工单已清空，试听中止。');
 rooms.set(caseId,makeRoom(owner().item));
 el('hint').open=false;render();syncAudio();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)abort('页面隐藏，试听中止。');});
addEventListener('pagehide',()=>{
 abort('离开排练台，试听中止。');
 owner().heard=blankHeard();syncAudio();
});

function selectCase(id){
 if(id===caseId||!rooms.has(id))return;
 const cut=abort('切换工单，试听中止。');
 owner().heard=blankHeard();caseId=id;owner().heard=blankHeard();
 el('hint').open=false;render();
 if(cut&&!el('mute').checked)showAudio('stopped','切换工单，试听中止。');else syncAudio();
}
function selectStation(id){
 if(!AXES.includes(id)||id===owner().station)return;
 owner().station=id;render();
}
function selectChoice(field,id){
 const row=owner();
 if(row.station!==field||!row.item.choices[field].some(option=>option.id===id)||row.draft[field]===id)return;
 const audible=field!=='prediction';
 const cut=audible&&abort('手位或指法已改动，旧试听中止。');
 row.draft={...row.draft,[field]:id};row.submission=null;
 if(audible)row.heard=blankHeard();
 render();
 if(audible){
  if(cut&&!el('mute').checked)showAudio('stopped','手位或指法已改动，旧试听中止。');else syncAudio();
 }
}

function renderChoices(){
 const row=owner();
 if(renderedCase!==caseId){
  const groups=AXES.map(axis=>{
   const group=document.createElement('div');
   group.className='hs-options';group.id='hs-options-'+axis;
   group.setAttribute('role','group');group.setAttribute('aria-label',stationInfo[axis].label);
   for(const choice of row.item.choices[axis]){
    const b=document.createElement('button');b.type='button';
    b.id='hs-choice-'+axis+'-'+choice.id;b.textContent=choice.label;
    b.dataset.hsAxis=axis;b.dataset.hsValue=choice.id;
    b.addEventListener('click',()=>selectChoice(axis,choice.id));group.append(b);
   }
   return group;
  });
  el('choices').replaceChildren(...groups);renderedCase=caseId;
 }
 for(const a of AXES){
  press(el('station-'+a),row.station===a);
  el('options-'+a).hidden=row.station!==a;
  for(const choice of row.item.choices[a])press(el('choice-'+a+'-'+choice.id),row.draft[a]===choice.id);
 }
}
function renderGrades(){
 const {submission,first,draft}=owner();
 const report=submission?.report,firstState=first?(first.passed?'pass':'retry'):'';
 Object.assign(el('receipt').dataset,{state:report?(report.passed?'pass':'retry'):'idle',first:firstState});
 el('grades').hidden=!report;
 for(const a of AXES){
  const field=el('grade-'+a),ok=report?.axes[a];
  field.dataset.correct=ok===undefined?'':ok?'1':'0';
  field.textContent=report?stationInfo[a].grade+' · '+(ok?'相符':'请复核')+'。'+report.feedback[a]:'';
 }
 const after=el('result');after.hidden=!report;
 if(report){
  const plan=submission.plan,delta=plan.output.midi-owner().item.concert.midi;
  after.dataset.midi=String(plan.output.midi);after.dataset.relation=plan.output.relation;
  after.textContent='本草稿模型实音：'+plan.output.note+'（'+(delta===0?'与参考同高':(delta>0?'高':'低')+Math.abs(delta)+' 半音')+'）。';
 }else{
  delete after.dataset.midi;delete after.dataset.relation;after.textContent='';
 }
 el('feedback').textContent=report?(report.passed?'三处都符合这张工单。换到下一张时，重新检查音色和补偿方向。':
  '回到标为「请复核」的工位：音高对上、音色正确、预测对上不是同一件事。'):
  AXES.every(a=>draft[a])?'三处已填完，等待核对。':'三处选完后，可核对草稿。';
 el('first').hidden=!first;
 el('first').textContent=first?'首次完整提交：'+(first.passed?'通过':'需复核')+'。改动草稿不会改写首次结果。':'';
}
function render(){
 const row=owner(),{item,draft,station}=row;
 draftPlan=makePlan(caseId,draft);
 Object.assign(root.dataset,{case:caseId,station},Object.fromEntries(AXES.map(a=>[a,draft[a]||''])));
 for(const key of rooms.keys())press(el(key),key===caseId);
 el('case-title').textContent=item.title;
 el('task').textContent=item.task;
 el('written').textContent=item.written.note;el('target').textContent=item.concert.note;
 el('hint').hidden=caseId!=='guide';
 el('desk-title').textContent=stationInfo[station].name;
 el('choice-title').textContent=stationInfo[station].label;
 el('prompt').textContent=stationInfo[station].lead;
 renderChoices();
 for(const a of AXES)el('draft-'+a).textContent=item.choices[a].find(c=>c.id===draft[a])?.label||'未设置';
 el('assess').disabled=!AXES.every(a=>draft[a]);
 el('play-draft').disabled=!draftPlan;
 scene.render({station,draft});renderGrades();heardFlags();
}
function heardFlags(){
 const h=owner().heard;
 Object.assign(status.dataset,{heard:String(Number(Boolean(h.reference||h.draft))),
  heardReference:String(h.reference),heardDraft:String(h.draft)});
}
function showAudio(next,message,scope=''){
 transport=next;status.dataset.state=next;status.dataset.scope=scope;heardFlags();
 for(const s of Object.keys(scopeLabel))press(el('play-'+s),busy()&&scope===s);
 const stop=el('stop');
 if(!busy()&&document.activeElement===stop){
  const target=el('play-'+(scope||'reference'));
  (target.disabled?el('play-reference'):target).focus({preventScroll:true});
 }
 stop.disabled=!busy();status.textContent=message;
}
function syncAudio(){
 const quiet=el('mute').checked;
 showAudio(quiet?'muted':'idle',quiet?'静音开启。仍可填写和核对工单。':idleText());
}
function removeSource(cut){
 const active=playing;playing=null;
 if(!active)return;
 active.source.removeEventListener('ended',active.end);
 if(cut)try{active.source.stop();}catch{/* Source can already be stopped. */}
 try{active.source.disconnect();active.gain.disconnect();}catch{/* Partly connected. */}
}
function abort(message){
 const was=busy(),scope=status.dataset.scope;
 epoch++;removeSource(true);
 if(was)showAudio('stopped',message,scope);
 return was;
}
async function listen(scope){
 const row=owner(),note=row.draft,plan=scope==='reference'?makeReferencePlan(caseId):draftPlan;
 const ticket=++epoch;removeSource(true);
 if(el('mute').checked){showAudio('muted','静音开启，没有开始试听。');return;}
 if(!plan||document.hidden){syncAudio();return;}
 showAudio('starting','准备试听：'+scopeLabel[scope]+'。',scope);
 const owns=()=>ticket===epoch&&row===owner()&&!el('mute').checked&&!document.hidden&&
  (scope==='reference'||(note.hand===row.draft.hand&&note.finger===row.draft.finger));
 try{
  const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(!Audio)throw Error('Audio unavailable');
  if(!ctx||ctx.state==='closed'){
   const c=new Audio();ctx=c;
   c.addEventListener('statechange',()=>{
    if(playing?.context===c&&c.state!=='running')abort('音频时钟中断，本次不记完整试听。');
   });
  }
  const c=ctx;
  if(c.state!=='running')await c.resume();
  if(!owns())return;
  if(c.state!=='running'||!Number.isFinite(c.sampleRate)||c.sampleRate<=0)throw Error('Audio context unavailable');
  const samples=renderPcm(plan,SAMPLE_RATE),buffer=c.createBuffer(1,samples.length,SAMPLE_RATE);
  if(typeof buffer.copyToChannel==='function')buffer.copyToChannel(samples,0);else buffer.getChannelData(0).set(samples);
  const source=c.createBufferSource(),gain=c.createGain();
  const start=c.currentTime+.045,endAt=start+samples.length/SAMPLE_RATE;
  function end(event){
   if(!event.isTrusted||playing?.source!==source||!owns())return;
   // Native ended can be dispatched before currentTime moves to the next render quantum.
   if(c.state!=='running'||!Number.isFinite(c.currentTime)||c.currentTime+128/c.sampleRate<endAt){
    abort('音频播放中断，本次不记完整试听。');return;
   }
   removeSource(false);row.heard[scope]=1;
   showAudio('ended',scopeLabel[scope]+'已完整播放。试听不计分。',scope);
  }
  playing={source,gain,end,context:c};
  source.buffer=buffer;gain.gain.value=.88;source.connect(gain);gain.connect(c.destination);
  source.addEventListener('ended',end,{once:true});source.start(start);
  showAudio('playing','正在试听：'+scopeLabel[scope]+'。',scope);
 }catch{
  if(ticket!==epoch)return;
  removeSource(true);showAudio('unavailable','音频暂不可用。仍可按谱面与手位规则核对。',scope);
 }
}

render();syncAudio();
