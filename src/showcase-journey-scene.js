import {showcaseWalkGeometry} from './showcase-walk-model.js';

const color=['#afdcd2','#e3cc9d','#c9c7f4'];
const geometry=showcaseWalkGeometry();
const projection=(w,h,[x,y,z])=>{
  const factor=Math.min(w/13,h/7.4)*13/(z+13);
  return [w*.5+x*factor,h*.52+(z*.42-y)*factor];
};
export function projectShowcaseWalk(w,h,{x,z}){
  const [px,py]=projection(w,h,[x,0,z]);return {px,py};
}
export function showcaseTargets(w,h){
  return geometry.doors.map(({index:i,x,z})=>{
    const [px,py]=projection(w,h,[x,1.1,z]);
    return {i,x,z,px,py,left:px-22,top:py-22,right:px+22,bottom:py+22,w:44,h:44};
  });
}
export function mountShowcase(canvas,onPick,drawDepth=()=>false){
  let ctx;try{ctx=canvas.getContext('2d',{alpha:true});}catch{/* native navigator */}
  if(!ctx){canvas.dataset.sjRenderer='unavailable';return {render(){}};}
  canvas.dataset.sjRenderer='perspective';let state={done:0,preview:0,walk:null},targets=[];
  function render(next=state){
    state=next;const w=canvas.clientWidth,h=canvas.clientHeight,pixel=Math.max(1,Math.min(2,window.devicePixelRatio||1));
    if(!w||!h)return;
    const bw=Math.round(w*pixel),bh=Math.round(h*pixel);
    if(canvas.width!==bw)canvas.width=bw;if(canvas.height!==bh)canvas.height=bh;
    ctx.setTransform(bw/w,0,0,bh/h,0,0);
    // In classic mode the settled scene already uses round joins from its
    // aisles. Make that state independent of the previous renderer/frame.
    ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=1;ctx.setLineDash([]);
    const immersive=drawDepth({width:w,height:h,dpr:pixel,activeDoor:Number.isInteger(state.walk?.station)?state.walk.station:Math.min(state.done,color.length-1),walk:state.walk});
    if(immersive)ctx.clearRect(0,0,w,h);
    else{
      const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#1a3442');sky.addColorStop(1,'#455a59');
      ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
    }
    function poly(points,fill,line){
      ctx.beginPath();points.map(p=>projection(w,h,p)).forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
      if(fill){ctx.fillStyle=fill;ctx.fill();}if(line){ctx.strokeStyle=line;ctx.lineWidth=1;ctx.stroke();}
    }
    function axis(points,ink,width=1,dashes=[]){
      if(!points.length)return;
      ctx.beginPath();points.map(p=>projectShowcaseWalk(w,h,p)).forEach(({px,py},i)=>i?ctx.lineTo(px,py):ctx.moveTo(px,py));
      ctx.strokeStyle=ink;ctx.lineWidth=width;ctx.lineCap='round';ctx.lineJoin='round';ctx.setLineDash(dashes);
      ctx.stroke();ctx.setLineDash([]);
    }
    function oval(x,y,rx,ry,fill,stroke){
      ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
      if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
    }
    if(!immersive){
    poly([[-9,0,-3],[9,0,-3],[8,0,9],[-8,0,9]],'#314756','#78918e');
    for(let j=0;j<6;j++){
      const z=-2.5+j*1.78;
      poly([[-8,0,z],[8,0,z+.03],[8,0,z+.15],[-8,0,z+.12]],j%2?'#4f6a70':'#465d64',null);
    }
    poly([[-5.2,.01,1.7],[5.2,.01,1.7],[3.5,.01,-3.4],[-3.5,.01,-3.4]],'#47595e','#b5a278');
    for(const x of [-9,-7.5,7.5,9]){
      poly([[x,0,-1.4],[x+.26,0,-1.28],[x+.26,3,-1.28],[x,3,-1.4]],'#253e4b70','#71887687');
    }
    }
    const walk=state.walk;
    const chosen=Number.isInteger(walk?.station)?geometry.doors[walk.station]:null;
    const routeVisible=chosen&&['walking','paused','arrived'].includes(walk.status);
    for(const lane of geometry.doors){
      axis(lane.path,'#b3b3952e',Math.max(3,w*.01));
      axis(lane.path,'#d4d3a448',1,[3,6]);
    }
    if(routeVisible){
      const {path,index}=chosen,trail=path.slice(0,walk.segmentIndex+1);
      axis(path,'#ecd19342',Math.max(5,w*.016));
      axis(path,color[index],1.2,[6,6]);
      axis([...trail,walk.position],'#f9d58f',Math.max(2,w*.006));
      const {px,py}=projectShowcaseWalk(w,h,chosen.approach);
      oval(px,py,10,4.5,walk.arrived?'#f5e3a3':'#243e4b',color[index]);
    }
    targets=showcaseTargets(w,h);
    for(const {i,x,z,px,py} of targets){
      const active=i===state.preview,filled=i<state.done,layer=color[i],atDoor=routeVisible&&chosen.index===i&&walk.arrived;
      const points=[[-1.09,.04],[1.09,.04],[1.09,1.88],[.7,2.49],[0,2.84],[-.7,2.49],[-1.09,1.88]];
      if(!immersive){
        poly(points.map(([dx,y])=>[x+dx,y,z+.48]),'#546c6f',layer);
        poly(points.map(([dx,y])=>[x+dx,y,z]),atDoor?'#c3a379':active?'#af9980':'#436579',active||atDoor?'#f2d39c':layer);
        poly(points.map(([dx,y])=>[x+dx*.78,.08+y*.81,z-.02]),filled?'#385e54':'#293d52',layer);
      }else{
        const scale=Math.max(16,Math.min(25,w*.05)),top=py-scale*.62;
        ctx.fillStyle='#172b37';
        ctx.beginPath();ctx.roundRect(px-scale*.78,top,scale*1.56,scale*1.24,4);ctx.fill();
        ctx.strokeStyle=atDoor?'#ffe4ab':layer;ctx.lineWidth=atDoor?2:1;ctx.stroke();
        if(filled||atDoor){ctx.fillStyle='#172b37';ctx.fillRect(px-24,py+12,48,15);}
      }
      ctx.fillStyle=active?'#fff2d3':layer;
      ctx.font='760 '+Math.max(12,Math.round(w*.025))+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText('0'+(i+1),px,py);
      if(filled){ctx.font='700 11px system-ui';ctx.fillText('READY',px,py+20);}
      else if(atDoor){
        ctx.fillStyle='#fae3a1';ctx.font='700 10px system-ui';ctx.fillText('到达',px,py+19);
      }
    }
    if(walk?.position&&walk.status!=='unavailable'){
      const {x,z}=walk.position,[gx,gy]=projection(w,h,[x,0,z]),[bx,by]=projection(w,h,[x,.38,z]);
      const [,head]=projection(w,h,[x,.88,z]),size=Math.max(15,(gy-head));
      oval(gx,gy+1,size*.48,size*.21,'#132531a6');
      oval(gx,gy+1,size*.57,size*.24,null,walk.arrived?'#ffe5a2':'#baab72');
      ctx.strokeStyle='#f8d391';ctx.lineWidth=Math.max(3,size*.22);ctx.beginPath();ctx.moveTo(bx,by-2);ctx.lineTo(gx,gy-1);ctx.stroke();
      oval(bx,head,size*.205,size*.205,'#ffe6ac','#654d4c');
    }
  }
  if(window.ResizeObserver)new ResizeObserver(()=>render()).observe(canvas);else window.addEventListener('resize',()=>render());
  canvas.addEventListener('click',event=>{
    const b=canvas.getBoundingClientRect(),x=event.clientX-b.left-canvas.clientLeft,y=event.clientY-b.top-canvas.clientTop;
    const hit=targets.find(t=>t.left<=x&&x<=t.right&&t.top<=y&&y<=t.bottom);
    if(hit)onPick(hit.i);
  });
  return {render};
}
