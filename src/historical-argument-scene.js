import { coordinate, materialCell } from './historical-argument-model.js';

const v=(x,y,z)=>[x,y,z], tint=(source)=>source.startsWith('score')?'#f5c879':'#9bd5d6';
function camera(width,height){
  const yaw=-.23,c=Math.cos(yaw),s=Math.sin(yaw),focus=Math.min(width*.81,height*1.57);
  return ([x,y,z])=>{
    const h=x*c-z*s,depth=8.4+z*c+x*s, k=focus/depth;
    return [width*.47+h*k,height*.53+(z*.53-y)*k,depth];
  };
}
const tray = (i) => ({ x:i%2===0?-4.03:.18, z:i<2?1.45:-1.24 });
const plane=(x,z,w,d,y=.47)=>[v(x,y,z),v(x+w,y,z),v(x+w,y,z+d),v(x,y,z+d)];
export function projectCells(width,height,item){
  const project=camera(width,height);
  return item.order.flatMap((source,i)=>{
    const {x,z}=tray(i);
    return item.notes.map((_,index)=>{
      const lx=x+.17+index*.624,lz=z+.16;
      const points=plane(lx,lz,.53,.93,.63).map(project);
      const center=project(v(lx+.265,.63,lz+.465));
      return {source,index,points,x:center[0],y:center[1],depth:center[2]};
    });
  }).sort((a,b)=>b.depth-a.depth);
}
function inside(points,x,y){
  let found=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [ax,ay]=points[i],[bx,by]=points[j];
    if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)found=!found;
  }
  return found;
}

export function mountArgument(canvas,onSelect){
  const ctx=canvas.getContext('2d');
  if(!ctx){canvas.dataset.renderer='unavailable';return {render(){},dispose(){}};}
  canvas.dataset.renderer='perspective';
  let state=null,width=0,height=0,targets=[],disabled=false;
  const win=canvas.ownerDocument.defaultView;
  function draw(){
    if(disabled||!state)return;
    const {item,selected,ledger}=state, rect=canvas.getBoundingClientRect();
    width=Math.max(1,rect.width);height=Math.max(1,rect.height);
    const dpr=Math.min(2,win.devicePixelRatio||1);
    if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){
      canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const p=camera(width,height), floor=ctx.createLinearGradient(0,0,0,height);
    floor.addColorStop(0,'#0a141e');floor.addColorStop(.48,'#1b3841');floor.addColorStop(1,'#102127');
    ctx.fillStyle=floor;ctx.fillRect(0,0,width,height);
    const cone=ctx.createRadialGradient(width*.58,height*.36,5,width*.58,height*.36,width*.65);
    cone.addColorStop(0,'#8cb5a82d');cone.addColorStop(1,'#15252600');
    ctx.fillStyle=cone;ctx.fillRect(0,0,width,height);
    const path=(points,close=false)=>{
      ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
      if(close)ctx.closePath();
    };
    const face=(points,fill,stroke)=>{path(points.map(p),true);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}};
    const line=(a,b,color)=>{path([p(a),p(b)]);ctx.strokeStyle=color;ctx.stroke();};
    ctx.lineWidth=1;
    for(let z=-2.5;z<5;z+=.5)line(v(-6,0,z),v(6,0,z),'#7c9b8e23');
    for(let x=-6;x<7;x++)line(v(x,0,-2.5),v(x,0,5),'#87b2aa24');
    face(plane(-5.2,-2.4,10.4,.08,.18),'#d9ac6755');
    face(plane(-4.46,4.05,8.8,.22,.4),'#203c43','#6188876b');
    const [hx,hy]=p(v(-4.9,2.14,-2.2));ctx.font='700 '+Math.max(10,Math.min(width*.026,15))+'px system-ui';
    ctx.fillStyle='#e9d7ad';ctx.fillText('证据对读台 / ARGUMENT BENCH',Math.max(12,hx),Math.max(25,hy));
    const records=Object.values(ledger).filter(Boolean);
    for(const i of [2,3,0,1]){
      const {x,z}=tray(i),source=item.order[i],color=tint(source);
      face([v(x,.49,z),v(x,.12,z+1.46),v(x+3.92,.12,z+1.46),v(x+3.92,.49,z)],'#152a31','#779b8d37');
      face(plane(x,z,3.92,1.46,.53),'#31484b','#a6c6b260');
      face(plane(x-.07,z-.05,4.06,.08,.72),color);
      const [tx,ty]=p(v(x+.08,1.03,z-.05));ctx.font='700 '+Math.max(9,Math.min(width*.022,13))+'px system-ui';
      ctx.fillStyle=color;ctx.fillText(item.sources[source].id,tx,ty);
    }
    targets=projectCells(width,height,item);
    for(const tile of targets){
      const cell=materialCell(item,tile.source,tile.index),color=tint(tile.source);
      const highlighted=selected?.source===tile.source&&selected.index===tile.index;
      const referenced=records.some(pin=>pin.source===tile.source&&pin.index===tile.index);
      path(tile.points,true);
      ctx.fillStyle=highlighted?(cell.kind==='crop'?'#dea578':'#eadbb2'):cell.kind==='crop'?'#5c4347':'#253838';
      ctx.fill();ctx.lineWidth=highlighted?2.5:1;ctx.strokeStyle=highlighted?'#fff5ca':referenced?color:'#b1d2c57a';ctx.stroke();
      if(cell.kind==='crop'){
        ctx.save();path(tile.points,true);ctx.clip();ctx.lineWidth=1;ctx.strokeStyle='#e0aa7d65';
        for(let k=-18;k<24;k+=6){ctx.beginPath();ctx.moveTo(tile.x+k,tile.y-18);ctx.lineTo(tile.x+k-14,tile.y+18);ctx.stroke();}
        ctx.restore();
      }
      ctx.textAlign='center';ctx.fillStyle=highlighted?'#202728':'#f4f1dd';
      ctx.font='700 '+Math.max(8,Math.min(width*.019,12))+'px system-ui';ctx.fillText(cell.kind==='crop'?'截':coordinate(item,tile.index),tile.x,tile.y+2);
      if(referenced&&!highlighted){ctx.beginPath();ctx.arc(tile.x,tile.y-8,2,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();}
      ctx.textAlign='start';
    }
    if(selected){
      const tile=targets.find(x=>x.source===selected.source&&x.index===selected.index);
      if(tile){
        const [x,y]=p(v(0,1.45,4.1));
        ctx.beginPath();ctx.moveTo(tile.x,tile.y+6);ctx.quadraticCurveTo((x+tile.x)*.5,Math.min(y,tile.y)-14,x,y);
        ctx.strokeStyle='#ffe8acb0';ctx.lineWidth=1.4;ctx.setLineDash([4,4]);ctx.stroke();ctx.setLineDash([]);
        ctx.beginPath();ctx.arc(x,y,3,0,Math.PI*2);ctx.fillStyle='#ffe8ac';ctx.fill();
      }
    }
  }
  function activate(event){
    const bounds=canvas.getBoundingClientRect();const x=event.clientX-bounds.left,y=event.clientY-bounds.top;
    const hit=[...targets].reverse().find(i=>inside(i.points,x,y));
    if(hit)onSelect(hit.source,hit.index);
  }
  canvas.addEventListener('pointerup',activate);
  const ro=win.ResizeObserver?new win.ResizeObserver(draw):null;
  if(ro)ro.observe(canvas);else win.addEventListener('resize',draw);
  return {render(value){state=value;draw();},dispose(){disabled=true;ro?.disconnect();win.removeEventListener('resize',draw);canvas.removeEventListener('pointerup',activate);}};
}
