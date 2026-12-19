import {getStudy,emptyDraft,update,grade,auditionPlan,visibilityPlan,layoutPlan} from './bound-part-spread-model.js';
import {createPageTurnAudio} from './part-page-turn-studio-audio.js';
import {printedPartPage,tickLabel} from './part-page-turn-studio-scene.js';
import {projectBoundPartSpread,drawBoundPartSpread,hitBoundPartSpread} from './bound-part-spread-scene.js';

const $=id=>document.getElementById('bps-'+id);
const audio=createPageTurnAudio(),canvas=$('canvas'),forced=matchMedia('(forced-colors: active)');
let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{}
const drafts={guide:emptyDraft('guide'),transfer:emptyDraft('transfer')};
let id='guide',study=getStudy(id),draft=drafts[id],unlocked=false,tool='layout',edge=0,pending=null;
let active=null,version=0,physical=[],leaf=null,turning=false,stagePage=null,fit=null,focus=null,pointer=null;
const names={layout:'起始装订',decision:'过边方式',turn:'翻页时点'};
const fieldLists={
 layout:()=>study.layouts.map(x=>({id:x.id,label:x.id===1?'右页 · 页码 1':'左页 · 页码 2'})),decision:()=>study.decisions,
 turn:()=>study.tickSlots.map(x=>({id:x.tick,label:tickLabel(study.source,x.tick)+' / '+seconds(x.seconds*1000)})),
};
const fmt=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:3});
const seconds=ms=>fmt.format(ms/1000)+' 秒';
const endWord=e=>e===0?'第一道':'第二道';
const choice=(kind,value)=>fieldLists[kind]().find(x=>x.id===value)?.label??'未写入';
const rows=[0,1].map(i=>{const li=document.createElement('li');li.dataset.edge=i;$('rows').append(li);return li;});
const say=(n,s)=>{if(n.textContent!==s)n.textContent=s;};
const put=(n,k,v)=>{const s=String(v??'');if(n.dataset[k]!==s)n.dataset[k]=s;};
const turnAllowed=()=>draft.edges[edge].decision==='flip';
function visibleSlots(first, pages){
 const ordered=[null,null];
 if(first===null)return ordered;
 for(const physical of pages)ordered[physical%2===0?0:1]=physical;
 return ordered;
}
function currentView(){
 const layout=draft.firstMusicPage,sp=visibleSlots(layout,physical).map(p=>p===null?null:p-layout+1);
 const previewLayout=tool==='layout'&&active!=='rehearsal'?pending:null;
 return {tool,edge,pending:tool==='layout'?previewLayout:pending,page:stagePage,layout,visible:sp,current:leaf===null?null:leaf-layout+1,turning,focus,
  pendingVisible:previewLayout?visibleSlots(previewLayout,layoutPlan(id,previewLayout).initialVisible).map(p=>p===null?null:p-previewLayout+1):null};
}
function draw(){
 if(!ctx||canvas.hidden||forced.matches)return;
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
 const dpr=Math.max(1,Math.min(2,devicePixelRatio||1)),bw=Math.round(w*dpr),bh=Math.round(h*dpr);
 if(canvas.width!==bw)canvas.width=bw;if(canvas.height!==bh)canvas.height=bh;
 ctx.setTransform(bw/w,0,0,bh/h,0,0);
 const view=currentView();fit=projectBoundPartSpread(w,h,study,view);drawBoundPartSpread(ctx,fit,study,view);
}
function useCanvas(){
 const yes=Boolean(ctx&&!forced.matches);canvas.hidden=!yes;$('fallback').hidden=yes;$('keys').hidden=!yes;
 if(yes)draw();
}
function writeSource(){
 const entries=study.source.measures.map(m=>{
  const li=document.createElement('li');li.dataset.measure=m.number;
  const rests=study.source.boundaries.find(b=>b.afterMeasure===m.number);
  const note=rests?.boundarySplitsTie?'；页边跨过仍在持续的音':rests?.restStartTick!==null&&rests?.restStartTick!==undefined?
   '；页边休止区间 '+rests.restStartTick+'–'+rests.restEndTick:'';
  li.textContent='第 '+m.number+' 小节 · 原谱刻 '+m.startTick+'–'+m.endTick+
   (study.breaks.includes(m.number)?'；装订方案共用固定页边'+note:'');
  return li;
 });
 for(const cue of study.source.cues){
  const li=document.createElement('li');li.dataset.cue=cue.id;
  li.textContent='固定提示 '+cue.label+' · '+tickLabel(study.source,cue.tick)+'（刻 '+cue.tick+'）';entries.push(li);
 }
 $('source').replaceChildren(...entries);
}
function status(kind,description){
 put($('event'),'event',kind);say($('event'),description);
}
function populatePaper(node,actual){
 const layout=draft.firstMusicPage,number=actual===null?null:actual-layout+1,signature=id+':'+layout+':'+actual;
 put(node,'page',actual);put(node,'sheet',number);put(node,'empty',actual===null);put(node,'current',actual!==null&&actual===leaf);
 if(node.dataset.signature===signature)return;
 put(node,'signature',signature);
 const p=document.createElement('p');
 if(actual===null){p.textContent=(layout===null?'尚未写入装订':layout===2&&node.id==='bps-paper-right'?'右面无音乐':'本面无音乐');node.replaceChildren(p);return;}
 const s=study.pages[number-1];
 p.textContent='页 '+actual+' · 第 '+number+' 张 · 第 '+s.firstMeasure+'–'+s.lastMeasure+' 小节';
 node.replaceChildren(p,printedPartPage(study.source,s.firstMeasure,s.lastMeasure));
}
function reflectStand(){
 const spread=$('spread'),layout=draft.firstMusicPage,[l,r]=visibleSlots(layout,physical);
 put(spread,'layout',layout);put(spread,'leaf',leaf);
 put(spread,'left',l);put(spread,'right',r);put(spread,'turning',turning);
 populatePaper($('paper-left'),l);populatePaper($('paper-right'),r);draw();
}
function initial(){
 const layout=draft.firstMusicPage,p=layoutPlan(id,layout);
 physical=p?.initialVisible??[];leaf=layout;turning=false;
 reflectStand();
}
function reflect(){
 const l=$('value'),key=[id,tool,edge].join(':');
 if(l.dataset.options!==key){
  l.replaceChildren(new Option('未选',''),...fieldLists[tool]().map(v=>new Option(v.label,v.id)));put(l,'options',key);
 }
 $('tool').value=tool;$('edge').value=edge;$('edge').disabled=tool==='layout';
 l.value=pending??'';l.disabled=tool==='turn'&&!turnAllowed();
 say($('value-label').querySelector('span'),names[tool]);
 $('commit').disabled=pending===null||l.disabled;
 const msg=(tool==='layout'?'':endWord(edge)+'；')+(pending!==null?'预选 '+choice(tool,pending)+'，未写入。':
  l.disabled?'先写入「需要用手翻页」，再预约动作。':'可以比较后再预选。');
 say($('selection'),msg);say($('preview'),msg);
 const g=grade(id,draft);
 $('rehearse').disabled=!g.complete||$('mute').checked;$('audition').disabled=$('mute').checked;$('stop').disabled=!active;
 $('transfer').disabled=!unlocked;$('guide').setAttribute('aria-pressed',String(id==='guide'));$('transfer').setAttribute('aria-pressed',String(id==='transfer'));
 put($('audio'),'active',Boolean(active));put($('audio'),'flavor',active);
 for(const layout of [1,2])$('layout-'+layout).setAttribute('aria-pressed',String(draft.firstMusicPage===layout));
 for(const [i,row] of rows.entries()){
  const wrote=draft.edges[i],e=study.edges[i];
  put(row,'decision',wrote.decision);put(row,'tick',wrote.tick);
  say(row,endWord(i)+' · 第 '+e.afterMeasure+' 小节末：'+choice('decision',wrote.decision)+
   (wrote.decision==='facing'?'；不写手翻时刻。':wrote.tick===null?'；未预约。':'；刻 '+wrote.tick+'。'));
 }
 say($('brief'),study.title+' · 固定分谱 '+study.source.meter+'，页边在第 '+study.breaks[0]+'、'+study.breaks[1]+' 小节末。手翻 '+seconds(study.source.turnSeconds*1000)+'；另留读谱或恢复 '+seconds(study.readAheadRequiredMs)+'。');
 reflectStand();
}
function cleanFeedback(){
 const r=$('result');for(const k of ['pass','layout','timing','visibility'])delete r.dataset[k];
 r.textContent='';$('feedback').replaceChildren();
}
function halt(msg,reset=false){
 version++;audio.stop();active=null;turning=false;if(reset){initial();status('idle','在起始实开谱面。');}
 if(msg)say($('audio'),msg);reflect();
}
function selectStudy(next){
 if(next===id)return;halt();
 id=next;study=getStudy(id);draft=drafts[id];tool='layout';edge=0;stagePage=null;pending=null;focus=null;
 initial();writeSource();cleanFeedback();status('idle','换谱后不开声，当前是该版本的起始谱面。');
 say($('audio'),'主动操作前不播放。固定音高、音长、提示与速度均不受装订改写。');reflect();
}
function changeTool(value){tool=value;pending=null;stagePage=null;focus=null;reflect();}
function changeEdge(value){edge=value;pending=null;stagePage=null;focus=null;reflect();}
function choose(kind,value){
 if(kind==='page'){stagePage=Math.min(fit.pages-1,Math.max(0,fit.page+value));focus=null;draw();return;}
 if(kind==='edge'){changeEdge(value);return;}
 if(kind!==tool)changeTool(kind);
 if(tool==='turn'&&!turnAllowed())return;
 pending=value;reflect();
}
function returnFocus(){
 const target=pending!==null&&!$('commit').disabled?$('commit'):$('value').disabled?$('tool'):$('value');
 target.focus({preventScroll:true});$('controls').scrollIntoView({block:'nearest'});
}
const markerOrder={start:0,open:1,ready:2,facing:3,conflict:4};
function markers(plan){
 return plan.windows.flatMap(w=>{
  const mk=(kind,atMs)=>({order:markerOrder[kind],kind,atMs,w});
  if(w.movesPaper)return [mk('start',w.startMs),mk('open',w.endMs),mk('ready',w.readyMs)];
  if(w.decision==='facing'&&w.expectedDecision==='facing')return [mk('facing',w.boundaryMs)];
  return [mk('conflict',w.boundaryMs)];
 });
}
function presentation(mark){
 const {w,kind}=mark,warning=w.usable?'':' 这项安排未满足本题时限。';
 if(kind==='start'){
  turning=true;status('turn-start','开始用手翻过'+endWord(w.index)+'页边。'+warning);
 }else if(kind==='open'){
  turning=false;physical=w.visibleAfter;leaf=w.toPage;status('turn-open','纸已翻到实开页：'+physical.join('、')+'。'+warning);
 }else if(kind==='ready'){
  status('turn-ready','已走完写入的翻页与恢复窗口。'+warning);
 }else if(kind==='facing'){
  if(physical.includes(w.toPage)){leaf=w.toPage;status('facing','换读已打开的对页：页 '+leaf+'。没有手翻。'+warning);}
  else status('conflict','按草稿，这一刻要换读的页还未露出。');
 }else status('conflict','写入的动作与这道编定页边不相符，未替你移动纸页。');
 reflectStand();
}
async function play(which){
 if($('mute').checked||document.hidden)return;
 if(which==='rehearsal'&&!grade(id,draft).complete)return;
 halt();const token=version;active=which;initial();
 const plan=which==='rehearsal'?visibilityPlan(id,draft):auditionPlan(id);
 const isTrial=which==='rehearsal';
 status(isTrial?'trial-start':'source-start',isTrial?'按草稿排练，原谱不变。':'只听原谱，不移动纸页。');
 say($('audio'),isTrial?'播放固定原谱及你写入的动作。':'正在播放固定原谱。');reflect();
 try{
  await audio.play(plan,{
   markers:isTrial?markers(plan):[],
   onMarker:m=>{if(token===version)presentation(m);},
   finished:completed=>{
    if(token!==version)return;
    active=null;turning=false;
    say($('audio'),completed?'固定原谱播放结束。':'音频中断。没有自动继续。');
    status(completed?'complete':'interrupted',isTrial?'排练'+(completed?'结束。保留最终看到的谱面。':'中断。'):completed?'固定原谱听完，纸页未移动。':'固定原谱提前中断。');
    reflect();
   }
  });
 }catch{
  if(token!==version)return;
  active=null;turning=false;status('unavailable','音频不可用，可以用固定谱面和动作检查。');say($('audio'),'当前设备无法播放合成音。');reflect();
 }
}
function review(){
 const g=grade(id,draft),visibility=g.edges.every(e=>e.decisionPass),timing=g.edges.every(e=>e.timingPass);
 const r=$('result');put(r,'pass',g.pass);put(r,'layout',g.layoutPass);put(r,'visibility',visibility);put(r,'timing',timing);
 if(g.pass&&id==='guide')unlocked=true;
 say(r,g.pass?'这份装订、可见性和动作时间均通过本课核对。':g.complete?'草稿还存在不符项。':'先写起始装订、两道过边方式，以及该动手翻的预约。');
 const lines=g.edges.map((e,i)=>{
  const source=endWord(i)+'页边：';
  if(e.expectedDecision===null)return source+'先写起始装订，再判断是否需要手翻。';
  if(e.decision===null)return source+'尚未写入过边方式。';
  if(!e.decisionPass)return source+(e.expectedDecision==='flip'?'装订所需的下一张目前不可见。':'装订让下一张已在对页；不为这里写手翻。');
  if(e.decision==='facing')return source+'不动手翻。'+(e.timingPass?'对页提前可见，留足本题读谱余量。':'对页没有提前露出到足够久。');
  if(!e.timingPass)return source+(!e.startsAfterRelease||!e.withinRest||!e.turnClearOfSound?'动作占到仍发声的原谱或越出原谱休止。':
   '手翻后的恢复没有赶上固定提示。')+(e.marginMs===null?'':' 相对提示余量 '+fmt.format(e.marginMs)+' ms。');
  return source+'实际翻页。相对固定提示余量 '+fmt.format(e.marginMs)+' ms。';
 });
 $('feedback').replaceChildren(...lines.map(t=>{const li=document.createElement('li');li.textContent=t;return li;}));reflect();
}
$('tool').addEventListener('change',e=>changeTool(e.currentTarget.value));
$('edge').addEventListener('change',e=>changeEdge(Number(e.currentTarget.value)));
$('value').addEventListener('change',e=>{const v=e.currentTarget.value;pending=v===''?null:tool==='decision'?v:Number(v);reflect();});
$('commit').addEventListener('click',()=>{
 if(pending===null||(tool==='turn'&&!turnAllowed()))return;
 const isPlayingTrial=active==='rehearsal';if(isPlayingTrial)halt('旧排练已停止。可主动重播新草稿。');
 draft=drafts[id]=update(id,draft,{kind:tool,index:edge,value:pending});pending=null;focus=null;cleanFeedback();
 if(tool==='layout'||isPlayingTrial){initial();status('idle','已写起始谱架。还没有移动纸页。');}
 reflect();
});
$('layout-1').addEventListener('click',()=>choose('layout',1));$('layout-2').addEventListener('click',()=>choose('layout',2));
$('guide').addEventListener('click',()=>selectStudy('guide'));$('transfer').addEventListener('click',()=>{if(unlocked)selectStudy('transfer');});
$('audition').addEventListener('click',()=>play('source'));$('rehearse').addEventListener('click',()=>play('rehearsal'));
$('stop').addEventListener('click',()=>halt('已经停止。不会自动播放。',true));
$('mute').addEventListener('change',()=>halt($('mute').checked?'已静音。':'已解除静音，需主动试听。'));
$('check').addEventListener('click',review);
$('reset').addEventListener('click',()=>{
 halt();draft=drafts[id]=emptyDraft(id);tool='layout';edge=0;pending=null;focus=null;stagePage=null;
 cleanFeedback();initial();status('idle','本谱草稿已经清空。');reflect();
});
$('return-controls').addEventListener('click',e=>{e.preventDefault();returnFocus();});
function atPointer(e){
 if(!fit)return null;
 const r=canvas.getBoundingClientRect();
 return hitBoundPartSpread(fit,e.clientX-r.left-canvas.clientLeft,e.clientY-r.top-canvas.clientTop);
}
canvas.addEventListener('pointerdown',e=>{
 const at=e.isPrimary&&e.button===0?atPointer(e):null;
 pointer=at?{id:e.pointerId,at,x:e.clientX,y:e.clientY}:null;
});
canvas.addEventListener('pointerup',e=>{
 const t=atPointer(e),same=pointer&&e.pointerId===pointer.id&&t?.kind===pointer.at.kind&&t.value===pointer.at.value&&Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y)<13;
 pointer=null;if(same)choose(t.kind,t.value);
});
for(const name of ['pointercancel','pointerleave','blur'])canvas.addEventListener(name,()=>{pointer=null;});
canvas.addEventListener('keydown',e=>{
 if(!fit)return;
 if(['ArrowLeft','ArrowRight'].includes(e.key)){
  e.preventDefault();const choices=fit.options,i=choices.findIndex(t=>t.kind===focus?.kind&&t.value===focus?.value),delta=e.key==='ArrowRight'?1:-1;
  focus=choices[i<0?delta<0?choices.length-1:0:(i+delta+choices.length)%choices.length];draw();
 }else if(e.key==='PageUp'||e.key==='PageDown'){e.preventDefault();choose('page',e.key==='PageUp'?-1:1);}
 else if(e.key==='Enter'){e.preventDefault();if(focus)choose(focus.kind,focus.value);returnFocus();}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&active)halt('已经停止。',true);});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&active)halt('切到后台，声音停止。',true);});
window.addEventListener('pagehide',()=>halt());for(const l of document.querySelectorAll('.bps-nav a'))l.addEventListener('click',()=>halt());
window.addEventListener('resize',draw,{passive:true});if(globalThis.ResizeObserver)new ResizeObserver(draw).observe(canvas);
forced.addEventListener?.('change',useCanvas);
writeSource();useCanvas();reflect();
