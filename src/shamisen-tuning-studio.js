import {AXES,CASES,emptyDraft,grade,makePlan,makeReferencePlan,renderPcm} from './shamisen-tuning-studio-model.js';
import {createShamisenScene} from './shamisen-tuning-studio-scene.js';

const el=id=>document.getElementById('st-'+id);
const root=el('app'),status=el('audio');
const press=(node,yes)=>node.setAttribute('aria-pressed',String(yes));
// Only these rendered Japanese terms change language; neighboring Chinese stays inherited.
const japaneseTerms=/(?:一の糸|二の糸|三の糸|本調子|二上り|三下り)/gu;
function setMixedText(node,value){
 const parts=document.createDocumentFragment();
 let cursor=0;
 for(const match of value.matchAll(japaneseTerms)){
  const start=match.index;
  if(start>cursor)parts.append(document.createTextNode(value.slice(cursor,start)));
  const term=document.createElement('span');
  term.lang='ja';term.textContent=match[0];parts.append(term);
  cursor=start+match[0].length;
 }
 if(cursor===0){node.textContent=value;return;}
 if(cursor<value.length)parts.append(document.createTextNode(value.slice(cursor)));
 node.replaceChildren(parts);
}
const stations={
 middle:{name:'二の糸 · 中弦',label:'调整中弦',lead:'选二の糸相对于本調子的改动。改动只作用在这一条弦。',grade:'二の糸改动'},
 upper:{name:'三の糸 · 高弦',label:'调整高弦',lead:'选三の糸相对于本調子的改动。一の糸仍锁在工单基准。',grade:'三の糸改动'},
 probe:{name:'挑一条证据弦',label:'单比哪条弦足够？',lead:'比较本調子和指定调弦。仅凭两边音高不变的一条弦，不能区分两种调弦。',grade:'证据弦'},
};
const scopeLabel={reference:'本調子参考',draft:'三弦对照',probe:'单弦对照'};
const SAMPLE_RATE=48000;
const blankHeard=()=>({reference:0,draft:0,probe:0});
const makeRoom=item=>({item,station:'middle',draft:emptyDraft(),heard:blankHeard(),first:null,submission:null});
const rooms=new Map(CASES.map(item=>[item.id,makeRoom(item)]));
const references=new Map(CASES.map(item=>[item.id,makeReferencePlan(item.id)]));
let caseId='guide',renderedCase=null,draftPlan=null,ctx=null,epoch=0,playing=null,transport='idle';
const owner=()=>rooms.get(caseId);
const busy=()=>transport==='starting'||transport==='playing';
const idleText=()=>draftPlan?'可比较三条弦。选定证据弦后，也可只比较这一条。':'可先听本調子。选好两处弦轴后可试听草稿。';
const scene=createShamisenScene(el('stage'),el('frame'),{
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
 abort('试听已取消。');
 syncAudio();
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
 abort('离开调弦台，试听中止。');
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
 const peg=field!=='probe',probePlaying=status.dataset.scope==='probe'&&busy();
 const cut=(peg||probePlaying)&&abort(peg?'弦轴已改动，旧试听中止。':'证据弦已改动，旧单弦试听中止。');
 row.draft={...row.draft,[field]:id};row.submission=null;
 row.heard.probe=0;
 if(peg)row.heard.draft=0;
 render();
 if(cut&&!el('mute').checked)showAudio('stopped',peg?'弦轴已改动，旧试听中止。':'证据弦已改动，旧单弦试听中止。');
 else if(!busy()&&(peg||status.dataset.scope==='probe'))syncAudio();
}

function renderChoices(){
 const row=owner();
 if(renderedCase!==caseId){
  const groups=AXES.map(axis=>{
   const group=document.createElement('div');
   group.className='st-options';group.id='st-options-'+axis;
   group.setAttribute('role','group');group.setAttribute('aria-label',stations[axis].label);
   for(const choice of row.item.choices[axis]){
    const b=document.createElement('button');b.type='button';
    b.id='st-choice-'+axis+'-'+choice.id;setMixedText(b,choice.label);
    b.dataset.stAxis=axis;b.dataset.stValue=choice.id;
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
  setMixedText(field,report?stations[a].grade+' · '+(ok?'相符':'请复核')+'。'+report.feedback[a]:'');
 }
 const after=el('result');after.hidden=!report;
 if(report){
  const plan=submission.plan;
  after.dataset.midi=plan.notes.map(n=>n.midi).join(',');
  after.dataset.intervals=plan.intervals.join(',');
  after.textContent='草稿开弦：'+plan.notes.map(n=>n.note).join(' → ')+'。相邻两段分别为 '+plan.intervals.join('、')+' 半音。';
 }else{
  delete after.dataset.midi;delete after.dataset.intervals;after.textContent='';
 }
 setMixedText(el('feedback'),report?(report.passed?'两处弦轴和证据弦都符合工单。换低音基准时，仍从本調子核对指定的相对改动。':
  '回到标为「请复核」的工位。把两处弦轴和用来区分的证据分开核对。'):
  AXES.every(a=>draft[a])?'三处已填完，等待核对。':'三处选完后，可核对草稿。');
 el('first').hidden=!first;
 el('first').textContent=first?'首次完整提交：'+(first.passed?'通过':'需复核')+'。改动草稿不会改写首次结果。':'';
}
function render(){
 const row=owner(),{item,draft,station}=row;
 draftPlan=makePlan(caseId,draft);
 Object.assign(root.dataset,{case:caseId,station},Object.fromEntries(AXES.map(a=>[a,draft[a]||''])));
 for(const key of rooms.keys())press(el(key),key===caseId);
 setMixedText(el('case-title'),item.title);setMixedText(el('task'),item.task);
 el('anchor').textContent=item.fixed.note;el('hint').hidden=caseId!=='guide';
 setMixedText(el('desk-title'),stations[station].name);
 el('choice-title').textContent=stations[station].label;
 setMixedText(el('prompt'),stations[station].lead);
 renderChoices();
 for(const a of AXES)setMixedText(el('draft-'+a),item.choices[a].find(c=>c.id===draft[a])?.label||'未设置');
 el('assess').disabled=!AXES.every(a=>draft[a]);
 el('play-draft').disabled=!draftPlan;
 el('play-probe').disabled=!draftPlan||!draft.probe;
 scene.render({station,draft});renderGrades();heardFlags();
}
function heardFlags(){
 const h=owner().heard;
 Object.assign(status.dataset,{heard:String(Number(Boolean(h.reference||h.draft||h.probe))),
  heardReference:String(h.reference),heardDraft:String(h.draft),heardProbe:String(h.probe)});
}
function showAudio(next,message,scope=''){
 transport=next;status.dataset.state=next;status.dataset.scope=scope;heardFlags();
 for(const s of Object.keys(scopeLabel))press(el('play-'+s),busy()&&scope===s);
 const stop=el('stop');
 if(!busy()&&document.activeElement===stop){
  const target=el('play-'+(scope||'reference'));
  (target.disabled?el('play-reference'):target).focus({preventScroll:true});
 }
 stop.disabled=!busy();setMixedText(status,message);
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
function samplesFor(scope,reference,draft,probe){
 if(scope==='reference')return renderPcm(reference,SAMPLE_RATE);
 const filter=scope==='probe'?probe:'all';
 const from=renderPcm(reference,SAMPLE_RATE,filter),to=renderPcm(draft,SAMPLE_RATE,filter);
 const joined=new Float32Array(from.length+to.length);
 joined.set(from);joined.set(to,from.length);
 return joined;
}
async function listen(scope){
 const row=owner(),snapshot=row.draft,reference=references.get(caseId),draft=draftPlan;
 const ticket=++epoch;removeSource(true);
 if(el('mute').checked){showAudio('muted','静音开启，没有开始试听。');return;}
 if(!reference||scope!=='reference'&&!draft||scope==='probe'&&!snapshot.probe||document.hidden){syncAudio();return;}
 showAudio('starting','准备试听：'+scopeLabel[scope]+'。',scope);
 const owns=()=>ticket===epoch&&row===owner()&&!el('mute').checked&&!document.hidden&&
  (scope==='reference'||(snapshot.middle===row.draft.middle&&snapshot.upper===row.draft.upper&&
    (scope!=='probe'||snapshot.probe===row.draft.probe)));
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
  const samples=samplesFor(scope,reference,draft,snapshot.probe),buffer=c.createBuffer(1,samples.length,SAMPLE_RATE);
  if(typeof buffer.copyToChannel==='function')buffer.copyToChannel(samples,0);else buffer.getChannelData(0).set(samples);
  const source=c.createBufferSource(),gain=c.createGain();
  const start=c.currentTime+.045,endAt=start+samples.length/SAMPLE_RATE;
  function end(event){
   if(!event.isTrusted||playing?.source!==source||!owns())return;
   // Native ended may arrive before currentTime advances to the next audio quantum.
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
  removeSource(true);showAudio('unavailable','音频暂不可用。仍可依据弦间音程和工单核对。',scope);
 }
}

render();syncAudio();
