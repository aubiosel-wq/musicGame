import {BAR,END,seconds,VERSIONS} from './large-form-rehearsal-model.js';
const cl=(n,l,h)=>Math.max(l,Math.min(h,n));
const p=(x,y,z)=>[x,y,z],ink={a:'#f5cc96',b:'#a1e6d8'};
const sw={felt:'#e9c890',reed:'#bbd394',glass:'#a9c7e7'};
function project(w,h){
 const k=Math.min(w*.83,h*1.36),a=-.21,c=Math.cos(a),s=Math.sin(a);
 return ([x,y,z])=>{
  const d=8.9+z*c+x*s,q=k/d;
  return [w*.49+(x*c-z*s)*q,h*.58+(z*.58-y)*q,d];
 };
}
const plane=(x,z,w,d,y)=>[p(x,y,z),p(x+w,y,z),p(x+w,y,z+d),p(x,y,z+d)];
const xs=i=>-3.7+i*1.82,zs={a:-1.09,b:1.06};
export function panelPoints(w,h){
 const P=project(w,h);
 return VERSIONS.flatMap(v=>[0,1,2,3].map(block=>{
  const x=xs(block),z=zs[v],pts=plane(x,z,1.62,.92,.54).map(P),[cx,cy]=P(p(x+.81,.54,z+.46));
  return {v,block,cx,cy,pts,x,z};
 }));
}
function line(ctx,pts,c){
 ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
 ctx.strokeStyle=c;ctx.stroke();
}
function face(ctx,pts,c,edge){
 ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
 ctx.fillStyle=c;ctx.fill();if(edge){ctx.strokeStyle=edge;ctx.stroke();}
}
function inside(pts,x,y){
 let hit=false;
 for(let i=0,j=pts.length-1;i<pts.length;j=i++){
  const [a,b]=pts[i],[c,d]=pts[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit;
 }
 return hit;
}
export function mountForm(canvas,select){
 const ctx=canvas.getContext('2d');if(!ctx)return null;
 const win=canvas.ownerDocument.defaultView;
 let scene=null,tiles=[];
 canvas.dataset.renderer='perspective';
 function draw(){
  if(!scene)return;
  const {brief,draft,selected,active}=scene;
  const r=canvas.getBoundingClientRect(),w=r.width||1,h=r.height||1,dpr=cl(win.devicePixelRatio||1,1,2);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
  ctx.setTransform(dpr,0,0,dpr,0,0);
  const P=project(w,h),bg=ctx.createLinearGradient(0,0,w,h);
  bg.addColorStop(0,'#243744');bg.addColorStop(.58,'#35465b');bg.addColorStop(1,'#132d35');
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  const center=ctx.createRadialGradient(w*.48,h*.35,8,w*.49,h*.43,w*.54);
  center.addColorStop(0,'#f1cd8839');center.addColorStop(1,'#152d3200');ctx.fillStyle=center;ctx.fillRect(0,0,w,h);
  ctx.lineWidth=1;
  for(let z=-3;z<4;z+=.46)line(ctx,[P(p(-6,0,z)),P(p(6,0,z))],'#a0bbbb27');
  for(let x=-6;x<7;x+=.51)line(ctx,[P(p(x,0,-3)),P(p(x,0,4))],'#aba7ce23');
  ctx.fillStyle='#f3dcb6';ctx.font='750 '+cl(w*.022,10,15)+'px system-ui';
  ctx.fillText('16 / FORM & ORCHESTRATION',Math.max(16,.055*w),Math.min(h*.14,30));
  tiles=panelPoints(w,h);
  for(const tile of tiles){
   const {x,z,block,v,pts,cx,cy}=tile,setting=draft[v][block],color=ink[v];
   const lit=selected.v===v&&selected.block===block;
   face(ctx,[p(x,.52,z+.92),p(x+1.62,.52,z+.92),p(x+1.62,.15,z+.92),p(x,.15,z+.92)].map(P),'#1b2e3c','#6179898d');
   face(ctx,pts,lit?'#5f5e49':'#314758',lit?'#fff2c8':color+'99');
   face(ctx,plane(x+.13,z+.18,1.36,.12,.56).map(P),sw[setting.carrier],null);
   for(let j=0;j<4;j++){
    const bar=block*4+j,hue=brief.anchor.includes(bar)?'#fdd49270':'#93b9c947';
    face(ctx,plane(x+.13+j*.34,z+.36,.28,.39,.58).map(P),hue,null);
    if(brief.windows.some(n=>n.bar===bar)){
     const [mx,my]=P(p(x+.26+j*.34,.68,z+.55));
     ctx.beginPath();ctx.arc(mx,my,cl(w*.006,1.6,4),0,Math.PI*2);ctx.fillStyle='#fff3ab';ctx.fill();
    }
   }
   ctx.textAlign='center';ctx.font='780 '+cl(w*.019,9,14)+'px system-ui';ctx.fillStyle=color;
   ctx.fillText(v.toUpperCase()+' · '+(block*4+1)+'–'+(block*4+4),cx,cy+Math.max(13,w*.02));
  }
  if(active?.v&&active.bar>=0&&active.bar<16){
   const block=active.bar>>2,x=xs(block)+.13+(active.bar%4)*.34,z=zs[active.v];
   ctx.lineWidth=2.2;line(ctx,[P(p(x+.14,.59,z+.8)),P(p(x+.14,1.42,z+.8))],'#fff2a8');
   const [sx,sy]=P(p(x+.14,1.48,z+.8));ctx.textAlign='center';ctx.fillStyle='#fff1ba';
   ctx.font='760 '+cl(w*.023,10,16)+'px system-ui';ctx.fillText(String(active.bar+1),sx,sy);ctx.lineWidth=1;
  }
  ctx.textAlign='start';
 }
 function click(e){
  const r=canvas.getBoundingClientRect();
  const t=tiles.find(t=>inside(t.pts,e.clientX-r.left,e.clientY-r.top));
  if(t)select(t.v,t.block);
 }
 canvas.addEventListener('click',click);
 const ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(draw):null;
 if(ro)ro.observe(canvas);else win.addEventListener('resize',draw);
 return {render(s){scene=s;draw();},dispose(){ro?.disconnect();win.removeEventListener('resize',draw);canvas.removeEventListener('click',click);}};
}
