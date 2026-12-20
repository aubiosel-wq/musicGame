import {getStudy,emptyDraft,update,grade,auditionPlan,leadWitness} from './agbadza-response-model.js';
import {makeAgbadzaResponseCourtTransport} from './agbadza-response-court-audio.js';
import {projectAgbadzaResponseCourt,hitAgbadzaResponseCourt,drawAgbadzaResponseCourt} from './agbadza-response-court-scene.js';

const $=id=>document.querySelector('#agc-'+id);
const say=(id,s)=>{$(id).textContent=s;};
const make=(tag,s)=>{const n=document.createElement(tag);n.textContent=s;return n;};
const opts=(v,s)=>new Option(s,String(v??''));
const words={
 all:'固定声部与我的应鼓',source:'固定声部与领鼓',response:'只听我的应鼓',
 lead:'只听领鼓',bell:'只听固定钟线',melody:'只听无词伴声',
};
const faithful=new Set(['source','lead']);
const buttons=[...document.querySelectorAll('[data-agc-study]')],views=[...document.querySelectorAll('[data-agc-view]')];
const forced=matchMedia('(forced-colors: active)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const canvas=$('canvas'),sound=makeAgbadzaResponseCourtTransport();
const assistedCases=new Set();
let study,draft,cycle=0,phase=0,viewpoint='court',projection,ctx;
let ticket=0,raf=0,running=null,playView=null,sourceReceipt=false;

const asValue=x=>String(x??'');
const rows=()=>draft.rows;
const savedAt=(row,p)=>row.hits.find(h=>h.phase===p)?.tone??null;
const typeName=(s,items)=>items.find(v=>v.id===s)?.label??'未写';
function block(id,lines){
 const out=$(id),tag=out.matches('ul,ol')?'li':'p';
 out.replaceChildren(...lines.map(t=>make(tag,t)));
}
function paint(){
 const heldFocus=!canvas.hidden&&document.activeElement===canvas;
 projection=null;
 if(!forced.matches){
  canvas.hidden=false;
  try{ctx??=canvas.getContext('2d');}catch{ctx=null;}
  if(ctx){
   const w=canvas.clientWidth,h=canvas.clientHeight;
   const v={viewpoint,cycle,phase,draft,play:playView,reducedMotion:reduced.matches};
   projection=projectAgbadzaResponseCourt(w,h,study,v);
   if(projection?.available){
    const ratio=Math.min(devicePixelRatio||1,2),x=Math.round(w*ratio),y=Math.round(h*ratio);
    if(canvas.width!==x)canvas.width=x;
    if(canvas.height!==y)canvas.height=y;
    ctx.setTransform(x/w,0,0,y/h,0,0);
    drawAgbadzaResponseCourt(ctx,projection,study,v);
    $('fallback').hidden=true;$('stage-keys').hidden=false;return;
   }
  }
 }
 canvas.hidden=true;$('fallback').hidden=false;$('stage-keys').hidden=true;projection=null;
 if(heldFocus)$('phase').focus({preventScroll:true});
}
function stop(message=''){
 ++ticket;sound.stop();
 if(raf)cancelAnimationFrame(raf);
 raf=0;running=playView=null;$('stop').disabled=true;say('clock','尚未开始。');
 if(message)say('status',message);
 paint();
}
function clearResult(){
 const box=$('result');box.hidden=true;box.replaceChildren();delete box.dataset.pass;
}
function reviewChoice(){
 const row=rows()[cycle];
 $('write').disabled=!$('stroke').value||$('stroke').value===asValue(savedAt(row,phase))||(!savedAt(row,phase)&&row.hits.length>=2);
 $('clear').disabled=savedAt(row,phase)===null;
 $('write-window').disabled=!$('window').value||$('window').value===asValue(row.window);
}
function restore(){
 const row=rows()[cycle];
 $('cycle').value=String(cycle);$('phase').value=String(phase);
 $('stroke').value=asValue(savedAt(row,phase));$('window').value=asValue(row.window);
 reviewChoice();
}
function syncReceipt(){
 const assisted=assistedCases.has(study.id);
 say('proof',(sourceReceipt?'本题完整播过包含两次线索的领鼓或固定原声。':'本题尚无完整领鼓播放回执。')+
  (assisted?'已查看文字线索，本题含辅助。':'本题未打开文字线索。')+'软件不判断你是否已听辨。');
}
function paintDraft(){
 const description=rows().map((r,i)=>{
  const sounds=r.hits.map(({phase,tone})=>phase+' · '+typeName(tone,study.strokeOptions));
  return '第 '+(i+1)+' 轮 · 已写时段 '+typeName(r.window,study.windowOptions)+'；击点 '+(sounds.join('，')||'未写')+'。';
 });
 block('draft',description);syncReceipt();
 for(const view of views)view.setAttribute('aria-pressed',String(view.dataset.agcView===viewpoint));
 paint();
}
function load(id){
 stop();study=getStudy(id);draft=emptyDraft(id);cycle=phase=0;viewpoint='court';sourceReceipt=false;clearResult();
 $('cycle').replaceChildren(...Array.from({length:study.cycles},(_,i)=>opts(i,'第 '+(i+1)+' 轮')));
 $('phase').replaceChildren(...study.phases.map(x=>opts(x,'第 '+x+' 小格')));
 $('window').replaceChildren(opts(null,'未写'),...study.windowOptions.map(k=>opts(k.id,k.label)));
 $('stroke').replaceChildren(opts(null,'未写'),...study.strokeOptions.map(k=>opts(k.id,k.label)));
 $('scope').replaceChildren(...Object.keys(words).map(k=>opts(k,words[k])));
 for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.agcStudy===id));
 $('transcript').hidden=true;$('transcript').replaceChildren();$('show-transcript').setAttribute('aria-expanded','false');
 $('show-transcript').textContent='展开领鼓文字线索（辅助）';
 say('brief',study.title+' · 每轮 12 个练习小格，各 '+study.tickMs+' 毫秒。轮内编号从 0 开始。');
 block('rule-text',[
  '两轮钟线和步点参照相同。先听第一个领鼓音的参照，再比较第二个是高还是低。每轮先认时段，再各写两击。',
  ...study.cueRules.map(r=>r.label+'：在'+typeName(r.window,study.windowOptions)+'回应；第一击'+typeName(r.withBell,study.strokeOptions)+'与钟线同格，第二击'+typeName(r.inGap,study.strokeOptions)+'在钟线空格。'),
  '两击都不能占用示意步点；贴合的是起音所在的格，不要求模仿真实鼓乐演奏。',
 ]);
 block('anchors',[
  '公开钟线：'+study.bellPhases.join('、')+'。',
  '模型步点（不是原舞步）：'+study.stepPhases.join('、')+'。',
  ...study.windowOptions.map(w=>w.label+'：从第 '+w.startPhase+' 格起，到第 '+w.endPhase+' 格起点为止。'),
 ]);
 restore();paintDraft();say('status','先比较两轮的领鼓相对音高；钟线仍是同一轮参照。');
}
function select(c,p){
 if(!Number.isInteger(c)||c<0||c>=study.cycles||!study.phases.includes(p))return;
 cycle=c;phase=p;restore();paintDraft();
 say('status','已定位第 '+(cycle+1)+' 轮第 '+phase+' 格；没有写入或触发播放。'+(!savedAt(rows()[cycle],phase)&&rows()[cycle].hits.length===2?'这一轮已有两击；要移到别处，先清掉一击。':''));
}
function apply(action){
 const next=update(study.id,draft,action);
 if(!next||next===draft)return;
 stop();draft=next;clearResult();restore();paintDraft();
 say('status','已写当前选项；钟线、领鼓和公开步点没有修改。');
}
function check(){
 const g=grade(study.id,draft);if(!g)return;
 const out=$('result');
 const flag=(id,name,ok)=>{const p=make('p',name+'：'+(ok?'符合':'请复核')+'。');p.dataset.check=id;p.dataset.ok=String(Boolean(ok));return p;};
 out.replaceChildren(make('h3',g.passed?'两轮应鼓符合题内规则':g.complete?'复看你的应鼓写法':'请为两轮各写一处时段和两击'),
  ...(g.complete?[flag('cue','时段与领鼓线索',g.cue),flag('placement','两击都落在你选的时段',g.placement),flag('relation','与钟点和空格的关系',g.relation),flag('stepClear','避开示意步点',g.stepClear)]:[]),
  make('p','这些是数字节奏证据，不评真实鼓手、舞者或听者。'));
 out.dataset.pass=String(g.passed);out.hidden=false;out.focus();
}
function transcript(){
 const box=$('transcript');
 box.hidden=!box.hidden;
 $('show-transcript').setAttribute('aria-expanded',String(!box.hidden));
 if(box.hidden){box.replaceChildren();$('show-transcript').textContent='展开领鼓文字线索（辅助）';return;}
 assistedCases.add(study.id);syncReceipt();
 $('show-transcript').textContent='收起领鼓文字线索（辅助）';
 block('transcript',leadWitness(study.id).map(w=>'第 '+(w.cycle+1)+' 轮：实际领鼓第一个音在 '+w.firstAtMs+
    ' ms，第二个在 '+w.secondAtMs+' ms；第二个比第一个'+(w.relative==='higher'?'高':'低')+'。此为文字辅助。'));
}
async function play(){
 const scope=$('scope').value,p=auditionPlan(study.id,draft,scope);if(!p)return;
 stop();const local=ticket,quiet=$('visual-only').checked;
 if(!p.events.length&&!quiet){say('status','这一轨目前没有已写的应鼓；不会补出示范，也没有启动音频。');return;}
 $('stop').disabled=false;
 say('status',quiet?'静默时钟不产生声音或领鼓播放回执。':'准备本地合成音。');
 const tick=()=>{
  if(local!==ticket||!running)return;
  const now=running.elapsed();
  if(now===null){stop('试听中断，没有完成回执。');return;}
  if(quiet&&now>=p.durationMs){stop('静默时钟走完，不记播放回执。');return;}
  // The lead can change with no marker, phase subtitle or animation drawing
  // its answer. Only response-only playback may show authored timing.
  if(scope==='response'&&p.events.length&&now>=0&&now<p.durationMs){
   const shown=reduced.matches?Math.floor(now/study.tickMs)*study.tickMs:now;
   playView={scope,elapsedMs:shown,visual:quiet};say('clock','已写应鼓 · '+Math.floor(shown)+' ms');paint();
  }
  raf=requestAnimationFrame(tick);
 };
 say('clock',quiet?'静默预演。':'正在准备试听。');
 if(quiet){const start=performance.now();running={elapsed:()=>performance.now()-start};raf=requestAnimationFrame(tick);return;}
 try{
  const active=await sound.start(p,done=>{
   if(local!==ticket)return;
   if(done&&faithful.has(scope)&&p.events.filter(x=>x.role==='lead').length===4)sourceReceipt=true;
   stop(done?'本次实际播放完整结束。':'实际声音中断。');syncReceipt();
  });
  if(local!==ticket)return;
  if(!active){stop('没有启动声音。');return;}
  running=active;say('clock',words[scope]+'正在播放。');say('status','试听不写入答案。');raf=requestAnimationFrame(tick);
 }catch{if(local===ticket)stop('本地声音不可用。仍可用规则、原生控件和主动开的文字辅助。');}
}
$('cycle').addEventListener('change',()=>select(Number($('cycle').value),phase));
$('phase').addEventListener('change',()=>select(cycle,Number($('phase').value)));
for(const id of ['stroke','window'])$(id).addEventListener('change',reviewChoice);
$('write').addEventListener('click',()=>{if($('stroke').value)apply({type:'hit',cycle,phase,value:$('stroke').value});});
$('clear').addEventListener('click',()=>apply({type:'hit',cycle,phase,value:null}));
$('write-window').addEventListener('click',()=>{if($('window').value)apply({type:'window',cycle,value:$('window').value});});
$('play').addEventListener('click',()=>void play());
$('stop').addEventListener('click',()=>stop('已停止，本轮不增加播放回执。'));
$('scope').addEventListener('change',()=>stop('已选择另一试听轨，不会自动开始。'));
$('visual-only').addEventListener('change',()=>stop('已修改试听方式，不会自动开始。'));
$('show-transcript').addEventListener('click',transcript);
$('check').addEventListener('click',check);$('reset').addEventListener('click',()=>load(study.id));
for(const button of buttons)button.addEventListener('click',()=>{if(button.dataset.agcStudy!==study.id)load(button.dataset.agcStudy);});
for(const b of views)b.addEventListener('click',()=>{
 const to=b.dataset.agcView;
 if(to!==viewpoint){viewpoint=to;paintDraft();say('status','切换镜头，不动节奏、写入或声音。');}
});
canvas.addEventListener('click',e=>{
 if(!e.isTrusted||e.button!==0||!projection)return;
 const rect=canvas.getBoundingClientRect(),h=hitAgbadzaResponseCourt(projection,e.clientX-rect.left-canvas.clientLeft,e.clientY-rect.top-canvas.clientTop);
 if(h?.kind==='phase')select(cycle,h.value);
});
canvas.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
 const dir={ArrowLeft:-1,ArrowRight:1}[e.key],round={ArrowDown:-1,ArrowUp:1}[e.key];
 if(dir){e.preventDefault();select(cycle,Math.max(0,Math.min(11,phase+dir)));}
 else if(round){e.preventDefault();select(Math.max(0,Math.min(1,cycle+round)),phase);}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('切离页面后停止试听。');});
window.addEventListener('pagehide',()=>stop());window.addEventListener('pageshow',e=>{if(e.persisted)load('guide');});
forced.addEventListener?.('change',paint);reduced.addEventListener?.('change',paint);
if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas.parentElement);
else window.addEventListener('resize',paint);
load('guide');
