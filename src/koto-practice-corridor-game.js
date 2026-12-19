import {getCorridor,createWalk,updateWalk,entryHref,demoPlan,recordDemo,demoOutcome,chooseDocBadge} from './koto-practice-corridor-model.js';
import {createKotoPracticeCorridorAudio,kotoPressPitchAt} from './koto-practice-corridor-audio.js';
import {projectKotoPracticeCorridor,hitKotoPracticeCorridor,drawKotoPracticeCorridor} from './koto-practice-corridor-scene.js';
import {createKotoCorridorDepth} from './koto-practice-corridor-depth.js';

const $=id=>document.getElementById('kpc-'+id),canvas=$('canvas'),model=getCorridor(),audio=createKotoPracticeCorridorAudio();
const reduced=matchMedia('(prefers-reduced-motion: reduce)'),forced=matchMedia('(forced-colors: active)');
const names={hub:'入口',press:'拨后押弦',release:'松押余音',lineage:'文献书架',listening:'听证廊门',
 junction:'共用过道岔口',west:'西侧廊柱',east:'东侧廊柱',middle:'中段通道'};
const stations=model.stations.map(s=>s.id);
const ownPosition=()=>{const q=model.nodes.find(n=>n.x===walk.position.x&&n.z===walk.position.z);return q?.id??null;};
const choices=model.options,ref=k=>({direction:k==='release'?'down':'up',cutoff:'natural'});
const blankChoice=()=>({direction:null,cutoff:null}),blankReceipts=()=>({reference:null,choice:null,docent:null});
const copy=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
let walk=createWalk(),chosen=null,running=null,sequence=0,frame=0,previousTime=null,stage=null,project=null,tip=null,
 leaving=false,muted=false,pending=blankChoice(),written=blankChoice(),receipts=blankReceipts(),badges=[],badgeRoles=null;
let depth=null,backdrop=null,depthKey='',depthIssue='',depthVersion=0,simple=false,densityWatch=null,projectKey='';
const manual=()=>reduced.matches||!stage;
function data(node,key,value){
 const text=String(value);if(node.dataset[key]!==text)node.dataset[key]=text;
}
function dropDepth(){
 depthVersion++;const old=depth;depth=null;backdrop=null;depthKey='';
 try{old?.dispose();}catch{/* Canvas motion and audio remain authoritative. */}
}
function presentation(renderer){
 const button=$('stage-quality'),native=renderer==='native',simplify=renderer==='webgl2',
  action=simplify?'simplify':simple?'enable':'retry';
 data(canvas,'stageRenderer',renderer);data(canvas,'stageReason',native?'native':reduced.matches?'reduced':simple?'simplified':depthIssue||'');
 button.hidden=native;button.disabled=native||reduced.matches;
 data(button,'action',action);
 copy(button,simplify?'使用简化布景':simple?'启用立体材质':'重试立体材质');
 copy($('stage-presentation'),native?'使用原生控制；步行和试听仍可用。':
  reduced.matches?'按减少动态效果偏好使用简化布景。':
  simplify?'立体木材与纸格布景已开启。只改变画面。':
  simple?'现在使用简化布景，可重新启用立体材质。':
  depthIssue==='lost'?'立体布景中断，已切换为简化画面。可重试。':
  depthIssue==='size'?'当前尺寸使用简化布景。改变窗口大小后可恢复。':
  '使用简化布景；可重试立体材质，步行和试听不受影响。');
}
function staticFrame(w,h,d,projection){
 if(leaving||manual()||forced.matches||simple||depthIssue==='lost'||depthIssue==='unavailable')return null;
 if(document.hidden)return backdrop;
 if(depth?.status==='lost'){depthIssue='lost';dropDepth();return null;}
 const ds=Math.min(1.5,d),next=[w,h,ds].join('/');
 if(depthKey===next)return backdrop;
 if(!depth){
  const token=++depthVersion;
  try{
   depth=createKotoCorridorDepth({onInvalidate:()=>{
    if(token!==depthVersion||leaving)return;
    depthIssue='lost';dropDepth();redraw();
   }});
  }catch{depthIssue='unavailable';return null;}
 }
 const current=depth;depthKey=next;
 try{
  backdrop=current.frame(w,h,ds,projection);
  if(current!==depth)return null;
 }catch{depthIssue='unavailable';dropDepth();return null;}
 if(backdrop)depthIssue='';
 else if(['lost','unavailable'].includes(current.status)){
  depthIssue=current.status;dropDepth();
 }else depthIssue='size';
 return backdrop;
}
function refreshDensity(){
 densityWatch?.removeEventListener('change',densityChanged);
 densityWatch=matchMedia('(resolution: '+(devicePixelRatio||1)+'dppx)');
 densityWatch.addEventListener('change',densityChanged);
}
function densityChanged(){if(!leaving){refreshDensity();redraw();}}

const atStation=()=>entryHref(walk,walk.at)?walk.at:null;
const status=()=>walk.status;
function pick(el,items,value,placeholder){
 const options=items.map(([k,s])=>new Option(s,k));
 if(placeholder!==undefined)options.unshift(new Option(placeholder,''));
 const key=options.map(o=>o.value+'='+o.text).join('|');
 if(el.dataset.list!==key){el.replaceChildren(...options);el.dataset.list=key;}
 el.value=value??'';
}
const option=(tag,k)=>choices[tag].find(a=>a.id===k)?.label??'未写入';
const actualMode=()=>({reference:'本席演示',choice:'托盘选择',docent:'书架的两次中性提示'})[running?.mode]??'';
function coords(){
 const el=$('position'),a=walk.position;
 el.dataset.state=walk.status;el.dataset.at=walk.at??'';el.dataset.destination=(walk.direction==='back'?walk.from:walk.target)??'';
 el.dataset.routeTarget=walk.target??'';
 el.dataset.x=String(a.x);el.dataset.z=String(a.z);el.dataset.segment=walk.segmentIndex??'';
 el.dataset.direction=walk.direction;el.dataset.nearestNode=ownPosition()??'';
}
function travelStatus(){
 coords();
 const now=ownPosition(),to=walk.direction==='back'?walk.from:walk.target,where=now?names[now]:'廊内两节点之间';
 if(status()==='requested')copy($('position'),'仍在 '+names[walk.at]+'；目的地 '+names[to]+' 已预选，尚未出发。');
 else if(status()==='walking')copy($('position'),(manual()?'停靠在 '+where+'；可按下一节点。':'沿共享过道前往 '+names[to]+'。')+(walk.direction==='back'?' 正沿来路返回。':''));
 else if(status()==='paused')copy($('position'),'在 '+where+' 停步。可续走'+(walk.direction==='out'?'或撤回':'返回')+'；尚未到达房门。');
 else copy($('position'),status()==='arrived'?'已抵达 '+names[walk.at]+'。进入房间需另行选择。':'现在位于入口。请选择一个席位。');
 copy($('arrival-mark'),walk.at?names[walk.at]:(status()==='paused'?'中途停步':'沿廊移动'));
}
function evidence(){
 const out=$('evidence'),a=demoOutcome(walk,receipts.reference,ref(walk.at)),b=demoOutcome(walk,receipts.choice,written),d=demoOutcome(walk,receipts.docent);
 out.dataset.referenceComplete=String(!!a);out.dataset.choiceComplete=String(!!b);out.dataset.docentComplete=String(!!d);
 out.dataset.scope=(b??a??d)?.scope??'';
 const last=b??a;
 out.dataset.startCents=last?.startCents??'';out.dataset.endCents=last?.endCents??'';out.dataset.cutoffMs=last?.endMs??'';
 out.dataset.attackCount=last?.attackCount??'';out.dataset.station=last?.station??d?.station??'';
 const cents=n=>Math.round(n*10)/10;
 const item=(x,label)=>label+'：'+x.attackCount+' 次拨弦，'+cents(x.startCents)+' → '+cents(x.endCents)+' 音分（以本台开放音为 0），在 '+x.endMs+' ms'+(x.cutoff==='natural'?'结束余音。':'止音。');
 if(d)copy(out,'两次中性提示已完整播放。它们只是说明牌提示，不是馆藏、乐曲或历史的听觉证据。');
 else if(last)copy(out,[a?item(a,'演示'):'',b?item(b,'托盘'):''].filter(Boolean).join(' '));
 else copy(out,'这次抵达尚无播完后的结果。只选方向或止音不会生成播放凭据。');
}
function controls(){
 travelStatus();
 const s=atStation(),moving=['walking','paused'].includes(status()),technical=s==='press'||s==='release',quiet=s==='listening';
 // Keep the select usable for any genuine stationary request, not for an
 // unsafe mid-edge route replacement that the model cannot authorize.
 pick($('destination'),[...stations,'hub'].map(k=>[k,names[k]]),chosen,'先选择一个席位');
 $('destination').disabled=moving;
 $('walk').disabled=!['requested','paused'].includes(status());
 copy($('walk'),status()==='paused'?(walk.direction==='back'?'继续沿来路返回':'继续步行'):'沿廊出发');
 $('stop-walk').disabled=status()!=='walking';
 $('step-walk').hidden=!manual();$('step-walk').disabled=status()!=='walking';
 copy($('step-walk'),walk.direction==='back'?'沿原路到下一个节点':'前进到下一节点');
 $('cancel-walk').disabled=!['walking','paused','requested'].includes(status())||walk.direction==='back';
 copy($('cancel-walk'),status()==='requested'?'取消预选':'掉头沿来路返回');
 $('stage-stop').hidden=manual()||!['walking','paused'].includes(status());
 copy($('stage-stop'),status()==='paused'?'续走':'停步');
 $('enter').disabled=!s;$('enter').dataset.href=s?entryHref(walk,s):'';
 copy($('enter'),quiet?'进入和乐谱听证台':s?'进入 '+names[s]:'到达后进入该房间');
 $('technical').hidden=!technical;$('docent').hidden=s!=='lineage';
 for(const id of ['audio-controls','audio','evidence'])$(id).hidden=quiet;
 pick($('direction'),choices.directions.map(o=>[o.id,o.label]),pending.direction,'选择拨后方向');
 pick($('damping'),choices.cutoffs.map(o=>[o.id,o.label]),pending.cutoff,'选择止音时刻');
 const badgeOptions=choices.docBadges.map(o=>[o.id,o.label]);
 pick($('heard-badge'),badgeOptions,$('heard-badge').value||null,'写下听到的是什么');
 pick($('document-badge'),badgeOptions,$('document-badge').value||null,'写下不能证明什么');
 $('write-choice').disabled=!(technical&&pending.direction&&pending.cutoff);
 $('play-reference').disabled=muted||!technical;
 $('play-choice').disabled=muted||!technical||!written.direction||!written.cutoff;
 $('play-docent').disabled=muted||s!=='lineage';
 $('badge').disabled=s!=='lineage'||!$('heard-badge').value||!$('document-badge').value||$('heard-badge').value===$('document-badge').value;
 copy($('local-task'),technical
  ?(s==='press'?'空弦先响，随后抬高音。':'先压高再拨，随后松回。')+' 模型只拨一次；你可另写方向和止音，听实际余音。'
  :s==='lineage'?'中性提示只为区分说明牌，既不读取文档，也不演奏那些作品。'
  :quiet?'这里是安静的廊门。进入后，在新房间里另行选择谱例和试听；本廊不会带入进度。':'到达练习席后，才能亲自启动它的局部演示。');
 copy($('written-choice'),written.direction?'当前托盘：'+option('directions',written.direction)+' · '+option('cutoffs',written.cutoff)+'。尚未播放不代表已经听见。':'当前托盘还没有写入选择。');
 copy($('library-note'),badges.length&&badgeRoles?'听觉说明：'+option('docBadges',badgeRoles.heard)+'；档案说明：'+option('docBadges',badgeRoles.document)+'。这些是你写的标记，不计成绩。':'说明牌只在这次停留显示。');
 $('stop-audio').disabled=!running;
 $('audio').dataset.active=String(!!running?.clock);$('audio').dataset.mode=running?.mode??'';
 $('audio').dataset.station=running?.plan.station??'';
 evidence();
}
function redraw(){
 if(!stage||leaving||canvas.hidden)return;
 const w=canvas.clientWidth,h=canvas.clientHeight;
 if(!w||!h)return;
 const d=Math.max(1,Math.min(2,devicePixelRatio||1)),pw=Math.floor(w*d),ph=Math.floor(h*d);
 if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph;}
 stage.setTransform(pw/w,0,0,ph/h,0,0);
 const key=w+'/'+h;if(!project||key!==projectKey){project=projectKotoPracticeCorridor(w,h,model);projectKey=key;}
 const plate=staticFrame(w,h,d,project);
 const tm=running?.clock?.now(),p=running?.plan,event=p?.events[0],time=Number.isFinite(tm)&&tm>=0?tm:null;
 const sounding=!!(p&&time!==null&&(p.scope==='pitch'?kotoPressPitchAt(event,time):p.events.some(e=>time>=e.atMs&&time<e.atMs+e.durationMs)));
 const target=walk.arrived?walk.at:walk.direction==='back'?walk.from:chosen??walk.target;
 const view={walk,target,station:walk.at,audible:sounding,backplate:plate};
 try{drawKotoPracticeCorridor(stage,project,model,view);}
 catch(error){
  if(!plate)throw error;
  depthIssue='unavailable';dropDepth();view.backplate=null;drawKotoPracticeCorridor(stage,project,model,view);
 }
 presentation(view.backplate?'webgl2':'canvas2d');
}
function noFrame(){if(frame)cancelAnimationFrame(frame);frame=0;previousTime=null;}
function schedule(){
 if(!frame&&!leaving&&!document.hidden&&((status()==='walking'&&!manual())||(running?.clock&&!manual())))frame=requestAnimationFrame(loop);
}
function loop(t){
 frame=0;
 if(leaving||document.hidden){previousTime=null;return;}
 if(status()==='walking'&&!manual()){
  const dt=previousTime===null?0:Math.max(0,Math.min(.06,(t-previousTime)/1000));
  previousTime=t;
  if(dt){
   const old=walk;walk=updateWalk(walk,{kind:'advance',distance:dt*3.24});coords();
   if(walk.status!==old.status){chosen=walk.at==='hub'?null:walk.at;controls();}
  }
 }else previousTime=null;
 redraw();schedule();
}
function mode(){
 noFrame();tip=null;
 if(forced.matches)stage=null;else if(!stage){try{stage=canvas.getContext('2d');}catch{stage=null;}}
 const focusLost=(!stage&&document.activeElement===canvas)||
  ((!stage||reduced.matches)&&document.activeElement===$('stage-quality'));
 canvas.hidden=!stage;$('fallback').hidden=!!stage;$('direct').hidden=!!stage;$('stage-keys').hidden=!stage;
 if(!stage||reduced.matches)dropDepth();
 if(!stage)presentation('native');
 controls();redraw();schedule();
 if(focusLost)($('destination').disabled?$('walk').disabled?$('stop-walk'):$('walk'):$('destination')).focus({preventScroll:true});
}
function stopVoice(message){
 sequence++;running=null;audio.stop();
 if(message)copy($('audio'),message);
 controls();redraw();
}
function resetStay(){
 pending=blankChoice();written=blankChoice();receipts=blankReceipts();badges=[];badgeRoles=null;
 $('heard-badge').value='';$('document-badge').value='';
}
function request(k){
 if(![...stations,'hub'].includes(k))return;
 const old=walk;
 walk=updateWalk(walk,{kind:'request',target:k});
 if(walk!==old){
  chosen=k;
  if(running)stopVoice('已改选席位，正在听的片段停止；改选本身不等于出发。');
 }
 controls();redraw();
}
function depart(e){
 const old=walk;walk=updateWalk(walk,{kind:'depart'});
 if(walk===old)return;
 resetStay();stopVoice('出发时会停下本席声音，不会沿途播放。');
 previousTime=null;controls();redraw();schedule();
 if(!manual()&&matchMedia('(max-width: 580px)').matches&&e?.detail>0)canvas.scrollIntoView({block:'center',behavior:'instant'});
}
function step(){
 if(!manual())return;
 const old=walk;walk=updateWalk(walk,{kind:'step'});
 if(walk!==old){if(walk.at)chosen=walk.at==='hub'?null:walk.at;controls();redraw();}
}
function pause(){
 const old=walk;walk=updateWalk(walk,{kind:'pause'});
 if(walk===old)return;
 noFrame();controls();redraw();
}
function cancel(){
 const old=walk;walk=updateWalk(walk,{kind:'cancel'});
 if(walk===old)return;
 chosen=walk.direction==='back'?walk.from:walk.at==='hub'?null:walk.at;
 noFrame();controls();redraw();schedule();
}
function enter(){
 const href=entryHref(walk,walk.at);
 if(!href)return;
 stopVoice('已停下本廊声音。新房间不会接收这里的托盘、说明牌或试听凭据。');
 if(walk.at==='listening'){
  const link=$('listening-entry');link.href=href;link.click();link.removeAttribute('href');
 }else location.assign(href);
}
async function play(kind){
 if(leaving||document.hidden||muted)return;
 const still=walk,plan=demoPlan(walk,kind==='reference'?ref(walk.at):kind==='choice'?written:undefined);
 if(!plan)return;
 stopVoice();const v={token:sequence,plan,mode:kind,still,clock:null};running=v;
 copy($('audio'),'准备 '+actualMode()+'…');controls();redraw();
 try{
  const clock=await audio.play(plan,({completed})=>{
   if(v!==running||v.token!==sequence)return;
   running=null;
   const receipt=completed===true&&v.clock&&walk===still&&!document.hidden&&!leaving&&!muted?recordDemo(plan,true):null;
   if(receipt)receipts[kind]=receipt;
   copy($('audio'),receipt?'整个局部示例已播完。结果只记在这个席位，不流入房间评分。':'片段已停，没有新的完整试听结果。');
   controls();redraw();
  });
  if(v!==running||v.token!==sequence)return;
  if(!clock){stopVoice('音频尚未就绪，本次没有新的试听结果。');return;}
  v.clock=clock;copy($('audio'),'正在试听 '+actualMode()+'。');controls();redraw();schedule();
 }catch{if(v===running&&v.token===sequence)stopVoice('无法播放本席的合成提示，没有新的试听结果。');}
}
function choiceWrite(){
 if(!pending.direction||!pending.cutoff||!['press','release'].includes(atStation()))return;
 if(written.direction===pending.direction&&written.cutoff===pending.cutoff)return;
 written={...pending};receipts.choice=null;
 if(running?.mode==='choice')stopVoice('托盘已改变，试听旧托盘已停止。');
 controls();redraw();
}
function markBadges(){
 if(atStation()!=='lineage')return;
 const a=$('heard-badge').value,b=$('document-badge').value;
 if(!a||!b||a===b)return;
 badges=chooseDocBadge(walk,chooseDocBadge(walk,badges,a),b);badgeRoles={heard:a,document:b};controls();
}
$('destination').onchange=()=>request($('destination').value);
$('walk').onclick=depart;$('stop-walk').onclick=pause;$('stage-stop').onclick=e=>status()==='paused'?depart(e):pause();
$('step-walk').onclick=step;$('cancel-walk').onclick=cancel;$('enter').onclick=enter;
$('return-controls').addEventListener('click',e=>{e.preventDefault();if($('destination').disabled)($('walk').disabled?$('stop-walk'):$('walk')).focus();else $('destination').focus();});
$('direction').onchange=()=>{pending.direction=$('direction').value||null;controls();};
$('damping').onchange=()=>{pending.cutoff=$('damping').value||null;controls();};
$('write-choice').onclick=choiceWrite;
$('reset').onclick=()=>{pending=blankChoice();written=blankChoice();receipts=blankReceipts();stopVoice('此处托盘与试听结果已清空。');};
$('badge').onclick=markBadges;
for(const b of ['heard-badge','document-badge'])$(b).onchange=controls;
for(const k of ['reference','choice','docent'])$('play-'+k).onclick=()=>play(k);
$('stop-audio').onclick=()=>stopVoice('已停止，本次不记为完整试听。');
$('mute').onchange=()=>{muted=$('mute').checked;if(muted)stopVoice('已静音并停止当前声音。');else{copy($('audio'),'静音已关；仍需主动试听。');controls();}};
$('direct').addEventListener('click',e=>{if(e.target.closest('a'))stopVoice('停止声音。直接打开不记步行抵达。');});
function hit(e){
 if(!project)return null;const r=canvas.getBoundingClientRect();
 return hitKotoPracticeCorridor(project,e.clientX-r.left-canvas.clientLeft,e.clientY-r.top-canvas.clientTop);
}
canvas.addEventListener('pointerdown',e=>{
 const t=e.isTrusted&&e.isPrimary&&e.button===0&&hit(e);tip=t?{t,id:e.pointerId,x:e.clientX,y:e.clientY}:null;
});
canvas.addEventListener('pointerup',e=>{
 const a=tip;tip=null;if(!a||!e.isTrusted||e.pointerId!==a.id||Math.hypot(e.clientX-a.x,e.clientY-a.y)>12)return;
 const b=hit(e);if(b?.value===a.t.value)request(b.value);
});
for(const e of ['pointerleave','pointercancel','blur'])canvas.addEventListener(e,()=>{tip=null;});
canvas.addEventListener('keydown',e=>{
 if(!e.isTrusted||e.ctrlKey||e.altKey||e.metaKey)return;
 let f=null;const i=stations.indexOf(chosen);
 if(/^[1-9]$/.test(e.key)&&stations[Number(e.key)-1])f=()=>request(stations[Number(e.key)-1]);
 if(['ArrowLeft','ArrowUp','ArrowRight','ArrowDown'].includes(e.key))f=()=>request(stations[Math.max(0,Math.min(stations.length-1,i+(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1)))]);
 if(e.key==='Enter')f=()=>{const k=!$('walk').disabled?'walk':!$('enter').disabled?'enter':!$('step-walk').hidden&&!$('step-walk').disabled?'step-walk':!$('stop-walk').disabled?'stop-walk':'destination';$(k).focus();};
 if(f){e.preventDefault();f();}
});
$('stage-quality').addEventListener('click',e=>{
 if(!e.isTrusted||leaving||document.hidden||manual()||forced.matches)return;
 simple=canvas.dataset.stageRenderer==='webgl2';depthIssue='';dropDepth();redraw();
});
forced.addEventListener('change',mode);reduced.addEventListener('change',mode);
if(globalThis.ResizeObserver)new ResizeObserver(()=>redraw()).observe(canvas);
window.addEventListener('resize',redraw,{passive:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden){pause();if(running)stopVoice('页面隐藏时已停止试听。');}else{redraw();schedule();}});
window.addEventListener('pagehide',()=>{leaving=true;tip=null;densityWatch?.removeEventListener('change',densityChanged);dropDepth();pause();noFrame();if(running)stopVoice('离开时已停止试听。');});
window.addEventListener('pageshow',()=>{leaving=false;refreshDensity();mode();});
refreshDensity();mode();
