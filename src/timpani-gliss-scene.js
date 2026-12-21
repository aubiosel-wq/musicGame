const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const camera=(w,h)=>(x,y,z)=>{
  const p=1/(1-.075*z),s=Math.min(w*.078,h*.106);
  return [w*.46+x*s*p,h*.35-(y-.38*z)*s*p];
};
const inside=(x,y,b)=>Math.abs(x-b.x)<=b.w/2&&Math.abs(y-b.y)<=b.h/2;
export function projectTimpaniGlissControls(w,h,exercise,arm='start'){
  const chips=arm==='end'?exercise.endOptions:exercise.startOptions;
  const cols=Math.min(chips.length,Math.max(1,Math.floor((w-14)/47)));
  const rows=Math.ceil(chips.length/cols);
  const ticks=chips.map((tick,i)=>{
    const row=Math.floor(i/cols),n=Math.min(cols,chips.length-row*cols);
    const step=Math.min(65,(w-14)/n);
    return {tick,x:w/2+(i%cols-(n-1)/2)*step,y:h-24-(rows-1-row)*46,w:Math.max(44,step-2),h:44};
  });
  const center=h-26-rows*46,wPedal=Math.floor(Math.min(w-34,390));
  const pedal={x:w/2,y:center,w:wPedal,h:44,low:w/2-wPedal/2+15,high:w/2+wPedal/2-15};
  const count=exercise.pitchOptions.length;
  const pitches=exercise.pitchOptions.map(({midi},i)=>({midi,y:center,x:pedal.low+(pedal.high-pedal.low)*i/(count-1)}));
  return {ticks,pedal,pitches,rows};
}
function path(ctx,pts,fill,stroke=null,size=1,closed=true){
  ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));if(closed)ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=size;ctx.stroke();}
}
function rect(ctx,x,y,w,h,fill,stroke){
  if(fill){ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);}
  if(stroke){ctx.strokeStyle=stroke;ctx.strokeRect(x+.5,y+.5,w-1,h-1);}
}
function text(ctx,s,x,y,color,size=11,alignment='center',max=Infinity){
  ctx.font='700 '+Math.floor(size)+'px system-ui,sans-serif';ctx.textAlign=alignment;ctx.textBaseline='middle';ctx.fillStyle=color;
  if(Number.isFinite(max))ctx.fillText(s,x,y,max);else ctx.fillText(s,x,y);
}
function disk(ctx,x,y,r,fill,stroke){
  ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=fill;ctx.fill();
  if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}
}
const ring=(p,x,y,z,r)=>Array.from({length:28},(_,i)=>{
  const k=i*2*Math.PI/28;return p(x+r*Math.cos(k),y,z+r*Math.sin(k));
});
function paintBowl(ctx,w,h,view,current){
  const p=camera(w,h),{exercise,draft}=view;
  const bowlX=w<500?-2.38:-2.15, bowlZ=-.31;
  const top=ring(p,bowlX,2.68,bowlZ,1.02),low=ring(p,bowlX,1.47,bowlZ,.44);
  const foot=(x,y,z)=>p(bowlX+x,y,bowlZ+z);
  const spread=[[-.64,.54,.62],[.67,.54,.58],[.49,.49,-.42]];
  for(const [x,y,z] of spread)path(ctx,[foot(0,1.52,0),foot(x,y,z),foot(x,.22,z)],null,'#8e9e9f',2.3,false);
  path(ctx,[foot(.03,.21,.29),foot(.71,.22,.55),foot(.79,.36,.78),foot(.20,.38,.45)],'#927865','#c4aa82');
  for(let i=13;i<28;i++){
    const j=(i+1)%top.length,t=.5+.5*Math.sin((i-14)*.28), k=Math.round(88+77*t);
    path(ctx,[top[i],top[j],low[j],low[i]],'rgb('+k+','+Math.round(k*.65)+','+Math.round(k*.42)+')','#9b776654',.65);
  }
  path(ctx,top,'#cfae86','#ffe4b6',1.8);
  path(ctx,ring(p,bowlX,2.682,bowlZ,.90),'#a88b70','#f3c89a',1);
  for(let i=0;i<top.length;i+=3)disk(ctx,...top[i],1.5,'#ead8b4','#6e574b');
  if(current?.sound){
    const radius=.56+.12*Math.cos(current.position*37);
    path(ctx,ring(p,bowlX,2.685,bowlZ,radius),null,'#ffe2a4',1.6);
  }
  const topY=Math.min(h*.095,30),size=clamp(w*.040,10,18),left=w*.53,max=w*.415;
  const right=(m)=>exercise.pitchOptions.find(pitch=>pitch.midi===m)?.note??'—';
  text(ctx,'定音 '+right(exercise.sourceMidi)+' → '+right(draft.stopMidi),left,topY,'#ffe2b5',size,'left',max);
  text(ctx,'虚拟踏板 / '+exercise.drum+'″',left,topY+size+7,'#c3e9e2',size*.79,'left',max);
}
function midiAt(voice,at){
  let midi=voice.startMidi,prev=voice.at;
  for(const change of voice.changes){
    if(at>=change.at){midi=change.midi;prev=change.at;continue;}
    if(change.curve==='exponential')return midi+(change.midi-midi)*(at-prev)/(change.at-prev);
    break;
  }
  return midi;
}
function drawTrace(ctx,w,h,view,g){
  const {exercise,plan,position}=view,top=Math.min(g.pedal.y-57,h*.35),bottom=g.pedal.y-30,left=w*.11,right=w*.92;
  const max=exercise.totalTicks*exercise.tickSeconds,min=exercise.range[0]-1,limit=exercise.range[1]+1;
  if(bottom-top<15)return;
  const X=s=>left+clamp(s/max,0,1)*(right-left),Y=m=>bottom-(m-min)/(limit-min)*(bottom-top);
  const plane=[[left,bottom],[right,bottom],[right-9,top],[left+8,top]];
  path(ctx,plane,'#202e38','#8b9b9b');
  for(let i=0;i<=exercise.totalTicks;i+=2){
    const x=X(i*exercise.tickSeconds);
    path(ctx,[[x,bottom],[x+(i/exercise.totalTicks<.5?4:-4),top]],null,'#445963',1,false);
  }
  if(plan.travel){
    const {start,end,fromMidi,toMidi,mode}=plan.travel;
    path(ctx,[[X(start),bottom],[X(end),bottom],[X(end)-3,top],[X(start)+3,top]],'#7c949b35');
    if(mode==='silent'){
      ctx.setLineDash([5,4]);path(ctx,[[X(start),Y(fromMidi)],[X(end),Y(toMidi)]],null,'#cbd4d5',1.3,false);ctx.setLineDash([]);
    }
  }
  for(const voice of plan.voices){
    let active=voice.startMidi,at=voice.at;
    const body=[[X(at),Y(active)]];
    for(const update of voice.changes){
      if(update.curve==='set')body.push([X(update.at),Y(active)]);
      active=update.midi;at=update.at;body.push([X(at),Y(active)]);
    }
    body.push([X(voice.end),Y(active)]);
    path(ctx,body,null,'#f3c379',2.8,false);
    disk(ctx,...body[0],3.7,'#fff1d9','#624b3b');
  }
  if(position!==null){
    const x=X(position),voice=plan.voices.find(v=>v.at<=position&&v.end>position);
    path(ctx,[[x,top],[x,bottom]],null,'#c6f1e5',1,false);
    if(voice)disk(ctx,x,Y(midiAt(voice,position)),4.3,'#caefe1','#1d4146');
  }
}
function drawControls(ctx,view,g){
  const {exercise,draft,arm}=view,{pedal,pitches,ticks}=g;
  const q=draft.stopMidi==null?null:pitches.find(p=>p.midi===draft.stopMidi);
  const back='#344b57',edge='#89a2a7';
  rect(ctx,pedal.x-pedal.w/2,pedal.y-20,pedal.w,40,'#293f4c',edge);
  for(const p of pitches){
    const src=p.midi===exercise.sourceMidi,chosen=p.midi===draft.stopMidi;
    path(ctx,[[p.x,p.y-11],[p.x,p.y+10]],null,chosen?'#f5c481':src?'#b7e2dd':'#829da6',chosen?2:1,false);
    if(src)disk(ctx,p.x,p.y+10,2.1,'#b7e2dd');
  }
  if(q)path(ctx,[[q.x-5,q.y-13],[q.x+5,q.y-13],[q.x,q.y-5]],'#f3c787');
  const size=10;
  text(ctx,'低',pedal.low,pedal.y+14,'#d1d9d5',size);text(ctx,'高',pedal.high,pedal.y+14,'#d1d9d5',size);
  for(const t of ticks){
    const selected=(arm==='start'?draft.startTick:draft.endTick)===t.tick;
    rect(ctx,t.x-t.w/2,t.y-t.h/2,t.w,t.h-1,selected?'#ebba7b':back,selected?'#ffe0a5':edge);
    text(ctx,String(t.tick),t.x,t.y,selected?'#2f3333':'#e4efef',13);
  }
}
export function mountTimpaniGliss(canvas,{onTick,onPitch}){
  let ctx;
  try{ctx=canvas.getContext('2d',{alpha:false});}catch{/* use native equivalents */}
  if(!ctx){canvas.dataset.tglRenderer='unavailable';return {render(){}};}
  canvas.dataset.tglRenderer='perspective';
  const win=canvas.ownerDocument.defaultView;
  let state,geometry;
  function draw(){
    if(!state||canvas.hidden)return;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const dpr=Math.min(2,win.devicePixelRatio||1,1680/w);
    if(canvas.width!==Math.round(w*dpr))canvas.width=Math.round(w*dpr);
    if(canvas.height!==Math.round(h*dpr))canvas.height=Math.round(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const view=state, p=camera(w,h);
    geometry=projectTimpaniGlissControls(w,h,view.exercise,view.arm);
    const wall=ctx.createLinearGradient(0,0,w,h);
    wall.addColorStop(0,'#334651');wall.addColorStop(.52,'#283d48');wall.addColorStop(1,'#242f3a');
    ctx.fillStyle=wall;ctx.fillRect(0,0,w,h);
    const lamp=ctx.createRadialGradient(w*.24,h*.1,0,w*.24,h*.1,w*.57);
    lamp.addColorStop(0,'#eed7a43f');lamp.addColorStop(1,'#eed7a400');ctx.fillStyle=lamp;ctx.fillRect(0,0,w,h);
    path(ctx,[p(-6.3,0,-2.9),p(6.3,0,-2.9),p(6.3,0,2.7),p(-6.3,0,2.7)],'#4c4743','#816f61');
    for(let z=-2.5;z<3;z+=.55)path(ctx,[p(-6.3,0,z),p(6.3,0,z)],null,'#64584e',.9,false);
    for(let x=-6;x<6.2;x+=1.2)path(ctx,[p(x,0,-2.9),p(x,0,2.7)],null,'#64584e',.9,false);
    const active=view.position!==null?{position:view.position,sound:view.plan.voices.some(v=>v.at<=view.position&&v.end>view.position)}:null;
    paintBowl(ctx,w,h,view,active);drawTrace(ctx,w,h,view,geometry);drawControls(ctx,view,geometry);
  }
  canvas.addEventListener('click',e=>{
    if(!geometry||!state)return;
    const r=canvas.getBoundingClientRect(),x=e.clientX-r.left-canvas.clientLeft,y=e.clientY-r.top-canvas.clientTop;
    const chip=geometry.ticks.find(t=>inside(x,y,t));
    if(chip){onTick(chip.tick);return;}
    if(inside(x,y,geometry.pedal)){
      const nearest=geometry.pitches.reduce((a,b)=>Math.abs(a.x-x)<=Math.abs(b.x-x)?a:b);
      onPitch(nearest.midi);
    }
  });
  if(win.ResizeObserver)new win.ResizeObserver(draw).observe(canvas);
  return {render(view){state=view;draw();}};
}
