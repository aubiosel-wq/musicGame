import {auditionPlan} from './clarinet-register-bridge-model.js';
const INK={body:'#b5e0ce',register:'#f1cf94',air:'#9bd4da',band:'#d9bce1',cue:'#efc88e',score:'#ecdfc5'};
const LABEL={body:'指法组',register:'换区键 R'};
const C=(x,a,b)=>Math.max(a,Math.min(b,x));
const pc=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const pitch=x=>Number.isInteger(x)?pc[((x%12)+12)%12]+(Math.floor(x/12)-1):'—';
function box(value,left,top,w,h=45){return {kind:'track',value,left,top,right:left+w,bottom:top+h,x:left+w/2,y:top+h/2,w,h};}
export function projectClarinetRegisterBridge(w,h,study,view={}){
 if(!study||!Number.isFinite(w)||!Number.isFinite(h))return null;
 const track=view.track==='body'?'body':'register',targets=[];
 if(w>=216&&h>=418){
  const mw=Math.min(156,w*.39);
  targets.push(box('body',w*.26-mw/2,139,mw),box('register',w*.72-mw/2,86,mw));
 }
 return {w,h,track,targets,rail:{l:47,r:w-15,top:231,bottom:h-12}};
}
export function hitClarinetRegisterBridge(p,x,y){if(!Number.isFinite(x)||!Number.isFinite(y))return null;return p?.targets.find(t=>x>=t.left&&x<t.right&&y>=t.top&&y<t.bottom)??null;}
function rect(c,x,y,w,h,ink,edge){if(w<=0||h<=0)return;if(ink){c.fillStyle=ink;c.fillRect(x,y,w,h);}if(edge){c.strokeStyle=edge;c.lineWidth=1;c.strokeRect(x,y,w,h);}}
function path(c,pts){c.beginPath();c.moveTo(...pts[0]);for(const p of pts.slice(1))c.lineTo(...p);}
function line(c,pts,ink,w=1){path(c,pts);c.lineWidth=w;c.strokeStyle=ink;c.stroke();}
function fill(c,pts,ink,edge){path(c,pts);c.closePath();c.fillStyle=ink;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}}
function ellipse(c,x,y,rx,ry,ink,edge){if(rx<=0||ry<=0)return;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=ink;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}}
function text(c,s,x,y,ink='#f4ead8',size=11.4,align='left',weight=650){c.font=weight+' '+size+'px system-ui,sans-serif';c.fillStyle=ink;c.textAlign=align;c.textBaseline='middle';c.fillText(s,x,y);}
function light(c,x,y,r,ink){const g=c.createRadialGradient(x,y,1,x,y,r);g.addColorStop(0,ink);g.addColorStop(1,'#293b4900');rect(c,x-r,y-r,2*r,2*r,g);}
function architecture(c,p,study){
 const {w,h}=p,mid=w*.52,hi=study.id==='transfer';
 const sky=c.createLinearGradient(0,0,0,h);sky.addColorStop(0,hi?'#354052':'#353f42');sky.addColorStop(.49,hi?'#4a6970':'#586155');sky.addColorStop(1,'#293845');rect(c,0,0,w,h,sky);
 light(c,w*.27,81,Math.min(160,w*.38),'#cabd8348');light(c,w*.74,78,Math.min(155,w*.36),'#8eb6c643');
 const floor=[[mid-w*.20,62],[mid+w*.24,62],[w-4,221],[4,221]];fill(c,floor,hi?'#465a5b':'#5f5b49','#baaa85');
 for(let i=0;i<=10;i++){const n=i/10-.5;line(c,[[mid+w*n*.45,62],[4+(n+.5)*(w-8),221]],i%5?'#aaa49271':'#c6b388',i%5?.75:1.12);}
 for(const y of [70,86,106,133,168,218]){const f=C((y-62)/159,0,1);line(c,[[mid-w*(.20+.29*f),y],[mid+w*(.24+.23*f),y]],'#b9ae8b72');}
 const a=p.targets.find(t=>t.value==='body'),b=p.targets.find(t=>t.value==='register');
 for(const q of [a,b])if(q){
  const x=q.x,y=q.top-8,s=q.w/2+7,cold=q.value==='register';
  fill(c,[[x-s,y],[x+s,y],[x+s+7,y+57],[x-s-7,y+57]],cold?'#51493b':'#344e52','#b4a485');
  fill(c,[[x-s-7,y+57],[x+s+7,y+57],[x+s+7,y+64],[x-s-7,y+64]],'#293641','#ad9876');
  const z=cold?y-14:y-22;
  fill(c,[[x-s*.78,z-10],[x+s*.72,z-10],[x+s*.83,z+9],[x-s*.85,z+9]],cold?'#ab8055':'#475e56',cold?INK.register:INK.body);
  if(cold){
   line(c,[[x-s*.55,z+2],[x+s*.5,z-4]],'#dfbf8c',3);
   ellipse(c,x+s*.30,z-5,5.5,3.0,'#edd1a0','#7d6b52');
  }else{
   for(const i of [-.56,-.18,.18,.55])ellipse(c,x+s*i,z,Math.min(7,s*.16),4.1,'#d3b88d','#584f44');
  }
 }
 const cue={x:w*.72,y:165,r:Math.min(41,w*.10)};
 line(c,[[cue.x-cue.r,cue.y+33],[cue.x-cue.r,cue.y-8],[cue.x,cue.y-17],[cue.x+cue.r,cue.y-8],[cue.x+cue.r,cue.y+33]],'#bc9f78',2.15);
 rect(c,cue.x-cue.r+3,cue.y+23,cue.r*2-6,3,'#b2a080');
 rect(c,9,225,w-18,h-234,'#2a3b47','#a18d77');
 return cue;
}
const staticArt=new WeakMap(),plans=new WeakMap();
function background(c,p,study){
 const {w,h}=p,d=Math.min(1.5,Math.max(1,c.getTransform?.().a||1));
 if(!c.canvas||typeof document==='undefined'||Math.ceil(w*d)*Math.ceil(h*d)>980000)return architecture(c,p,study);
 let b=staticArt.get(c.canvas);
 if(!b||b.w!==w||b.h!==h||b.d!==d||b.id!==study.id){
  const bitmap=document.createElement('canvas');bitmap.width=Math.ceil(w*d);bitmap.height=Math.ceil(h*d);
  const q=bitmap.getContext('2d');if(!q)return architecture(c,p,study);
  q.scale(d,d);b={w,h,d,id:study.id,bitmap,cue:architecture(q,p,study)};staticArt.set(c.canvas,b);
 }
 c.drawImage(b.bitmap,0,0,w*d,h*d,0,0,w,h);return b.cue;
}
function written(study,draft){
 if(!draft||typeof draft!=='object')return null;
 const k=plans.get(draft);if(k?.id===study.id)return k.plan;
 const plan=auditionPlan(study.id,draft,{version:'draft',scope:'all'});plans.set(draft,{id:study.id,plan});return plan;
}
function activePlan(study,play){
 const p=play?.plan,t=play?.elapsedMs;
 if(!p||p.id!==study.id||!['before','draft'].includes(p.version)||!study.scopes.includes(p.scope)||!Array.isArray(p.events)||!Array.isArray(p.stateSteps)||!Number.isFinite(t))return null;
 if(t>=p.durationMs&&(!play.completed||t!==p.durationMs))return null;
 const active=t<0||play.completed?[]:p.events.filter(e=>e.startMs<=t&&t<e.endMs);
 return {p,t,active,visual:play.visual===true,completed:play.completed===true};
}
function trackPieces(events,key,end){
 const changes=events.filter((q,i)=>!i||q[key]!==events[i-1][key]);
 return changes.map((q,i)=>({start:q.atTick,end:changes[i+1]?.atTick??end,value:q[key]}));
}
function bodyName(study,id){return study.bodies.find(b=>b.id===id)?.label??'—';}
function bodyPin(id){return id==='throat-a'?'喉 A':typeof id==='string'?id[0].toUpperCase()+' '+id.at(-1).toUpperCase():'—';}
function rails(c,p,study,plan,run,reduce){
 const {l,r,bottom}=p.rail,x=t=>l+(r-l)*C(t,0,study.totalTicks)/study.totalTicks;
 const rows=[['body','指法组',278],['register','R 键',304],['air','实音',333],['band','合奏',366],['score','谱面',395]],wide=p.w>=400;
 const audible=run&&!run.visual&&!run.completed?run.active:[];
 text(c,'同一时序尺',14,240,'#f6d9af',11.3);text(c,study.meter,p.w-15,240,'#e8ded1',10.7,'right');
 for(let i=0;i<=study.totalTicks;i++){
  const a=x(i),accent=i%study.pulseTicks===0||i===study.totalTicks;
  line(c,[[a,258],[a,Math.min(bottom,409)]],accent?'#9da9a5a7':'#9aabac50',accent?.94:.54);
  if(accent)text(c,String(i),a,252,'#e2d4be',9,'center');
 }
 for(const [id,label,y] of rows){rect(c,l,y-8,r-l,16,id==='body'?'#374e55':id==='register'?'#4f4b4b':'#344756');text(c,label,15,y,INK[id],9.55);}
 const mark=x(study.switchTick);c.save();c.setLineDash?.([3,3]);line(c,[[mark,260],[mark,Math.min(bottom,409)]],'#f5d6a7aa',1.2);c.restore();
 if(wide)text(c,'写定变音格',mark+4,240,'#f5d6a7',9.2);
 const states=plan?.stateSteps??[],events=plan?.events??[];
 for(const [key,id,y] of [['body','body',278],['register','register',304]]){
  for(const q of trackPieces(states,key,study.air.endTick)){
   const a=x(q.start),b=x(q.end);rect(c,a,y-5,b-a,10,INK[id]+'8d');rect(c,a,y-7,2.0,14,INK[id]);
   if(b-a>=23)text(c,key==='body'?bodyPin(q.value):q.value?'按':'未按',(a+b)/2,y,'#1c3742',9.3,'center',770);
  }
 }
 for(const e of events){
  if(!Number.isFinite(e.startMs)||!Number.isFinite(e.endMs)||e.endMs<=e.startMs)continue;
  const a=x(e.startMs/study.tickMs),b=x(e.endMs/study.tickMs),hot=audible.includes(e);
  if(e.role==='clarinet'){
   rect(c,a,330,b-a,6,hot?'#e5fbef':INK.air);ellipse(c,a+1,333,2.2,4.3,hot?'#fff4ce':INK.air);
   const steps=e.steps??[];
   for(const [i,n] of steps.entries()){
    const p0=x(n.atMs/study.tickMs),p1=x((steps[i+1]?.atMs??e.endMs)/study.tickMs);
    if(i)line(c,[[p0,326],[p0,340]],'#f5d599',1.2);
    if(p1-p0>=22)text(c,pitch(n.midi),(p0+p1)/2,345,'#e1e9cf',9.1,'center');
   }
  }else if(e.role==='band'||e.role==='cue'){
   const col=INK[e.role];rect(c,a,e.role==='cue'?363:365,b-a,e.role==='cue'?6:3,hot?'#fff1ce':col);
   if(e.role==='cue'&&b-a>=14)text(c,'入',(a+b)/2,376,col,9.2,'center');
  }
 }
 for(const n of study.score){
  const a=x(n.atTick),b=x(n.endTick);rect(c,a,390,b-a,10,null,INK.score);
  if(b-a>=22)text(c,pitch(n.writtenMidi),(a+b)/2,395,INK.score,9.2,'center');
 }
 const cue=study.band.find(n=>n.role==='cue');
 if(cue){const a=x(cue.atTick);line(c,[[a,352],[a,380]],INK.cue,1.05);}
 if(run&&!run.completed&&run.t>=0){const q=run.t/study.tickMs,a=x(reduce?Math.floor(q):q);line(c,[[a,258],[a,Math.min(bottom,409)]],'#fff0ca',1.45);}
}
export function drawClarinetRegisterBridge(c,p,study,view={}){
 if(!c||!p||!study||!p.targets.length)return p;
 c.save();const bridge=background(c,p,study),run=activePlan(study,view.play),plan=run?.p??written(study,view.draft);
 const active=run&&!run.visual&&!run.completed?run.active:[],sounding=active.find(e=>e.role==='clarinet'),band=active.some(e=>e.role==='band'),next=active.some(e=>e.role==='cue');
 const t=run?.t??null,starts=plan?.stateSteps??[];
 const row=run?(t>=0?starts.findLast(s=>s.atMs<=t)??null:null):starts[0]??null;
 const freq=sounding?.steps?.findLast(s=>s.atMs<=t)?.midi??sounding?.midi;
 const headline=run?(run.completed?'上次呈现 · ':t<0?'待起音 · ':run.visual?'静默 · ':'试听 · ')+(run.p.version==='draft'?'当前稿':'原稿'):'已写入的组合';
 text(c,'双轨换区',12,19,'#f8d9a7',11.8);text(c,headline,p.w-12,19,'#f4e6d2',10.9,'right');
 const a=p.targets.find(q=>q.value==='body'),b=p.targets.find(q=>q.value==='register');
 const pipe=[[a.x+a.w*.35,a.top-25],[p.w*.49,117],[b.x-b.w*.32,b.top-14]];
 line(c,pipe,'#263440',9);line(c,pipe,'#b3bfa9',sounding?3.7:1.6);
 if(sounding){light(c,p.w*.49,117,Math.min(33,p.w*.12),'#a0e2dd85');text(c,'实音 '+pitch(freq),p.w*.5,125,'#f0f2d8',10.6,'center');}
 if(next||band)light(c,bridge.x,bridge.y,Math.min(33,p.w*.13),next?'#f5cd89a6':'#d6c1e786');
 text(c,next?'固定入口':band?'合奏有声':'固定合奏',bridge.x,bridge.y,next?'#fff5d9':'#eee1ce',11.1,'center');
 for(const q of p.targets){
  const yes=p.track===q.value,col=INK[q.value];rect(c,q.left,q.top,q.w,q.h,yes?col:'#304451',col);
  text(c,LABEL[q.value],q.x,q.y-5,yes?'#273d45':col,13,'center',760);
  const desc=row?(q.value==='body'?bodyName(study,row.body):row.register?'按 R':'未按 R'):run?.p.scope==='band'?'无单簧管':'等当前组合';
  text(c,desc,q.x,q.y+12,yes?'#3b4d54':'#f1dfc3',9.6,'center');
 }
 rails(c,p,study,plan,run,view.reducedMotion);c.restore();return p;
}
