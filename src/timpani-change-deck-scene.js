import {DRUMS,DRUM_IDS,nameOf} from './timpani-change-deck-model.js';

// A physical selection surface and a factual timeline. No grading, inferred matches or preview truth enters it.
const clamp=(n,l,h)=>Math.max(l,Math.min(h,n));
const dist=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const cross=([a,b,c],[d,e,f])=>[b*f-c*e,c*d-a*f,a*e-b*d];
const unit=a=>{const n=Math.hypot(...a);return a.map(x=>x/n);};
const ID=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,32}$/.test(x)?x:null;
const pitch=x=>Number.isInteger(x)&&x>=0&&x<=127?x:null;
const known=x=>DRUM_IDS.includes(x);
const point=(x,y,z)=>[x,y,z];
const radius=[.985,.893,.801,.71];
const palette=['#ffd098','#e8b58c','#c5dbd2','#b9d9ed'];
function normalize(view){
 const m=view?.meta??{},limit=Number.isInteger(m.ticks)?clamp(m.ticks,1,96):0;
 const bars=(Array.isArray(m.bars)?m.bars:[]).slice(0,32).filter(n=>Number.isInteger(n?.start)&&Number.isInteger(n?.end)&&n.start>=0&&n.end<=limit&&n.end>n.start)
  .map(n=>({id:String(n.id).slice(0,8),start:n.start,end:n.end}));
 const score=(Array.isArray(m.score)?m.score:[]).slice(0,40).filter(n=>ID(n?.id)&&Number.isInteger(n.start)&&Number.isInteger(n.end)&&n.start>=0&&n.end<=limit&&n.end>n.start&&pitch(n.midi)!==null)
  .map(n=>({id:n.id,start:n.start,end:n.end,midi:n.midi,kind:n.kind==='roll'?'roll':'strike'})).sort((a,b)=>a.start-b.start||a.end-b.end||a.id.localeCompare(b.id));
 const initial=Object.fromEntries(DRUM_IDS.map(d=>[d,pitch(m.initial?.[d])]));
 const assignments=Object.fromEntries(score.flatMap(e=>known(view?.assignments?.[e.id])?[[e.id,view.assignments[e.id]]]:[]));
 const changes=(Array.isArray(view?.changes)?view.changes:[]).slice(0,12).filter(n=>ID(n?.id)&&known(n.drum)&&Number.isInteger(n.start)&&Number.isInteger(n.end)&&n.start>=0&&n.end<=limit&&n.end>n.start&&pitch(n.midi)!==null)
  .map(n=>({id:n.id,drum:n.drum,start:n.start,end:n.end,midi:n.midi})).sort((a,b)=>a.start-b.start||a.end-b.end||a.id.localeCompare(b.id));
 const selected={drum:known(view?.selected?.drum)?view.selected.drum:DRUM_IDS[0],event:score.some(n=>n.id===view?.selected?.event)?view.selected.event:null,
  mark:view?.selected?.mark==='end'?'end':'start',tick:Number.isInteger(view?.selected?.tick)?clamp(view.selected.tick,0,limit):0};
 return {limit,bars,score,initial,assignments,changes,selected};
}
function camera(w,h){
 const eye=[0,4.31,-9.6],aim=[0,.68,.94],fwd=unit(sub(aim,eye)),right=unit(cross([0,1,0],fwd)),up=unit(cross(fwd,right));
 const near=Math.min(w*.982,h*1.035);
 return p=>{const d=sub(p,eye),z=dist(d,fwd);return [w/2+near*dist(d,right)/z,h*.300-near*dist(d,up)/z,z];};
}
const hit=(kind,x,y,width,height,extra)=>({kind,x,y,width,height,left:x-width/2,right:x+width/2,top:y-height/2,bottom:y+height/2,...extra});
export function projectTimpaniControls(w,h,view={}){
 const state=normalize(view),q=camera(w,h),compact=w<595;
 const drums=DRUM_IDS.map((drum,i)=>{
  const world=[(i-1.5)*2.57,1.54,i===1||i===2?.40:.07],p=q(world);
  return hit('drum',p[0],p[1],46,46,{drum,world,radius:radius[i]});
 });
 const size=clamp(Math.floor((w-4)/44.35)-2,1,w>=608?8:w>=365?6:4);
 const count=Math.max(1,Math.ceil((state.limit+1)/size));
 const page=clamp(Number.isInteger(view.timelinePage)?view.timelinePage:Math.floor(state.selected.tick/size),0,count-1);
 const from=page*size,to=Math.min(state.limit+1,from+size),columns=size+2,col=Math.min(91,(w-5)/columns);
 const xL=w/2-col*(columns-1)/2,y=h*.908,cellW=Math.min(61,Math.max(44,col-1));
 const ticks=state.limit?Array.from({length:to-from},(_,i)=>{
  const tick=from+i;return hit('tick',xL+col*(i+1),y,cellW,44,{tick,enabled:tick!==state.limit||state.selected.mark==='end'});
 }):[];
 const pageTargets=ticks.length?[
  hit('page',xL,y,cellW,44,{direction:-1,enabled:page>0}),
  hit('page',xL+col*(columns-1),y,cellW,44,{direction:1,enabled:page<count-1}),
 ]:[];
 const inPage=state.score.filter(n=>n.start<to&&n.end>from);
 const slots=Math.min(compact?5:9,inPage.length),rowStep=Math.min(93,(w-5)/Math.max(3,slots));
 const notes=inPage.slice(0,slots).map((n,i)=>hit('note',w*.5+rowStep*(i-(slots-1)/2),h*.493,Math.min(85,rowStep-4),44,{id:n.id,event:n}));
 const rail={l:w*.117,r:w*.944,top:h*.588,bottom:h*.845};
 const tickX=t=>rail.l+clamp(t/Math.max(1,state.limit),0,1)*(rail.r-rail.l);
 const laneY=i=>h*(.666+i*.049);
 return {state,q,compact,drums,ticks,notes,pageTargets,page,pageCount:count,pageSize:size,from,to,rail,tickX,laneY};
}
function line(c,pts,stroke,width=1,fill=null){
 c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
 if(fill){c.closePath();c.fillStyle=fill;c.fill();}
 if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke();}
}
const poly=(c,g,a,fill,stroke=null,width=.8)=>line(c,a.map(g.q),stroke,width,fill);
function round(c,x,y,w,h,r,fill,stroke=null,width=1){
 if(w<=0||h<=0)return;
 const R=Math.min(r,w/2,h/2);
 c.beginPath();c.moveTo(x+R,y);c.arcTo(x+w,y,x+w,y+h,R);c.arcTo(x+w,y+h,x,y+h,R);c.arcTo(x,y+h,x,y,R);c.arcTo(x,y,x+w,y,R);c.closePath();
 c.fillStyle=fill;c.fill();if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke();}
}
function text(c,s,x,y,color,size=12,weight=750,align='center',max){
 c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;
 if(max)c.fillText(s,x,y,max);else c.fillText(s,x,y);
}
function grad(c,x,y,x2,y2,stops){
 const v=c.createLinearGradient(x,y,x2,y2);
 for(const [p,k] of stops)v.addColorStop(p,k);return v;
}
function ring(g,x,y,z,rad,n=27){
 return Array.from({length:n},(_,i)=>{const a=i*2*Math.PI/(n-1);return g.q([x+rad*Math.cos(a),y,z+rad*Math.sin(a)]);});
}
function shop(c,g,w,h){
 c.fillStyle=grad(c,0,0,0,h,[[0,'#374653'],[.44,'#293b46'],[1,'#252f3d']]);c.fillRect(0,0,w,h);
 const pool=c.createRadialGradient(w*.51,h*.204,2,w*.51,h*.204,Math.min(w*.66,h*.51));
 pool.addColorStop(0,'#a7c3c33f');pool.addColorStop(1,'#8bb3ba00');c.fillStyle=pool;c.fillRect(0,0,w,h*.458);
 poly(c,g,[point(-6.2,0,-1.8),point(6.2,0,-1.8),point(6.2,0,5.2),point(-6.2,0,5.2)],'#6d5c52','#8c7667');
 for(let i=0;i<=23;i++){
  const a=-6.1+i*.53;
  poly(c,g,[point(a,0,-1.64),point(a,0,5.12)],null,i%4===0?'#9b8677a1':'#83736679',i%4===0?1.1:.68);
  const z=-1+(i%5)*.67;
  poly(c,g,[point(a,0,z),point(a+.53,0,z)],null,'#9f89805b',.58);
 }
 const xL=-6.40,xR=6.40,z=4.9;
 poly(c,g,[point(xL,.05,z),point(xR,.05,z),point(xR,2.54,z),point(xL,2.54,z)],'#414c57','#788890');
 for(let i=0;i<15;i++){
  const x=xL+(xR-xL)*i/14;
  poly(c,g,[point(x,.1,z-.05),point(x,2.52,z-.05)],null,'#899da19c',i%4===0?1.19:.68);
 }
 poly(c,g,[point(xL,1.83,z-.07),point(xR,1.83,z-.07)],null,'#b4c0be85',1.18);
 poly(c,g,[point(-6.3,0,-1.4),point(6.3,0,-1.4),point(6.3,-.20,-1.35),point(-6.3,-.20,-1.35)],'#514c4d','#a68a73');
}
function bowls(c,g,w,h){
 for(const t of [...g.drums].sort((a,b)=>g.q(b.world)[2]-g.q(a.world)[2])){
  const [x,y,z]=t.world,r=t.radius,active=t.drum===g.state.selected.drum;
  const index=DRUM_IDS.indexOf(t.drum),ink=palette[index];
  const shadow=ring(g,x+.081,.021,z-.12,r*.86);
  line(c,shadow,null,1,'#231f266e');
  const top=ring(g,x,y,z,r),foot=ring(g,x,.55,z,r*.56),side=[];
  // Front-facing projected vessel shell; lower ring curves into the foot.
  for(let a=12;a>=0;a--)side.push(top[a]);
  for(let a=0;a<=12;a++)side.push(foot[a]);
  const py=g.q([x,.55,z])[1];
  const tint=grad(c,t.x-34,t.y,t.x+29,py,[[0,'#9c573d'],[.29,'#f2aa70'],[.59,'#9f6349'],[1,'#624537']]);
  // Full visible outer silhouette also works when the camera sees the other half.
  const front=top.slice(13,26),lower=foot.slice(13,26).reverse();
  line(c,[...front,...lower], '#6b574f',.74,tint);
  line(c,[...side.slice(0,13),...foot.slice(0,13)],null,1,'#a77154');
  for(const k of [1,9,14,22]){
   const a=2*Math.PI*k/26,p1=g.q([x+r*.49*Math.cos(a),.66,z+r*.49*Math.sin(a)]),p0=g.q([x+r*.65*Math.cos(a),.08,z+r*.65*Math.sin(a)]);
   line(c,[p1,p0],'#29333c',2.7);line(c,[p1,p0],'#987d69',.88);
  }
  line(c,top,'#f2ccaa',1.22,'#ad8365');
  const head=ring(g,x,y+.014,z,r*.89);
  line(c,head,active?'#e6f7e6':'#7d6b68',active?1.65:.88,grad(c,t.x-9,t.y-13,t.x+8,t.y+16,[[0,'#ddd7bd'],[1,'#a6a29b']]));
  if(active)line(c,ring(g,x,y+.022,z,r*1.073),'#d8f3e1',1.65);
  for(const i of [0,4,8,12,16,20,24]){
   const a=top[i]; // use true ring points for shell lugs
   if(i>=12&&i<=24){
    const y0=foot[i];
    line(c,[a,[a[0]*.78+y0[0]*.22,a[1]+(y0[1]-a[1])*.43]],'#eeb78c',.8);
   }
  }
  text(c,t.drum+'″',t.x,t.y+.8,'#302d35',g.compact?11.6:15,850);
  const [lo,hi]=DRUMS[t.drum].range,wide=g.compact?55:86;
  round(c,t.x-wide/2,h*.389-8,wide,16,3,'#2d404c',active?'#d0eee2':'#aa9989',.66);
  text(c,nameOf(lo)+'–'+nameOf(hi),t.x,h*.389,ink,g.compact?8.3:10.6,770,'center',wide-4);
 }
 text(c,'四个具体型号的书写音域 · 点鼓面只选位',w*.5,h*.085,'#f5dfc6',g.compact?10.8:13,740,'center',w*.93);
}
function scoreCards(c,g,w,h){
 const top=h*.423;
 c.fillStyle=grad(c,0,top,0,h*.550,[[0,'#455460'],[1,'#30424f']]);c.fillRect(0,top,w,h*.55-top);
 line(c,[[0,top],[w,top]],'#ab927d',1.1);
 text(c,g.notes.length?'当前分段的原谱事件（不可改写）':'当前分段没有原谱事件',w*.5,h*.45,'#f1e5d6',g.compact?9.9:11.5,725,'center',w*.95);
 for(const t of g.notes){
  const is=t.id===g.state.selected.event,w2=t.width-3,fg=is?'#2c3035':'#f5ede2';
  round(c,t.x-w2/2+1,t.y-13+3,w2,27,5,'#253340','#a19a91',.66);
  round(c,t.x-w2/2,t.y-13,w2,27,5,is?'#dbbc98':'#4f6471',is?'#ffedc9':'#b1babc',is?1.44:.81);
  const label=(t.event.kind==='roll'?'滚 ':'击 ')+nameOf(t.event.midi);
  text(c,label,t.x,t.y-3,fg,g.compact?9.7:11.5,805,'center',w2-3);
  text(c,t.event.start+'–'+t.event.end+' 格',t.x,t.y+7.9,fg,g.compact?8.2:9.7,715,'center',w2-3);
 }
}
function stripes(c,x,y,w,h,color='#fff0cf8a'){
 if(w<1)return;c.save();c.beginPath();c.rect(x,y,w,h);c.clip();
 for(let i=-h;i<w+h;i+=4)line(c,[[x+i,y+h],[x+i+h,y]],color,.76);
 c.restore();
}
function timeline(c,g,w,h){
 const {state:s,rail:r}=g,top=h*.55;
 c.fillStyle=grad(c,0,top,0,h,[[0,'#243b48'],[.76,'#303d4b'],[1,'#263441']]);c.fillRect(0,top,w,h-top);
 text(c,'固定原谱 / 草稿鼓位时间轨',w*.5,h*.567,'#efe6d5',g.compact?10.1:12.1,750,'center',w*.95);
 if(!s.limit){
  text(c,'等待装入时间表',w*.5,h*.72,'#d9d4c7',12);return;
 }
 const pageL=g.tickX(g.from),pageR=g.tickX(Math.min(s.limit,g.to));
 c.fillStyle='#83aaa72d';c.fillRect(pageL,r.top,pageR-pageL,r.bottom-r.top);
 const sourceY=h*.620,drawH=g.compact?7.5:9.5;
 const last=s.bars.at(-1)?.end??s.limit;
 for(const bar of s.bars){
  const x=g.tickX(bar.start),b=g.tickX(bar.end);
  line(c,[[x,r.top],[x,r.bottom]],'#d6b0909a',.95);
  text(c,bar.id,(x+b)/2,r.top+6,'#dac9b5',g.compact?7.7:9.4,740);
 }
 line(c,[[g.tickX(last),r.top],[g.tickX(last),r.bottom]],'#d6b0909a',.95);
 line(c,[[r.l,sourceY],[r.r,sourceY]],'#d3c7b4a8',1.05);
 text(c,'谱',r.l-13,sourceY,'#f2dfc8',g.compact?8.7:10.5,770);
 const sameStarts=new Map();
 for(const n of s.score){
  const q=sameStarts.get(n.start)??0;sameStarts.set(n.start,q+1);
  const x=g.tickX(n.start),wid=Math.max(2,g.tickX(n.end)-x),y=sourceY-4+(q ? .4 : 0),on=n.id===s.selected.event;
  round(c,x,y+q*4,wid,q?4.5:6.5,2,on?'#f1cb9b':'#d1d5ce',on?'#fff3d3':null,.64);
  if(n.kind==='roll')stripes(c,x,y+q*4,wid,6.5,'#2a3d4cb8');
 }
 for(const [i,drum] of DRUM_IDS.entries()){
  const y=g.laneY(i),focused=s.selected.drum===drum;
  if(focused){c.fillStyle='#a9d1cc1e';c.fillRect(r.l,y-7,r.r-r.l,14);}
  line(c,[[r.l,y],[r.r,y]],focused?'#d3e9db96':'#a0adab71',focused?1.1:.66);
  text(c,drum+'″',r.l-13,y,palette[i],g.compact?8.4:9.9,780);
  for(const n of s.changes.filter(v=>v.drum===drum)){
   const x=g.tickX(n.start),wide=Math.max(2,g.tickX(n.end)-x);
   c.save();c.setLineDash([2.4,2.4]);
   round(c,x,y-7.4,wide,14.8,3,'#815e53','#f4bb95',.98);c.restore();
   stripes(c,x,y-6.3,wide,12.6);
   if(wide>42)text(c,'→'+nameOf(n.midi),x+wide/2,y,'#ffebce',g.compact?7.3:9,790,'center',wide-2);
  }
  let prior=[];
  for(const n of s.score.filter(e=>s.assignments[e.id]===drum)){
   const stacked=prior.some(v=>v.start<n.end&&n.start<v.end);prior.push(n);
   const x=g.tickX(n.start),wide=Math.max(2,g.tickX(n.end)-x),h0=stacked?5.5:drawH;
   const yy=stacked?y+1.9:y-drawH/2-1.5,active=s.selected.event===n.id;
   round(c,x,yy,wide,h0,2,active?'#ffdfad':'#b5ded4',active?'#fff3d8':'#567177',active?1.25:.63);
   if(n.kind==='roll')stripes(c,x,yy,wide,h0,'#2a3d4cbb');
  }
 }
 const x=g.tickX(s.selected.tick);
 c.save();c.setLineDash([2.3,3]);line(c,[[x,r.top+.5],[x,r.bottom]],'#fff1c4',1.2);c.restore();
 line(c,[[x-3,r.bottom],[x+3,r.bottom],[x,r.bottom-4]],'#ffd6a3',.65,'#ffd6a3');
}
function tray(c,g,w,h){
 for(const t of [...g.pageTargets,...g.ticks]){
  const active=t.kind==='tick'&&t.tick===g.state.selected.tick,bw=t.width-3,off=!t.enabled;
  round(c,t.x-bw/2+1,t.y-16+3,bw,33,5,'#25313c','#77878e');
  round(c,t.x-bw/2,t.y-16,bw,33,5,active?'#e5be94':off?'#34404c':'#4c626d',active?'#ffdeb1':off?'#838d94':'#aab9bb',active?1.66:.85);
  const label=t.kind==='page'?t.direction<0?'‹':'›':String(t.tick).padStart(2,'0');
  text(c,label,t.x,t.y+.4,active?'#2b2930':off?'#c1c2bf':'#f7ead9',t.kind==='page'?18:g.compact?11:13,790);
 }
 const s=g.state,info=s.limit?('分段 '+(g.page+1)+' / '+g.pageCount+' · '+(s.selected.mark==='end'?'窗口结束':'窗口开始')+' '+s.selected.tick+' 格'):'等待装入时间表';
 text(c,info,w*.5,h*.968,'#f1d9bd',g.compact?10.1:12,740,'center',w*.94);
}
const inside=(r,x,y)=>x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;
const same=(a,b)=>a&&b&&a.kind===b.kind&&a.drum===b.drum&&a.tick===b.tick&&a.id===b.id&&a.direction===b.direction;
export function mountTimpani(canvas,{onPick=()=>{},onStep=()=>{}}={}){
 let c;
 try{c=canvas.getContext('2d',{alpha:false});}catch{/* independent native score and editor */}
 if(!c){canvas.dataset.renderer='unavailable';return null;}
 canvas.dataset.renderer='perspective';
 const doc=canvas.ownerDocument,win=doc.defaultView;let view={},hoverPage=null,press=null,key=null,disposed=false,suspended=false;
 const reset=()=>{press=null;};
 const ok=()=>!disposed&&!suspended&&!doc.hidden&&!canvas.hidden&&canvas.isConnected;
 const onScreen=r=>r.width>0&&r.height>0&&r.right>0&&r.bottom>0&&r.left<win.innerWidth&&r.top<win.innerHeight;
 const geom=r=>projectTimpaniControls(r.width,r.height,{...view,timelinePage:hoverPage??view.timelinePage});
 function paint(){
  if(!ok())return;const r=canvas.getBoundingClientRect(),w=r.width,h=r.height;if(!onScreen(r))return;
  const g=geom(r),d=Math.min(win.devicePixelRatio||1,1.8,1720/w),a=Math.round(w*d),b=Math.round(h*d);
  canvas.dataset.timelinePage=String(g.page);
  const stamp=JSON.stringify([w,h,a,b,g.state,g.page]);if(stamp===key)return;key=stamp;
  if(canvas.width!==a)canvas.width=a;if(canvas.height!==b)canvas.height=b;
  c.setTransform(a/w,0,0,b/h,0,0);shop(c,g,w,h);bowls(c,g,w,h);scoreCards(c,g,w,h);timeline(c,g,w,h);tray(c,g,w,h);
 }
 function render(next=view){
  const old=normalize(view),cur=normalize(next),changed=old.score.map(n=>n.id).join(',')!==cur.score.map(n=>n.id).join(',');
  if(changed||old.selected.tick!==cur.selected.tick||Number.isInteger(next?.timelinePage))hoverPage=null;
  view=next;
  if(!changed&&old.selected.event!==cur.selected.event&&cur.selected.event){
   const r=canvas.getBoundingClientRect(),event=cur.score.find(n=>n.id===cur.selected.event);
   if(r.width>1&&event){
    const g=geom(r);if(!(event.start<g.to&&event.end>g.from))hoverPage=Math.floor(event.start/g.pageSize);
   }
  }
  paint();
 }
 function locate(e){
  if(!ok()||!e.isTrusted||e.clientX<0||e.clientY<0||e.clientX>=win.innerWidth||e.clientY>=win.innerHeight)return null;
  const r=canvas.getBoundingClientRect();if(!onScreen(r))return null;
  const x=e.clientX-r.left,y=e.clientY-r.top,g=geom(r);
  return [...g.drums,...g.notes,...g.ticks.filter(p=>p.enabled),...g.pageTargets.filter(p=>p.enabled)].find(v=>inside(v,x,y))??null;
 }
 const far=e=>Math.hypot(e.clientX-press.x,e.clientY-press.y)>9;
 const down=e=>{reset();if(!e.isTrusted||e.isPrimary===false||e.button!==0)return;const p=locate(e);if(p)press={id:e.pointerId,point:p,x:e.clientX,y:e.clientY};};
 const move=e=>{if(press?.id===e.pointerId&&far(e))reset();};
 const up=e=>{
  if(press?.id!==e.pointerId)return;
  const a=press.point,q=far(e)?null:locate(e);reset();if(!same(a,q))return;
  if(q.kind==='page'){hoverPage=geom(canvas.getBoundingClientRect()).page+q.direction;paint();return;}
  if(q.kind==='tick')onPick({kind:'tick',tick:q.tick});
  else if(q.kind==='drum')onPick({kind:'drum',drum:q.drum});
  else onPick({kind:'note',id:q.id});
 };
 const arrows=e=>{
  if(!ok()||!e.isTrusted||!onScreen(canvas.getBoundingClientRect())||e.ctrlKey||e.metaKey||e.altKey||e.isComposing||!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();onStep(e.key==='ArrowLeft'?-1:1);
 };
 const events=[['pointerdown',down],['pointermove',move],['pointerup',up],['pointercancel',reset],['pointerleave',reset],['keydown',arrows]];
 for(const [n,fn] of events)canvas.addEventListener(n,fn);
 const ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(paint):null;
 const io=typeof win.IntersectionObserver==='function'?new win.IntersectionObserver(rows=>{if(rows.some(v=>v.isIntersecting))paint();}):null;
 if(ro)ro.observe(canvas);else win.addEventListener('resize',paint);io?.observe(canvas);
 return {render,suspend(){suspended=true;reset();},resume(){suspended=false;paint();},dispose(){
  disposed=true;reset();ro?.disconnect();io?.disconnect();if(!ro)win.removeEventListener('resize',paint);
  for(const [n,fn] of events)canvas.removeEventListener(n,fn);
 }};
}
