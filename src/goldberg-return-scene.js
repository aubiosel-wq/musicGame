import {TAKE_IDS,TAKES} from './goldberg-return-model.js';

const point=(x,y,z)=>[x,y,z];
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
function camera(w,h){
  const f=Math.min(w*.78,h*1.24), a=-.23, c=Math.cos(a),s=Math.sin(a);
  return ([x,y,z])=>{
    const right=x*c-z*s,depth=8.4+z*c+x*s,k=f/depth;
    return [w*.47+right*k,h*.65+(z*.63-y)*k,depth];
  };
}
const height=1.12,radius=.64;
const rail=(take)=>take==='open'?-1.7:1.4;
const head=(x,z,y=height+radius)=>point(x,y,z);
function arc(ctx,p,x,z,tint){
  const colors=['#2a2e40','#4a5262','#69707b','#474a61','#343a50','#23283b'];
  for(let i=0;i<28;i++){
    const a=i*Math.PI/14, b=(i+1)*Math.PI/14;
    const p1=[height+Math.cos(a)*radius,z+Math.sin(a)*radius];
    const p2=[height+Math.cos(b)*radius,z+Math.sin(b)*radius];
    if(i>=7&&i<=20)continue;
    face(ctx,[point(x-3.13,...p1),point(x-3.13,...p2),point(x+3.13,...p2),point(x+3.13,...p1)].map(p),colors[Math.min(5,Math.round(Math.abs(i>14?28-i:i)/1.4))],null);
  }
  for(const xx of [x+3.13,x-3.13]){
    const ring=r=>Array.from({length:25},(_,i)=>{
      const a=i*Math.PI/12;return p(point(xx,height+r*Math.cos(a),z+r*Math.sin(a)));
    });
    face(ctx,ring(radius+.025),'#33384b',tint+'88');face(ctx,ring(radius*.76),'#161b2a','#a4b3ba66');
    face(ctx,ring(.12),'#d1b17d','#fff1c288');
  }
}
function face(ctx,points,fill,stroke){
  ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}
}
function line(ctx,points,color){
  ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.strokeStyle=color;ctx.stroke();
}
const markerX=(track,ms)=>-2.85+(ms-track.from)/(track.to-track.from)*5.7;
export function markerPoints(w,h,round){
  const p=camera(w,h);
  return TAKE_IDS.flatMap(take=>round.tracks[take].marks.map((ms,i)=>{
    const [x,y,depth]=p(head(markerX(round.tracks[take],ms),rail(take)));
    return {take,i,x,y,depth,ms};
  }));
}
export function mountGoldberg(canvas,onMark){
  const ctx=canvas.getContext('2d');
  if(!ctx)return null;
  const win=canvas.ownerDocument.defaultView;
  let state=null,targets=[],hit=15,paintedWidth=0,paintedHeight=0;
  canvas.dataset.renderer='perspective';
  function draw(){
    if(!state)return;
    const {round,pins,playing}=state;
    const rect=canvas.getBoundingClientRect();
    const w=Math.max(1,rect.width),h=Math.max(1,rect.height),dpr=clamp(win.devicePixelRatio||1,1,2);
    paintedWidth=w;paintedHeight=h;
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);hit=clamp(w*.027,11,23);
    const p=camera(w,h),shade=ctx.createLinearGradient(0,0,w,h);
    shade.addColorStop(0,'#222940');shade.addColorStop(.5,'#1a2030');shade.addColorStop(1,'#302131');
    ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
    const wash=ctx.createRadialGradient(w*.52,h*.43,8,w*.5,h*.45,w*.47);
    wash.addColorStop(0,'#84677942');wash.addColorStop(1,'#14182700');ctx.fillStyle=wash;ctx.fillRect(0,0,w,h);
    ctx.lineWidth=1;
    for(let z=-4;z<5;z+=.45)line(ctx,[p(point(-7,0,z)),p(point(7,0,z))],'#aba7ba26');
    for(let x=-7;x<8;x+=.55)line(ctx,[p(point(x,0,-4)),p(point(x,0,5))],'#798fb32a');
    ctx.font='700 '+clamp(w*.027,10,17)+'px system-ui';ctx.fillStyle='#f3d9ab';
    ctx.fillText(round.number+' / '+(round.id==='guide'?'OPENING PHRASE':'FINAL CADENCE'),clamp(w*.058,12,31),clamp(h*.14,25,39));
    targets=markerPoints(w,h,round);
    for(const take of TAKE_IDS){
      const z=rail(take),t=round.tracks[take],color=TAKES[take].tint;
      face(ctx,[point(-3.38,0,z-.68),point(3.43,0,z-.68),point(3.43,0,z+.68),point(-3.38,0,z+.68)].map(p),'#141726','#62576b');
      arc(ctx,p,0,z,color);
      for(let i=0;i<55;i++){
        const x=-3.03+i*.11;
        line(ctx,[p(head(x,z-.49,height+.45)),p(head(x,z+.44,height+.45))],i%5===0?'#d2b5a25b':'#bfc2c62e');
      }
      const p0=p(head(-3.18,z));ctx.fillStyle=color;ctx.textAlign='right';
      ctx.font='800 '+clamp(w*.028,10,18)+'px system-ui';ctx.fillText(TAKES[take].symbol,Math.max(14,p0[0]-7),p0[1]+5);
      ctx.textAlign='start';
      for (const u of targets.filter(u=>u.take===take)){
        const matching=pins[take].flatMap((pin,i)=>pin?.mark===u.i?[i]:[]);
        ctx.beginPath();ctx.arc(u.x,u.y,hit*.35+(matching.length?1.8:0),0,Math.PI*2);
        ctx.fillStyle=matching.length?color:'#1a2134';ctx.fill();ctx.strokeStyle=color;ctx.stroke();
        if(matching.length){
          ctx.fillStyle='#fff1c5';ctx.font='700 '+clamp(w*.02,9,13)+'px system-ui';ctx.textAlign='center';
          ctx.fillText(matching.map(n=>n===0?'起':'止').join('/'),u.x,u.y-11);ctx.textAlign='start';
        }
      }
      if(playing?.take===take){
        const x=markerX(t,clamp(playing.sourceMs,t.from,t.to));
        ctx.lineWidth=2;
        line(ctx,[p(head(x,z,2.27)),p(head(x,z,1.76))],'#fff1ae');
        const at=p(head(x,z,1.76));ctx.beginPath();ctx.arc(at[0],at[1],3.5,0,Math.PI*2);ctx.fillStyle='#fff5bd';ctx.fill();ctx.lineWidth=1;
      }
    }
  }
  function click(event){
    if(!state)return;
    // Scrolling moves the viewport origin without changing the Canvas size.
    const rect=canvas.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    if(rect.width!==paintedWidth||rect.height!==paintedHeight)draw();
    const x=event.clientX-rect.left,y=event.clientY-rect.top;
    const closest=targets.map(v=>({...v,dist:Math.hypot(x-v.x,y-v.y)})).sort((a,b)=>a.dist-b.dist)[0];
    if(closest?.dist<=hit)onMark(closest.take,closest.i);
  }
  canvas.addEventListener('click',click);
  const ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(draw):null;
  if(ro)ro.observe(canvas);else win.addEventListener('resize',draw);
  return {render(s){state=s;draw();},dispose(){ro?.disconnect();win.removeEventListener('resize',draw);canvas.removeEventListener('click',click);}};
}
