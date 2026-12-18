import {REGISTER,nameOf,inRange} from './guide-tone-chamber-model.js';
const vec=(x,y,z)=>[x,y,z],xOf=(col)=>(col-1)*5.7;
const paints=['#e9b27d','#a9e7d3'];
function polygon(ctx,points,fill,stroke,width=1,close=true){
  ctx.beginPath();
  for(const [i,[x,y]] of points.entries())i?ctx.lineTo(x,y):ctx.moveTo(x,y);
  if(close)ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function camera(w,h){
  const pitch=.56,c=Math.cos(pitch),s=Math.sin(pitch),f=Math.min(w*1.23,h*2.19);
  return ([x,y,z])=>{
    const a=y-10.3,b=z+16,depth=b*c-a*s;
    return [w*.5+x*f/depth,h*.89-(a*c+b*s)*f/depth];
  };
}
function voicePoint(col,voice,pitch){
  const amount=inRange(pitch)?(pitch-62)*.079:0;
  return vec(xOf(col),voice===0?1.55+amount:3.05+amount,voice===0?6.75:12.5);
}
function target(p,col,voice,pitch){
  const spot=voicePoint(col,voice,pitch),[x,y]=p(spot);
  const [edge]=p(vec(spot[0]+1,spot[1],spot[2])),r=Math.max(21,Math.min(36,(edge-x)*.82));
  return {col,voice,pitch,spot,x,y,r};
}
export function chamberTargets(w,h,draft){
  const p=camera(w,h);
  return draft.flatMap((pair,col)=>pair.map((pitch,voice)=>target(p,col,voice,pitch)));
}
function hall(ctx,p,w,h){
  const fade=ctx.createLinearGradient(0,0,w,h);
  fade.addColorStop(0,'#1e2736');fade.addColorStop(.53,'#273e46');fade.addColorStop(1,'#2f283a');
  ctx.fillStyle=fade;ctx.fillRect(0,0,w,h);
  const light=ctx.createRadialGradient(w*.53,h*.31,1,w*.53,h*.31,w*.58);
  light.addColorStop(0,'#acd59e52');light.addColorStop(1,'#8acd9a00');
  ctx.fillStyle=light;ctx.fillRect(0,0,w,h);
  const face=(points,fill,stroke,width)=>polygon(ctx,points.map(p),fill,stroke,width);
  const line=(points,stroke,width)=>polygon(ctx,points.map(p),null,stroke,width,false);
  face([vec(-17,0,0),vec(17,0,0),vec(13,0,25),vec(-13,0,25)],'#222e39','#567781');
  for(let x=-16;x<=16;x+=1.6)line([vec(x,.01,0),vec(x,.01,25)],'#425364',.82);
  for(let z=0;z<=25;z+=1.62)line([vec(-16,.01,z),vec(16,.01,z)],'#3f505e',.82);
  for(const sign of [-1,1]){
    const x=sign*9.8;
    face([vec(x,0,1.3),vec(x,0,23),vec(x,7.7,23),vec(x,7.7,1.3)],'#364253','#777a7d');
    for(let z=3;z<23;z+=3.5){
      line([vec(x-sign*.1,0,z),vec(x-sign*.1,7.7,z)],'#778b8a',2.6);
      line([vec(x-sign*.16,4.4,z+.26),vec(x-sign*.16,6.8,z+.26)],'#ccb58c',1.55);
    }
  }
  face([vec(-10.5,0,21),vec(10.5,0,21),vec(10.5,7.0,21),vec(-10.5,7.0,21)],'#344954','#749389');
  for(const x of [-8,-4,0,4,8]){
    const arch=[vec(x-1.68,1,20.85),vec(x-1.68,4.81,20.85),vec(x-1.05,5.65,20.85),vec(x,6.04,20.85),
      vec(x+1.05,5.65,20.85),vec(x+1.68,4.81,20.85),vec(x+1.68,1,20.85)];
    face(arch,'#426268','#a3b5a0');
    for(const dx of [-.74,0,.74])line([vec(x+dx,1.2,20.8),vec(x+dx,5.5-Math.abs(dx)*.35,20.8)],'#7d9d91',1.5);
  }
  for(const z of [2.8,6.8,12.5]){
    face([vec(-8.65,.12,z-.82),vec(8.65,.12,z-.82),vec(8.55,.12,z+.86),vec(-8.55,.12,z+.86)],'#344e5e','#809c9b',1.13);
    line([vec(-8.55,.15,z-.55),vec(8.55,.15,z-.55)],'#b2937c',1.4);
  }
}
function orb(ctx,p,hit,color,on,pulse,flat,guide,font){
  const [x,y,z]=hit.spot,base=p(vec(x,.16,z));
  const [u,v]=[hit.x,hit.y],r=Math.max(5,hit.r*.51);
  polygon(ctx,[base,[u,v]],null,color+(on?'a0':'58'),on?2:1,false);
  if(pulse){
    const haze=ctx.createRadialGradient(u,v,1,u,v,r*2.4);
    haze.addColorStop(0,color+'bd');haze.addColorStop(1,color+'00');
    ctx.fillStyle=haze;ctx.fillRect(u-r*2.4,v-r*2.4,r*4.8,r*4.8);
  }
  const degrees=Array.from({length:8},(_,i)=>i*Math.PI/4);
  const outer=degrees.map(theta=>[u+Math.cos(theta)*r*1.15,v+Math.sin(theta)*r*.78]);
  polygon(ctx,outer,inRange(hit.pitch)?color+'e6':'#273d4e',on?'#fff0bb':color,on?2.35:1.1);
  ctx.fillStyle=inRange(hit.pitch)?'#273241':'#e2ebe5';ctx.font=`750 ${font}px system-ui`;ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText(inRange(hit.pitch)?nameOf(hit.pitch,flat):'·',u,v);
  if(guide){
    const moved=p(vec(x,y+.69,z));
    ctx.fillStyle=color;ctx.font=`750 ${Math.max(8,font-2)}px system-ui`;ctx.fillText(guide,moved[0],moved[1]);
  }
}
function signal(ctx,p,state,geometry,w){
  const font=Math.round(Math.min(15,Math.max(10,w*.027)));
  for(const [i,chord] of state.room.chords.entries()){
    const x=xOf(i),a=p(vec(x,1.23,2.8)),b=p(vec(x,.52,2.25));
    const cube=[vec(x-1.44,.15,2.07),vec(x+1.44,.15,2.07),vec(x+1.35,.6,2.07),vec(x-1.35,.6,2.07)];
    polygon(ctx,cube.map(p),state.play===i?'#78a394':'#485564','#a6a891',1.13);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`800 ${font+2}px system-ui`;
    ctx.fillStyle='#fee5bb';ctx.fillText(chord.symbol,a[0],a[1]);
    ctx.font=`710 ${Math.max(8,font-2)}px system-ui`;ctx.fillStyle='#dae4d5';ctx.fillText('低音 '+nameOf(chord.bass,state.room.flat),b[0],b[1]);
  }
  for(const voice of [1,0]){
    const line=geometry.filter(hit=>hit.voice===voice);
    for(let i=1;i<line.length;i++){
      const prev=line[i-1],next=line[i],filled=inRange(prev.pitch)&&inRange(next.pitch);
      if(!filled)ctx.setLineDash([5,4]);
      polygon(ctx,[[prev.x,prev.y],[next.x,next.y]],null,paints[voice]+(filled?'d8':'71'),filled?2.4:1,false);
      ctx.setLineDash([]);
    }
    line.forEach(hit=>orb(ctx,p,hit,paints[voice],state.selected.col===hit.col&&state.selected.voice===voice,state.play===hit.col,
      state.room.flat,state.guides?.[hit.col]?.[voice],font));
  }
}
export function mountGuideStage(canvas,{choose,write}){
  let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{/* native pitches remain usable */}
  if(!ctx){canvas.dataset.renderer='unavailable';return {render(){}};}
  canvas.dataset.renderer='perspective';
  const win=canvas.ownerDocument.defaultView,buffer=canvas.ownerDocument.createElement('canvas');
  let cache;try{cache=buffer.getContext('2d',{alpha:false});}catch{/* main render remains available */}
  let data,w=0,h=0,dpr,p,geometry,motion;
  function draw(resize=false){
    if(!data)return;
    if(!w||resize){
      const b=canvas.getBoundingClientRect(),width=Math.max(1,Math.round(b.width)),height=Math.max(1,Math.round(b.height));
      const ratio=Math.min(2,win.devicePixelRatio||1,1680/width);
      if(width!==w||height!==h||ratio!==dpr){
        w=width;h=height;dpr=ratio;p=camera(w,h);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
        ctx.setTransform(dpr,0,0,dpr,0,0);
        if(cache){buffer.width=canvas.width;buffer.height=canvas.height;cache.setTransform(dpr,0,0,dpr,0,0);hall(cache,p,w,h);}
      }
    }
    if(cache)ctx.drawImage(buffer,0,0,w,h);else hall(ctx,p,w,h);
    geometry=chamberTargets(w,h,data.draft);signal(ctx,p,data,geometry,w);
  }
  canvas.addEventListener('pointerdown',(event)=>{
    if(!geometry||event.button!==0||event.isPrimary===false)return;
    const b=canvas.getBoundingClientRect(),x=(event.clientX-b.left)*w/b.width,y=(event.clientY-b.top)*h/b.height;
    const hit=geometry.map(el=>({el,d:Math.hypot(x-el.x,y-el.y)})).filter(q=>q.d<=q.el.r).sort((a,b)=>a.d-b.d)[0]?.el;
    if(!hit)return;
    event.preventDefault();choose(hit.col,hit.voice);
    motion={...hit,clientY:event.clientY,id:event.pointerId,wrote:false};
    try{canvas.setPointerCapture(event.pointerId);}catch{/* one-off click is still usable */}
  });
  canvas.addEventListener('pointermove',(event)=>{
    if(!motion||motion.id!==event.pointerId)return;
    const d=Math.round((motion.clientY-event.clientY)/10);
    const pitch=Math.max(REGISTER[0],Math.min(REGISTER[1],(inRange(motion.pitch)?motion.pitch:62)+d));
    if((d!==0||motion.wrote)&&data.draft[motion.col][motion.voice]!==pitch){motion.wrote=true;write(pitch,false);}
  });
  const release=(event)=>{
    if(motion?.id!==event.pointerId)return;
    const wrote=motion.wrote;motion=null;
    if(wrote&&event.type==='pointerup')write(data.draft[data.selected.col][data.selected.voice],true);
  };
  canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);canvas.addEventListener('lostpointercapture',release);
  const resize=()=>draw(true);
  if(win.ResizeObserver)new win.ResizeObserver(resize).observe(canvas);else win.addEventListener('resize',resize);
  return {render(next){data=next;draw();}};
}
