import {PHRASES,SUPPORT_SLOTS,noteName} from './arrangement-atelier-model.js';
const v=(x,y,z)=>[x,y,z];
function polygon(ctx,points,fill,stroke,width=1,closed=true){
  ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  if(closed)ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function camera(w,h){
  const tilt=.54,c=Math.cos(tilt),s=Math.sin(tilt),f=Math.min(w*1.28,h*2.08);
  return ([x,y,z])=>{
    const a=y-10.6,b=z+16,depth=b*c-a*s;
    return [w*.5+x*f/depth,h*.88-(a*c+b*s)*f/depth];
  };
}
function seat(p,span,player){
  const x=span===0?-4.55:4.55,y=4.57-player*1.2,z=12.45;
  return {span,player,spot:p(v(x,y,z)),shape:[v(x-3.3,y-.47,z),v(x+3.3,y-.47,z),v(x+3.3,y+.47,z),v(x-3.3,y+.47,z)].map(p)};
}
function pad(p,slot){
  const x=(slot.bar-1.5)*4.15,z=slot.beat===1?5.8:2.85;
  return {slot:slot.i,mark:slot.beat,spot:p(v(x,.43,z)),shape:[v(x-1.67,.39,z-.79),v(x+1.67,.39,z-.79),v(x+1.54,.39,z+.73),v(x-1.54,.39,z+.73)].map(p)};
}
export function arrangementTargets(w,h){
  const p=camera(w,h);
  return {seats:PHRASES.flatMap((_,i)=>[0,1,2].map(j=>seat(p,i,j))),pads:SUPPORT_SLOTS.map(slot=>pad(p,slot))};
}
function inside(x,y,points){
  let result=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [a,b]=points[i],[c,d]=points[j];
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)result=!result;
  }
  return result;
}
function hall(ctx,p,w,h){
  const tone=ctx.createLinearGradient(0,0,w,h);tone.addColorStop(0,'#292739');tone.addColorStop(.49,'#2b414d');tone.addColorStop(1,'#25313e');
  ctx.fillStyle=tone;ctx.fillRect(0,0,w,h);
  const glow=ctx.createRadialGradient(w*.53,h*.32,1,w*.53,h*.32,w*.6);
  glow.addColorStop(0,'#acc6af5b');glow.addColorStop(1,'#8bab9b00');
  ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
  const face=(points,fill,stroke,width)=>polygon(ctx,points.map(p),fill,stroke,width);
  const line=(points,stroke,width)=>polygon(ctx,points.map(p),null,stroke,width,false);
  face([v(-16,0,-1),v(16,0,-1),v(14,0,23),v(-14,0,23)],'#273641','#6b8388');
  for(let x=-16;x<=16;x+=1.65)line([v(x,.01,-1),v(x,.01,23)],'#475b65',.76);
  for(let z=-1;z<=23;z+=1.57)line([v(-16,.01,z),v(16,.01,z)],'#435765',.76);
  for(const sign of [-1,1]){
    const x=sign*10.4;
    face([v(x,0,2),v(x,0,22),v(x,7.8,22),v(x,7.8,2)],'#39424e','#75777c');
    for(let z=3;z<22;z+=3.5){
      line([v(x-sign*.09,0,z),v(x-sign*.09,7.8,z)],'#83928f',2.3);
      line([v(x-sign*.16,3.7,z+.25),v(x-sign*.16,6.5,z+.25)],'#d0bb8c',1.3);
    }
  }
  for(const x of [-4.55,4.55]){
    face([v(x-4.05,1.17,12.56),v(x+4.05,1.17,12.56),v(x+4.05,5.73,12.56),v(x-4.05,5.73,12.56)],'#3e4d58','#b09783',1.4);
    face([v(x-4.05,5.73,12.56),v(x+4.05,5.73,12.56),v(x+4.05,5.94,13.18),v(x-4.05,5.94,13.18)],'#76606d','#c7a189');
    face([v(x-3.2,0,12.2),v(x+3.2,0,12.2),v(x+3.1,0,13.3),v(x-3.1,0,13.3)],'#546b68','#718f8c');
    for(const dx of [-3.13,3.13])line([v(x+dx,0,12.35),v(x+dx,1.2,12.35)],'#b79783',2.3);
  }
  for(const z of [5.8,2.85]){
    face([v(-8.45,.14,z-.84),v(8.45,.14,z-.84),v(8.45,.14,z+.84),v(-8.45,.14,z+.84)],'#364e5d','#9ca99f',1.18);
    line([v(-8.33,.16,z-.81),v(8.33,.16,z-.81)],'#ba9877',1.18);
  }
}
function drawStage(ctx,p,grid,state,width){
  const cap=Math.round(Math.max(10,Math.min(19,width*.042))),partSize=Math.round(Math.max(9,Math.min(15,width*.031)));
  ctx.textAlign='center';ctx.textBaseline='middle';
  for(const [i,label] of ['前句 A','后句 B'].entries()){
    const at=p(v(i===0?-4.55:4.55,5.34,12.4));
    ctx.font=`850 ${cap}px system-ui`;ctx.fillStyle=state.span===i?'#fff0cf':'#e3dfd6';ctx.fillText(label,at[0],at[1]);
  }
  for(const hit of grid.seats){
    const part=state.ensemble.players[hit.player],active=state.draft.spans[hit.span].owners.includes(part.id),lit=state.span===hit.span&&active;
    polygon(ctx,hit.shape,active?part.color+'cb':'#2b3d4c',active?part.color:'#7f989b',lit?2:1.05);
    ctx.font=`780 ${partSize}px system-ui`;ctx.fillStyle=active?'#253240':'#e5ebdb';
    ctx.fillText((active?'● ':'○ ')+part.abbr,hit.spot[0],hit.spot[1]);
  }
  for(const pad of grid.pads){
    const current=pad.slot===state.selected,pitched=state.draft.support[pad.slot],assigned=state.ensemble.players.find(p=>p.id===pitched.player);
    polygon(ctx,pad.shape,current?'#d8ba93':assigned&&Number.isInteger(pitched.pitch)?assigned.color+'b0':'#314657',current?'#fff0c5':assigned?.color??'#8ba1a1',current?1.86:1);
    ctx.font=`780 ${partSize}px system-ui`;ctx.fillStyle=current||assigned?'#263443':'#e6eee2';
    ctx.fillText(Number.isInteger(pitched.pitch)?noteName(pitched.pitch):((Math.floor(pad.slot/2)+1)+'·'+pad.mark),pad.spot[0],pad.spot[1]);
  }
}
export function mountArrangement(canvas,{owner,slot}){
  let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{/* equivalent native form */}
  if(!ctx){canvas.dataset.renderer='unavailable';return {render(){}};}
  canvas.dataset.renderer='perspective';
  const win=canvas.ownerDocument.defaultView,buffer=canvas.ownerDocument.createElement('canvas');
  let cache;try{cache=buffer.getContext('2d',{alpha:false});}catch{/* direct canvas */}
  let data,w=0,h=0,dpr,p,grid;
  function draw(resize=false){
    if(!data)return;
    if(!w||resize){
      const b=canvas.getBoundingClientRect(),width=Math.max(1,Math.round(b.width)),height=Math.max(1,Math.round(b.height));
      const ratio=Math.min(2,win.devicePixelRatio||1,1630/width);
      if(w!==width||h!==height||dpr!==ratio){
        w=width;h=height;dpr=ratio;p=camera(w,h);grid=arrangementTargets(w,h);
        canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
        if(cache){buffer.width=canvas.width;buffer.height=canvas.height;cache.setTransform(dpr,0,0,dpr,0,0);hall(cache,p,w,h);}
      }
    }
    if(cache)ctx.drawImage(buffer,0,0,w,h);else hall(ctx,p,w,h);
    drawStage(ctx,p,grid,data,w);
  }
  canvas.addEventListener('pointerdown',(event)=>{
    if(!grid||event.button!==0||event.isPrimary===false)return;
    const b=canvas.getBoundingClientRect(),x=(event.clientX-b.left)*w/b.width,y=(event.clientY-b.top)*h/b.height;
    const seat=grid.seats.find(el=>inside(x,y,el.shape));
    if(seat){event.preventDefault();owner(seat.span,data.ensemble.players[seat.player].id);return;}
    const place=grid.pads.find(el=>inside(x,y,el.shape));
    if(place){event.preventDefault();slot(place.slot);}
  });
  const resize=()=>draw(true);
  if(win.ResizeObserver)new win.ResizeObserver(resize).observe(canvas);else win.addEventListener('resize',resize);
  return {render(next){data=next;draw();}};
}
