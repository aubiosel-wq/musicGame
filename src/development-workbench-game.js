import {CASES,BARS,MIN,MAX,LABELS,noteName,measureView,toolEvents,writeBatch,demonstration,gradeDevelopment,developmentPlan} from './development-workbench-model.js';
import {workbenchAudio} from './development-workbench-audio.js';
import {mountWorkbench} from './development-workbench-scene.js';

const $=(id)=>document.getElementById('dw-'+id);
const canvas=$('canvas'),stage=mountWorkbench(canvas,chooseBar);
if(canvas.dataset.renderer==='unavailable'){canvas.hidden=true;$('fallback').hidden=false;}
const audio=workbenchAudio(),status=$('audio'),result=$('result'),report=$('report'),playButtons=[...document.querySelectorAll('[data-play]')];
const drafts={guided:[],transfer:[]},positions={guided:8,transfer:6};
let room=CASES.guided,controls=[],session=null,activeBar=null,token=0,raf;
const which=()=>positions[room.id],draft=()=>drafts[room.id];
const letters=['移位段','三音片段','两小节扩大','回声与收束'];
const descriptions={motif:'原动机',line:'你写的六小节旋律',stage:'你的六小节旋律和中性踏音',
  good:'完整导练示例，未写入你的手稿',short:'移植但未扩大，第四小节没有变长，第五小节空下'};

function option(value,text){
  const el=document.createElement('option');el.value=String(value);el.textContent=text;return el;
}
function buildInputs(){
  for(let midi=MIN;midi<=MAX;midi++)$('pitch').append(option(midi,noteName(midi)));
  for(let len=1;len<=8;len++)$('length').append(option(len,len+' 格'));
  for(let n=-12;n<=12;n++)$('shift').append(option(n,(n>0?'+':'')+n));
  $('shift').value='0';$('pitch').value='60';
}
function install(){
  const guided=room.id==='guided',grid=$('grid'),m=room.ticks;
  $('piece').textContent=room.title+' · '+room.key+' · '+room.meter+' · ♩ '+room.bpm;
  $('mode').textContent=guided?'01 / GUIDED DEVELOPMENT':'02 / NEW METER AND MOTIF';
  $('brief').textContent=guided?'你有一条 C 大调、4/4 的原动机。先听原型，再用旋律搬运或逐音写入来安排后五个小节。':'新的 D 大调原动机有不同音程和不同节奏，而且换成 3/4。按新的时间轨写作；没有示例或目标音格。';
  $('source').textContent='原动机（起音格 / 音高 / 时值格）：'+room.motif.map(e=>(e.at+1)+' / '+noteName(e.pitch)+' / '+e.len).join(' · ');
  $('closure').textContent='第 6 小节：第 1、2 格各写一枚末两音的回声（可按截取段的移位范围移动）。第 '+(m-2)+' 格写导音 1 格，第 '+(m-1)+' 格写高其半音的 '+noteName(room.tonic).slice(0,-1)+' 主音 2 格，可换八度。';
  $('demo').hidden=!guided;$('guided').setAttribute('aria-pressed',String(guided));$('transfer').setAttribute('aria-pressed',String(!guided));
  grid.dataset.ticks=String(m);grid.replaceChildren();controls=[];
  for(let bar=0;bar<BARS;bar++){
    const group=document.createElement('fieldset'),label=document.createElement('legend'),row=document.createElement('div');
    label.textContent='第 '+(bar+1)+' 小节 · '+LABELS[bar];group.append(label,row);grid.append(group);
    for(let step=0;step<m;step++){
      const at=bar*m+step,button=document.createElement('button'),marker=document.createElement('span'),note=document.createElement('span');
      marker.textContent=String(step+1);button.type='button';button.dataset.at=String(at);
      button.append(marker,note);row.append(button);controls.push({button,note});
      button.addEventListener('click',()=>choose(at));
    }
  }
}
function actualAt(at){
  return [...room.motif,...draft()].find(n=>n.at<=at&&at<n.at+n.len);
}
function draw(loadInputs=false){
  const at=which(),m=room.ticks,bar=Math.floor(at/m),step=at%m;
  const point=actualAt(at),locked=bar===0;
  const phrase='第 '+(bar+1)+' 小节 · 第 '+(step+1)+' 格 · '+LABELS[bar];
  $('selected').textContent=phrase+(point?' · '+noteName(point.pitch)+(point.at===at?' / '+point.len+' 格':'（持续，不起音）'):' · 留空');
  $('write').disabled=$('apply').disabled=locked;$('erase').disabled=locked||!point;
  if(loadInputs&&point?.at===at){$('pitch').value=String(point.pitch);$('length').value=String(point.len);}
  for(let i=0;i<BARS;i++){
    const row=measureView(room,draft(),i);
    for(let stepIndex=0;stepIndex<m;stepIndex++){
      const absolute=i*m+stepIndex,{button,note}=controls[absolute],cell=row.find(n=>n.step<=stepIndex&&stepIndex<n.step+n.duration),on=cell?.at===absolute;
      button.dataset.note=on?'1':'0';button.dataset.sustain=cell&&!on?'1':'0';
      button.setAttribute('aria-pressed',String(absolute===at));
      button.setAttribute('aria-label','第 '+(i+1)+' 小节 '+(stepIndex+1)+' 格，'+(cell?noteName(cell.pitch)+(on?'，起音持续 '+cell.len+' 格':'，承接前音'):'留空'));
      note.textContent=on?noteName(cell.pitch)+'·'+cell.len:cell?'续':'·';
    }
  }
  stage.render({room,draft:draft(),bar,play:activeBar});
}
function choose(at){
  if(!Number.isInteger(at)||at<0||at>=room.ticks*BARS)return;
  positions[room.id]=at;draw(true);
}
function chooseBar(bar){choose(bar*room.ticks);}
function stop(message){
  token++;audio.stop();cancelAnimationFrame(raf);session=null;activeBar=null;
  for(const button of playButtons)button.setAttribute('aria-pressed','false');
  if(message)status.textContent=message;
}
function resetReport(){
  delete result.dataset.passed;
  result.textContent='核对四段可追踪关系；不评价作品是否悦耳。';report.replaceChildren();
}
function updateDraft(notes,message){
  if(!notes){status.textContent='无法写入：音区、总长度或已有音的冲突。可换起点，或先擦掉冲突音。';return false;}
  stop();drafts[room.id]=notes;resetReport();draw();status.textContent=message;
  return true;
}
async function soundNote(event){
  const request=token;
  try{await audio.play({events:[{voice:'melody',pitch:event.pitch,when:0,span:Math.min(.74,event.len*30/room.bpm)}],duration:.8});}
  catch{if(request===token)status.textContent='音已写入。当前浏览器无法发声。';}
}
function write(){
  const at=which(),event={at,pitch:Number($('pitch').value),len:Number($('length').value)};
  if(updateDraft(writeBatch(room,draft(),[event],{replace:true}),'写入 '+noteName(event.pitch)+'，持续 '+event.len+' 格。'))soundNote(event);
}
function erase(){
  const point=actualAt(which());
  if(point&&point.at>=room.ticks)updateDraft(draft().filter(n=>n.at!==point.at),'已擦掉该音。');
}
function apply(){
  const at=which(),r=room.ticks;
  const events=toolEvents(room,{tool:$('tool').value,bar:Math.floor(at/r),step:at%r,shift:Number($('shift').value)});
  updateDraft(writeBatch(room,draft(),events),'已铺入 '+events.length+' 个音。与已有音分开保留。');
}
function negativeSample(){
  const clean=demonstration(room),m=room.ticks;
  return [...clean.filter(n=>n.at<3*m||n.at>=5*m),...toolEvents(room,{tool:'copy',bar:3})];
}
function progress(){
  if(!session)return;
  const elapsed=audio.now()-session.begin;
  if(elapsed>=session.duration){stop('试听结束。');draw();return;}
  const cursor=elapsed<0||session.demo?null:Math.min(BARS-1,Math.floor(elapsed/(session.unit*room.ticks)));
  if(cursor!==activeBar){activeBar=cursor;stage.render({room,draft:draft(),bar:Math.floor(which()/room.ticks),play:activeBar});}
  raf=requestAnimationFrame(progress);
}
async function listen(key){
  if(session?.key===key){stop('声音已停止。');draw();return;}
  stop();draw();const request=token;
  const demo=key==='good'||key==='short',notes=key==='good'?demonstration(room):key==='short'?negativeSample():draft();
  const plan=developmentPlan(room,notes,demo?'line':key);
  try{
    const response=await audio.play(plan);
    if(!response||request!==token)return;
    session={...response,key,unit:plan.unit,demo};
    status.textContent='试听：'+descriptions[key]+'。';
    for(const button of playButtons)button.setAttribute('aria-pressed',String(button.dataset.play===key));
    progress();
  }catch{if(request===token)status.textContent='无法播放声音；仍可编辑，但不能完成实际试听。';}
}
function switchRoom(key){
  if(room.id===key)return;
  stop();room=CASES[key];install();resetReport();draw(true);status.textContent='已换原动机与拍号；两份手稿独立保留。';
}
function evaluate(){
  const marks=gradeDevelopment(room,draft());
  const done=marks.rows.filter(r=>r.pitch&&r.rhythm).length;
  result.dataset.passed=String(marks.passed);
  result.textContent=(marks.passed?'连续展开通过。':'还需修订。')+' 可追踪段落 '+done+' / 4 · 自写 '+marks.notes+' 个音 · '+(marks.monophonic&&marks.ranged?'时间轴与音区有效。':'检查重叠或音区。');
  report.replaceChildren();
  for(const [i,row] of marks.rows.entries()){
    const li=document.createElement('li');
    li.textContent=letters[i]+'：'+(row.pitch?'音高关系成立':'音高关系未成立')+'；'+(row.rhythm?'起点与时值成立':'起点或时值不符')+(row.detail?'（'+row.detail+'）':'')+'。';
    report.append(li);
  }
}
$('guided').addEventListener('click',()=>switchRoom('guided'));$('transfer').addEventListener('click',()=>switchRoom('transfer'));
$('stop').addEventListener('click',()=>{stop('声音已停止。');draw();});
$('write').addEventListener('click',write);$('erase').addEventListener('click',erase);$('apply').addEventListener('click',apply);
$('submit').addEventListener('click',evaluate);$('clear').addEventListener('click',()=>updateDraft([],'已清空本轮展开段，原动机不变。'));
for(const button of playButtons)button.addEventListener('click',()=>listen(button.dataset.play));
$('grid').addEventListener('keydown',(e)=>{
  const at=Number(e.target.dataset.at),key=e.key;
  if(!Number.isInteger(at)||e.altKey||e.ctrlKey||e.metaKey||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(key))return;
  const next=Math.max(0,Math.min(BARS*room.ticks-1,at+({ArrowLeft:-1,ArrowRight:1,ArrowUp:-room.ticks,ArrowDown:room.ticks}[key])));
  e.preventDefault();choose(next);controls[next].button.focus();
});
buildInputs();install();draw(true);
