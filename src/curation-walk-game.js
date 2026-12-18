import {NODES,CASES,SUPPORT,assess} from './curation-walk-model.js';
import {paint,mapGeometry,walkPoint} from './curation-walk-scene.js';
const $=part=>document.getElementById('cw-'+part);
const canvas=$('map');let ctx=null;try{ctx=canvas.getContext('2d');}catch{/* buttons still work */}
canvas.hidden=!ctx;canvas.dataset.renderer=ctx?'curation-perspective':'native';
const contrast=matchMedia('(forced-colors: active)'),reduce=matchMedia('(prefers-reduced-motion: reduce)');
const start='foyer',maxNodes=8;
const labels={invalid:'路径不正确',endpoints:'从入口走到共赏席',loop:'出现重复站点',disconnected:'两站之间不连通',stairs:'共享动线不能使用台阶',closed:'遇到关闭路段',noise:'遇到未隔离扩声',late:'超过入席时间'};
let room=CASES.matinee,editing='primary',plans={primary:[start],backup:[start]},guest=null,raf=0,token=0;
function chosen(){return [...$('support').querySelectorAll('input:checked')].map(n=>n.value);}
function evaluation(){return assess(room,{...plans,support:chosen(),mitigation:$('mitigate').checked});}
function draw(){
 if(!ctx)return;
 const w=canvas.clientWidth,h=canvas.clientHeight;
 if(!w||!h)return;
 const d=Math.min(devicePixelRatio||1,2),bw=Math.round(w*d),bh=Math.round(h*d);
 if(canvas.width!==bw||canvas.height!==bh){canvas.width=bw;canvas.height=bh;}
 ctx.setTransform(bw/w,0,0,bh/h,0,0);
 paint(ctx,w,h,room,plans[editing],{emergency:editing==='backup',mitigation:$('mitigate').checked,guest,contrast:contrast.matches});
}
function clearResults(){
 $('report').textContent='';delete $('report').dataset.accepted;
}
function update(){
 const q=evaluation();
 $('budget').textContent='模拟资源：'+q.cost+' / '+room.budget+'；最迟 '+room.minutes+' 分钟入席。';
 $('path').textContent=(editing==='primary'?'常态：':'故障：')+plans[editing].map(id=>NODES[id].name).join(' → ');
 for(const id of ['primary','backup'])$(id).setAttribute('aria-pressed',String(id===editing));
 $('undo').disabled=plans[editing].length<=1;
 for(const btn of $('nodes').querySelectorAll('button'))btn.disabled=plans[editing].length>=maxNodes||btn.dataset.node===plans[editing].at(-1);
 draw();
}
function stop(label=''){
 token++;if(raf)cancelAnimationFrame(raf);raf=0;guest=null;
 $('stop').disabled=true;$('traveler').textContent=label;delete $('traveler').dataset.outcome;delete $('traveler').dataset.node;draw();
}
function mode(kind){stop();editing=kind;update();}
function addNode(id){
 if(plans[editing].length>=maxNodes||id===plans[editing].at(-1)||!NODES[id])return;
 stop();plans[editing].push(id);clearResults();update();
}
function restart(c){
 stop();room=c;editing='primary';plans={primary:[start],backup:[start]};
 $('brief').textContent=c.brief;clearResults();
 $('mitigate').checked=false;for(const input of $('support').querySelectorAll('input'))input.checked=false;
 for(const id of Object.keys(CASES))$(id).setAttribute('aria-pressed',String(id===c.id));
 update();
}
for(const id of Object.keys(CASES))$(id).addEventListener('click',()=>restart(CASES[id]));
for(const id of ['primary','backup'])$(id).addEventListener('click',()=>mode(id));
for(const [i,n] of Object.values(NODES).entries()){
 const b=document.createElement('button');b.type='button';b.dataset.node=n.id;b.textContent=(i+1)+' '+n.name;b.addEventListener('click',()=>addNode(n.id));$('nodes').append(b);
}
for(const s of SUPPORT){
 const label=document.createElement('label'),b=document.createElement('input');
 b.type='checkbox';b.value=s.id;label.append(b,document.createTextNode(s.label+'（'+s.cost+'）'));$('support').append(label);
 b.addEventListener('change',()=>{stop();clearResults();update();});
}
$('mitigate').addEventListener('change',()=>{stop();clearResults();update();});
$('undo').addEventListener('click',()=>{if(plans[editing].length>1){stop();plans[editing].pop();clearResults();update();}});
canvas.addEventListener('click',e=>{
 if(!ctx)return;const b=canvas.getBoundingClientRect();
 const x=e.clientX-b.left-canvas.clientLeft,y=e.clientY-b.top-canvas.clientTop;
 const g=mapGeometry(canvas.clientWidth,canvas.clientHeight);
 const nearest=Object.entries(g).map(([id,p])=>[id,Math.hypot(p.x-x,p.y-y)]).sort((a,b)=>a[1]-b[1])[0];
 if(nearest[1]<18)addNode(nearest[0]);
});
$('check').addEventListener('click',()=>{
 const q=evaluation(),out=$('report');out.dataset.accepted=String(q.accepted);
 out.textContent=q.accepted?'两种条件下都能入席；已保留支持和独立备用。':[
  !q.covered?'缺少已确认的可及支持。':'',!q.budget?'超出预算。':'',!q.distinct?'需要两个独立的入口分支。':'',
  q.normal.issues.length?'常态：'+q.normal.issues.map(x=>labels[x]).join('、')+'。':'',
  q.emergency.issues.length?'故障：'+q.emergency.issues.map(x=>labels[x]).join('、')+'。':'',
 ].filter(Boolean).join(' ');
});
$('walk').addEventListener('click',()=>{
 stop();const nowToken=token,q=evaluation(),r=editing==='primary'?q.normal:q.emergency;
 const status=$('traveler');let reached=0;const startTime=performance.now(),msPerMinute=280;
 const hasResources=q.covered&&q.budget;
 const showStop=()=>{
  $('stop').disabled=true;
  status.dataset.outcome=!r.issues.length&&hasResources?'arrived':'held';
  status.textContent=r.issues.length?'排演停止：'+r.issues.map(x=>labels[x]).join('、')+'。':hasResources?
   '排演到达共赏席：'+r.minutes+' 分钟。':'动线上已到达，但支持或预算未确认，演出不就绪。';
 };
 if(!r.steps.length){showStop();return;}
 $('stop').disabled=false;
 status.textContent='从入口出发。';guest=NODES[start];draw();
 const step=now=>{
  if(token!==nowToken)return;raf=0;
  const minutes=(now-startTime)/msPerMinute;
  while(reached<r.steps.length&&minutes>=r.steps[reached].minute){
   guest=NODES[r.steps[reached++].b];
   status.textContent='已到：'+guest.name;status.dataset.node=guest.id;
  }
  if(reached===r.steps.length){draw();showStop();return;}
  const e=r.steps[reached],lo=r.steps[reached-1]?.minute||0;
  if(!reduce.matches)guest=walkPoint(e.a,e.b,Math.max(0,Math.min(1,(minutes-lo)/(e.minute-lo))));
  draw();raf=requestAnimationFrame(step);
 };
 raf=requestAnimationFrame(step);
});
$('stop').addEventListener('click',()=>stop('已停止排演。'));
addEventListener('pagehide',()=>stop());
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
contrast.addEventListener('change',draw);
if(ctx)new ResizeObserver(draw).observe(canvas);
restart(CASES.matinee);
