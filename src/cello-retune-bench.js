import {CASES,SAMPLE_RATE,STRINGS,STOPS,TUNINGS,createDraft,setTuning,setNote,readNote,evaluateDraft,createPlan,renderPCM,pitchName} from './cello-retune-bench-model.js';

const make=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
const name=n=>Number.isInteger(n)?pitchName(n):'—';
const action=(string,stop)=>`${string} 弦 · ${stop===0?'空弦':`按高 +${stop} 半音`}`;
const displayMode={reference:'目标实音',draft:'我的分配'};
const tuningName={standard:'常规定弦',drop:'I 弦降全音'};

export function mountCelloRetuneBench(door,host){
 host.innerHTML=`<div class="crb">
  <header class="crb-banner"><div class="crb-top"><div><p class="crb-kicker">STRING WORKSHOP / TWO LENSES</p><h2>大提琴变格定弦台</h2></div><button type="button" id="crb-close">合上工作台</button></div>
   <p>转动上弦的定弦旋钮，再给每一音选弦并写入位置。手上仍是同一动作，只有被改过的弦会改变实音。</p>
   <div class="crb-actions" role="group" aria-label="练习工单"><button type="button" id="crb-mode-guide">01 · 从动作谱读实音</button><button type="button" id="crb-mode-transfer">02 · 同音换弦</button></div>
   <p class="crb-note" id="crb-brief"></p></header>
  <div class="crb-grid">
   <section class="crb-panel" aria-labelledby="crb-board-title"><p class="crb-kicker">01 / RETUNE &amp; POSITION</p><h3 id="crb-board-title">调弦与双弦指板</h3>
    <div class="crb-actions" role="group" aria-label="I 弦定弦旋钮"><button type="button" id="crb-tuning-standard">常规定弦</button><button type="button" id="crb-tuning-drop">把 I 弦降全音</button></div>
    <p id="crb-open-pitches" class="crb-read" role="status"></p>
    <canvas id="crb-scene" tabindex="0" aria-label="透视双弦指板：左右选弦，上下选位置，再用写入按钮确认" aria-describedby="crb-board-guide"></canvas>
    <p class="crb-note" id="crb-board-guide">在图上选弦和位置；也可用下方按钮。位置格只表示相对空弦升高多少半音，不表示实琴上的固定距离。</p>
    <p class="crb-note" id="crb-fallback" hidden>立体指板不可用。下方按钮仍可选择同一琴弦和位置、读数及写入。</p>
    <div class="crb-controls"><div id="crb-strings" class="crb-actions" role="group" aria-label="琴弦"></div><div id="crb-stops" class="crb-actions" role="group" aria-label="相对空弦的半音位置"></div></div>
    <p id="crb-selection" class="crb-read" role="status"></p>
   </section>
   <section class="crb-panel" aria-labelledby="crb-score-title"><p class="crb-kicker">02 / WRITE &amp; TRANSLATE</p><h3 id="crb-score-title">工单与我的分配</h3>
    <p class="crb-note" id="crb-lens"></p><ol id="crb-score" class="crb-score"></ol>
    <div id="crb-cues" class="crb-actions" role="group" aria-label="选一个音位"></div>
    <div class="crb-actions"><button type="button" class="crb-primary" id="crb-write" disabled>写入当前音</button></div>
    <ol class="crb-rows" id="crb-rows" aria-label="已写入的琴弦、动作写音和实音"></ol>
   </section>
  </div>
  <section class="crb-panel crb-audit" aria-labelledby="crb-audit-title"><p class="crb-kicker">03 / LISTEN OR READ</p><h3 id="crb-audit-title">试听和核对分开</h3>
   <p>两段短句都是原创。试听对两条弦使用同一种合成音色，不模拟真实琴弦；听起来相同也不能证明选了同一条弦。</p>
   <div class="crb-actions" role="group" aria-label="试听"><button type="button" id="crb-play-reference">试听目标实音</button><button type="button" id="crb-play-draft" disabled>试听我的分配</button><button type="button" id="crb-stop" disabled>停止试听</button></div>
   <p id="crb-preview-proof" class="crb-note" role="status" data-state="idle"></p>
   <div class="crb-actions"><button type="button" id="crb-check" class="crb-primary" disabled>核对换弦单</button></div>
   <div id="crb-result" hidden></div>
  </section>
  <p class="crb-footer">用定弦、动作谱与实音的关系做数字核对。此处只比较两条弦和给定音位，不指导实际琴弦调整，不评估真人听辨、手型或演奏。</p>
 </div>`;
 const $=name=>host.querySelector('#crb-'+name), scene=$('scene');
 const force=matchMedia('(forced-colors: active)');
 const parentStop=document.getElementById('shl-stop');
 let graphics=null;try{graphics=scene.getContext('2d');}catch{/* HTML controls remain independent. */}
 let mode='guide',draft=createDraft(mode),cue=0,selectedString=null,selectedStop=null;
 let context=null,run=null,finishTimer=0,drawRequest=0;
 const ready=()=>door.open&&!document.hidden;
 const trusted=e=>e.isTrusted&&ready();
 const current=()=>CASES[mode];
 const currentGrade=()=>evaluateDraft(mode,draft);
 const setText=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
 function clearGrade(){const r=$('result');r.hidden=true;r.replaceChildren();delete r.dataset.passed;delete r.dataset.modality;}
 function proof(state,text,kind){
  const p=$('preview-proof');p.dataset.state=state;if(kind)p.dataset.kind=kind;else delete p.dataset.kind;
  setText(p,text);
 }
 function updateControls(){
  const p=TUNINGS[draft.tuning];
  setText($('open-pitches'),`空弦读数：I ${name(p.I)} · II ${name(p.II)}。${draft.tuning==='drop'?'只改变 I 弦。':'两条弦维持常规空弦。'}`);
  for(const key of Object.keys(TUNINGS))$('tuning-'+key).setAttribute('aria-pressed',String(draft.tuning===key));
  for(const key of Object.keys(CASES))$('mode-'+key).setAttribute('aria-pressed',String(mode===key));
  for(let i=0;i<current().notes.length;i++)$('cue-'+i).setAttribute('aria-pressed',String(cue===i));
  for(const item of host.querySelectorAll('[data-crb-string]'))item.setAttribute('aria-pressed',String(item.dataset.crbString===selectedString));
  for(const item of host.querySelectorAll('[data-crb-stop]'))item.setAttribute('aria-pressed',String(Number(item.dataset.crbStop)===selectedStop));
  const pending=$('selection');pending.dataset.string=selectedString??'';pending.dataset.stop=selectedStop??'';
  const readings=readNote(draft.tuning,selectedString,selectedStop);
  const saved=draft.notes[cue];
  const unchanged=saved?.string===selectedString&&saved?.stop===selectedStop;
  const showing=readings?`${action(selectedString,selectedStop)}。${unchanged?'此位置已写入。':'准备写入；选位不等于写入。'}`:'先选琴弦和位置，再写入。';
  setText(pending,`当前是第 ${cue+1} 音。${showing}`);
  $('write').disabled=!readings;
  $('check').disabled=!!run||!currentGrade().complete;
  $('play-reference').disabled=!!run;
  $('play-draft').disabled=!!run||!draft.notes.some(Boolean);
  $('stop').disabled=!run;
  scheduleDraw();
 }
 function renderScore(){
  const c=current();
  setText($('brief'),`${c.title}。${c.caption}`);
  setText($('lens'),c.lens==='written'?'本单给出动作写音：按常规空弦记动作，改定弦后请另外核对实音。':'本单给出目标实音：先读出需要的音高，再满足工单指定的琴弦和动作。');
  $('score').replaceChildren(...c.notes.map((note,i)=>{
   const pitch=c.lens==='written'?note.expectedWritten:note.expectedSounding;
   const li=make('li',`第 ${i+1} 音 · ${name(pitch)} · ${note.startFrame}–${note.endFrame} 帧`);
   li.dataset.midi=String(pitch);li.dataset.lens=c.lens;return li;
  }));
 }
 function renderDraft(){
  $('rows').replaceChildren(...draft.notes.map((cell,i)=>{
   const rr=cell?readNote(draft.tuning,cell.string,cell.stop):null;
   const li=make('li',rr?`第 ${i+1} 音：${action(cell.string,cell.stop)}｜动作写音 ${name(rr.written)}｜实音 ${name(rr.sounding)}`:`第 ${i+1} 音：待写入`);
   li.dataset.crbNote=i;
   if(rr){li.dataset.string=cell.string;li.dataset.stop=cell.stop;li.dataset.writtenMidi=rr.written;li.dataset.soundingMidi=rr.sounding;}
   return li;
  }));
 }
 function paint(){
  drawRequest=0;
  if(!graphics||scene.hidden||!ready())return [];
  const rect=scene.getBoundingClientRect();if(rect.width<2||rect.height<2)return [];
  const zones=paintBoard(scene,graphics,rect.width,rect.height,TUNINGS[draft.tuning],selectedString,selectedStop,draft.notes[cue]);
  scene.dataset.hitZones=JSON.stringify(zones);
  return zones;
 }
 function scheduleDraw(){if(!drawRequest&&ready()&&graphics&&!scene.hidden)drawRequest=requestAnimationFrame(paint);}
 function preferences(){scene.hidden=!graphics||force.matches;$('fallback').hidden=!scene.hidden;if(scene.hidden)delete scene.dataset.hitZones;scheduleDraw();}
 function stage(string,stop){selectedString=string;selectedStop=stop;updateControls();}
 function chooseCue(i){if(cue===i)return;cue=i;stage(null,null);}
 function edit(next){
  if(next===draft)return;
  draft=next;clearGrade();renderDraft();
  stopRun('idle','本稿已改写。旧试听和验收不沿用。');
 }
 function nextCase(id){
  mode=id;draft=createDraft(id);cue=0;selectedString=null;selectedStop=null;
  clearGrade();renderScore();renderDraft();stopRun('idle','尚未试听。可以只读数并核对。');
 }
 function check(){
  const g=currentGrade();if(!g.complete||run)return;
  const result=$('result');
  const title=make('h4',g.passed?'通过：声音和换弦动作都符合工单':'请再核对定弦、声音或换弦动作');
  const lines=[['tuning','I 弦定弦符合工单',g.tuningOK]];
  if(current().lens==='written')lines.push(['written','动作写音符合工单',g.writtenOK]);
  lines.push(['sounding','实音符合工单',g.soundingOK],['action','指定琴弦和位置符合工单',g.actionOK]);
  const checks=make('ul','');
  for(const [key,label,pass] of lines){const li=make('li',`${label}：${pass?'符合':'需调整'}`);li.dataset.crbCriterion=key;li.dataset.pass=String(pass);checks.append(li);}
  const issues=make('ul','');
  g.rows.forEach((r,i)=>{
   const errors=[];
   if(current().lens==='written'&&!r.writtenOK)errors.push('动作写音');
   if(!r.soundingOK)errors.push('实音');if(!r.actionOK)errors.push('指定弦或位置');
   if(errors.length)issues.append(make('li',`第 ${i+1} 音：再核对${errors.join('、')}。`));
  });
  result.replaceChildren(title,checks,...(issues.childElementCount?[issues]:[]),make('p','本结果只核对数字化实音、记谱和换弦动作，不记为真人听辨。'));
  result.dataset.passed=String(g.passed);result.dataset.modality='notation';result.hidden=false;
  title.tabIndex=-1;title.focus({preventScroll:true});title.scrollIntoView({block:'nearest'});
 }
 function stopRun(state,text){
  clearTimeout(finishTimer);finishTimer=0;
  const previous=run;run=null;
  if(previous?.node){previous.node.onended=null;try{previous.node.stop();}catch{}try{previous.node.disconnect();}catch{}}
  proof(state,text,previous?.kind&&state!=='idle'?previous.kind:null);updateControls();
 }
 function closeContext(){
  const previous=context;context=null;
  if(previous){previous.onstatechange=null;if(previous.state!=='closed')void previous.close().catch(()=>{});}
 }
 function finish(record){
  if(run!==record)return;
  if(!ready()||record.context.state!=='running'){
   stopRun('stopped','试听被中断，未取得完整播放回执。');return;
  }
  const remaining=record.end-record.context.currentTime;
  if(remaining>0){finishTimer=setTimeout(()=>finish(record),Math.max(4,Math.ceil(1000*remaining)));return;}
  record.node.onended=null;record.node.disconnect();run=null;finishTimer=0;
  proof('complete',`${displayMode[record.kind]}播放完毕。只记录这段合成试听，不记录听辨。`,record.kind);
  updateControls();
 }
 async function play(kind){
  if(run||!ready())return;
  if(parentStop&&!parentStop.disabled){proof('unavailable','上方的弦泛音练习正在试听。先停止它，再播放本稿。',kind);return;}
  const plan=createPlan(mode,draft,kind);
  if(!plan?.events.length){proof('unavailable','当前没有可试听的分配。仍可使用数字读数。',kind);return;}
  const record={node:null,end:Infinity,context:null,kind};run=record;
  proof('playing',`准备播放${displayMode[kind]}。`,kind);updateControls();
  try{
   const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
   if(!Audio||plan.sampleRate!==SAMPLE_RATE)throw Error('Missing audio context or invalid plan');
   if(!context||context.state==='closed'){
    const created=new Audio({sampleRate:SAMPLE_RATE});context=created;
    created.onstatechange=()=>{if(context===created&&run?.context===created&&run.node&&created.state!=='running')stopRun('stopped','试听时钟中断，未取得完整播放回执。');};
   }
   const audio=context;record.context=audio;
   if(audio.state!=='running')await audio.resume();
   if(run!==record)return;
   if(!ready()||audio.state!=='running'||(parentStop&&!parentStop.disabled)){stopRun('stopped','这次没有开始完整的试听。');return;}
   const pcm=renderPCM(plan);
   if(!(pcm instanceof Float32Array)||pcm.length!==plan.frameCount)throw Error('Invalid preview buffer');
   const buffer=audio.createBuffer(1,pcm.length,SAMPLE_RATE);buffer.copyToChannel(pcm,0);
   const node=audio.createBufferSource(),at=audio.currentTime+.045;
   record.node=node;record.end=at+pcm.length/SAMPLE_RATE;
   node.buffer=buffer;node.connect(audio.destination);node.onended=e=>{if(e.isTrusted)finish(record);};node.start(at);
   proof('playing',`正在播放：${displayMode[kind]}。`,kind);
  }catch{if(run===record)stopRun('unavailable','当前声音不可用。可重试，也可只读数并核对。');}
 }
 function reset(){if(drawRequest)cancelAnimationFrame(drawRequest);drawRequest=0;delete scene.dataset.hitZones;nextCase('guide');closeContext();}
 for(const key of Object.keys(CASES))$('mode-'+key).addEventListener('click',e=>{if(trusted(e)&&mode!==key)nextCase(key);});
 for(const key of Object.keys(TUNINGS))$('tuning-'+key).addEventListener('click',e=>{if(trusted(e))edit(setTuning(draft,key));});
 for(const string of STRINGS){
  const button=make('button',`${string} 弦`);button.type='button';button.dataset.crbString=string;
  button.addEventListener('click',e=>{if(trusted(e))stage(string,selectedStop);});$('strings').append(button);
 }
 for(const stop of STOPS){
  const button=make('button',stop===0?'空弦':`+${stop} 半音`);button.type='button';button.dataset.crbStop=stop;
  button.addEventListener('click',e=>{if(trusted(e))stage(selectedString,stop);});$('stops').append(button);
 }
 for(let i=0;i<current().notes.length;i++){
  const button=make('button',`第 ${i+1} 音`);button.type='button';button.id='crb-cue-'+i;
  button.addEventListener('click',e=>{if(trusted(e))chooseCue(i);});$('cues').append(button);
 }
 $('write').addEventListener('click',e=>{if(trusted(e))edit(setNote(draft,cue,selectedString,selectedStop));});
 $('check').addEventListener('click',e=>{if(trusted(e))check();});
 $('play-reference').addEventListener('click',e=>{if(trusted(e))void play('reference');});
 $('play-draft').addEventListener('click',e=>{if(trusted(e))void play('draft');});
 $('stop').addEventListener('click',e=>{if(trusted(e)&&run){const kind=run.kind;stopRun('stopped','已停止；未播完的试听不记入。');const playButton=$('play-'+kind);if(!playButton.disabled)playButton.focus({preventScroll:true});}});
 $('close').addEventListener('click',e=>{if(trusted(e)){door.open=false;reset();door.querySelector('summary')?.focus({preventScroll:true});}});
 door.addEventListener('toggle',()=>{if(door.open)preferences();else reset();});
 scene.addEventListener('click',e=>{
  if(!trusted(e)||scene.hidden)return;
  if(drawRequest)cancelAnimationFrame(drawRequest);
  const r=scene.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
  const hit=paint().find(z=>x>=z.x&&x<z.x+z.w&&y>=z.y&&y<z.y+z.h);
  if(hit)stage(hit.string,hit.stop);
 });
 scene.addEventListener('keydown',e=>{
  if(!trusted(e)||scene.hidden||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
  e.preventDefault();
  const i=STRINGS.indexOf(selectedString),j=STOPS.indexOf(selectedStop);
  const to=(at,n,len)=>at<0?(n>0?0:len-1):(at+n+len)%len;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight')stage(STRINGS[to(i,e.key==='ArrowRight'?1:-1,STRINGS.length)],selectedStop??STOPS[0]);
  else stage(selectedString??STRINGS[0],STOPS[to(j,e.key==='ArrowDown'?1:-1,STOPS.length)]);
 });
 for(const id of ['shl-play-target','shl-play-draft','shl-play-one'])document.getElementById(id)?.addEventListener('click',e=>{
  if(e.isTrusted&&run)stopRun('stopped','切换到了上方的弦泛音试听；本次未播完。');
 },true);
 const leave=()=>{if(run)stopRun('stopped','离开页面，未取得完整播放回执。');closeContext();};
 document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();else scheduleDraw();});
 window.addEventListener('pagehide',e=>{if(e.isTrusted)leave();});window.addEventListener('pageshow',scheduleDraw);
 force.addEventListener('change',preferences);
 if(graphics&&typeof ResizeObserver==='function')new ResizeObserver(scheduleDraw).observe(scene.parentElement);
 else window.addEventListener('resize',scheduleDraw);
 nextCase('guide');preferences();
 return reset;
}

function paintBoard(canvas,g,w,h,tuning,selectedString,selectedStop,currentCell){
 const dpr=Math.min(2,Math.max(1,devicePixelRatio||1),1600/w);
 const px=Math.round(w*dpr),py=Math.round(h*dpr);
 if(canvas.width!==px||canvas.height!==py){canvas.width=px;canvas.height=py;}
 g.setTransform(px/w,0,0,py/h,0,0);g.setLineDash([]);
 const polygon=(points,fill)=>{g.beginPath();for(const [i,[x,y]] of points.entries())i?g.lineTo(x,y):g.moveTo(x,y);g.closePath();g.fillStyle=fill;g.fill();};
 const line=(x1,y1,x2,y2,color,width=1)=>{g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke();};
 const text=(value,x,y,fill='#f4e1c2',size=13,align='center')=>{g.fillStyle=fill;g.font=`600 ${size}px system-ui,sans-serif`;g.textAlign=align;g.textBaseline='middle';g.fillText(value,x,y);};
 const gradient=g.createLinearGradient(0,0,w*.5,h);
 gradient.addColorStop(0,'#171725');gradient.addColorStop(.53,'#2b252b');gradient.addColorStop(1,'#19282d');
 g.fillStyle=gradient;g.fillRect(0,0,w,h);
 const m=w/2,top=56,bottom=h-24;
 // Projection: the visible fingerboard grows from the narrow nut to the broad bridge.
 const near=Math.min(w*.32,178),far=Math.min(w*.43,215),minSpread=Math.min(w*.205,103),maxSpread=Math.min(w*.29,152);
 const spread=y=>minSpread+(maxSpread-minSpread)*(y-top)/(bottom-top);
 const xAt=(string,y)=>m+(string==='I'?-1:1)*spread(y);
 for(let i=0;i<=10;i++)line(m+(i-5)*w*.037,top,w*i/10,h,'#4b4351');
 for(let i=0;i<6;i++){
  const y=top+(h-top)*Math.pow(i/5,1.36);
  line(0,y,w,y,'#413d48');
 }
 polygon([[m-near+5,top+9],[m+near+8,top+9],[m+far+11,bottom+9],[m-far+9,bottom+9]],'#111824');
 polygon([[m-near,top],[m+near,top],[m+far,bottom],[m-far,bottom]],'#684538');
 polygon([[m-near+5,top+4],[m+near-5,top+4],[m+far-9,bottom-6],[m-far+9,bottom-6]],'#332628');
 for(const s of STRINGS){
  const color=s==='I'?'#f2bf73':'#92dcca';
  line(xAt(s,top),top,xAt(s,bottom),bottom,'#17151c',7);
  line(xAt(s,top),top,xAt(s,bottom),bottom,color,2);
  text(`${s} · ${name(tuning[s])}`,xAt(s,top),34,color,w<250?12:14);
 }
 line(m-near,top,m+near,top,'#ceb697',3);line(m-far,bottom,m+far,bottom,'#c5a580',3);
 const zones=[];
 const step=(bottom-top-2)/STOPS.length;
 for(const [index,stop] of STOPS.entries()){
  const y=top+step*(index+.5),hw=Math.max(48,Math.min(85,minSpread*1.69));
  for(const s of STRINGS){
   const cx=xAt(s,y),bh=Math.max(44,Math.min(48,step-2));
   const x=cx-hw/2;
   zones.push({string:s,stop,x,y:y-bh/2,w:hw,h:bh});
   const selected=s===selectedString&&stop===selectedStop,saved=currentCell?.string===s&&currentCell.stop===stop;
   const color=s==='I'?'#f2bf73':'#92dcca',corn=6;
   const shape=[[x,y+bh/2-5],[x+corn,y-bh/2+8],[x+hw-corn,y-bh/2+8],[x+hw,y+bh/2-5]];
   polygon(shape,selected?'#f2d299':saved?'#3b655a':'#49383a');
   line(x+corn,y-bh/2+8,x+hw-corn,y-bh/2+8,selected?'#fff0d1':color,saved?3:1);
   if(saved&&!selected)line(x+4,y+bh/2-5,x+hw-4,y+bh/2-5,color,2);
   text(stop===0?'空弦':`+${stop}`,cx,y+2,selected?'#231d22':'#fae6c8',w<250?12:14);
   if(saved)text('•',cx+hw*.31,y+2,selected?'#523829':color,12);
  }
 }
 return zones;
}
