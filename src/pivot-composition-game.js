import {CASES,MIN,MAX,LABELS,ROMAN,pitchName,blankDraft,gradeComposition,identify,analysisName,modelDraft,compositionPlan} from './pivot-composition-model.js';
import {pivotAudio} from './pivot-composition-audio.js';
import {mountPivot} from './pivot-composition-scene.js';

const $=(id)=>document.getElementById('pc-'+id);
const canvas=$('canvas'),stage=mountPivot(canvas,{select,write});
if(canvas.dataset.renderer==='unavailable'){canvas.hidden=true;$('fallback').hidden=false;}
const audio=pivotAudio(),pitches=$('pitch'),result=$('result'),musicStatus=$('audio');
const playButtons=[...document.querySelectorAll('[data-play]')],labels=['低','中','高'];
const drafts={guided:blankDraft(),transfer:blankDraft()},positions={guided:{index:0,voice:0},transfer:{index:0,voice:0}};
let room=CASES.guided,nodes=[],playing=null,phase=null,seq=0,raf;
const draft=()=>drafts[room.id],spot=()=>positions[room.id];
const name=(pitch)=>pitchName(pitch,room.flat);
const listening={bass:'固定低音，含原调引入和后六格',combined:'你的三个独立声部加固定低音',
  secure:'第一次到达之后，再以新调结束',brief:'前半相同，第二次不满足本工单的确认条件'};
const option=(value,label)=>Object.assign(document.createElement('option'),{value:String(value),textContent:label});

function layout(){
  const guided=room.id==='guided',all=$('bass'),board=$('board');
  $('work').textContent=room.title+' · '+room.home.name+' → '+room.target.name;
  $('mode').textContent=guided?'01 / GUIDED MODULATION':'02 / WRITE OVER A NEW BASS';
  $('brief').textContent=guided?'先听 A 大调原调引入。后六格在同一固定低音上各写三枚音，使和弦真正改变功能。导练对比不替你填音。':'原调、目标调、实际低音和和声时长都换了。分析 E♭ 大调到 B♭ 大调；试听只播放给定低音或你实际写下的声部，不给答案布局。';
  $('guided').setAttribute('aria-pressed',String(guided));$('transfer').setAttribute('aria-pressed',String(!guided));$('comparison').hidden=!guided;
  all.replaceChildren();
  for(const [i,pitch] of room.bass.entries()){
    const el=document.createElement('div'),title=document.createElement('strong');
    title.textContent=i<2?i===0?'原调 V⁷':'原调 I':String(i-1).padStart(2,'0')+' '+LABELS[i-2];
    el.dataset.lock=i<2?'1':'0';el.append(title,document.createTextNode(name(pitch)));all.append(el);
  }
  board.replaceChildren();nodes=[];
  for(let i=0;i<6;i++){
    const set=document.createElement('fieldset'),head=document.createElement('legend'),label=document.createElement('p'),row=document.createElement('div');
    head.textContent='第 '+(i+1)+' 格 · '+LABELS[i];
    const voices=[];
    for(let voice=0;voice<3;voice++){
      const button=document.createElement('button'),rank=document.createElement('span'),pitch=document.createElement('span');
      button.type='button';button.dataset.slot=String(i);button.dataset.voice=String(voice);
      rank.textContent=labels[voice]+'声部';button.append(rank,pitch);row.append(button);
      button.addEventListener('click',()=>select(i,voice));voices.push({button,pitch});
    }
    set.append(head,label,row);board.append(set);nodes.push({label,voices});
  }
  pitches.replaceChildren(option('','未写音'));
  for(let pitch=MIN;pitch<=MAX;pitch++)pitches.append(option(pitch,name(pitch)));
  for(const id of ['old','new'])$(id).replaceChildren(option('','请选择'),...ROMAN.map((label,degree)=>option(degree,label)));
}
function describe(){
  const current=draft(),selected=spot(),chords=[];
  for(const [i,{label,voices}] of nodes.entries()){
    const bass=room.bass[i+2],assessment=identify(room,bass,current.upper[i]),display=analysisName(room,bass,assessment.recognized);
    chords.push(assessment.recognized);
    label.textContent='给定低音 '+name(bass)+' · 当前 '+display;
    for(const [v,{button,pitch}] of voices.entries()){
      const value=current.upper[i][v];
      pitch.textContent=name(value);button.setAttribute('aria-pressed',String(selected.index===i&&selected.voice===v));
      button.setAttribute('aria-label','第 '+(i+1)+' 格 '+LABELS[i]+'，'+labels[v]+'声部，'+name(value));
    }
  }
  const pitch=current.upper[selected.index][selected.voice];
  pitches.value=String(pitch??'');$('erase').disabled=pitch===null;
  $('picked').textContent='第 '+(selected.index+1)+' 格 · '+labels[selected.voice]+'声部 · '+name(pitch)+' · 低音 '+name(room.bass[selected.index+2]);
  $('old').value=String(current.roles[0]??'');$('new').value=String(current.roles[1]??'');
  stage.render({room,draft:current,index:selected.index,voice:selected.voice,chords,play:phase});
}
function select(index,voice){
  if(index<0||index>5||voice<0||voice>2)return;
  positions[room.id]={index,voice};describe();
}
function stop(message=null){
  seq++;audio.stop();cancelAnimationFrame(raf);playing=null;phase=null;
  for(const b of playButtons)b.setAttribute('aria-pressed','false');
  if(message)musicStatus.textContent=message;
}
function clearResult(){
  result.textContent='核对实音和低音、共用和弦身份、新调是否确认。';delete result.dataset.passed;$('details').replaceChildren();
}
async function write(pitch,preview=true){
  if(pitch!==null&&(!Number.isInteger(pitch)||pitch<MIN||pitch>MAX))return;
  stop();const {index,voice}=spot(),token=seq;
  draft().upper[index][voice]=pitch;clearResult();describe();
  if(pitch===null){musicStatus.textContent='已清除该声部。';return;}
  if(!preview)return;
  try{
    const e={at:0,length:.44,pitch,part:'upper'+voice};
    if(await audio.play({events:[e],duration:.47})&&token===seq)musicStatus.textContent='已写入并弹响 '+name(pitch)+'。';
  }catch{if(token===seq)musicStatus.textContent='已写入 '+name(pitch)+'；当前浏览器无法发声。';}
}
function progress(){
  if(!playing)return;
  const time=audio.now()-playing.begin;
  if(time>=playing.duration){stop('试听结束。');describe();return;}
  const sample=playing.isDemo?null:playing.bass.findLast(e=>e.at<=time);
  const index=sample?.slot??null;
  if(index!==phase){phase=index;describe();}
  raf=requestAnimationFrame(progress);
}
async function listen(key){
  if(playing?.key===key){stop('声音已停止。');describe();return;}
  stop();describe();const mark=seq,isDemo=key==='secure'||key==='brief';
  const plan=compositionPlan(room,isDemo?modelDraft(room,{brief:key==='brief'}):draft(),key==='bass'?'bass':'combined');
  try{
    const session=await audio.play(plan);
    if(!session||mark!==seq)return;
    playing={...session,key,isDemo,bass:plan.events.filter(e=>e.part==='bass')};
    for(const b of playButtons)b.setAttribute('aria-pressed',String(b.dataset.play===key));
    musicStatus.textContent='试听：'+listening[key]+'。';progress();
  }catch{if(mark===seq)musicStatus.textContent='无法播放当前合成声音；仍可填写并核对实际音符。';}
}
function switchScene(next){
  if(room===next)return;
  stop();room=next;layout();clearResult();describe();musicStatus.textContent='已切换题目，两份手稿各自保留。';
}
function movePitch(n){
  const {index,voice}=spot(),p=draft().upper[index][voice]??[58,65,72][voice];
  write(Math.max(MIN,Math.min(MAX,p+n)));
}
function check(){
  const read=gradeComposition(room,draft()),marks=read.typed;
  result.dataset.passed=String(read.passed);
  result.textContent=(read.passed?'转调工单通过。':'尚有条件未通过。')+' '+Object.values(marks).filter(Boolean).length+' / 3。';
  const notWorking=read.rows.flatMap((row,i)=>row.ok?[]:[i+1]).join('、');
  const role=read.actualRoles?.map(n=>ROMAN[n]).join(' → ');
  const phrases=[
    ['chordBass','实音与固定低音',marks.chordBass?'六格都构成完整和弦，且上方声部在允许音域内。':'检查格 '+notWorking+' 的音高、低音兼容性或声部间距。'],
    ['pivot','共用和弦身份',marks.pivot?'同一和弦在两调分别是 '+role+'。':
      !read.identity?'整组三和弦须在两调都成立，只共享一枚音不够。':!read.suitable?'本关要求原调的主功能家族接新调属前功能。':'音响可作共用和弦，但你写的两边根音级数不匹配。'],
    ['arrival','新调到达与确认',marks.arrival?'先到达，再用属前、属七、主和弦完成确认；两条倾向音均到位。':
      (read.first?'第一次到达成立；':'首次到达未成立；')+(read.confirm?'第二次确认成立。':'第二次确认不成立。')+
      (!read.secondMotion.leading||!read.secondMotion.seventh?'复核最后属七的导音与七音是否沿同一声部各走一步。':'')],
  ];
  $('details').replaceChildren(...phrases.map(([type,title,desc])=>{
    const li=document.createElement('li'),heading=document.createElement('strong');
    li.dataset.type=type;li.dataset.pass=String(marks[type]);heading.textContent=title+' · '+(marks[type]?'通过':'待修改')+'。';
    li.append(heading,document.createTextNode(desc));return li;
  }));
}
$('guided').addEventListener('click',()=>switchScene(CASES.guided));$('transfer').addEventListener('click',()=>switchScene(CASES.transfer));
for(const b of playButtons)b.addEventListener('click',()=>listen(b.dataset.play));
$('stop').addEventListener('click',()=>{stop('已停止试听。');describe();});
pitches.addEventListener('change',()=>write(pitches.value===''?null:Number(pitches.value)));
$('down').addEventListener('click',()=>movePitch(-1));$('up').addEventListener('click',()=>movePitch(1));$('erase').addEventListener('click',()=>write(null));
for(const [i,key] of ['old','new'].entries())$(key).addEventListener('change',()=>{
  const value=$(key).value;draft().roles[i]=value===''?null:Number(value);clearResult();describe();
});
$('submit').addEventListener('click',check);$('reset').addEventListener('click',()=>{
  stop();drafts[room.id]=blankDraft();clearResult();describe();musicStatus.textContent='已清空本轮声部与级数标注。';
});
$('board').addEventListener('keydown',e=>{
  const i=Number(e.target.dataset.slot),voice=Number(e.target.dataset.voice);
  if(e.altKey||e.ctrlKey||e.metaKey||!Number.isInteger(i)||!Number.isInteger(voice)||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
  const next=Math.max(0,Math.min(5,i+(e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0)));
  const nextVoice=Math.max(0,Math.min(2,voice+(e.key==='ArrowUp'?1:e.key==='ArrowDown'?-1:0)));
  e.preventDefault();select(next,nextVoice);nodes[next].voices[nextVoice].button.focus();
});
layout();describe();
