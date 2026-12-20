import {getStudy,emptyDraft,update,grade,scorePlan,auditionPlan,tickToMs} from './orchestra-score-foundry-model.js';
import {createOrchestraScoreTransport} from './orchestra-score-foundry-audio.js';
import {buildOrchestraScorePacket} from './orchestra-score-foundry-export.js';
import {createOrchestraPacketZip} from './orchestra-score-foundry-packet.js';
import {projectOrchestraScoreFoundry,hitOrchestraScoreFoundry,drawOrchestraScoreFoundry} from './orchestra-score-foundry-scene.js';

const el=k=>document.getElementById('osf-'+k);
const say=(id,text)=>{const node=el(id);if(node&&node.textContent!==text)node.textContent=text;};
const study=getStudy(),row=study.roster,seat=Object.fromEntries(row.map(x=>[x.id,x])),slots=Object.fromEntries(study.writtenSlots.map(s=>[s.id,s]));
const families={woodwinds:'木管',brass:'铜管',percussion:'打击乐',strings:'弦乐'};
const words={...families,all:'全团',held:'延续',pulse:'脉冲',horn:'第 6 小节圆号',reentry:'第 12–13 小节候场与入场'};
const pn=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const midi=n=>n===null?'未写':pn[n%12]+(Math.floor(n/12)-1);
const written=w=>w===null?'无音高':w.step+(['𝄫','♭','','♯','𝄪'][w.alter+2]??'')+w.octave;
const pos=t=>'第 '+(Math.floor(t/8)+1)+' 小节 · 第 '+(t%8+1)+' 个八分位置';
const visual=el('visual-only'),canvas=el('canvas'),force=matchMedia('(forced-colors: active)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const options=(id,values,v=null)=>{const n=el(id);n.replaceChildren(...values.map(([id,label])=>new Option(label,id??'')));n.value=v===null?'':String(v);};
const value=id=>el(id).value||null,num=id=>{const s=value(id);return s===null?null:Number(s);};
const opt=items=>items.map(({id,label})=>[id,label]);
const noteOptions=[[null,'待选或清空'],...Array.from({length:study.pitchRange[1]-study.pitchRange[0]+1},(_,i)=>{
 const n=study.pitchRange[0]+i;return [n,midi(n)];
})];
const kitKeys=['all:full','P09:horn','P12:reentry'],kitLabels=['全团 16 小节','P09 圆号第 6 小节','P12 小号第 12–13 小节'];
const partName=k=>seat[k]?k+' '+seat[k].name:words[k]??'未写';
let draft=emptyDraft(),score=scorePlan(draft),revision=0,epoch=0,frame=0,active=null,shape,ctx;
let viewSegment=0,viewFamily=null,viewPart=null,viewPitch='concert',shapeKey='',shapeScore=null;
try{ctx=canvas.getContext('2d');}catch{/* show equivalent native desk */}
try{visual.checked=JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted===true;}catch{}
const evidence=new Set();
const transport=createOrchestraScoreTransport(()=>{if(active){stop();say('status','声音中断，未完成的这次不记入。');}});
function paint(){
 if(!ctx||canvas.hidden)return;
 const bounds=canvas.getBoundingClientRect(),w=Math.round(bounds.width),h=Math.round(bounds.height);
 if(w<2||h<2)return;
 const dpr=Math.min(Math.max(devicePixelRatio||1,1),1.5,1500/w),bw=Math.round(w*dpr),bh=Math.round(h*dpr);
 if(canvas.width!==bw||canvas.height!==bh){canvas.width=bw;canvas.height=bh;}
 const view={segment:viewSegment,family:viewFamily,part:viewPart,pitch:viewPitch,score,play:active?.picture??null,reducedMotion:reduced.matches};
 ctx.setTransform(dpr,0,0,dpr,0,0);
 const k=[w,h,viewSegment,viewFamily,viewPart,viewPitch].join('/');
 if(shapeKey!==k||shapeScore!==score){
  shape=projectOrchestraScoreFoundry(w,h,study,view);shapeKey=k;shapeScore=score;
 }
 drawOrchestraScoreFoundry(ctx,w,h,study,{...view,projection:shape});
}
function progress(){
 const missing=kitKeys.map((s,i)=>evidence.has(s)?null:kitLabels[i]).filter(Boolean);
 const graded=grade(draft);
 el('check').disabled=Boolean(active)||!graded?.complete||missing.length>0;
 el('stop').disabled=!active;
 const text=missing.length?'当前草稿还需完整呈现 '+missing.join('、')+'。':
   visual.checked?'这三次静默时间轴均已完整呈现，不记试音。':'当前草稿已完成全段与两段分谱的软件试听。';
 say('play-proof',text+' 真人试排未进行。');
}
function stop(){
 epoch++;cancelAnimationFrame(frame);active=null;transport.stop();
 say('playhead','总谱排练时钟待命。');progress();paint();
}
function hideResult(){
 const n=el('result');n.hidden=true;n.replaceChildren();delete n.dataset.passed;delete n.dataset.modality;
}
function invalidate(){
 stop();revision++;evidence.clear();hideResult();progress();
}
function out(){
 const n=el('draft'),h=document.createElement('h3'),list=document.createElement('ol');h.textContent='当前写入的前三项配器选择与五个谱音';
 for(const [i,seg] of draft.segments.entries()){
  const t=document.createElement('li');t.dataset.segment=String(i);
  for(const k of ['lead','support','motion'])if(seg[k])t.dataset[k]=seg[k];
  t.textContent=study.rehearsals[i].label+' 段：'+[partName(seg.lead),partName(seg.support),words[seg.motion]??'未写'].join('；');
  list.append(t);
 }
 const notes=document.createElement('ul');
 for(const w of study.writtenSlots){
  const t=document.createElement('li'),e=score.parts.find(p=>p.id===w.partId).events.find(x=>x.id===w.id);
  t.dataset.writtenId=w.id;if(e){t.dataset.writtenMidi=String(e.written.midi);t.dataset.concertMidi=String(e.concertMidi);}
  t.textContent=w.label+'：实音任务 '+midi(w.targetConcertMidi)+'；已写 '+(e?written(e.written)+'（实际响 '+midi(e.concertMidi)+'）':'未写');
  notes.append(t);
 }
 const r=document.createElement('p');r.id='osf-cue-draft';
 r.textContent=draft.cue?'P12 静默提示：取自 '+partName(draft.cue.sourcePartId)+'，'+pos(draft.cue.startTick)+'，写入 '+midi(draft.cue.writtenMidi)+'。':'P12 静默提示尚未写。';
 n.replaceChildren(h,list,notes,r);
}
function renderScoreText(){
 const n=el('score-text'),head=document.createElement('h3'),from=viewSegment*32,end=from+32;
 head.textContent='第 '+(from/8+1)+' 至 '+end/8+' 小节 · '+(viewPart?partName(viewPart):viewFamily?families[viewFamily]:'全团')+' · '+(viewPitch==='concert'?'实音':'书写音');
 const flow=document.createElement('p');
 flow.textContent='排练字母 '+study.rehearsals[viewSegment].label+'，速度 ♩='+study.tempos[viewSegment<2?0:1].bpm+'。';
 const list=document.createElement('ul');
 const parts=score.parts.filter(p=>viewPart?p.id===viewPart:viewFamily?p.family===viewFamily:true);
 for(const p of parts){
  const t=document.createElement('li'),a=document.createElement('strong');
  a.textContent=partName(p.id)+'：';t.append(a);
  const events=p.events.filter(e=>e.startTick<end&&e.endTick>from);
  const cues=p.cues.filter(e=>e.startTick<end&&e.endTick>from);
  if(!viewPart){
   t.append(document.createTextNode(events.length+' 个在本段的实际发声事件'+(cues.length?'；'+cues.length+' 条静默提示':'')+'。放大此席可读音符。'));
  }else{
   const xs=[...events.map(e=>[e,false]),...cues.map(e=>[e,true])].sort(([a],[b])=>a.startTick-b.startTick);
   if(!xs.length)t.append(document.createTextNode('本段休止。'));
   else{
    const detail=document.createElement('ol');
    for(const [e,cue] of xs){
     const entry=document.createElement('li');entry.dataset.eventId=e.id;entry.dataset.cue=String(cue);
     entry.textContent=pos(e.startTick)+'：'+(cue?(viewPitch==='concert'?'静默提示 · 实音参照 '+midi(e.concertMidi)+'（原书写 '+written(e.written)+'；'+partName(e.sourcePartId)+'）':'静默提示 '+written(e.written)+'（'+partName(e.sourcePartId)+'）'):
      e.kind==='unpitched'?'不定音高钹':viewPitch==='concert'?midi(e.concertMidi):written(e.written))+'，持续 '+(e.endTick-e.startTick)+' 格。';
     detail.append(entry);
    }
    t.append(detail);
   }
  }
  list.append(t);
 }
 n.replaceChildren(head,flow,list);
}
function viewSet(k,v){
 if(k==='segment'&&Number.isInteger(v)&&v>=0&&v<4)viewSegment=v;
 if(k==='family'){
  viewFamily=Object.hasOwn(families,v)?v:null;if(viewPart&&viewFamily&&seat[viewPart].family!==viewFamily)viewPart=null;
 }
 if(k==='part'){
  viewPart=seat[v]?v:null;if(viewPart&&viewFamily&&seat[viewPart].family!==viewFamily)viewFamily=seat[viewPart].family;
 }
 if(k==='pitch'&&['written','concert'].includes(v))viewPitch=v;
 syncView();say('status','已切换看谱范围；没有改写草稿或试听范围。');
}
function syncView(){
 el('view-segment').value=String(viewSegment);el('view-family').value=viewFamily??'';el('view-pitch').value=viewPitch;
 options('view-part',[[null,'这一视图的全部席位'],...row.filter(x=>!viewFamily||x.family===viewFamily).map(x=>[x.id,partName(x.id)])],viewPart);
 el('view-prev').disabled=viewSegment===0;el('view-next').disabled=viewSegment===3;
 renderScoreText();paint();
}
const segmentFields=['lead','support','motion'];
const writeRow=()=>draft.segments[num('edit-segment')??0];
function syncEdits(){
 const s=writeRow();
 for(const k of segmentFields)el('edit-'+k).value=s[k]??'';
 el('written-pitch').value=draft.written[value('written-id')]??'';
 el('cue-source').value=draft.cue?.sourcePartId??'';
 el('cue-tick').value=draft.cue?.startTick??'';
 el('cue-pitch').value=draft.cue?.writtenMidi??'';
 editGates();
}
function scoreAsk(){
 const w=slots[value('written-id')];
 say('written-task',w?w.label+' · 目标实音 '+midi(w.targetConcertMidi)+'。只写这个声部的书写音。':'请选择一个具体谱音。');
}
function editGates(){
 const s=writeRow();
 el('write-segment').disabled=segmentFields.every(k=>s[k]===value('edit-'+k));
 el('clear-segment').disabled=segmentFields.every(k=>s[k]===null);
 const wid=value('written-id'),w=num('written-pitch');
 el('write-note').disabled=!wid||draft.written[wid]===w;
 const src=value('cue-source'),tick=num('cue-tick'),p=num('cue-pitch'),c=draft.cue;
 el('write-cue').disabled=!src||tick===null||p===null||Boolean(c&&c.sourcePartId===src&&c.startTick===tick&&c.writtenMidi===p);
 el('clear-cue').disabled=c===null;
}
function adopt(next,status){
 if(!next||next===draft)return;
 draft=next;score=scorePlan(draft);invalidate();
 syncEdits();out();renderScoreText();
 say('packet-status','当前为谱稿。可下载当前 25 个带编号文件；真人试排未进行。');
 say('status',status);
}
function segment(clear){
 const index=num('edit-segment')??0;
 const next=segmentFields.reduce((q,field)=>update(q,{type:'segment',index,field,value:clear?null:value('edit-'+field)}),draft);
 adopt(next,clear?'已清空这四小节的配器选择。':'已写入这四小节；没有自动排练。');
}
function reset(){
 draft=emptyDraft();score=scorePlan(draft);invalidate();
 viewSegment=0;viewFamily=viewPart=null;viewPitch='concert';
 el('edit-segment').value='0';el('written-id').value=study.writtenSlots[0].id;
 el('play-window').value='';el('play-scope').value='all';
 syncEdits();scoreAsk();syncView();out();
 say('packet-status','可以下载当前谱稿。它不会被标成真人试排过。');
 say('status','已清空草稿，未保留之前的试听回执。');
}
function atTick(plan,elapsed){
 const ms=tickToMs(plan.startTick)+elapsed,threshold=tickToMs(64);
 return ms<threshold?ms*104/30000:64+(ms-threshold)*116/30000;
}
function advance(run){
 if(active!==run)return;
 const at=run.clock();
 if(!Number.isFinite(at)||document.hidden){stop();say('status','呈现中断。');return;}
 if(at<0){run.picture=null;say('playhead','等待定时起点。');}
 else if(at>=run.plan.durationMs){
  const continuous=run.frames>1&&run.last>=run.plan.durationMs-360&&run.maximum<=550;
  const eligible=continuous&&run.complete&&run.revision===revision&&run.plan.events.length>0;
  if(eligible)evidence.add(run.plan.scope+':'+(run.plan.window??'full'));
  stop();say('status',eligible?'当前这段呈现已完成。':'这次没有取得当前完整草稿的呈现回执。');return;
 }else{
  run.maximum=Math.max(run.maximum,run.frames?at-run.last:at);
  run.frames++;run.last=at;run.picture={plan:run.plan,elapsedMs:at,visual:run.visual};
  const tick=atTick(run.plan,at);
  const bar=Math.min(16,1+Math.floor(tick/8)),beat=Math.min(4,1+Math.floor(tick%8/2));
  say('playhead',partName(run.plan.scope)+' · 第 '+bar+' 小节，第 '+beat+' 拍'+(run.visual?' · 静默呈现':''));
 }
 paint();frame=requestAnimationFrame(()=>advance(run));
}
async function play(){
 const plan=auditionPlan(draft,value('play-scope'),value('play-window'));
 if(!plan){say('status','此范围不足以播放。');return;}
 stop();const stamp=epoch,v=visual.checked;
 const run={plan,visual:v,picture:null,clock:null,revision,complete:grade(draft).complete,frames:0,last:0,maximum:0};
 active=run;progress();say('status',v?'只呈现实际时间，不会发声。':'准备当前草稿的合成排练。');
 try{
  if(v){const t=performance.now();run.clock=()=>performance.now()-t;}
  else{
   const sound=await transport.start(plan);
   if(active!==run||epoch!==stamp)return;
   if(!sound)throw Error('Invalid bounded voice plan');
   run.clock=sound.elapsedMs;
  }
  if(active!==run||epoch!==stamp||document.hidden){if(active===run)stop();return;}
  advance(run);
 }catch{if(active===run){stop();say('status','声音不可用。可以重试或主动选择只看。');}}
}
function check(){
 if(el('check').disabled)return;
 const g=grade(draft),n=el('result'),h=document.createElement('h3'),l=document.createElement('ul'),p=document.createElement('p');
 h.textContent=(visual.checked?'谱面与静默回执核对':'软件试听与谱面核对')+' · '+(g.passed?'符合此练习':'继续调整');
 for(const [title,ok] of [['原作音符完整',g.identity],['跨家族交接',g.handoffs],['支撑家族与节奏对比',g.sectionContrast],
  ['音区与各席不重叠',g.ranges&&g.occupancy],['23 席均有安排',g.roster],['书写音的移调',g.transposition],['P12 静默提示与实际入场',g.cue]]){
  const e=document.createElement('li');e.textContent=title+'：'+(ok?'符合':'需调整');l.append(e);
 }
 p.textContent='这是固定原创练习的判定，不等于出版分谱检查、音乐家试读或配器艺术评分。';n.replaceChildren(h,l,p);n.hidden=false;
 n.dataset.passed=String(g.passed);n.dataset.modality=visual.checked?'visual':'audio';h.tabIndex=-1;h.focus({preventScroll:true});h.scrollIntoView({block:'nearest'});
}
function savePacket(){
 try{
  const files=buildOrchestraScorePacket(score),blob=createOrchestraPacketZip(files),href=URL.createObjectURL(blob),anchor=document.createElement('a');
  anchor.href=href;anchor.download='tide-tower-transposed-score-and-parts.zip';document.body.append(anchor);anchor.click();anchor.remove();
  setTimeout(()=>URL.revokeObjectURL(href),1200);
  say('packet-status','已请求下载当前谱稿：移调总谱、23 份编号分谱、1 份清单。未标记真人试排。');
 }catch{say('packet-status','当前文件包未生成。请核对本次稿件后再试。');}
}
el('view-prev').addEventListener('click',()=>viewSet('segment',viewSegment-1));el('view-next').addEventListener('click',()=>viewSet('segment',viewSegment+1));
for(const k of ['segment','family','part','pitch'])el('view-'+k).addEventListener('change',()=>viewSet(k,k==='segment'?num('view-'+k):value('view-'+k)));
el('edit-segment').addEventListener('change',syncEdits);
for(const f of segmentFields)el('edit-'+f).addEventListener('change',editGates);
el('write-segment').addEventListener('click',()=>segment(false));el('clear-segment').addEventListener('click',()=>segment(true));
el('written-id').addEventListener('change',()=>{el('written-pitch').value=draft.written[value('written-id')]??'';scoreAsk();editGates();});
el('written-pitch').addEventListener('change',editGates);
el('write-note').addEventListener('click',()=>adopt(update(draft,{type:'written',id:value('written-id'),value:num('written-pitch')}),'这一席用实际写入的音，而不是目标的音。'));
for(const c of ['source','tick','pitch'])el('cue-'+c).addEventListener('change',editGates);
el('write-cue').addEventListener('click',()=>adopt(update(draft,{type:'cue',sourcePartId:value('cue-source'),startTick:num('cue-tick'),writtenMidi:num('cue-pitch')}),'写入 P12 的静默提示；未增添发声音符。'));
el('clear-cue').addEventListener('click',()=>adopt(update(draft,{type:'cue',value:null}),'已清空 P12 的提示。'));
el('play').addEventListener('click',()=>void play());el('stop').addEventListener('click',()=>{stop();say('status','已停止，未完成的这次不记入。');});
el('check').addEventListener('click',check);el('reset').addEventListener('click',reset);visual.addEventListener('change',invalidate);
el('export-current').addEventListener('click',savePacket);
canvas.addEventListener('click',e=>{
 if(!shape)return;const b=canvas.getBoundingClientRect();
 const hit=hitOrchestraScoreFoundry(shape,e.clientX-b.left,e.clientY-b.top);
 if(hit)viewSet(hit.kind,hit.value);
});
canvas.addEventListener('keydown',e=>{
 if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();
 viewSet('segment',(viewSegment+(e.key==='ArrowRight'?1:3))%4);
});
function prefs(){canvas.hidden=!ctx||force.matches;el('fallback').hidden=!canvas.hidden;if(el('stage-keys'))el('stage-keys').hidden=canvas.hidden;paint();}
force.addEventListener('change',prefs);reduced.addEventListener('change',paint);
if(ctx&&typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas);else window.addEventListener('resize',paint);
const leave=()=>{if(active){stop();say('status','离开页面，已停止声音。');}};
window.addEventListener('pagehide',leave);document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();});
const reh=study.rehearsals.map((r,i)=>[i,r.label+' · 第 '+r.measure+' 小节起']);
options('view-segment',reh,0);options('edit-segment',reh,0);
options('view-family',[[null,'全团'],...Object.entries(families)],null);
options('view-pitch',[['concert','实音'],['written','书写音']], 'concert');
options('edit-lead',[[null,'待选'],...opt(study.leadOptions)],null);
options('edit-support',[[null,'待选'],...opt(study.supportOptions)],null);options('edit-motion',[[null,'待选'],...opt(study.motionOptions)],null);
options('written-id',opt(study.writtenSlots),study.writtenSlots[0].id);options('written-pitch',noteOptions,null);
options('cue-source',[[null,'待选'],...row.map(x=>[x.id,partName(x.id)])],null);
options('cue-tick',[[null,'待选'],...study.cue.startOptions.map(t=>[t,pos(t)])],null);
options('cue-pitch',noteOptions,null);
options('play-scope',[['all','全团'],...Object.entries(families),...row.map(x=>[x.id,partName(x.id)])],'all');
options('play-window',[[null,'全 16 小节'],...opt(study.windows)],null);
say('brief',study.briefs.route+' '+study.briefs.written+' '+study.briefs.evidence);
prefs();reset();el('export-current').disabled=false;
