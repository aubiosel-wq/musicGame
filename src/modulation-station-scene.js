const eye=[-.8,9.6,-14.2], dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0), norm=v=>v.map(x=>x/Math.hypot(...v));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const f=norm(eye.map(x=>-x)), r=norm(cross([0,1,0],f)), u=cross(f,r);
const STATIONS=[[-1.35,.36,-.04],[.88,.36,1.12],[2.91,.36,1.97],[4.89,.36,2.58]];
const HOME=[[-7.7,0,-3.3],[-5.1,0,-2.06],[-3.19,0,-1.1],[-1.35,0,-.04]];
const NEW=[STATIONS[0],[.87,0,1.12],[2.91,0,1.97],[4.89,0,2.58],[7.8,0,3.08]];
const OLD_BRANCH=[STATIONS[0],[.62,0,-.2],[2.91,0,-1.18],[5.42,0,-2.14],[7.62,0,-3.26]];
const HOME_COLOR='#61e1ca', DEST_COLOR='#f2b580', SWITCH_COLOR='#fde1a4';
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
const plane=([x,,z])=>[x,.04,z];
const jitter=n=>((Math.sin(n*273.722)*90917.8)%1+1)%1;

export function mountModulationScene(canvas,fallback,onSelect){
  let ctx;
  try{ctx=canvas?.getContext('2d');}catch{/* native alternatives remain */}
  if(!ctx){canvas?.setAttribute('hidden','');fallback.hidden=false;return {paint(){}};}
  const cache=document.createElement('canvas'), back=cache.getContext('2d');
  let w=0,h=0,dpr=1,state={slots:[],active:0},boxes=[];
  function project(a){
    const v=a.map((x,i)=>x-eye[i]),depth=dot(v,f),focal=Math.min(w/18.1,h/10.2)*Math.hypot(...eye)/Math.max(2,depth);
    return [w*.5+focal*dot(v,r),h*.51-focal*dot(v,u)];
  }
  const poly=(g,points,color)=>{
    const path=points.map(project);g.beginPath();for(const [i,p] of path.entries())i?g.lineTo(...p):g.moveTo(...p);
    g.closePath();g.fillStyle=color;g.fill();
  };
  const stroke=(g,points,color,width=1)=>{
    g.beginPath();for(const [i,p] of points.map(project).entries())i?g.lineTo(...p):g.moveTo(...p);
    g.strokeStyle=color;g.lineWidth=width;g.lineJoin='round';g.lineCap='round';g.stroke();
  };
  function glow(g,p,color,rad){
    const [x,y]=project(p),lg=g.createRadialGradient(x,y,0,x,y,rad);
    lg.addColorStop(0,color);lg.addColorStop(1,'transparent');g.fillStyle=lg;g.fillRect(x-rad,y-rad,rad*2,rad*2);
  }
  function block(g,x,y,z,dx,dy,dz,colors){
    const corners=[[x-dx,y,z-dz],[x+dx,y,z-dz],[x+dx,y,z+dz],[x-dx,y,z+dz]];
    const top=corners.map(([a,b,c])=>[a,b+dy,c]);
    poly(g,[corners[1],corners[2],top[2],top[1]],colors[2]);
    poly(g,[corners[0],corners[1],top[1],top[0]],colors[1]);
    poly(g,top,colors[0]);
  }
  function track(g,points,color){
    for(let a=0;a<points.length-1;a++){
      const [x,y]=[plane(points[a]),plane(points[a+1])],dr=y[0]-x[0],dz=y[2]-x[2],m=Math.hypot(dr,dz),v=[-dz/m,0,dr/m];
      const offset=(p,t,up=0)=>[p[0]+v[0]*t,p[1]+up,p[2]+v[2]*t];
      stroke(g,[x,y],'#081312',10);
      for(let i=0;i<m;i+=.25){
        const p=mix(x,y,i/m);stroke(g,[offset(p,-.38),offset(p,.38)],'#476258',2.1);
      }
      for(const t of [-.221,.221]){stroke(g,[offset(x,t,.065),offset(y,t,.065)],'#436158',2);stroke(g,[offset(x,t,.091),offset(y,t,.091)],color,.8);}
    }
  }
  function scenery(g){
    const sky=g.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#091b22');sky.addColorStop(.53,'#163c40');sky.addColorStop(1,'#0b201e');g.fillStyle=sky;g.fillRect(0,0,w,h);
    g.fillStyle='#accde3';for(let i=0;i<92;i++){g.globalAlpha=.13+jitter(i+212)*.28;g.fillRect(jitter(i+7)*w,jitter(i+101)*h*.47,.65+jitter(i+401),.7);}
    g.globalAlpha=1;
    const moon=project([7.32,7.25,11.2]);const aerosol=g.createRadialGradient(...moon,1,...moon,w*.19);
    aerosol.addColorStop(0,'#f2c18760');aerosol.addColorStop(.16,'#e4ae6f2c');aerosol.addColorStop(1,'transparent');
    g.fillStyle=aerosol;g.fillRect(0,0,w,h);g.beginPath();g.arc(...moon,Math.max(7,w*.025),0,Math.PI*2);g.fillStyle='#ffddac';g.fill();
    for(let layer=0;layer<3;layer++){
      const ridge=Array.from({length:25},(_,i)=>[-37+i*3.1,1.2+layer*.38+jitter(i+layer*171)*2.3,12.5+layer*5]);
      for(let i=0;i<24;i++)poly(g,[...ridge.slice(i,i+2),[ridge[i+1][0],-.7,ridge[i+1][2]],[ridge[i][0],-.7,ridge[i][2]]],['#112f34','#194045','#284c4f'][layer]);
    }
    poly(g,[[-22,-.05,-15],[22,-.05,-15],[22,-.05,12],[-22,-.05,12]],'#153130');
    for(let x=-14;x<=14;x+=.65)stroke(g,[[x,0,-9],[x,0,9]],'#2c4c4780',.63);
    for(let z=-9;z<=9;z+=.65)stroke(g,[[-14,0,z],[14,0,z]],'#2c4c4780',.63);
    poly(g,[[-8.5,.005,-4.54],[7.9,.005,-4.54],[8.5,.005,4.45],[-9,.005,4.45]],'#243b36');
    for(let x=-8.2;x<8.3;x+=.55)for(let z=-4.25;z<4.4;z+=.55){
      const n=jitter(x+z*34.1);
      if(n>.82)poly(g,[[x,.019,z],[x+.53,.019,z],[x+.53,.019,z+.53],[x,.019,z+.53]],n>.96?'#50605233':'#121e2250');
    }
    for(const side of [-1,1]){
      const x=side*6.34,z=side*2.82,c=side<0?HOME_COLOR:DEST_COLOR;
      block(g,x,0,z,1.12,.19,1.03,['#597067','#293f3a','#324b41']);
      block(g,x,.19,z,.84,1.18,.76,['#36524b','#2a423b','#263831']);
      block(g,x,1.37,z,1,.17,.91,['#627168','#3c5047','#34473e']);
      block(g,x,1.54,z,1.04,.075,.94,['#8b9981','#57705b','#405649']);
      for(const s of [-1,0,1]){
        const v=x+s*.45;
        poly(g,[[v-.13,.56,z-.77],[v+.13,.56,z-.77],[v+.13,1.16,z-.77],[v-.13,1.16,z-.77]],'#172624');
        poly(g,[[v-.09,.63,z-.779],[v+.09,.63,z-.779],[v+.09,1.09,z-.779],[v-.09,1.09,z-.779]],c+'bb');
        glow(g,[v,.81,z-.8],c+'38',Math.max(8,w*.031));
      }
      stroke(g,[[x+.64,1.59,z+.4],[x+.64,2.2,z+.4]],'#667c6b',2);
      stroke(g,[[x+.4,2.17,z+.4],[x+.87,2.17,z+.4]],c+'b0',1.5);
    }
    track(g,OLD_BRANCH,'#819186');track(g,NEW,DEST_COLOR);track(g,HOME,HOME_COLOR);
    for(const [x,,z] of [...STATIONS].reverse()){
      block(g,x,.02,z,.58,.095,.49,['#838d6a','#3c4f44','#4f6557']);
      block(g,x,.11,z,.44,.24,.335,['#687c61','#3a564b','#526858']);
    }
  }
  function draw(){
    if(!w||!h)return;
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    if(back)ctx.drawImage(cache,0,0,w,h);else scenery(ctx);
    boxes=[];
    for(let i=3;i>=0;i--){
      const pos=STATIONS[i], [x,y,z]=pos,c=i===0?SWITCH_COLOR:DEST_COLOR;
      const active=state.active===i, filled=Boolean(state.slots[i]), reviewed=state.checks!=null;
      const sig=reviewed?(state.checks[i]?HOME_COLOR:'#ff9d91'):c;
      if(active||filled)glow(ctx,[x,y+.10,z],sig+(active?'71':'42'),Math.max(15,w*.085));
      block(ctx,x,y,z,.40,.19,.35,[filled?sig:'#96a58b',filled?'#59624a':'#4a6456','#516658']);
      if(active){
        const q=[[x-.53,y+.28,z-.44],[x+.53,y+.28,z-.44],[x+.53,y+.28,z+.44],[x-.53,y+.28,z+.44]];
        stroke(ctx,[...q,q[0]],'#fff7cf',1.4);
      }
      const [sx,sy]=project([x,y+.25,z]);
      ctx.font='700 '+Math.max(10,Math.min(14,w*.028))+'px ui-monospace, monospace';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillStyle=filled?'#162a27':'#101c1e';ctx.fillText(String(i+1),sx,sy+1);
      if(filled){
        const chip=state.slots[i],labelY=sy-17;
        const tw=ctx.measureText(chip).width+12;
        ctx.fillStyle='#0b211fee';ctx.fillRect(sx-tw/2,labelY-8,tw,16);
        ctx.fillStyle=sig;ctx.fillText(chip,sx,labelY);
      }
      boxes.push({i,sx,sy});
    }
    if(state.train!=null){
      const n=state.train;const p=n<4?plane(HOME[n]):n<8?plane(STATIONS[n-4]):[5.3+(n-8)*.66,.06,2.73+(n-8)*.11];
      const c=n<4?HOME_COLOR:n===4?SWITCH_COLOR:DEST_COLOR,[x,,z]=p;
      glow(ctx,[x,.29,z],c+'ba',Math.max(25,w*.11));stroke(ctx,[[x-.65,.23,z-.27],[x+.64,.23,z-.27]],c,2.3);
      block(ctx,x,.26,z,.40,.18,.24,[c,'#29483d','#4b6a52']);
    }
  }
  function resize(){
    const rect=canvas.getBoundingClientRect(); w=rect.width;h=rect.height;if(!w||!h)return;
    dpr=Math.max(1,Math.min(2,devicePixelRatio||1));canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    cache.width=canvas.width;cache.height=canvas.height;
    if(back){back.setTransform(dpr,0,0,dpr,0,0);scenery(back);}draw();
  }
  canvas.addEventListener('click',e=>{
    const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
    const closest=boxes.map(b=>({...b,d:Math.hypot(x-b.sx,y-b.sy)})).sort((a,b)=>a.d-b.d)[0];
    if(closest&&closest.d<23)onSelect(closest.i);
  });
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(canvas);else window.addEventListener('resize',resize);
  resize();
  return {paint(s){state=s;draw();}};
}
