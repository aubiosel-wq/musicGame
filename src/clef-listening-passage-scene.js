import {CLEFS,STAFF_MIN,STAFF_MAX,convert} from './clef-listening-passage-model.js';
export const banks=Object.freeze(['upper','lower']);
export function scoreSurface(w,h,view,bank){
 const from=14+Math.min(32,w*.11),band=(w-from-Math.max(28,w*.07))/(view.to-view.from||1);
 const bottom=h*(bank==='upper'?.34:.71),space=Math.min(8,h*.018);
 function point(t,step=0){return [from+(t-view.from+.5)*band,bottom-step*space];}
 return {point,from,band,bottom,space};
}
export function staffCaption(w,h,view,bank){
 const p=scoreSurface(w,h,view,bank),low=p.bottom-(STAFF_MIN-.9)*p.space;
 const font=Math.min(13,w*.034);
 const lower=scoreSurface(w,h,view,'lower'),otherTop=lower.bottom-(STAFF_MAX+.6)*lower.space;
 return {x:w*.54,y:bank==='upper'?Math.min(low+19,otherTop-font*.75-2):low+23,font,otherTop};
}
const accent={upper:'#f4cea6',lower:'#aee0cb'};
function polygon(c,pts,fill,stroke=null){
 c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
 if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.stroke();}
}
function line(c,x,y,X,Y,color,s=1){c.beginPath();c.strokeStyle=color;c.lineWidth=s;c.moveTo(x,y);c.lineTo(X,Y);c.stroke();c.lineWidth=1;}
function txt(c,s,x,y,a='#ffe9d7',n=12){
 c.fillStyle=a;c.font='750 '+n+'px system-ui,sans-serif';
 c.textAlign='center';c.textBaseline='middle';c.fillText(s,x,y);
}
function drawClef(c,clef,x,bottom,space,ink){
 const anchor=clef==='treble'?2:clef==='alto'?4:6,y=bottom-anchor*space;
 c.save();c.translate(x,y);c.scale(space*.95,space);
 c.strokeStyle=ink;c.fillStyle=ink;c.lineWidth=.33;c.lineCap='round';c.lineJoin='round';
 c.beginPath();
 if(clef==='treble'){
  // The inside of the curl surrounds the second staff line: G.
  c.moveTo(.18,4.65);c.bezierCurveTo(-1.65,4.42,-1.55,2.82,-.24,2.93);
  c.bezierCurveTo(1.07,3.06,1.08,1.97,.73,.5);
  c.lineTo(-.48,-3.25);c.bezierCurveTo(-.7,-4.39,.75,-5.10,1.08,-4.23);
  c.bezierCurveTo(1.68,-2.58,-.47,-1.97,-1.6,-.8);
  c.bezierCurveTo(-3.06,1.48,-.32,2.27,.97,1.09);
  c.bezierCurveTo(2.19,-.08,.62,-1.08,-.31,-.46);c.stroke();
 }else if(clef==='bass'){
  c.moveTo(-2.01,.24);c.bezierCurveTo(-2.26,-.94,-.97,-1.35,.18,-1.04);
  c.bezierCurveTo(1.71,-.63,1.42,1.68,-.73,2.93);c.stroke();
  for(const [u,v,r] of [[-1.81,.14,.45],[2,0.69,.26],[2,-.69,.26]]){
   c.beginPath();c.arc(u,v,r,0,Math.PI*2);c.fill();
  }
 }else{
  for(const y0 of [-2.75,2.75]){c.moveTo(-1.27,y0);c.lineTo(-1.27,0);}
  c.moveTo(-.52,-2.83);c.lineTo(-.52,2.83);
  c.moveTo(.27,-2.78);c.bezierCurveTo(2.15,-2.78,2.14,-1.30,.27,0);
  c.bezierCurveTo(2.14,1.29,2.15,2.78,.27,2.78);c.stroke();
 }
 c.restore();
}
export function mountClefPassage(canvas,select){
 let c;try{c=canvas.getContext('2d',{alpha:false});}catch{/* fallback */}
 if(!c)return null;
 let state,raf=0,down,retired=false;
 function paint(){
  raf=0;if(!state||retired)return;
  const r=canvas.getBoundingClientRect(),w=r.width,h=r.height,d=Math.min(2,devicePixelRatio||1);
  if(w<1||h<1)return;
  const W=Math.round(w*d),H=Math.round(h*d);
  if(canvas.width!==W)canvas.width=W;if(canvas.height!==H)canvas.height=H;
  c.setTransform(W/w,0,0,H/h,0,0);
  const {round,view,voice,at,step,draft}=state;
  const bg=c.createLinearGradient(0,0,0,h);
  bg.addColorStop(0,'#242438');bg.addColorStop(.67,'#34384d');bg.addColorStop(1,'#191e2c');
  c.fillStyle=bg;c.fillRect(0,0,w,h);
  const bloom=c.createRadialGradient(w*.47,h*.25,1,w*.5,h*.36,w*.66);
  bloom.addColorStop(0,'#ca815145');bloom.addColorStop(1,'#6e706900');
  c.fillStyle=bloom;c.fillRect(0,0,w,h);
  for(const v of banks){
   const p=scoreSurface(w,h,view,v),{space,bottom,band}=p,edge=p.from-9,right=w-12;
   const top=bottom-(STAFF_MAX+.6)*space,low=bottom-(STAFF_MIN-.9)*space;
   const material=c.createLinearGradient(0,top,0,low);
   material.addColorStop(0,v==='upper'?'#654a58':'#394f55');material.addColorStop(1,v==='upper'?'#3e3449':'#333545');
   polygon(c,[[edge-10,top+13],[edge,top],[right-6,top],[right,low],[edge,low]],material,'#b49590');
   polygon(c,[[edge,low],[right,low],[right-5,low+10],[edge-10,low+9]],'#222637','#665b71');
   for(let n=0;n<=8;n+=2){
    const [_,y]=p.point(view.from,n);
    line(c,edge,y,right-6,y,n===0?'#dec3a1':'#b99eaf',n===0?1.2:1);
   }
   const label=CLEFS[round.clefs[v]];
   drawClef(c,round.clefs[v],Math.max(16,(edge-2)*.53),bottom,space,accent[v]);
   for(let t=view.from;t<view.to;t++){
    const [x,y]=p.point(t,0),chosen=voice===v&&t===at;
    if(chosen){
     c.fillStyle='#1417268a';c.fillRect(x-band*.42,top+3,band*.84,low-top-6);
     line(c,x-band*.39,low-3,x+band*.39,low-3,accent[v],2);
    }
    for(let q=STAFF_MIN;q<=STAFF_MAX;q++){
     const [_,y2]=p.point(t,q);
     if(q<0||q>8){
      c.fillStyle=chosen?'#b4a2ad':'#8e7c875c';c.fillRect(x-1,y2-1,2,2);
     }
    }
    const a=draft[v].find(n=>n.at===t);
    const note=(n,gallery=false)=>{
     const [xx,yy]=p.point(n.at,n.step),size=Math.min(7,band*.24);
     c.beginPath();c.ellipse(xx,yy,size,Math.max(3,size*.64),-.22,0,Math.PI*2);c.fillStyle=gallery?'#1c1e2e':accent[v];
     if(!gallery)c.fill();
     c.strokeStyle=gallery?'#ffe9b8':'#302431';c.lineWidth=gallery?2:1.1;c.stroke();c.lineWidth=1;
     if(n.step>=10||n.step<=-2)line(c,xx-size-3,yy,xx+size+3,yy,'#f0d0bc');
     if(!gallery&&n.alter)txt(c,n.alter===1?'♯':'♭',xx-size-4,yy,'#ffe7cb',10);
     if(!gallery&&n.dur>1){
      const stop=Math.min(view.to,n.at+n.dur);
      line(c,xx+size,yy,p.point(stop-1,0)[0]+band*.33,yy,accent[v],1.2);
     }
    };
    if(a)note(a);
    if(chosen)note({at:t,step},true);
    txt(c,String(t),x,y+space*5,chosen?'#fff2cd':'#d1bac3',10);
   }
   const choice=convert(round.clefs[v],0);
   const caption=staffCaption(w,h,view,v);
   txt(c,(v==='upper'?'上层':'下层')+' · '+label.zh+' / 底线 '+choice.text,caption.x,caption.y,accent[v],caption.font);
  }
 }
 const request=()=>{if(!raf&&state&&!retired)raf=requestAnimationFrame(paint);};
 function pick(e){
  if(!state)return null;
  const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top,{view}=state;
  for(const v of banks){
   const b=scoreSurface(rect.width,rect.height,view,v);
   const t=view.from+Math.floor((x-b.from)/b.band),step=Math.round((b.bottom-y)/b.space);
   if(t>=view.from&&t<view.to&&step>=STAFF_MIN&&step<=STAFF_MAX)return {v,t,step};
  }
  return null;
 }
 function start(e){const p=pick(e);down=e.isPrimary&&e.button===0&&p?{...p,id:e.pointerId,x:e.clientX,y:e.clientY}:null;}
 function move(e){if(down?.id===e.pointerId&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>8)down=null;}
 function end(e){
  const n=pick(e),a=down;down=null;
  if(a?.id===e.pointerId&&n?.v===a.v&&n?.t===a.t&&Math.abs(n.step-a.step)<=1)select(n.v,n.t,n.step);
 }
 function cancel(){down=null;}
 const events={pointerdown:start,pointermove:move,pointerup:end,pointercancel:cancel,pointerleave:cancel};
 for(const [e,fn] of Object.entries(events))canvas.addEventListener(e,fn);
 const observe=new ResizeObserver(request);observe.observe(canvas);
 return {render(next){state=next;request();},cancel(){if(raf)cancelAnimationFrame(raf);raf=0;},restore:request,dispose(){
  retired=true;observe.disconnect();if(raf)cancelAnimationFrame(raf);
  for(const [e,fn] of Object.entries(events))canvas.removeEventListener(e,fn);
 }};
}
