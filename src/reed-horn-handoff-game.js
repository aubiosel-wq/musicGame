import {
  REED_HORN_CASES,REED_HORN_RATE,blankReedHornDraft,writeReedHornDraft,gradeReedHornDraft,reedHornAudioPlan,
} from './reed-horn-handoff-model.js';
import {scheduleReedHornAudio} from './reed-horn-handoff-audio.js';

const room=document.getElementById('rhh-room'),host=document.getElementById('rhh-host');
const keys=['note','slot'], facts=['written','sounding','exchange','accepted','complete'];
const cases=Object.values(REED_HORN_CASES);
const trims=(n,min,max)=>Math.max(min,Math.min(max,n));
const sec=f=>(f/REED_HORN_RATE).toFixed(3);
const pitch=midi=>Number.isInteger(midi)?['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][midi%12]+(Math.floor(midi/12)-1):'未写';
const square=(id,x,y,width,height=46)=>({id,x,y,width,height});
const inside=(p,x,y)=>Math.abs(x-p.x)<=p.width/2&&Math.abs(y-p.y)<=p.height/2;

function gameTargets(w,h,current){
 const make=(items,y)=>{
  const stride=Math.min(132,(w-10)/items.length);
  return items.map(({id},i)=>square(id,w/2+(i-(items.length-1)/2)*stride,y,Math.max(44,stride-4)));
 };
 return {note:make(current.notes,h*.426),slot:make(current.slots,h*.868)};
}
function poly(c,points,fill,stroke,width=1){
 c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
 c.fillStyle=fill;c.fill();
 if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function line(c,points,color,width=1,dash=[]){
 c.beginPath();c.setLineDash(dash);points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.strokeStyle=color;c.lineWidth=width;c.stroke();c.setLineDash([]);
}
function words(c,text,x,y,color,max,size=11){
 c.fillStyle=color;c.font='700 '+size+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(text,x,y,Math.max(1,max));
}
function point(c,x,y,r,fill,edge){
 c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=fill;c.fill();
 if(edge){c.lineWidth=1.4;c.strokeStyle=edge;c.stroke();}
}
function tile(c,p,caption,selected){
 const {x,y,width:w}=p, r=w/2-1.5;
 poly(c,[[x-r,y+14],[x+r,y+14],[x+r-4,y+20],[x-r+4,y+20]],'#10252d','#637d76');
 poly(c,[[x-r,y+14],[x+r,y+14],[x+r-4,y-16],[x-r+4,y-16]],selected?'#ffdf9c':'#2a5057',selected?'#fff2c0':'#85a39c',selected?2:1);
 words(c,caption,x,y-1,selected?'#242d2c':'#f6eee0',w-5,11);
}
function instrument(c,x,y,w,tone,bell){
 // Distinct silhouette placards on the depth deck; not dimensional instrument drawings.
 const v=[[-w*.43,3],[w*.36,-8]];
 line(c,[[x+v[0][0]+1,y+v[0][1]+4],[x+v[1][0]+1,y+v[1][1]+4]],'#102b32',4.6);
 line(c,[[x+v[0][0],y+v[0][1]],[x+v[1][0],y+v[1][1]]],tone,3);
 for(const f of [.34,.45,.56,.67])point(c,x+v[0][0]+(v[1][0]-v[0][0])*f,y+v[0][1]+(v[1][1]-v[0][1])*f,1.15,'#f3f2ed');
 if(bell)point(c,x+v[1][0],y+v[1][1],3.6,'#b7e6d1','#152b31');
 else poly(c,[[x+w*.28,y-7],[x+w*.44,y-12],[x+w*.45,y-6]],tone);
}
function draw(c,w,h,entry,draft,planFrame,projected){
 const bg=c.createLinearGradient(0,0,w*.38,h);
 bg.addColorStop(0,'#183f43');bg.addColorStop(.41,'#253f4a');bg.addColorStop(1,'#141f2e');
 c.fillStyle=bg;c.fillRect(0,0,w,h);
 const pane=[[w*.10,34],[w*.90,34],[w*.985,117],[w*.015,117]];
 poly(c,pane,'#30494f','#8aac9d');
 poly(c,[pane[3],pane[2],[w*.965,125],[w*.035,125]],'#102c35','#8aac9d');
 words(c,'分谱柜 / WRITTEN',w*.5,19,'#baf2d8',w-20,12);
 for(let i=0;i<5;i++){
  const y=53+i*11;line(c,[[w*.13,y],[w*.87,y]],'#91b1a8',.9);
 }
 words(c,'𝄞',w*.19,73,'#d0e0d1',24,30);
 const selected=entry.notes.find(x=>x.id===draft.note);
 if(selected){
  const letter=selected.id[0].toUpperCase(),octave=Number(selected.id.slice(-1));
  const y=trims(97-(['E','F','G','A','B','C','D'].indexOf(letter)+(octave-4)*7-(letter==='C'||letter==='D'?7:0))*5.5,42,110);
  const x=w*.59;
  c.beginPath();c.ellipse(x,y,7,4,-.22,0,2*Math.PI);c.fillStyle='#ffdf9c';c.fill();
  line(c,[[x+5,y],[x+5,Math.max(31,y-20)]],'#ffe8ad',1.8);
  if(selected.id.includes('sharp')||selected.id.includes('flat'))
    words(c,selected.id.includes('double')?'𝄪':selected.id.includes('sharp')?'♯':'♭',x-15,y,'#ffdf9c',16,15);
  for(let ledger=42;ledger>=y-1;ledger-=11)line(c,[[x-10,ledger],[x+10,ledger]],'#d7e0cc');
  for(let ledger=108;ledger<=y+1;ledger+=11)line(c,[[x-10,ledger],[x+10,ledger]],'#d7e0cc');
  words(c,selected.label,w*.79,109,'#ffdf9c',w*.22,10);
 }else words(c,'未放入音头',w*.62,109,'#dbddd0',w*.54,10);
 projected.note.forEach((p,i)=>tile(c,p,entry.notes[i].label,p.id===draft.note));

 const left=w*.074,right=w*.926,axisY=241;
 const limit=entry.concert.end, x=f=>left+(right-left)*(f/limit);
 const deck=[[w*.142,197],[w*.858,197],[w*.975,282],[w*.025,282]];
 poly(c,deck,'#263d49','#80a69e');
 for(let i=0;i<=5;i++)line(c,[[w*.142+i*w*.1432,197],[w*.025+i*w*.19,282]],'#70899675',1);
 for(const y of [212,228,254,268])line(c,[[w*.075,y],[w*.925,y]],'#8ea69355');
 words(c,'单人换管 / ONE PLAYER',w*.5,183,'#baf2d8',w-18,12);
 words(c,'双簧管',w*.19,211,'#ffe0a3',w*.28,11);
 words(c,'英国管 (F)',w*.81,211,'#bff5dc',w*.32,11);
 instrument(c,w*.18,226,Math.min(74,w*.26),'#d6aa73',false);
 instrument(c,w*.81,226,Math.min(78,w*.28),'#8dcbb4',true);
 line(c,[[left,axisY],[right,axisY]],'#849a9a',3);
 line(c,[[x(entry.oboe.start),axisY],[x(entry.oboe.end),axisY]],'#e8ba7a',7);
 line(c,[[x(entry.gap.start),axisY],[x(entry.gap.end),axisY]],'#87d7be',7,[4,3]);
 line(c,[[x(entry.concert.start),axisY],[x(entry.concert.end),axisY]],'#e5d6d4',7);
 const slot=entry.slots.find(s=>s.id===draft.slot);
 if(slot){
  const a=x(slot.start),b=x(slot.start+entry.exchangeFrames),y=259;
  line(c,[[a,y],[b,y]],'#fff1a0',3);
  line(c,[[a,y-5],[a,y+5]],'#ffedc5',1.3);line(c,[[b,y-5],[b,y+5]],'#ffedc5',1.3);
  const px=Number.isFinite(planFrame)?x(trims(planFrame,slot.start,slot.start+entry.exchangeFrames)):(a+b)/2;
  point(c,px,y,5,'#fff1a0','#183138');
 }
 projected.slot.forEach((p,i)=>{
  const s=entry.slots[i],on=s.id===draft.slot;
  line(c,[[x(s.start),axisY+3],[p.x,p.y-19]],on?'#ffe6af':'#a0b7ac75',on?1.35:1,[3,3]);
  tile(c,p,sec(s.start)+' 秒',on);
 });
 words(c,'时间依据：双簧管尾音 / 静默 / 英国管接奏',w*.5,h-13,'#c4d9d0',w-10,10);
}

if(room&&host){
 host.innerHTML=`
 <p class="rhh-eyebrow">REED HANDOFF / SECOND STAND</p>
 <h2>双簧换管桥</h2>
 <p>同一位演奏员先吹双簧管，再换成 F 调英国管。保持指挥总谱的实音与接奏时刻不变，在分谱柜写新乐器的高音谱，再把换管路段放进静默处。</p>
 <p class="rhh-rule">双簧管按实音记谱；本案英国管的实音比书写低纯五度。记谱、实际发出的音高和同一演奏员的换管时间独立核对。时间模型是本案道具，不规定真人需要几秒或是否能安全换管。</p>
 <div class="rhh-row"><label for="rhh-case">练习案卷</label><select id="rhh-case"></select></div>
 <section class="rhh-brief" aria-labelledby="rhh-title">
  <h3 id="rhh-title"></h3>
  <ol class="rhh-legend" id="rhh-cue" aria-label="锁定总谱"></ol>
  <p id="rhh-coach" class="rhh-rule">导练提示：写英国管分谱时，从实音往上找纯五度，并按音名字母计五度。例如实音 E4 要写 B4，不是虽然同响却写成其他音名。先确认前一音结束和接奏的起音，再放入换管路段。</p>
 </section>
 <div class="rhh-layout">
  <section class="rhh-panel" aria-labelledby="rhh-scene-title">
   <h3 id="rhh-scene-title">立体分谱柜与换管轨</h3>
   <canvas id="rhh-canvas" aria-hidden="true"></canvas>
   <p id="rhh-map-help" class="rhh-caption">上层点击音头写入高音谱，下层点击开工时刻，将同一位演奏员的换管路段放到时间轨。不会改变总谱的接奏点。</p>
   <p id="rhh-fallback" class="rhh-caption" hidden>图形路径不可用。用书写音和换管开工时刻菜单放入同样的草稿；纸面核对与试听不变。</p>
  </section>
  <section class="rhh-panel" aria-labelledby="rhh-desk-title">
   <h3 id="rhh-desk-title">房间工位：写音与换管</h3>
   <div class="rhh-fields">
    <div><label for="rhh-note">英国管分谱音</label><select id="rhh-note"></select></div>
    <div><label for="rhh-slot">换管开工时刻</label><select id="rhh-slot"></select></div>
   </div>
   <p id="rhh-draft-text" class="rhh-caption"></p>
   <div class="rhh-controls">
    <button type="button" id="rhh-check">分别核对三项</button>
    <button type="button" id="rhh-reset">清空此案草稿</button>
   </div>
   <section class="rhh-receipt" id="rhh-result" aria-live="polite" aria-atomic="true" hidden></section>
   <h3>听对照 · 保留接奏点</h3>
   <div class="rhh-controls">
    <button type="button" id="rhh-reference">听总谱参考</button>
    <button type="button" id="rhh-draft">听当前草稿</button>
    <button type="button" id="rhh-stop" disabled>停止试听</button>
   </div>
   <p id="rhh-audio" role="status" data-state="idle">未试听。两段音色均为合成示意。</p>
   <p id="rhh-monitor" class="rhh-caption"></p>
  </section>
 </div>
 <p class="rhh-links"><a href="https://isfee.music.indiana.edu/englishHornRR" target="_blank" rel="noreferrer">Indiana University：英国管实音与音域</a> <a href="https://cas.umw.edu/music/files/2020/09/Piano-Proficiency-Exam-Appendix.pdf#page=17" target="_blank" rel="noreferrer">University of Mary Washington：配器移调表</a></p>
 `;
 const $=name=>document.getElementById('rhh-'+name),canvas=$('canvas');
 const forced=matchMedia('(forced-colors: active)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const drafts=Object.fromEntries(cases.map(entry=>[entry.id,blankReedHornDraft()]));
 const oldMonitor=document.getElementById('rc-transport'),oldStop=document.getElementById('rc-stop');
 let active='guide',graphics=null,targetRects=null,context,scheduled=null,epoch=0,raf=0,timer=0,live=false;
 let height=0,width=0,ratio=1,frame=null,trigger=null,layout='',resizeFrame=0;
 const current=()=>REED_HORN_CASES[active], draft=()=>drafts[active];
 const n=(tag,value)=>{const e=document.createElement(tag);e.textContent=value;return e;};
 const eventStatus=(state,text)=>{$('audio').dataset.state=state;$('audio').textContent=text;};

 function paint(){
  if(!graphics||canvas.hidden||!room.open||!width||!height)return;
  const key=active+'/'+width+'/'+height;
  if(!targetRects||layout!==key){
   layout=key;targetRects=gameTargets(width,height,current());
   canvas.dataset.projection=JSON.stringify(targetRects);
  }
  graphics.setTransform(ratio,0,0,ratio,0,0);
  draw(graphics,width,height,current(),draft(),frame,targetRects);
 }
 function size(){
  if(!room.open)return;
  if(!forced.matches&&!graphics)try{graphics=canvas.getContext('2d');}catch{/* fallback */}
  const ok=Boolean(graphics&&!forced.matches);
  canvas.hidden=!ok;canvas.dataset.renderer=ok?'perspective':'unavailable';
  $('map-help').hidden=!ok;$('fallback').hidden=ok;
  if(!ok){
   targetRects=null;delete canvas.dataset.projection;return;
  }
  const r=canvas.getBoundingClientRect();
  width=r.width;height=r.height;ratio=Math.min(devicePixelRatio||1,2);
  const sw=Math.round(width*ratio),sh=Math.round(height*ratio);
  if(canvas.width!==sw)canvas.width=sw;
  if(canvas.height!==sh)canvas.height=sh;
  paint();
 }
 function clear(){
  const result=$('result');result.hidden=true;result.replaceChildren();
  for(const k of facts)delete result.dataset[k];
 }
 function stop(why='',restore=false){
  const was=live; const from=trigger;
  ++epoch;clearTimeout(timer);cancelAnimationFrame(raf);timer=raf=0;
  scheduled?.stop();scheduled=null;trigger=null;frame=null;live=false;
  if(restore&&document.activeElement===$('stop')&&room.open&&from?.isConnected)from.focus({preventScroll:true});
  $('stop').disabled=true;
  if(why&&was){eventStatus('cancelled',why);$('monitor').textContent='';}
  paint();
  return was;
 }
 function edited(why){
  if(!stop(why))eventStatus('idle','草稿未试听。音高与接奏时刻会在明确试听时显示。');
  $('monitor').textContent='';
  clear();
 }
 function showDraft(){
  const d=draft(),entry=current();
  $('note').value=d.note??'';$('slot').value=d.slot??'';
  const note=entry.notes.find(x=>x.id===d.note),slot=entry.slots.find(x=>x.id===d.slot);
  $('draft-text').textContent='草稿：'+(note?note.label:'未选书写音')+'；'+
   (slot?sec(slot.start)+'–'+sec(slot.start+entry.exchangeFrames)+' 秒换管':'未选换管时段')+'。';
  paint();
 }
 function renderCase(){
  const entry=current();
  $('case').value=entry.id;$('title').textContent=entry.title;$('coach').hidden=entry.id!=='guide';
  $('cue').replaceChildren(
   n('li','双簧管实音 '+entry.oboe.label+'，'+sec(entry.oboe.start)+'–'+sec(entry.oboe.end)+' 秒。'),
   n('li','同一演奏员静默：'+sec(entry.gap.start)+'–'+sec(entry.gap.end)+' 秒；本案的换管路段长 '+sec(entry.exchangeFrames)+' 秒。'),
   n('li','英国管必须在 '+sec(entry.concert.start)+' 秒接奏总谱实音 '+entry.concert.label+'；不能用延后起音来通过。')
  );
  $('note').replaceChildren(new Option('未写书写音',''),...entry.notes.map(v=>new Option(v.label,v.id)));
  $('slot').replaceChildren(new Option('未写开工时刻',''),...entry.slots.map(v=>new Option(v.label,v.id)));
  showDraft();
 }
 function write(field,id){
  if(!room.open||draft()[field]===id)return;
  const next=writeReedHornDraft(current(),draft(),field,id);
  if(!next||next[field]===draft()[field])return;
  edited('改动草稿后，旧试听已停止。');
  drafts[active]=next;showDraft();
 }
 function verify(){
  if(!room.open)return;
  const g=gradeReedHornDraft(current(),draft()),r=$('result'),entry=current();
  const criterion=(name,pass,reason)=>n('li',name+'：'+(pass?'符合':'待修')+'。'+reason);
  const list=document.createElement('ul');
  list.append(
   criterion('记谱',g.written,g.written?'按音名字母与纯五度正确书写。':g.sounding?'音响等同，但当前音名不是总谱实音往上的书写纯五度。':'检查音名字母、音区与纯五度。'),
   criterion('实音',g.sounding,g.actualMidi===null?'未写入接奏音。':'实际音高 '+pitch(g.actualMidi)+'，总谱要求 '+entry.concert.label+'。'),
   criterion('换管路段',g.exchange,g.exchange?'整个换管段位于静默窗内。':'须从前音结束到接奏起音之间完成整个换管段。')
  );
  r.replaceChildren(n('h4',g.accepted?'交接单通过':g.complete?'三项结果请分别核对':'还没有写完整'),list);
  for(const k of facts)r.dataset[k]=String(g[k]);
  r.hidden=false;
 }
 async function listen(event,kind){
  if(!room.open)return;
  if(oldMonitor&&!oldMonitor.hidden)oldStop?.click();
  stop();const token=epoch,entry=current(),d=draft(),plan=reedHornAudioPlan(entry,d,kind);
  trigger=event.currentTarget;live=true;$('stop').disabled=false;
  eventStatus('starting','正在启用合成试听…');$('monitor').textContent='';
  try{
   const Native=window.AudioContext??window.webkitAudioContext;
   if(!Native)throw Error('No audio');
   context??=new Native();
   if(context.state!=='running')await context.resume();
   if(token!==epoch||!room.open)return;
   if(context.state!=='running')throw Error('Audio blocked');
   const origin=context.currentTime+.035;
   scheduled=scheduleReedHornAudio(context,context.destination,plan,origin);
   const second=plan.notes.find(x=>x.instrument==='english-horn');
   $('monitor').textContent=(kind==='reference'?'参考':'草稿')+'计划 · '+entry.oboe.label+' 双簧管前句；'+
    (second?'英国管合成实音 '+pitch(second.midi)+' 于 '+sec(second.start)+' 秒起音。':
     '没有书写接奏音：保留后段静默，不予补音。')+'换管方案不改写锁定的起音。';
   eventStatus('playing',kind==='reference'?'正在试听总谱参考。':'正在试听当前草稿。');
   const tick=()=>{
    if(token!==epoch)return;
    const now=context.currentTime;
    if(now>=scheduled.endTime){
     stop('',true);eventStatus('ended','试听已自然播放到结尾。');return;
    }
    if(!reduced.matches&&graphics&&!forced.matches){
     frame=Math.floor((now-origin)*REED_HORN_RATE);
     paint();raf=requestAnimationFrame(tick);
    }else timer=setTimeout(tick,Math.min(90,Math.max(17,(scheduled.endTime-now)*1000)));
   };
   tick();
  }catch{
   if(token!==epoch)return;
   stop('',true);eventStatus('unavailable','声音不可用；仍可核对记谱、实音关系和换管路段。');
  }
 }
 function close(){
  stop('关闭练习后，旧试听已停止。');clear();$('monitor').textContent='';
 }
 $('case').append(...cases.map(entry=>new Option(entry.title,entry.id)));
 $('case').addEventListener('change',event=>{
  const id=event.target.value;
  if(!room.open||id===active||!Object.hasOwn(REED_HORN_CASES,id))return;
  edited('更换案卷后，旧试听已停止。');active=id;renderCase();
 });
 for(const field of keys)$(field).addEventListener('change',e=>write(field,e.target.value||null));
 $('check').addEventListener('click',verify);
 $('reset').addEventListener('click',()=>{if(room.open){edited('清空草稿后，旧试听已停止。');drafts[active]=blankReedHornDraft();showDraft();}});
 $('reference').addEventListener('click',e=>listen(e,'reference'));
 $('draft').addEventListener('click',e=>listen(e,'draft'));
 $('stop').addEventListener('click',()=>stop('试听已停止。',true));
 // Native details toggle is asynchronous and may be coalesced with an immediate re-open.
 room.querySelector('summary').addEventListener('click',e=>{if(room.open&&!e.defaultPrevented)close();});
 room.addEventListener('toggle',()=>{if(room.open)size();else close();});
 canvas.addEventListener('click',e=>{
  if(!targetRects||!room.open)return;
  const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
  for(const field of keys){
   const option=targetRects[field].find(item=>inside(item,x,y));
   if(option){write(field,option.id);return;}
  }
 });
 document.addEventListener('click',e=>{
  if(e.target.closest?.('#rc-reference,#rc-incoming,#rc-draft,#rc-ab'))
   stop('已切到三簧分谱校台的试听。');
 },true);
 document.addEventListener('keydown',e=>{
  if(live&&e.key==='Escape'&&!e.defaultPrevented&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.isComposing&&
   !e.target.closest?.('input,select,textarea,[contenteditable]:not([contenteditable="false"]),dialog[open]')){
   e.preventDefault();stop('试听已停止。',true);
  }
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('已切离页面，试听停止。');});
 window.addEventListener('pagehide',()=>stop());
 function queueSize(){
  if(resizeFrame)return;
  // Fallback can hide its canvas and expose more text, changing the observed
  // container height. Resize outside the observer delivery cycle.
  resizeFrame=requestAnimationFrame(()=>{resizeFrame=0;size();});
 }
 if(typeof ResizeObserver==='function')new ResizeObserver(queueSize).observe(host);
 else window.addEventListener('resize',queueSize);
 forced.addEventListener?.('change',size);
 renderCase();size();
}
