import {
  STUDY, noteName, noteChoices, countSlots, cantusAt, isStrong, isConsonant,
  intervalName, assessCounterpoint, playbackPlan, transferQueue,
} from './counterpoint-gallery-model.js';
import { mountCounterpointScene } from './counterpoint-gallery-scene.js';

const $=(id)=>document.getElementById('cp-'+id);
const playButtons=[...document.querySelectorAll('[data-play]')];
const modeButtons=[...document.querySelectorAll('[data-mode]')];
const seed=[55,52,53,53,55,null,59,59,60];
const partNames={cantus:'固定声部',upper:'我的声部',both:'双声部'};
const descriptions={
  blank:'尚未选音。',
  'out-of-range':'这个音不在本题的音域或调内。',
  crossing:'上声部须高于固定声部；避免同度叠合或越过低声部。',
  opening:'开端需要上方的纯五度或纯八度。',
  'final-octave':'终音需要在固定声部上方纯八度。',
  cadence:'终音须以级进进入，并与固定声部最后的变化反向。',
  'large-leap':'这条高声部相邻两音的跳进超过纯五度。',
  strong:'强拍的纵向音程需要协和。',
  parallel:'相邻强拍出现同向平行五度或八度。检查两个声部的前后走向。',
  weak:'不协和弱拍须在前后协和强拍之间，同方向两次级进。',
  'missing-passing':'还没有受控的不协和经过音。请在一处弱拍展示它。',
};
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
let mode='practice', exercise=STUDY, line=seed.slice(), selected=5, grade=null;
let passedPractice=false, practiceLine=seed.slice(), transfers=[], lastTicket='', transferDraft=null;
let context=null, active=null, nextPlay=0, frame=0, canvas=null;
let markedBeat=-1;

function make(tag,properties={}) {
  const element=document.createElement(tag);
  for(const [key,value] of Object.entries(properties)){
    if(key==='text')element.textContent=value;
    else element.setAttribute(key,value);
  }
  return element;
}
function scene() {
  canvas?.render({item:exercise,line,selected,beat:markedBeat,feedback:grade,reducedMotion:reduce.matches});
}
function buildEditor() {
  const options=noteChoices(exercise);
  const sections=Array.from({length:exercise.cantus.length},(_,bar)=>{
    const section=make('fieldset',{class:'cp-bar','data-bar':bar});
    section.append(make('legend',{text:'第 '+(bar+1)+' 小节'}));
    section.append(make('p',{text:'固定声部 '+noteName(exercise.cantus[bar],exercise)}));
    const entries=make('div');
    for(let tick=0;tick<(bar===exercise.cantus.length-1?1:2);tick++){
      const at=bar*2+tick, beat=tick?'弱拍':at===countSlots(exercise)-1?'终音':'强拍';
      const id='cp-note-'+at;
      const label=make('label',{for:id,'data-slot':at});
      label.append(make('span',{text:beat}));
      const select=make('select',{id,'aria-label':'第 '+(bar+1)+' 小节 '+beat+' 高声部','data-note':at});
      select.append(make('option',{value:'',text:'—'}));
      for(const midi of options)select.append(make('option',{value:midi,text:noteName(midi,exercise)}));
      select.value=line[at]??'';
      select.addEventListener('change',()=>place(at,select.value===''?null:Number(select.value)));
      select.addEventListener('focus',()=>{if(selected!==at){selected=at;refresh();}});
      label.append(select);entries.append(label);
    }
    section.append(entries);
    return section;
  });
  $('beats').replaceChildren(...sections);
}
function refresh() {
  const reveal=mode==='practice'||grade!==null;
  $('key').textContent=exercise.key+' / 2 : 1';
  $('inspect-text').textContent=(() => {
    const number=Math.floor(selected/2)+1, kind=isStrong(selected)?'强拍':'弱拍';
    const pitch=line[selected], low=cantusAt(exercise,selected), span='第 '+number+' 小节 · '+kind+' · 固定 '+noteName(low,exercise);
    if(pitch===null)return span+' · 你的声部未选择。';
    const d=pitch-low;
    return span+' · 高声部 '+noteName(pitch,exercise)+(reveal
      ? ' · '+intervalName(d)+(d<=0?' / 需要声部分离':isConsonant(d)?' / 协和':' / 不协和')
      : '。独立写作中，不在提交前提示音程归类。');
  })();
  for(const slot of $('beats').querySelectorAll('[data-slot]')){
    const index=Number(slot.dataset.slot);
    const select=slot.querySelector('select');
    select.value=line[index]??'';
    slot.dataset.active=String(selected===index);
    slot.dataset.error=String(Boolean(grade?.problems.some(problem=>problem.index===index)));
  }
  for(const bar of $('beats').querySelectorAll('[data-bar]')){
    bar.dataset.playing=String(markedBeat>=0&&Math.floor(markedBeat/2)===Number(bar.dataset.bar));
  }
  scene();
}
function stageMount(){
  canvas=mountCounterpointScene($('canvas'),(i,pitch)=>place(i,pitch));
  $('canvas').hidden=!canvas.available;
  $('fallback').hidden=canvas.available;
}
function setPlayState(part=null) {
  for(const button of playButtons)button.setAttribute('aria-pressed',String(button.dataset.play===part));
  $('stop').disabled=!part;
}
function stopPlay(message='') {
  nextPlay++;
  cancelAnimationFrame(frame);
  markedBeat=-1;
  if(active&&context) {
    const current=context.currentTime;
    const {master,nodes}=active;
    master.gain.cancelScheduledValues(current);
    master.gain.setTargetAtTime(0,current,.012);
    for(const node of nodes)try{node.stop(current+.065);}catch{}
    setTimeout(()=>master.disconnect(),100);
    active=null;
  }
  setPlayState();
  if(message)$('play-status').textContent=message;
  refresh();
}
async function play(part){
  if(active?.part===part){stopPlay('已停止播放。');return;}
  stopPlay();
  const plan=playbackPlan(exercise,line,part);
  if(!plan.events.length){$('play-status').textContent='高声部尚无音符；先在工作台选音。';return;}
  const token=++nextPlay;
  try{
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)throw new Error('Web Audio not available');
    context??=new Audio({latencyHint:'interactive'});
    if(context.state!=='running')await context.resume();
    if(token!==nextPlay||document.hidden)return;
    if(context.state!=='running')throw new Error('Audio suspended');
    const master=context.createGain();
    master.gain.value=.54;master.connect(context.destination);
    const channels={};
    for(const label of ['cantus','upper']){
      const node=context.createStereoPanner?.()??context.createGain();
      if(node.pan)node.pan.value=label==='cantus'?-.26:.26;
      node.connect(master);channels[label]=node;
    }
    const begin=context.currentTime+.12;
    const nodes=[];
    active={part,master,nodes};
    for(const event of plan.events){
      const start=begin+event.beat*plan.step;
      const seconds=event.beats*plan.step;
      const base=440*2**((event.midi-69)/12);
      const levels=event.part==='cantus'?[[1,.18,'sine'],[2,.035,'sine']]:[[1,.135,'triangle'],[2,.022,'sine']];
      for(const [multiple,level,type] of levels){
        const oscillator=context.createOscillator(), g=context.createGain();
        oscillator.type=type; oscillator.frequency.value=base*multiple;
        g.gain.setValueAtTime(.0001,start);
        g.gain.exponentialRampToValueAtTime(level,start+.026);
        g.gain.exponentialRampToValueAtTime(level*.53,start+seconds*.49);
        g.gain.exponentialRampToValueAtTime(.0001,start+seconds*.98);
        oscillator.connect(g).connect(channels[event.part]);
        oscillator.addEventListener('ended',()=>{oscillator.disconnect();g.disconnect();},{once:true});
        oscillator.start(start);oscillator.stop(start+seconds);
        nodes.push(oscillator);
      }
    }
    setPlayState(part);
    $('play-status').textContent='正在播放：'+partNames[part]+'。固定声部每小节一个长音，高声部每小节两次落点。';
    const tick=()=>{
      if(token!==nextPlay)return;
      const elapsed=context.currentTime-begin;
      if(elapsed>=plan.duration){stopPlay('播放完毕。');return;}
      const next=Math.min(countSlots(exercise)-1,Math.floor(elapsed/plan.step));
      if(next!==markedBeat&&next>=0){markedBeat=next;refresh();}
      frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
  }catch{
    if(token===nextPlay)stopPlay('无法播放。音高、音程和规则检查仍可使用。');
  }
}
function place(index,pitch){
  if(!Number.isInteger(index)||index<0||index>=line.length)return;
  if(pitch!==null&&!noteChoices(exercise).includes(pitch))return;
  selected=index;
  line[index]=pitch;grade=null;
  if(active) stopPlay('已停止，以便编辑声部。');
  $('result').hidden=true;
  $('next').hidden=true;
  $('status').textContent='已改写：第 '+(Math.floor(index/2)+1)+' 小节 · '+(pitch===null?'空位':noteName(pitch,exercise))+'。';
  refresh();
}
function freshTransfer(){
  if(!transfers.length){
    transfers=transferQueue();
    if(transfers[0].id===lastTicket)[transfers[0],transfers[1]]=[transfers[1],transfers[0]];
  }
  const item=transfers.shift();lastTicket=item.id;
  transferDraft={item,notes:Array(countSlots(item)).fill(null)};
  return transferDraft;
}
function selectMode(next){
  if(!['practice','transfer'].includes(next)||next==='transfer'&&!passedPractice)return;
  if(mode==='practice')practiceLine=line;
  else if(transferDraft)transferDraft.notes=line;
  stopPlay();
  mode=next;grade=null;
  if(next==='practice'){exercise=STUDY;line=practiceLine;selected=5;}
  else{const draft=transferDraft??freshTransfer();exercise=draft.item;line=draft.notes;selected=0;}
  for(const button of modeButtons)button.setAttribute('aria-pressed',String(button.dataset.mode===mode));
  $('job').textContent=(next==='practice'?'调校工单 / ':'独立写作 / ')+exercise.id.toUpperCase();
  $('title').textContent=exercise.title;
  $('brief-body').textContent=next==='practice'
    ? '修复第 3 小节弱拍的断桥。听固定声部与现有高声部，再补一个经过音。其他音也可以改写。'
    : '这是不同的固定声部。写出一条符合本关规则的九音高声部，可以试听；提交前不显示协和提示、示范或答案。';
  $('hint').hidden=next!=='practice';
  $('result').hidden=true;$('next').hidden=true;
  $('status').textContent=next==='practice'?'先试听或编辑，再验收。':'独立写作已开始。先试听固定声部，再填写你的轨迹。';
  buildEditor();refresh();
}
function score(){
  grade=assessCounterpoint(exercise,line);
  if(grade.pass&&mode==='practice'){passedPractice=true;$('transfer').disabled=false;}
  $('result').hidden=false;
  $('result').dataset.state=grade.pass?'pass':'retry';
  $('result-title').textContent=grade.pass?'规则验收通过':'核对下面的落点';
  const items=grade.pass
    ? [make('li',{text:'已验证受控的不协和弱拍：'+grade.passing.map(i=>'第 '+(Math.floor(i/2)+1)+' 小节').join('、')+'。'}),
       make('li',{text:'这是一条合规写法，并非唯一解。用「合听」继续比较旋律走向。'})]
    : grade.problems.map(p=>make('li',{text:(p.index===null?'':('第 '+(Math.floor(p.index/2)+1)+' 小节 '+(isStrong(p.index)?'强拍':'弱拍')+'：'))+descriptions[p.code]}));
  $('errors').replaceChildren(...items);
  $('next').hidden=mode!=='transfer'||!grade.pass;
  $('status').textContent=grade.pass
    ? mode==='practice'?'练习通过。独立写作已解锁。':'本条独立写作通过。可以切换不同的固定声部。'
    : '还未通过。每一项问题独立列出，改写后重新验收。';
  refresh();
  $('result-title').focus({preventScroll:true});
}
for(const button of playButtons)button.addEventListener('click',()=>play(button.dataset.play));
for(const button of modeButtons)button.addEventListener('click',()=>selectMode(button.dataset.mode));
$('stop').addEventListener('click',()=>stopPlay('已停止播放。'));
$('grade').addEventListener('click',score);
$('reset').addEventListener('click',()=>{
  if(mode==='practice'){line=seed.slice();}
  else{line=Array(countSlots(exercise)).fill(null);transferDraft.notes=line;}
  selectMode(mode);
});
$('next').addEventListener('click',()=>{
  stopPlay();
  mode='practice';line=practiceLine;
  freshTransfer();selectMode('transfer');
  $('note-0')?.focus();
});
reduce.addEventListener?.('change',refresh);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(active||nextPlay)){stopPlay('离开时已停止播放。');}});
window.addEventListener('pagehide',()=>{stopPlay();canvas?.dispose();});
window.addEventListener('pageshow',event=>{if(event.persisted){stageMount();refresh();}});
stageMount();
selectMode('practice');
