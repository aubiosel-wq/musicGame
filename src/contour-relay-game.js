import {awardShowcase,restoreShowcase} from './showcase-journey-bridge.js';
import {CASES,IDS,DIRECTIONS,audio,grade,intervalSeries} from './contour-relay-model.js';
import {mountRelay} from './contour-relay-scene.js';
const $=id=>document.getElementById('cr-'+id);
const mk=(tag,t)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;return n;};
const symbols={1:'↑',0:'＝','-1':'↓'};
const firstByBank=new Map();
let index=0,id='R',edge=0,marks={},heard=new Set(),score=null,won=false,unlocked=false;
let ac,master,serial=0,raf=0,nodes=[];
const c=()=>CASES[index];
const scene=mountRelay($('canvas'),$('fallback'),{select,change:setDir});
try{$('mute').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* settings unavailable */}
const notify=s=>{$('audio').textContent=s;};
function stop(s){
  serial++;cancelAnimationFrame(raf);raf=0;
  for(const {o,g} of nodes){try{o.stop(ac?.currentTime||0);}catch{/* ended */}try{o.disconnect();g.disconnect();}catch{/* partial startup */}}
  nodes=[];$('stop').disabled=true;if(s)notify(s);
}
async function init(){
  const Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx)throw Error('unsupported');
  if(!ac||ac.state==='closed'){ac=new Ctx();master=ac.createGain();master.gain.value=.8;master.connect(ac.destination);}
  if(ac.state!=='running')await ac.resume();
  if(ac.state!=='running')throw Error('not running');
}
function playTone(e,start){
  const o=ac.createOscillator(),g=ac.createGain();o.type=e.timbre;o.frequency.value=e.hz;
  g.gain.setValueAtTime(.0001,start);g.gain.linearRampToValueAtTime(.154,start+.017);
  g.gain.exponentialRampToValueAtTime(.092,start+e.dur*.64);
  g.gain.exponentialRampToValueAtTime(.0001,start+e.dur);
  o.connect(g);g.connect(master);nodes.push({o,g});o.start(start);o.stop(start+e.dur+.004);
}
async function listen(ids,two=null){
  stop();
  if($('mute').checked){notify('本场已静音；试听不会被计入。');return;}
  const version=serial;
  try{await init();}catch{if(version===serial)notify('无法启动音频；仍可编辑，但不会计入听觉实验。');return;}
  if(version!==serial)return;
  let offset=0;const samples=[],groups=[],t0=ac.currentTime+.075;
  for(const row of ids){
    const take=audio(c(),row,two),tail=take.at(-1),end=offset+tail.at+tail.dur;
    samples.push(...take.map(v=>({...v,at:v.at+offset})));groups.push({row,start:offset,end});offset=end+.34;
  }
  try{for(const item of samples)playTone(item,t0+item.at);}catch{stop('音频无法播放，未计入试听。');return;}
  $('stop').disabled=false;notify(two===null?'正在准备试听三轨中的选择。':'正在单听 '+ids[0]+' 的第 '+(two+1)+' 对。');
  let prev=null;
  function tick(){
    if(version!==serial)return;
    const time=ac.currentTime-t0;
    if(two===null)for(const g of groups)if(time>=g.end&&!heard.has(g.row)){heard.add(g.row);progress();}
    const active=groups.find(g=>time>=g.start&&time<g.end)?.row;
    if(two===null&&active&&prev!==active){prev=active;notify('正在听 '+active+'。画面不会画出答案。');}
    if(time>=groups.at(-1).end+.035){stop(two===null?'完整播放结束。':'两音播放结束，可再重听。');return;}
    raf=requestAnimationFrame(tick);
  }
  raf=requestAnimationFrame(tick);
}
function clearReview(){
  score=null;won=false;$('feedback').hidden=true;$('next').hidden=true;
}
function select(which,i){
  id=which;edge=i;redraw();
}
function setDir(d){
  marks[id][edge]=d;clearReview();redraw();
}
const laneButtons=IDS.map(row=>{
  const b=mk('button',row==='R'?'R 参考':row);b.type='button';
  b.addEventListener('click',()=>select(row,0));$('lanes').append(b);return b;
});
const edges=Array.from({length:5},(_,i)=>{
  const b=mk('button');b.type='button';b.dataset.edge=String(i);b.addEventListener('click',()=>select(id,i));
  b.addEventListener('keydown',e=>{
    if(e.key==='ArrowUp'||e.key==='ArrowDown'||e.key==='0'){
      e.preventDefault();select(id,i);setDir(e.key==='0'?0:e.key==='ArrowUp'?1:-1);
    }else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();const n=Math.max(0,Math.min(4,i+(e.key==='ArrowRight'?1:-1)));select(id,n);edges[n].focus();
    }
  });
  $('edges').append(b);return b;
});
for(const b of document.querySelectorAll('[data-dir]'))b.addEventListener('click',()=>setDir(Number(b.dataset.dir)));
function progress(){
  const n=IDS.reduce((sum,row)=>sum+marks[row].filter(v=>v!==null).length,0);
  $('submit').disabled=n!==15||heard.size!==3||!$('match').value;
  $('progress').textContent='已接 '+n+'/15 段；已完整听过 '+heard.size+'/3 条。'+($('match').value?'已选候选。':'尚未选择候选。');
}
function redraw(){
  scene.paint({marks,id,edge});
  laneButtons.forEach((b,j)=>b.setAttribute('aria-pressed',String(IDS[j]===id)));
  edges.forEach((b,i)=>{
    const d=marks[id][i];b.replaceChildren(mk('small',(i+1)+'→'+(i+2)),mk('strong',d===null?'＋':symbols[d]));
    b.setAttribute('aria-pressed',String(i===edge));b.setAttribute('aria-label',id+' 第 '+(i+1)+' 对：'+(d===null?'未接':DIRECTIONS[d]));
  });
  $('active').textContent='正在编辑 '+ id+' · 第 '+(edge+1)+' 个音到第 '+(edge+2)+' 个音。';
  progress();
}
function enter(i){
  stop('两个候选的起点、末音、首个音程、节奏和音色相同。');
  index=i;id='R';edge=0;marks=Object.fromEntries(IDS.map(x=>[x,Array(5).fill(null)]));heard=new Set();
  $('match').value='';clearReview();
  $('title').textContent=(i===0?'校准中继':'独立换音区 '+i+'/'+(CASES.length-1))+' · '+c().name;
  $('task').textContent=i===0?'先听参考 R，再听候选 A、B。两音只需判断谁更高或是否相等，无需知道音名。连上三条缆线后再选哪条与参考一致。':
    '本组换了音区、节奏或音色。A、B 仍有相同首末音、首个音程和节奏；只有内部的相邻方向可以支持结论。';
  $('coach').setAttribute('aria-pressed',String(i===0));$('transfer').setAttribute('aria-pressed',String(i>0));$('transfer').disabled=!unlocked;
  redraw();
}
for(const r of IDS)$('play-'+r.toLowerCase()).addEventListener('click',()=>listen([r]));
$('group').addEventListener('click',()=>listen(IDS));
$('pair').addEventListener('click',()=>listen([id],edge));
$('stop').addEventListener('click',()=>stop('已停止，未播完的轨道不会计为已听。'));
$('mute').addEventListener('change',()=>stop($('mute').checked?'已静音。':'已取消静音。'));
$('match').addEventListener('change',()=>{clearReview();progress();});
$('clear').addEventListener('click',()=>{
  stop();for(const r of IDS)marks[r].fill(null);$('match').value='';clearReview();redraw();
});
$('coach').addEventListener('click',()=>{if(index)enter(0);});
$('transfer').addEventListener('click',()=>{if(!index&&unlocked)enter(1);});
$('next').addEventListener('click',()=>{if(won&&index<CASES.length-1){enter(index+1);$('title').focus({preventScroll:true});}});
$('submit').addEventListener('click',()=>{
  if($('submit').disabled)return;
  score=grade(c(),marks,$('match').value);won=score.passed;
  if(won&&index>0)awardShowcase('contour-relay');
  if(won&&!index){unlocked=true;$('transfer').disabled=false;}
  $('next').hidden=!(won&&index>0&&index<CASES.length-1);
  const total=IDS.reduce((out,key)=>out+score.by[key].score,0);
  if(!firstByBank.has(index))firstByBank.set(index,total);
  $('result').textContent=(won?'三轨方向与候选都配上了':'分别核对方向与匹配')+
    (index?' · 首次方向 '+firstByBank.get(index)+'/15':'');
  if(index>0&&!won){stop('本轮需重新完整试听。');heard.clear();progress();}
  $('proof').replaceChildren(...IDS.map(r=>{
    const row=score.by[r],bad=row.checks.flatMap((v,i)=>v?[]:[i+1]);
    if(index>0&&!won)return mk('li',r+'：不公布当前逐行分数或正确走向。');
    return mk('li',r+'：'+row.score+'/5。正确方向 '+row.target.map(v=>symbols[v]).join(' ')+(bad.length?'；重听第 '+bad.join('、')+' 对。':'。'));
  }));
  if(index>0&&!won)$('intervals').textContent='独立回合尚未通过。复核前须完整重听三条；保留首次方向总分，不显示答案或变化的分项扣分。';
  else {
    const sizes=r=>intervalSeries(c().offsets[r]).map(n=>n>0?'+'+n:String(n)).join('、');
    $('intervals').textContent='候选 '+c().good+' 与 R 方向相同。'+(score.exact?'这一例连半音距离也相同，是实际的整段移调。':
      '这一例的半音距离并不相同，不是严格的逐音等距移调。')+' R 的半音变化：'+sizes('R')+'；'+c().good+' 的变化：'+sizes(c().good)+'。音程步幅不计分。';
  }
  $('feedback').hidden=false;$('result').focus({preventScroll:true});
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
window.addEventListener('pagehide',()=>stop());
enter(0);

restoreShowcase('contour-relay',{beforeLeaving:()=>stop('已停止。未播完的轨道不会计为已听。')});
