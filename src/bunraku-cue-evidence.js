import {AXES,CASES,emptyDraft,grade,makePlan,makeReferencePlan,renderPcm} from './bunraku-cue-evidence-model.js';
import {createBunrakuScene} from './bunraku-cue-evidence-scene.js';

const el=id=>document.getElementById('br-'+id);
const app=el('app'),status=el('audio'),playback=el('playback');
const press=(node,on)=>node.setAttribute('aria-pressed',String(on));
const specs={
 role:{name:'舞台用途',legend:'挑选舞台用途',prompt:'比较工单说的是全段开头、延续剧情，还是只依据人物没上场。',grade:'舞台用途'},
 placement:{name:'拨音落位',legend:'选择拨音落在哪一窗',prompt:'两张窗只挪位置，不换拨音。对照新叙述和上一段结束的界线，别照搬旧标记。',grade:'拨音落位'},
 provenance:{name:'档案书签',legend:'保存证据足以支持的说法',prompt:'说明一段声音的用途，和确认某条真实录音叫什么，是两项不同判断。',grade:'档案来源'},
};
const tracks={narrator:'太夫发声标记',cue:'拨音示意'};
const scopes={
 reference:{label:'听固定叙述标记',name:'固定叙述标记',source:'narrator'},
 draft:{label:'听合成草稿',name:'合成草稿',source:'all'},
 narrator:{label:'分听叙述轨',name:'叙述标记轨',source:'narrator'},
 cue:{label:'分听拨音轨',name:'拨音示意轨',source:'cue'},
};
const cards={
 guide:'明文资料：日本艺术文化振兴会的说明以太夫尚未开始述说为前提，并给这种开段器乐前奏命名为ソナエ。九段目导览的マクラ说明了为什么人物未登场不能替代叙述边界。',
 transfer:'限定资料：只有过场任务说明和孤立示意。东京艺术大学 or033904 的副题是愁ワリ三重；オクリ列在相关分类笔记中，并非这个档案的条目题名。录音日期存疑。过场时序不足以给这条拨音标定确切曲节。',
};
const trackIds=Object.keys(tracks),scopeIds=Object.keys(scopes),RATE=48000;
const terms=/愁ワリ三重|ソナエ|オクリ|マクラ|三重|義太夫節/g;
// Preserve accessible names, parent live regions, and exact text while spelling out discrete Japanese terms.
function setTerms(node,copy){
 const nodes=[];let prior=0;
 for(const token of copy.matchAll(terms)){
  if(token.index>prior)nodes.push(document.createTextNode(copy.slice(prior,token.index)));
  const span=document.createElement('span');span.lang='ja';span.textContent=token[0];nodes.push(span);
  prior=token.index+token[0].length;
 }
 if(!nodes.length){node.textContent=copy;return;}
 if(prior<copy.length)nodes.push(document.createTextNode(copy.slice(prior)));
 node.replaceChildren(...nodes);
}
const noHeard=()=>Object.fromEntries(scopeIds.map(id=>[id,0]));
const rowFor=item=>({item,station:'role',draft:emptyDraft(),plan:null,submission:null,first:null,heard:noHeard()});
const byCase=new Map(CASES.map(item=>[item.id,rowFor(item)]));
const reference=new Map(CASES.map(item=>[item.id,makeReferencePlan(item.id)]));
let caseId='guide',renderedCase=null,ctx=null,current=null,epoch=0,transport='idle';
const row=()=>byCase.get(caseId),busy=()=>transport==='starting'||transport==='playing';
const idleNote='可以先听固定叙述标记。填完三处后解锁草稿分听。';
const scene=createBunrakuScene(el('stage'),el('frame'),{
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
 button.id='br-play-'+id;setTerms(button,scopes[id].label);press(button,false);playback.append(button);
 button.addEventListener('click',e=>{if(e.isTrusted)void listen(id);});
}
const stop=document.createElement('button');stop.type='button';stop.id='br-stop';stop.textContent='停止';stop.disabled=true;
stop.addEventListener('click',()=>abort('已停止，未记为完整试听。'));playback.append(stop);
const muteLabel=document.createElement('label'),mute=document.createElement('input');
muteLabel.className='br-mute';mute.type='checkbox';mute.id='br-mute';muteLabel.append(mute,' 静音');playback.append(muteLabel);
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
 abort('已离开舞台，试听中止。');row().heard=noHeard();syncTransport(false);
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
   const group=document.createElement('div');group.className='br-options';group.id='br-options-'+axis;
   group.setAttribute('role','group');group.setAttribute('aria-label',specs[axis].legend);
   for(const option of item.choices[axis]){
    const button=document.createElement('button');
    button.id='br-choice-'+axis+'-'+option.id;button.type='button';setTerms(button,option.label);
    button.dataset.brAxis=axis;button.dataset.brValue=option.id;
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
  setTerms(line,result?specs[axis].grade+' · '+(ok?'相符':'请复核')+'。'+(result.feedback?.[axis]||''):'');
 }
 el('first').hidden=!first;
 el('first').textContent=first?'首次完整提交：'+(first.passed?'通过':'需复核')+'。更改当前草稿不会改写这条结果。':'';
 el('feedback').textContent=!result?(plan?'三处已填完，等待核对。':'三处写完后，才可核对当前工单。'):
  result.passed?'舞台用途、拨音位置与档案说法都符合依据。':'回到标为「请复核」的工位。分别核对叙述边界、声音位置和档案证据。';
 renderTrace(submission?.plan);
}

const time=frame=>((frame/RATE).toFixed(3).replace(/0+$/,'').replace(/\.$/,'')||'0')+' 秒';
const windowText=w=>'['+time(w.startFrame)+'，'+time(w.endFrame)+')';
function renderTrace(plan){
 const result=el('result'),trace=el('trace');
 result.hidden=!plan;el('score-empty').hidden=Boolean(plan);
 if(!plan){delete result.dataset.durationFrames;delete result.dataset.placement;trace.replaceChildren();return;}
 Object.assign(result.dataset,{durationFrames:String(plan.durationFrames),placement:plan.placement});
 trace.replaceChildren(...trackIds.map(id=>{
  const item=document.createElement('li'),label=document.createElement('small'),positions=document.createElement('p');
  const windows=plan.events.filter(event=>event.track===id);
  item.dataset.actor=id;item.dataset.windows=windows.map(e=>e.startFrame+':'+e.endFrame).join(',');
  label.textContent=tracks[id];positions.className='br-places';
  positions.textContent=windows.length?windows.map(windowText).join('、'):'无声音';
  item.append(label,positions);
  return item;
 }));
}
function render(){
 const {item,station:s,draft,plan}=row();
 Object.assign(app.dataset,{case:caseId,station:s},Object.fromEntries(AXES.map(axis=>[axis,draft[axis]||''])));
 for(const id of byCase.keys())press(el(id),id===caseId);
 el('hint').hidden=caseId!=='guide';
 el('desk-title').textContent=specs[s].name;setTerms(el('case-title'),item.title);setTerms(el('task'),item.task);
 setTerms(el('source-text'),cards[caseId]);
 el('choice-title').textContent=specs[s].legend;el('prompt').textContent=specs[s].prompt;
 placeControls();
 for(const axis of AXES)setTerms(el('draft-'+axis),item.choices[axis].find(choice=>choice.id===draft[axis])?.label||'未放置');
 el('assess').disabled=!plan;
 for(const id of scopeIds)el('play-'+id).disabled=id!=='reference'&&!plan;
 const line=[
  '太夫：'+item.narratorWindows.map(windowText).join('、'),
  ...(Number.isInteger(item.characterFrame)?['首位人物：'+time(item.characterFrame)]:[]),
  ...(Number.isInteger(item.previousStaleEndFrame)?['旧记录的前段止点：'+time(item.previousStaleEndFrame)]:[]),
  ...item.cueWindows.map(w=>'拨音 '+w.id.toUpperCase()+'：'+windowText(w)),
 ];
 el('reference-grid').textContent=line.join('；')+'。时段含起点，不含结束点。';
 scene.render({item,station:s,draft,plan});renderReceipt();heardFlags();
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
  clear(true);updateTransport('unavailable','音频不可用。仍可填写工单，并在提交后检查两条实际声轨。',scope);
 }
}
syncTransport(false);render();
