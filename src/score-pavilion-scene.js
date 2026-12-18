import { isBlack, noteName } from './score-pavilion-model.js';

const P = (x, y, z) => [x, y, z];
const white = [], black = [];
for(let note = 48; note <= 71; note++){
  if(isBlack(note)) black.push({ note, x: white.length - 7 });
  else white.push({ note, x: white.length - 6.5 });
}

function polygon(ctx, pts, fill, outline, weight = 1, close = true) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for(const p of pts.slice(1)) ctx.lineTo(p[0], p[1]);
  if(close) ctx.closePath();
  if(fill){ ctx.fillStyle=fill; ctx.fill(); }
  if(outline){ ctx.strokeStyle=outline; ctx.lineWidth=weight; ctx.stroke(); }
}

function contains(p, points) {
  let inside = false;
  for (let i=0,j=points.length-1; i<points.length; j=i++) {
    const [x,y]=points[i], [a,b]=points[j];
    if ((y>p[1])!==(b>p[1]) && p[0] < (a-x)*(p[1]-y)/(b-y)+x) inside=!inside;
  }
  return inside;
}

function camera(w, h) {
  const zoom=Math.min(w * 1.23, h * 3.38);
  const c=Math.cos(.44),s=Math.sin(.44);
  return ([x,y,z]) => {
    const a=y-8.25, b=z+16.5;
    const depth=b*c-a*s;
    return [w/2+x*zoom/depth, h*.63-(a*c+b*s)*zoom/depth];
  };
}

function room(ctx,w,h,p) {
  const sky=ctx.createLinearGradient(0,0,w,h);
  sky.addColorStop(0,'#24354a');sky.addColorStop(.54,'#161c28');sky.addColorStop(1,'#26212a');
  ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  const world=(pts,fill,stroke,width)=>polygon(ctx,pts.map(p),fill,stroke,width);
  const line=(pts,color,width)=>polygon(ctx,pts.map(p),null,color,width,false);
  world([P(-15,0,-6),P(15,0,-6),P(15,0,26),P(-15,0,26)],'#151d26');
  for(let x=-16;x<=16;x+=2) line([P(x,0,-6),P(x,0,26)],'#30424c');
  for(let z=-5;z<=24;z+=2.4) line([P(-16,0,z),P(16,0,z)],'#30424c');
  for(const side of [-1,1]) for(let i=0;i<5;i++){
    const z=8+i*3;
    const x=side*10.7;
    world([P(x-.36,0,z),P(x+.36,0,z),P(x+.36,11,z),P(x-.36,11,z)],'#263343','#54647a');
    line([P(x-.13,3,z-.03),P(x-.13,9,z-.03)],'#e7ba87',1.5);
  }
  for(const z of [19,16,13,10]){
    line([P(-10,8,z),P(-6.7,10,z),P(0,10.85,z),P(6.7,10,z),P(10,8,z)],'#6b6372',w*.0035);
  }
  world([P(-8,1.08,2),P(8,1.08,2),P(8,1.08,12.7),P(-8,1.08,12.7)],'#403b43','#9b806b');
  world([P(-8,.31,2),P(8,.31,2),P(8,1.08,2),P(-8,1.08,2)],'#362932','#755043');
  world([P(-7.68,1.10,8.2),P(7.68,1.10,8.2),P(7.68,1.4,13.18),P(-7.68,1.4,13.18)],'#302927','#ab8065');
  for(let i=0;i<25;i++){
    const x= (i-12)*.53;
    line([P(x,1.55,9),P(x*.67,1.64,13.35)],i%3===0?'#e9b471':'#a67b58',1);
  }
  world([P(-7.68,1.33,13.05),P(7.68,1.33,13.05),P(7.68,2.15,13.05),P(-7.68,2.15,13.05)],'#313a40','#b58965');
  world([P(-4.5,2.1,12.07),P(4.5,2.1,12.07),P(4.5,3.6,13.1),P(-4.5,3.6,13.1)],'#3d3543','#96807d');
  line([P(-4.35,2.27,12.21),P(4.35,2.27,12.21)],'#caad83',2);
}

function drawKeys(ctx,w,h,p,lit,guide) {
  const targets=[];
  for(const [keys, dark] of [[white,false],[black,true]]) for(const { note,x } of keys){
    const active=lit===note, hinted=guide===note;
    const a=x-(dark ? .29 : .48),b=x+(dark ? .29 : .48);
    const near=dark?5.1:2.29,far=8.55;
    const y=dark ? (active ? 1.52 : 1.64) : (active ? 1.18 : 1.30), bottom=dark?1.28:1.07;
    const geometry=[P(a,y,near),P(b,y,near),P(b,y,far),P(a,y,far)].map(p);
    const front=[P(a,bottom,near),P(b,bottom,near),P(b,y,near),P(a,y,near)].map(p);
    const grad=ctx.createLinearGradient(geometry[2][0],geometry[2][1],geometry[0][0],geometry[0][1]);
    grad.addColorStop(0,active?'#9de4db':hinted?'#efd39c':dark?'#3e3951':'#d4c6b1');
    grad.addColorStop(1,active?'#cbf7e7':hinted?'#fff0bd':dark?'#262a3a':'#f7e9d0');
    polygon(ctx,front,dark?'#171a25':'#ac9d8e',dark?'#576077':'#7d726b');
    polygon(ctx,geometry,grad,active?'#d1f4e9':dark?'#616076':'#968376',active?1.8:1);
    const [lx,ly]=p(P(x,y+.018,dark?near+.48:near+.78));
    ctx.fillStyle=dark&&!active&&!hinted?'#efdbc1':'#332931';
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font=`700 ${Math.max(8,Math.round(Math.min(14,w*.022)))}px system-ui,sans-serif`;
    if(!dark||w>490) ctx.fillText(noteName(note),lx,ly);
    targets.push({ note, area: geometry });
  }
  return targets.reverse();
}

export function mountPianoStage(canvas, press) {
  let ctx;
  try{ ctx=canvas?.getContext?.('2d',{alpha:false}); }catch{ /* HTML keyboard still functions */ }
  if(!ctx){
    if(canvas)canvas.dataset.pavilionRenderer='unavailable';
    return { render(){}, dispose(){} };
  }
  canvas.dataset.pavilionRenderer='perspective';
  const win=canvas.ownerDocument.defaultView;
  const backing=canvas.ownerDocument.createElement('canvas');
  const bg=backing.getContext('2d',{alpha:false});
  let painted=[],state={},dimension='',p,dead=false;
  function paint(){
    if(dead)return;
    const rect=canvas.getBoundingClientRect(),w=Math.max(1,Math.round(rect.width)),h=Math.max(1,Math.round(rect.height));
    const ratio=Math.min(win.devicePixelRatio||1,2,1620/w);
    const size=[w,h,ratio].join(':');
    if(size!==dimension){
      dimension=size;p=camera(w,h);
      canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
      ctx.setTransform(ratio,0,0,ratio,0,0);
      if(bg){
        backing.width=canvas.width;backing.height=canvas.height;
        bg.setTransform(ratio,0,0,ratio,0,0);
        room(bg,w,h,p);
      }
    }
    if(bg)ctx.drawImage(backing,0,0,w,h);
    else room(ctx,w,h,p);
    painted=drawKeys(ctx,w,h,p,state.lit,state.guide);
  }
  const pointer=(event)=>{
    if(event.button!==0)return;
    const rect=canvas.getBoundingClientRect(),pos=[event.clientX-rect.left,event.clientY-rect.top];
    const found=painted.find(({area})=>contains(pos,area));
    if(found)press(found.note,event);
  };
  canvas.addEventListener('pointerdown',pointer);
  const observer=win.ResizeObserver?new win.ResizeObserver(paint):null;
  if(observer)observer.observe(canvas);
  else win.addEventListener('resize',paint);
  return {
    render(next){ state=next;paint(); },
    dispose(){ dead=true;observer?.disconnect();if(!observer)win.removeEventListener('resize',paint);
      canvas.removeEventListener('pointerdown',pointer); },
  };
}
