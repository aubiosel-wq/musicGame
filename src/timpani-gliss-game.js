import {GLISS_CASES,emptyGlissDraft,demoGlissDraft,glissPlan,gradeGliss} from './timpani-gliss-model.js';
import {timpaniGlissAudio} from './timpani-gliss-audio.js';
import {mountTimpaniGliss} from './timpani-gliss-scene.js';

const $=id=>document.getElementById('tgl-'+id);
const kinds={gliss:'一击连滑',silent:'止音后重击',step:'一击跳音'};
const drafts={guide:emptyGlissDraft(),transfer:emptyGlissDraft()};
const exercise=$('exercise'),canvas=$('canvas'),status=$('status'),clock=$('clock');
const focus=$('open'),oldStop=document.getElementById('tcd-stop'),muted=document.getElementById('tcd-muted');
const legacyTransport='#tcd-reference,#tcd-draft-audio,#tcd-drum-audio';
const reduced=matchMedia('(prefers-reduced-motion: reduce)'),forced=matchMedia('(forced-colors:active)');
let mode='guide',arm='start',request=0,owner=null,session=null,frame=0,stamp=-1;
const selected=()=>GLISS_CASES[mode],draft=()=>drafts[mode];
const yes=(node,active)=>node.setAttribute('aria-pressed',String(active));
const pitchName=(midi)=>selected().pitchOptions.find(p=>p.midi===midi)?.note??'—';
const tickLabel=t=>'第 '+t+' 格';
const audio=timpaniGlissAudio(()=>quiet('音频时钟暂停。已停止滑音试听。',true));
const scene=mountTimpaniGliss(canvas,{
  onTick:tick=>edit(arm==='end'?'endTick':'startTick',tick),
  onPitch:midi=>edit('stopMidi',midi),
});
function clearGrade(){
  delete $('result').dataset.pass;
  $('result').textContent='核对草稿不等于验证真人演奏。';
  $('checks').replaceChildren();
}
function controls(){
  const d=draft(),c=selected();
  for(const node of exercise.querySelectorAll('[data-tgl-case]'))yes(node,node.dataset.tglCase===mode);
  for(const node of exercise.querySelectorAll('[data-tgl-mode]'))yes(node,node.dataset.tglMode===d.mode);
  for(const node of exercise.querySelectorAll('[data-tgl-arm]'))yes(node,node.dataset.tglArm===arm);
  $('start').value=d.startTick??'';$('end').value=d.endTick??'';$('pitch').value=d.stopMidi??'';
  const plan=glissPlan(c,d);
  const empty=[d.startTick,d.endTick,d.stopMidi,d.mode].some(v=>v===null);
  const warn=empty?'。未写全，只保留开头一击':'。移动窗交叉或不合规则，只保留开头一击';
  $('written').textContent='草稿：'+(d.mode?kinds[d.mode]:'未选连法')+'；起点 '+(d.startTick??'—')+' · 终点 '+(d.endTick??'—')+' 格；终音 '+pitchName(d.stopMidi)+(plan.travel?'。':warn+'。');
  $('check').disabled=empty;
}
function render(position=null){
  if(exercise.hidden||canvas.hidden)return;
  const current=session?.draft??draft(),plan=session?.plan??glissPlan(selected(),current);
  scene.render({exercise:selected(),draft:current,arm,plan,position});
}
function presentation(){
  const hidden=forced.matches||canvas.dataset.tglRenderer==='unavailable';
  canvas.hidden=hidden;$('fallback').hidden=!hidden;
  render();
}
function quiet(notice='',returnFocus=false){
  request++;audio.stop();session=null;cancelAnimationFrame(frame);frame=0;stamp=-1;
  if(owner){
    yes(owner,false);
    if(returnFocus&&document.activeElement===$('stop'))owner.focus({preventScroll:true});
  }
  owner=null;$('stop').disabled=true;clock.textContent='等候试听';
  if(notice)status.textContent=notice;
  render();
}
function edit(key,value){
  if(exercise.hidden||draft()[key]===value)return;
  if(owner)quiet('草稿改变，原试听停止。',true);
  draft()[key]=value;
  controls();clearGrade();render();
}
function options(el,empty,list){
  el.replaceChildren(new Option(empty,''),...list.map(([value,label])=>new Option(label,String(value))));
}
function select(which){
  quiet();mode=which;arm='start';
  const c=selected();
  $('bowl').textContent=c.drumLabel;
  $('case').textContent=c.title;
  $('brief').textContent='固定在第 '+c.strikeTick+' 格击奏 '+pitchName(c.sourceMidi)+'。在 '+c.startTick+'–'+c.endTick+
    ' 格内一次连续滑到 '+pitchName(c.targetMidi)+'，中途不能止音或重击。每格 '+Math.round(c.tickSeconds*1000)+' 毫秒。';
  options($('start'),'选择起点',c.startOptions.map(t=>[t,tickLabel(t)]));
  options($('end'),'选择终点',c.endOptions.map(t=>[t,tickLabel(t)]));
  options($('pitch'),'选择终音',c.pitchOptions.map(({midi,note})=>[midi,note]));
  $('demos').hidden=which!=='guide';
  status.textContent='草稿与示例分开；试听不会改写工单。';
  controls();clearGrade();render();
}
function playbackFrame(){
  if(!session)return;
  const pos=audio.time()-session.start;
  if(pos>session.plan.duration+.035){quiet('本段试听结束。',true);return;}
  const tick=Math.max(-1,Math.floor(pos/selected().tickSeconds));
  const nextStamp=Math.floor(pos/(reduced.matches?.17:.043));
  if(nextStamp!==stamp){
    stamp=nextStamp;
    const traveling=session.plan.travel&&session.plan.travel.start<=pos&&pos<session.plan.travel.end;
    const sounding=session.plan.voices.some(v=>v.at<=pos&&pos<v.end);
    clock.textContent=pos<0?'等候起奏':tickLabel(tick)+' · '+(traveling?'踏板移动'+(sounding?'、有声':'、无声'):sounding?'鼓面仍响':'无声');
    render(reduced.matches?null:pos<0?null:pos);
  }
  frame=requestAnimationFrame(playbackFrame);
}
async function play(button){
  const demo=button.dataset.tglDemo;
  if(exercise.hidden||(demo&&mode!=='guide'))return;
  if(button===owner){quiet('已停止滑音试听。',true);return;}
  if(!oldStop.disabled)oldStop.click();
  quiet();
  if(muted.checked){status.textContent='本页已静音；仍可按草稿核对。';return;}
  const rev=request,d=demo?demoGlissDraft(selected(),demo):{...draft()},plan=glissPlan(selected(),d);
  owner=button;yes(owner,true);$('stop').disabled=false;status.textContent='正在启动滑音试听……';
  try{
    const playing=await audio.play(plan);
    if(!playing||request!==rev||exercise.hidden)return;
    session={...playing,plan,draft:d};
    status.textContent=demo?'正在试听导练对照：'+kinds[demo]+'。草稿未变。':plan.travel?'正在试听草稿中的真实踏板、击奏和止音事件。':'窗口或条件未写好，只试听固定的开头一击。';
    playbackFrame();
  }catch{
    if(request===rev)quiet('音频未能开启。仍可查看并核对时间线，不记作已听。',true);
  }
}
function check(){
  const result=gradeGliss(selected(),draft());
  $('result').dataset.pass=String(result.passed);
  $('result').textContent=result.passed?'通过 · 一击连续滑到指定终音。':'还需调整 · 分别核对终音、窗口、击奏和持续。';
  $('checks').replaceChildren(...result.checks.map(({id,pass,label,detail})=>{
    const li=document.createElement('li');li.dataset.check=id;li.dataset.pass=String(pass);
    li.textContent=(pass?'通过：':'待调整：')+label+(!pass&&detail?'。'+detail:'');return li;
  }));
  $('result').focus({preventScroll:true});
}
function open(){
  if(!oldStop.disabled)oldStop.click();
  exercise.hidden=false;focus.setAttribute('aria-expanded','true');
  presentation();$('title').focus();
}
function close(){
  quiet();exercise.hidden=true;focus.setAttribute('aria-expanded','false');focus.focus();
}
focus.addEventListener('click',()=>exercise.hidden?open():close());
$('close').addEventListener('click',close);
$('play').addEventListener('click',e=>play(e.currentTarget));
$('stop').addEventListener('click',()=>quiet('已停止滑音试听。',true));
$('check').addEventListener('click',check);
$('reset').addEventListener('click',()=>{drafts[mode]=emptyGlissDraft();quiet('已清空本轮。');controls();clearGrade();render();});
for(const node of exercise.querySelectorAll('[data-tgl-case]'))node.addEventListener('click',()=>select(node.dataset.tglCase));
for(const node of exercise.querySelectorAll('[data-tgl-mode]'))node.addEventListener('click',()=>edit('mode',node.dataset.tglMode));
for(const node of exercise.querySelectorAll('[data-tgl-demo]'))node.addEventListener('click',()=>play(node));
for(const node of exercise.querySelectorAll('[data-tgl-arm]'))node.addEventListener('click',()=>{arm=node.dataset.tglArm;controls();render();});
for(const [id,key] of [['start','startTick'],['end','endTick'],['pitch','stopMidi']]){
  $(id).addEventListener('change',e=>edit(key,e.currentTarget.value===''?null:Number(e.currentTarget.value)));
}
document.addEventListener('click',e=>{
  if(owner&&e.target.closest?.(legacyTransport))quiet('回到原工作台，滑音试听已停止。');
},true);
muted.addEventListener('change',()=>{if(owner&&muted.checked)quiet('已静音，滑音试听已停止。',true);});
addEventListener('keydown',e=>{if(e.key==='Escape'&&owner){e.preventDefault();quiet('已停止滑音试听。',true);}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&owner)quiet('离开页面，滑音试听已停止。');});
addEventListener('pagehide',()=>{if(owner)quiet();});
forced.addEventListener?.('change',presentation);
reduced.addEventListener?.('change',()=>{stamp=-1;render();});
select('guide');
