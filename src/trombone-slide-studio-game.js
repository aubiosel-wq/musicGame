import {getStudy,emptyDraft,update,grade,auditionPlan} from './trombone-slide-studio-model.js';
import {createTromboneSlideTransport} from './trombone-slide-studio-audio.js';
import {projectTromboneSlideTheatre,hitTromboneSlideTheatre,drawTromboneSlideTheatre} from './trombone-slide-studio-scene.js';
const $=s=>document.getElementById('tst-'+s),tell=(s,v)=>{if($(s)&&$(s).textContent!==v)$(s).textContent=v;};
const canvas=$('canvas'),ep=$('endpoint'),p=$('position'),q=$('partial'),claim=$('claim'),visual=$('visual-only');
const cases=[...document.querySelectorAll('[data-study]')],reduce=matchMedia('(prefers-reduced-motion: reduce)'),forced=matchMedia('(forced-colors: active)');
let ctx;try{ctx=canvas.getContext('2d');}catch{/* native alternative */}
try{visual.checked=JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted===true;}catch{/* optional preference */}
let id='guide',study,draft,selectedEndpoint=0,selectedPosition=null,selectedPartial=null,selectedClaim=null;
let run=null,receipt=null,version=0,epoch=0,frame=0,projected=null;
const audio=createTromboneSlideTransport(()=>{if(run){stop();tell('status','声音中断；未完成的本次不计入。');}});
const parse=n=>n.value===''?null:Number(n.value),epName=i=>i===0?'起点 A':'终点 B';
const choices=(el,pairs,value=null)=>{
 el.replaceChildren(...pairs.map(([key,label])=>new Option(label,key===null?'':String(key))));el.value=value===null?'':String(value);
};
function draw(){
 if(!ctx||canvas.hidden||!study)return;
 const r=canvas.getBoundingClientRect(),w=Math.round(r.width),h=Math.round(r.height);
 if(w<2||h<2)return;
 const dpr=Math.min(Math.max(devicePixelRatio||1,1),1.65,1440/w);
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
 ctx.setTransform(dpr,0,0,dpr,0,0);
 const view={selectedEndpoint,selectedPosition,selectedPartial,draft,play:run?.picture??null,reducedMotion:reduce.matches};
 projected=projectTromboneSlideTheatre(w,h,study,view);drawTromboneSlideTheatre(ctx,projected,study,view);
}
function proof(){
 if(!draft)return;
 const ready=receipt?.version===version&&receipt.visual===visual.checked;
 $('stop').disabled=!run;$('check').disabled=Boolean(run)||!grade(id,draft).complete||!ready;
 tell('play-proof',ready?(visual.checked?'当前写法已完整按时呈现，不记作听过。':'当前写法已完整播放。'):
  '只有当前写法的完整呈现才可核对；听目标音不能代替。');
}
function stop(){
 epoch++;cancelAnimationFrame(frame);run=null;audio.stop();tell('playhead','滑管时间尺待命。');proof();draw();
}
function invalidate(){
 stop();version++;receipt=null;const r=$('result');r.hidden=true;r.replaceChildren();
 delete r.dataset.passed;delete r.dataset.modality;proof();
}
function refreshDraft(){
 const plan=auditionPlan(id,draft,'draft');
 const output=document.createElement('ol');
 for(let i=0;i<2;i++){
  const e=draft.endpoints[i],shown=plan?.endpoints?.find(x=>x.index===i);
  const li=document.createElement('li');li.dataset.endpoint=String(i);
  if(e.position!==null)li.dataset.position=String(e.position);
  if(e.partial!==null)li.dataset.partial=String(e.partial);
  li.textContent=epName(i)+'：'+(e.position===null?'把位未写':'第 '+e.position+' 把位')+'；'+
   (e.partial===null?'泛音未写':'第 '+e.partial+' 分音')+(shown?.pitch?'；模拟实音 '+shown.pitch:'');output.append(li);
 }
 const claimText=document.createElement('p');
 claimText.textContent='我写的演奏依据：'+(study.claims.find(c=>c.id===draft.claim)?.label??'未写');
 $('draft').replaceChildren(output,claimText);
}
function sync(){
 if(!draft)return;
 ep.value=String(selectedEndpoint);p.value=selectedPosition===null?'':String(selectedPosition);
 q.value=selectedPartial===null?'':String(selectedPartial);claim.value=selectedClaim===null?'':String(selectedClaim);
 const e=draft.endpoints[selectedEndpoint];
 $('commit').disabled=selectedPosition===null||selectedPartial===null||e.position===selectedPosition&&e.partial===selectedPartial;
 $('clear').disabled=e.position===null&&e.partial===null;
 $('commit-claim').disabled=selectedClaim===null||selectedClaim===draft.claim;
 draw();
}
function choose(next){
 if(!['guide','transfer'].includes(next))return;
 id=next;study=getStudy(id);draft=emptyDraft(id);selectedEndpoint=0;selectedPosition=selectedPartial=selectedClaim=null;
 for(const b of cases)b.setAttribute('aria-pressed',String(id===b.dataset.study));
 choices(ep,[[0,epName(0)],[1,epName(1)]],0);
 choices(p,[[null,'待选'],...study.positions.map(i=>[i,'第 '+i+' 把位'])]);
 choices(q,[[null,'待选'],...study.partials.map(i=>[i,'第 '+i+' 分音'])]);
 choices(claim,[[null,'待选'],...study.claims.map(c=>[c.id,c.label])]);
 tell('summary',study.title+'。'+study.brief+' 书写目标：'+study.targets.map(x=>x.pitch).join(' → ')+'。');
 invalidate();refreshDraft();sync();tell('status','选端点、把位和分音，按写入才改草稿。');
}
function select(which,value){
 if(which==='endpoint'&&(value===0||value===1)){
  selectedEndpoint=value;
  ({position:selectedPosition,partial:selectedPartial}=draft.endpoints[value]);
 }else if(which==='position'&&(value===null||study.positions.includes(value)))selectedPosition=value;
 else if(which==='partial'&&(value===null||study.partials.includes(value)))selectedPartial=value;
 else return;
 sync();tell('status','当前定位 '+epName(selectedEndpoint)+'；预选不修改草稿。');
}
function writePair(v,w){
 const i=selectedEndpoint;
 const temp=update(id,draft,{type:'position',index:i,value:v});
 const next=update(id,temp,{type:'partial',index:i,value:w});
 if(!next)return;
 draft=next;invalidate();refreshDraft();sync();
 tell('status',v===null?'已清除 '+epName(i)+'。':'已写入 '+epName(i)+'。未自动播放。');
}
function doClaim(){
 if($('commit-claim').disabled)return;
 const next=update(id,draft,{type:'claim',value:selectedClaim});
 if(!next)return;
 draft=next;invalidate();refreshDraft();sync();tell('status','已写入自己的分音说明。');
}
function show(current){
 if(run!==current)return;
 const t=current.clock();
 if(!Number.isFinite(t)||document.hidden){stop();tell('status','播放中断。');return;}
 if(t<0){current.picture=null;tell('playhead','等待原定起音。');draw();}
 else if(t>=current.plan.durationMs){
  const witnessed=current.needed.every(i=>current.seen.has(i));
  const completed=current.eligible&&witnessed;
  if(current.scope==='draft'&&completed)receipt={version:current.version,visual:current.visual};
  stop();tell('status',current.scope==='reference'?'目标音已播放；不计草稿核对。':
   completed?'当前写法已完整呈现。':'没有取得当前写法完整呈现。');return;
 }else{
  const phases=current.plan.phases,i=phases.findIndex(k=>t>=k.atMs&&t<k.endMs);
  const segment=phases[i];
  if(!segment){
   current.picture={scope:current.scope,atMs:t,activeEndpoint:null,physicalPosition:null,phase:'gap'};
   tell('playhead','当前无声。');
  }else{
   current.seen.add(i);
   const {fromIndex,fromPosition,toPosition,fromPartial,toPartial}=segment;
   const moving=segment.kind==='glide'&&Number.isFinite(fromPosition)&&Number.isFinite(toPosition);
   const actual=moving?fromPosition+(toPosition-fromPosition)*(t-segment.atMs)/(segment.endMs-segment.atMs):fromPosition;
   current.picture={scope:current.scope,atMs:t,activeEndpoint:moving?null:fromIndex,
    physicalPosition:Number.isFinite(actual)?actual:null,phase:moving?'glide':segment.kind==='hold'?'hold':'gap',partial:moving?fromPartial:(fromPartial??toPartial)};
   const label=current.plan.endpoints.find(e=>e.index===fromIndex);
   const named=label?.pitch??'';
   const hardware=current.scope==='draft'&&label?.position!==null&&label?.position!==undefined?
    '，第 '+label.position+' 把位／第 '+label.partial+' 分音':'';
   tell('playhead',moving?'写入的两个端点之间：同一第 '+fromPartial+' 分音内由第 '+fromPosition+' 把位滑向第 '+toPosition+' 把位。':
    segment.kind==='gap'?'此模拟在两端之间无声。':segment.kind==='silence'?'该端点未完整写入。':
    Number.isInteger(fromIndex)?epName(fromIndex)+'：'+named+hardware+' 正在呈现。':'当前步骤正在呈现。');
  }
  draw();
 }
 frame=requestAnimationFrame(()=>show(current));
}
async function play(scope){
 const plan=auditionPlan(id,draft,scope),v=visual.checked;
 if(!plan?.events?.length){tell('status','尚没有写成可播放的把位与分音。');return;}
 stop();
 const stamp=epoch;
 const current={plan,scope,version,visual:v,seen:new Set(),
  needed:plan.phases.map((_,i)=>i),eligible:grade(id,draft).complete,picture:null};
 run=current;proof();tell('status',v?'按时呈现，不记录为听过。':'正在开启声音…');
 try{
  if(v){const t0=performance.now();current.clock=()=>performance.now()-t0;}
  else{
   const sound=await audio.start(plan);
   if(run!==current||epoch!==stamp)return;
   if(!sound)throw Error('No valid transport');current.clock=sound.elapsedMs;
  }
  if(run!==current||epoch!==stamp||document.hidden){if(run===current)stop();return;}
  show(current);
 }catch{
  if(run!==current)return;stop();tell('status','声音不可用。重试或明确改选仅看谱面。');
 }
}
function check(){
 if($('check').disabled)return;
 const result=grade(id,draft),r=$('result'),h=document.createElement('h3'),list=document.createElement('ul');
 h.textContent=(visual.checked?'视觉顺序核对':'模拟声响核对')+' · '+(result.passed?'符合本题约束':'继续调整');
 for(const [label,ok] of [['起点实音',result.fromPitch],['终点实音',result.toPitch],['同一分音且把位发生移动',result.samePartial&&result.moves],['所写分音说明与实际写法相符',result.evidence]]){
  const li=document.createElement('li');li.textContent=label+'：'+(ok?'符合':'需调整');list.append(li);
 }
 const note=document.createElement('p');note.textContent='两种把位可得到同名音。两个离散端点即使正确，也不等于能沿同一分音连滑。这里不测真实气息、音准或奏法。';
 r.replaceChildren(h,list,note);r.dataset.passed=String(result.passed);r.dataset.modality=visual.checked?'visual':'audio';r.hidden=false;
 h.tabIndex=-1;h.focus({preventScroll:true});h.scrollIntoView({block:'nearest'});
}
for(const c of cases)c.addEventListener('click',()=>{if(c.dataset.study!==id)choose(c.dataset.study);});
ep.addEventListener('change',()=>select('endpoint',parse(ep)));
p.addEventListener('change',()=>select('position',parse(p)));
q.addEventListener('change',()=>select('partial',parse(q)));
claim.addEventListener('change',()=>{
 selectedClaim=claim.value==='partial-change'?'partial-change':parse(claim);sync();
});
$('commit').addEventListener('click',()=>{if(!$('commit').disabled)writePair(selectedPosition,selectedPartial);});
$('clear').addEventListener('click',()=>writePair(null,null));
$('commit-claim').addEventListener('click',doClaim);
$('reset').addEventListener('click',()=>choose(id));$('check').addEventListener('click',check);
$('play-reference').addEventListener('click',()=>play('reference'));$('play-draft').addEventListener('click',()=>play('draft'));
$('stop').addEventListener('click',()=>{stop();tell('status','已停止；未完成的本次不计入。');});
visual.addEventListener('change',invalidate);
canvas.addEventListener('click',e=>{
 if(!projected||run)return;
 const r=canvas.getBoundingClientRect(),hit=hitTromboneSlideTheatre(projected,e.clientX-r.left,e.clientY-r.top);
 if(hit)select(hit.kind,hit.value);
});
canvas.addEventListener('keydown',e=>{
 if(run||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
 e.preventDefault();
 if(e.key==='Home'||e.key==='End')select('endpoint',e.key==='Home'?0:1);
 else if(e.key==='ArrowLeft'||e.key==='ArrowRight')select('position',selectedPosition===null?1:Math.min(7,Math.max(1,selectedPosition+(e.key==='ArrowLeft'?-1:1))));
 else select('partial',selectedPartial===null?2:Math.min(5,Math.max(2,selectedPartial+(e.key==='ArrowDown'?-1:1))));
});
const leave=()=>{if(run){stop();tell('status','已离开此页；播放停止。');}};
window.addEventListener('pagehide',leave);document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();});
function prefs(){
 canvas.hidden=!ctx||forced.matches;$('fallback').hidden=!canvas.hidden;
 if($('stage-keys'))$('stage-keys').hidden=canvas.hidden;draw();
}
forced.addEventListener('change',prefs);reduce.addEventListener('change',draw);
if(ctx&&typeof ResizeObserver==='function')new ResizeObserver(draw).observe(canvas);
else window.addEventListener('resize',draw);
prefs();choose('guide');

const seamEntry = document.querySelector('#tcw-open'), seamRoom = document.querySelector('#tcw-root');
const slideBase = document.querySelector('#tst-base'), slideSkip = document.querySelector('.tst-skip');
let seamBench = null, seamOpening = false, seamVisit = 0;
function closeSeamBench(returnFocus = false) {
 seamVisit++;
 if (!seamBench || seamRoom.hidden) return;
 seamBench.hide();
 slideBase.hidden = false;
 seamEntry.setAttribute('aria-expanded','false');
 slideSkip.href = '#tst-controls'; slideSkip.textContent = '跳到滑管写入';
 if (returnFocus) seamEntry.focus();
 draw();
}
seamEntry.addEventListener('click', async () => {
 if (seamOpening || !seamRoom.hidden) return;
 seamOpening = true; stop();
 const ticket = ++seamVisit;
 try {
  if (!seamBench) {
   const { mountTromboneClefSeam } = await import('./trombone-clef-seam-game.js');
   seamBench = mountTromboneClefSeam(seamRoom, { leave: () => closeSeamBench(true) });
  }
  if (document.hidden || ticket !== seamVisit) return;
  slideBase.hidden = true;
  seamEntry.setAttribute('aria-expanded','true');
  slideSkip.href = '#tcw-transport'; slideSkip.textContent = '跳到换谱号试听';
  seamBench.show({ visualOnly: visual.checked });
 } catch {
  closeSeamBench(false);
  slideBase.hidden = false;
  seamEntry.focus();
  tell('status','暂不能打开换谱号排练；旧滑管练习仍可继续。');
 } finally { seamOpening = false; }
});
function coldSeamBench() { closeSeamBench(); seamBench?.resetVisit(); }
addEventListener('pagehide', coldSeamBench);
addEventListener('pageshow', event => { if (event.persisted) coldSeamBench(); });
