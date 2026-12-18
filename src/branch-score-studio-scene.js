import {ROUTES,STATES} from './branch-score-studio-model.js';

const clamp=(n,l,h)=>Math.max(l,Math.min(h,n));
const p=(x,y,z)=>[x,y,z];
const colors={a:'#f4c591',b:'#bda8ef'};
function projector(w,h){
 const f=Math.min(w*.76,h*1.18),a=.19,c=Math.cos(a),s=Math.sin(a);
 return ([x,y,z])=>{
  const depth=9.0+z*c+x*s,k=f/depth;
  return [w*.48+(x*c-z*s)*k,h*.65+(z*.51-y)*k,depth];
 };
}
const plane=(x,z,width,depth,y)=>[p(x,y,z),p(x+width,y,z),p(x+width,y,z+depth),p(x,y,z+depth)];
const center=(lane,i)=>[(lane==='a'?-2.18:2.12)+Math.sin(i*Math.PI)*(lane==='a'?-.59:.85),2.05-i*5.1];
export function gatePoints(w,h){
 const P=projector(w,h);
 return ['a','b'].map(id=>{
  const [x,z]=center(id,0),[cx,cy]=P(p(x,.51,z+.23));
  return {id,cx,cy,pts:plane(x-.97,z-.19,1.94,.85,.51).map(P)};
 });
}
export function switchPoints(w,h){
 const P=projector(w,h);
 return [['priority',-.77],['repeat',.65]].map(([id,x])=>{
  const [cx,cy]=P(p(x,.60,1.05));
  return {id,cx,cy,pts:plane(x-.63,.63,1.26,.84,.60).map(P),
    base:plane(x-.68,.61,1.36,.91,.17).map(P)};
 });
}
function polygon(ctx,pts,color,edge){
 ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
 ctx.fillStyle=color;ctx.fill();if(edge){ctx.strokeStyle=edge;ctx.stroke();}
}
function line(ctx,pts,color){
 ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
 ctx.strokeStyle=color;ctx.stroke();
}
function inside(pts,x,y){
 let v=false;
 for(let i=0,j=pts.length-1;i<pts.length;j=i++){
  const [ax,ay]=pts[i],[bx,by]=pts[j];
  if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)v=!v;
 }
 return v;
}
export function mountBranch(canvas,walk){
 const ctx=canvas.getContext('2d');if(!ctx)return null;
 const win=canvas.ownerDocument.defaultView;
 let state=null,r=null,gates=[],switches=[];
 canvas.dataset.renderer='perspective';
 function draw(){
  if(!state)return;
  const {id,t,state:music,done,policy={}}=state;
  r=canvas.getBoundingClientRect();
  const w=r.width||1,h=r.height||1,dpr=clamp(win.devicePixelRatio||1,1,2);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
   canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);
  const P=projector(w,h);
  const bg=ctx.createLinearGradient(0,0,w,h);
  bg.addColorStop(0,'#232844');bg.addColorStop(.63,'#382c4c');bg.addColorStop(1,'#1f2b41');
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  const flare=ctx.createRadialGradient(w*.49,h*.42,7,w*.5,h*.48,w*.54);
  flare.addColorStop(0,'#f5b36c37');flare.addColorStop(1,'#19234100');ctx.fillStyle=flare;ctx.fillRect(0,0,w,h);
  ctx.lineWidth=1;
  for(let z=-4;z<=4;z+=.5)line(ctx,[P(p(-6,0,z)),P(p(6,0,z))],'#c9bcd925');
  for(let x=-6;x<=6;x+=.53)line(ctx,[P(p(x,0,-4)),P(p(x,0,4))],'#a5a7cf29');
  for(const route of ['b','a']){
   const color=colors[route],steps=20;
   for(let i=steps-1;i>=0;i--){
    const [x,z]=center(route,i/steps),[ex,ez]=center(route,(i+1)/steps);
    polygon(ctx,[p(x-.71,.18,z),p(x+.71,.18,z),p(ex+.71,.18,ez),p(ex-.71,.18,ez)].map(P),
      i%2?'#282c42':'#30334a',route===id?color+'9a':color+'42');
    line(ctx,[P(p(x-.65,.28,z)),P(p(ex-.65,.28,ez))],color+'98');
    line(ctx,[P(p(x+.65,.28,z)),P(p(ex+.65,.28,ez))],color+'98');
   }
   for(const e of ROUTES[route].inputs){
    const [x,z]=center(route,e.t/ROUTES[route].end);
    const tall=e.type==='trip'?.61:e.type==='clear'?.46:.32;
    const active=route===id&&Math.abs(t-e.t)<=1;
    line(ctx,[P(p(x+.71,.24,z)),P(p(x+.71,tall+.25,z))],active?'#fff1aa':color+'b0');
    const v=P(p(x+.71,tall+.25,z));
    ctx.beginPath();ctx.arc(v[0],v[1],active?3.5:1.7,0,Math.PI*2);ctx.fillStyle=active?'#fff1aa':color;ctx.fill();
   }
  }
  gates=gatePoints(w,h);
  for(const g of gates){
   polygon(ctx,g.pts,id===g.id?'#69546b':'#39354a',colors[g.id]);
   ctx.font='800 '+clamp(w*.04,13,24)+'px system-ui';ctx.textAlign='center';
   ctx.fillStyle=colors[g.id];ctx.fillText(g.id.toUpperCase(),g.cx,g.cy+5);
  }
  switches=switchPoints(w,h);
  for(const q of switches){
   const good=q.id==='priority'?policy.priority==='safety':policy.repeat==='once';
   const label=q.id==='priority'?(good?'警优':'新优'):(good?'一次':'重复');
   polygon(ctx,q.base,'#231e32','#957e98');
   polygon(ctx,q.pts,good?'#406a64':'#443a51',good?'#a8eedb':'#c3aacd');
   ctx.font='800 '+clamp(w*.027,10,17)+'px system-ui';ctx.textAlign='center';
   ctx.fillStyle=good?'#e2ffff':'#eed9ee';ctx.fillText(label,q.cx,q.cy+4);
  }
  if(id){
   const [x,z]=center(id,clamp(t/ROUTES[id].end,0,1)),tint=STATES[music]?.tone||'#eeeeee';
   polygon(ctx,[p(x-.34,.25,z+.29),p(x+.34,.25,z+.29),p(x+.33,.75,z+.29),p(x-.33,.75,z+.29)].map(P),'#252735',tint);
   polygon(ctx,plane(x-.34,z-.32,.68,.61,.75).map(P),tint,tint);
   const [sx,sy]=P(p(x,1.04,z));ctx.font='750 '+clamp(w*.021,10,15)+'px system-ui';
   ctx.fillStyle=tint;ctx.fillText(done?'完成':STATES[music]?.name||'',sx,sy);
  }
  ctx.textAlign='start';ctx.font='750 '+clamp(w*.023,10,16)+'px system-ui';ctx.fillStyle='#f1d9b9';
  ctx.fillText('BRANCH / STATE TRANSPORT',Math.max(13,w*.05),Math.min(30,h*.13));
 }
 function click(e){
  if(!r)return;
  const live=canvas.getBoundingClientRect();
  const x=e.clientX-live.left,y=e.clientY-live.top;
  const g=[...switches,...gates].find(q=>inside(q.pts,x,y)||Math.hypot(q.cx-x,q.cy-y)<=10);
  if(g)walk(g.id);
 }
 canvas.addEventListener('click',click);
 const ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(draw):null;
 if(ro)ro.observe(canvas);else win.addEventListener('resize',draw);
 return {render(s){state=s;draw();},dispose(){ro?.disconnect();win.removeEventListener('resize',draw);canvas.removeEventListener('click',click);}};
}
