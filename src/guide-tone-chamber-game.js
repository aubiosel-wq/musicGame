import {REGISTER,GUIDE,TRANSFER,DEMOS,nameOf,pc,inRange,roleOf,blankDraft,gradeGuides,gradeHearing,guideTonePlan} from './guide-tone-chamber-model.js';
import {chamberAudio} from './guide-tone-chamber-audio.js';
import {mountGuideStage} from './guide-tone-chamber-scene.js';

const $=(id)=>document.getElementById('gt-'+id);
const canvas=$('canvas'),audio=chamberAudio(),pitchControl=$('pitch'),hints=$('hints'),result=$('result'),feedback=$('feedback'),status=$('audio');
const stage=mountGuideStage(canvas,{choose,write});
if(canvas.dataset.renderer==='unavailable'){canvas.hidden=true;$('fallback').hidden=false;}
const drafts={guided:blankDraft(),transfer:blankDraft()},focuses={guided:{col:0,voice:0},transfer:{col:0,voice:0}};
let room=GUIDE,sequence=0,playing=null,frame,playColumn=null;
const buttons=[],tracks=[...document.querySelectorAll('[data-play]')],heard=new Set();
const chosen=()=>focuses[room.id],line=()=>drafts[room.id],listeners=['低声部','高声部'];
const partNames={bass:'低音独听',low:'你的低声部',high:'你的高声部',together:'给定低音与两条内声部',guideClose:'近距离示例',guideWide:'大跳示例',A:'盲听 A',B:'盲听 B'};
const samples={guideClose:DEMOS.guideClose,guideWide:DEMOS.guideWide,A:DEMOS.transferA,B:DEMOS.transferB};
const stems={bass:['bass'],low:['low'],high:['high'],together:['bass','low','high']};
const spelling=(pitch)=>nameOf(pitch,room.flat);
const roleName=(r)=>r==='third'?'三音':'七音';
const opposite=(r)=>r==='third'?'seventh':'third';

function makeEditor(){
  for(let col=0;col<3;col++){
    const set=document.createElement('fieldset'),label=document.createElement('legend'),wrap=document.createElement('div');
    set.append(label,wrap);$('cells').append(set);buttons[col]={label,voices:[]};
    for(let voice=0;voice<2;voice++){
      const btn=document.createElement('button'),label=document.createElement('span'),name=document.createElement('span');
      btn.type='button';btn.dataset.col=String(col);btn.dataset.voice=String(voice);label.textContent=listeners[voice];
      btn.append(label,name);wrap.append(btn);buttons[col].voices.push({btn,name});
      btn.addEventListener('click',()=>choose(col,voice));
    }
  }
  const blank=document.createElement('option');blank.value='';blank.textContent='未写音高';pitchControl.append(blank);
  for(let pitch=REGISTER[0];pitch<=REGISTER[1];pitch++){
    const opt=document.createElement('option');opt.value=String(pitch);pitchControl.append(opt);
  }
}
function setup(){
  const guided=room.id==='guided',chart=$('chart');
  $('title').textContent=room.name;$('mode').textContent=guided?'01 / GUIDED VOICE LEADING':'02 / HELD-OUT VOICING';
  $('brief').textContent=guided?'每个和弦都要有三音和七音。第一和弦的上下顺序可自选，连接下一个和弦时交换角色而不是交换声部。':'换成 E♭ 大调和新的低音节奏。指定第一和弦低声部担任七音，高声部担任三音。完成盲听后可用自己的音区布局写出同样节省移动的线条。';
  $('teach').hidden=!guided;$('compare').hidden=guided;
  $('guided').setAttribute('aria-pressed',String(guided));$('transfer').setAttribute('aria-pressed',String(!guided));
  chart.replaceChildren();
  for(const [i,chord] of room.chords.entries()){
    const card=document.createElement('div'),label=document.createElement('strong'),root=document.createElement('span'),tones=document.createElement('span');
    label.textContent=chord.symbol+' · '+chord.roman;
    root.textContent='给定低音 '+spelling(chord.bass);card.append(label,root);
    if(guided){
      tones.textContent='三音 '+spelling(chord.third+60).slice(0,-1)+' · 七音 '+spelling(chord.seventh+60).slice(0,-1);
      card.append(tones);
    }
    chart.append(card);
    buttons[i].label.textContent=chord.symbol;
  }
}
function guides(){
  if(room.id!=='guided'||!hints.checked)return null;
  const first=line()[0],base=roleOf(room.chords[0],first[0])??(roleOf(room.chords[0],first[1])?opposite(roleOf(room.chords[0],first[1])):'third');
  return room.chords.map((_,i)=>{
    const low=i%2===0?base:opposite(base);
    return [low,opposite(low)];
  });
}
function draw(){
  const pick=chosen(),draft=line(),chord=room.chords[pick.col],roles=guides();
  const expect=roles?.[pick.col][pick.voice];
  $('selection').textContent=chord.symbol+' · '+listeners[pick.voice]+' · '+spelling(draft[pick.col][pick.voice])+(expect?' · 导练角色 '+roleName(expect):'');
  for(const [col,{voices}] of buttons.entries())for(const [voice,{btn,name}] of voices.entries()){
    const value=draft[col][voice];
    name.textContent=spelling(value);btn.setAttribute('aria-pressed',String(pick.col===col&&pick.voice===voice));
    btn.setAttribute('aria-label',room.chords[col].symbol+'，'+listeners[voice]+'，'+spelling(value));
  }
  pitchControl.value=String(draft[pick.col][pick.voice]??'');
  for(const option of pitchControl.options){
    if(option.value==='')continue;
    const pitch=Number(option.value);
    const suggested=expect&&pc(pitch)===chord[expect];
    option.dataset.hint=suggested?'1':'0';
    option.textContent=spelling(pitch)+(suggested?' · 导练'+roleName(expect):'');
  }
  stage.render({room,draft,selected:pick,play:playColumn,guides:roles?.map(col=>col.map(roleName))});
}
function clearFeedback(){
  result.textContent='结果会分别检查和弦音、声部连接与实际移动距离。';delete result.dataset.passed;
  feedback.replaceChildren();
}
function stop(message){
  sequence++;audio.stop();cancelAnimationFrame(frame);
  playing=null;playColumn=null;
  for(const button of tracks)button.setAttribute('aria-pressed','false');
  if(message)status.textContent=message;
}
function choose(col,voice){
  if(!room.chords[col]||(voice!==0&&voice!==1))return;
  focuses[room.id]={col,voice};draw();
}
async function write(pitch,preview=true){
  if(!inRange(pitch))return;
  stop();const {col,voice}=chosen(),token=sequence;
  line()[col][voice]=pitch;clearFeedback();draw();
  if(!preview)return;
  try{
    const started=await audio.play({events:[{pitch,voice:voice===0?'low':'high',at:0,len:.52}],duration:.52});
    if(started&&token===sequence)status.textContent='已写入并弹响 '+spelling(pitch)+'。';
  }catch{if(token===sequence)status.textContent='已写入 '+spelling(pitch)+'；当前浏览器未能发声。';}
}
function deletePitch(){
  stop();const {col,voice}=chosen();line()[col][voice]=null;
  clearFeedback();draw();status.textContent='已清除本格。';
}
function nextPitch(amount){
  const {col,voice}=chosen(),pitch=line()[col][voice],base=inRange(pitch)?pitch:62;
  write(Math.min(REGISTER[1],Math.max(REGISTER[0],base+amount)));
}
function track(){
  if(!playing)return;
  const age=audio.now()-playing.start;
  if(age>=playing.duration){
    const done=playing.key;
    if(done==='A'||done==='B')heard.add(done);
    stop((done==='A'||done==='B'?'已完整听完 '+done+'。':'试听结束。'));draw();return;
  }
  const next=playing.hidden||age<0?null:Math.min(2,Math.floor(age/(room.beat*3)));
  if(next!==playColumn){playColumn=next;draw();}
  frame=requestAnimationFrame(track);
}
async function listen(key){
  if(playing?.key===key){stop('声音已停止。');draw();return;}
  stop();draw();const token=sequence,source=samples[key]??line();
  const plan=guideTonePlan(room,source,stems[key]??['bass','low','high']);
  if(!plan.events.length){status.textContent='这个声部还未写音高。';return;}
  try{
    const session=await audio.play(plan);
    if(!session||token!==sequence)return;
    playing={...session,key,hidden:key==='A'||key==='B'||key==='guideClose'||key==='guideWide'};
    for(const button of tracks)button.setAttribute('aria-pressed',String(button.dataset.play===key));
    status.textContent='正在播放：'+partNames[key]+'。';track();
  }catch{if(token===sequence)status.textContent='当前浏览器无法发声。可继续核对书写，但无法核对听辨。';}
}
function setRoom(next){
  if(next===room)return;
  stop();room=next;hints.checked=false;setup();clearFeedback();draw();
  status.textContent='已切换调性，两份草稿分开保留。';
}
function submit(){
  const marks=gradeGuides(room,line()),roles=marks.voicings.filter(v=>v.distinct).length,placements=marks.voicings.filter(v=>v.ranged&&v.shape&&v.rootAbove&&v.orientation).length;
  const links=marks.moves.filter(v=>v.linked).length;
  result.dataset.passed=String(marks.passed);
  result.textContent=(marks.passed?'声部核对通过。':'声部还需修改。')+' 三音＋七音 '+roles+' / 3 · 音域、间距与起始排列 '+placements+' / 3 · 同一声部角色连接 '+links+' / 2 · 总移动 '+(marks.total??'未完成')+(marks.total===null?'':' 半音')+'。'+
    (roles===3&&placements===3&&links===2?' 本关最少为 '+marks.min+' 个半音。':'');
  feedback.replaceChildren();
  for(const [i,mark] of marks.voicings.entries()){
    if(!mark.distinct)note(room.chords[i].symbol+'：需要一条声部是三音，另一条是七音。');
    if(!mark.shape||!mark.ranged)note(room.chords[i].symbol+'：保持低声部在下，两声部距离 3–12 个半音。');
    if(!mark.orientation)note('迁移第一和弦的低声部必须是七音。');
  }
  for(const [i,move] of marks.moves.entries()){
    if(move.linked)note(room.chords[i].symbol+' → '+room.chords[i+1].symbol+'：低声部 '+move.distances[0]+' / 高声部 '+move.distances[1]+' 个半音。');
    else if(marks.voicings[i].ok&&marks.voicings[i+1].ok)note(room.chords[i].symbol+' → '+room.chords[i+1].symbol+'：同一条线连接不同角色（三转七、七转三）。');
  }
}
function note(text){const li=document.createElement('li');li.textContent=text;feedback.append(li);}

pitchControl.addEventListener('change',()=>pitchControl.value===''?deletePitch():write(Number(pitchControl.value)));
$('down').addEventListener('click',()=>nextPitch(-1));$('up').addEventListener('click',()=>nextPitch(1));$('clear').addEventListener('click',deletePitch);
$('submit').addEventListener('click',submit);hints.addEventListener('change',draw);
$('stop').addEventListener('click',()=>{stop('声音已停止。');draw();});
$('guided').addEventListener('click',()=>setRoom(GUIDE));$('transfer').addEventListener('click',()=>setRoom(TRANSFER));
for(const track of tracks)track.addEventListener('click',()=>listen(track.dataset.play));
$('cells').addEventListener('keydown',(event)=>{
  const col=Number(event.target.dataset.col),voice=Number(event.target.dataset.voice),dir=event.key;
  if(!Number.isInteger(col)||!Number.isInteger(voice)||event.altKey||event.ctrlKey||event.metaKey||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(dir))return;
  const c=Math.max(0,Math.min(2,col+(dir==='ArrowLeft'?-1:dir==='ArrowRight'?1:0)));
  const v=dir==='ArrowUp'?1:dir==='ArrowDown'?0:voice;
  event.preventDefault();choose(c,v);buttons[c].voices[v].btn.focus();
});
$('ear-submit').addEventListener('click',()=>{
  const guess=document.querySelector('input[name="gt-ear"]:checked')?.value,checked=gradeHearing([...heard],guess);
  const node=$('ear');
  if(!checked){delete node.dataset.passed;node.textContent='请完整听完 A 与 B，并选出移动较少的一段。';return;}
  node.dataset.passed=String(checked.passed);
  node.textContent=checked.passed?'听辨通过：这段用了更少的总移动。':'不完全相符。试着各自追踪高声部与低声部，有一段额外换了八度。';
});
document.querySelectorAll('input[name="gt-ear"]').forEach(input=>input.addEventListener('change',()=>{$('ear').textContent='';delete $('ear').dataset.passed;}));
makeEditor();setup();draw();
