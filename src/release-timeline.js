import {
  RELEASE_TIMELINE_CASES, createReleaseTimelineDraft, gradeReleaseTimeline, getReleaseTimelinePlan,
} from './release-timeline-model.js';
import { prepareSceneHitRegions } from './scene-hit-regions.js';

const el = id => document.getElementById('rt-'+id);
const set = (node, text) => { if (node.textContent !== text) node.textContent = text; };
const press = (node, selected) => node.setAttribute('aria-pressed', String(selected));
const ids = ['master', 'art', 'validation', 'intake'];
const palettes = {
  master:['#c8eee0','#437b75','#2a534f'], art:['#fce3ac','#937042','#624ea1'],
  validation:['#e8cafa','#73639b','#4d436a'], intake:['#f8cfbc','#976956','#623d3a'],
};
const shortNames = {master:'母带',art:'封面',validation:'质检',intake:'接收'};
const drafts = Object.fromEntries(Object.keys(RELEASE_TIMELINE_CASES).map(id=>[id,{
  value:createReleaseTimelineDraft(), selected:'master', first:null, result:null,
}]));
let caseId='guide';
const item=()=>RELEASE_TIMELINE_CASES[caseId];
const current=()=>drafts[caseId];
const selectedTask=()=>item().tasks.find(t=>t.id===current().selected);
const stage=el('stage');
const forced=matchMedia('(forced-colors: active)');
let context=null, hitRegions=null, pickWidth=0, pickHeight=0;
try { context=stage.getContext('2d'); } catch { /* Native controls are independent. */ }

function button(id, label, parent, action) {
  const tile=document.createElement('button');
  tile.type='button';tile.id='rt-'+id;tile.textContent=label;press(tile,false);
  tile.addEventListener('click',action);
  parent.append(tile);
  return tile;
}
const taskButtons=new Map(ids.map(id=>[id,button('task-'+id,shortNames[id],el('tasks'),()=>chooseTask(id))]));
const dayOptions=[...new Set(Object.values(RELEASE_TIMELINE_CASES).flatMap(c=>c.tasks.flatMap(t=>t.startChoices)))].sort((a,b)=>a-b);
const dateOptions=[...new Set(Object.values(RELEASE_TIMELINE_CASES).flatMap(c=>c.releaseChoices))].sort((a,b)=>a-b);
const dayButtons=new Map(dayOptions.map(day=>[day,button('day-'+day,'第 '+day+' 日',el('days'),()=>chooseDay(day))]));
const dateButtons=new Map(dateOptions.map(day=>[day,button('release-'+day,'第 '+day+' 日',el('dates'),()=>chooseRelease(day))]));
const rows=new Map(ids.map(id=>{
  const tr=document.createElement('tr');tr.dataset.task=id;
  const name=document.createElement('th');name.scope='row';
  const bounds=document.createElement('td'), span=document.createElement('td');
  tr.append(name,bounds,span);el('rows').append(tr);
  return [id,{tr,name,bounds,span}];
}));

function path(g,points,color,line=null){
  g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();
  if(color){g.fillStyle=color;g.fill();}
  if(line){g.strokeStyle=line;g.stroke();}
}
function segment(g,points,color,width=1){
  g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));
  g.lineWidth=width;g.strokeStyle=color;g.stroke();
}
function label(g,text,x,y,color='#f3ecff',font='700 12px system-ui',align='left',width){
  g.font=font;g.fillStyle=color;g.textAlign=align;g.textBaseline='middle';
  if(width)g.fillText(text,x,y,width);else g.fillText(text,x,y);
}
function prism(g,x,y,w,h,{face,light,depth,edge='#ab97ba',lift=6}){
  path(g,[[x,y],[x+lift,y-lift],[x+w+lift,y-lift],[x+w,y]],light,edge);
  path(g,[[x+w,y],[x+w+lift,y-lift],[x+w+lift,y+h-lift],[x+w,y+h]],depth,edge);
  path(g,[[x,y],[x+w,y],[x+w,y+h],[x,y+h]],face,edge);
}
function outline(g,x,y,w,h,color){
  g.lineWidth=2;g.strokeStyle=color;g.strokeRect(x,y,w,h);
}
function showStage(ok){
  stage.hidden=!ok;el('fallback').hidden=ok;
}
function scene(){
  hitRegions=null;stage.dataset.targets='[]';stage.dataset.selected=current().selected;
  const available=Boolean(context)&&!forced.matches;
  showStage(available);
  if(!available)return;
  const b=stage.getBoundingClientRect();
  const w=b.width,h=b.height;
  const offered=selectedTask().startChoices;
  const cols=w<345?3:Math.min(5,offered.length);
  const tileW=(w-2*10-(cols-1)*6)/cols;
  if(!Number.isFinite(w)||!Number.isFinite(h)||tileW<44||h<1){showStage(false);return;}
  const targets=[];
  const d=Math.max(1,Math.min(2,devicePixelRatio||1));
  const sw=Math.round(w*d),sh=Math.round(h*d);
  if(stage.width!==sw)stage.width=sw;
  if(stage.height!==sh)stage.height=sh;
  const g=context;
  g.setTransform(sw/w,0,0,sh/h,0,0);g.clearRect(0,0,w,h);
  const wash=g.createLinearGradient(0,0,w,h);
  wash.addColorStop(0,'#31243c');wash.addColorStop(1,'#1b192a');
  g.fillStyle=wash;g.fillRect(0,0,w,h);
  const {spans}=getReleaseTimelinePlan(caseId,current().value);
  const maxDay=Math.max(...item().releaseChoices,...item().tasks.map(t=>Math.max(...t.startChoices)+t.duration));
  const gx=w<400?69:100,right=w-17, delta=(right-gx)/maxDay, tick=n=>gx+delta*n;
  label(g,'PRODUCTION WALL / DAYS',13,16,'#fbddad','800 12px system-ui');
  for(let day=0;day<=maxDay;day++){
    const x=tick(day);
    segment(g,[[x,42],[x,230]],day%2===0?'#5c4867':'#493955');
    label(g,String(day),x,33,'#eedce9','600 9px system-ui','center');
  }
  const place=new Map();
  item().tasks.forEach((t,i)=>{
    const cy=64+i*47;
    const pick=current().selected===t.id;
    const [light,face,depth]=palettes[t.id];
    const card={id:'task-'+t.id,x:w/2,y:cy,w:w-14,h:44};
    targets.push(card);
    path(g,[[gx,cy+16],[right,cy+16],[right+6,cy+10],[gx+6,cy+10]],'#524358','#66546e');
    if(pick)outline(g,8,cy-21,w-16,42,'#f8cb94');
    label(g,shortNames[t.id],16,cy-4,light);
    label(g,t.duration+' 日',16,cy+10,'#e1d4e4','600 10px system-ui');
    const span=spans.find(s=>s.id===t.id);
    if(span?.start!=null&&span.end!=null){
      const lo=tick(span.start), hi=tick(span.end);
      prism(g,lo,cy-8,Math.max(1,hi-lo),22,{face,light,depth,edge:'#c2aec8',lift:5});
      if(hi-lo>=41)label(g,span.start+'→'+span.end,(lo+hi)/2,cy+2,'#fff9ff','800 10px system-ui','center');
      place.set(t.id,{lo,hi,cy});
    } else label(g,'未排',gx+9,cy-3,'#c3b0c8','650 10px system-ui');
  });
  // Arrows are proposed handoffs, not acceptance flags; leave missing links blank.
  for(const task of item().tasks){
    const to=place.get(task.id);
    if(!to)continue;
    for(const id of task.dependsOn){
      const from=place.get(id);
      if(!from)continue;
      const x1=from.hi+3,x2=to.lo-2, y1=from.cy+12,y2=to.cy-11;
      const middle=y1+(y2-y1)*.55;
      g.setLineDash([3,3]);segment(g,[[x1,y1],[x1,middle],[x2,middle],[x2,y2]],'#f0c5a9',1.35);g.setLineDash([]);
      path(g,[[x2,y2+4],[x2-3,y2-1],[x2+3,y2-1]],'#f0c5a9');
    }
  }
  const release=current().value.releaseDay;
  if(release!==null){
    const x=tick(release);
    g.setLineDash([4,3]);segment(g,[[x,43],[x,233]],'#a8efda',2);g.setLineDash([]);
    label(g,'发片 '+release+' 日',right,239,'#a8efda','800 11px system-ui','right');
  }
  label(g,shortNames[current().selected]+' · 写入开工日',13,251,'#fbddad','750 12px system-ui');
  offered.forEach((day,i)=>{
    const x=10+(i%cols)*(tileW+6),y=265+Math.floor(i/cols)*48, tileH=44;
    const yes=current().value.starts[current().selected]===day;
    const fill=yes?'#386d60':'#3e3050';
    prism(g,x+1,y+1,tileW-6,tileH-3,{face:fill,light:yes?'#7ddbc8':'#7a638e',depth:'#322645',edge:yes?'#aff3dd':'#a392b2',lift:4});
    label(g,'第 '+day+' 日',x+tileW/2,y+tileH/2,'#fbf5ff','700 13px system-ui','center');
    targets.push({id:'day-'+day,x:x+tileW/2,y:y+tileH/2,w:tileW,h:tileH});
  });
  hitRegions=prepareSceneHitRegions(targets,{width:w,height:h,origin:'center'});
  if(!hitRegions){showStage(false);return;}
  pickWidth=w;pickHeight=h;
  stage.dataset.targets=JSON.stringify(targets);
}

const dateText=day=>day==null?'未定':'第 '+day+' 日';
const bits=['readiness','dependencies','frontier','decision'];
function updateReceipt(plan){
  const {result,first}=current();
  const box=el('receipt');
  box.dataset.state=result?(result.passed?'pass':'retry'):'idle';
  box.dataset.first=first?(first.passed?'pass':'retry'):'';
  for(const bit of bits)box.dataset[bit]=result?(result[bit]?'1':'0'):'';
  set(el('feedback'),!result?'排完四项工序，再选择发片日并明确登记决定。':result.passed?
    '调度通过：可用性、交接、完成时间、日期决定分别满足。':'工单需要调整。音像材料、交接、完成日和日期决定分别核对。');
  const expl=el('explanation');
  expl.hidden=!result;
  if(result){
    const feedback=[
      result.readiness?'开工材料可用。':'至少一项开工早于该材料可用日。',
      result.dependencies?'交接顺序正确。':'后续工序不得早于前置工序的完成日；同日完成后接手可行。',
      result.frontier?'发片不早于接收完成。':'所选发片日早于这份排程的接收完成日。',
      result.decision?'日期决定符合工单。':'请明确选择保留或登记改期，并核对该案例接受的日期。',
      '按案例的材料可用性与工期，最早可在'+dateText(plan.earliestDay)+'完成接收。',
    ];
    set(expl,feedback.join(' '));
  }
  const note=el('first');
  note.hidden=!first;
  set(note,first?'首次核对：'+(first.passed?'通过':'需调整')+'。改草稿不覆盖首次结果。':'');
}
function update(){
  const c=item(), {value,selected}=current();
  const plan=getReleaseTimelinePlan(caseId,value);
  el('main').dataset.case=caseId;
  for(const id of Object.keys(drafts))press(el(id),id===caseId);
  set(el('case-title'),c.title);set(el('goal'),c.goal);
  set(el('announced'),'已公布：'+dateText(c.announcedDay));el('help').hidden=caseId!=='guide';
  for(const t of c.tasks){
    set(taskButtons.get(t.id),t.label);press(taskButtons.get(t.id),t.id===selected);
    const {tr,name,bounds,span}=rows.get(t.id);
    const p=plan.spans.find(s=>s.id===t.id);
    tr.dataset.start=p?.start??'';tr.dataset.end=p?.end??'';
    set(name,t.label+(t.dependsOn.length?'（等'+t.dependsOn.map(id=>shortNames[id]).join('、')+'）':''));
    set(bounds,dateText(t.readyDay)+'／'+t.duration+' 日');
    set(span,p?.start==null?'未排':dateText(p.start)+' → '+dateText(p.end));
  }
  const t=selectedTask();
  set(el('days-legend'),t.label+' · 写入开工日（最早 '+dateText(t.readyDay)+'）');
  for(const [day,key] of dayButtons){key.hidden=!t.startChoices.includes(day);press(key,value.starts[selected]===day);}
  for(const [day,key] of dateButtons){key.hidden=!c.releaseChoices.includes(day);press(key,value.releaseDay===day);}
  for(const id of ['keep','move'])press(el(id),value.decision===id);
  const status=el('draft');
  for(const id of ids)status.dataset[id]=value.starts[id]??'';
  status.dataset.release=value.releaseDay??'';status.dataset.decision=value.decision??'';
  set(status,'当前选中：'+t.label+'；发片：'+dateText(value.releaseDay)+'；日期决定：'+
    (value.decision==='keep'?'保留原日期':value.decision==='move'?'登记改期':'未写入')+'。');
  el('submit').disabled=ids.some(id=>value.starts[id]===null)||value.releaseDay===null||value.decision===null;
  updateReceipt(plan);scene();
}
function chooseTask(id){
  if(!ids.includes(id)||current().selected===id)return;
  current().selected=id;update();
}
function chooseDay(day){
  const s=current();if(!selectedTask().startChoices.includes(day)||s.value.starts[s.selected]===day)return;
  s.value.starts[s.selected]=day;s.result=null;update();
}
function chooseRelease(day){
  const s=current();if(!item().releaseChoices.includes(day)||s.value.releaseDay===day)return;
  s.value.releaseDay=day;s.result=null;update();
}
for(const id of ['keep','move']) el(id).addEventListener('click',()=>{
  const s=current();if(s.value.decision===id)return;
  s.value.decision=id;s.result=null;update();
});
el('submit').addEventListener('click',()=>{
  if(el('submit').disabled)return;
  const s=current();
  s.result=gradeReleaseTimeline(caseId,s.value);
  if(s.first===null)s.first=s.result;
  update();
});
el('reset').addEventListener('click',()=>{
  const s=current();s.value=createReleaseTimelineDraft();s.result=null;s.selected='master';update();
});
for(const id of Object.keys(drafts))el(id).addEventListener('click',()=>{
  if(caseId===id)return;
  caseId=id;el('help').open=false;update();
});
stage.addEventListener('click',event=>{
  if(!hitRegions||stage.hidden||forced.matches)return;
  const r=stage.getBoundingClientRect();
  // A responsive change can land during the click before ResizeObserver
  // redraws. Do not use the previous wall's coordinates to write a draft.
  if(r.width!==pickWidth||r.height!==pickHeight)return;
  const id=hitRegions.pick(event.clientX-r.left,event.clientY-r.top);
  if(!id)return;
  if(id.startsWith('task-'))chooseTask(id.slice(5));else chooseDay(Number(id.slice(4)));
});
if(globalThis.ResizeObserver){
  let nextDraw=0;
  const observer=new ResizeObserver(()=>{
    // Visibility may change on undersize fallback. Do not resize an
    // observed box within ResizeObserver's current delivery.
    if(!nextDraw)nextDraw=requestAnimationFrame(()=>{nextDraw=0;scene();});
  });
  observer.observe(stage.parentElement);
  observer.observe(stage,{box:'border-box'});
}else addEventListener('resize',scene);
forced.addEventListener?.('change',scene);
update();
