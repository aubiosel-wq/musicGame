import {underlay} from './lyric-prosody-stage-model.js';
const coords=i=>({x:(i%6-(i<6?2.5:2))*3.70,z:i<6?13.4:3.5});
const perspective=(w,h)=>{
  const f=Math.min(w*1.13,h*1.94),a=.63,c=Math.cos(a),s=Math.sin(a);
  return ([x,y,z])=>{
    const dy=y-10.5,dz=z+19, depth=dz*c-dy*s;
    return [w*.5+x*f/depth,h*.90-(dy*c+dz*s)*f/depth];
  };
};
export const stationPoint=(w,h,i)=>{const {x,z}=coords(i);return perspective(w,h)([x,.57,z]);};
function face(ctx,p,list,fill,stroke=null,width=1){
  ctx.beginPath();
  for(const [i,pt] of list.entries()){const [x,y]=p(pt);i?ctx.lineTo(x,y):ctx.moveTo(x,y);}
  if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function house(ctx,p,w,h){
  const bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#171b2c');bg.addColorStop(.68,'#47384a');bg.addColorStop(1,'#172333');
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  const lamp=ctx.createRadialGradient(w*.50,h*.30,3,w*.50,h*.25,w*.62);
  lamp.addColorStop(0,'#eeac7f45');lamp.addColorStop(1,'#a2748200');
  ctx.fillStyle=lamp;ctx.fillRect(0,0,w,h);
  face(ctx,p,[[-15,0,-4],[15,0,-4],[15,0,24],[-15,0,24]],'#3a3a48','#967c76');
  for(let x=-14;x<=14;x+=1.3)face(ctx,p,[[x,.02,-4],[x,.02,24]],null,'#564c60',.7);
  for(let z=-4; z<24;z+=1.7)face(ctx,p,[[-15,.05,z],[15,.05,z]],null,'#564c60',.75);
  face(ctx,p,[[-15,0,24],[15,0,24],[15,6.8,24],[-15,6.8,24]],'#342d41','#816379');
  for(let x=-14;x<=14;x+=1.2)face(ctx,p,[[x,.02,23.9],[x,6.7,23.9]],null,'#504057');
  for(const x of [-11,11]){
    face(ctx,p,[[x-.55,.1,15.3],[x+.55,.1,15.3],[x+.55,4.9,15.3],[x-.55,4.9,15.3]],'#6a4950','#aa7f72');
    face(ctx,p,[[x,3.8,15.29],[x,4.6,15.29]],null,'#ffca94',2.1);
  }
  for(const z of [2.25,12.15])face(ctx,p,[[-12,.10,z],[12,.10,z]],null,'#ad7d73',1.1);
}
function stations(ctx,p,w,{brief,boundaries,active}){
  const groups=underlay(brief,boundaries);
  const markAt=new Map(groups.map(g=>[g.noteIndex,g.syllable]));
  const links=new Map(groups.flatMap(g=>g.notes.slice(1).map((_,i)=>[g.noteIndex+i+1,g.index])));
  const font=Math.min(16,Math.max(10,w*.029));
  ctx.textAlign='center';ctx.textBaseline='middle';
  for(let i=1;i<brief.notes.length;i++)if(links.has(i)&&i!==6){
    const from=coords(i-1),to=coords(i);
    face(ctx,p,[[from.x,.48,from.z],[to.x,.48,to.z]],null,'#9ac9cc',w<400?1.5:2.3);
  }
  for(const [i,n] of brief.notes.entries()){
    const {x,z}=coords(i), hit=active===i, hasMark=markAt.has(i), word=markAt.get(i);
    const q=(u,v,d)=>[x+u,v,z+d];
    face(ctx,p,[q(-1.45,0,-1.10),q(1.45,0,-1.10),q(1.45,.35,-1.10),q(-1.45,.35,-1.10)],'#1f2636','#777187');
    face(ctx,p,[q(-1.45,.35,-1.10),q(1.45,.35,-1.10),q(1.45,.35,1.10),q(-1.45,.35,1.10)],
      hit?'#f1d099':hasMark?'#725355':'#424859',hasMark?'#efc391':'#a4aeb9',hasMark?1.5:1);
    const dx=.45*(n.length-1);
    face(ctx,p,[q(-.64-dx,.60,-.26),q(.64+dx,.60,-.26),q(.64+dx,.60,.46),q(-.64-dx,.60,.46)],
      hit?'#fff4c3':hasMark?'#f4c48e':'#7db8c0',null);
    const [nx,ny]=p(q(0,.76,.4));ctx.font='760 '+font+'px system-ui';ctx.fillStyle=hit?'#24212e':'#faf0df';ctx.fillText(String(i+1),nx,ny);
    if(word&&w>=335){const [tx,ty]=p(q(0,.69,-1.20));ctx.font='720 '+Math.max(9,font*.73)+'px system-ui';ctx.fillStyle='#fbd4ac';ctx.fillText(word,tx,ty);}
  }
}
export function mountProsody(canvas,onStation){
  let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{/* native fallback */}
  if(!ctx){canvas.dataset.renderer='unavailable';return {render(){}};}
  canvas.dataset.renderer='perspective';
  const win=canvas.ownerDocument.defaultView;
  const bg=canvas.ownerDocument.createElement('canvas');let bgCtx;try{bgCtx=bg.getContext('2d',{alpha:false});}catch{/* redraw */}
  let w=0,h=0,dpr=0,p,state;
  function render(){
    if(!state)return;
    const box=canvas.getBoundingClientRect(),nw=Math.max(1,Math.round(box.width)),nh=Math.max(1,Math.round(box.height)),nd=Math.min(win.devicePixelRatio||1,2,1600/nw);
    if(w!==nw||h!==nh||dpr!==nd){
      w=nw;h=nh;dpr=nd;p=perspective(w,h);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
      ctx.setTransform(dpr,0,0,dpr,0,0);
      if(bgCtx){bg.width=canvas.width;bg.height=canvas.height;bgCtx.setTransform(dpr,0,0,dpr,0,0);house(bgCtx,p,w,h);}
    }
    if(bgCtx)ctx.drawImage(bg,0,0,w,h);else house(ctx,p,w,h);
    stations(ctx,p,w,state);
  }
  canvas.addEventListener('pointerdown',event=>{
    if(event.button!==0||event.isPrimary===false||!state)return;
    const box=canvas.getBoundingClientRect(),x=(event.clientX-box.left)*w/box.width,y=(event.clientY-box.top)*h/box.height;
    let hit=-1,best=Math.max(12,Math.min(w*.055,38));
    for(let i=0;i<state.brief.notes.length;i++){const [u,v]=stationPoint(w,h,i),d=Math.hypot(x-u,y-v);if(d<best){best=d;hit=i;}}
    if(hit>0){event.preventDefault();onStation(hit);}
  });
  if(win.ResizeObserver)new win.ResizeObserver(render).observe(canvas);else win.addEventListener('resize',render);
  return {render(next){state=next;render();}};
}
