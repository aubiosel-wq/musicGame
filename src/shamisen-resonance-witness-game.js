import {getStudy,emptyDraft,update,grade,auditionPlan,referencePlan} from './shamisen-witness-model.js';
import {createShamisenWitnessTransport} from './shamisen-witness-audio.js';
import {projectShamisenWitness,hitShamisenWitness,drawShamisenWitness} from './shamisen-resonance-witness-scene.js';
const q=id=>document.getElementById('srw-'+id);
const label=(items,id)=>items.find(x=>x.id===id)?.label??'未写';
const value=id=>q(id).value||null;
const text=(id,content)=>{const n=q(id);if(n.textContent!==content)n.textContent=content;};
const fresh=(tag,v)=>Object.assign(document.createElement(tag),{textContent:v});
const c=q('canvas'),force=matchMedia('(forced-colors: active)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const cases=[...document.querySelectorAll('[data-srw-study]')],views=[...document.querySelectorAll('[data-srw-view]')];
const handoff={'pitch':'pitch','early-card':'earlyCard','late-card':'lateCard','window':'witnessWindow'};
const assisted=new Set();
const sound=createShamisenWitnessTransport(()=>stop('声音中断；未完成的试听不计入回执。'));
let study,draft,ctx=null,projection=null,camera='bench',heard=new Set(),run=null,frame=0,epoch=0;
function lines(id,items){
 const n=q(id),tag=n.matches('ul,ol')?'li':'p';
 n.replaceChildren(...items.map(v=>fresh(tag,v)));
}
function fill(id,items){
 q(id).replaceChildren(new Option('请选择',''),...items.map(v=>new Option(v.label,v.id)));
}
function paint(){
 projection=null;
 const focused=document.activeElement===c;
 if(!force.matches){
  c.hidden=false;
  try{ctx??=c.getContext('2d');}catch{ctx=null;}
  if(ctx){
   const w=c.clientWidth,h=c.clientHeight,state={viewpoint:camera,selectedWindow:value('window'),draft};
   const p=projectShamisenWitness(w,h,study,state);
   if(p?.available){
    const scale=Math.min(devicePixelRatio||1,2),x=Math.round(w*scale),y=Math.round(h*scale);
    if(c.width!==x)c.width=x;if(c.height!==y)c.height=y;
    ctx.setTransform(x/w,0,0,y/h,0,0);projection=p;drawShamisenWitness(ctx,p,study,state);
    q('fallback').hidden=true;q('stage-keys').hidden=false;return;
   }
  }
 }
 c.hidden=true;q('fallback').hidden=false;q('stage-keys').hidden=true;
 if(focused)q('window').focus({preventScroll:true});
}
function stop(message=''){
 ++epoch;sound.stop();if(frame)cancelAnimationFrame(frame);
 frame=0;run=null;q('stop').disabled=true;
 text('clock','未播放。');if(message)text('status',message);
}
function clearVerdict(){
 const t=q('result');t.hidden=true;t.replaceChildren();delete t.dataset.pass;
}
function proof(){
 text('proof','本轮完整合听 '+heard.size+'/3。'+(assisted.has(study.id)?'本题曾主动查看文字证据，不计未经辅助的听辨。':'独听和参考音不算三张样本的完整合听。'));
}
function refresh(){
 lines('draft',[
  '写下的共同基音：'+label(study.pitches,draft.pitch),
  '额外成分主要在较早段：'+label(study.cards,draft.earlyCard),
  '后段仍有相关成分：'+label(study.cards,draft.lateCard),
  '支持所写后段判断的窗口：'+label(study.windows,draft.witnessWindow),
 ]);
 proof();paint();
}
function load(id){
 const s=getStudy(id);if(!s)return;
 stop();study=s;draft=emptyDraft(id);heard=new Set();camera='bench';clearVerdict();
 for(const button of cases)button.setAttribute('aria-pressed',String(button.dataset.srwStudy===id));
 for(const button of views)button.setAttribute('aria-pressed',String(button.dataset.srwView===camera));
 fill('card',study.cards);q('card').value=study.cards[0].id;
 fill('scope',study.scopes);q('scope').value='mix';
 for(const key of ['pitch','reference-pitch'])fill(key,study.pitches);
 for(const key of ['early-card','late-card'])fill(key,study.cards);
 fill('window',study.windows);
 const note=q('inspection');note.hidden=true;note.replaceChildren();q('inspect').setAttribute('aria-expanded','false');
 q('play-reference').disabled=true;
 text('brief',study.title+'。只比较这三段原创合成样本的基音、早段和后段。');
 refresh();text('status','先试听；选择任何观察窗都不会播放或写入。');
}
async function start(kind){
 if(document.hidden)return;
 const plan=kind==='reference'?referencePlan(study.id,value('reference-pitch')):auditionPlan(study.id,value('card'),value('scope'));
 if(!plan){text('status','先选择实际要听的样本或参考音。');return;}
 stop();const token=epoch;q('stop').disabled=false;text('clock','等候音源。');
 try{
  const current=await sound.start(plan);
  if(token!==epoch)return;
  if(!current||document.hidden){stop();return;}
  run=current;text('status',kind==='reference'?'正在播放独立参考音。':'正在播放所选匿名样本。');
  const tick=()=>{
   if(token!==epoch||run!==current)return;
   if(document.hidden){stop();return;}
   const ms=current.elapsedMs();
   if(ms===null){stop('声音中断，未计回执。');return;}
   if(ms>=current.durationMs){
    if(plan.scope==='mix'&&plan.card)heard.add(plan.card);
    stop('所选范围已完整播放。');proof();return;
   }
   text('clock',ms<0?'等候音源。':'播放中。');frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);
 }catch{if(token===epoch)stop('声音不可用；可使用文字证据辅助。');}
}
function inspect(){
 stop();assisted.add(study.id);
 const table=study.cards.map(card=>{
  const plan=auditionPlan(study.id,card.id,'mix'),early=plan.events.filter(e=>e.role==='strike'),late=plan.events.filter(e=>e.role==='tail');
  const fundamental=plan.events.find(e=>e.role==='core').hz;
  const base=study.pitches.find(p=>Math.abs(p.hz-fundamental)<.001);
  return card.label+'：基音 '+(base?.label??fundamental.toFixed(1)+' Hz')+'；开头附加成分峰值 '+early.map(e=>e.gain.toFixed(3)).join(' / ')+'；'+
    (late.length?'额外成分在 '+late.map(e=>e.atMs+'–'+e.endMs+' ms').join('、')+' 出现。':'没有加后段成分。');
 });
 lines('inspection',['文字辅助：以下是合成事件的摘要，不是实物测量，也不是听辨回执。',...table]);
 q('inspection').hidden=false;q('inspect').setAttribute('aria-expanded','true');q('inspection').focus();proof();
}
function write(){
 let change=draft;
 for(const [id,type] of Object.entries(handoff)){
  change=update(study.id,change,{type,value:value(id)});
  if(!change){text('status','有选项不属于当前练习。');return;}
 }
 if(change===draft){text('status','和已写的观察相同。');return;}
 stop();draft=change;clearVerdict();refresh();text('status','已明确写入这些观察，没有换题或播放。');
}
function check(){
 stop();clearVerdict();
 const out=q('result'),g=grade(study.id,draft),help=assisted.has(study.id);
 if(!help&&heard.size!==study.cards.length){
  lines('result',['独立核对前，先把三张样本各合听完整一次。','也可主动查看文字证据，再走有辅助的核对。']);
  out.hidden=false;out.focus();return;
 }
 lines('result',!g.complete?['先写下四项观察，再核对。']:[
  g.passed?'这份合成观察全部相符。':'还有观察与合成证据不符。',
  '共同基音：'+(g.pitch?'相符。':'需再核对参考音。'),
  '较早段成分：'+(g.earlyCard?'相符。':'需把更强起音与后段分开。'),
  '后段成分：'+(g.lateCard?'相符。':'需比较后段，不仅凭开头。'),
  '观察窗口：'+(g.witnessWindow?'把后段分离出来。':'注意不要只凭开头或整段响度。'),
  help?'本轮曾使用文字证据辅助。':'本轮有三次合听的软件回执，不等同于真实器乐听辨评定。',
 ]);
 if(g.complete)out.dataset.pass=String(g.passed);
 out.hidden=false;out.focus();
}
q('play').addEventListener('click',()=>start('sample'));
q('play-reference').addEventListener('click',()=>start('reference'));
q('stop').addEventListener('click',()=>stop('已停止；未完整的试听不产生回执。'));
q('inspect').addEventListener('click',inspect);q('check').addEventListener('click',check);
q('write').addEventListener('click',write);q('reset').addEventListener('click',()=>load(study.id));
for(const id of ['card','scope','reference-pitch'])q(id).addEventListener('change',()=>{
 stop('只改变待试听选项，未开始播放。');q('play-reference').disabled=!value('reference-pitch');
});
q('window').addEventListener('change',paint);
for(const button of cases)button.addEventListener('click',()=>{if(button.dataset.srwStudy!==study.id)load(button.dataset.srwStudy);});
for(const button of views)button.addEventListener('click',()=>{
 camera=button.dataset.srwView;for(const b of views)b.setAttribute('aria-pressed',String(b===button));paint();
});
function selectWindow(id){
 if(!study.windows.some(x=>x.id===id))return;
 q('window').value=id;paint();text('status','只预选时间窗，按「明确写入观察」后才记到草稿。');
}
c.addEventListener('click',event=>{
 if(!projection||!event.isTrusted||event.button!==0)return;
 const r=c.getBoundingClientRect(),hit=hitShamisenWitness(projection,event.clientX-r.left-c.clientLeft,event.clientY-r.top-c.clientTop);
 if(hit?.kind==='window')selectWindow(hit.value);
});
c.addEventListener('keydown',event=>{
 if(event.altKey||event.ctrlKey||event.metaKey||!['ArrowLeft','ArrowRight'].includes(event.key))return;
 event.preventDefault();const windows=study.windows.map(x=>x.id),i=windows.indexOf(value('window')),add=event.key==='ArrowLeft'?-1:1;
 selectWindow(windows[i<0?(add===1?0:windows.length-1):(i+add+windows.length)%windows.length]);
});
force.addEventListener?.('change',paint);reduced.addEventListener?.('change',paint);
if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(c.parentElement);
else window.addEventListener('resize',paint);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('切离页面后已停止。');});
window.addEventListener('pagehide',()=>stop());
window.addEventListener('pageshow',e=>{if(e.persisted)load('guide');});
load('guide');
