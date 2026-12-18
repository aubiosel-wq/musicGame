import {TAKE_IDS,TAKES,ROUNDS,blankPins,placePin,checkRound,compareSpans,repeatControl,msText} from './goldberg-return-model.js';
import {mountGoldberg} from './goldberg-return-scene.js';

const $=id=>document.getElementById(id), player=$('gr-play');
const evidence={guide:blankPins(),cadence:blankPins()};
const passed={guide:false,cadence:false};
const last={guide:{},cadence:{}};
let round=ROUNDS.guide, endpoint=0, repeat=true;
let scene=null, context=null, active=null, ticket=0, raf=null;
const decoded=new Map();
const tracksRoot=$('gr-track-controls');
const cardNodes=new Map();
function renderStage(){
  const cursor=active?.take&&context&&active.at!=null
    ?{take:active.take,sourceMs:active.sourceStart+(context.currentTime-active.at)*1000}:null;
  scene?.render({round,pins:evidence[round.id],playing:cursor});
}
function renderPins(){
  const rows=[];
  for(const take of TAKE_IDS){
    const t=round.tracks[take],points=evidence[round.id][take];
    const n=cardNodes.get(take);
    if(n){
      n.markers.forEach((button,i)=>{
        const places=points.flatMap((pin,end)=>pin?.mark===i?[end===0?'起点':'终点']:[]);
        button.setAttribute('aria-pressed',String(places.length>0));
        button.setAttribute('aria-label',TAKES[take].title+' '+msText(t.marks[i])+(places.length?' · '+places.join('、'):''));
      });
      n.seek.disabled=last[round.id][take]==null;
    }
    const li=document.createElement('li');
    li.textContent=TAKES[take].title+'：'+points.map((pin,i)=>(i===0?'起':'止')+' '+(pin?msText(t.marks[pin.mark]):'未放置')).join(' / ');
    rows.push(li);
  }
  $('gr-pins').replaceChildren(...rows);
  renderStage();
}
function renderTracks(){
  cardNodes.clear();
  tracksRoot.replaceChildren(...TAKE_IDS.map(take=>{
    const src=TAKES[take],t=round.tracks[take],el=document.createElement('section');
    el.className='gr-track';el.style.setProperty('--take',src.tint);
    const label=document.createElement('b');label.textContent=src.symbol+' / '+src.title;
    const range=document.createElement('p');range.className='gr-small';
    range.textContent='源时间 '+msText(t.from)+' → '+msText(t.to)+' · 全轨约 '+src.total.toFixed(1)+' 秒';
    const choices=document.createElement('div');choices.className='gr-markers';
    const markers=t.marks.map((ms,i)=>{
      const b=document.createElement('button');
      b.type='button';b.textContent=(ms/1000).toFixed(2);b.dataset.take=take;b.dataset.mark=String(i);
      b.addEventListener('click',()=>pin(take,i));
      return b;
    });
    choices.append(...markers);
    const row=document.createElement('div');row.className='gr-actions';
    const full=document.createElement('button'), seek=document.createElement('button');
    full.type=seek.type='button';full.textContent='听本段';seek.textContent='从选点试听';
    full.dataset.listen=take;seek.dataset.seek=take;
    full.addEventListener('click',()=>listen(take,false));seek.addEventListener('click',()=>listen(take,true));
    row.append(full,seek);el.append(label,range,choices,row);cardNodes.set(take,{markers,seek});return el;
  }));
}
function report(node,state,text){node.dataset.state=state;node.textContent=text;}
function renderSummary(){
  $('gr-cadence').disabled=!passed.guide;
  const terms=(passed.guide&&passed.cadence)?compareSpans(evidence.guide,evidence.cadence):null;
  $('gr-choice').disabled=$('gr-verdict').disabled=!terms;
  $('gr-summary').textContent=terms
    ?'开头：A '+msText(terms.guide.open)+' / B '+msText(terms.guide.return)+'。末尾：A '+msText(terms.cadence.open)+' / B '+msText(terms.cadence.return)+'。两个局部的长短方向反了。'
    :'通过两关后，对照两个独立的局部。';
  if(!terms){$('gr-choice').value='';report($('gr-verdict-result'),'ready','');}
}
function pin(take,index){
  const before=evidence[round.id],next=placePin(round,before,take,endpoint,index);
  if(next===before)return;
  const changed=before[take][endpoint]?.mark!==index;
  evidence[round.id]=next;last[round.id][take]=index;
  if(changed){passed[round.id]=false;report($('gr-result'),'ready','标记已放入轨道。');}
  renderPins();renderSummary();
}
function showRound(id){
  if(id==='cadence'&&!passed.guide)return;
  stop();
  round=ROUNDS[id];endpoint=0;
  document.querySelector('input[name=gr-pin][value="0"]').checked=true;
  for(const button of document.querySelectorAll('[data-round]'))button.setAttribute('aria-pressed',String(button.dataset.round===id));
  $('gr-stage-kicker').textContent='SCORE COORDINATES / '+round.number;
  $('gr-console-title').textContent=round.title;$('gr-location').textContent=round.loc;$('gr-cue').textContent=round.cue;
  $('gr-score').replaceChildren(...round.score.map(text=>{const li=document.createElement('li');li.textContent=text;return li;}));
  report($('gr-result'),'ready','');
  renderTracks();renderPins();renderSummary();
}
function stop(label='播放已停止。'){
  ticket++;
  if(raf!==null){cancelAnimationFrame(raf);raf=null;}
  const old=active;active=null;
  if(old){
    old.abort?.abort();
    for(const node of old.nodes??[]){try{node.stop();node.disconnect();}catch{}}
  }
  player.textContent=label;player.dataset.state='stopped';
  renderStage();
}
function updateCursor(stamp){
  if(!active||stamp!==ticket||document.hidden)return;
  const a=active;
  if(a.end!=null&&context.currentTime>=a.end+.035){stop('本段播放完成。');return;}
  renderStage();raf=requestAnimationFrame(()=>updateCursor(stamp));
}
function audioContext(){
  const C=window.AudioContext||window.webkitAudioContext;
  if(!C)throw new Error('No Web Audio');
  return context??=new C();
}
async function listen(take,seek){
  const t=round.tracks[take],index=last[round.id][take];
  if(seek&&index==null)return;
  const start=seek?Math.max(t.from,t.marks[index]-180):t.from;
  stop();
  const id=ticket,abort=new AbortController();active={abort,nodes:[],take};
  player.textContent='准备试听 '+TAKES[take].title+'…';player.dataset.state='loading';
  try{
    const ctx=audioContext();await ctx.resume();
    if(id!==ticket||document.hidden)return;
    let buffer=decoded.get(t.asset);
    if(!buffer){
      const response=await fetch(t.asset,{signal:abort.signal});
      if(!response.ok)throw new Error('Missing local excerpt');
      buffer=await ctx.decodeAudioData(await response.arrayBuffer());
      if(id!==ticket||document.hidden)return;
      decoded.set(t.asset,buffer);
    }
    if(id!==ticket||document.hidden)return;
    const source=ctx.createBufferSource(),offset=(start-t.from)/1000;
    source.buffer=buffer;source.connect(ctx.destination);
    const at=ctx.currentTime+.024;
    Object.assign(active,{nodes:[source],sourceStart:start,at,end:at+buffer.duration-offset});
    source.onended=()=>{if(id===ticket)stop('本段播放完成。');};
    source.start(at,offset);
    player.textContent='正在播放 '+TAKES[take].title+'（从源时间 '+msText(start)+'）';
    player.dataset.state='playing';updateCursor(id);
  }catch{
    if(id===ticket)stop('暂时无法播放该录音节选。重复对照仍可用，它不是录音替代品。');
  }
}
function showControl(){
  const plan=repeatControl(repeat);
  $('gr-repeat-on').setAttribute('aria-pressed',String(repeat));
  $('gr-repeat-off').setAttribute('aria-pressed',String(!repeat));
  $('gr-repeat-track').replaceChildren(...plan.paths.map(segment=>{const li=document.createElement('li');li.textContent=segment.toUpperCase();return li;}));
  $('gr-repeat-readout').textContent=plan.events.length+' 拍 × 每拍 '+msText(plan.beatMs)+' = '+msText(plan.totalMs)+'。改变的是经过次数，不是单拍时长。';
}
async function playControl(){
  stop();
  const id=ticket,plan=repeatControl(repeat);active={nodes:[]};
  try{
    const ctx=audioContext();await ctx.resume();if(id!==ticket||document.hidden)return;
    const t=ctx.currentTime+.028;
    for(const event of plan.events){
      const node=ctx.createOscillator(),gain=ctx.createGain(),s=t+event.atMs/1000;
      gain.gain.setValueAtTime(.0001,s);
      gain.gain.exponentialRampToValueAtTime(.13,s+.012);
      gain.gain.exponentialRampToValueAtTime(.0001,s+.31);
      node.frequency.setValueAtTime(440*2**((event.midi-69)/12),s);node.type='triangle';
      node.connect(gain).connect(ctx.destination);node.onended=()=>{try{node.disconnect();gain.disconnect();}catch{}};
      active.nodes.push(node);node.start(s);node.stop(s+.32);
    }
    active.end=t+plan.totalMs/1000;player.textContent='正在播放原创对照，拍长 0.50 秒。';
    player.dataset.state='playing';updateCursor(id);
  }catch{
    if(id===ticket)stop('此设备暂时无法播放原创对照。');
  }
}
scene=mountGoldberg($('gr-scene'),pin);if(!scene)$('gr-no-canvas').hidden=false;
document.querySelectorAll('input[name=gr-pin]').forEach(input=>input.addEventListener('change',()=>{if(input.checked)endpoint=Number(input.value);}));
document.querySelectorAll('[data-round]').forEach(button=>button.addEventListener('click',()=>showRound(button.dataset.round)));
$('gr-clear').addEventListener('click',()=>{
  evidence[round.id]=blankPins();last[round.id]={};passed[round.id]=false;
  renderPins();renderSummary();report($('gr-result'),'ready','本关标记已移除。');
});
$('gr-check').addEventListener('click',()=>{
  const r=checkRound(round,evidence[round.id]);passed[round.id]=r.pass;renderSummary();
  if(r.pass){
    report($('gr-result'),'pass','两轨均同谱位。A '+msText(r.span.open)+'，B '+msText(r.span.return)+'。'+(round.id==='guide'?'下一关改听末小节。':'两处已对齐，可核验结论。'));
  }else{
    const missing=r.issues.map(x=>TAKES[x].symbol+' '+r.check[x].flatMap((ok,i)=>ok?[]:[i===0?'起点':'终点']).join('和')).join('、');
    report($('gr-result'),'retry','再核对 '+missing+'，不能用同一时钟的数字代替同一谱位。');
  }
});
$('gr-stop').addEventListener('click',()=>stop());
$('gr-repeat-on').addEventListener('click',()=>{stop();repeat=true;showControl();});
$('gr-repeat-off').addEventListener('click',()=>{stop();repeat=false;showControl();});
$('gr-repeat-play').addEventListener('click',playControl);
$('gr-verdict').addEventListener('click',()=>{
  const terms=compareSpans(evidence.guide,evidence.cadence);
  if(!terms||!passed.guide||!passed.cadence)return;
  const qualified=$('gr-choice').value==='limited';
  report($('gr-verdict-result'),qualified?'pass':'retry',qualified
    ?'结论成立。你比较的是两个同谱位的跨度，而不是用整轨长度猜整首速度。重复次数和局部速度要分别检验。'
    :'两处匹配跨度的长短方向相反。别把全轨时长写成每一拍的速度，也不能断言每一拍相同。');
});
$('gr-choice').addEventListener('change',()=>report($('gr-verdict-result'),'ready',''));
function leaveAudio(){
  stop();
  if(context&&context.state!=='closed')void context.suspend().catch(()=>{});
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)leaveAudio();});
window.addEventListener('pagehide',leaveAudio);
showRound('guide');showControl();
player.textContent='自主播放 · 不会自动播放';
