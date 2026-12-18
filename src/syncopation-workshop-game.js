import {SIZE,GUIDE,TRANSFER,atCell,put,grade,audioPlan} from './syncopation-workshop-model.js';
const $=s=>document.getElementById('sw-'+s),canvas=$('canvas'),status=$('audio'),grid=$('grid');
const playButtons=[...document.querySelectorAll('[data-play]')],cells=[];
const drafts=new Map([[GUIDE,[]],[TRANSFER,[]]]);let phrase=GUIDE,selected=0,heardTransfer=false;
let ctx,master,voices=[],request=0,rAF,kind=null,paint;
try{paint=canvas.getContext('2d',{alpha:false});}catch{/* native timeline remains available */}
if(!paint){canvas.hidden=true;canvas.dataset.renderer='unavailable';$('fallback').hidden=false;}else canvas.dataset.renderer='perspective';
const notes=()=>drafts.get(phrase),hasHint=i=>phrase===GUIDE&&$('hint').checked&&phrase.notes.some(n=>n.at===i);
const gridLabel=i=>'第 '+(Math.floor(i/8)+1)+' 小节，第 '+(i%8+1)+' 八分格';
function geometry(w,h){
  const c=Math.cos(.55),s=Math.sin(.55),f=Math.min(w*1.34,h*2.04);
  const p=(x,y,z)=>{const a=y-10.2,b=z+14.8,d=b*c-a*s;return [w*.5+x*f/d,h*.79-(a*c+b*s)*f/d];};
  return {p,positions:Array.from({length:SIZE},(_,i)=>{const x=(i%8-3.5)*1.96,z=i<8?13.6:4.8;return {i,x,z,center:p(x,.57,z)};})};
}
function polygon(points,fill,stroke){
  paint.beginPath();points.forEach(([x,y],i)=>i?paint.lineTo(x,y):paint.moveTo(x,y));paint.closePath();
  if(fill){paint.fillStyle=fill;paint.fill();}if(stroke){paint.strokeStyle=stroke;paint.stroke();}
}
function draw(){
  if(!paint)return;const b=canvas.getBoundingClientRect(),w=Math.max(1,Math.round(b.width)),h=Math.max(1,Math.round(b.height)),ratio=Math.min(devicePixelRatio||1,2);
  if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);}
  paint.setTransform(ratio,0,0,ratio,0,0);
  const {p,positions}=geometry(w,h),g=paint.createLinearGradient(0,0,w,h);
  g.addColorStop(0,'#263648');g.addColorStop(1,'#385a63');paint.fillStyle=g;paint.fillRect(0,0,w,h);
  const world=(pts,fill,stroke)=>polygon(pts.map(coords=>p(...coords)),fill,stroke);
  world([[-11,0,-1],[11,0,-1],[10,0,22],[-10,0,22]],'#263d48','#779296');
  for(const z of [4.8,13.6])world([[-8.3,.11,z-1.1],[8.3,.11,z-1.1],[8.3,.11,z+1.23],[-8.3,.11,z+1.23]],'#405b67','#95a9a1');
  for(const {i,x,z,center} of positions){
    const found=atCell(notes(),i),on=found?.at===i,rim=i===selected?'#ffe5af':hasHint(i)?'#ebd5ad':'#91a9ae';
    world([[x-.84,.22,z-.67],[x+.84,.22,z-.67],[x+.84,.56,z-.67],[x-.84,.56,z-.67]],'#293d4b',rim);
    world([[x-.84,.56,z-.67],[x+.84,.56,z-.67],[x+.84,.56,z+.67],[x-.84,.56,z+.67]],on?'#a9d9c7':found?'#7989ad':'#425b6d',rim);
    paint.fillStyle=on?'#253943':'#f4edde';paint.textAlign='center';paint.textBaseline='middle';
    paint.font='750 '+Math.max(8,Math.min(15,Math.round(w*.025)))+'px system-ui';paint.fillText(String(i+1),...center);
  }
}
function render(){
  const n=atCell(notes(),selected);
  $('case').textContent=(phrase===GUIDE?'导练':'新节奏迁移')+' · 4/4 · ♩ = '+phrase.bpm+' · 两小节';
  $('hint-label').hidden=phrase!==GUIDE;$('guide').setAttribute('aria-pressed',String(phrase===GUIDE));$('transfer').setAttribute('aria-pressed',String(phrase===TRANSFER));
  $('pick').textContent=gridLabel(selected)+(n?n.at===selected?' · 起音持续 '+n.len+' 格':' · 持续前音，不再起音':' · 休止');
  $('remove').disabled=!n;
  for(const [i,b] of cells.entries()){
    const note=atCell(notes(),i),attack=note?.at===i;
    b.textContent=(i+1)+' · '+(attack?'起 '+note.len:note?'续':'休');
    b.dataset.attack=attack?'1':'0';b.dataset.held=note&&!attack?'1':'0';b.dataset.hint=hasHint(i)?'1':'0';
    b.setAttribute('aria-pressed',String(i===selected));
    b.setAttribute('aria-label',gridLabel(i)+(attack?'，起音持续 '+note.len+' 格':note?'，承接前音':'，休止'));
  }
  draw();
}
function select(i){selected=i;const n=atCell(notes(),i);if(n?.at===i)$('len').value=String(n.len);render();}
function withDraft(arr){drafts.set(phrase,arr);$('result').textContent='已修改本轮草稿。';delete $('result').dataset.passed;$('detail').replaceChildren();render();}
function stop(msg){
  request++;cancelAnimationFrame(rAF);for(const n of voices){try{n.stop();}catch{/* ended */}}
  voices=[];kind=null;for(const b of playButtons)b.setAttribute('aria-pressed','false');if(msg)status.textContent=msg;
}
function choose(which){
  if(phrase===which)return;stop();phrase=which;selected=0;$('hint').checked=false;delete $('result').dataset.passed;
  $('result').textContent='已切换，两份草稿分开保留。';$('detail').replaceChildren();render();
}
async function listen(next){
  if(kind===next){stop('已停止。');return;}
  stop();const tag=request,plan=audioPlan(phrase,next==='pulse'?[]:next==='ref'?phrase.notes:notes());
  try{
    const API=globalThis.AudioContext??globalThis.webkitAudioContext;if(!API)throw Error();
    if(!ctx){ctx=new API();master=ctx.createGain();master.gain.value=.74;master.connect(ctx.destination);}
    if(ctx.state!=='running')await ctx.resume();if(tag!==request)return;if(ctx.state!=='running')throw Error();
    const begin=ctx.currentTime+.07;
    for(const e of plan.events){
      const at=begin+e.when,end=at+e.length,o=ctx.createOscillator(),f=ctx.createGain();
      o.type=e.kind==='phrase'?'triangle':'sine';o.frequency.value=e.hz;o.connect(f);f.connect(master);
      f.gain.setValueAtTime(.0001,at);f.gain.exponentialRampToValueAtTime(e.kind==='phrase'?.16:.23,at+.008);
      f.gain.exponentialRampToValueAtTime(.0001,end);o.start(at);o.stop(end+.004);voices.push(o);
    }
    kind=next;for(const b of playButtons)b.setAttribute('aria-pressed',String(b.dataset.play===next));
    status.textContent=next==='pulse'?'正播放固定四四拍。':next==='ref'?'正播放本轮参考。':'正播放你的草稿；底拍不变。';
    const end=()=>{
      if(tag!==request)return;
      if(ctx.currentTime>=begin+plan.duration){if(phrase===TRANSFER&&next==='ref')heardTransfer=true;stop('试听结束。');return;}
      rAF=requestAnimationFrame(end);
    };rAF=requestAnimationFrame(end);
  }catch{if(tag===request)status.textContent='无法播放 Web Audio；可编辑导练，但不会把未听到的迁移计为完成。';}
}
for(let i=0;i<SIZE;i++){const b=document.createElement('button');b.type='button';b.dataset.step=String(i);b.addEventListener('click',()=>select(i));grid.append(b);cells.push(b);}
grid.addEventListener('keydown',e=>{
  const i=Number(e.target.dataset.step),dir={ArrowLeft:-1,ArrowRight:1,ArrowUp:-8,ArrowDown:8}[e.key];
  if(Number.isInteger(i)&&dir&&!e.ctrlKey&&!e.altKey&&!e.metaKey){e.preventDefault();const j=Math.max(0,Math.min(SIZE-1,i+dir));select(j);cells[j].focus();}
});
if(paint){
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0||e.isPrimary===false)return;
    const b=canvas.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top;
    const best=geometry(Math.round(b.width),Math.round(b.height)).positions
      .map(c=>[Math.hypot(x-c.center[0],y-c.center[1]),c.i]).sort((a,b)=>a[0]-b[0])[0];
    if(best&&best[0]<=24){e.preventDefault();select(best[1]);}
  });
  if(globalThis.ResizeObserver)new ResizeObserver(draw).observe(canvas);else window.addEventListener('resize',draw);
}
$('guide').addEventListener('click',()=>choose(GUIDE));$('transfer').addEventListener('click',()=>choose(TRANSFER));$('hint').addEventListener('change',render);
$('stop').addEventListener('click',()=>stop('已停止。'));for(const button of playButtons)button.addEventListener('click',()=>listen(button.dataset.play));
$('add').addEventListener('click',()=>{const updated=put(notes(),selected,Number($('len').value));if(updated)withDraft(updated);else status.textContent='本次写入会超出两小节或盖住已有音。';});
$('remove').addEventListener('click',()=>{const at=atCell(notes(),selected)?.at;if(at!=null)withDraft(notes().filter(n=>n.at!==at));});$('clear').addEventListener('click',()=>withDraft([]));
$('check').addEventListener('click',()=>{
  if(phrase===TRANSFER&&!heardTransfer){$('result').textContent='先完整播放一次新参考，再核对。';return;}
  const a=grade(phrase,notes());$('result').dataset.passed=String(a.passed);$('result').textContent=a.passed?'节奏核对通过。':'仍需调整，底拍未移动。';
  const types=[['小节首拍',a.attacks.downbeat],['其他拍点',a.attacks.beat],['离拍起音',a.attacks.offbeat],['跨拍持续',a.ties],['时值',a.durations],['休止',a.rests]];
  $('detail').replaceChildren(...types.map(([label,r])=>{const li=document.createElement('li');li.textContent=label+'：缺 '+r.missing.length+' · 多 '+r.extra.length;return li;}));
});
window.addEventListener('pagehide',()=>stop());
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});render();
