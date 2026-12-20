import {getStudy,createRun,update,grade,auditionPlan} from './archive-revision-dispatch-model.js';
import {ARCHIVE_STATIONS,archiveJourney,archivePose} from './archive-revision-dispatch-travel.js';
import {createArchiveRevisionTransport} from './archive-revision-dispatch-audio.js';
import {projectArchiveRevisionDispatch,drawArchiveRevisionDispatch,hitArchiveRevisionDispatch} from './archive-revision-dispatch-scene.js';

const $=name=>document.getElementById('ard-'+name);
const label=(id,s)=>{const n=$(id);if(n&&n.textContent!==s)n.textContent=s;};
const caption={source:'档案收件柜',media:'截段核验架',review:'封套签发席'};
const canvas=$('canvas'),forced=matchMedia('(forced-colors:active)'),reduced=matchMedia('(prefers-reduced-motion:reduce)');
const cases=[...document.querySelectorAll('[data-ard-case]')];
const fields={source:'cite-source',left:'left',right:'right',claim:'claim',witness:'witness',decision:'decision',reason:'reason',keep:'keep'};
const readValue=id=>$(id)?.value||null;
const opts=(selector,options,keep='')=>{
 const n=$(selector);if(!n)return;
 n.replaceChildren(new Option('未选择',''),...options.map(o=>new Option(o.label??o.title??o.id,o.id)));
 n.value=[...n.options].some(o=>o.value===keep)?keep:'';
};
let context;try{context=canvas.getContext('2d');}catch{}
let caseId,study,run,station='source',destination='source',motion=null,journey=null,projection,track=null,epoch=0,frame=0,walkFrame=0;
const audio=createArchiveRevisionTransport(()=>{if(track){cancelAudio();label('audio-status','声响中断；这次核验未记录。');}});
const widthMs=v=>Number.isFinite(v)?v+' 毫秒':'未知';
const manifest=id=>study?.records.find(x=>x.id===id)??null;
const getCase=()=>run?.version??1;
const mediaPlan=()=>readValue('record')?(track?.id===readValue('record')?track.plan:run.observed?.[readValue('record')]?auditionPlan(run,readValue('record')):null):null;
function paint(){
 if(!context||canvas.hidden||!study)return;
 const r=canvas.getBoundingClientRect(),w=Math.round(r.width),h=Math.round(r.height);
 if(w<2||h<2)return;
 const ratio=Math.min(Math.max(devicePixelRatio||1,1),1.5,1280/w);
 if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
  canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
 }
 context.setTransform(ratio,0,0,ratio,0,0);
 const visiblePlan=station==='media'?mediaPlan():null;
 const view={run:{version:run.version,read:run.read,observed:run.observed,draft:run.draft,initial:run.initial?{version:1,draft:run.initial.draft}:null,revision:run.revision?{version:2,draft:run.revision.draft}:null},station,destination,allowedStations:ARCHIVE_STATIONS,sourceId:readValue('source'),recordId:readValue('record'),openedSource:alreadyRead(readValue('source'))?readValue('source'):null,openedRecord:alreadyRead(readValue('record'))?readValue('record'):null,windowId:readValue('witness'),visiblePlan,clockMs:track?.sourceTime??null,camera:readValue('camera')??'side',focus:document.activeElement?.id??'',motion};
 projection=projectArchiveRevisionDispatch(w,h,study,view);drawArchiveRevisionDispatch(context,projection,study,view);
}
function transportButton(){const go=$('go');if(go)go.disabled=Boolean(journey)||station===destination;$('station').disabled=Boolean(journey);}
function arriving(){
 station=journey?.to??destination;destination=station;
 journey=motion=null;
 label('arrival','已到：'+caption[station]+'。');
 draw();
 $('arrival').focus({preventScroll:true});
}
function walk(now){
 if(!journey)return;
 motion=archivePose(journey,now);
 if(motion.done){arriving();return;}
 paint();walkFrame=requestAnimationFrame(walk);
}
function travel(){
 if(journey||station===destination)return;
 if(track){cancelAudio(false);label('audio-status','已离开核验架，未完成的核验不记。');}
 journey=archiveJourney(station,destination,performance.now(),{reduced:reduced.matches});
 if(!journey)return;
 draw();label('arrival','正前往：'+caption[destination]+'。');
 if(!journey.durationMs){arriving();return;}
 walkFrame=requestAnimationFrame(walk);
}
function select(tab,v){
 const n=$(tab);
 if(!n||!Array.from(n.options).some(o=>o.value===String(v)))return;
 n.value=v;n.dispatchEvent(new Event('change',{bubbles:true}));
}
function viaScene(hit){
 if(!hit||journey)return;
 const to={station:'station',source:'source',record:'record',window:'witness'}[hit.kind];
 if(to)select(to,hit.value);
}
function cancelAudio(refresh=true){
 epoch++;cancelAnimationFrame(frame);track=null;audio.stop();
 if(refresh&&run){label('playhead','来源时钟待命。');draw();}
}
function accept(action){
 const next=update(run,action);
 if(!next||next===run)return false;
 run=next;return true;
}
function renderEvidence(){
 const box=$('timeline');if(!box)return;
 const p=station==='media'?mediaPlan():null;
 const record=p?.record, key=record?caseId+'|'+record.id:'';
 if(box.dataset.record===key)return;
 box.dataset.record=key;box.replaceChildren();
 if(!p){box.textContent='尚无该证件的核验时间表。';return;}
 const head=document.createElement('p');head.textContent='来源时钟 '+widthMs(record.fromMs)+' 至 '+widthMs(record.toMs)+'；左闭右开。证件以外是未提供，不是静默。';
 const list=document.createElement('ol');
 for(const e of p.sourcePlan.events){
  const a=Math.max(e.atMs,record.fromMs),z=Math.min(e.endMs,record.toMs);
  if(a>=z)continue;
  const li=document.createElement('li');
  const before=a>e.atMs?'（从原音内部开始）':'';
  const d=e.gainDrop;
  const gain=d&&a>=d.toMs?d.gain:e.gain;
  li.textContent=widthMs(a)+' 至 '+widthMs(z)+'：音高号 '+e.midi+'，'+(d&&a<d.toMs&&z>d.fromMs?'该可见区间含电平改变，变化后 '+d.gain:'数字电平 '+gain)+'。'+before;
  Object.assign(li.dataset,{fromMs:a,toMs:z,midi:e.midi});
  list.append(li);
 }
 if(!list.children.length){const li=document.createElement('li');li.textContent='此证件可见范围内无排程事件。';list.append(li);}
 box.append(head,list);
}
function present(runAtStart){
 if(track!==runAtStart)return;
 const t=runAtStart.clock();
 if(document.hidden||!Number.isFinite(t)){cancelAudio();label('audio-status','核验中断；未留下本次记录。');return;}
 const c=runAtStart.plan.record,d=c.toMs-c.fromMs;
 if(t>=d){
  const complete=runAtStart.covered.every(Boolean);
  if(complete&&runAtStart.version===getCase()&&accept({type:'observe',station:'media',id:c.id,mode:runAtStart.mode})){dataSet();gradeReport();}
  cancelAudio();label('audio-status',complete?'该证件已完成本次核验。':'未完整越过本证件范围；本次未记。');return;
 }
 if(t>=0){
  const n=Math.min(runAtStart.covered.length-1,Math.floor(t/Math.max(1,d/runAtStart.covered.length)));
  runAtStart.covered[n]=true;runAtStart.sourceTime=c.fromMs+t;
  label('playhead','来源时钟 '+widthMs(Math.floor(runAtStart.sourceTime/20)*20)+'。');
 }
 paint();frame=requestAnimationFrame(()=>present(runAtStart));
}
async function observe(){
 if(station!=='media'||journey||track||(run.version===1?run.initial:run.revision))return;
 const id=readValue('record'),plan=auditionPlan(run,id);
 if(!plan)return;
 cancelAudio(false);const token=epoch;
 const c=plan.record,d=c.toMs-c.fromMs,mode=$('visual-only').checked?'timeline':'audio';
 const observeRun=track={mode,plan,id,version:getCase(),covered:new Array(Math.max(3,Math.ceil(d/80))).fill(false),sourceTime:null};
 draw();label('audio-status',mode==='timeline'?'只按证件范围呈现时间，不播放。':'正在准备原样本的切片。');
 try{
  if(mode==='timeline'){const start=performance.now();observeRun.clock=()=>performance.now()-start;}
  else{const ready=await audio.start(plan.sourcePlan,c.fromMs,c.toMs);
   if(observeRun!==track||epoch!==token)return;if(!ready)throw Error('audio unavailable');observeRun.clock=ready.elapsedMs;}
  present(observeRun);
 }catch{if(track===observeRun){cancelAudio();label('audio-status','声音不可用；可以重试或选择仅看时间。');}}
}
function alreadyRead(id){return typeof id==='string'&&run?.read.includes(id);}
function optionsFor(stage){return study.records.filter(r=>r.version<=stage);}
function dataSet(clear=false){
 const v=getCase(),keep=clear?()=>'' : id=>readValue(id)??'';
 opts('source',study.sources,keep('source'));opts('record',optionsFor(v),keep('record'));
 const windowOpts=study.windows;
 for(const [k,items] of Object.entries({
  'cite-source':study.sources.filter(s=>alreadyRead(s.id)),left:optionsFor(v).filter(r=>Object.hasOwn(run.observed,r.id)),right:optionsFor(v).filter(r=>Object.hasOwn(run.observed,r.id)),claim:study.claims,witness:windowOpts,
  decision:study.decisions??[
   {id:'unknown',label:'范围尚不可知'},{id:'support-scoped',label:'只支持已核验的局部'},{id:'refute',label:'拒绝较宽的主张'}],
  reason:study.reasons,keep:study.keeps
 }))opts(k,items,keep(k));
}
function receiptLines(container,receipt){
 const e=$(container);
 if(!e)return;
 e.replaceChildren();
 if(!receipt){delete e.dataset.version;delete e.dataset.decision;e.textContent='未签发。';return;}
 e.dataset.version=String(receipt.version);e.dataset.decision=receipt.draft.decision;
 const title=document.createElement('p');title.textContent=receipt.version===1?'V1 封套（将作为旧封套原样保留）':'V2 修订封套（当前）';
 const summary=document.createElement('p');summary.textContent='证件：'+receipt.witness.map(v=>v.label+'（'+v.root+'）').join('、')+'。判断：'+choiceLabel('decision',receipt.draft.decision)+'；范围：'+choiceLabel('claim',receipt.draft.claim)+'。';
 const tail=document.createElement('p');tail.textContent=receipt.version===1?'该结论只针对初次送交的材料。':'保留项：'+choiceLabel('keep',receipt.draft.keep)+'。';
 e.append(title,summary,tail);
}
function choiceLabel(id,v){
 if(v===null||v===undefined)return '未写';
 return [...($(id)?.options??[])].find(o=>o.value===v)?.textContent??v;
}
function gradeReport(){
 const e=$('result');if(!e)return;
 e.replaceChildren();const score=run.checked;
 e.hidden=!score;
 if(!score){delete e.dataset.passed;return;}
 e.dataset.passed=String(score.passed);
 const h=document.createElement('h3');h.tabIndex=-1;
 h.textContent=score.passed?'证据与所写判断相符，可主动签发。':'证据链仍需修订，尚未签发。';
 const list=document.createElement('ul');
 for(const [k,name] of [['source','原文身份'],['roots','不同线索核对'],['coverage','证件覆盖'],['claim','主张范围'],['witness','核查时间窗'],['decision','判断'],['reason','理由'],['keep','保留项']]){
  const li=document.createElement('li');li.textContent=name+'：'+(score[k]?'相符':'需复查');list.append(li);
 }
 e.append(h,list);
}
function draw(){
 if(!run)return;
 for(const where of ARCHIVE_STATIONS)$(where+'-panel').hidden=Boolean(journey)||station!==where;
 $('station').value=destination;
 transportButton();
 const finished=Boolean(run.version===1?run.initial:run.revision);
 const activeRecord=manifest(readValue('record')),opened=activeRecord&&alreadyRead(activeRecord.id);
 const reading=study.sources.find(s=>s.id===readValue('source'));
 label('source-detail',reading&&alreadyRead(reading.id)?[reading.label,reading.description??study.citation?.title??''].filter(Boolean).join('。'):'所选原文尚未打开。');
 label('record-detail',opened?activeRecord.label+'：来源时钟 '+widthMs(activeRecord.fromMs)+' 至 '+widthMs(activeRecord.toMs)+'；根 '+activeRecord.root+(activeRecord.parent?'；上游 '+activeRecord.parent:'')+'。':'所选证件尚未打开。');
 $('read-source').disabled=finished||!reading||alreadyRead(reading.id);
 $('read-record').disabled=finished||!activeRecord||opened;
 $('observe').disabled=finished||!opened||Boolean(track);
 $('stop').disabled=!track;
 $('expand').disabled=run.version!==1||!run.initial||Boolean(track);
 $('check').disabled=Boolean(journey)||Boolean(run.version===1?run.initial:run.revision)||!grade(run)?.complete;
 $('file').disabled=!(run.checked?.passed)||Boolean(run.version===1?run.initial:run.revision);
 $('write').disabled=Boolean(run.version===1?run.initial:run.revision);
 const keepField=$('keep-field');if(keepField)keepField.hidden=run.version===1;
 label('version','当前证件批次：V'+run.version+'。');
 label('brief',study.title+'。'+study.brief+' '+(caseId==='guide'?'左栏放参照 G-B，右栏放待核的 G-A。':'左栏放参照 T-A，右栏放待核的 T-C。')+' 两栏都须核对各自的证件和覆盖范围。');
 label('proof',Object.keys(run.observed).length
  ?'当前记过的证件：'+Object.entries(run.observed).map(([id,mode])=>id+'（'+((typeof mode==='string'?mode:mode.mode)==='audio'?'试听':'时间图')+'）').join('、')+'。'
  :'尚无本案核验记录。');
 label('draft',Object.entries(fields).map(([key,id])=>choiceLabel(id,run.draft[key])).join(' · '));
 receiptLines('initial',run.initial);receiptLines('revision',run.revision);
 renderEvidence();paint();
}
function pick(id){
 const next=createRun(id);
 if(!next)return;
 cancelAudio(false);cancelAnimationFrame(walkFrame);
 caseId=id;study=getStudy(id);run=next;station=destination='source';journey=motion=null;
 for(const b of cases)b.setAttribute('aria-pressed',String(b.dataset.ardCase===id));
 opts('station',ARCHIVE_STATIONS.map(id=>({id,label:caption[id]})),'source');dataSet(true);label('arrival','已到：'+caption.source+'。');label('status',study.brief);
 label('audio-status','还没有呈现证件。');label('playhead','来源时钟待命。');
 gradeReport();draw();
}
function redrawOn(id,fn){$(id)?.addEventListener('change',fn);}
redrawOn('station',()=>{if(journey)return;const p=readValue('station');if(ARCHIVE_STATIONS.includes(p))destination=p;draw();});
for(const id of ['source','cite-source','left','right','claim','witness','decision','reason','keep','camera'])redrawOn(id,draw);
redrawOn('record',()=>{if(track&&track.id!==readValue('record')){cancelAudio(false);label('audio-status','切换证件；未完成的核验不记。');}draw();});
redrawOn('visual-only',()=>{if(track){cancelAudio(false);label('audio-status','呈现方式改变；未完成的核验不记。');}draw();});
$('go').addEventListener('click',travel);
$('read-source').addEventListener('click',()=>{if(station==='source'&&!journey&&accept({type:'read',station,id:readValue('source')})){dataSet();draw();}});
$('read-record').addEventListener('click',()=>{if(station==='media'&&!journey&&accept({type:'read',station,id:readValue('record')}))draw();});
$('observe').addEventListener('click',()=>void observe());
$('stop').addEventListener('click',()=>{cancelAudio();label('audio-status','已停止，未完成的核验不记。');});
$('expand').addEventListener('click',()=>{
 if(station!=='media'||journey||!accept({type:'expand',station}))return;
 cancelAudio(false);dataSet(true);gradeReport();draw();
 label('status','V2 已送达；请重新核验并提交修订，V1 封套不会改写。');
});
$('write').addEventListener('click',()=>{
 if(station!=='review'||journey||$('write').disabled)return;
 let next=run;
 for(const [field,id] of Object.entries(fields)){
  next=update(next,{type:'write',station,field,value:field==='keep'&&getCase()===1?null:readValue(id)});
  if(!next)return;
 }
 if(next!==run){run=next;gradeReport();draw();label('status','已写入草稿；未核对、未签发。');}
});
$('check').addEventListener('click',()=>{
 if(station!=='review'||journey||!accept({type:'check',station}))return;
 gradeReport();draw();$('result').querySelector('h3')?.focus({preventScroll:true});
});
$('file').addEventListener('click',()=>{
 if(station!=='review'||journey||!accept({type:'file',station}))return;
 draw();label('status',run.version===1?'V1 已签发。返回核验架可申请补齐。':'修订封套已签发。保留的 V1 不会改变。');
});
$('reset').addEventListener('click',()=>pick(caseId));
for(const b of cases)b.addEventListener('click',()=>{if(b.dataset.ardCase!==caseId)pick(b.dataset.ardCase);});
canvas.addEventListener('click',e=>{const b=canvas.getBoundingClientRect();if(projection)viaScene(hitArchiveRevisionDispatch(projection,e.clientX-b.left,e.clientY-b.top));});
function prefs(){
 const focused=document.activeElement===canvas,has=Boolean(context&&!forced.matches);
 canvas.hidden=!has;canvas.tabIndex=has?0:-1;canvas.setAttribute('aria-hidden',String(!has));
 $('fallback').hidden=has;if($('stage-keys'))$('stage-keys').hidden=!has;
 const shell=$('stage-shell');if(shell){shell.dataset.renderer=has?'canvas':'native';shell.dataset.ready='true';shell.setAttribute('aria-busy','false');}
 label('visual-status',has?'空间工作台已就绪。':'原生工作台已就绪；可读同一证件范围。');
 if(focused&&!has)$('stage-title')?.focus({preventScroll:true});paint();
}
function leave(){
 if(track){cancelAudio();label('audio-status','离开时已停止；未完成本次核验。');}
 if(journey){cancelAnimationFrame(walkFrame);destination=station;journey=motion=null;label('arrival','仍在：'+caption[station]+'。');draw();}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();});window.addEventListener('pagehide',leave);
forced.addEventListener('change',prefs);reduced.addEventListener('change',()=>{if(journey&&reduced.matches){cancelAnimationFrame(walkFrame);arriving();}else paint();});
if(context&&typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas);
prefs();pick('guide');
