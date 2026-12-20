import {createGraphicScoreSession} from './arcade-graphic-score-session.js';
import {createGraphicScoreTransport} from './arcade-graphic-score-audio.js';
import {projectGraphicScorePlinth,hitGraphicScorePlinth,drawGraphicScorePlinth} from './arcade-graphic-score-scene.js';
const names=['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'];
const note=n=>names[n%12]+(Math.floor(n/12)-1);
const direction=d=>d==='west-east'?'由西往东':d==='east-west'?'由东往西':'未写';
const optionBlank=x=>x===''?null:Number(x);
const same=(a,b)=>Object.keys(a).every(k=>a[k]===b[k]);
const label=(plate)=>plate.id.toUpperCase()+' · '+plate.label;
const modeText=m=>m==='audio'?'试听':'静默读谱';

export function mountGraphicScorePlinth(root,{leave=()=>{}}={}){
 const ids=['back','transport','map-note','play-full','play-solo','stop','quiet','clock','status','direction',
  'write-direction','plate','start','end','pitch','write-note','revert','check','receipts','result','written','source','canvas','stage-key','fallback'];
 const ui=Object.fromEntries(ids.map(k=>[k,root.querySelector('#gsp-'+k)]));
 if(Object.values(ui).some(n=>!n))throw Error('Graphic score controls unavailable');
 const session=createGraphicScoreSession(), forced=matchMedia('(forced-colors: active)'),reduce=matchMedia('(prefers-reduced-motion: reduce)');
 let visible=false,side='west',version='a',selected='p',canvasContext,frame=0,pending=null,run=null;
 try{canvasContext=ui.canvas.getContext('2d');}catch{/* All concrete controls remain reachable. */}
 const mode=()=>ui.quiet.checked?'visual':'audio', sv=()=>session.view(mode());
 const transport=createGraphicScoreTransport({interrupted:()=>stop('声音中断，这个版本没有新的完整试听回执。')});
 const say=t=>{if(ui.status.textContent!==t)ui.status.textContent=t;};
 const tickText=t=>{if(ui.clock.textContent!==t)ui.clock.textContent=t;};
 const node=(tag,text)=>{const x=document.createElement(tag);x.textContent=text;return x;};
 const notes=()=>({startTick:optionBlank(ui.start.value),endTick:optionBlank(ui.end.value),midi:optionBlank(ui.pitch.value)});
 const dirValue=()=>ui.direction.value||null;
 const dirty=()=>{const d=sv().draft[version];return dirValue()!==d.direction||!same(notes(),d.notes[selected]);};
 const toString=v=>v===null?'':String(v);
 const mapView=()=>({side,version,selected,draft:sv().draft,reducedMotion:reduce.matches,
  play:run?{id:sv().study.id,version:run.ticket.version,elapsedMs:run.elapsed,running:true}:null});
 function paint(){
  if(!visible)return;
  const c=ui.canvas,prev=document.activeElement===c;
  const available=!!canvasContext&&!forced.matches&&c.parentElement.getBoundingClientRect().width>=216;
  c.hidden=!available;c.tabIndex=available?0:-1;ui['stage-key'].hidden=!available;ui.fallback.hidden=available;
  if(!available){if(prev&&!document.hidden)ui.plate.focus({preventScroll:true});return;}
  const r=c.getBoundingClientRect(),view=mapView(),s=sv().study;
  const p=projectGraphicScorePlinth(r.width,r.height,s,view);if(!p?.available)return;
  const d=Math.min(devicePixelRatio||1,2),w=Math.round(r.width*d),h=Math.round(r.height*d);
  if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
  canvasContext.setTransform(d,0,0,d,0,0);drawGraphicScorePlinth(canvasContext,p,s,view);
 }
 function author(){
  const s=sv().study;
  const viewLabel=side==='west'?'西侧观看，屏幕左为西、右为东':'东侧观看，屏幕左为东、右为西';
  ui['map-note'].textContent='你在'+viewLabel+' · 作者要'+direction(s.authorDirection)+'读。';
  ui.source.replaceChildren(...s.plates.map(p=>node('li',label(p)+'：从西数第 '+p.xWest+' 到 '+p.xEast+' 格；准许音高 '+p.allowedMidi.map(note).join('／')+'。')));
 }
 function clearOptions(){
  const s=sv().study;
  ui.plate.replaceChildren(...s.plates.map(x=>new Option(label(x),x.id)));
  for(const [el,min,max,text] of [[ui.start,0,11,n=>'第 '+n+' 格'],[ui.end,1,12,n=>'第 '+n+' 格'],[ui.pitch,s.pitchRange.min,s.pitchRange.max,n=>note(n)+' · MIDI '+n]]){
   el.replaceChildren(new Option('未写',''),...Array.from({length:max-min+1},(_,i)=>new Option(text(i+min),String(i+min))));
  }
 }
 function readRow(){
  const d=sv().draft[version], row=d.notes[selected];
  ui.plate.value=selected;ui.start.value=toString(row.startTick);ui.end.value=toString(row.endTick);ui.pitch.value=toString(row.midi);
 }
 function hydrate(){const d=sv().draft[version];ui.direction.value=d.direction??'';readRow();}
 function refresh(){
  const state=sv(), d=state.draft[version], edits=dirty();
  for(const b of root.querySelectorAll('[data-gsp-side]'))b.setAttribute('aria-pressed',String(b.dataset.gspSide===side));
  for(const b of root.querySelectorAll('[data-gsp-version]'))b.setAttribute('aria-pressed',String(b.dataset.gspVersion===version));
  for(const b of root.querySelectorAll('[data-gsp-study]'))b.setAttribute('aria-pressed',String(b.dataset.gspStudy===state.study.id));
  ui.stop.disabled=!pending&&!run;ui.check.disabled=edits||!state.canCheck;
  ui['play-solo'].disabled=edits;ui['play-full'].disabled=edits;ui.revert.disabled=!edits;
  const described=v=>state.receipts[v]?modeText(state.receipts[v].mode)+'完整':'尚无';
  ui.receipts.textContent='实现 A：'+described('a')+'；实现 B：'+described('b')+'。要核对，请用同一种呈现方式完整呈现两版。';
  const vals=state.study.plates.map(p=>{
   const n=d.notes[p.id];return node('li',label(p)+'：'+(n.startTick??'未写')+' → '+(n.endTick??'未写')+'；'+(n.midi===null?'音高未写':note(n.midi)));
  });
  const list=node('ul','');list.append(...vals);
  ui.written.replaceChildren(node('p',version.toUpperCase()+' 版已写 · '+direction(d.direction)),list);
  if(!state.marked){ui.result.hidden=true;ui.result.replaceChildren();}
  else ui.result.hidden=edits||state.marked.mode!==mode();
  paint();
 }
 function stop(message=''){
  transport.stop();session.cancel();cancelAnimationFrame(frame);pending=null;run=null;
  tickText('时间轴未启动。');if(message)say(message);refresh();
 }
 function animate(){
  const r=run;if(!r)return;
  if(!visible||document.hidden){stop('已离开作品台；未完成呈现不计。');return;}
  const t=r.elapsedNow();
  if(!Number.isFinite(t)){stop('声音时钟停止了，本轮未完成。');return;}
  if(r.ticket.mode==='visual'&&t>=0&&t<r.ticket.plan.durationMs){
   if(t-(r.last??0)>350)r.gap=true;
   r.last=t;
  }
  if(t>=r.ticket.plan.durationMs){
   const audible=r.ticket.mode==='audio',span=r.ticket.plan.durationMs;
   const completeView=!r.gap&&span-(r.last??0)<=350;
   const accepted=session.finish(r.ticket,{natural:true,elapsedMs:t,nativeClock:audible,nativeCount:audible?r.nativeCount:0,completeView});
   run=null;transport.stop();tickText('时间轴已走完。');
   say(!audible&&!completeView?'静默时间轴没有完整呈现，请重新开始。':
    accepted?(audible?'已完整呈现当前实现。':'已走完静默时轴，不记为试听。'):'本次呈现不替代已写全版的完整回执。');
   refresh();return;
  }
  r.elapsed=t;tickText(t<0?'等待起读。':'已读至第 '+Math.floor(t/200)+' 格。');
  paint();frame=requestAnimationFrame(animate);
 }
 async function play(scope){
  if(dirty()){say('先写入或撤回选择，再呈现。');return;}
  stop();
  const ticket=session.request(version,scope,mode());
  if(!ticket){say('还没有完整的音符；可先写起音、收声及音高。');refresh();return;}
  pending=ticket;say(ticket.mode==='audio'?'等待声音时钟。':'准备静默读谱，不会播放。');refresh();
  try{
   const h=ticket.mode==='audio'?await transport.start(ticket.plan,()=>visible&&pending===ticket&&!document.hidden):null;
   if(pending!==ticket||!visible)return;
   if(document.hidden||(ticket.mode==='audio'&&!h)){stop('呈现未启动。');return;}
   const began=performance.now();
   pending=null;run={ticket,elapsed:-1,last:null,gap:false,elapsedNow:h?.elapsedMs??(()=>performance.now()-began),nativeCount:h?.eventsScheduled??0};
   say(modeText(ticket.mode)+'实际草稿，不替你补写。');refresh();frame=requestAnimationFrame(animate);
  }catch{if(pending===ticket)stop('本机没有可用声音。可主动选静默方式，另作记谱核对。');}
 }
 function plate(next){
  if(dirty()){ui.plate.value=selected;say('先写入或撤回当前选择。');return;}
  if(!sv().study.plates.some(p=>p.id===next))return;
  selected=next;readRow();say('只预选了'+label(sv().study.plates.find(p=>p.id===next))+'；没有播放或写入。');refresh();
 }
 function camera(value){
  if(!['west','east'].includes(value)||side===value)return;
  side=value;author();say('已换观察侧，作者箭头、时间与实现稿均不变。');refresh();
 }
 function post(action){
  const verdict=session.commit(action);
  if(verdict==='invalid'){say('起格要在收格前；这项选择没有写入。');return;}
  if(verdict==='written'){stop('已写入本版；该版过去的完整呈现已作废。');}
  else {say('与已写内容相同。');refresh();}
 }
 ui['write-direction'].addEventListener('click',()=>post({type:'read',version,direction:dirValue()}));
 ui['write-note'].addEventListener('click',()=>post({type:'write',version,plate:selected,...notes()}));
 ui.revert.addEventListener('click',()=>{hydrate();say('已撤回未写选择。');refresh();});
 for(const k of ['direction','start','end','pitch'])ui[k].addEventListener('change',()=>{
  if(run||pending)stop();say(dirty()?'选择尚未写入。':'和已写稿一致。');refresh();
 });
 ui.plate.addEventListener('change',()=>plate(ui.plate.value));
 for(const b of root.querySelectorAll('[data-gsp-side]'))b.onclick=()=>camera(b.dataset.gspSide);
 for(const b of root.querySelectorAll('[data-gsp-version]'))b.onclick=()=>{
  if(dirty()){say('先写入或撤回当前选择，再换版。');return;}
  if(b.dataset.gspVersion===version)return;
  stop();version=b.dataset.gspVersion;hydrate();say('已切换实现，旧版写入不自动复制。');refresh();
 };
 for(const b of root.querySelectorAll('[data-gsp-study]'))b.onclick=()=>{
  if(b.dataset.gspStudy===sv().study.id)return;
  stop();session.reset(b.dataset.gspStudy);side='west';version='a';selected='p';clearOptions();author();hydrate();
  say('已换图谱；两份实现从新稿开始。');refresh();
 };
 ui['play-full'].onclick=()=>void play('all');ui['play-solo'].onclick=()=>void play(selected);
 ui.stop.onclick=()=>stop('已停止；本次未完成的呈现不计。');
 ui.quiet.onchange=()=>stop(ui.quiet.checked?'静默只能核对记谱；不显示已试听。':'要听稿件，请另按呈现。');
 ui.check.onclick=()=>{
  if(dirty())return;
  const proof=session.check(mode());if(!proof)return;
  const values=proof.assessment, status=v=>v?'吻合':'需复核';
  const children=[node('h3',values.passed?'两份实现都符合作者图例':'还有几项需复核')];
  for(const key of ['a','b']){
   const v=values.versions[key];
   children.push(node('p',key.toUpperCase()+' · 方向 '+status(v.direction)+'，起音 '+status(v.entry)+'，收声 '+status(v.release)+'，音高 '+status(v.pitch)+'。'));
   const issues=Object.entries(v.notes).filter(([,n])=>!n.entry||!n.release||!n.pitch);
   if(issues.length){
    const list=node('ul','');list.append(...issues.map(([id,n])=>node('li',id.toUpperCase()+'：'+[n.entry?'':'起音',n.release?'':'收声',n.pitch?'':'音高'].filter(Boolean).join('、')+'待核对。')));children.push(list);
   }
  }
  children.push(node('p',values.distinct?'两版确实选用不同的音高实现。':'两版还没有真正发声不同；不要只改版名或放大画面。'));
  if(proof.mode==='visual')children.push(node('p','本次仅核对记谱，没有产生试听结果。'));
  ui.result.replaceChildren(...children);ui.result.hidden=false;ui.result.focus();
 };
 ui.canvas.addEventListener('click',e=>{
  if(!e.isTrusted||e.button!==0||ui.canvas.hidden)return;
  const r=ui.canvas.getBoundingClientRect();
  const p=projectGraphicScorePlinth(r.width,r.height,sv().study,mapView());
  const candidate=hitGraphicScorePlinth(p,e.clientX-r.left,e.clientY-r.top);
  if(candidate?.kind==='plate')plate(candidate.value);
 });
 ui.canvas.addEventListener('keydown',e=>{
  const side=e.key==='ArrowLeft'?'west':e.key==='ArrowRight'?'east':null;
  if(side&&!e.repeat&&!e.altKey&&!e.ctrlKey&&!e.metaKey){e.preventDefault();camera(side);}
 });
 ui.back.onclick=()=>leave();
 document.addEventListener('visibilitychange',()=>{if(visible&&document.hidden)stop('已离开视图；未完整呈现不计。');});
 window.addEventListener('pagehide',()=>{if(visible)stop();});
 forced.addEventListener?.('change',paint);reduce.addEventListener?.('change',paint);
 if(globalThis.ResizeObserver)new ResizeObserver(paint).observe(ui.canvas.parentElement);
 else window.addEventListener('resize',paint);
 clearOptions();author();hydrate();
 return Object.freeze({
  show(){visible=true;root.hidden=false;refresh();ui.transport.focus();},
  hide(){visible=false;stop();root.hidden=true;},
  resetVisit(){
   visible=false;stop();session.reset('guide');side='west';version='a';selected='p';
   ui.quiet.checked=false;clearOptions();author();hydrate();say('先辨认作者的读谱方向。');
   root.hidden=true;refresh();
  },

 });
}
