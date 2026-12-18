import {CASES,ITEMS,PLACES,SOURCES,FIELDS,blankDispatch,routeCard,attachEvidence,checkDispatch} from './piping-provenance-model.js';
import {mountProvenance} from './piping-provenance-scene.js';
const get=id=>document.getElementById('pp-'+id);
const media=window.matchMedia('(prefers-reduced-motion: reduce)');
const form={venue:get('venue'),source:get('source'),field:get('field')};
let mode='guide',ticket=CASES[mode],plan=blankDispatch(ticket),selected=ticket.items[0],library='',visited=new Set(),result=null,first=null;
const label=(i)=>String.fromCharCode(65+i),box=id=>label(ticket.items.indexOf(id));
const option=(value,text)=>{const o=document.createElement('option');o.value=value;o.textContent=text;return o;};
function status(text,kind=''){const e=get('status');e.textContent=text;e.dataset.state=kind;}
function paint(){
 get('canvas').dataset.ppMotion=media.matches?'reduced':'static';
 scene.render({case:ticket,plan,selected});
 const c=plan[selected];get('stage-state').textContent='档案箱 '+box(selected)+' · '+(c.venue?PLACES[c.venue].short:'等待转运');
}
function selection(id){
 if(!ticket.items.includes(id))return;
 selected=id;drawForm();drawCrates();paint();
}
function route(id,venue){
 if(!ticket.items.includes(id)||!ticket.bays.includes(venue)&&venue!=='')return;
 const previous=plan;plan=routeCard(ticket,plan,id,venue);if(previous===plan)return;
 selected=id;result=null;
 status(venue?'已把档案箱 '+box(id)+' 运往 '+PLACES[venue].title+'。还要核对凭据。':'已撤回档案箱 '+box(id)+' 的转运。');
 drawForm();drawCrates();drawResult();paint();
}
const scene=mountProvenance(get('canvas'),selection,route);
if(!scene.available){get('canvas').hidden=true;get('fallback').hidden=false;}
function fillForm(){
 form.venue.replaceChildren(option('','请选择录制场合'));
 for(const k of ticket.bays)form.venue.append(option(k,PLACES[k].title));
 form.source.replaceChildren(option('','请选择一份资料'));
 for(const [i,k] of ticket.sources.entries())form.source.append(option(k,'资料 '+(i+1)+' · '+SOURCES[k].title));
 form.field.replaceChildren(option('','请选择准确的证据字段'));
 for(const k of ticket.fields)form.field.append(option(k,FIELDS[k]));
}
function drawForm(){
 const item=ITEMS[selected];get('editor-title').textContent='档案箱 '+box(selected)+' · '+item.display;
 get('credit').textContent=item.title+' / '+item.credit;
 const c=plan[selected];for(const k of Object.keys(form))form[k].value=c[k];
}
for(const [k,e]of Object.entries(form))e.addEventListener('change',()=>{
 if(k==='venue'){route(selected,e.value);return;}
 plan=attachEvidence(ticket,plan,selected,k,e.value);result=null;drawResult();
 status('为档案箱 '+box(selected)+' 更新了'+(k==='source'?'资料引用。':'证据字段。'));
});
function makeCrates(){
 const all=get('crates');all.replaceChildren();
 for(const [i,id] of ticket.items.entries()){
  const b=document.createElement('button');b.type='button';b.draggable=true;b.dataset.crate=id;
  const s=document.createElement('span');s.textContent='档案箱 '+label(i);b.append(s,ITEMS[id].display);
  b.addEventListener('click',()=>selection(id));
  b.addEventListener('dragstart',e=>{e.dataTransfer.setData('text/plain',id);e.dataTransfer.effectAllowed='move';});
  all.append(b);
 }
 drawCrates();
}
function drawCrates(){
 for(const b of get('crates').children){
  b.setAttribute('aria-pressed',String(b.dataset.crate===selected));
  b.setAttribute('aria-label','档案箱 '+box(b.dataset.crate)+'：'+ITEMS[b.dataset.crate].display+(plan[b.dataset.crate].venue?'，现位于 '+PLACES[plan[b.dataset.crate].venue].title:'，尚未转运'));
 }
}
function makeDossiers(){
 const all=get('plates');all.replaceChildren();
 for(const [i,k] of ticket.sources.entries()){
  const b=document.createElement('button');b.type='button';b.dataset.document=k;b.textContent='资料 '+(i+1);
  b.addEventListener('click',()=>{const fresh=!visited.has(k);library=k;visited.add(k);drawDossier();if(fresh&&result){result=null;drawResult();}});
  all.append(b);
 }
}
function drawDossier(){
 for(const [i,b] of [...get('plates').children].entries()){
  b.setAttribute('aria-pressed',String(b.dataset.document===library));
  b.setAttribute('aria-label','资料 '+(i+1)+'：'+SOURCES[b.dataset.document].title+(visited.has(b.dataset.document)?'，已查阅':''));
  b.textContent='资料 '+(i+1)+(visited.has(b.dataset.document)?' · 已阅':'');
 }
 const source=SOURCES[library],dossier=get('dossier');
 dossier.hidden=!source;get('intake').hidden=Boolean(source);
 get('intake').textContent='打开一张资料卡，找它的地点、创作日期与记录目的。外部链接可选；所需事实都在下列中文摘要中。';
 if(!source)return;
 const record=Object.values(ITEMS).find(c=>c.source===library);
 get('source-title').textContent=source.title;get('source-type').textContent=source.tag;get('source-notes').textContent=source.what;
 get('rights').textContent=record?record.rights:'背景资料不能证明这些录音的转用许可。';
 get('external').href=source.link;get('catalogue').hidden=!source.aux;
 if(source.aux)get('catalogue').href=source.aux;else get('catalogue').removeAttribute('href');
}
function drawResult(){
 const report=get('result'),list=get('issues');list.replaceChildren();report.dataset.state=result?.pass?'pass':result?'retry':'';
 if(!result){report.textContent='还未验收当前填写。'+(first?' 首次回执仍保留。':'');return;}
 report.textContent=(result.pass?'正确转运。':'部分依据还需复查。')+' 场合、来源和证据字段 '+result.score+'/6。'+
  (mode==='transfer'?(result===first?'这是首次回执。':'复盘不覆盖首答 '+first.score+'/6。'):'');
 for(const row of result.rows){
  const item=ITEMS[row.id],li=document.createElement('li');li.dataset.record=row.id;li.dataset.score=String(row.score);
  const gaps=[!row.venue&&'录制场合',!row.source&&'已查阅的具名来源',!row.field&&'证据字段'].filter(Boolean);
  if(row.score===3){li.textContent='档案箱 '+box(row.id)+'：'+item.actual+' · '+item.series;}
  else{
   li.textContent='档案箱 '+box(row.id)+'：需要复核'+gaps.join('、')+'。';
   if(mode==='guide')li.textContent+=' 引导参考：'+item.actual;
  }
  list.append(li);
 }
}
get('submit').addEventListener('click',()=>{
 if(ticket.items.some(id=>Object.keys(form).some(k=>!plan[id][k]))){
  status('请为两只档案箱填齐场合、来源和证据字段。','retry');return;
 }
 result=checkDispatch(ticket,plan,visited);if(mode==='transfer'&&!first)first=result;
 status(result.pass?'验收通过。这里证明的是具体录制出处，不是曲种的唯一用途。':'已生成回执。打开具名档案，再核对哪个字段指向实际表演。',result.pass?'pass':'retry');
 drawResult();
});
function load(preserveFirst=false){
 ticket=CASES[mode];plan=blankDispatch(ticket);selected=ticket.items[0];library='';visited=new Set();result=null;if(!preserveFirst)first=null;
 for(const k of ['guide','transfer'])get(k).setAttribute('aria-pressed',String(k===mode));
 get('case-code').textContent=ticket.code+' / ITMA';get('case-title').textContent=ticket.title;
 get('brief').textContent=mode==='guide'?'分别核对文献录制和剧场表演：日期、地点和目的都来自明确的档案。':'两份新材料。要区分诗乐现场、午间独奏与网页发布，场合必须回到实际录制时点。';
 status('选一只档案箱，先查阅资料，再安放与填写。');
 fillForm();makeCrates();makeDossiers();drawForm();drawDossier();drawResult();paint();
}
for(const k of ['guide','transfer'])get(k).addEventListener('click',()=>{if(mode!==k){mode=k;load();}});
get('reset').addEventListener('click',()=>load(true));
media.addEventListener?.('change',paint);
load();
