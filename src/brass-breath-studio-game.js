import {CASES,pitchName,label,blank,applyBreath,grade,audioPlan} from './brass-breath-studio-model.js';
import {brassAudio} from './brass-breath-studio-audio.js';
import {mountBreath} from './brass-breath-studio-scene.js';
const $=(id)=>document.getElementById('bb-'+id);
const canvas=$('canvas'),stage=mountBreath(canvas,{select,cut:setCut}),result=$('result'),status=$('audio');
if(canvas.dataset.renderer==='unavailable'){canvas.hidden=true;$('fallback').hidden=false;}
const takes={guide:blank(),transfer:blank()},heard=new Set(),buttons=[],plays=[...document.querySelectorAll('[data-play]')];
const actions={baseline:'原始完整铜管句与伴奏',draft:'你的完整排练（含固定伴奏）',solo:'你的铜管声部',accomp:'固定伴奏',
  existing:'使用原有休止的完整示范',release:'提前释放句尾的完整示范'};
let room=CASES.guide,selected=0,playing=null,seq=0;
const plan=()=>takes[room.id];
const audio=brassAudio(()=>{
  const finished=playing;
  if(finished==='baseline')heard.add(room.id);
  stop(finished==='baseline'?'已完整听过本轮原句与伴奏。':'试听结束。');
});
function clear(){
  result.textContent='核对分别看时长、分句依据和入口。';delete result.dataset.pass;$('evidence').replaceChildren();
}
function make(){
  for(let i=0;i<12;i++){
    const button=document.createElement('button'),pitch=document.createElement('span'),time=document.createElement('span');
    button.type='button';button.dataset.note=String(i);button.append(pitch,time);buttons.push({button,pitch,time});$('notes').append(button);
    button.addEventListener('click',()=>select(i));
  }
}
function heading(){
  const guided=room.id==='guide';
  $('guide').setAttribute('aria-pressed',String(guided));$('transfer').setAttribute('aria-pressed',String(!guided));
  $('demos').hidden=!guided;$('work').textContent=room.title+' · '+room.bar/2+'/4 · ♩ '+room.bpm;
  $('mode').textContent=guided?'01 / GUIDED PHRASE':'02 / NEW PHRASE & ENSEMBLE ENTRY';
  $('brief').textContent=guided?'听完整的钟楼回句。保留固定合奏入口，找一处符合分句逻辑的气口；两种示范不会自动填入你的谱面。':'换一条真正不同的三拍句和伴奏。试听后在新的收尾位置作决定；这里没有预标正确音符或示范解答。';
  $('entry').textContent='固定合奏入口：'+label(room,room.entry)+' · '+pitchName(room.notes.find(n=>n.at===room.entry).pitch)+'。其上的伴奏重音始终对齐。';
}
function render(){
  const current=plan(),draft=applyBreath(room,current),picked=room.notes[selected],candidate=current.id===picked.id;
  $('selected').textContent=label(room,picked.at)+' · '+pitchName(picked.pitch)+' · 原 '+picked.len+' 格'+(candidate?' → '+draft[selected].len+' 格':'');
  for(const [i,{button,pitch,time}] of buttons.entries()){
    const original=room.notes[i],entry=original.at===room.entry;
    pitch.textContent=(entry?'入场 ':'')+pitchName(original.pitch);
    time.textContent=label(room,original.at)+' · '+draft[i].len+'格';
    button.dataset.entry=entry?'1':'0';button.setAttribute('aria-pressed',String(i===selected));
    button.setAttribute('aria-label',(entry?'固定合奏入口，':'')+label(room,original.at)+'，'+pitchName(original.pitch)+'，'+draft[i].len+' 格');
  }
  $('cut').value=String(candidate?current.cut:0);$('gap').value=String(candidate?current.breathe:1);$('reason').value=candidate?current.reason:'';
  stage.render({room,index:selected,notes:draft});
}
function stop(message){
  seq++;audio.stop();playing=null;
  for(const b of plays)b.setAttribute('aria-pressed','false');
  if(message)status.textContent=message;
}
function select(i){
  if(!room.notes[i])return;
  if(plan().id!==room.notes[i].id){
    selected=i;if(playing&&playing!=='baseline')stop();takes[room.id]={...blank(),id:room.notes[i].id};clear();
  }else selected=i;
  render();
}
function update(changes){
  if(playing&&playing!=='baseline')stop('手稿已修改，重新试听可以比较新音尾。');
  takes[room.id]={...plan(),id:room.notes[selected].id,...changes};clear();render();
}
function setCut(cut){update({cut:Math.min(cut,room.notes[selected].len-1)});}
function guideDraft(reason){
  const candidate=room.sites.find(site=>site.reason===reason);
  return {id:candidate.id,reason,cut:reason==='rest'?0:1,breathe:1};
}
async function listen(kind){
  if(playing===kind){stop('试听已停止。');return;}
  stop();const request=seq;
  const mode=kind==='existing'||kind==='release'?'draft':kind;
  const draft=kind==='existing'?guideDraft('rest'):kind==='release'?guideDraft('release'):plan();
  try{
    if(!await audio.play(audioPlan(room,draft,mode))||request!==seq)return;
    playing=kind;status.textContent='试听：'+actions[kind]+'。';
    for(const b of plays)b.setAttribute('aria-pressed',String(b.dataset.play===kind));
  }catch{if(request===seq)status.textContent='当前浏览器无法试听，本轮不计为完成。';}
}
function choose(next){
  if(next===room)return;
  stop();room=next;selected=Math.max(0,room.notes.findIndex(n=>n.id===plan().id));heading();clear();render();status.textContent='已切换；本轮为不同谱面及固定入口。';
}
function submit(){
  if(!heard.has(room.id)){result.textContent='请先完整听过这条原句和固定伴奏，再核对。';return;}
  const review=grade(room,plan());
  result.dataset.pass=String(review.passed);
  result.textContent=review.passed?'排练方案通过。':'分句尚需修改。';
  const rows=[
    ['gap','写入的气口',review.gap?'实际无声 '+review.duration+' 格，足够容纳写入的气口。':'音尾到下一起音之间没有足够连续的无声格；不要推迟后一音。'],
    ['phrase','分句依据',review.phrase?review.site:'这里的分句作用、释放或所选依据不匹配。先听句子结束处，不要为凑时间拆开长句。'],
    ['entry','固定入口',review.entry?'伴奏和铜管在原入口对齐；后面的起音与未选音的时值没有改变。':'受保护的入口和其它音必须保留原音高、起音与时值。'],
  ];
  $('evidence').replaceChildren(...rows.map(([key,title,text])=>{
    const row=document.createElement('li'),badge=document.createElement('strong');
    row.dataset.rule=key;row.dataset.pass=String(review[key]);badge.textContent=title+' · '+(review[key]?'通过':'未通过')+'。';
    row.append(badge,document.createTextNode(text));return row;
  }));
}
$('guide').addEventListener('click',()=>choose(CASES.guide));$('transfer').addEventListener('click',()=>choose(CASES.transfer));
$('stop').addEventListener('click',()=>stop('试听已停止。'));
for(const button of plays)button.addEventListener('click',()=>listen(button.dataset.play));
$('cut').addEventListener('change',()=>setCut(Number($('cut').value)));
$('gap').addEventListener('change',()=>update({breathe:Number($('gap').value)}));
$('reason').addEventListener('change',()=>update({reason:$('reason').value}));
$('submit').addEventListener('click',submit);
$('clear').addEventListener('click',()=>{stop();takes[room.id]=blank();selected=0;clear();render();});
$('notes').addEventListener('keydown',e=>{
  const i=Number(e.target.dataset.note);
  if(!Number.isInteger(i)||e.altKey||e.ctrlKey||e.metaKey||!['ArrowLeft','ArrowRight'].includes(e.key))return;
  const next=Math.max(0,Math.min(11,i+(e.key==='ArrowRight'?1:-1)));
  e.preventDefault();select(next);buttons[next].button.focus();
});
make();heading();render();
