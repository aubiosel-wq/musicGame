import {STRINGS,bridgeX,pitch} from './koto-room-model.js';
const eye=[2.8,7.5,-14.9], dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0), unit=(a)=>a.map((x)=>x/Math.hypot(...a));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const f=unit(eye.map((x)=>-x)),r=unit(cross([0,1,0],f)),u=cross(f,r);
const zFor=(i)=>2.65-i*.43, yWood=.02,yWire=.34,fixed=-6.30,tail=6.24;
function camera(w,h){
  const zoom=Math.min(w/16.1,h/8.9)*Math.hypot(...eye);
  return (a)=>{
    const v=a.map((n,i)=>n-eye[i]),d=dot(v,f);
    return [w*.5+zoom*dot(v,r)/d,h*.495-zoom*dot(v,u)/d];
  };
}
function line(c,points,stroke,width=1){
  c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);
  c.strokeStyle=stroke;c.lineWidth=width;c.stroke();
}
function poly(c,points,fill,edge){
  c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);
  c.closePath();c.fillStyle=fill;c.fill();
  if(edge){c.strokeStyle=edge;c.lineWidth=.8;c.stroke();}
}
function wood(c,p,w,h){
  const bg=c.createLinearGradient(0,0,w,h);
  bg.addColorStop(0,'#1e2839');bg.addColorStop(.55,'#42414f');bg.addColorStop(1,'#363746');
  c.fillStyle=bg;c.fillRect(0,0,w,h);
  const floor=[[-8,-.8,-4.25],[8,-.8,-4.25],[8,-.8,4.5],[-8,-.8,4.5]].map(p);
  poly(c,floor,'#3a4551','#78818f86');
  for(let i=-7;i<=7;i++)line(c,[[i,-.795,-4.25],[i,-.795,4.5]].map(p),'#a8b8c325');
  for(let i=-4;i<=4;i++)line(c,[[-8,-.795,i],[8,-.795,i]].map(p),'#a8b8c325');
  const edge=[[-6.72,.27],[-6.54,-3.15],[-6.10,-3.33],[6.25,-3.20],[6.56,-2.93],[6.65,2.96],[6.3,3.18],[-6.22,3.24],[-6.65,2.99]];
  const top=edge.map(([x,z])=>p([x,yWood,z])),lower=edge.map(([x,z])=>p([x,-.58,z]));
  for(let i=0;i<top.length;i++){const j=(i+1)%top.length;poly(c,[top[i],top[j],lower[j],lower[i]],i%2?'#5a4050':'#604659','#b78f8380');}
  const grainShade=c.createLinearGradient(w*.21,0,w*.81,h*.80);
  grainShade.addColorStop(0,'#866156');grainShade.addColorStop(.45,'#ae7b63');grainShade.addColorStop(1,'#72515a');
  poly(c,top,grainShade,'#ecc190');
  for(let i=0;i<38;i++){
    const z=-3.03+i*.16;
    const path=Array.from({length:23},(_,j)=>{
      const x=-6.4+j*.58;
      return p([x,.028,z+.055*Math.sin(j*.55+i*.96)+.02*Math.sin(j+.43*i)]);
    });line(c,path,i%5?'#50334048':'#e1ab8775',i%5?.8:1.2);
  }
  for(const x of [fixed,tail]){
    poly(c,[[x-.12,.06,-3.06],[x+.12,.06,-3.06],[x+.12,.24,-3.06],[x-.12,.24,-3.06]].map(p),'#301f2f','#e4b786');
    poly(c,[[x-.12,.24,-3.06],[x+.12,.24,-3.06],[x+.12,.24,2.94],[x-.12,.24,2.94]].map(p),'#392639','#e4b786');
  }
}
function strings(c,p,state){
  const {study,values=[],selected=0,playing=[],reduced=false}=state;
  if(!study)return;
  for(let i=0;i<STRINGS.length;i++){
    const z=zFor(i),note=pitch(study,i,values[i]??0),x=bridgeX(note);
    const high=i===selected,hot=!reduced&&playing.includes(i);
    const editable=study.adjustable.includes(i);
    line(c,[[fixed,.25,z],[x,yWire,z]].map(p),hot?'#fff4c6':high?'#caffee':'#ddd3bd',hot?2.6:high?2.0:.85);
    line(c,[[x,yWire,z],[tail,.25,z]].map(p),high?'#e1ffef80':'#efdbbb79',high?1.1:.7);
    const a=[p([x-.12,.04,z-.12]),p([x+.10,.04,z-.12]),p([x+.065,yWire,z]),p([x-.06,yWire,z])];
    poly(c,a,hot?'#fff1c8':editable?high?'#d7ffef':'#f4ca97':'#e5d8c4',editable?'#785b57':'#8e7980');
    line(c,[[x,.08,z+.12],[x,yWire,z],[x-.1,.06,z-.13]].map(p),hot?'#fff3d0':'#d9c9a7',1.3);
    const label=p([-6.68,.23,z]);
    c.fillStyle=high?'#d7ffed':'#f2ded4';c.font='700 '+Math.max(9,Math.round(.016*p([3,2,-2])[0]))+'px system-ui';
    c.textAlign='right';c.textBaseline='middle';c.fillText(STRINGS[i],...label);
  }
}
function segmentDistance(point,a,b){
  const dx=b[0]-a[0],dy=b[1]-a[1],norm=dx*dx+dy*dy;
  const t=Math.max(0,Math.min(1,((point[0]-a[0])*dx+(point[1]-a[1])*dy)/norm));
  return Math.hypot(point[0]-a[0]-t*dx,point[1]-a[1]-t*dy);
}
export function mountKoto(canvas){
  const c=canvas.getContext('2d',{alpha:false}),base=document.createElement('canvas'),bg=base.getContext('2d',{alpha:false});
  if(!c||!bg)return {available:false,render(){},pick(){return null;},dragValue(){return null;},dispose(){}};
  let state={},w=0,h=0,d=0,p;
  function draw(){
    const rr=canvas.getBoundingClientRect(),ratio=Math.min(2,window.devicePixelRatio||1);
    if(!rr.width||!rr.height)return;
    if(w!==rr.width||h!==rr.height||d!==ratio){
      w=rr.width;h=rr.height;d=ratio;base.width=canvas.width=Math.max(1,Math.round(w*d));base.height=canvas.height=Math.max(1,Math.round(h*d));
      p=camera(w,h);bg.setTransform(d,0,0,d,0,0);wood(bg,p,w,h);
    }
    c.setTransform(1,0,0,1,0,0);c.drawImage(base,0,0);c.setTransform(d,0,0,d,0,0);strings(c,p,state);
  }
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(draw):null;
  if(observer)observer.observe(canvas);else window.addEventListener('resize',draw);
  draw();
  return {
    available:true,render(next){state=next;draw();},
    pick(clientX,clientY){
      if(!state.study||!p)return null;
      const rr=canvas.getBoundingClientRect(),point=[clientX-rr.left,clientY-rr.top];
      let best=11,hit=null;
      for(let i=0;i<STRINGS.length;i++){
        const x=bridgeX(pitch(state.study,i,state.values[i]??0)),z=zFor(i);
        const pp=p([x,yWire,z]),d=Math.hypot(pp[0]-point[0],pp[1]-point[1]);
        if(d<best){best=d;hit={index:i,bridge:true};}
      }
      if(hit)return hit;
      best=14;
      for(let i=0;i<STRINGS.length;i++){
        const z=zFor(i),d=segmentDistance(point,p([fixed,.25,z]),p([tail,.25,z]));
        if(d<best){best=d;hit={index:i,bridge:false};}
      }
      return hit;
    },
    dragValue(index,clientX,clientY){
      if(!state.study?.adjustable.includes(index)||!p)return null;
      const rr=canvas.getBoundingClientRect(),point=[clientX-rr.left,clientY-rr.top],z=zFor(index);
      let best=Infinity,chosen=state.values[index]??0;
      for(let delta=-150;delta<=150;delta+=5){
        const pp=p([bridgeX(pitch(state.study,index,delta)),yWire,z]);
        const d=Math.hypot(pp[0]-point[0],pp[1]-point[1]);
        if(d<best){best=d;chosen=delta;}
      }
      return chosen;
    },
    dispose(){observer?.disconnect();if(!observer)window.removeEventListener('resize',draw);},
  };
}
