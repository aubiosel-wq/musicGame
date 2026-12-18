import {CASES,MOVES,FORMATS,PROBES,blank,wrong,run,audio,pitch,displayBeat} from './evidence-rehearsal-desk-model.js';
import {mountDesk} from './evidence-rehearsal-desk-scene.js';
const $=id=>document.getElementById('er-'+id),make=(tag,t)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;return n;};
const drafts=CASES.map(blank),buttons=[];
const options={
 focus:[MOVES[6],MOVES[2],MOVES[4],MOVES[0],MOVES[5],MOVES[1],MOVES[3]].map(x=>[x.id,x.text]),
 format:['colors','rows','pitches','beats'].map(k=>[k,FORMATS[k]]),
 probe:['same','count','shadow','solo'].map(k=>[k,PROBES[k]]),
};
let i=0,out=null,unlocked=false,ctx,main,stamp=0,timer,nodes=[];
const c=()=>CASES[i],plan=()=>drafts[i];
const desk=mountDesk($('canvas'),$('fallback'),(slot,k)=>{
 if(slot==='marker')choose('marker',k/2);
 else{
  const a=options[slot],v=a.findIndex(([key])=>plan()[slot]===key);
  choose(slot,a[(v+1)%a.length][0]);
 }
});
for(let k=0;k<8;k++){
 const b=make('button',displayBeat(k/2));b.type='button';b.dataset.mark=String(k);
 b.setAttribute('aria-label',displayBeat(k/2)+' 处的谱面拍点');
 b.addEventListener('click',()=>choose('marker',k/2));
 b.addEventListener('keydown',e=>{
  if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();buttons[Math.max(0,Math.min(7,k+(e.key==='ArrowRight'?1:-1)))].focus();
 });
 $('marks').append(b);buttons.push(b);
}
for(const [field,pairs] of Object.entries(options)){
 const select=$(field);
 select.replaceChildren(new Option('待选择',''),...pairs.map(([v,t])=>new Option(t,v)));
 select.addEventListener('change',()=>choose(field,select.value));
}
function timings(notes){return notes.map(n=>pitch(n.pitch)+'：'+displayBeat(n.at)+' 起，'+displayBeat(n.at+n.dur)+' 结束');}
function prescription(c,x){
 return c.kind==='release'?'谱面要求：'+displayBeat(x.anchor)+' 至 '+displayBeat(x.end)+' 为休止。':c.kind==='tie'?
 '谱面要求：'+displayBeat(x.anchor)+' 处为延音线，不重新起音。':
 '谱面要求：'+pitch(x.pitch)+' 在 '+displayBeat(x.anchor)+' 起音。';
}
function formatList(head,notes,kind){
 const sec=make('section'),h=make('h4',head),list=make(kind==='beats'?'ol':'ul');
 if(kind==='beats')list.className='er-token';
 list.replaceChildren(...timings(notes).map(t=>make('li',t)));sec.append(h,list);return sec;
}
function workSample(container,c,x,take,kind){
 container.replaceChildren(
  make('p',prescription(c,x)),
  formatList('规定谱面事件',x.notes,kind),
  formatList('回放中的实际事件',take,kind),
 );
}
function choose(slot,v){
 const p=plan();p[slot]=slot==='marker'&&p[slot]===v?null:v;
 out=null;$('result').hidden=true;stop('方案有变化；可重新运行重试。');draw();
}
function draw(){
 const p=plan();buttons.forEach((b,k)=>b.setAttribute('aria-pressed',String(p.marker===k/2)));
 for(const field of ['focus','format','probe'])$(field).value=p[field];
 $('transfer').disabled=!unlocked;
 $('next').hidden=!(out?.pass&&i===1);$('play-retry').disabled=!out;
 const preview=$('format-preview');
 if(p.format==='rows'||p.format==='beats')workSample(preview,c(),c().base,wrong(c(),c().base),p.format);
 else if(p.format==='pitches')preview.replaceChildren(make('p','当前样张：'+c().base.notes.map(n=>pitch(n.pitch)).join('、')+'。没有拍点、休止和保持时长。'));
 else if(p.format==='colors')preview.replaceChildren(make('p','当前样张只用色块，没有文字或时间标签。'));
 else preview.replaceChildren();
 const set=[p.marker!==null,p.focus,p.format,p.probe].filter(Boolean).length;
 $('progress').textContent='方案已填写 '+set+'/4 项。';
 desk.paint(c(),p,options);
}
function reset(n){
 i=n;out=null;stop('试听原谱和第一次录音，再填写方案。');
 const s=c();
 $('title').textContent=(i?'独立案卷 '+i+'/'+(CASES.length-1):'引导案卷')+' · '+s.title+'（'+s.bpm+' BPM）';
 $('peer').textContent='虚构学习者的自述：「'+s.peer+'」';
 $('task').textContent=i?'新采样换了问题类型和位置。把动作针对到可核对的乐谱位置，然后为同样要求的未知乐句安排重试。':
 '将原谱和首录对齐；选准确拍点、一个能执行的反馈、完整记录方式，并在一段新旋律上重新采样。';
 $('guide').setAttribute('aria-pressed',String(!i));$('transfer').setAttribute('aria-pressed',String(Boolean(i)));
 $('before').open=!i;$('result').hidden=true;
 workSample($('base-sample'),s,s.base,wrong(s,s.base),'rows');draw();
}
const measureText=m=>m.error===null?'未找到要求的起音':Number(m.error.toFixed(2))+' '+m.unit;
$('run').addEventListener('click',()=>{
 const p=plan(),full=p.marker!==null&&p.focus&&p.format&&p.probe;
 if(!full){$('progress').textContent='还需补齐谱上拍点、反馈、记录方式和重试方式。';return;}
 out=run(c(),p);stop('已生成重试音频；可试听并核对事件。');
 if(!i&&out.pass)unlocked=true;
 $('head').textContent=out.pass?'证据链成立：在独立新乐句中达到目标':'暂不能以这份重试确认目标达成';
 const d=[
  [out.marker,'拍点证据：'+(out.marker?'标出谱上变化的正确位置。':'回到谱面与实际事件，检查原定的边界或起音。')],
  [out.topic,'反馈：'+(out.topic?'动作指向本案实际的音乐差异。':'所选动作没有针对已出现的差异。')],
  [out.format,'记录：'+(out.format?'更换表达方式但保留音高、拍点、时值与关键记号。':'该样张没有保留足够的时间和文字信息。')],
  [out.probe,'重试：'+(out.probe?'新乐句、同速度、没有同步提示；预备拍至开始即止。':out.same?'重复原句可记录即时改进，但不是独立新乐句。':'教师声部同步示范，即使听上去正确也不是独立证据。')],
 ];
 $('proof').replaceChildren(...d.map(([yes,t])=>make('li',(yes?'符合：':'复核：')+t)),
  make('li',c().note+' 首录 '+measureText(out.before)+'；'+(out.same?'原句再试':'新句重试')+' '+measureText(out.after)+'。'+(out.cued?' 结果含提示，不计迁移。':'')));
 workSample($('retry-sample'),c(),out.excerpt,out.take,p.format==='beats'?'beats':'rows');
 $('result').hidden=false;draw();$('head').focus({preventScroll:true});
});
$('clear').addEventListener('click',()=>{drafts[i]=blank();out=null;$('result').hidden=true;stop('方案已清空。');draw();});
$('guide').addEventListener('click',()=>{if(i){reset(0);$('title').focus();}});
$('transfer').addEventListener('click',()=>{if(!i&&unlocked){reset(1);$('title').focus();}});
$('next').addEventListener('click',()=>{if(i===1&&out?.pass){reset(2);$('title').focus();}});
try{$('mute').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* optional */}
function stop(msg){
 stamp++;clearTimeout(timer);
 for(const {o,g} of nodes){try{o.stop(ctx.currentTime);o.disconnect();g.disconnect();}catch{/* ended */}}
 nodes=[];$('stop').disabled=true;if(msg)$('audio').textContent=msg;
}
async function listen(kind){
 stop();if($('mute').checked){$('audio').textContent='已静音。';return;}
 const token=stamp;
 try{
  if(!ctx||ctx.state==='closed'){
   const Audio=window.AudioContext||window.webkitAudioContext;
   ctx=new Audio();main=ctx.createGain();main.gain.value=.77;main.connect(ctx.destination);
  }
  if(ctx.state!=='running')await ctx.resume();if(token!==stamp)return;
  const a=audio(c(),kind,out,plan()),t0=ctx.currentTime+.08;
  for(const n of a.events){
   const t=t0+n.time,end=t+n.length,o=ctx.createOscillator(),g=ctx.createGain();
   const amp=n.role==='model'?.082:n.role==='count'?.094:.17;
   o.type=n.type;o.frequency.value=n.hz;
   g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(amp,t+.009);
   g.gain.setValueAtTime(amp*.84,end-.012);g.gain.exponentialRampToValueAtTime(.0001,end);
   o.connect(g);g.connect(main);nodes.push({o,g});o.start(t);o.stop(end);
  }
  $('audio').textContent=kind==='retry'&&out.cued?'重试正在同步播放教师提示，不算独立演奏。':kind==='retry'?'正在播放模拟重试记录。':kind==='score'?'正在播放原谱的规定时序。':'正在播放第一次的虚构演奏。';
  $('stop').disabled=false;timer=setTimeout(()=>{if(token===stamp)stop('试听结束。');},(a.duration+.07)*1000);
 }catch{if(token===stamp)stop('浏览器无法播放；提供同一事件的可读记录。');}
}
for(const [id,k] of [['play-score','score'],['play-base','base'],['play-retry','retry']])$(id).addEventListener('click',()=>listen(k));
$('stop').addEventListener('click',()=>stop('已停止。'));
$('mute').addEventListener('change',()=>stop($('mute').checked?'已静音。':'已取消静音。'));
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('已离开页面，播放停止。');});
window.addEventListener('pagehide',()=>stop());
reset(0);
