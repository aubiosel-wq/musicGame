import {getStudy,experiment,emptyDraft,update,draftTrace,grade} from './sax-octave-linkage-model.js';
import {drawSaxOctaveLinkage,hitSaxOctaveLinkage} from './sax-octave-linkage-scene.js';

const q=id=>document.getElementById('sol-'+id),canvas=q('canvas');
const cases=[...document.querySelectorAll('[data-sol-study]')],cams=[...document.querySelectorAll('[data-sol-view]')];
const forced=matchMedia('(forced-colors: active)');
const stations={rig:'观察台',predict:'预测席'};
const evidenceKeys=['keep','switch','close'];
const labelKeys={routes:'五步开孔状态',keep:'同一孔维持开放',switch:'拇指键按下时换孔',close:'释放拇指键后两孔关闭'};
const p=(tag,v)=>Object.assign(document.createElement(tag),{textContent:v});
const t=(id,v)=>{const n=q(id);if(n.textContent!==v)n.textContent=v;};
let study,draft,station,next,octaveDown,gDown,observation,history,stepId,output,witness,camera,focus,projection,painting=false;
const routeLabel=id=>study.routes.find(r=>r.id===id)?.label??'未写';
const validStep=id=>study.steps.some(s=>s.id===id);
const input=v=>v?'按下':'放开';
const stepLabel=id=>{const i=study.steps.findIndex(s=>s.id===id);return i<0?'未写':'第 '+(i+1)+' 步';};
const allowed=()=>station==='rig'?['predict']:['rig'];
function fill(id,options,placeholder,value){
 const select=q(id),desired=[new Option(placeholder,''),...options.map(([key,label])=>new Option(label,key))];
 if(select.options.length!==desired.length||desired.some((o,i)=>select.options[i]?.value!==o.value||select.options[i]?.text!==o.text))select.replaceChildren(...desired);
 select.value=value??'';
}
function drawDraft(){
 const n=q('draft');
 Object.assign(n.dataset,Object.fromEntries(study.steps.map(s=>[s.id,draft.routes[s.id]??''])),
  Object.fromEntries(evidenceKeys.map(id=>[id,draft[id]??''])));
 const row=study.steps.map(s=>stepLabel(s.id)+'：'+routeLabel(draft.routes[s.id])).join('；');
 n.replaceChildren(p('p',row),p('p',evidenceKeys.map(id=>labelKeys[id]+'：'+stepLabel(draft[id])).join('；')));
}
function traceTable(){
 const n=q('steps'),rows=p('ol',''),own=draftTrace(study.id,draft);
 for(const [i,s] of study.steps.entries()){
  const row=p('li','拇指键 '+input(s.octaveDown)+'；G 键 '+input(s.gDown)+'。'+
   (s.octaveDown?'参考写音 '+s.written+'。':'指法参照 '+s.written+'；此步不推定乐音。')+
   ' 你写的状态：'+routeLabel(draft.routes[s.id])+'。');
  const change=own?.[i]?.change;
  if(['open','close','switch','keep','idle'].includes(change))row.textContent+=({open:' 草稿从关闭变开启。',close:' 草稿从开启变关闭。',switch:' 草稿写的是换孔。',keep:' 草稿保留同一开孔。',idle:' 草稿两步都关闭。'})[change];
  rows.append(row);
 }
 n.replaceChildren(rows);
}
function readRig(){
 const n=q('witness');n.dataset.route=observation?.route??'';
 if(!observation){
  t('witness','尚未按观察键，两个孔的状态暂不显示。');
 }else{
  t('witness','这次机构模型：'+routeLabel(observation.route)+'。只描述这两个八度孔。');
 }
 const h=q('evidence');h.dataset.count=String(history.size);
 const list=p('ul','');
 for(const item of history.values())list.append(p('li','拇指键 '+input(item.octaveDown)+'，G 键 '+input(item.gDown)+'：'+routeLabel(item.route)+'。'));
 if(history.size)h.replaceChildren(list);else h.replaceChildren(p('p','本案还没有观察记录。'));
}
function publishSources(){
 const n=q('reference'),def=study.source;
 const links=[];
 for(const [url,label] of [[def.url,def.title],[def.logicUrl,'查看这套两孔联动逻辑的资料']]){
  if(typeof url!=='string'||!url.startsWith('https://'))continue;
  const a=p('a',label);Object.assign(a,{href:url,target:'_blank',rel:'noopener noreferrer'});
  const row=p('li','');row.append(a);links.push(row);
 }
 const list=p('ul','');list.append(...links);
 n.replaceChildren(p('p','本台是参考机构的示意，不展示所有指法，也不发声。'),list);
}
function enable(){
 q('go').disabled=!allowed().includes(next);
 q('observe').disabled=station!=='rig';
 q('write').disabled=station!=='predict'||!validStep(stepId)||!output||draft.routes[stepId]===output;
 q('write-witnesses').disabled=station!=='predict'||!evidenceKeys.every(x=>validStep(witness[x]))||evidenceKeys.every(x=>witness[x]===draft[x]);
 q('check').disabled=station!=='predict';
}
function ready(kind){
 const n=q('stage-shell'),v=q('visual-status');
 if(n){n.dataset.renderer=kind;n.dataset.ready='true';}
 if(v){v.hidden=true;v.setAttribute('aria-busy','false');}
}
function paint(){
 if(painting||!study)return;
 painting=true;
 try{
  const hasFocus=document.activeElement===canvas;projection=null;
  if(!forced.matches){
   canvas.hidden=false;
   try{projection=drawSaxOctaveLinkage(canvas,study,{station,destination:next,allowedStations:allowed(),
    octaveDown,gDown,observation:station==='rig'?observation:null,
    stepId,draftTrace:draft.routes,camera,focus:hasFocus?focus:null});}catch{}
   if(projection?.available&&Array.isArray(projection.targets)){
    canvas.tabIndex=0;canvas.removeAttribute('aria-hidden');q('fallback').hidden=true;q('stage-keys').hidden=false;ready('canvas');return;
   }
  }
  if(hasFocus)q('station').focus({preventScroll:true});
  canvas.hidden=true;canvas.tabIndex=-1;canvas.setAttribute('aria-hidden','true');
  q('fallback').hidden=false;q('stage-keys').hidden=true;ready('native');
 }finally{painting=false;}
}
function refresh(){
 for(const id of Object.keys(stations))q(id+'-panel').hidden=station!==id;
 if(!allowed().includes(next))next=null;
 fill('station',allowed().map(id=>[id,stations[id]]),'预选工作台，再确认到达',next);
 if(q('thumb').options.length<2)q('thumb').replaceChildren(new Option('放开','0'),new Option('按下','1'));
 if(q('g-key').options.length<2)q('g-key').replaceChildren(new Option('放开','0'),new Option('按下','1'));
 q('thumb').value=octaveDown?'1':'0';q('g-key').value=gDown?'1':'0';
 const order=study.steps.map(s=>[s.id,stepLabel(s.id)]);
 fill('row',order,'预选一步',stepId);
 fill('output',study.routes.map(r=>[r.id,r.label]),'预选预测结果',output);
 for(const id of evidenceKeys)fill(id,order,'预选对应步骤',witness[id]);
 t('arrival','当前位置：'+stations[station]);
 readRig();traceTable();drawDraft();enable();paint();
}
function clearResult(){
 const n=q('result');n.replaceChildren();n.hidden=true;delete n.dataset.pass;
}
function load(id){
 const s=getStudy(id);if(!s)return;
 study=s;draft=emptyDraft(id);station='rig';next=stepId=output=observation=focus=null;octaveDown=gDown=false;
 history=new Map();witness=Object.fromEntries(evidenceKeys.map(id=>[id,null]));camera='front';
 for(const b of cases)b.setAttribute('aria-pressed',String(b.dataset.solStudy===id));
 for(const b of cams)b.setAttribute('aria-pressed',String(b.dataset.solView===camera));
 const text=typeof s.brief==='string'?s.brief:'观察两个输入如何改变八度孔，再写下每一步的预测与证据。';
 t('brief',s.title+'。'+text);publishSources();clearResult();refresh();t('status','先预选机械输入，再明确观察连杆。');
}
function pickInput(id,value){
 if(station!=='rig'||!['thumb','g-key'].includes(id))return;
 if(id==='thumb'&&octaveDown===value||id==='g-key'&&gDown===value)return;
 if(id==='thumb')octaveDown=value;else gDown=value;
 observation=null;focus={kind:'input',value:id};refresh();t('status','已预选输入；连杆结果要等你按观察。');
}
function pickRow(id){
 if(station!=='predict'||!validStep(id))return;
 stepId=id;output=draft.routes[id];focus={kind:'row',value:id};refresh();t('status','已预选 '+stepLabel(id)+'，没有写入。');
}
function select(kind,value){
 if(kind==='station'&&allowed().includes(value)){
  next=value;focus={kind,value};q('station').value=value;enable();paint();t('status','目的地已预选；还没有移动。');
 }else if(kind==='input'&&station==='rig'){
  pickInput(value,value==='thumb'?!octaveDown:!gDown);
 }else if(kind==='row')pickRow(value);
}
q('station').addEventListener('change',()=>{const d=q('station').value;if(d)select('station',d);else{next=null;enable();paint();}});
q('go').addEventListener('click',()=>{
 if(!allowed().includes(next))return;
 station=next;next=focus=null;observation=null;refresh();q('arrival').focus();t('status','已到达 '+stations[station]+'。');
});
q('thumb').addEventListener('change',()=>pickInput('thumb',q('thumb').value==='1'));
q('g-key').addEventListener('change',()=>pickInput('g-key',q('g-key').value==='1'));
q('observe').addEventListener('click',()=>{
 if(station!=='rig')return;
 observation=experiment(octaveDown,gDown);
 if(!observation)return;
 history.set(Number(octaveDown)+':'+Number(gDown),observation);
 refresh();t('status','本次实际连杆示意已显示；预测草稿未改。');
});
q('row').addEventListener('change',()=>{
 const v=q('row').value;if(v)pickRow(v);else{stepId=output=null;refresh();}
});
q('output').addEventListener('change',()=>{output=q('output').value||null;enable();});
q('write').addEventListener('click',()=>{
 if(station!=='predict'||!stepId||!output)return;
 const d=update(study.id,draft,{type:'route',step:stepId,value:output});
 if(!d||d===draft)return;
 draft=d;clearResult();refresh();t('status',stepLabel(stepId)+'预测已写入；没有揭示正确结果。');
});
for(const id of evidenceKeys)q(id).addEventListener('change',()=>{witness[id]=q(id).value||null;enable();});
q('write-witnesses').addEventListener('click',()=>{
 if(station!=='predict'||!evidenceKeys.every(id=>validStep(witness[id])))return;
 let proposed=draft;for(const id of evidenceKeys)proposed=proposed&&update(study.id,proposed,{type:id,value:witness[id]});
 if(!proposed||proposed===draft)return;
 draft=proposed;clearResult();refresh();t('status','三条证据的位置已写下。');
});
q('check').addEventListener('click',()=>{
 if(station!=='predict')return;
 const g=grade(study.id,draft),n=q('result');
 const title=g.passed?'通过这份机械预测。':g.complete?'请复核整段状态和三个证据位置。':'请先写下五步与三条证据。';
 const lines=[p('p',title)];
 for(const [id,label] of Object.entries(labelKeys)){
  const pass=id==='routes'?g.routeCorrect:g[id],li=p('p',label+'：'+(pass?'符合':'待复核'));
  Object.assign(li.dataset,{criterion:id,ok:String(Boolean(pass))});lines.push(li);
 }
 lines.push(p('p','结果只适用于此参考联动，不推断实物音色、音准或演奏。'));
 n.replaceChildren(...lines);n.hidden=false;n.dataset.pass=String(g.passed);n.focus();
});
q('reset').addEventListener('click',()=>load(study.id));
canvas.addEventListener('click',e=>{
 if(!projection||!e.isTrusted||e.button!==0)return;
 const r=canvas.getBoundingClientRect(),hit=hitSaxOctaveLinkage(projection,e.clientX-r.left-canvas.clientLeft,e.clientY-r.top-canvas.clientTop);
 if(hit)select(hit.kind,hit.value);
});
canvas.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||!['ArrowLeft','ArrowRight','Enter',' '].includes(e.key))return;
 const targets=projection?.targets??[];if(!targets.length)return;
 const index=targets.findIndex(x=>x.kind===focus?.kind&&x.value===focus?.value);
 if(e.key==='Enter'||e.key===' '){
  if(index<0||e.repeat)return;
  e.preventDefault();select(focus.kind,focus.value);return;
 }
 const d=e.key==='ArrowRight'?1:-1;
 const pick=targets[index<0?(d>0?0:targets.length-1):(index+targets.length+d)%targets.length];
 e.preventDefault();focus={kind:pick.kind,value:pick.value};paint();
});
canvas.addEventListener('focus',paint);canvas.addEventListener('blur',paint);
for(const n of cases)n.addEventListener('click',()=>{if(n.dataset.solStudy!==study.id)load(n.dataset.solStudy);});
for(const n of cams)n.addEventListener('click',()=>{camera=n.dataset.solView;for(const b of cams)b.setAttribute('aria-pressed',String(b===n));paint();});
forced.addEventListener?.('change',paint);
if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas.parentElement);
else window.addEventListener('resize',paint);
window.addEventListener('pageshow',e=>{if(e.persisted)load('guide');});
load('guide');
