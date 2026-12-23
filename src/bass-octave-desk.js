import {SAMPLE_RATE,SEATS,CASES,PART_SHIFTS,PREVIEW_MODES,makeDraft,evaluateDraft,makePreviewPlan,renderPreviewPcm,pitchName} from './bass-octave-desk-model.js';

const stations=['score','sound','cast'];
const labels={score:'谱面台',sound:'试音井',cast:'席位架'};
const stationLong={score:'01 · 谱面台',sound:'02 · 试音井',cast:'03 · 席位架'};
const familyNames={strings:'弦乐',woodwinds:'木管'};
const auditionNames={reference:'大提琴原句',draft:'当前换席稿',both:'原句与换席稿一起'};
const shown=m=>Number.isFinite(m)?pitchName(m):'—';
const span=n=>'['+n.startFrame+'，'+n.endFrame+')';
const displacement=d=>d===0?'沿用原谱高度':d<0?'另写低八度':'另写高八度';
const element=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
const colors={score:'#f8d19a',sound:'#9fd5f6',cast:'#96dfcd'};

export function mountBassOctaveDesk(door,host){
 host.innerHTML=`<div class="bod">
  <header class="bod-banner"><div class="bod-top"><div><p class="bod-kicker">OVERTONE / ORCHESTRAL CASTING</p><h2>低音换席台</h2></div><button type="button" id="bod-close">合上选练</button></div>
  <p>给大提琴的短句配一个低八度席位。把谱面、实际会响的音、乐器能发出的最低音和排练允许的家族分开核对。</p>
  <div class="bod-actions" role="group" aria-label="排练工单"><button type="button" id="bod-mode-guide">01 · 潮库回声</button><button type="button" id="bod-mode-transfer">02 · 弦组独撑</button></div>
  <p class="bod-note" id="bod-brief"></p></header>
  <div class="bod-grid"><section class="bod-stage" aria-labelledby="bod-stage-title"><p class="bod-kicker">THREE CONNECTED STATIONS</p><h3 id="bod-stage-title">沿线核对同一份换席稿</h3>
  <canvas id="bod-scene" tabindex="0" aria-label="立体工房；用左右方向键在谱面台、试音井和席位架移动，下方有同等按钮" aria-describedby="bod-stage-guide"></canvas>
  <p id="bod-stage-guide" class="bod-note">点击一个工位或用左右方向键移动。在图中，上下是音高，横向是时间。选择工位不会自动留证。</p>
  <p id="bod-fallback" class="bod-note" hidden>立体画面不可用。下方同名按钮仍提供音高、时值及席位记录。</p>
  <div class="bod-stations" role="group" aria-label="三个工位"></div>
  </section><div class="bod-side">
  <section class="bod-panel" data-bod-panel="score" aria-labelledby="bod-score-title"><p class="bod-kicker">01 / WRITTEN PART</p><h3 id="bod-score-title">谱面台 · 在低音谱表上另写什么？</h3>
  <p class="bod-note" id="bod-reference-notes"></p><label>为候补席另写的高度<select id="bod-shift"></select></label>
  <p class="bod-note">移动谱面高度本身不会改变该席位既定的书写到实音规则。</p><div class="bod-actions"><button type="button" id="bod-read-score">核对当前谱面</button></div><div class="bod-readout" id="bod-score-evidence"></div></section>
  <section class="bod-panel" data-bod-panel="sound" aria-labelledby="bod-sound-title" hidden><p class="bod-kicker">02 / SOUNDING VOICE</p><h3 id="bod-sound-title">试音井 · 沿时间线核对实音</h3>
  <p class="bod-note">读到的是实音和采样帧。[起帧，止帧) 含起帧，不含止帧。超出本席下限的音会留下空格，不会改成其他音。试听是可选的，不替代读数。</p>
  <label>合成试听内容<select id="bod-preview-mode"></select></label><div class="bod-actions"><button type="button" id="bod-preview">开始合成试听</button><button type="button" id="bod-stop" disabled>停止试听</button></div><p class="bod-note" id="bod-preview-proof" role="status" data-state="idle"></p>
  <div class="bod-actions"><button type="button" id="bod-read-sound">核对当前实音</button></div><div class="bod-readout" id="bod-sound-evidence"></div></section>
  <section class="bod-panel" data-bod-panel="cast" aria-labelledby="bod-cast-title" hidden><p class="bod-kicker">03 / INSTRUMENT &amp; EQUIPMENT</p><h3 id="bod-cast-title">席位架 · 选本场能接班的席位</h3>
  <p class="bod-note" id="bod-cast-allowed"></p><label>选本场的候补席位<select id="bod-seat"></select></label><p class="bod-note" id="bod-seat-spec"></p>
  <div class="bod-actions"><button type="button" id="bod-read-cast">核对当前席位</button></div><div class="bod-readout" id="bod-cast-evidence"></div></section>
  </div></div>
  <section class="bod-audit" aria-labelledby="bod-audit-title"><h3 id="bod-audit-title">把谱面、实音和席位一起交班</h3><p id="bod-evidence" role="status" data-count="0"></p><div class="bod-actions"><button type="button" id="bod-check" class="bod-primary" disabled>核对当前换席单</button></div><div id="bod-result" hidden></div></section>
  <p class="bod-footer">两段短句为原创；音频是同一套合成音色，不模拟乐器音色、实际演奏或低频设备。最低音只对应本张工单列出的配备，计分仅检查这两段的音高、下限与席位要求。</p>
 </div>`;
 const $=name=>host.querySelector('#bod-'+name), canvas=$('scene'), nav=host.querySelector('.bod-stations');
 const force=matchMedia('(forced-colors: active)');
 const parentStop=document.getElementById('osf-stop');
 let ctx=null;try{ctx=canvas.getContext('2d');}catch{/* native equivalent stays available */}
 let mode='guide',station='score',audition='reference',draft=makeDraft(),reads=new Set();
 let audio=null,run=null,finishTimer=0,drawRequest=0;
 const c=()=>CASES[mode], grade=()=>evaluateDraft(mode,draft);
 const ready=()=>door.open&&!document.hidden;
 const activeFor=e=>e.isTrusted&&ready();
 const setOptions=(node,items,value)=>{node.replaceChildren(...items.map(([k,v])=>new Option(v,k)));node.value=value??'';};
 function proof(state,text){const out=$('preview-proof');out.dataset.state=state;out.textContent=text;}
 function checkControls(){
  const all=grade().complete;
  for(const key of stations){const r=$('read-'+key);r.disabled=!all;r.setAttribute('aria-pressed',String(reads.has(key)));}
  $('preview').disabled=!!run||(!all&&audition!=='reference');$('stop').disabled=!run;
  $('check').disabled=!!run||!all||reads.size!==stations.length;
  const progress=$('evidence');progress.dataset.count=String(reads.size);
  const missing=stations.filter(key=>!reads.has(key)).map(key=>labels[key]).join('、');
  const message=!all?'先写下谱面高度并挑一个候补席位。':missing?'还需核对：'+missing+'。':'三处记录已齐，可以核对这张单；未据此记录真人听辨。';
  if(progress.textContent!==message)progress.textContent=message;
 }
 function clearGrade(){const r=$('result');r.hidden=true;r.replaceChildren();delete r.dataset.passed;delete r.dataset.modality;}
 function clearReads(){reads.clear();for(const k of stations)$(k+'-evidence').replaceChildren();clearGrade();}
 function seatSpec(){
  const s=SEATS[draft.seat];
  $('seat-spec').textContent=s?s.setup+' 本席书写转实音：'+(s.offset===0?'同一高度。':'低八度。'):'未指定席位。';
 }
 function paint(){
  drawRequest=0;
  if(!ctx||canvas.hidden||!ready())return [];
  const rect=canvas.getBoundingClientRect();if(rect.width<2||rect.height<2)return [];
  return paintBassFloor(canvas,ctx,rect.width,rect.height,station,c(),grade(),reads,draft.seat?SEATS[draft.seat]:null);
 }
 function schedule(){if(!drawRequest&&ready())drawRequest=requestAnimationFrame(paint);}
 function prefs(){canvas.hidden=!ctx||force.matches;$('stage-guide').hidden=canvas.hidden;$('fallback').hidden=!canvas.hidden;schedule();}
 function focusStation(next){
  if(!stations.includes(next))return;
  if(station==='sound'&&next!=='sound'&&run)stopRun('stopped','离开试音井，未播完的试听不记入。');
  station=next;canvas.dataset.station=next;
  for(const key of stations){nav.querySelector('[data-bod-station='+key+']').setAttribute('aria-pressed',String(key===station));host.querySelector('[data-bod-panel='+key+']').hidden=key!==station;}
  schedule();
 }
 function readyCase(next){
  mode=next;draft=makeDraft();audition='reference';clearReads();stopRun('idle','尚未试听；可直接读实音。');
  for(const key of Object.keys(CASES))$('mode-'+key).setAttribute('aria-pressed',String(mode===key));
  $('brief').textContent=c().title+'。'+c().brief;
  $('reference-notes').textContent='原来大提琴的低音谱表：'+c().notes.map(n=>shown(n.referenceMidi)).join('、')+'。';
  $('cast-allowed').textContent='这张工单允许：'+c().castFamilies.map(key=>familyNames[key]).join('或')+'。';
  setOptions($('shift'),[['','尚未另写'],...PART_SHIFTS.map(n=>[String(n),displacement(n)])],null);
  setOptions($('seat'),[['','尚未安排'],...c().seatIds.map(key=>[key,SEATS[key].label])],null);
  setOptions($('preview-mode'),PREVIEW_MODES.map(key=>[key,auditionNames[key]]),audition);
  seatSpec();focusStation('score');checkControls();schedule();
 }
 function write(key,node,event){
  if(!activeFor(event)){node.value=draft[key]??'';return;}
  const raw=node.value,v=raw===''?null:key==='seat'?raw:Number(raw);
  if((v!==null&&!(key==='seat'?c().seatIds:PART_SHIFTS).includes(v))||draft[key]===v){node.value=draft[key]??'';return;}
  draft={...draft,[key]:v};clearReads();stopRun('idle','换席稿已变更；上一次试听和核对记录不沿用。');seatSpec();checkControls();schedule();
 }
 function read(key){
  const g=grade();if(key!==station||!g.complete)return;
  const out=$(key+'-evidence'), list=element('ul','');
  if(key==='cast'){
   const s=SEATS[draft.seat];
   list.append(element('li',s.label+' · '+familyNames[s.family]+'；本场下限 '+shown(s.floor)+'。'));
   list.append(element('li','工单允许 '+c().castFamilies.map(key=>familyNames[key]).join('或')+'。最低音只适用列明的配备。'));
   const omitted=g.notes.filter(n=>!n.inRange).map(n=>shown(n.soundingMidi));
   list.append(element('li',omitted.length?'此席不能按稿发出：'+omitted.join('、')+'。':'没有低于此配置下限的音。'));
  }else for(const n of g.notes){
   const line=key==='score'?'原谱 '+shown(n.referenceMidi)+'；候补谱写 '+shown(n.writtenMidi)+'。':
    '目标 '+shown(n.targetMidi)+'；按谱换算 '+shown(n.soundingMidi)+(n.inRange?'，会按稿发声。':'，低于此席下限，试听此位留空。');
   const entry=element('li',span(n)+' '+line);entry.dataset.startFrame=String(n.startFrame);entry.dataset.endFrame=String(n.endFrame);
   if(key==='score')entry.dataset.writtenMidi=String(n.writtenMidi);
   else{entry.dataset.soundingMidi=String(n.soundingMidi);entry.dataset.inRange=String(n.inRange);}
   list.append(entry);
  }
  out.replaceChildren(element('p','已核对本稿的'+labels[key]+'。'),list);reads.add(key);checkControls();schedule();
 }
 function check(){
  if($('check').disabled)return;
  const g=grade(),r=$('result'),h=element('h3',g.pass?'符合这张换席单':'这张换席单还需调整'),list=element('ul','');
  for(const [key,description,pass] of [['pitch','书写换算后对齐目标实音',g.pitchOK],['range','本场配备能发出这些音',g.rangeOK],['cast','席位家族符合工单',g.castOK]]){
   const li=element('li',description+'：'+(pass?'符合':'需调整'));li.dataset.bodCriterion=key;li.dataset.pass=String(pass);list.append(li);
  }
  r.replaceChildren(h,list,element('p','这是读谱与席位验收。合成试听不会计入真实听辨或器乐实技。'));
  r.dataset.passed=String(g.pass);r.dataset.modality='notation';r.hidden=false;h.tabIndex=-1;h.focus({preventScroll:true});h.scrollIntoView({block:'nearest'});
 }
 function stopRun(state,text){
  clearTimeout(finishTimer);finishTimer=0;const old=run;run=null;
  if(old?.source){old.source.onended=null;try{old.source.stop();}catch{}try{old.source.disconnect();}catch{}}
  proof(state,text);checkControls();
 }
 function closeAudio(){
  const old=audio;audio=null;
  if(old){old.onstatechange=null;if(old.state!=='closed')void old.close().catch(()=>{});}
 }
 function finishPreview(record){
  if(run!==record)return;
  const clock=record.context;
  if(!ready()||clock.state!=='running'){stopRun('stopped','试听时钟中断，未取得本次完成回执。');return;}
  const remaining=record.end-clock.currentTime;
  if(remaining>0){finishTimer=setTimeout(()=>finishPreview(record),Math.max(4,Math.ceil(1000*remaining)));return;}
  record.source.onended=null;record.source.disconnect();run=null;finishTimer=0;
  proof('complete','本次合成试听播放完毕，不证明听辨，也不改变三处读数。');checkControls();
 }
 async function preview(){
  if(run||station!=='sound')return;
  if(parentStop&&!parentStop.disabled){proof('unavailable','请先结束上方的总谱试排，再开始这间选练的试听。');return;}
  const plan=makePreviewPlan(mode,draft,audition);
  if(!plan||!plan.events.length){proof('unavailable','当前试听范围没有可发出的音。仍可查看帧号和空格。');return;}
  const record={source:null,context:null,end:Infinity};run=record;proof('playing','正在准备本次合成试听…');checkControls();
  try{
   const Context=globalThis.AudioContext??globalThis.webkitAudioContext;
   if(!Context)throw new Error('No local audio context');
   if(!audio||audio.state==='closed'){
    const created=new Context({sampleRate:SAMPLE_RATE});audio=created;
    created.onstatechange=()=>{
     if(audio===created&&run?.context===created&&run.source&&created.state!=='running')stopRun('stopped','试听时钟中断，未取得本次完成回执。');
    };
   }
   record.context=audio;
   if(audio.state!=='running')await audio.resume();
   if(run!==record)return;
   if(!ready()||station!=='sound'||audio.state!=='running'||(parentStop&&!parentStop.disabled)){
    stopRun('stopped','这次未开始完整试听。');return;
   }
   const pcm=renderPreviewPcm(plan);
   if(!(pcm instanceof Float32Array)||pcm.length!==plan.frameCount)throw new Error('Invalid preview buffer');
   const buffer=audio.createBuffer(1,pcm.length,SAMPLE_RATE);buffer.copyToChannel(pcm,0);
   const source=audio.createBufferSource(),at=audio.currentTime+.048;
   record.source=source;record.end=at+pcm.length/SAMPLE_RATE;
   source.buffer=buffer;source.connect(audio.destination);source.onended=e=>{if(e.isTrusted)finishPreview(record);};source.start(at);
   proof('playing','正在播放：'+auditionNames[audition]+'。');
  }catch{if(run===record)stopRun('unavailable','当前没有可用的声音。可重试，或继续用文字读帧。');}
 }
 for(const key of stations){
  const button=element('button',stationLong[key]);button.type='button';button.dataset.bodStation=key;nav.append(button);
  button.addEventListener('click',e=>{if(activeFor(e))focusStation(key);});
  $('read-'+key).addEventListener('click',e=>{if(activeFor(e))read(key);});
 }
 for(const key of Object.keys(CASES))$('mode-'+key).addEventListener('click',e=>{if(activeFor(e)&&key!==mode)readyCase(key);});
 $('shift').addEventListener('change',e=>write('partShift',$('shift'),e));
 $('seat').addEventListener('change',e=>write('seat',$('seat'),e));
 $('preview-mode').addEventListener('change',e=>{
  const v=$('preview-mode').value;
  if(!activeFor(e)||!PREVIEW_MODES.includes(v)){$('preview-mode').value=audition;return;}
  if(v!==audition){audition=v;stopRun('idle','更换试听范围；未沿用之前的试听回执。');}
 });
 $('preview').addEventListener('click',e=>{if(activeFor(e))void preview();});
 $('stop').addEventListener('click',e=>{if(activeFor(e)&&run)stopRun('stopped','已停止。未播完的试听不记入。');});
 $('check').addEventListener('click',e=>{if(activeFor(e))check();});
 const resetClosed=()=>{if(drawRequest)cancelAnimationFrame(drawRequest);drawRequest=0;readyCase('guide');closeAudio();};
 $('close').addEventListener('click',e=>{if(activeFor(e)){door.open=false;resetClosed();door.querySelector('summary').focus({preventScroll:true});}});
 door.addEventListener('toggle',()=>{if(door.open)prefs();else resetClosed();});
 canvas.addEventListener('click',e=>{
  if(!activeFor(e)||canvas.hidden)return;
  const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
  if(drawRequest)cancelAnimationFrame(drawRequest);
  const hit=paint().find(h=>x>=h.x&&y>=h.y&&x<h.x+h.w&&y<h.y+h.h);
  if(hit)focusStation(hit.id);
 });
 canvas.addEventListener('keydown',e=>{
  if(!activeFor(e)||canvas.hidden||!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();focusStation(stations[(stations.indexOf(station)+(e.key==='ArrowRight'?1:2))%stations.length]);
 });
 document.getElementById('osf-play')?.addEventListener('click',e=>{if(e.isTrusted&&run)stopRun('stopped','已切换到上方总谱试排，当前试听未播完。');},true);
 const leave=()=>{if(run)stopRun('stopped','离开页面，未播完的试听不记入。');closeAudio();};
 document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();else schedule();});
 window.addEventListener('pagehide',e=>{if(e.isTrusted)leave();});window.addEventListener('pageshow',schedule);
 force.addEventListener('change',prefs);
 if(ctx&&typeof ResizeObserver==='function')new ResizeObserver(schedule).observe(canvas.parentElement);
 else window.addEventListener('resize',schedule);
 readyCase('guide');prefs();
 return resetClosed;
}

function paintBassFloor(canvas,g,width,height,station,study,grade,reads,seat){
 const w=Math.round(width),h=Math.round(height),dpr=Math.min(Math.max(devicePixelRatio||1,1),2,1600/w);
 const bw=Math.round(w*dpr),bh=Math.round(h*dpr);if(canvas.width!==bw||canvas.height!==bh){canvas.width=bw;canvas.height=bh;}
 g.setTransform(bw/w,0,0,bh/h,0,0);g.setLineDash([]);
 const fills=(points,fill)=>{
  g.beginPath();for(const [i,p] of points.entries())i?g.lineTo(...p):g.moveTo(...p);
  g.closePath();g.fillStyle=fill;g.fill();
 };
 const line=(x,y,x2,y2,color)=>{g.strokeStyle=color;g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.stroke();};
 const bg=g.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#122331');bg.addColorStop(.58,'#203942');bg.addColorStop(1,'#101f26');
 g.fillStyle=bg;g.fillRect(0,0,w,h);
 const floor=Math.round(h*.28), tide=Math.round(h*.53), v=w/2;
 fills([[v-w*.22,floor-2],[v+w*.22,floor-2],[w,tide],[0,tide]],'#2b434a');
 for(let i=-5;i<=5;i++)line(v+i*w*.044,floor,v+i*w*.108,tide,'#3b555d');
 for(let i=1;i<=5;i++){const y=floor+(tide-floor)*Math.pow(i/5,1.6);line(0,y,w,y,'#374f57');}
 const gap=Math.max(5,Math.min(24,w*.035)),zone=Math.max(44,Math.min(135,(w-4*gap)/3)),start=(w-3*zone-2*gap)/2;
 const zones=stations.map((id,i)=>({id,x:start+i*(zone+gap),y:25,w:zone,h:62}));
 const edge=zones[0].x,tail=zones[2].x+zone,color=colors[station];
 line(edge+zone/2,99,tail-zone/2,99,'#758b87');
 for(const [i,hit] of zones.entries()){
  const {id,x,y,w:z,h:d}=hit,selected=station===id,glow=colors[id],s=Math.min(9,z*.13);
  const y2=y+d;
  fills([[x-6,y2-3],[x+z+3,y2-3],[x+z+16,y2+9],[x+5,y2+9]],'#172630');
  fills([[x,y+s],[x+s,y],[x+z,y],[x+z-s,y+s]],selected?'#426369':'#314d52');
  fills([[x+z-s,y+s],[x+z,y],[x+z,y2-s],[x+z-s,y2]],selected?'#294c53':'#1d343f');
  g.fillStyle=selected?'#2c4c54':'#243c46';g.fillRect(x,y+s,z-s,d-s);
  g.strokeStyle=selected?glow:'#708b8a';g.strokeRect(x+.5,y+s+.5,z-s-1,d-s-1);
  line(x+z/2,y2+2,x+z/2,99,selected?glow:'#758b87');
  g.fillStyle=selected?glow:'#a4b7b3';g.font='700 10px system-ui';g.textAlign='center';g.fillText('0'+(i+1)+(reads.has(id)?' ✓':''),x+(z-s)/2,y+23,z-s-2);
  g.fillStyle='#fbedd7';g.font='700 12px system-ui';g.fillText(labels[id],x+(z-s)/2,y+47,z-s-2);
 }
 g.textAlign='left';
 const crumb=station==='score'?'原谱（空框） / 候补谱（实条）':station==='sound'?'目标实音（空框） / 换算（实条）':'下限（虚线） / 不发声（×）';
 g.fillStyle=color;g.font='700 11px system-ui';g.fillText(crumb,10,126,w-20);
 const graphLeft=35,graphRight=w-11,top=140,bottom=h-32;
 const base=station==='score'?'referenceMidi':'targetMidi',write=station==='score'?'writtenMidi':'soundingMidi';
 const keys=[...study.notes.map(n=>n[base]),...grade.notes.map(n=>n[write])];
 if(station==='cast'&&seat)keys.push(seat.floor);
 const high=Math.ceil((Math.max(...keys)+1)/4)*4,low=Math.floor((Math.min(...keys)-1)/4)*4;
 const Y=n=>bottom-(bottom-top)*(n-low)/(high-low),X=n=>graphLeft+(graphRight-graphLeft)*n/study.frameCount;
 for(let i=0;i<=4;i++){const y=top+(bottom-top)*i/4;line(graphLeft,y,graphRight,y,'#465c61');}
 for(let i=0;i<=4;i++){const x=graphLeft+(graphRight-graphLeft)*i/4;line(x,top,x,bottom,'#354a51');}
 g.fillStyle='#e4d8c3';g.font='10px system-ui';g.fillText(shown(high),5,top+4,27);g.fillText(shown(low),5,bottom+3,27);g.fillText('0',graphLeft,bottom+17);
 g.textAlign='right';g.fillText(study.frameCount.toLocaleString('en-US')+' 帧',graphRight,bottom+17);g.textAlign='left';
 for(const n of study.notes){
  const x=X(n.startFrame),y=Y(n[base]),d=X(n.endFrame)-x;
  g.strokeStyle='#f4d7a4';g.strokeRect(x+.5,y-4.5,d-1,9);
 }
 if(station==='cast'&&seat){
  g.setLineDash([4,3]);line(graphLeft,Y(seat.floor),graphRight,Y(seat.floor),colors.cast);g.setLineDash([]);
 }
 for(const n of grade.notes){
  const x=X(n.startFrame),y=Y(n[write]),d=X(n.endFrame)-x;
  if(station!=='score'&&!n.inRange){
   g.setLineDash([3,2]);line(x,y,x+d,y,'#f4b2a6');g.setLineDash([]);
   line(x+2,y-3,x+9,y+3,'#f4b2a6');line(x+2,y+3,x+9,y-3,'#f4b2a6');
  }else{g.fillStyle=color;g.fillRect(x,y-2,d,4);}
 }
 canvas.dataset.hitZones=JSON.stringify(zones);
 return zones;
}
