import {CASES,publicMeta,neighbors,emptyDraft,addVisit,undoDraft,grade,auditionPlan,position} from './score-roadmap-promenade-model.js';
import {mountPromenade,printedMeasure} from './score-roadmap-promenade-scene.js';
import {roadmapAudio} from './score-roadmap-promenade-audio.js';
const $=id=>document.getElementById('srp-'+id),el=(tag,t)=>Object.assign(document.createElement(tag),{textContent:t});
const audio=roadmapAudio(),canvas=$('canvas'),forced=matchMedia('(forced-colors: active)'),reduce=matchMedia('(prefers-reduced-motion: reduce)');
const exams=Object.fromEntries(['guide','transfer'].map(id=>[id,{draft:emptyDraft(CASES[id]),voices:'both',click:false}]));
let mode='guide',passed=false,queued=null,stepFrame=0,restoreFrame=0,motionRev=0,point=null,playRev=0,busy=false,owner=null;
let outOfView=document.hidden,inFrame=typeof IntersectionObserver!=='function';
const r=()=>CASES[mode],state=()=>exams[mode],meta=()=>publicMeta(r()),d=()=>state().draft;
const current=()=>d().ended?'end':d().visits.at(-1);
const edgeSet=()=>queued||d().ended?[]:neighbors(r(),current());
const where=id=>id==='end'?'结束台':'第 '+id+' 小节';
const fixedPoint=id=>{
 const b=meta().points,p=Array.isArray(b)?b.find(n=>n.id===id||n.bar===id)?.point:b[id];
 const coords=Array.isArray(p)?p:Array.isArray(p?.point)?p.point:Array.isArray(p?.pos)?p.pos:null;
 return coords?[...coords]:null;
};
const walkAt=(edge,progress)=>position(edge,progress*progress*(3-2*progress));
const stage=mountPromenade(canvas,{onPick(e){if(e.kind==='gate')choose(e.to);}});
const notes=document.createElement('details'),rules=document.createElement('ul');
notes.append(el('summary','读各符号与本谱的版本约定'),rules);
rules.append(...[
 '第一与第二结尾不是顺序都走一次，而是同一反复组在不同经过时选用不同尾段。',
 'Segno 是跳回的目的地，不主动让你回头。D.S. al Coda 要先回到 Segno；按本谱只有返程的 To Coda 才去尾声。',
 '两题写明自己的返程规矩，尤其独立题“返程不再次反复，走第二结尾”。不同作品和谱版可能写其他约定，请直接读谱。',
 '两条声部都是原创合成。休止保持休止；试听只重放你真实访问的顺序，不给你播放预先标好的正确路线。',
].map(x=>el('li',x)));
const ref=el('p','课程与记谱参考：');
for(const [name,url] of [
 ['Berklee · 读谱课','https://college.berklee.edu/courses/ilst-111'],
 ['MacEwan · 反复记谱','https://openbooks.macewan.ca/introtomusictheory/chapter/repeats/'],
 ['MusicXML · 反复编码','https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/repeat/'],
]){const link=el('a',name);link.href=url;ref.append(link,'　');}
notes.append(ref);$('brief').after(notes);
try{$('muted').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* preference only */}
function draw(){
 if(!stage||outOfView||!inFrame||canvas.hidden)return;
 const pos=point??fixedPoint(current())??fixedPoint(d().visits.at(-1));
 if(pos)stage.render({meta:meta(),current:current(),point:pos,reachable:edgeSet(),visits:[...d().visits],moving:queued!==null});
}
function presentation(){
 const visual=!!stage&&!forced.matches;canvas.hidden=!visual;$('fallback').hidden=visual;
 if(!visual||!inFrame||outOfView)stage?.suspend();
 draw();if(visual&&inFrame&&!outOfView)stage.resume();
}
const appearance=()=>{if(queued&&(forceOrReduce()))arrive();presentation();};
const forceOrReduce=()=>forced.matches||reduce.matches;
forced.addEventListener?.('change',appearance);reduce.addEventListener?.('change',appearance);
function reflect(){
 $('voice').value=state().voices;$('click').checked=state().click;
 for(const id of ['guide','transfer'])$(id).setAttribute('aria-pressed',String(mode===id));
 $('transfer').disabled=!passed;
}
function clearGrade(){
 $('result').textContent='';delete $('result').dataset.pass;
 $('errors').replaceChildren();
}
function loadScore(){
 const loc=current(),raw=$('score'),read=$('score-text'),marks=$('marks');
 if(loc==='end'){
  raw.replaceChildren();read.replaceChildren(el('li','已到结束台。可试听整份手稿路线或检查。'));marks.replaceChildren();return;
 }
 const b=printedMeasure(meta(),loc);
 raw.replaceChildren();
 if(b?.svg&&typeof b.svg==='object'&&typeof b.svg.nodeType==='number')raw.append(b.svg);
 read.replaceChildren(...(Array.isArray(b?.description)?b.description:[b?.description??'当前小节的谱面见上方。']).map(t=>el('li',t)));
 marks.replaceChildren(...(b?.marks??[]).map(t=>el('li',String(t))));
 $('place').textContent=b?.title??where(loc);
}
function gates(){
 const u=$('doors');
 u.replaceChildren(...edgeSet().map(edge=>{
  const action=el('button',edge.to==='end'?'走向结束台':'走向 '+where(edge.to));
  action.type='button';action.dataset.destination=String(edge.to);action.addEventListener('click',()=>choose(edge.to));
  return action;
 }));
}
function update(){
 reflect();const q=d();$('title').textContent=meta().title+' · '+(mode==='guide'?'导练':'独立换例');
 $('place').textContent=where(current());
 $('count').textContent='已走 '+q.visits.length+' 个演奏小节（包括重新经过） · 上限 '+meta().barVisitCap+'。';
 $('trace').replaceChildren(...q.visits.map(n=>el('li',String(n))),...(q.ended?[el('li','结束')]:[]));
 $('play').disabled=queued!==null;
 $('undo').disabled=queued!==null||q.visits.length===1&&!q.ended;
 $('reset').disabled=queued!==null;
 $('skip-motion').hidden=!queued;$('skip-motion').disabled=!queued;
 $('check').disabled=queued!==null;
 loadScore();gates();draw();
}
function settings(){
 const m=meta();
 $('brief').textContent=m.key+' · '+m.meter+' · '+m.bpm+' BPM。看当前谱面和现有路标，沿着你认为实际应演奏的路线走。门可通行不代表谱面顺序正确。';
 update();
}
function stop(message='',returnFocus=false){
 ++playRev;audio.stop();busy=false;
 if(returnFocus&&document.activeElement===$('stop')&&owner?.isConnected&&!owner.disabled)owner.focus({preventScroll:true});
 owner=null;$('stop').disabled=true;if(message)$('audio').textContent=message;
}
function walkCancel(text='',focus=false){
 if(!queued)return;
 ++motionRev;
 if(stepFrame)cancelAnimationFrame(stepFrame);stepFrame=0;
 queued=null;point=fixedPoint(current());
 if(text)$('state').textContent=text;update();
 if(focus)$('place').focus({preventScroll:true});
}
function arrive(){
 if(!queued)return;
 const done=queued;
 ++motionRev;if(stepFrame)cancelAnimationFrame(stepFrame);stepFrame=0;
 queued=null;state().draft=done.answer;point=fixedPoint(current())??[...done.edge.points.at(-1)];clearGrade();
 $('state').textContent='已到 '+where(current())+'。'+(d().ended?'可以检查或试听整份路线。':'已记录这次实际经过。');
 update();
 if(done.native)$('place').focus({preventScroll:true});
}
function choose(to){
 if(queued||outOfView||d().ended)return;
 const action=addVisit(r(),d(),to);
 if(!action.ok){
  $('state').textContent=action.reason==='visit-cap'?'已达到练习的经过上限；可撤回或重新走。':'这不是当前可通行的门。';return;
 }
 const old=busy,native=!!document.activeElement?.closest?.('#srp-doors');
 stop(old?'已停止旧路线的试听。':'移动不启动音频。');
 queued={answer:action.draft,edge:action.edge,native};
 $('state').textContent='正在走向 '+where(to)+'。';update();
 if(forceOrReduce()||!stage||!inFrame||!queued.edge?.points?.length){arrive();return;}
 const len=queued.edge.length,ms=Math.max(450,Math.min(2800,600*len)),start=performance.now(),ticket=++motionRev;
 function drawStep(t){
  stepFrame=0;if(ticket!==motionRev||!queued)return;
  if(outOfView){walkCancel('移动已取消，本次不记入路线。');return;}
  if(t-start>=ms||!inFrame){arrive();return;}
  point=walkAt(queued.edge,Math.max(0,(t-start)/ms));draw();stepFrame=requestAnimationFrame(drawStep);
 }
 stepFrame=requestAnimationFrame(drawStep);
}
async function play(button){
 if(queued||outOfView)return;
 stop();
 if($('muted').checked){$('audio').textContent='已静音。仍可读谱和检查路线。';return;}
 const q=state(),p=auditionPlan(r(),q.draft,{voices:q.voices,click:q.click});
 if(!p?.events?.length){$('audio').textContent='这个选择没有可发声的音。';return;}
 const rev=playRev,desc={both:'两条声部',upper:'上声部',lower:'下声部'}[q.voices],msg='我的路线 · '+desc+(q.click?'（有辅助拍）':'');
 busy=true;owner=button;$('stop').disabled=false;$('audio').textContent='正在启动：'+msg+'。';
 try{
  if(await audio.play(p,()=>{if(rev===playRev)stop(msg+'播放结束。',true);})&&rev===playRev)$('audio').textContent='正在试听：'+msg+'。';
 }catch{if(rev===playRev)stop('音频不能启动。仍可读谱、选择门与检查路线。',true);}
}
for(const id of ['guide','transfer'])$(id).addEventListener('click',()=>{
 if(id===mode||id==='transfer'&&!passed)return;
 walkCancel();stop('已换谱，不自动播放。');mode=id;point=fixedPoint(current());
 clearGrade();$('state').textContent='';settings();
});
$('voice').addEventListener('change',e=>{if(!['both','upper','lower'].includes(e.currentTarget.value))return;
 if(busy)stop('声部分轨改变，旧试听停止。');state().voices=e.currentTarget.value;reflect();
});
$('click').addEventListener('change',e=>{if(busy)stop('辅助拍改变，旧试听停止。');state().click=e.currentTarget.checked;reflect();});
$('play').addEventListener('click',e=>play(e.currentTarget));
$('stop').addEventListener('click',()=>stop('已停止。',true));
$('muted').addEventListener('change',()=>{if(busy)stop('已停止。');});
$('skip-motion').addEventListener('click',()=>{if(queued){queued.native=true;arrive();}});
$('undo').addEventListener('click',()=>{
 if(queued||$('undo').disabled)return;
 stop('已停止原试听。');state().draft=undoDraft(r(),d());point=fixedPoint(current());
 clearGrade();$('state').textContent='已撤回上一次经过或结束动作。';update();
 if($('undo').disabled)$('place').focus({preventScroll:true});
});
$('reset').addEventListener('click',()=>{
 if(queued)return;
 stop('已停止原试听。');state().draft=emptyDraft(r());point=fixedPoint(current());
 clearGrade();$('state').textContent='已回到谱的开头。';update();
});
const types={
 'backward-repeat':'反复线与已经经过的次数','first-ending':'第一次/第二次结尾','second-ending':'第一次/第二次结尾',
 'printed-return-use-second':'书面返程约定','dal-segno':'D.S. 跳回标记','take-coda-after-ds':'返程的 To Coda',
 'skip-to-coda-outbound':'首次遇到 To Coda 的处理','printed-end':'印刷终止符','missing-end':'印刷终止符',
 'route-incomplete':'后续谱面与终止符',order:'行进顺序',physical:'实际通路',
};
$('check').addEventListener('click',()=>{
 if(queued)return;
 clearGrade();const report=grade(r(),d());
 $('result').dataset.pass=String(report.pass);
 if(report.pass){
  $('result').textContent='路线符合这份谱面：已按反复结尾、返回指令与尾声完成。其他谱版仍需读其各自标记。';
  if(mode==='guide'){passed=true;$('transfer').disabled=false;}
  return;
 }
 const i=report.issue;
 $('result').textContent=d().ended?'这条路线未完全遵循谱面。':'这份路线还没有正确结束。';
 if(i){
  const category=types[i.code]??'谱面方向';
  const from=i.from==null?'':where(i.from);
  const at=Number.isInteger(i.atTick)?' · 演奏第 '+i.atTick+' 格':'';
  $('errors').append(el('li',from+at+'：核对此处的'+category+'。可撤回，也可试听已经走过的顺序。'));
 }
});
addEventListener('keydown',e=>{if(e.key==='Escape'&&(busy||queued)){e.preventDefault();if(queued)walkCancel('已取消移动，未记录新的小节。',true);else stop('已停止。',true);}});
function cancelRestore(){if(restoreFrame)cancelAnimationFrame(restoreFrame);restoreFrame=0;}
function leave(){
 cancelRestore();if(outOfView)return;const text=busy?'离开画面，试听已停止。':'尚未试听。';
 outOfView=true;stage?.suspend();walkCancel('已退出画面，保留上一个已到小节。');stop(text);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();else{outOfView=false;presentation();}});
addEventListener('pagehide',leave);
addEventListener('pageshow',()=>{outOfView=false;cancelRestore();presentation();restoreFrame=requestAnimationFrame(()=>{restoreFrame=0;if(!outOfView&&!document.hidden)reflect();});});
if(stage&&typeof IntersectionObserver==='function')new IntersectionObserver(e=>{
 const on=e.some(x=>x.isIntersecting);
 if(on===inFrame)return;inFrame=on;
 if(!on&&queued)arrive();presentation();
},{threshold:0}).observe(canvas);
point=fixedPoint(current());presentation();settings();
