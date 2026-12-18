import {BPM,ROOMS,CHAIRS,CHAIR_IDS,CUES,LEVELS,initial,normalize,check,unlocked,performance,backingAttacks,beatLabel,pitch} from './ensemble-residency-model.js';
import {mountResidency} from './ensemble-residency-scene.js';
const $=id=>document.getElementById('en-'+id),mk=(tag,t)=>{const e=document.createElement(tag);if(t!=null)e.textContent=t;return e;};
const key='overtone-ensemble-residency-v1',motion=matchMedia('(prefers-reduced-motion: reduce)');
function readTab(fallback=null){
 try{
  const s=JSON.parse(sessionStorage.getItem(key));
  const value=normalize(s?.value),valid=ROOMS.map((_,i)=>s?.valid?.[i]===true);
  const room=Math.min(Number.isInteger(s?.room)&&s.room>=0?s.room:0,unlocked(value,valid),2);
  return {value,valid,room};
 }catch{return fallback??{value:initial(),valid:[false,false,false],room:0};}
}
let {value,valid,room}=readTab();
let report=null,ctx,master,serial=0,frame=0,nodes=[],cursor=null,playing=false,playOrigin=null;
const record=()=>value[room],r=()=>ROOMS[room],roomButtons=[],cueButtons=[];
const scene=mountResidency($('canvas'),$('fallback'),(k,v)=>{
 if(k==='room')visit(v);
 else if(k==='cue'||room>0)change(k,v);
});
function keep(){try{sessionStorage.setItem(key,JSON.stringify({value,valid,room}));}catch{/* same page still works */}}
function writeOptions(){
 const allow=CHAIR_IDS.map(id=>new Option(CHAIRS[id].name,id));
 $('lead').replaceChildren(new Option('选择领奏',''),...allow);
 $('bed').replaceChildren(new Option('选择衬托',''),...CHAIR_IDS.map(id=>new Option(CHAIRS[id].name,id)));
 $('level').replaceChildren(...LEVELS.map(n=>new Option(n+'%',String(n))));
 $('ranges').replaceChildren(...CHAIR_IDS.map(id=>mk('li',CHAIRS[id].name+'：'+CHAIRS[id].range.map(pitch).join('–')+'（本场样本库）。')));
}
writeOptions();
for(const [i,s] of ROOMS.entries()){
 const b=mk('button');b.type='button';b.dataset.room=String(i);
 b.addEventListener('click',()=>visit(i));$('rooms').append(b);roomButtons.push(b);
}
for(const [i,a] of CUES.entries()){
 const n=mk('button');n.type='button';n.dataset.cue=String(a);
 n.addEventListener('click',()=>change('cue',a));
 n.addEventListener('keydown',evt=>{
  if(evt.key!=='ArrowRight'&&evt.key!=='ArrowLeft')return;
  evt.preventDefault();cueButtons[Math.max(0,Math.min(7,i+(evt.key==='ArrowRight'?1:-1)))].focus();
 });$('cues').append(n);cueButtons.push(n);
}
const legendSeat=id=>CHAIRS[id]?.name??'未分配';
function clearReport(){report=null;$('feedback').hidden=true;}
function change(k,v){
 const d=record(),next=k==='cue'&&d.cue===v?null:v;
 if(d[k]===next)return;
 stop('草稿已改变。可从当前段或全曲试听新的统一时间谱。');
 value[room]={...d,[k]:next};
 for(let i=room;i<valid.length;i++)valid[i]=false;
 clearReport();keep();paint();
}
for(const [node,k,num] of [['lead','lead',false],['bed','bed',false],['entry','inAt',true],['level','weight',true]]){
 $(node).addEventListener('change',()=>change(k,num?Number($(node).value):$(node).value));
}
function visit(i){
 if(i===room||i>Math.min(unlocked(value,valid),2))return;
 stop('已移步到下一段的同一张总谱。');room=i;clearReport();keep();setRoom();$('title').focus();
}
function word(n){return (Math.floor(n%4)+1)+(n%1?'+':'');}
const statusWords={sounding:'播放',skipped:'入场前跳过',unassigned:'未分配席位，不播放'};
function scoreLane(title,line,offset){
 const group=mk('details'),label=mk('summary',title),strip=mk('div'),grid=mk('ol');
 strip.className='en-score-strip';grid.className='en-score-text';
 for(let i=0;i<4;i++){
  const bar=mk('section'),h=mk('h4','小节 '+(offset/4+i+1));
  bar.append(h);
  for(const n of line.filter(n=>Math.floor(n.at/4)===i)){
   const m=mk('span',word(n.at)+' · '+pitch(n.midi)+' · '+n.dur+' 拍');
   const item=mk('li',beatLabel(offset+n.at)+'，'+pitch(n.midi)+'，持续 '+n.dur+' 拍。');
   if(n.status){
    const label=statusWords[n.status],badge=mk('b',label);
    m.className='en-score-attack';m.dataset.attackStatus=item.dataset.attackStatus=n.status;
    m.prepend(badge,document.createTextNode(' '));item.append(' '+label+'。');
   }
   bar.append(m);grid.append(item);
  }
  if(bar.children.length===1)bar.append(mk('span','本小节无新起音'));
  strip.append(bar);
 }
 strip.setAttribute('aria-hidden','true');group.append(label,strip,grid);return group;
}
function drawScore(){
 const {offset,melody,anchor,bed}=r(),d=record(),target=$('score'),keepOpen=[...target.querySelectorAll('details')].map(x=>x.open);
 const backing=backingAttacks(r(),d);
 target.replaceChildren(
  scoreLane('主题总谱 · '+legendSeat(d.lead),melody,offset),
  scoreLane('固定大提琴线',anchor,offset),
  scoreLane('衬托总谱 · '+legendSeat(d.bed)+' · 播放 '+backing.filter(n=>n.status==='sounding').length+'/'+bed.length+' 个起音',backing,offset)
 );
 [...target.querySelectorAll('details')].forEach((n,i)=>n.open=keepOpen[i]??i===0);
}
function setRoom(){
 const s=r(),n=s.offset/4+1;
 $('stage-title').textContent=s.stage;$('stage-tag').textContent='小节 '+n+'–'+(n+3)+' / '+BPM+' BPM';
 $('title').textContent=s.title;
 $('brief').textContent=room===0?'先对照两条谱：一开始是大提琴，长笛还没进入。将提示落在主题的第一个真实起音，不把已经响的低音当作主题。':
  room===1?'保留原有低音，给主题另选一席和准确的提示拍。给另一把乐器安排衬托，避开主题开头的第一小节并保留第 6 小节前半内的入口；相对增益保持 30%–56%。':
    '新乐句降到不同音区，必须再次换一席领奏，不能改写主题音高。重新找左侧窗口：主题先起，衬托在第 9 小节第 4 拍到第 10 小节第 2 拍之间的已有音头入场；相对增益仍为 30%–56%。';
 $('arrange').hidden=room===0;$('scene-help').textContent=room===0?
  '前排八枚拍点对应本段第一小节。铜灯是你的排练提示，不修改谱面；连排时能真实听到提示所在的拍。':
  '点谱台上的「领／衬」分派声部，点中排拍格标记提示。前沿左边放衬托入口，右边改变衬托相对增益。原生选单可直接完成同样操作。';
 $('entry').replaceChildren(...s.entry.map(n=>new Option(beatLabel(s.offset+n),String(n))));
 paint();
}
function drawScene(){
 scene.paint(room,value,Math.min(unlocked(value,valid),2),motion.matches?null:cursor);
}
function paint(){
 const s=r(),d=record(),reach=unlocked(value,valid);
 for(const [i,b] of roomButtons.entries()){
  b.textContent=(i+1)+' · '+ROOMS[i].stage+(i<reach?' · 已核对':'');
  b.disabled=i>reach;b.setAttribute('aria-pressed',String(room===i));
 }
 cueButtons.forEach((b,i)=>{
  b.textContent=word(CUES[i]);b.setAttribute('aria-label',beatLabel(s.offset+CUES[i]));
  b.setAttribute('aria-pressed',String(d.cue===CUES[i]));
 });
 $('lead').value=d.lead;$('bed').value=d.bed;$('entry').value=String(d.inAt);$('level').value=String(d.weight);
 $('draft').textContent=room===0?(d.cue===null?'尚未标记主题的第一入口。':'提示已放在 '+beatLabel(s.offset+d.cue)+'。'):
  '领奏 '+legendSeat(d.lead)+'，衬托 '+legendSeat(d.bed)+'，衬托计划从 '+beatLabel(s.offset+d.inAt)+' 开始，增益 '+d.weight+'%。';
 $('next').hidden=!(report?.pass&&room<2);
 $('timeline').replaceChildren(...ROOMS.map((s,i)=>{
  const a=value[i],n=s.offset/4+1;
  const t=mk('li',(i+1)+' · '+s.stage+'｜小节 '+n+'–'+(n+3)+'｜主题 '+legendSeat(a.lead)+'｜'+(i<reach?'已核对':'草稿'));
  if(i===room)t.setAttribute('aria-current','step');return t;
 }));
 drawScore();drawScene();
}
$('clear').addEventListener('click',()=>{
 value[room]=initial()[room];for(let i=room;i<valid.length;i++)valid[i]=false;
 clearReport();stop('已恢复本段初稿；上游其他段落保留。');keep();paint();
});
$('check').addEventListener('click',()=>{
 report=check(room,value);valid[room]=report.pass;keep();
 $('result').textContent=report.pass?(room===2?'三厅排练完成，可以连排整首曲':'本段排练通过'):'再核对这段排练的音乐条件';
 const rows=[[report.cue,'提示必须在主题的第一个实际起音，而不是低音或休止上。']];
 if(room>0)rows.push(
  [report.lead,'选择与上一段不同且覆盖本段主题音区的非固定低音席。'],
  [report.bed,'衬托须由另一席承担，音区适配且至少有三处可响的音头。'],
  [report.inAt,'衬托须在指定窗口内，落在它的实际已写起音，不把休止时点当作进场。'],
  [report.balance,'衬托合成增益须在领奏的 30%–56%；全静音与盖过领奏同样不合委托。']
 );
 $('proof').replaceChildren(...rows.map(([x,t])=>mk('li',(x?'符合：':'待核：')+t)));
 $('feedback').hidden=false;paint();$('result').focus({preventScroll:true});
});
$('next').addEventListener('click',()=>{if(report?.pass&&room<2)visit(room+1);});
try{$('mute').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* no storage */}
function syncTransport(){
 const dockButton=$('dock-stop'),keepFocus=document.activeElement===dockButton;
 $('dock').hidden=!playing&&!keepFocus;
 document.body.classList.toggle('en-docked',!$('dock').hidden);
 dockButton.textContent=playing?'停止演奏':'已停止';
 dockButton.setAttribute('aria-disabled',String(!playing));
 $('stop').disabled=!playing;
}
function stop(msg){
 const hadNativeFocus=document.activeElement===$('stop');
 serial++;cancelAnimationFrame(frame);
 for(const {o,g} of nodes){try{o.stop(ctx.currentTime);o.disconnect();g.disconnect();}catch{/* ended or closed */}}
 nodes=[];cursor=null;playing=false;syncTransport();drawScene();
 if(hadNativeFocus)playOrigin?.focus({preventScroll:true});
 if(msg)$('audio').textContent=msg;
}
function oscillator(n,base,hz,gain,type){
 const a=base+n.time,end=a+n.length,o=ctx.createOscillator(),g=ctx.createGain();
 o.type=type;o.frequency.value=hz;
 g.gain.setValueAtTime(.0001,a);g.gain.linearRampToValueAtTime(gain,a+Math.min(.018,n.length*.24));
 g.gain.setValueAtTime(gain*.78,end-Math.min(.034,n.length*.25));g.gain.exponentialRampToValueAtTime(.0001,end);
 o.connect(g);g.connect(master);nodes.push({o,g});o.start(a);o.stop(end);
}
async function play(selection){
 stop();playOrigin=selection==='all'?$('all'):$('play');
 if($('mute').checked){$('audio').textContent='已静音。';return;}
 const s=serial;
 try{
  if(!ctx||ctx.state==='closed'){
   const Audio=window.AudioContext||window.webkitAudioContext;
   ctx=new Audio();master=ctx.createGain();master.gain.value=.71;master.connect(ctx.destination);
  }
  if(ctx.state!=='running')await ctx.resume();if(s!==serial)return;
  const a=performance(value,selection),time=ctx.currentTime+.084;
  for(const n of a.events){
   oscillator(n,time,n.hz,n.gain,n.type);
   if(n.mix)oscillator(n,time,n.hz*2,n.gain*n.mix,'sine');
  }
  const contrast=a.events.some(n=>n.unsupported);
  $('audio').textContent=(selection==='all'?'按总谱顺序连排十二小节。':'正在演奏本段，金色短点击是你的提示。')+(contrast?' 超出样本设定的音仍作草稿示意，不算合法配法。':'');
  playing=true;syncTransport();
  function tick(){
   if(s!==serial||!playing)return;
   const n=(ctx.currentTime-time)/a.beat;
   if(n*a.beat>=a.duration){stop('排练播放结束。');return;}
   if(!motion.matches&&n>=0){cursor={beat:a.start+n,room:Math.min(2,Math.floor((a.start+n)/16))};drawScene();}
   frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
 }catch{if(s===serial)stop('浏览器无法开始试听；总谱与判断仍可使用。');}
}
$('play').addEventListener('click',()=>play(room));$('all').addEventListener('click',()=>play('all'));
$('stop').addEventListener('click',()=>stop('已停止。'));
$('dock-stop').addEventListener('click',()=>{if(playing)stop('已停止。');});
$('dock-stop').addEventListener('focusout',()=>setTimeout(syncTransport,0));
document.addEventListener('keydown',event=>{
 if(!playing||event.key!=='Escape'||event.defaultPrevented||event.isComposing||
    event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||
    event.target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="combobox"],dialog,[role="dialog"],[popover]')||
    document.querySelector('dialog[open],[aria-modal="true"]:not([hidden])'))return;
 event.preventDefault();stop('已停止。');
});
$('mute').addEventListener('change',()=>stop($('mute').checked?'已静音。':'已取消静音。'));
motion.addEventListener?.('change',drawScene);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('离开页面，已暂停演奏。');});
window.addEventListener('pagehide',()=>stop());
window.addEventListener('pageshow',event=>{
 if(!event.persisted)return;
 const before={value,valid,room},restored=readTab(before);
 if(JSON.stringify(before)===JSON.stringify(restored))return;
 stop('已返回，并恢复此标签页最新的排练。');clearReport();
 ({value,valid,room}=restored);setRoom();
});
setRoom();
