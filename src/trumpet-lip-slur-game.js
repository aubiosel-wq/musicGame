import {getStudy,emptyDraft,update,grade,auditionPlan} from './trumpet-lip-slur-model.js';
import {createTrumpetLipSlurTransport} from './trumpet-lip-slur-audio.js';
import {projectTrumpetLipSlur,hitTrumpetLipSlur,drawTrumpetLipSlur} from './trumpet-lip-slur-scene.js';

const $=id=>document.getElementById('tls-'+id);
const text=(id,value)=>{const el=$(id);if(el.textContent!==value)el.textContent=value;};
const val=value=>String(value??'');
const opt=(value,label)=>new Option(label,val(value));
const name=(items,value)=>items.find(item=>item.id===value)?.label??'未写';
const choices=[...document.querySelectorAll('[data-tls-study]')], views=[...document.querySelectorAll('[data-tls-view]')];
const forced=matchMedia('(forced-colors: active)'), reduced=matchMedia('(prefers-reduced-motion: reduce)');
const canvas=$('canvas'), audio=createTrumpetLipSlurTransport(()=>stop('声音中断；没有计为完整播放。'));
let study,draft,slot=0,viewpoint='bench',projection,ctx;
let epoch=0,raf=0,running=null,play=null,referenceHeard=false,draftHeard=false,soundless=false;

function block(id,lines){
  const target=$(id), tag=target.matches('ol,ul')?'li':'p';
  target.replaceChildren(...lines.map(line=>{
    const el=document.createElement(tag);el.textContent=line;return el;
  }));
}
function setChoices(){
  const row=draft.rows[slot];
  $('slot').value=String(slot);$('valve').value=val(row.valve);
  $('partial').value=val(row.partial);$('join').value=val(row.join);
  enable();
}
function enable(){
  const row=draft.rows[slot];
  const v=$('valve').value,p=$('partial').value,j=$('join').value;
  $('write').disabled=!v||!p||(v===val(row.valve)&&p===val(row.partial));
  $('clear').disabled=[row.valve,row.partial,row.join].every(x=>x==null);
  $('join').disabled=slot===0;
  $('write-join').disabled=slot===0||!j||j===val(row.join);
  const complete=draft.rows.every((r,i)=>r.valve!=null&&r.partial!=null&&(!i||r.join!=null));
  $('play-reference').disabled=soundless;
  $('play-draft').disabled=soundless||!complete;
}
function paint(){
  projection=null;
  const focused=document.activeElement===canvas;
  if(!forced.matches){
    canvas.hidden=false;
    try{ctx??=canvas.getContext('2d');}catch{ctx=null;}
    if(ctx){
      const width=canvas.clientWidth,height=canvas.clientHeight;
      const state={viewpoint,slot,draft,selectedValve:$('valve').value||null,
        selectedPartial:Number($('partial').value)||null,play,reducedMotion:reduced.matches};
      const next=projectTrumpetLipSlur(width,height,study,state);
      if(next?.available){
        const ratio=Math.min(devicePixelRatio||1,2),px=Math.round(width*ratio),py=Math.round(height*ratio);
        if(canvas.width!==px)canvas.width=px;
        if(canvas.height!==py)canvas.height=py;
        ctx.setTransform(px/width,0,0,py/height,0,0);
        projection=next;drawTrumpetLipSlur(ctx,next,study,state);
        $('fallback').hidden=true;$('stage-keys').hidden=false;return;
      }
    }
  }
  canvas.hidden=true;$('fallback').hidden=false;$('stage-keys').hidden=true;
  if(focused)$('slot').focus({preventScroll:true});
}
function syncProof(){
  text('proof',(soundless?'已选择无声编辑。':referenceHeard?'本题音高参照完整播放过。':'本题尚无完整参照播放回执。')+
    (draftHeard?' 当前草稿完整播放过。':' 当前草稿尚无完整播放回执。')+' 播放回执不证明个人听辨或真实演奏能力。');
}
function stop(message=''){
  ++epoch;audio.stop();if(raf)cancelAnimationFrame(raf);
  raf=0;running=play=null;$('stop').disabled=true;
  text('clock','未播放。');
  if(message)text('status',message);
  if(study)paint();
}
function clearResult(){
  const out=$('result');out.hidden=true;out.replaceChildren();delete out.dataset.pass;
}
function pushDraft(){
  const rows=auditionPlan(study.id,draft,'draft').slots;
  block('draft',draft.rows.map((row,i)=>{
    const s=study.slots[i], valves=name(study.valveOptions,row.valve);
    const partial=row.partial==null?'未写':'第 '+row.partial+' 分音';
    const join=i?'；从前音：'+name(study.joinOptions,row.join):'；句首起音';
    const actual=rows[i].writtenName?'；本稿 '+rows[i].writtenName+' → '+rows[i].concertName:'；本稿音高未定';
    return '第 '+(i+1)+' 音，目标 '+s.writtenName+'：'+valves+'／'+partial+actual+join+'。';
  }));
  syncProof();enable();paint();
}
function load(id){
  const next=getStudy(id);
  if(!next)return;
  stop();study=next;draft=emptyDraft(id);slot=0;viewpoint='bench';referenceHeard=draftHeard=false;
  clearResult();
  $('slot').replaceChildren(...study.slots.map((s,i)=>opt(i,'第 '+(i+1)+' 音 · '+s.writtenName)));
  $('valve').replaceChildren(opt(null,'阀组未写'),...study.valveOptions.map(x=>opt(x.id,x.label)));
  $('partial').replaceChildren(opt(null,'分音未写'),...study.partialOptions.map(p=>opt(p,'第 '+p+' 分音')));
  $('join').replaceChildren(opt(null,'连接未写'),...study.joinOptions.map(x=>opt(x.id,x.label)));
  for(const item of choices)item.setAttribute('aria-pressed',String(item.dataset.tlsStudy===id));
  for(const item of views)item.setAttribute('aria-pressed',String(item.dataset.tlsView===viewpoint));
  text('brief',study.title+'：全句固定 '+name(study.valveOptions,study.requiredValve)+'；用离散换分音连到所有目标，不重新起音。每格 '+study.tickMs+' 毫秒。');
  block('score',study.slots.map((s,i)=>'第 '+(i+1)+' 音 · 写谱 '+s.writtenName+' → 实音 '+s.concertName+'；第 '+s.startTick+' 格起，到第 '+s.endTick+' 格起点为止。'));
  setChoices();pushDraft();
  text('status','可先听分开奏出的目标音高，也可直接按谱编辑；参照不是正确的连音演奏。');
}
function select(index){
  if(!Number.isInteger(index)||index<0||index>=study.slots.length)return;
  slot=index;setChoices();paint();text('status','定位第 '+(slot+1)+' 音；未写入、未播放。');
}
function changed(next,message){
  if(!next||next===draft)return;
  stop();draft=next;draftHeard=false;clearResult();setChoices();pushDraft();
  text('status',message+' 未改变题谱。');
}
function writePitch(){
  const v=$('valve').value,p=Number($('partial').value);
  if(!v||!p||$('write').disabled)return;
  const newV=update(study.id,draft,{type:'valve',slot,value:v});
  if(!newV)return;
  changed(update(study.id,newV,{type:'partial',slot,value:p}),'已写当前阀组和分音。');
}
function writeJoin(){
  if($('write-join').disabled)return;
  changed(update(study.id,draft,{type:'join',slot,value:$('join').value}),'已写通往当前音的连接。');
}
function clearSlot(){
  if($('clear').disabled)return;
  let next=draft;
  for(const type of slot?['valve','partial','join']:['valve','partial']){
    const cleared=update(study.id,next,{type,slot,value:null});
    if(!cleared)return;
    next=cleared;
  }
  changed(next,'已清除当前音及通往它的连接。');
}
async function start(scope){
  if(soundless||document.hidden)return;
  const plan=auditionPlan(study.id,scope==='draft'?draft:null,scope);
  if(!plan?.events?.length){text('status','先写完各音及连接方式，再试听草稿。');return;}
  stop();
  const token=epoch;
  $('stop').disabled=false;
  text('clock','等候声音。');
  try{
    const run=await audio.start(plan);
    if(token!==epoch)return;
    if(document.hidden){stop();return;}
    if(!run){stop('没有开始播放。');return;}
    running=run;
    text('status',scope==='reference'?'只听分开起音的目标音高；不提供正确阀组及连接。':'正在听本稿实际设置。');
    const tick=()=>{
      if(token!==epoch||running!==run)return;
      if(document.hidden){stop();return;}
      const ms=run.elapsedMs();
      if(ms==null){stop('声音中断；没有计为完整播放。');return;}
      if(ms>=plan.durationMs){
        if(scope==='reference')referenceHeard=true;else draftHeard=true;
        stop('播放已完成。');syncProof();return;
      }
      // A reference can never light up the correct tube, partial or join.
      play=scope==='draft'&&ms>=0?{scope,ms,elapsedMs:ms}:null;
      text('clock',ms<0?'等候声音。':scope==='reference'?'正在播放音高参照。':'正在播放草稿。');
      if(play&&!reduced.matches)paint();
      raf=requestAnimationFrame(tick);
    };
    raf=requestAnimationFrame(tick);
  }catch{
    if(token===epoch)stop('当前不能播放声音。仍可按谱编辑，声音并未验收。');
  }
}
function check(){
  stop();
  const g=grade(study.id,draft),out=$('result');
  if(!g||!g.complete){
    block('result',['先写每个音的阀组、分音和所有音之间的连接。']);
    out.hidden=false;out.dataset.pass='false';out.focus();return;
  }
  const labels={pitch:'音高',fixedValve:'阀组',crossPartial:'换分音',singleAttack:'再次起音',discrete:'连续滑音'};
  const corrections=g.notes.flatMap(n=>{
    const bad=Object.entries(labels).filter(([k])=>n[k]===false).map(([,label])=>label);
    return bad.length?['第 '+(n.index+1)+' 音或它的前接：复核 '+bad.join('、')+'。']:[];
  });
  block('result',[
    g.passed?'本稿符合这条固定阀唇连练习。':'本稿还不符合固定阀唇连练习。',
    '目标实际音高：'+(g.pitch?'一致。':'至少一音不一致。'),
    '指定阀组：'+(g.fixedValve?'全程保持。':'至少一音换了管路；音高一致也不算固定阀。'),
    '分音：'+(g.crossPartial?'音与音之间有换层。':'至少一处没有正确换层。'),
    '起音：'+(g.singleAttack?'全句一个起音。':'至少一处再次起音。'),
    '变音：'+(g.discrete?'分音间离散更替。':'检测到写入的连续滑音。'),
    ...corrections,
    '软件只核对这条原创练习，不评估口型、气息或真实小号演奏。',
  ]);
  out.hidden=false;out.dataset.pass=String(g.passed);out.focus();
}

$('slot').addEventListener('change',()=>select(Number($('slot').value)));
for(const id of ['valve','partial','join'])$(id).addEventListener('change',()=>{enable();paint();});
$('write').addEventListener('click',writePitch);
$('write-join').addEventListener('click',writeJoin);
$('clear').addEventListener('click',clearSlot);
$('check').addEventListener('click',check);
$('reset').addEventListener('click',()=>{
  stop();draft=emptyDraft(study.id);slot=0;referenceHeard=draftHeard=false;
  clearResult();setChoices();pushDraft();text('status','已重置本题。');
});
$('play-reference').addEventListener('click',()=>start('reference'));
$('play-draft').addEventListener('click',()=>start('draft'));
$('stop').addEventListener('click',()=>stop('已停止；未完成的播放不会取得回执。'));
$('visual-only').addEventListener('click',()=>{
  stop();soundless=!soundless;$('visual-only').setAttribute('aria-pressed',String(soundless));enable();syncProof();
  text('status',soundless?'无声路径：可按谱写入，不会模拟声音回执。':'可以手动开始声音，未自动播放。');
});
for(const button of choices)button.addEventListener('click',()=>{if(button.dataset.tlsStudy!==study.id)load(button.dataset.tlsStudy);});
for(const button of views)button.addEventListener('click',()=>{
  viewpoint=button.dataset.tlsView;
  for(const b of views)b.setAttribute('aria-pressed',String(b===button));
  paint();text('status','仅切换镜头，不改草稿或声音。');
});
canvas.addEventListener('click',event=>{
  if(!projection||!event.isTrusted||event.button!==0)return;
  const rect=canvas.getBoundingClientRect();
  const hit=hitTrumpetLipSlur(projection,event.clientX-rect.left-canvas.clientLeft,event.clientY-rect.top-canvas.clientTop);
  if(hit?.kind==='slot')select(Number(hit.value));
  else if(hit?.kind==='valve'||hit?.kind==='partial'){
    $(hit.kind).value=val(hit.value);enable();paint();
    text('status','已选场景控件；按「写入」才改变草稿，不会自动播放。');
  }
});
canvas.addEventListener('keydown',event=>{
  if(event.ctrlKey||event.altKey||event.metaKey||event.repeat)return;
  const step={ArrowLeft:-1,ArrowRight:1}[event.key];
  if(step){event.preventDefault();select(Math.max(0,Math.min(study.slots.length-1,slot+step)));}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('切离页面后已停止试听。');});
window.addEventListener('pagehide',()=>stop());
window.addEventListener('pageshow',event=>{if(event.persisted)load('guide');});
forced.addEventListener?.('change',paint);reduced.addEventListener?.('change',paint);
load('guide');
if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas.parentElement);
else window.addEventListener('resize',paint);

// Both optional studios use independent, explicitly entered audio transports.
const annexes=[
  {id:'btb',caption:'跳到对照试听',module:()=>import('./brass-trajectory-bridge-game.js'),
    factory:'createBrassTrajectoryBridge'},
  {id:'tmb',caption:'跳到弱音准备试听',module:()=>import('./trumpet-mute-prep-game.js'),
    factory:'createTrumpetMuteBench'},
].flatMap(def=>{
  const launch=document.getElementById(def.id+'-open');
  return launch?[{...def,launch,instance:null}]:[];
});
const skip=document.querySelector('.tls-skip');
const oldSkip=skip&&{href:skip.getAttribute('href'),text:skip.textContent};
let annexGeneration=0,activeAnnex=null,annexOpening=false;
function adaptAnnexSkip(def){
  for(const {id,launch} of annexes)launch.setAttribute('aria-expanded',String(id===def?.id));
  if(!skip)return;
  skip.setAttribute('href',def?'#'+def.id+'-transport':oldSkip.href);
  skip.textContent=def?def.caption:oldSkip.text;
}
window.addEventListener('pagehide',()=>{++annexGeneration;});
for(const def of annexes)def.launch.addEventListener('click',async()=>{
  if(annexOpening||activeAnnex||def.launch.disabled||document.hidden)return;
  const main=def.launch.closest('main');
  if(!main)return;
  annexOpening=true;
  for(const {launch} of annexes)launch.disabled=true;
  const request=++annexGeneration;
  stop();
  try{
    const mod=await def.module();
    if(document.hidden||request!==annexGeneration)return;
    if(!def.instance)def.instance=mod[def.factory]((restoreFocus)=>{
      if(activeAnnex!==def)return;
      def.instance.leave();activeAnnex=null;main.hidden=false;adaptAnnexSkip(null);
      paint();
      if(restoreFocus){
        def.launch.focus({preventScroll:true});
        def.launch.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
      }
    });
    stop();
    activeAnnex=def;main.hidden=true;adaptAnnexSkip(def);def.instance.enter();
  }catch{
    def.instance?.leave();activeAnnex=null;main.hidden=false;adaptAnnexSkip(null);
    text('status','附室暂不能打开；原工坊仍可使用。');
  }finally{
    annexOpening=false;
    for(const {launch} of annexes)launch.disabled=false;
  }
});
