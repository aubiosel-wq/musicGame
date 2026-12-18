import { WALLS, WALL_INFO } from './early-field-model.js';
import {createDepthBackdrop} from './early-field-depth.js';

export function fieldLayout(w,h,lab){
  const scale=Math.min(w/(lab.width+5.3),h/(lab.depth*.40+5.0)),x0=w*.49,y0=(h-70)*.68,pan=lab.id==='transfer'?-.13:.13;
  function point(p,y=0){
    const wx=p.x-lab.width/2,wz=p.z-lab.depth/2,rx=wx*Math.cos(pan)-wz*Math.sin(pan),rz=wz*Math.cos(pan)+wx*Math.sin(pan);
    const f=13/(13-rz*.82+y*.33);
    return [x0+rx*scale*f,y0+(rz*.40-y*.92)*scale*f];
  }
  const span=Math.min(w-18,420),step=span/WALLS.length,left=(w-span)/2;
  const occupied=[point(lab.source,.79)],seatPads=lab.seats.map((seat,id)=>{
    const anchor=point(seat,.25);
    const shifts=[[0,0],[20,0],[-20,0],[0,20],[0,-20],[22,16],[-22,16],[22,-16],[-22,-16],[32,0],[-32,0],[0,32],[0,-32],[34,24],[-34,24],[34,-24],[-34,-24]];
    const p=shifts.map(([dx,dy])=>[anchor[0]+dx,anchor[1]+dy]).find(([x,y])=>
      x>=16&&x<=w-16&&y>=16&&y<=h-83&&occupied.every(([ox,oy])=>Math.hypot(x-ox,y-oy)>=27))??anchor;
    occupied.push(p);return {id,p,anchor};
  });
  return {point,wallPads:WALLS.map((id,i)=>({id,x:left+i*step+2,y:h-55,w:step-4,h:45})),seatPads};
}

const swatches={
  hard:{front:'#55566b',top:'#9293a6'},
  panel:{front:'#558b86',top:'#92bcad'},
  felt:{front:'#ad7962',top:'#d5a687'}
};
const colors={west:'#e3b38f',east:'#a1d3e1',near:'#d4c3ec',far:'#8bd1b1',direct:'#ffe3a2'};
export function fieldScene(canvas,onWall,onSeat){
  let ctx;try{ctx=canvas.getContext('2d',{alpha:true});}catch{}
  if(!ctx)return null;
  let w=0,h=0,state,frame=null,layout;
  const backdrop=canvas.ownerDocument.getElementById('ef-depth'),roomElement=canvas.parentElement;
  const highContrast=canvas.ownerDocument.defaultView.matchMedia('(forced-colors: active)');
  let depthEngine=null,triedDepth=false;
  function depthForFrame(){
    if(highContrast.matches||!backdrop)return null;
    if(!triedDepth){triedDepth=true;depthEngine=createDepthBackdrop(backdrop,()=>redraw());}
    return depthEngine;
  }
  const shape=(points,fill,stroke)=>{
    ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
    if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}
  };
  const line=(p,q,color,width=1,dash=[])=>{
    ctx.beginPath();ctx.moveTo(...p);ctx.lineTo(...q);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);ctx.lineWidth=1;
  };
  const label=(s,x,y,color='#f5e7cb',size=11,align='center')=>{
    ctx.font='700 '+size+'px system-ui';ctx.textBaseline='middle';ctx.textAlign=align;ctx.fillStyle=color;ctx.fillText(s,x,y);
  };
  const ball=(p,r,c,stroke)=>{
    ctx.beginPath();ctx.arc(...p,r,0,Math.PI*2);ctx.fillStyle=c;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}
  };
  function paint(){
    frame=null;if(!state)return;
    const bb=canvas.getBoundingClientRect();w=Math.round(bb.width);h=Math.round(bb.height);
    if(!w||!h)return;
    const dpr=Math.min(2,devicePixelRatio||1),sw=Math.round(w*dpr),sh=Math.round(h*dpr);
    if(canvas.width!==sw||canvas.height!==sh){canvas.width=sw;canvas.height=sh;}
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.lineWidth=1;
    const {lab,draft,stats,focus}=state,Width=lab.width,Depth=lab.depth,alto=2.6,mirror=lab.id==='transfer';
    layout=fieldLayout(w,h,lab);
    const pt=(p)=>layout.point({x:p[0],z:p[2]},p[1]);
    const poly=(p,...s)=>shape(p.map(pt),...s);
    const bar=(a,b,...r)=>line(pt(a),pt(b),...r);
    const gpu=depthForFrame()?.draw(w,h,state)===true;
    if(backdrop)backdrop.hidden=!gpu;
    roomElement.dataset.tone=mirror?'cold':'warm';
    ctx.clearRect(0,0,w,h);
    const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,mirror?'#1c3041':'#2a302b');sky.addColorStop(.81,mirror?'#405864':'#544b42');sky.addColorStop(1,'#242831');
    if(!gpu){ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);}
    const pool=ctx.createRadialGradient(w*.54,h*.20,4,w*.54,h*.20,w*.58);
    pool.addColorStop(0,mirror?'#8fc0ce55':'#fac59852');pool.addColorStop(1,'#b9b9bb00');
    if(!gpu){ctx.fillStyle=pool;ctx.fillRect(0,0,w,h);}
    const panels=(a,b,side,height=alto)=>{
      const [x,z]=a,[u,v]=b,color=swatches[draft.wall[side]],full=height>1;
      poly([[x,0,z],[u,0,v],[u,height,v],[x,height,z]],color.front,focus===side?colors[side]:'#c0bba17a');
      const n=Math.round(Math.hypot(x-u,z-v)*4);
      for(let i=1;i<n;i++){
        const pos=i/n,xx=x+(u-x)*pos,zz=z+(v-z)*pos;
        bar([xx,.045,zz],[xx,height-.035,zz],i%3===0?(full?'#d8bf9f74':'#c2ab9cb0'):'#17203b66');
      }
      bar([x,height,z],[u,height,v],color.top,2);
    };
    // Open-front cutaway: rear and left sides keep full height while near/right retain a parapet.
    if(!gpu){
    panels([0,0],[Width,0],'near');
    panels([0,Depth],[0,0],'west');
    poly([[0,0,0],[Width,0,0],[Width,0,Depth],[0,0,Depth]],mirror?'#384b59':'#4c4b45','#c1ad997c');
    for(let i=0;i<=Width;i+=.36)bar([i,0,0],[i,0,Depth],i%1<.12?'#e5b98e56':'#24364064');
    for(let z=0;z<Depth;z+=.60)bar([0,0,z],[Width,0,z],mirror?'#80a1b388':'#8a976e59');
    panels([Width,0],[Width,Depth],'east',.32);
    panels([Width,Depth],[0,Depth],'far',.32);
    }else if(WALLS.includes(focus)){
      const limits={
        near:[[0,alto,0],[Width,alto,0]],
        west:[[0,alto,Depth],[0,alto,0]],
        east:[[Width,.32,0],[Width,.32,Depth]],
        far:[[Width,.32,Depth],[0,.32,Depth]],
      };
      bar(...limits[focus],'#182628d9',4);
      bar(...limits[focus],colors[focus],2.1);
    }
    const floor=(p,y=0)=>layout.point(p,y);
    for(const p of stats.echoes){
      const is=focus===p.id,bright=focus==='all'||is;
      const edge=colors[p.id]+(bright?'ff':'77');
      if(gpu){
        const contrast=bright?'#182425dd':'#1c2b2d73';
        line(floor(p.origin,.63),floor(p.touch,.63),contrast,is?4.7:3.3,[5,5]);
        line(floor(p.touch,.63),floor(p.seat,.63),contrast,is?4.7:3.3,[5,5]);
      }
      line(floor(p.origin,.63),floor(p.touch,.63),edge,is?2.5:1.35,[5,5]);
      line(floor(p.touch,.63),floor(p.seat,.63),edge,is?2.5:1.35,[5,5]);
      if(bright)ball(floor(p.touch,.63),is?4.5:3.1,colors[p.id],'#29313a');
    }
    if(gpu)line(floor(lab.source,.68),floor(stats.direct.seat,.68),'#1b251fce',focus==='direct'?5:4);
    line(floor(lab.source,.68),floor(stats.direct.seat,.68),colors.direct+(focus==='all'||focus==='direct'?'ff':'80'),focus==='direct'?3:2);
    const sp=lab.source,offsets=.19,sx=sp.x,sz=sp.z;
    poly([[sx-offsets,.04,sz+.13],[sx+offsets,.04,sz+.13],[sx+offsets,.51,sz+.13],[sx-offsets,.51,sz+.13]],'#283337','#d6d5b3');
    poly([[sx-offsets,.51,sz+.13],[sx+offsets,.51,sz+.13],[sx+offsets,.51,sz-.14],[sx-offsets,.51,sz-.14]],'#a2ad9d','#e1dfc2');
    const head=floor(sp,.29);ball(head,4,'#b5c9b9','#303d40');
    const signal=floor(sp,.79);ball(signal,8,'#917956','#ffdfa9');label('源',signal[0],signal[1], '#fff0cc',9);
    const all=layout.seatPads.filter(p=>p.id!==draft.seat).concat(layout.seatPads.filter(p=>p.id===draft.seat));
    for(const p of all){
      const hit=p.id===draft.seat;
      if(p.p!==p.anchor&&(p.p[0]!==p.anchor[0]||p.p[1]!==p.anchor[1])){
        line(p.p,p.anchor,'#1d2c3cf2',3);line(p.p,p.anchor,hit?'#ffe6a8':'#bcd9e3',1.2);
        ball(p.anchor,2.1,hit?'#ffe6a8':'#c6e3e8','#24353e');
      }
      ball(p.p,hit?13:10,hit?'#6c583c':'#2c3d48',hit?'#ffe6a8':'#adc9cd');
      label(String(p.id+1),...p.p,hit?'#ffe6a8':'#e8eeee',10);
    }
    ctx.fillStyle='#202a31';ctx.fillRect(0,h-65,w,65);line([0,h-65],[w,h-65],'#958774');
    for(const p of layout.wallPads){
      const ph=swatches[draft.wall[p.id]],sel=focus===p.id;
      shape([[p.x,p.y+7],[p.x+5,p.y],[p.x+p.w-5,p.y],[p.x+p.w,p.y+7]],ph.top,'#adab97');
      ctx.fillStyle=ph.front;ctx.fillRect(p.x,p.y+7,p.w,p.h-7);
      ctx.strokeStyle=sel?colors[p.id]:'#99969a';ctx.strokeRect(p.x+.5,p.y+7.5,p.w-1,p.h-8);
      label(WALL_INFO[p.id],p.x+p.w/2,p.y+23,'#fff5e6',12);
    }
    canvas.dataset.renderer='perspective';canvas.dataset.depth=gpu?'webgl2':'canvas';canvas.dataset.seat=String(draft.seat);canvas.dataset.focus=focus;
  }
  const redraw=()=>{if(frame===null)frame=requestAnimationFrame(paint);};
  canvas.addEventListener('click',e=>{
    if(!layout)return;
    const b=canvas.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top;
    const wall=layout.wallPads.find(p=>x>=p.x&&x<=p.x+p.w&&y>=p.y&&y<=p.y+p.h);
    if(wall){onWall(wall.id);return;}
    const closest=layout.seatPads.map(p=>({...p,dist:Math.hypot(p.p[0]-x,p.p[1]-y)})).sort((a,b)=>a.dist-b.dist)[0];
    if(closest?.dist<=20)onSeat(closest.id);
  });
  if(typeof ResizeObserver==='function')new ResizeObserver(redraw).observe(canvas);else addEventListener('resize',redraw);
  highContrast.addEventListener?.('change',redraw);
  return {update(s){state=s;redraw();}};
}
