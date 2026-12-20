import {getStudy,emptyDraft,update,graphView,grade,auditionPlan} from './nested-voice-links-model.js';
import {projectNestedVoiceLinks,hitNestedVoiceLinks,drawNestedVoiceLinks,nestedVoiceLinksWindow} from './nested-voice-links-scene.js';
import {makeNestedVoiceTransport} from './nested-voice-links-audio.js';

const labels={parent:'外层跨度',upper:'上声短组',bass:'低音短组'};
const scopeLabels={all:'两条原声部',upper:'完整原上声',bass:'完整原低音'};
const branchLabels={first:'第一分支',second:'第二分支'};
const directions={rise:'上行',fall:'下行'};
const toneNames=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const noteName=m=>toneNames[m%12]+(Math.floor(m/12)-1);
const make=(kind,text)=>Object.assign(document.createElement(kind),{textContent:text});
const option=(v,text)=>Object.assign(make('option',text),{value:String(v??'')});
const norm=t=>String(t??'');
export function mountNestedVoiceLinks(root,{back}={}){
 const $=name=>root.querySelector('#nvl-'+name);
 const modes=[...root.querySelectorAll('[data-nvl-study]')],views=[...root.querySelectorAll('[data-nvl-view]')];
 const canvas=$('canvas'),audio=makeNestedVoiceTransport();
 const forced=matchMedia('(forced-colors: active)'),reduce=matchMedia('(prefers-reduced-motion: reduce)');
 let ctx=null,projection=null,shown=false,study,draft,lane='parent',index=0,look='overview',v=0,raf=0,active=null,drawPlay=null;
 let completed=new Set();
 const text=(key,value)=>{const node=$(key);if(node&&node.textContent!==value)node.textContent=value;};
 const status=value=>text('status',value);
 const row=()=>lane==='parent'?draft.parent:draft.links[lane];
 const find=id=>[...study.score.upper,...study.score.bass].find(e=>e.id===id);
 const rowText=id=>{
  const e=find(id);
  return e?e.id.toUpperCase()+' · '+(e.voice==='upper'?'上声':'低音')+' · '+noteName(e.midi)+' / MIDI '+e.midi+' · ['+e.atTick+', '+e.endTick+')':'未写';
 };
 function useFallback(){
  const own=document.activeElement===canvas;
  canvas.hidden=true;$('stage-keys').hidden=true;$('fallback').hidden=false;projection=null;
  if(own&&!document.hidden)$('lane').focus({preventScroll:true});
 }
 function paint(){
  if(!shown||root.hidden)return;
  const g=graphView(study.id,draft), window=nestedVoiceLinksWindow(study,{distance:look,graph:g});
  if(window)text('view-note','观看格段 ['+window.range.join(', ')+')'+(window.look==='overview'?' · 全段':window.cited?' · 根据已写引用':' · 还未写两端，暂看这一部分')+'。');
  if(forced.matches){useFallback();return;}
  canvas.hidden=false;
  try{ctx??=canvas.getContext('2d');}catch{ctx=null;}
  if(!ctx){useFallback();return;}
  const w=canvas.clientWidth,h=canvas.clientHeight;
  const display={lane,index,distance:look,graph:g,event:$('event').value||null,play:drawPlay,reducedMotion:reduce.matches};
  projection=projectNestedVoiceLinks(w,h,study,display);
  if(!projection||projection.available===false){useFallback();return;}
  $('stage-keys').hidden=false;$('fallback').hidden=true;
  const d=Math.min(globalThis.devicePixelRatio||1,2),x=Math.round(w*d),y=Math.round(h*d);
  if(canvas.width!==x)canvas.width=x;if(canvas.height!==y)canvas.height=y;
  ctx.setTransform(x/w,0,0,y/h,0,0);
  drawNestedVoiceLinks(ctx,projection,study,display);
 }
 function cancel(message=''){
  ++v;audio.stop();if(raf)cancelAnimationFrame(raf);raf=0;active=drawPlay=null;
  $('stop').disabled=true;text('clock','时间轴尚未开始。');if(message)status(message);paint();
 }
 function clearResult(){const box=$('result');box.hidden=true;box.replaceChildren();delete box.dataset.pass;}
 function syncFields(){
  $('lane').value=lane;$('index').value=String(index);$('event').value=norm(row().pins[index]);
  $('direction').value=norm(draft.parent.direction);
  $('branch').value=lane==='parent'?'':norm(row().branch);
 }
 function refresh(){
  $('write-pin').disabled=norm(row().pins[index])===$('event').value;
  $('write-direction').disabled=norm(draft.parent.direction)===$('direction').value;
  $('branch').disabled=lane==='parent';$('write-branch').disabled=lane==='parent'||norm(row().branch)===$('branch').value;
  $('check').disabled=![draft.parent,...Object.values(draft.links)].every(o=>o.pins.every(x=>x!==null))||
   draft.parent.direction===null||Object.values(draft.links).some(o=>o.branch===null);
  const rows=[['parent',draft.parent],...Object.entries(draft.links)];
  $('draft').replaceChildren(...rows.map(([k,r])=>make('p',labels[k]+'：'+(k==='parent'?(directions[r.direction]??'方向未写'):
   (branchLabels[r.branch]??'归属未写'))+'；'+r.pins.map(rowText).join('；')+'。')));
  text('proof','本案完整播放的原声部：'+([ ...completed ].map(k=>scopeLabels[k]).join('、')||'尚无')+
   '。更改分析不改变原谱。播放完成不等于真人已听辨。');
  for(const b of views)b.setAttribute('aria-pressed',String(b.dataset.nvlView===look));
  paint();
 }
 function load(id='guide'){
  cancel();study=getStudy(id);draft=emptyDraft(id);lane='parent';index=0;look='overview';completed=new Set();clearResult();
  const events=[...study.score.upper,...study.score.bass];
  $('event').replaceChildren(option(null,'未写'),...events.map(e=>option(e.id,rowText(e.id))));
  $('lane').replaceChildren(...['parent','upper','bass'].map(k=>option(k,labels[k])));
  $('index').replaceChildren(...[0,1,2].map(i=>option(i,['第一个引用','中间引用','最后一个引用'][i])));
  $('direction').replaceChildren(option(null,'未写'),...study.directions.map(k=>option(k,directions[k])));
  $('branch').replaceChildren(option(null,'未写'),...study.branches.map(k=>option(k,branchLabels[k])));
  $('source').replaceChildren(...study.anchors.map(x=>make('li',x.label+' · ['+x.startTick+', '+x.endTick+')')),
    ...events.map(e=>make('li',rowText(e.id))));
  for(const b of modes)b.setAttribute('aria-pressed',String(b.dataset.nvlStudy===id));
  text('brief',study.title+' · '+study.key+' · '+study.meter+' · 每小格 '+study.tickMs+' 毫秒。外层按本题调内级数 '+(study.id==='guide'?'五、三、一':'一、三、五')+' 连接；要找的是符合支撑的那次起音。');
  syncFields();status('先读原谱，在三处锚区引用上声，再把两条短组挂到各自跨度。');refresh();
 }
 function select(k,i=index){
  if(!['parent','upper','bass'].includes(k)||![0,1,2].includes(i))return;
  lane=k;index=i;syncFields();refresh();status('当前编辑：'+labels[k]+'，第 '+(i+1)+' 个引用位置。');
 }
 function write(kind){
  let next;
  if(kind==='pin')next=update(study.id,draft,lane==='parent'?
   {type:'parent',index,value:$('event').value||null}:{type:'pin',lane,index,value:$('event').value||null});
  else if(kind==='direction')next=update(study.id,draft,{type:'direction',value:$('direction').value||null});
  else if(kind==='branch'&&lane!=='parent')next=update(study.id,draft,{type:'branch',lane,value:$('branch').value||null});
  if(!next||next===draft)return;
  draft=next;clearResult();refresh();status('已写入实际引用或层级归属；原谱没有移位，也没有发声。');
 }
 function setLook(which){
  if(!['overview','first','second'].includes(which)||which===look)return;
  look=which;refresh();
  status(which==='overview'?'回到全段概览；原谱和分析不变。':'切换近看范围；不改变原谱、试听或分析。');
 }
 function check(){
  if($('check').disabled)return;
  const r=grade(study.id,draft),box=$('result');
  if(!r)return;
  const title=r.passed?'这份连线符合本题的局部分析条件':'核对来源、声音关系与层级归属';
  const lines=[
   ['外层：引用来自实际上声，时序与锚区正确',r.parent.voice&&r.parent.chronology&&r.parent.windows],
   ['外层：音型方向与固定低音支撑',r.parent.outline&&r.parent.direction&&r.parent.support],
   ['上声短组：来源、时序与经过关系',r.links.upper.voice&&r.links.upper.chronology&&r.links.upper.motion],
   ['上声短组：归入实际覆盖它的分支',r.links.upper.membership],
   ['低音短组：来源、时序与级进邻音关系',r.links.bass.voice&&r.links.bass.chronology&&r.links.bass.motion],
   ['低音短组：归入实际覆盖它的分支',r.links.bass.membership],
  ];
  box.replaceChildren(make('h3',title),...lines.map(([k,ok])=>make('p',k+'：'+(ok?'符合':'请复核')+'。')),
   make('p','有效的琶音或其他分析未必符合此题指定的关系。分析线不会把已分开的起音接成一个持续音。'));
  box.dataset.pass=String(r.passed);box.hidden=false;box.focus();
 }
 async function play(){
  if(!shown||root.hidden)return;
  const scope=$('scope').value,p=auditionPlan(study.id,draft,scope);
  if(!p)return;
  cancel();const key=v,quiet=$('visual-only').checked;
  $('stop').disabled=false;status(quiet?'静默看原谱时钟，不增加实际播放回执。':'等待实际合成声。');
  const tick=()=>{
   if(v!==key||!active)return;
   const ms=active.elapsed();
   if(ms===null){cancel('呈现中断，没有新的回执。');return;}
   if(quiet&&ms>=p.durationMs){cancel('静默原谱时钟已走完，不记试听。');return;}
   if(ms>=0&&ms<p.durationMs){
    const t=ms/study.tickMs;
    drawPlay={elapsedMs:reduce.matches?Math.floor(t)*study.tickMs:ms,scope,visual:quiet};
    text('clock',scopeLabels[scope]+' · 第 '+Math.floor(t)+' 格'+(quiet?' · 静默':''));
    paint();
   }
   raf=requestAnimationFrame(tick);
  };
  if(quiet){
   const start=performance.now();active={elapsed:()=>performance.now()-start};raf=requestAnimationFrame(tick);return;
  }
  try{
   const n=await audio.start(p,done=>{
    if(v!==key)return;
    if(done)completed.add(scope);
    cancel(done?'原声部完整呈现结束。':'本轮原声部没有完整呈现。');refresh();
   });
   if(v!==key)return;
   if(!n){cancel('没有开始实际音频。');return;}
   active=n;status('正在呈现'+scopeLabels[scope]+'。');raf=requestAnimationFrame(tick);
  }catch{if(v===key)cancel('本地声音不可用；仍可用原声部文字和静默时钟。');}
 }
 $('lane').addEventListener('change',()=>select($('lane').value,0));
 $('index').addEventListener('change',()=>select(lane,+$('index').value));
 for(const k of ['event','direction','branch'])$(k).addEventListener('change',refresh);
 for(const k of ['pin','direction','branch'])$('write-'+k).addEventListener('click',()=>write(k));
 for(const b of views)b.addEventListener('click',()=>setLook(b.dataset.nvlView));
 for(const b of modes)b.addEventListener('click',()=>{if(b.dataset.nvlStudy!==study.id)load(b.dataset.nvlStudy);});
 $('back').addEventListener('click',()=>back?.());$('check').addEventListener('click',check);
 $('reset').addEventListener('click',()=>load(study.id));
 $('play').addEventListener('click',()=>void play());
 $('stop').addEventListener('click',()=>cancel('已停止，不增加这轮播放回执。'));
 $('scope').addEventListener('change',()=>cancel('已切换到另一条实际原声部。'));
 $('visual-only').addEventListener('change',()=>cancel('已切换呈现方式。'));
 canvas.addEventListener('click',e=>{
  if(!e.isTrusted||e.button!==0||!projection)return;
  const r=canvas.getBoundingClientRect(),h=hitNestedVoiceLinks(projection,e.clientX-r.left-canvas.clientLeft,e.clientY-r.top-canvas.clientTop);
  if(h?.kind==='pin')select(h.lane,h.index);
  else if(h?.kind==='lane')select(h.value,h.index);
  else if(h?.kind==='view')setLook(h.value);
  else if(h?.kind==='event'&&find(h.value)){ $('event').value=h.value;refresh();status('只预选了 '+h.value.toUpperCase()+'，尚未写入。');}
 });
 canvas.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
  if(e.key==='Home'){e.preventDefault();setLook('overview');}
  else if(e.key==='ArrowLeft'){e.preventDefault();setLook('first');}
  else if(e.key==='ArrowRight'){e.preventDefault();setLook('second');}
 });
 root.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('stop').disabled){e.preventDefault();cancel('已停止。');}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&shown)cancel('离开可见页面，已停止。');});
 forced.addEventListener?.('change',paint);reduce.addEventListener?.('change',paint);
 if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas.parentElement);
 else window.addEventListener('resize',paint);
 load();
 return {
  show({visualOnly=false}={}){shown=true;root.hidden=false;if(visualOnly)$('visual-only').checked=true;refresh();$('transport').focus();},
  hide(){shown=false;cancel();root.hidden=true;},
  resetVisit(){load();$('scope').value='all';$('visual-only').checked=false;},
 };
}
