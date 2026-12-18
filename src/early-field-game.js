import { LABS, WALLS, WALL_INFO, TREATMENTS, startDraft, calculate, grade, listenPlan } from './early-field-model.js';
import { scheduleField } from './early-field-audio.js';
import { fieldScene } from './early-field-scene.js';
const by=k=>document.querySelector('#ef-'+k);
const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const option=(name,v)=>{const n=node('option',name);n.value=v;return n;};
const time=seconds=>(seconds*1000).toFixed(2);
const display=x=>x.toFixed(3);
const canvas=by('canvas'),renderer=fieldScene(canvas,cycle,chooseSeat);
const buttons=[...document.querySelectorAll('[data-play]')],controls=new Map();
let key='guide',lab=LABS[key],draft=startDraft(lab),focus='all',stats,context,playback=null,arming=false,token=0;
const focusButtons=new Map();
canvas.hidden=!renderer;by('fallback').hidden=!!renderer;
function visual(){
  const selectRows=by('paths').querySelectorAll('tr');
  for(const tr of selectRows)tr.classList.toggle('ef-focus',focus!=='all'&&tr.dataset.path===focus);
  for(const [id,b] of focusButtons)b.setAttribute('aria-pressed',String(focus===id));
  renderer?.update({lab,draft,stats,focus});
}
function metrics(){
  stats=calculate(lab,draft);
  const baseline=calculate(lab,startDraft(lab));
  const figures=[
    ['直达首到',time(stats.direct.arrival)+' ms','本房基准 '+time(baseline.direct.arrival)+' ms'],
    ['最强早到幅度比',display(stats.maxEarly),'0–'+lab.earlyMs+' ms（相对直达）'],
    ['合计反射 / 直达',display(stats.wet),'孤立路径能量比的平方根'],
    ['处理用量',stats.budget+' / '+lab.budget,'处理点'],
  ];
  by('readings').replaceChildren(...figures.map(([title,value,unit])=>{
    const box=node('div',title);
    box.append(node('strong',value),node('small',unit));return box;
  }));
  by('paths').replaceChildren(...[stats.direct,...stats.echoes].map(e=>{
    const tr=node('tr'),th=node('th',e.id==='direct'?'直达声':WALL_INFO[e.id]);th.scope='row';
    tr.dataset.path=e.id;
    tr.append(th,node('td',e.range.toFixed(2)),node('td',time(e.delay)),node('td',display(e.relative)));return tr;
  }));
  by('phases').textContent='以直达为参考的理想相位合成：'+stats.response.map(r=>r.hz+' Hz '+(r.db>0?'+':'')+r.db.toFixed(1)+' dB').join('；')+'。';
  visual();
}
function resetResult(){by('result').hidden=true;by('result').removeAttribute('data-pass');}
function changed(){
  stop('方案改变。重新试听可比较新的路径。');
  resetResult();metrics();
}
function chooseSeat(i){
  if(!lab.seats[i]||draft.seat===i)return;
  draft={...draft,seat:i};
  for(const b of by('seats').children)b.setAttribute('aria-pressed',String(Number(b.dataset.seat)===i));
  changed();
}
function setWall(id,value){
  if(!WALLS.includes(id)||!Object.hasOwn(TREATMENTS,value)||draft.wall[id]===value)return;
  draft={...draft,wall:{...draft.wall,[id]:value}};focus=id;
  controls.get(id).value=value;changed();
}
function cycle(id){
  const order=Object.keys(TREATMENTS),next=(order.indexOf(draft.wall[id])+1)%order.length;
  setWall(id,order[next]);
}
function changeLab(id){
  key=id;lab=LABS[id];draft=startDraft(lab);focus='all';resetResult();
  stop('已有原创短脉冲，可不播放完成任务。');
  by('slow').checked=false;
  for(const k of Object.keys(LABS))by(k).setAttribute('aria-pressed',String(k===id));
  by('tag').textContent=lab.tag;by('room').textContent=lab.title;by('size').textContent=lab.width.toFixed(1)+' × '+lab.depth.toFixed(1)+' m · 平面模型';
  by('brief').textContent=lab.natural;
  by('targets').textContent='保留基准直达到达；'+lab.earlyMs+' ms 窗内最强反射幅度比 ≤ '+lab.earlyLimit.toFixed(2)+'；总反射 / 直达 '+lab.wetFloor.toFixed(2)+'–'+lab.wetLimit.toFixed(3)+'；处理不超过 '+lab.budget+' 点。';
  by('demo').hidden=id!=='guide';
  by('seats').replaceChildren(...lab.seats.map((s,i)=>{
    const b=node('button','听位 '+(i+1));b.type='button';b.dataset.seat=String(i);b.setAttribute('aria-pressed',String(i===draft.seat));
    b.setAttribute('aria-label','听位 '+(i+1)+'：横 '+s.x+' 米，纵 '+s.z+' 米');b.addEventListener('click',()=>chooseSeat(i));return b;
  }));
  controls.clear();
  by('wall-controls').replaceChildren(...WALLS.map(id=>{
    const label=node('label',WALL_INFO[id]),sel=node('select');sel.name=id;sel.dataset.wall=id;
    sel.replaceChildren(...Object.entries(TREATMENTS).map(([k,c])=>option(c.name+' · '+c.cost+' 点',k)));
    sel.value=draft.wall[id];sel.addEventListener('change',()=>setWall(id,sel.value));
    controls.set(id,sel);label.append(sel);return label;
  }));
  focusButtons.clear();
  by('traces').replaceChildren(...['all','direct',...WALLS].map(id=>{
    const b=node('button',id==='all'?'全部路径':id==='direct'?'直达':WALL_INFO[id]);b.type='button';b.dataset.focus=id;
    b.addEventListener('click',()=>{focus=id;visual();});focusButtons.set(id,b);return b;
  }));
  metrics();
}
function stop(text){
  token++;arming=false;
  if(playback){clearTimeout(playback.timer);playback.session.stop();playback=null;}
  for(const b of buttons)b.setAttribute('aria-pressed','false');
  by('audio').textContent=text;
}
async function play(kind){
  if(document.hidden)return;
  stop('正在准备模拟试听…');const call=token;arming=true;
  try{
    const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;if(!Audio)throw Error('No audio');
    context??=new Audio();if(context.state!=='running')await context.resume();
    if(token!==call)return;
    const reference=kind==='reference';
    if(reference&&key!=='guide'){stop('参考试听只在引导房间开放。');return;}
    const slow=by('slow').checked,composition=listenPlan(lab,reference?startDraft(lab):draft,reference?'mix':kind,slow),start=context.currentTime+.058;
    const session=scheduleField(context,composition,start);
    const b=buttons.find(b=>b.dataset.play===kind);
    b.setAttribute('aria-pressed','true');
    by('audio').textContent='正在播放：'+b.textContent+'。'+(slow?'只把到达时间放大 8 倍，声级系数不变。':'实际模型时差，连续三个短脉冲。');
    const ended=()=>{
      if(token!==call)return;
      if(context.currentTime<start+composition.duration){playback.timer=setTimeout(ended,70);return;}
      stop('完成。换听位、路径或墙面后可重听。');
    };
    playback={session,timer:setTimeout(ended,(composition.duration+.065)*1000)};arming=false;
  }catch{if(token===call)stop('当前浏览器无法试听。仍可依据路径表和模拟数值复核。');}
}
for(const k of Object.keys(LABS))by(k).addEventListener('click',()=>{if(k!==key)changeLab(k);});
for(const b of buttons)b.addEventListener('click',()=>play(b.dataset.play));
by('stop').addEventListener('click',()=>stop('试听已停止。'));
by('slow').addEventListener('change',()=>stop('已切换辨听时间倍率。按任一试听键重听。'));
by('reset').addEventListener('click',()=>changeLab(key));
by('work').addEventListener('submit',e=>{
  e.preventDefault();
  const assessment=grade(lab,draft),r=by('result'),ul=node('ul');
  for(const s of assessment.rules){const li=node('li',(s.pass?'通过 · ':'检查 · ')+s.title+'：'+s.detail);li.dataset.rule=s.id;li.dataset.pass=String(s.pass);ul.append(li);}
  r.dataset.pass=String(assessment.pass);r.replaceChildren(node('h3',assessment.pass?'通过：已保留直达并控制早期反射':'请回看这些监听条件'),ul);r.hidden=false;
});
function suspend(){if(arming||playback)stop('页面已隐藏，试听暂停。');}
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();});
addEventListener('pagehide',suspend);
changeLab('guide');
