import {getStudy,emptyDraft,update,trace,grade} from './provenance-independence-model.js';
import {drawProvenanceArchive,hitProvenanceArchive} from './provenance-independence-archive-scene.js';

const q=id=>document.getElementById('pia-'+id);
const c=q('canvas'),stageShell=q('stage-shell'), reduced=matchMedia('(prefers-reduced-motion: reduce)'), forced=matchMedia('(forced-colors: active)');
const studies=[...document.querySelectorAll('[data-pia-study]')], views=[...document.querySelectorAll('[data-pia-view]')];
const stations={sources:'原件库',trace:'谱系台',judgment:'论证席'};
const paths={sources:['trace','judgment'],trace:['sources'],judgment:['sources']};
const roles={supportA:'支持证据甲',supportB:'支持证据乙',objection:'异议证据',gap:'缺项证据'};
const keys=(object)=>Object.keys(object);
const t=(id,v)=>{if(q(id).textContent!==v)q(id).textContent=v;};
const p=(value,tag='p')=>Object.assign(document.createElement(tag),{textContent:value});
let study,draft,station,destination,selected,link,slot,finding,opened,visible,viewpoint,projection,sceneCursor;
const item=id=>study.records.find(r=>r.id===id);
const caption=id=>item(id)?String(study.records.findIndex(r=>r.id===id)+1).padStart(2,'0')+' · '+item(id).title:'未选择';
const linkLabel=v=>v==='firsthand'?'本件是一手记录':v==='unresolved'?'上游不明':v?caption(v):'未填写';
const ordered=()=>study.records;
const op=(id,label)=>new Option(label,id);
const fill=(id,options,placeholder,value)=>{
 const n=q(id);
 const desired=[op('',placeholder),...options.map(([key,label])=>op(key,label))];
 if(n.options.length!==desired.length||desired.some((o,i)=>o.value!==n.options[i]?.value||o.text!==n.options[i]?.text))n.replaceChildren(...desired);
 n.value=options.some(([key])=>key===value)?value:'';
 return n.value;
};
let painting=false;
function paint(){
 if(painting||!study)return;
 painting=true;
 try{
  const had=document.activeElement===c;
  projection=null;
  if(!forced.matches){
   c.hidden=false;
   try{projection=drawProvenanceArchive(c,study,{station,destination,record:selected,draft,trace:selected&&opened.has(selected)?trace(study.id,draft,selected):null,viewpoint,recordOrder:ordered().map(r=>r.id),opened:[...opened],focus:had?sceneCursor:null,reducedMotion:reduced.matches});}catch{projection=null;}
   if(projection?.available&&Array.isArray(projection.targets)){q('fallback').hidden=true;q('stage-keys').hidden=false;
    if(stageShell.dataset.ready==='true')stageShell.dataset.renderer='canvas';return;}
  }
  if(had)q('station').focus({preventScroll:true});
  c.hidden=true;q('fallback').hidden=false;q('stage-keys').hidden=true;
  if(stageShell.dataset.ready==='true')stageShell.dataset.renderer='native';
 }finally{painting=false;}
}
function describe(){
 const record=item(selected), available=record&&visible===selected&&opened.has(selected);
 q('evidence').replaceChildren(...(available?[p(record.title+'｜'+record.publisher,'strong'),p(record.excerpt),p(record.clue)]:[p('在原件库选中档案并按查阅；选择本身不显示凭据。')]));
 const result=record&&opened.has(selected)?trace(study.id,draft,selected):null;
 const path=Array.isArray(result?.path)?result.path.map(id=>item(id)?.title??'未选择').join(' → '):'';
 const ends={firsthand:'你标记为亲历',unresolved:'你标记为上游不明',incomplete:'仍有未填写的连线'};
 t('trace',path?'当前草稿：'+path+'。'+(ends[result.state]??'')+'。这是你的追溯，不是标准答案。':'还没有可展示的草稿谱系。');
 const rows=ordered().map(r=>p(r.title+'：'+linkLabel(draft.links[r.id]),'li'));
 for(const type of keys(roles))rows.push(p(roles[type]+'：'+caption(draft[type]),'li'));
 if(draft.finding)rows.push(p('结论：'+(study.findings.find(f=>f.id===draft.finding)?.label??'未填写'),'li'));
 q('draft').dataset.readCount=String(opened.size);
 q('draft').dataset.linkCount=String(Object.values(draft.links).filter(v=>v!==null).length);
 const list=p('','ul');list.append(...rows);q('draft').replaceChildren(list);
}
function refresh(){
 const read=ordered().filter(r=>opened.has(r.id));
 for(const id of keys(stations))q(id+'-panel').hidden=id!==station;
 fill('station',paths[station].map(id=>[id,stations[id]]),'选择目的地，再确认移动',destination);
 selected=fill('record',(station==='sources'?ordered():read).map(r=>[r.id,caption(r.id)]),station==='sources'?'选择原件':'选择已查阅的档案',selected);
 link=fill('link',station==='trace'&&selected?[['firsthand','本件是一手记录'],['unresolved','上游不明'],...read.filter(r=>r.id!==selected).map(r=>[r.id,'取自 '+r.title])]:[],'选择一手、档案或上游不明',link);
 slot=fill('cluster',station==='judgment'?Object.entries(roles):[],'选择论证栏',slot);
 finding=fill('ruling',station==='judgment'?study.findings.map(x=>[x.id,x.label]):[],'选择限于本案的结论',finding);
 q('go').disabled=!destination;
 q('read').disabled=station!=='sources'||!selected;
 q('write-link').disabled=station!=='trace'||!selected||!link||draft.links[selected]===link;
 q('clear-link').disabled=station!=='trace'||!selected||draft.links[selected]===null;
 q('post').disabled=station!=='judgment'||!selected||!slot||draft[slot]===selected;
 q('clear').disabled=station!=='judgment'||!slot||!draft[slot];
 q('write-ruling').disabled=station!=='judgment'||!finding||draft.finding===finding;
 q('check').disabled=station!=='judgment';
 t('arrival','当前位置：'+stations[station]);
 t('scene-status','已查阅 '+read.length+' / '+study.records.length+' 件；连线与论证必须明确写入。');
 describe();paint();
}
function clearResult(){const n=q('result');n.hidden=true;n.replaceChildren();delete n.dataset.pass;}
function set(action,line){
 const next=update(study.id,draft,action);
 if(!next){t('status','没有写入：请检查循环引用、重复旁证或无法读取的档案。');return;}
 if(next!==draft){draft=next;clearResult();refresh();}
 t('status',line);
}
function load(id){
 const s=getStudy(id);if(!s)return;
 study=s;draft=emptyDraft(id);station='sources';destination=selected=link=slot=finding=visible='';opened=new Set();viewpoint='aisle';sceneCursor=null;
 for(const b of views)b.setAttribute('aria-pressed',String(b.dataset.piaView===viewpoint));
 for(const b of studies)b.setAttribute('aria-pressed',String(b.dataset.piaStudy===id));
 t('brief',study.title+'｜原创虚构案例。要核对的主张：'+study.claim);
 clearResult();refresh();t('status','先从原件库查阅档案。');
}
function selectTarget(kind,value){
 if(kind==='station'&&paths[station].includes(value)){
  destination=value;sceneCursor={kind,value};refresh();t('status','已选目的地：'+stations[value]+'。确认后才移动。');
 }
 if(kind==='record'&&item(value)&&(station==='sources'||opened.has(value))){
  selected=value;sceneCursor={kind,value};visible=link='';refresh();t('status','已选档案：'+caption(value)+'，未因此写入。');
 }
}
q('station').addEventListener('change',()=>{destination=q('station').value;refresh();});
q('record').addEventListener('change',()=>{const value=q('record').value;if(value)selectTarget('record',value);else{selected=visible=link='';refresh();}});
for(const [id,setValue] of [['link',v=>{link=v;}],['cluster',v=>{slot=v;}],['ruling',v=>{finding=v;}]])q(id).addEventListener('change',()=>{setValue(q(id).value);refresh();});
q('go').addEventListener('click',()=>{
 if(!paths[station].includes(destination))return;
 station=destination;destination=link=slot=finding=visible='';sceneCursor=null;
 refresh();q('arrival').focus();t('status','已抵达'+stations[station]+'。');
});
q('read').addEventListener('click',()=>{
 if(station!=='sources'||!item(selected))return;
 opened.add(selected);visible=selected;refresh();t('status','已查阅 '+caption(selected)+'。这是凭据原文，尚未写入谱系。');
});
q('write-link').addEventListener('click',()=>{if(station==='trace'&&opened.has(selected)&&link)set({type:'link',record:selected,value:link},'已写入草稿谱系。');});
q('clear-link').addEventListener('click',()=>{if(station==='trace'&&opened.has(selected))set({type:'link',record:selected,value:null},'已清除所选材料的草稿连线。');});
q('post').addEventListener('click',()=>{if(station==='judgment'&&opened.has(selected)&&roles[slot])set({type:slot,value:selected},'已将档案放入论证栏。');});
q('clear').addEventListener('click',()=>{if(station==='judgment'&&roles[slot])set({type:slot,value:null},'已清除选中论证栏。');});
q('write-ruling').addEventListener('click',()=>{if(station==='judgment'&&finding)set({type:'finding',value:finding},'只写入本案结论，尚未核验。');});
q('reset').addEventListener('click',()=>load(study.id));
q('check').addEventListener('click',()=>{
 if(station!=='judgment')return;
 const r=grade(study.id,draft), result=q('result');
 if(!r)return;
 const flag=v=>typeof v==='object'?Boolean(v?.ok??v?.correct??v?.passed):Boolean(v);
 const rows=[
  r.passed?'通过：你提交了限于本案的证据判断。':'尚未通过：档案数量不是独立来源数量。',
  flag(r.linksCorrect)?'谱系：与凭据链相符。':'谱系：还有未写或需复核的上游。',
  flag(r.supports)?'旁证：两项可追至不同的一手来源。':'旁证：核对支持关系和两项的最初来源。',
  flag(r.objection)?'异议：已保留直接相反的证词。':'异议：应保留能直接反证的记录。',
  flag(r.gap)?'缺项：保留未能查证的上游。':'缺项：来历不明不得当作独立旁证。',
  flag(r.finding)?'结论：保留支持与争议，不外推。':'结论：避免把支持当作无争议的证明。',
  '本关只核对虚构文件和论证范围，不评定真实史实或研究能力。',
 ];
 const criteria=['links','supports','objection','gap','finding'], flags=[r.linksCorrect,r.supports,r.objection,r.gap,r.finding];
 result.replaceChildren(...rows.map((v,i)=>{const n=p(v);if(i>=1&&i<=5){n.dataset.criterion=criteria[i-1];n.dataset.ok=String(flag(flags[i-1]));}return n;}));result.hidden=false;result.dataset.pass=String(r.passed);result.focus();
});
c.addEventListener('click',event=>{
 if(!projection||!event.isTrusted||event.button!==0)return;
 const r=c.getBoundingClientRect(), hit=hitProvenanceArchive(projection,event.clientX-r.left-c.clientLeft,event.clientY-r.top-c.clientTop);
 if(hit)selectTarget(hit.kind,hit.value);
});
c.addEventListener('focus',paint);c.addEventListener('blur',paint);
c.addEventListener('keydown',event=>{
 if(event.altKey||event.ctrlKey||event.metaKey||!['ArrowRight','ArrowLeft'].includes(event.key))return;
 if(!projection?.targets.length)return;
 const list=projection.targets.filter(x=>x.kind==='station'||(x.kind==='record'&&(station==='sources'||opened.has(x.value))));
 if(!list.length)return;
 const current=list.findIndex(x=>x.kind===sceneCursor?.kind&&x.value===sceneCursor?.value), step=event.key==='ArrowRight'?1:-1;
 const target=list[current<0?(step>0?0:list.length-1):(current+step+list.length)%list.length];
 event.preventDefault();selectTarget(target.kind,target.value);
});
for(const b of views)b.addEventListener('click',()=>{viewpoint=b.dataset.piaView;for(const x of views)x.setAttribute('aria-pressed',String(x===b));paint();});
for(const b of studies)b.addEventListener('click',()=>{if(b.dataset.piaStudy!==study.id)load(b.dataset.piaStudy);});
forced.addEventListener?.('change',paint);reduced.addEventListener?.('change',paint);
if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(c.parentElement);
else window.addEventListener('resize',paint);
window.addEventListener('pageshow',e=>{if(e.persisted)load('guide');});
load('guide');
q('loading').hidden=true;
for(const b of views)b.disabled=false;
stageShell.dataset.renderer=c.hidden?'native':'canvas';
stageShell.dataset.ready='true';
q('visual-status').setAttribute('aria-busy','false');
