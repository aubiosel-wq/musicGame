import {FIELDS,JOBS,evaluateRights,handoffRecord} from './rights-archive-model.js';
import {mountArchive} from './rights-archive-scene.js';
const $=id=>document.getElementById('ra-'+id);
let index=0,job=JOBS[index],draft={},active=-1,first=null,record=null;
const control=new Map();
const scene=mountArchive($('canvas'),(type,target)=>{
  if(type==='source')choose(FIELDS[0].id,job.sources[target].id,0);
  const dock=type==='source'?0:target;
  active=dock;control.get(FIELDS[dock].id)?.focus({preventScroll:true});renderScene();
});
$('fallback').hidden=$('canvas').dataset.raRenderer!=='unavailable';
function renderScene(){
  scene.render({source:job.sources.findIndex(x=>x.id===draft.source),active,loaded:FIELDS.map(x=>Boolean(draft[x.id]))});
}
function choose(id,value,dock){
  if(draft[id]===value)return;
  draft[id]=value;active=dock;control.get(id).value=value;
  record=null;$('download').disabled=true;$('diagnosis').replaceChildren();
  $('verdict').textContent='草稿已修改，尚未审计。';$('verdict').removeAttribute('data-state');
  renderScene();
}
function start(){
  job=JOBS[index];draft={};active=-1;first=null;record=null;
  $('title').textContent=job.title;$('label').textContent=job.label;
  $('inputs').replaceChildren();$('sources').replaceChildren();$('diagnosis').replaceChildren();
  $('download').disabled=true;$('transfer').disabled=true;$('transfer').hidden=index===1;
  $('verdict').removeAttribute('data-state');$('verdict').textContent='可先查看来源，再填写四格。';
  control.clear();
  job.sources.forEach((src,i)=>{
    const item=document.createElement('li'),link=document.createElement('a'),desc=document.createElement('small');
    link.href=src.url;link.rel='noopener noreferrer';link.target='_blank';
    link.textContent=(i+1)+' · '+src.label;desc.textContent=src.scope;
    item.append(link,document.createElement('br'),desc);$('sources').append(item);
  });
  for(const [i,field] of FIELDS.entries()){
    const label=document.createElement('label'),caption=document.createElement('span'),select=document.createElement('select');
    caption.textContent=field.label;select.id='ra-input-'+field.id;
    const empty=new Option('未挂接','',true,true);select.append(empty);
    for(const option of field.options(job))select.append(new Option(option.label,option.id));
    select.addEventListener('change',()=>choose(field.id,select.value,i));
    select.addEventListener('focus',()=>{active=i;renderScene();});
    label.append(caption,select);$('inputs').append(label);control.set(field.id,select);
  }
  renderScene();
}
$('submit').addEventListener('click',()=>{
  const result=evaluateRights(job,draft),count=result.good.filter(Boolean).length;
  if(first===null)first=count;
  $('verdict').dataset.state=result.passed?'pass':'retry';
  $('verdict').textContent=(result.passed?'可交接':'仍有证据缺口')+' · 当前 '+count+'/4 · 首次 '+first+'/4';
  $('diagnosis').replaceChildren(...FIELDS.map((field,i)=>{
    const el=document.createElement('li');
    el.textContent=field.label+'：'+(result.good[i]?'已核对':'复查这一格。保留对象层级，不借用别的材料或概览来推断。');
    return el;
  }));
  record=handoffRecord(job,draft);$('download').disabled=!record;
  if(index===0)$('transfer').disabled=!record;
});
$('transfer').addEventListener('click',()=>{index=1;start();$('inputs').querySelector('select').focus();});
$('download').addEventListener('click',()=>{
  if(!record)return;
  const href=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)+'\n'],{type:'application/json'}));
  const link=document.createElement('a');link.href=href;link.download='recording-provenance-'+job.id+'.json';
  link.click();setTimeout(()=>URL.revokeObjectURL(href),3000);
});
start();
