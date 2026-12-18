import {BARS,MIN,MAX,measureView} from './development-workbench-model.js';
const v=(x,y,z)=>[x,y,z];
const accents=['#a2ddd1','#edc297','#e2bad7','#aecbe8','#aecbe8','#f0cb93'];
function path(ctx,points,fill,stroke,width=1,close=true){
  ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  if(close)ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function perspective(w,h){
  const angle=.64,c=Math.cos(angle),s=Math.sin(angle),f=Math.min(w*1.25,h*2.10);
  return ([x,y,z])=>{
    const a=y-13,b=z+15,depth=b*c-a*s;
    return [w*.5+x*f/depth,h*.9-(a*c+b*s)*f/depth];
  };
}
const station=(index)=>({x:(index%3-1)*5.56,z:index<3?12.7:4.65});
function card(p,index){
  const {x,z}=station(index);
  const shape=[v(x-2.42,1.21,z-1.91),v(x+2.42,1.21,z-1.91),v(x+2.42,2.88,z+1.78),v(x-2.42,2.88,z+1.78)].map(p);
  return {index,shape,center:p(v(x,2.03,z))};
}
export function workbenchTargets(w,h){
  const p=perspective(w,h);
  return Array.from({length:BARS},(_,i)=>card(p,i));
}
function contains(x,y,points){
  let hit=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [a,b]=points[i],[c,d]=points[j];
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit;
  }
  return hit;
}
function backdrop(ctx,p,w,h){
  const fog=ctx.createLinearGradient(0,0,w,h);
  fog.addColorStop(0,'#252837');fog.addColorStop(.51,'#333d4a');fog.addColorStop(1,'#222c41');
  ctx.fillStyle=fog;ctx.fillRect(0,0,w,h);
  const glow=ctx.createRadialGradient(w*.54,h*.25,0,w*.54,h*.25,w*.64);
  glow.addColorStop(0,'#cfb08a50');glow.addColorStop(1,'#6b9e9b00');ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
  const face=(points,fill,stroke,width)=>path(ctx,points.map(p),fill,stroke,width);
  const line=(points,stroke,width)=>path(ctx,points.map(p),null,stroke,width,false);
  face([v(-15,0,-2),v(15,0,-2),v(12,0,22),v(-12,0,22)],'#283743','#798491');
  for(let x=-15;x<=15;x+=1.55)line([v(x,.01,-2),v(x,.01,22)],'#434f61',.72);
  for(let z=-2;z<=22;z+=1.63)line([v(-15,.01,z),v(15,.01,z)],'#455365',.72);
  for(const sign of [-1,1]){
    const x=sign*10;
    face([v(x,0,.1),v(x,0,21),v(x,8,21),v(x,8,.1)],'#353e4a','#758189');
    for(let z=1;z<22;z+=3.35){
      line([v(x-sign*.13,.3,z),v(x-sign*.13,7.9,z)],'#81979a',2.4);
      line([v(x-sign*.16,3.8,z+.22),v(x-sign*.16,6.8,z+.22)],'#dfbd8d',1.42);
    }
  }
  face([v(-9.8,0,20.6),v(9.8,0,20.6),v(9.8,7.4,20.6),v(-9.8,7.4,20.6)],'#343f4d','#7f8d91');
  for(const x of [-8,-4,0,4,8]){
    face([v(x-1.5,1.08,20.5),v(x+1.5,1.08,20.5),v(x+1.5,5.63,20.5),v(x,6.43,20.5),v(x-1.5,5.63,20.5)],'#435e65','#95a89a',.9);
    line([v(x,1.17,20.42),v(x,6.31,20.42)],'#7e9a93',1.15);
  }
  for(const z of [4.65,12.7]){
    face([v(-8.46,.10,z-.76),v(8.46,.10,z-.76),v(8.46,.10,z+.76),v(-8.46,.10,z+.76)],'#3b4f5c','#aa977f');
    line([v(-8.46,.12,z+.52),v(8.46,.12,z+.52)],'#b29478',2);
  }
}
function platform(ctx,p,item,state,w){
  const {index,shape}=item,{x,z}=station(index),selected=state.bar===index,active=state.play===index,color=accents[index];
  const foot=[v(x-2.50,.25,z-1.94),v(x+2.50,.25,z-1.94),v(x+2.42,1.21,z-1.91),v(x-2.42,1.21,z-1.91)];
  path(ctx,foot.map(p),'#3a3445',color+'80',1);
  path(ctx,shape,active?'#4b7273':selected?'#4b5668':'#334858',active?'#dff8ca':selected?'#ffe1ab':color,selected||active?2:1.2);
  const on=(fraction,lane)=>p(v(x-2.18+fraction*4.36,1.42+lane*1.21,z-1.54+lane*3.02));
  const meter=state.room.ticks;
  for(let i=0;i<=meter;i++)path(ctx,[on(i/meter,0),on(i/meter,.86)],null,i%2===0?'#9bb2ad80':'#9bb2ad42',.72,false);
  for(let step=0;step<=4;step++)path(ctx,[on(0,step*.21),on(1,step*.21)],null,'#b8cab650',.68,false);
  for(const note of measureView(state.room,state.draft,index)){
    const lane=.13+(note.pitch-MIN)/(MAX-MIN)*.62;
    const [a,b]=[on(note.step/meter,lane),on((note.step+note.duration)/meter,lane)];
    path(ctx,[a,b],null,color,note.tieIn?2.8:3.8,false);
    if(!note.tieIn){
      ctx.fillStyle=selected?'#fff2c7':color;ctx.beginPath();ctx.arc(a[0],a[1],Math.max(2,Math.min(4.1,w*.0071)),0,2*Math.PI);ctx.fill();
    }
  }
  const text=p(v(x,1.53,z-1.37));
  ctx.fillStyle=selected?'#fff0c9':color;ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font=`850 ${Math.max(9,Math.min(17,Math.round(w*.025)))}px system-ui`;
  ctx.fillText(String(index+1).padStart(2,'0'),text[0],text[1]+2);
}
export function mountWorkbench(canvas,select){
  let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{/* native score covers all actions */}
  if(!ctx){canvas.dataset.renderer='unavailable';return {render(){}};}
  canvas.dataset.renderer='perspective';
  const win=canvas.ownerDocument.defaultView,buffer=canvas.ownerDocument.createElement('canvas');
  let cache;try{cache=buffer.getContext('2d',{alpha:false});}catch{/* direct drawing */}
  let data,w=0,h=0,dpr,p,targets;
  function draw(resize=false){
    if(!data)return;
    if(!w||resize){
      const b=canvas.getBoundingClientRect(),width=Math.max(1,Math.round(b.width)),height=Math.max(1,Math.round(b.height)),ratio=Math.min(2,win.devicePixelRatio||1,1620/width);
      if(w!==width||h!==height||dpr!==ratio){
        w=width;h=height;dpr=ratio;p=perspective(w,h);targets=workbenchTargets(w,h);
        canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
        if(cache){buffer.width=canvas.width;buffer.height=canvas.height;cache.setTransform(dpr,0,0,dpr,0,0);backdrop(cache,p,w,h);}
      }
    }
    if(cache)ctx.drawImage(buffer,0,0,w,h);else backdrop(ctx,p,w,h);
    for(const node of targets)platform(ctx,p,node,data,w);
  }
  canvas.addEventListener('pointerdown',(event)=>{
    if(!targets||event.button!==0||event.isPrimary===false)return;
    const b=canvas.getBoundingClientRect(),x=(event.clientX-b.left)*w/b.width,y=(event.clientY-b.top)*h/b.height;
    const hit=targets.find(t=>contains(x,y,t.shape));
    if(hit){event.preventDefault();select(hit.index);}
  });
  const resize=()=>draw(true);
  if(win.ResizeObserver)new win.ResizeObserver(resize).observe(canvas);else win.addEventListener('resize',resize);
  return {render(next){data=next;draw();}};
}
