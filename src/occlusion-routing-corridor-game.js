import {getStudy,emptyDraft,update,pathEvidence,grade,auditionPlan} from './occlusion-routing-model.js';
import {scheduleOcclusion} from './occlusion-routing-corridor-audio.js';
import {drawOcclusionCorridor,hitOcclusionCorridor} from './occlusion-routing-corridor-scene.js';
const q=id=>document.getElementById('orc-'+id);
const c=q('canvas'), forced=matchMedia('(forced-colors: active)'), reduced=matchMedia('(prefers-reduced-motion: reduce)');
const studyButtons=[...document.querySelectorAll('[data-orc-study]')],viewButtons=[...document.querySelectorAll('[data-orc-view]')];
const paths={clear:'未碰墙',blocked:'穿过墙面',edge:'只碰墙边端点'};
const modes={scene:'场景模型',draft:'已写电平',dry:'干声基准',uniform:'整体变轻对照'};
const keys=Object.keys(paths);
const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
const state=(name,copy)=>{q('clock').dataset.state=name;t('clock',copy);};
const t=(id,v)=>{const n=q(id);if(n.textContent!==v)n.textContent=v;};
const option=(v,label)=>new Option(label,v);
const pct=x=>x===null?'未填':x+'%';
let study,draft,here,next,mode,frame,projection,ctx,handle=null,sequence=0,pending=false,heard;
const place=id=>study.stations.find(x=>x.id===id);
const fields=()=>({path:q('path').value||null,low:q('low').value===''?null:Number(q('low').value),high:q('high').value===''?null:Number(q('high').value)});
const availablePlan=()=>here?auditionPlan(study.id,draft,here,mode):null;
function setList(id,values,placeholder,value=''){
 const n=q(id),opts=[option('',placeholder),...values.map(([key,label])=>option(key,label))];
 n.replaceChildren(...opts);n.value=String(value??'');
}
function proof(){
 const known=[...heard].sort();
 q('proof').dataset.heard=known.join(',');
 t('proof',known.length?'完整试听过的场景听位：'+known.map(x=>place(x).label).join('、')+'。不计为答题正确。':'尚无完整的场景试听记录。');
}
function paint(){
 const withFocus=document.activeElement===c;
 projection=null;
 if(!forced.matches){
  c.hidden=false;
  try{projection=drawOcclusionCorridor(c,study,{view:frame,viewpoint:frame,station:here,destination:next,focus:withFocus&&next?{kind:'station',value:next}:null,reducedMotion:reduced.matches});}catch{}
  if(projection?.available&&Array.isArray(projection.targets)){q('fallback').hidden=true;q('stage-keys').hidden=false;return;}
 }
 c.hidden=true;q('fallback').hidden=false;q('stage-keys').hidden=true;
 if(withFocus)q('station').focus({preventScroll:true});
}
function readout(){
 const items=study.stations.map(s=>{
  const r=draft.rows[s.id], n=el('li',s.label+'：路线 '+(paths[r.path]??'未填')+'｜低频 '+pct(r.low)+'｜高频 '+pct(r.high));
  n.dataset.station=s.id;return n;
 });
 const list=el('ul','');list.append(...items);q('draft').replaceChildren(list);
 q('draft').dataset.committed=String(study.stations.filter(s=>Object.values(draft.rows[s.id]).every(v=>v!==null)).length);
}
function controls(){
 const f=fields(),current=here&&draft.rows[here];
 q('station').value=next;
 q('go').disabled=!next||next===here;
 for(const id of ['path','low','high','audio-mode'])q(id).disabled=!here;
 q('write').disabled=!here||Object.values(f).some(v=>v===null)||Object.entries(f).every(([k,v])=>current[k]===v);
 q('clear').disabled=!here||Object.values(current).every(v=>v===null);
 q('inspect').disabled=!here;
 q('compare-text').disabled=!availablePlan();
 q('audition').disabled=pending||Boolean(handle)||!availablePlan();
 q('stop').disabled=!(pending||handle);
}
function resetResult(){const n=q('result');n.hidden=true;n.replaceChildren();delete n.dataset.pass;}
function clearInspection(){for(const id of ['inspection','text-comparison']){q(id).hidden=true;q(id).replaceChildren();}}
function invalidate(copy='已停止。',phase='stopped'){
 const was=Boolean(handle||pending);++sequence;pending=false;
 const h=handle;handle=null;h?.stop();
 if(was)state(phase,copy);
 return was;
}
function rowFields(){
 const r=here&&draft.rows[here];
 for(const id of ['path','low','high'])q(id).value=r?.[id]==null?'':String(r[id]);
}
function load(id){
 const s=getStudy(id);if(!s)return;
 invalidate();study=s;draft=emptyDraft(id);here=next='';mode='scene';frame='eye';heard=new Set();
 setList('station',study.stations.map(s=>[s.id,s.label]),'选择听音位');
 setList('path',keys.map(k=>[k,paths[k]]),'选择路线判断');
 for(const name of ['low','high'])setList(name,study.percentOptions.map(x=>[x,x+'%']),'选择相对电平');
 q('audio-mode').value=mode;
 for(const b of studyButtons)b.setAttribute('aria-pressed',String(b.dataset.orcStudy===id));
 for(const b of viewButtons)b.setAttribute('aria-pressed',String(b.dataset.orcView===frame));
 t('arrival','尚未到站');
 t('brief',study.title+'｜A／B 与声源等距。'+(id==='guide'?'引导：直达或擦过端点时增益不变；穿过墙面时，低频保留 75%，高频保留 25%。':'迁移：墙的位置和两段测试音的频率都变了。用场景声音和干声比一比，再试录两段保留量。'));
 t('status','先选听音位，再明确到站。');
 state('idle','尚未播放。');clearInspection();resetResult();proof();readout();controls();paint();
}
function select(id){
 next=place(id)?id:'';controls();paint();
 t('status',next?'已预选 '+place(next).label+'。还未走动，也没有播放。':'没有预选听音位。');
}
q('station').addEventListener('change',()=>select(q('station').value));
q('go').addEventListener('click',()=>{
 if(!place(next)||next===here)return;
 const was=invalidate('已停止上一处的试听；新位置不会自动播放。');
 here=next;next='';rowFields();clearInspection();controls();paint();
 t('arrival','当前位置：'+place(here).label); q('arrival').focus();
 if(!was)state('idle','当前位置未开始试听。');
 t('status','已到达 '+place(here).label+'。');
});
for(const key of ['path','low','high'])q(key).addEventListener('change',controls);
q('audio-mode').addEventListener('change',()=>{
 const v=q('audio-mode').value;if(!Object.hasOwn(modes,v)){q('audio-mode').value=mode;return;}
 if(v!==mode){invalidate('已停止上一个对照。切换不开始播放。');mode=v;q('text-comparison').hidden=true;controls();}
});
q('audition').addEventListener('click',async()=>{
 if(pending||handle||!here)return;
 const plan=availablePlan();if(!plan)return;
 const token=++sequence,s=here,chosen=mode;
 const A=globalThis.AudioContext??globalThis.webkitAudioContext;
 if(!A){state('unavailable','当前浏览器无法试听；可用文字几何和声音数值辅助。');return;}
 pending=true;controls();state('pending','正在准备 '+modes[chosen]+'。');
 try{
  if(!ctx||ctx.state==='closed'){
   ctx=new A({latencyHint:'interactive'});
   const instance=ctx;
   instance.addEventListener?.('statechange',()=>{
    if(ctx===instance&&handle&&instance.state!=='running'){
     invalidate('播放被设备中断；本次不计完整试听。');controls();
    }
   });
  }
  if(ctx.state!=='running')await ctx.resume();
  if(token!==sequence)return;
  if(ctx.state!=='running')throw Error('音频未启动');
  pending=false;
  handle=scheduleOcclusion(ctx,plan,{onEnd:reason=>{
   if(token!==sequence||reason!=='ended')return;
   handle=null;
   if(chosen==='scene'&&here===s){heard.add(s);proof();}
   state('complete',place(s).label+' · '+modes[chosen]+'已完整播放。');
   controls();
  }});
  if(!handle)throw Error('音频计划无效');
  state('playing',place(s).label+' · 正在播放'+modes[chosen]+'。');controls();
 }catch{
  if(token!==sequence)return;
  invalidate();state('unavailable','未能播放。本次不记完整试听；可重试或查看文字几何。');controls();
 }
});
q('stop').addEventListener('click',()=>{invalidate('已停止；本次不计完整试听。');controls();});
function apply(all,line){
 if(!here)return;
 let d=draft;
 for(const [type,value] of Object.entries(all)){d=update(study.id,d,{type,station:here,value});if(!d){t('status','这份记录不完整，未写入。');return;}}
 if(d===draft)return;
 if(mode==='draft')invalidate('已停止已改动的草稿试听；不会自动重播。');
 draft=d;if(mode==='draft')q('text-comparison').hidden=true;resetResult();readout();controls();t('status',line);
}
q('write').addEventListener('click',()=>{const f=fields();if(!Object.values(f).some(v=>v===null))apply(f,'当前位置的路线与两个频段都已写入。');});
q('clear').addEventListener('click',()=>{apply({path:null,low:null,high:null},'已清除当前位置的记录。');rowFields();controls();});
q('inspect').addEventListener('click',()=>{
 if(!here)return;
 const r=pathEvidence(study.id,here),n=q('inspection');if(!r)return;
 const a=study.source,b=place(here),w=study.wall;
 const point=p=>'('+p.x+'，'+p.z+')';
 n.replaceChildren(el('p','文字几何（辅助）：声源 '+point(a)+'，'+place(here).label+' '+point(b)+'，墙端 '+point(w.a)+' 至 '+point(w.b)+'。'),
  el('p','直线路径：'+paths[r.path]+'。'+(r.intersection?'交点 '+point(r.intersection)+'。':'无交点。')+'距离平方 '+r.distanceSquared+'。不记试听，不填写答案。'));
 n.hidden=false;n.focus();
});
q('compare-text').addEventListener('click',()=>{
 const plan=availablePlan();if(!plan)return;
 const n=q('text-comparison'),percent=e=>Math.round(e.gain*1000)/10+'%';
 n.replaceChildren(el('p','文字声音模型（辅助） · '+modes[mode]+'：低频 '+percent(plan.events[0])+'，高频 '+percent(plan.events[1])+'。未播放、未写入。'));
 n.hidden=false;n.focus();
});
q('check').addEventListener('click',()=>{
 const r=grade(study.id,draft),n=q('result');if(!r)return;
 const label={path:'路线',low:'低频保留',high:'高频保留'};
 const rows=study.stations.map(s=>{
  const block=el('section','');block.dataset.station=s.id;block.append(el('h4',s.label));
  for(const k of ['path','low','high']){
   const ok=Boolean(r.rows[s.id][k]);const p=el('p',label[k]+'：'+(ok?'相符':'待复核'));
   p.dataset.criterion=k;p.dataset.ok=String(ok);block.append(p);
  }return block;
 });
 n.replaceChildren(el('p',r.passed?'通过：你区分了路线和两段增益。':r.complete?'还需复核：整体变轻不等于只多减高频。':'尚未给每个听位写入完整观察。'),...rows,
  el('p','核对结果只适用于这个几何规则和数字声音，不能预测真实房间。'));
 n.hidden=false;n.dataset.pass=String(r.passed);n.focus();
});
q('reset').addEventListener('click',()=>load(study.id));
c.addEventListener('click',event=>{
 if(!projection||!event.isTrusted||event.button!==0)return;
 const box=c.getBoundingClientRect();
 const hit=hitOcclusionCorridor(projection,event.clientX-box.left-c.clientLeft,event.clientY-box.top-c.clientTop);
 if(hit?.kind==='station')select(hit.value);
});
c.addEventListener('keydown',event=>{
 if(event.altKey||event.ctrlKey||event.metaKey||!['ArrowLeft','ArrowRight'].includes(event.key))return;
 const ids=projection?.targets?.filter(t=>t.kind==='station').map(t=>t.value)??[];
 if(!ids.length)return;
 const i=ids.indexOf(next),step=event.key==='ArrowRight'?1:-1;
 event.preventDefault();select(ids[i<0?(step>0?0:ids.length-1):(i+step+ids.length)%ids.length]);
});
c.addEventListener('focus',paint);c.addEventListener('blur',paint);
for(const b of studyButtons)b.addEventListener('click',()=>{if(b.dataset.orcStudy!==study.id)load(b.dataset.orcStudy);});
for(const b of viewButtons)b.addEventListener('click',()=>{frame=b.dataset.orcView;for(const x of viewButtons)x.setAttribute('aria-pressed',String(x===b));paint();});
for(const m of [forced,reduced])m.addEventListener?.('change',paint);
if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(c.parentElement);
else window.addEventListener('resize',paint);
const quit=()=>{if(invalidate('离开页面已停止。'))controls();};
document.addEventListener('visibilitychange',()=>{if(document.hidden)quit();});
window.addEventListener('pagehide',quit);
window.addEventListener('pageshow',e=>{if(e.persisted)load('guide');});
load('guide');
