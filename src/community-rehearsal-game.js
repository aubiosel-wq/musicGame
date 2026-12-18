import {CASES,CONSENTS,ROLES,cueName,evaluate,schedulePlan} from './community-rehearsal-model.js';
import {drawDesk,deskGeometry} from './community-rehearsal-scene.js';

const el=id=>document.getElementById('cr-'+id);
const canvas=el('desk');
let ctx=null;try{ctx=canvas.getContext('2d');}catch{/* native controls remain */}
canvas.hidden=!ctx;canvas.dataset.renderer=ctx?'community-perspective':'native';
const force=matchMedia('(forced-colors: active)');
const Audio=window.AudioContext||window.webkitAudioContext;
let room=CASES.library,mark=null,active=null,frame=0,token=0,sources=[],engine=null;
function draw(){
 if(!ctx)return;
 const w=canvas.clientWidth,h=canvas.clientHeight,f=Math.min(2,devicePixelRatio||1);
 if(!w||!h)return;
 const sw=Math.round(w*f),sh=Math.round(h*f);
 if(canvas.width!==sw||canvas.height!==sh){canvas.width=sw;canvas.height=sh;}
 ctx.setTransform(sw/w,0,0,sh/h,0,0);
 drawDesk(ctx,w,h,room,{mark,active,contrast:force.matches});
}
const option=(key,label)=>new Option(label,key);
function fill(select,rows){
 select.replaceChildren(option('','请选择'),...rows.map(x=>option(x.id,x.label)));
}
function switchRoom(c){
 end('');room=c;mark=null;el('result').textContent='';delete el('result').dataset.accepted;
 for(const id of Object.keys(CASES))el(id).setAttribute('aria-pressed',String(id===c.id));
 el('barrier').textContent=c.barrier;el('goal').textContent=c.goal+'（'+c.meter+' 拍一小节）';
 el('signals').textContent=c.targetGroup==='second'
  ?'标出第二组的一个接棒点，不把第一组起拍当作交接。投影与原生选项使用同一排程；示意声音用较高音区分第二组。'
  :'标出一个实际的共同入拍点。图、声音和原生选项使用同一排程。';
 fill(el('mark'),[...c.guide.map(e=>({id:String(e.tick),label:'第 '+(e.tick+1)+' 拍 '+cueName(e)})),{id:'0',label:'第 1 拍（无指示）'}]);
 fill(el('bridge'),c.choices);fill(el('voice'),ROLES);fill(el('consent'),CONSENTS);draw();
}
function setMark(t){
 mark=t;el('mark').value=t==null?'':String(t);
 el('result').textContent='';delete el('result').dataset.accepted;draw();
}
el('mark').addEventListener('change',()=>setMark(el('mark').value===''?null:Number(el('mark').value)));
for(const id of ['bridge','voice','consent'])el(id).addEventListener('change',()=>{el('result').textContent='';delete el('result').dataset.accepted;});
for(const id of Object.keys(CASES))el(id).addEventListener('click',()=>switchRoom(CASES[id]));
canvas.addEventListener('click',e=>{
 if(!ctx)return;
 const b=canvas.getBoundingClientRect(),g=deskGeometry(canvas.clientWidth,canvas.clientHeight,room);
 const point=[e.clientX-b.left-canvas.clientLeft,e.clientY-b.top-canvas.clientTop];
 const nearest=g.events.map(v=>[Math.hypot(point[0]-v.x,point[1]-(v.y-1.05*v.r)),v]).sort((a,b)=>a[0]-b[0])[0];
 if(nearest&&nearest[0]<=nearest[1].r)setMark(nearest[1].tick);
});
el('form').addEventListener('submit',e=>{
 e.preventDefault();
 const q=evaluate(room,{cue:el('bridge').value,authority:el('voice').value,consent:el('consent').value},mark);
 el('result').dataset.accepted=String(q.accepted);
 el('result').textContent=q.accepted?'方案可进入虚构共奏：保留音乐目标、共同确认，并遵守录制／公开的边界。':
  [!q.timing?(room.targetGroup==='second'?'请标出实际安排中第二组的接棒点；第一组入拍、收住和未标记拍位都不是交接。':'请标出实际安排中的共同入拍点。'):!q.bridge?'提示办法还没有保留共同演奏目标。':'',!q.authority?'确认者的权限还不对。':'',!q.hold?'不能自行假定同意录制或公开。':''].filter(Boolean).join(' ');
});
function end(text){
 token++;if(frame)cancelAnimationFrame(frame);frame=0;active=null;
 for(const item of sources){try{item.osc.stop();}catch{/* already ended */}item.osc.disconnect();item.gain.disconnect();}
 sources=[];delete el('playing').dataset.tick;el('stop').disabled=true;el('playing').textContent=text;draw();
}
async function play(kind){
 end(kind==='audible'?'准备声响提示…':'准备无声提示…');
 el('stop').disabled=false;
 const nowToken=token,plan=schedulePlan(room,kind);
 if(kind==='audible'){
  if(!Audio){end('音频不可用，请使用无声提示。');return;}
  try{
   engine??=new Audio();await engine.resume();
   if(nowToken!==token)return;
   if(engine.state!=='running')throw Error('no audio');
  }catch{
   if(nowToken===token)end('音频不可用，请使用无声提示。');return;
  }
 }
 const start=kind==='audible'?engine.currentTime+.045:performance.now()/1000+.045;
 if(kind==='audible')for(const e of plan.events){
  const osc=engine.createOscillator(),gain=engine.createGain(),at=start+e.at;
  osc.frequency.value=e.frequency;
  gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(e.gain,at+.009);
  gain.gain.linearRampToValueAtTime(0,at+e.gate);
  osc.connect(gain);gain.connect(engine.destination);osc.start(at);osc.stop(at+e.gate);
  sources.push({osc,gain});
 }
 let next=0,clearAt=-Infinity;
 const step=()=>{
  if(token!==nowToken)return;
  frame=0;
  const t=(kind==='audible'?engine.currentTime:performance.now()/1000)-start;
  if(t>=plan.duration){end('提示结束。');return;}
  let ticked=false;
  while(next<plan.events.length&&plan.events[next].at<=t){
   const e=plan.events[next++];
   active=e.tick;clearAt=e.at+.24;el('playing').textContent='第 '+(e.tick+1)+' 拍：'+cueName(e);
   el('playing').dataset.tick=String(e.tick);
   ticked=true;
  }
  if(!ticked&&active!==null&&t>=clearAt){active=null;ticked=true;}
  if(ticked)draw();
  frame=requestAnimationFrame(step);
 };
 frame=requestAnimationFrame(step);
}
el('hear').addEventListener('click',()=>void play('audible'));
el('watch').addEventListener('click',()=>void play('visual'));
el('stop').addEventListener('click',()=>end('已停止。'));
window.addEventListener('pagehide',()=>end(''));
document.addEventListener('visibilitychange',()=>{if(document.hidden)end('已暂停。');});
force.addEventListener('change',draw);
if(ctx)new ResizeObserver(draw).observe(canvas);
switchRoom(CASES.library);
