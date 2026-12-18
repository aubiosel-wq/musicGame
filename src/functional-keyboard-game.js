import {REGISTER,EXERCISES,SLOTS,GUIDE_SAMPLE,blankLine,noteName,isBlack,pitchClass,slotRule,gradeBass,suggestedClasses,accompanimentPlan} from './functional-keyboard-model.js';
import {functionalAudio} from './functional-keyboard-audio.js';
import {mountFunctionalStage} from './functional-keyboard-scene.js';
import {melodyMarkup,melodyWords} from './functional-keyboard-notation.js';

const $=(key)=>document.getElementById('fk-'+key);
const canvas=$('canvas'),hints=$('hints'),status=$('audio'),result=$('result'),changes=$('changes');
const audio=functionalAudio(),stage=mountFunctionalStage(canvas,{note:writeNote,slot:select});
if(canvas.dataset.renderer==='unavailable'){canvas.hidden=true;$('fallback').hidden=false;}
const shortcut=['a','w','s','e','d','f','t','g','y','h','u','j'];
const drafts={guided:blankLine(),transfer:blankLine()},positions={guided:0,transfer:0};
const slots=[],keys=[],playButtons=[...document.querySelectorAll('[data-play]')];
let mode='guided',playing,request=0,raf,lastNote=null,current=null,previewTimer;
const exercise=()=>EXERCISES[mode],line=()=>drafts[mode],index=()=>positions[mode];

function setupNative(){
  for(let bar=0;bar<4;bar++){
    const group=document.createElement('fieldset'),label=document.createElement('legend'),grid=document.createElement('div');
    label.textContent='第 '+(bar+1)+' 小节';group.append(label,grid);
    for(const [i,slot] of SLOTS.entries()){
      if(slot.bar!==bar)continue;
      const button=document.createElement('button'),beat=document.createElement('span'),pitch=document.createElement('span');
      button.type='button';button.dataset.slot=String(i);beat.textContent='第 '+(slot.beat+1)+' 拍'+(slot.type==='pickup'?' · 可选':'');
      button.append(beat,pitch);button.addEventListener('click',()=>select(i));grid.append(button);slots.push({button,pitch});
    }
    $('slots').append(group);
  }
  for(let first=REGISTER[0];first<=REGISTER[1];first+=12){
    const group=document.createElement('fieldset'),label=document.createElement('legend'),grid=document.createElement('div');
    label.textContent=noteName(first)+'–'+noteName(first+11);group.append(label,grid);
    for(let pitch=first;pitch<first+12;pitch++){
      const button=document.createElement('button');
      button.type='button';button.dataset.note=String(pitch);button.dataset.dark=isBlack(pitch)?'1':'0';
      button.textContent=noteName(pitch);button.addEventListener('click',()=>writeNote(pitch));grid.append(button);keys.push(button);
    }
    $('keys').append(group);
  }
}
function setupExercise(){
  const work=exercise(),guided=mode==='guided',chart=$('melody');
  $('stage-piece').textContent=work.title+' · '+work.tonic+' · ♩ '+work.tempo;
  $('mode').textContent=guided?'01 / GUIDED HARMONY':'02 / TRANSFER HARMONY';
  $('task-title').textContent=guided?'先让低音走稳':'为另一首旋律写低音';
  $('brief').textContent=guided?'先听旋律和和声，把低音放到 I–IV⁶–V⁷–I 下。在需要转位的和弦，第一拍不能只照搬根音。':'这次换成 D 大调、不同旋律和 I–vi–V⁶–I。按和弦功能写出自己的低音，不显示候选键或示例。';
  $('guided').setAttribute('aria-pressed',String(guided));$('transfer').setAttribute('aria-pressed',String(!guided));
  $('sample').hidden=$('hint-block').hidden=!guided;
  chart.replaceChildren();
  for(const [i,bar] of work.bars.entries()){
    const block=document.createElement('div'),header=document.createElement('strong'),melody=document.createElement('p');
    block.className='fk-chart';block.dataset.bar=String(i);header.textContent=bar.symbol+' · '+bar.roman;
    melody.textContent=melodyWords(bar);block.append(header);header.insertAdjacentHTML('afterend',melodyMarkup(work,bar,i));block.append(melody);
    chart.append(block);
  }
}
function paint(){
  const draft=line(),slot=SLOTS[index()],work=exercise(),chord=work.bars[slot.bar];
  const guide=mode==='guided'&&hints.checked?suggestedClasses(work,slot):[];
  $('selection').textContent='第 '+(slot.bar+1)+' 小节 · '+chord.symbol+' · '+slotRule(slot.type)+' · '+noteName(draft[index()]);
  for(const [i,{button,pitch}] of slots.entries()){
    const cell=SLOTS[i],bar=work.bars[cell.bar];
    pitch.textContent=noteName(draft[i]);
    button.dataset.sounding=i===current?'1':'0';
    button.setAttribute('aria-pressed',String(i===index()));
    button.setAttribute('aria-label','第 '+(cell.bar+1)+' 小节 '+bar.symbol+'，'+slotRule(cell.type)+'，'+noteName(draft[i]));
  }
  const octave=Number($('octave').value);
  for(const button of keys){
    const pitch=Number(button.dataset.note),suggested=guide.includes(pitchClass(pitch)),isShortcut=pitch>=octave&&pitch<octave+12;
    button.dataset.hint=suggested?'1':'0';button.dataset.last=lastNote===pitch?'1':'0';
    button.setAttribute('aria-label','写入 '+noteName(pitch)+(suggested?'，导练候选键':''));
    if(isShortcut)button.setAttribute('aria-keyshortcuts',shortcut[pitch-octave].toUpperCase());
    else button.removeAttribute('aria-keyshortcuts');
  }
  stage.render({bars:work.bars,draft,note:lastNote,current,selected:index(),guides:guide});
}
function clearResult(){
  delete result.dataset.passed;
  result.textContent='核对将分别显示强拍、支持音、连接与音区约束。';
  changes.replaceChildren();
}
function select(i){
  if(i<0||i>=SLOTS.length)return;
  positions[mode]=i;paint();
}
function silence(message){
  request++;cancelAnimationFrame(raf);clearTimeout(previewTimer);audio.stop();
  playing=null;lastNote=null;current=null;
  for(const button of playButtons)button.setAttribute('aria-pressed','false');
  if(message)status.textContent=message;
}
async function writeNote(pitch){
  silence();const version=++request;
  line()[index()]=pitch;lastNote=pitch;
  clearResult();paint();
  try{
    if(await audio.audition(pitch)&&version===request){
      status.textContent='已写入并弹响 '+noteName(pitch)+'。';
      previewTimer=setTimeout(()=>{if(version===request){lastNote=null;paint();}},430);
    }
  }catch{
    if(version===request)status.textContent='已写入 '+noteName(pitch)+'；当前浏览器未能发声。';
  }
}
function stepPlayback(){
  if(!playing)return;
  const {start,plan}=playing,elapsed=audio.time()-start;
  if(elapsed>=plan.duration){silence('试听结束。');paint();return;}
  const event=plan.events.findLast((ev)=>ev.kind==='bass'&&ev.at<=elapsed&&elapsed<ev.at+ev.length);
  const next=event?.slot??null,note=event?.pitch??null;
  if(next!==current||note!==lastNote){current=next;lastNote=note;paint();}
  raf=requestAnimationFrame(stepPlayback);
}
async function listen(key){
  if(playing?.key===key){silence('声音已停止。');paint();return;}
  silence();const version=++request;paint();
  const sample=key==='sample';
  const draft=sample?GUIDE_SAMPLE:line();
  if(key==='bass'&&!draft.some(Number.isInteger)){status.textContent='还没有写低音。先在编写板写一个音。';return;}
  const plan=accompanimentPlan(exercise(),draft,{mode:sample?'together':key});
  try{
    const session=await audio.play(plan);
    if(!session||version!==request)return;
    playing={...session,key};
    for(const button of playButtons)button.setAttribute('aria-pressed',String(button.dataset.play===key));
    status.textContent=({reference:'试听固定旋律＋和声。',bass:'试听你写的低音。',together:'试听固定旋律、和声和你写的低音。',sample:'试听一条导练示例；未替换你的低音。'})[key];
    stepPlayback();
  }catch{if(version===request)status.textContent='音频不可用。仍可编写并用符号规则核对，不能把它当作听辨结果。';}
}
function choose(which){
  if(which===mode)return;
  silence();mode=which;hints.checked=false;setupExercise();clearResult();paint();
  status.textContent='已切换曲目。两首曲目的草稿分别保留。';
}
function remove(all=false){
  silence();if(all)line().fill(null);else line()[index()]=null;
  status.textContent=all?'已清空本曲的低音。':'已清除本格。';
  clearResult();paint();
}
function check(){
  const verdict=gradeBass(exercise(),line()),good=verdict.strong.filter(Boolean).length,support=verdict.support.filter(Boolean).length;
  const unresolved=verdict.links.filter(({state})=>state==='unresolved').length;
  const space=verdict.invalid.length+verdict.leaps.length;
  result.dataset.passed=String(verdict.passed);
  result.textContent=(verdict.passed?'核对通过。':'还需修改。')+' 第 1 拍 '+good+' / 4 · 第 3 拍 '+support+
    ' / 4 · 成功连接 '+verdict.connections+' · 未解决连接 '+unresolved+' · 音区或跳进问题 '+space+'。';
  changes.replaceChildren();
  for(const [i,ok] of verdict.strong.entries()){
    if(ok)continue;
    const bar=exercise().bars[i];
    bullet('第 '+(i+1)+' 小节第 1 拍：'+(bar.root===bar.down?'核对和弦根音。':'注意斜线后的指定低音。'));
  }
  for(const [i,ok] of verdict.support.entries())if(!ok)bullet('第 '+(i+1)+' 小节第 3 拍：核对该和弦的根音或五音。');
  if(!verdict.connections)bullet('至少写一处第 4 拍接近音，以半音或全音走向下小节的正确低音。');
  for(const {i,state} of verdict.links)if(state==='unresolved')bullet('第 '+(SLOTS[i].bar+1)+' 小节的接近音没有级进到下一小节的正确低音。');
  if(space)bullet('把超出范围的音移回 C2–B3；相邻两个响音的距离不要超过八度。');
}
function bullet(text){const li=document.createElement('li');li.textContent=text;changes.append(li);}
for(const button of playButtons)button.addEventListener('click',()=>listen(button.dataset.play));
$('stop').addEventListener('click',()=>{silence('声音已停止。');paint();});
$('guided').addEventListener('click',()=>choose('guided'));$('transfer').addEventListener('click',()=>choose('transfer'));
$('prev').addEventListener('click',()=>select((index()+SLOTS.length-1)%SLOTS.length));
$('next').addEventListener('click',()=>select((index()+1)%SLOTS.length));
$('delete').addEventListener('click',()=>remove());$('reset').addEventListener('click',()=>remove(true));
$('octave').addEventListener('change',()=>paint());hints.addEventListener('change',()=>paint());$('submit').addEventListener('click',check);
$('slots').addEventListener('keydown',(event)=>{
  if(event.key!=='ArrowRight'&&event.key!=='ArrowLeft'||event.altKey||event.metaKey||event.ctrlKey)return;
  const from=Number(event.target.dataset.slot);
  if(!Number.isInteger(from))return;
  event.preventDefault();
  const i=(from+SLOTS.length+(event.key==='ArrowRight'?1:-1))%SLOTS.length;
  select(i);slots[i].button.focus();
});
document.addEventListener('keydown',(event)=>{
  if(!$('editor').contains(document.activeElement)||event.repeat||event.ctrlKey||event.altKey||event.metaKey||event.shiftKey||event.target.closest?.('input,select,textarea,[contenteditable=true]'))return;
  const i=shortcut.indexOf(event.key.toLowerCase());
  if(i>=0){
    event.preventDefault();
    const focused=Number(document.activeElement.dataset.slot);
    if(Number.isInteger(focused)&&SLOTS[focused])positions[mode]=focused;
    writeNote(Number($('octave').value)+i);
  }
});
function pauseForExit(){
  const wasPlaying=Boolean(playing||lastNote!==null);
  silence(wasPlaying?'离开页面时试听已停止。':undefined);paint();
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseForExit();});
window.addEventListener('pagehide',pauseForExit);
setupNative();setupExercise();paint();
