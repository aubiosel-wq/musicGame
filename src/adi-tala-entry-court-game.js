import {getStudy,emptyDraft,update,grade,auditionPlan,gestureLesson} from './adi-tala-entry-court-model.js';
import {createAdiTalaAudio} from './adi-tala-entry-court-audio.js';
import {projectAdiTalaCourt,hitAdiTalaCourt,drawAdiTalaCourt} from './adi-tala-entry-court-scene.js';

const $=id=>document.getElementById('ate-'+id);
const canvas=$('canvas'),audio=createAdiTalaAudio(),forced=matchMedia('(forced-colors: active)');
let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{}
let id='guide',meta=getStudy(id),draft=emptyDraft(id),tool='gesture',station=0,pending=null;
let fit=null,through=false,playing=null,version=0,won=false,lessonShown=false;
const receipts={guide:{heard:false,assisted:false,draft},transfer:{heard:false,assisted:false,draft:emptyDraft('transfer')}};
const evidence=()=>receipts[id];
const tooling=['grouping','gesture','entry','return'];
const exactSeconds=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2});
const toolNames={grouping:'分组',gesture:'手势',entry:'第一轮入点',return:'跨轮后新起音'};
const phase=()=>tool==='entry'||tool==='return';
const rows=Array.from({length:8},(_,i)=>{
 const li=document.createElement('li');li.dataset.station=String(i);$('rows').append(li);return li;
});
const put=(node,key,val)=>{const s=String(val??'');if(node.dataset[key]!==s)node.dataset[key]=s;};
const say=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
const option=(id,label)=>new Option(label,id);
function tickLabel(t,origin=0){
 const k=t-origin,s=meta.subdivisions;
 return '第 '+(Math.floor(k/s)+1)+' 拍 / '+(k%s===0?'拍首':'细分 '+(k%s+1));
}
function eventLabel(t){
 return t>=meta.totalTicks?'训练录音终点':('第 '+(1+Math.floor(t/meta.ticksPerCycle))+' 轮 · '+tickLabel(t,Math.floor(t/meta.ticksPerCycle)*meta.ticksPerCycle));
}
function word(list,key){return list.find(o=>o.id===key)?.label??null;}
function choiceName(){
 if(pending===null)return null;
 if(phase())return tickLabel(pending);
 return word(tool==='gesture'?meta.gesturesOptions:meta.groupings,pending);
}
function previewName(){
 const named=choiceName();
 if(!named)return (tool==='grouping'?'分组':'当前第 '+(station+1)+' 拍')+'：尚未预选。';
 if(tool==='gesture')return '第 '+(station+1)+' 拍 · '+named;
 return toolNames[tool]+' · '+named;
}
function draw(){
 if(!ctx||canvas.hidden||forced.matches)return;
 const w=canvas.clientWidth,h=canvas.clientHeight;if(w<=0||h<=0)return;
 const dpr=Math.max(1,Math.min(2,devicePixelRatio||1)),bw=Math.round(w*dpr),bh=Math.round(h*dpr);
 if(canvas.width!==bw)canvas.width=bw;if(canvas.height!==bh)canvas.height=bh;
 ctx.setTransform(bw/w,0,0,bh/h,0,0);fit=projectAdiTalaCourt(w,h,meta,{station,tool,pending});
 drawAdiTalaCourt(ctx,fit,meta,draft,{station,tool,pending});
}
function canvasAvailability(){
 const available=Boolean(ctx&&!forced.matches);canvas.hidden=!available;$('fallback').hidden=available;
 $('stage-keys').hidden=!available;
 if(available)draw();
}
function revealAssist(){
 const table=$('assist-events'),body=table.tBodies[0],parts=auditionPlan(id,'source').events.filter(e=>e.voice==='phrase');
 body.replaceChildren(...parts.map((note,i)=>{
  const tr=document.createElement('tr');tr.dataset.start=note.startTick;tr.dataset.end=note.endTick;
  [String(i+1),eventLabel(note.startTick)+'（'+note.startTick+'）',eventLabel(note.endTick)+'（'+note.endTick+'）'].forEach(value=>{const td=document.createElement('td');td.textContent=value;tr.append(td);});
  return tr;
 }));
 table.hidden=false;
}
function reflect(){
 say($('brief'),meta.title+' · 一轮 '+meta.beatsPerCycle+' 拍，每拍 '+meta.subdivisions+' 个等分，共 '+meta.cycles+' 轮（'+exactSeconds.format(meta.durationMs/1000)+' 秒）。');
 say($('guide-hint'),id==='guide'?'从开头等响的脉冲数出细分。先找旋律真正第一次出声，再找跨轮后第一次重新起音。听到持续音时继续数，不把它当成又起了一个音。':'这次分拍和短句都换了。按此版本各自核对，不搬用导练的偏移。');
 $('tool').value=tool;$('station').value=station;$('station').disabled=tool==='grouping';
 const kind=tool==='grouping'?'分组':tool==='gesture'?'手势':'第 '+(station+1)+' 拍内细分';
 say($('value-label').querySelector('span'),kind);
 const provided=tool==='grouping'?meta.groupings:tool==='gesture'?meta.gesturesOptions:
  Array.from({length:meta.subdivisions},(_,i)=>({id:station*meta.subdivisions+i,label:i===0?'此拍起点':('细分 '+(i+1))}));
 const own=$('value'),key=tool+':'+(phase()?id+':'+station:'same');
 if(own.dataset.options!==key){own.replaceChildren(option('','未选'),...provided.map(v=>option(v.id,v.label)));own.dataset.options=key;}
 own.value=pending??'';$('commit').disabled=pending===null;
 say($('selection'),previewName()+(pending!==null?'；待写入。':'可用轮廓台或原生选项。'));
 say($('preview'),previewName());
 for(const [i,row] of rows.entries()){
  const value=draft.gestures[i];
  put(row,'value',value);say(row,'第 '+(i+1)+' 拍 · '+(word(meta.gesturesOptions,value)??'未写入'));
 }
 for(const key of ['grouping','entry','return']){
  const value=key==='grouping'?draft.grouping:draft[key+'Tick'],node=$(key);
  put(node,'value',value);say(node,toolNames[key]+'：'+(value===null?'未写入':key==='grouping'?word(meta.groupings,value):tickLabel(value)));
 }
 $('guide').setAttribute('aria-pressed',String(id==='guide'));$('transfer').setAttribute('aria-pressed',String(id==='transfer'));
 $('transfer').disabled=!won;$('lesson').hidden=id!=='guide';$('lesson-notes').hidden=id!=='guide'||!lessonShown;
 $('assist-events').hidden=!evidence().assisted;$('assist').setAttribute('aria-expanded',String(evidence().assisted));
 $('lesson').setAttribute('aria-expanded',String(lessonShown&&id==='guide'));
 $('source').disabled=$('mute').checked;$('gesture-audio').disabled=$('mute').checked;
 $('stop').disabled=playing===null;
 put($('audio'),'active',playing!==null);put($('audio'),'flavor',playing);put($('audio'),'sourceComplete',evidence().heard);
 put($('audio'),'assisted',evidence().assisted);
 draw();
}
function clearResult(){
 const node=$('result');
 for(const k of ['pass','grouping','gesture','entry','return','mode'])delete node.dataset[k];
 node.textContent='';$('feedback').replaceChildren();
}
function cue(t){say($('audio'),t);}
function stop(t){
 version++;audio.stop();playing=null;reflect();if(t)cue(t);
}
function stationTo(i){station=i;pending=null;reflect();}
function choose(value){
 if(tool==='grouping'||tool==='gesture')pending=value;
 else pending=station*meta.subdivisions+Number(value);
 reflect();
}
function focusCommit(){
 const target=pending===null?$('value'):$('commit');target.focus({preventScroll:true});$('controls').scrollIntoView({block:'nearest'});
}
function start(flavor){
 if($('mute').checked||document.hidden)return;
 stop();const token=version,study=id;playing=flavor;reflect();
 cue(flavor==='source'?'正在完整听源。听源期间没有闪灯、位置指针或答案标记。':'正在听均匀脉冲与已写的拍掌。点指和翻掌不发声；不计为听源。');
 audio.play(auditionPlan(id,flavor,draft),({completed})=>{
  if(token!==version||study!==id)return;
  playing=null;
  if(flavor==='source'&&completed&&!document.hidden){
   evidence().heard=true;cue(evidence().assisted?'完整听源已记录；本题用过谱面辅助，仍按辅助路径检查。':'完整听源已记录。可以独立核对入点。');
  }else if(completed)cue('拍掌对照结束；不计为听源。');
  else cue('声音提前中断。此次没有产生完整听源记录。');
  reflect();
 }).catch(()=>{
  if(token!==version||study!==id)return;
  playing=null;reflect();cue('声音不可用。可先检查手势，或明确打开谱面辅助。');
 });
}
function useCase(next){
 if(next===id)return;
 stop();id=next;meta=getStudy(id);draft=evidence().draft;station=0;tool='gesture';pending=null;clearResult();
 if(evidence().assisted)revealAssist();else $('assist-events').tBodies[0].replaceChildren();reflect();
 cue(evidence().assisted?'这是已打开谱面辅助的版本，完整听源不改变该标记。':evidence().heard?'这一版本之前已完整听过。继续练习或再次播放。':'主动操作前不播放。此版本尚无完整听源。');
}
$('station').replaceChildren(...getStudy('guide').gestures.map(g=>option(g.index,'第 '+g.count+' 拍')));
$('station').addEventListener('change',e=>stationTo(Number(e.currentTarget.value)));
$('tool').addEventListener('change',e=>{
 const value=e.currentTarget.value;if(!tooling.includes(value))return;
 tool=value;pending=null;reflect();
});
$('value').addEventListener('change',e=>{
 const v=e.currentTarget.value;pending=v===''?null:(phase()?Number(v):v);reflect();
});
$('commit').addEventListener('click',()=>{
 if(pending===null)return;
 if(playing==='gesture'&&tool==='gesture'&&draft.gestures[station]!==pending)stop('已停下旧拍掌预听。可主动试听新草稿。');
 evidence().draft=draft=update(id,draft,{kind:tool,index:station,value:pending});pending=null;clearResult();reflect();
});
$('source').addEventListener('click',()=>start('source'));$('gesture-audio').addEventListener('click',()=>start('gesture'));
$('stop').addEventListener('click',()=>stop('已停止。提前停止不产生新的完整听源记录。'));
$('mute').addEventListener('change',()=>stop($('mute').checked?'已静音。不会自动播放。':'已解除静音。主动操作才会播放。'));
$('guide').addEventListener('click',()=>useCase('guide'));$('transfer').addEventListener('click',()=>{if(won)useCase('transfer');});
$('reset').addEventListener('click',()=>{
 stop();evidence().draft=draft=emptyDraft(id);station=0;tool='gesture';pending=null;
 evidence().heard=false;clearResult();reflect();
 cue(evidence().assisted?'草稿和完整听源已清空。已见谱面仍按辅助路径记。':'已清空草稿和完整听源。');
});
$('lesson').addEventListener('click',()=>{
 const guide=gestureLesson(id);if(!guide)return;
 lessonShown=!lessonShown;
 if(lessonShown){
  const summary=document.createElement('li');summary.textContent='先做一组 laghu 四数，再做两组 drutam，各两数。';
  $('lesson-notes').replaceChildren(summary,...guide.stations.map(g=>{
   const li=document.createElement('li');li.textContent='第 '+g.count+' 拍：'+g.label;return li;
  }));
 }
 reflect();
});
$('assist').addEventListener('click',()=>{
 if(evidence().assisted)return;
 stop();evidence().assisted=true;revealAssist();clearResult();reflect();
 cue('已打开同一音源的旋律事件。接下来属于谱面辅助，不等同于听辨完成。');
});
function feedback(lines){
 $('feedback').replaceChildren(...lines.map(v=>{const li=document.createElement('li');li.textContent=v;return li;}));
}
$('check').addEventListener('click',()=>{
 const g=grade(id,draft),hasPhase=evidence().heard||evidence().assisted,node=$('result');
 put(node,'mode',evidence().assisted?'score-assisted':hasPhase?'listening':'structure-only');
 put(node,'pass',hasPhase&&g.pass);put(node,'grouping',g.groupingPass);put(node,'gesture',g.gesturePass);
 put(node,'entry',hasPhase?g.entryPass:'unchecked');put(node,'return',hasPhase?g.returnPass:'unchecked');
 feedback([
  g.groupingPass?'分组符合当前阿迪塔拉练习。':'分组尚不符；总拍数相同也可能分组不同。',
  g.gesturePass?'八个手势位置全对。':('请重看拍位：'+g.gestures.filter(v=>!v.pass).map(v=>v.count).join('、')+'。'),
  !hasPhase?'先完整听源，或显式打开谱面辅助，才核对两个起点。':g.entryPass?'第一轮出声位置正确。':'第一轮进点还不对；循环起点不一定是短句的第一处起音。',
  ...(hasPhase?[g.returnPass?'跨轮后的第一次新起音正确。':'跨轮后的新起音还不对。跨过边界的持续音不是一次新起音。']:[]),
 ]);
 if(hasPhase&&g.pass&&id==='guide')won=true;
 node.textContent=!hasPhase?'只核对分组与手势。尚未核对听辨位置。':g.pass?(evidence().assisted?'通过谱面辅助练习。':'通过合成例题的听辨与手势核对。'):'草稿尚有不符项目。';
 reflect();
});
function pointerHit(e){
 if(!fit)return null;
 const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left-canvas.clientLeft,y=e.clientY-rect.top-canvas.clientTop;
 return hitAdiTalaCourt(fit,x,y);
}
let pointer=null;
canvas.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||e.button!==0)return;
 const hit=pointerHit(e);pointer=hit?{id:e.pointerId,hit,x:e.clientX,y:e.clientY}:null;
});
canvas.addEventListener('pointerup',e=>{
 if(!pointer||pointer.id!==e.pointerId)return;
 const hit=pointerHit(e),same=Math.hypot(pointer.x-e.clientX,pointer.y-e.clientY)<14&&hit?.kind===pointer.hit.kind&&hit.value===pointer.hit.value;
 pointer=null;if(!same)return;
 if(hit.kind==='station')stationTo(hit.value);else choose(hit.value);
});
for(const event of ['pointercancel','pointerleave'])canvas.addEventListener(event,()=>{pointer=null;});
canvas.addEventListener('keydown',e=>{
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
  e.preventDefault();stationTo((station+(e.key==='ArrowRight'?1:7))%8);
 }else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
  e.preventDefault();const list=tool==='grouping'?meta.groupings:tool==='gesture'?meta.gesturesOptions:
   Array.from({length:meta.subdivisions},(_,i)=>({id:i}));
  const id=phase()&&pending!==null?pending%meta.subdivisions:pending;
  const current=list.findIndex(x=>x.id===id),step=e.key==='ArrowDown'?1:-1;
  choose(list[current<0?(step>0?0:list.length-1):(current+step+list.length)%list.length].id);
 }else if(e.key==='Enter'){e.preventDefault();focusCommit();}
});
$('return-controls').addEventListener('click',e=>{e.preventDefault();focusCommit();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&playing!==null)stop('已停止。');});
window.addEventListener('pagehide',()=>stop());
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing!==null)stop('页面已离开前台，声音停止。');});
for(const link of document.querySelectorAll('.ate-nav a'))link.addEventListener('click',()=>stop());
window.addEventListener('resize',draw,{passive:true});if(globalThis.ResizeObserver)new ResizeObserver(draw).observe(canvas);
forced.addEventListener?.('change',canvasAvailability);
canvasAvailability();reflect();
