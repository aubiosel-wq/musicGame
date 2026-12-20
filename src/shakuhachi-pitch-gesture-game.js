import {getStudy,emptyDraft,update,grade,poseAt,auditionPlan} from './shakuhachi-pitch-gesture-model.js';
import {makeShakuhachiPitchGestureTransport} from './shakuhachi-pitch-gesture-audio.js';
import {projectShakuhachiPitchGesture,hitShakuhachiPitchGesture,drawShakuhachiPitchGesture} from './shakuhachi-pitch-gesture-scene.js';

const K=['depart','reach','leave','home'];
const word={depart:'开始偏移',reach:'达到姿态',leave:'开始回归',home:'回到中性',
 meri:'メリ · 相对降低',kari:'カリ · 相对升高',continuous:'保持同一次起音',reattack:'在标明接缝重新起音',
 mix:'草稿与参照合听',tube:'仅草稿',reference:'仅低参照',neutral:'固定中性示例'};
const put=(tag,value)=>{const n=document.createElement(tag);n.textContent=value;return n;};
const option=(value,label)=>new Option(label,String(value??''));
export function mountShakuhachiPitchGesture(root,{back}={}){
 const $=id=>root.querySelector('#spg-'+id),text=(id,s)=>{$(id).textContent=s;};
 const options=[...root.querySelectorAll('[data-spg-study]')], cameras=[...root.querySelectorAll('[data-spg-view]')];
 const canvas=$('canvas'), forced=matchMedia('(forced-colors: active)'), reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const audio=makeShakuhachiPitchGestureTransport();
 let study,draft,point='depart',viewpoint='stage',shown=false,revision=0,raf=0;
 let ctx,projection,active=null,playView=null,receipts=new Set();
 function paint(){
  if(!shown||root.hidden)return;
  const heldFocus=!canvas.hidden&&document.activeElement===canvas;
  projection=null;
  if(!forced.matches){
   canvas.hidden=false;
   try{ctx??=canvas.getContext('2d');}catch{ctx=null;}
   if(ctx){
    const w=canvas.clientWidth,h=canvas.clientHeight,tick=draft.knots[point];
    const gestureRows=K.flatMap(key=>{
     const k=draft.knots[key];
     if(k===null)return [];
     return [{key,tick:k,...poseAt(study.id,draft,k*study.tickMs)}];
    });
    const view={viewpoint,selected:point,draft,gestureRows,
     pose:tick===null?null:poseAt(study.id,draft,tick*study.tickMs),play:playView,reducedMotion:reduce.matches};
    projection=projectShakuhachiPitchGesture(w,h,study,view);
    if(projection?.available){
     const d=Math.min(globalThis.devicePixelRatio||1,2),x=Math.round(w*d),y=Math.round(h*d);
     if(canvas.width!==x)canvas.width=x;
     if(canvas.height!==y)canvas.height=y;
     ctx.setTransform(x/w,0,0,y/h,0,0);
     drawShakuhachiPitchGesture(ctx,projection,study,view);
     $('fallback').hidden=true;$('stage-keys').hidden=false;return;
    }
   }
  }
  canvas.hidden=true;$('fallback').hidden=false;$('stage-keys').hidden=true;projection=null;
  if(heldFocus)$('position').focus({preventScroll:true});
 }
 function cancel(message){
  revision++;audio.stop();if(raf)cancelAnimationFrame(raf);raf=0;
  active=playView=null;$('stop').disabled=true;text('clock','时间轴尚未开始。');
  if(message)text('status',message);
  paint();
 }
 function clearResult(){
  const el=$('result');el.hidden=true;el.replaceChildren();delete el.dataset.pass;
 }
 const string=v=>String(v??'');
 function gate(){
  const written=draft.knots[point];
  $('write').disabled=$('tick').value===''||$('tick').value===string(written);
  $('clear').disabled=written===null;
  for(const key of ['gesture','breath'])$('write-'+key).disabled=$(key).value===string(draft[key]);
 }
 function sync(){
  $('position').value=point;$('tick').value=string(draft.knots[point]);
  for(const key of ['gesture','breath'])$(key).value=string(draft[key]);
  gate();
 }
 function refresh(){
  const lines=[K.map(k=>word[k]+'：'+(draft.knots[k]===null?'未写':'第 '+draft.knots[k]+' 格')).join('；'),
    '姿态：'+(word[draft.gesture]??'未写')+'；发声方式：'+(word[draft.breath]??'未写')+'。'];
  const box=$('draft');box.replaceChildren(...lines.map(s=>put(box.matches('ul,ol')?'li':'p',s)));
  text('position-note','当前定位：'+word[point]+'。选格与换镜头都不替你调整音高或登记答案。');
  text('proof','这个草稿／本谱例中实际完成的播放：'+([...receipts].map(k=>word[k]).join('、')||'尚无')+'。静默预演不产生播放回执。');
  for(const e of cameras)e.setAttribute('aria-pressed',String(e.dataset.spgView===viewpoint));
  paint();
 }
 function load(id){
  cancel();study=getStudy(id);draft=emptyDraft(id);point='depart';viewpoint='stage';receipts=new Set();clearResult();
  $('position').replaceChildren(...K.map(k=>option(k,word[k])));
  $('tick').replaceChildren(option(null,'未写'),...study.tickOptions.map(k=>option(k,'第 '+k+' 格')));
  $('gesture').replaceChildren(option(null,'未写'),...study.gestures.map(k=>option(k,word[k])));
  $('breath').replaceChildren(option(null,'未写'),...study.breaths.map(k=>option(k,word[k])));
  const {tone,window,fingering}=study;
  text('brief',study.title+' · '+fingering.glyph+' 的同一基本孔位，'+study.ticks+' 格，每格 '+study.tickMs+'ms。');
  const lines=[
   '管声从第 '+tone.atTick+' 格开始，到第 '+tone.endTick+' 格结束；起音所在的第一整格须保持中性，之后才开始偏移。',
   '从第 '+window.atTick+' 格起点保持到第 '+window.endTick+' 格起点，音高相对'+(window.goal==='lower'?'降低':'升高')+'；最迟在第 '+study.homeBy+' 格回到中性。',
   '要求管声贯穿同一次起音；若要比较重起，重起发生于第 '+study.seamTick+' 格，不改变孔位或四处姿态时点。',
   '较低的短参照是项目合成声，向你标记目标范围，不是原始乐器录音。第 0 格表示谱例起始时刻。'];
  const list=$('source');list.replaceChildren(...lines.map(s=>put(list.matches('ul,ol')?'li':'p',s)));
  for(const e of options)e.setAttribute('aria-pressed',String(e.dataset.spgStudy===id));
  sync();refresh();text('status','先用中性例辨认不变的孔位，再写姿态方向和回程。');
 }
 function select(key){
  if(!K.includes(key))return;
  point=key;$('position').value=key;$('tick').value=string(draft.knots[key]);gate();refresh();
  text('status','已选'+word[key]+'；尚未改写或发声。');
 }
 function write(action){
  const next=update(study.id,draft,action);
  if(!next||next===draft)return;
  cancel();draft=next;receipts=new Set();clearResult();sync();refresh();
  text('status','草稿已更新。固定孔位、参考音和外层时点不变；试听需要主动开始。');
 }
 function check(){
  const g=grade(study.id,draft);if(!g)return;
  const r=$('result');
  const line=(k,value)=>put('p',k+'：'+(value?'符合':'请复核')+'。');
  r.replaceChildren(put('h3',g.passed?'本题的相对音高方向、时序和连续起音均符合':g.complete?'按公开谱窗核对你的写法':'还有方向、发声方式或时点未写'),
   ...(g.complete?[line('相对音高的正确方向',g.direction),line('四个时点严格有序',g.ordered),
    line('管音以中性开始',g.neutralAttack),line('覆盖整个指定保持时窗',g.window),line('在限定时点前返回',g.home),
    line('在同一次起音里完成',g.breath)]:[]),
   put('p','这针对数字谱里的持续与重起，不计算真实演奏姿势、传统音分或技法水平。'));
  r.dataset.pass=String(g.passed);r.hidden=false;r.focus();
 }
 function view(to){
  if(!['stage','profile'].includes(to)||to===viewpoint)return;
  viewpoint=to;refresh();text('status','已切换观察角度；草稿与播放没有改变。');
 }
 async function play(scope){
  if(!shown||root.hidden)return;
  const plan=auditionPlan(study.id,draft,scope);if(!plan)return;
  cancel();const key=revision,quiet=$('visual-only').checked;
  if(!quiet&&!plan.events.length){text('status','尚无已写的管声；没有启动音频。');return;}
  const drafted=scope==='tube'||scope==='mix';
  const effective=scope==='mix'&&plan.tubeAttacks===0?'reference':scope;
  text('status',quiet?'静默时钟，不产生声音或播放回执。':'准备本地声音。');
  $('stop').disabled=false;
  function frame(){
   if(key!==revision||!active)return;
   const ms=active.elapsed();
   if(ms===null){cancel('本次没有完整呈现。');return;}
   if(quiet&&ms>=plan.durationMs){cancel('静默时钟走完；没有声音回执。');return;}
   if(ms>=0&&ms<plan.durationMs){
    const tick=Math.floor(ms/study.tickMs),modelTime=reduce.matches?tick*study.tickMs:ms;
    const pose=drafted&&plan.tubeAttacks>0?poseAt(study.id,draft,modelTime):null;
    playView={scope:effective,elapsedMs:modelTime,visual:quiet,pose};
    text('clock',(plan.events.length?word[effective]:'静默时间轴')+' · 第 '+tick+' 格'+(quiet?' · 静默':'')+'。');paint();
   }
   raf=requestAnimationFrame(frame);
  }
  if(quiet){
   const mark=performance.now();active={elapsed:()=>performance.now()-mark};raf=requestAnimationFrame(frame);return;
  }
  try{
   const result=await audio.start(plan,done=>{
    if(key!==revision)return;
    if(done)receipts.add(effective);
    cancel(done?'实际播放完成。':'音频中断，没有新的回执。');refresh();
   });
   if(key!==revision)return;
   if(!result){cancel('没有启动音频。');return;}
   active=result;text('status','正在播放'+word[effective]+'。');raf=requestAnimationFrame(frame);
  }catch{if(key===revision)cancel('声音不可用；仍可使用谱窗和静默时钟。');}
 }
 for(const e of options)e.addEventListener('click',()=>{if(study.id!==e.dataset.spgStudy)load(e.dataset.spgStudy);});
 for(const e of cameras)e.addEventListener('click',()=>view(e.dataset.spgView));
 $('position').addEventListener('change',()=>select($('position').value));
 for(const id of ['tick','gesture','breath'])$(id).addEventListener('change',gate);
 $('write').addEventListener('click',()=>{if($('tick').value!=='')write({type:'knot',key:point,value:Number($('tick').value)});});
 $('clear').addEventListener('click',()=>write({type:'knot',key:point,value:null}));
 for(const type of ['gesture','breath'])$('write-'+type).addEventListener('click',()=>write({type,value:$(type).value||null}));
 $('back').addEventListener('click',()=>back?.());$('check').addEventListener('click',check);
 $('reset').addEventListener('click',()=>load(study.id));
 $('stop').addEventListener('click',()=>cancel('已停止，不新增播放回执。'));
 for(const k of ['scope','visual-only'])$(k).addEventListener('change',()=>cancel('试听选项已更改，需要重新主动开始。'));
 $('play-draft').addEventListener('click',()=>void play($('scope').value));
 $('play-reference').addEventListener('click',()=>void play('neutral'));
 canvas.addEventListener('click',e=>{
  if(!e.isTrusted||e.button!==0||!projection)return;
  const r=canvas.getBoundingClientRect(),hit=hitShakuhachiPitchGesture(projection,e.clientX-r.left-canvas.clientLeft,e.clientY-r.top-canvas.clientTop);
  if(hit?.kind==='position')select(hit.key??K[hit.value]);
 });
 canvas.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey||e.repeat)return;
  const move={ArrowLeft:-1,ArrowRight:1}[e.key];
  if(move){e.preventDefault();select(K[Math.max(0,Math.min(K.length-1,K.indexOf(point)+move))]);}
 });
 root.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('stop').disabled){e.preventDefault();cancel('已停止。');}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&shown)cancel('离开可见页面，试听停止。');});
 forced.addEventListener?.('change',paint);reduce.addEventListener?.('change',paint);
 if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas.parentElement);
 else window.addEventListener('resize',paint);
 load('guide');
 return {show({visualOnly=false}={}){shown=true;root.hidden=false;if(visualOnly)$('visual-only').checked=true;refresh();$('transport').focus();},
  hide(){shown=false;cancel();root.hidden=true;},resetVisit(){$('scope').value='mix';$('visual-only').checked=false;load('guide');}};
}
