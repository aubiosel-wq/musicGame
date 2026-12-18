import {LOW,HIGH,FROM,END,noteName} from './improv-session-model.js';
const e=[2.9,5.8,-16.1],dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const unit=a=>a.map(v=>v/Math.hypot(...a));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const f=unit(e.map(v=>-v)),r=unit(cross([0,1,0],f)),u=cross(f,r);
const colors={bass:'#ffc293',keys:'#9fddd4',drums:'#dcb7ee',lead:'#a5f6e0'};
const seats={bass:[-4.35,.2,2.45],keys:[0,.18,2.65],drums:[4.15,.12,2.45],lead:[0,-.50,.18]};
const plane=(at,p,z=-2.2)=>[(at-16)*.72,(p-LOW)*.115-.72,z];
function camera(w,h){
  const m=Math.min(w/16.1,h/8.8)*Math.hypot(...e);
  return a=>{const v=a.map((x,i)=>x-e[i]),d=dot(v,f);return [w*.5+m*dot(v,r)/d,h*.515-m*dot(v,u)/d];};
}
function poly(c,points,fill,stroke){
  c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);c.closePath();
  c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=.8;c.stroke();}
}
function line(c,points,color,width=1){
  c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
function round(x,y,z,size,count=24){
  return Array.from({length:count},(_,i)=>[x+Math.cos(i/count*Math.PI*2)*size,y,z+Math.sin(i/count*Math.PI*2)*size]);
}
function box(c,p,x,y,z,w,h,d,col,edge){
  const pts=[[x-w,y,z-d],[x+w,y,z-d],[x+w,y+h,z-d],[x-w,y+h,z-d],
    [x-w,y,z+d],[x+w,y,z+d],[x+w,y+h,z+d],[x-w,y+h,z+d]].map(p);
  poly(c,[pts[1],pts[5],pts[6],pts[2]],'#2d343d',edge);
  poly(c,[pts[3],pts[2],pts[6],pts[7]],col,edge);
  poly(c,pts.slice(0,4),'#3f394d',edge);
}
function base(c,p,w,h){
  const bg=c.createLinearGradient(0,0,w,h);
  bg.addColorStop(0,'#202337');bg.addColorStop(.46,'#46364c');bg.addColorStop(1,'#2a3945');
  c.fillStyle=bg;c.fillRect(0,0,w,h);
  poly(c,[[-8,-.84,-5.4],[8,-.84,-5.4],[8,-.84,5.0],[-8,-.84,5.0]].map(p),'#303143','#77677e');
  for(let i=-7;i<=7;i++)line(c,[[i,-.83,-5.4],[i,-.83,5]].map(p),'#a88ca931');
  for(let i=-5;i<=5;i++)line(c,[[-8,-.83,i],[8,-.83,i]].map(p),'#a88ca931');
  for(let i=-7;i<=7;i++)box(c,p,i,-.8,5,.32,3.25,.13,i%2?'#514155':'#4d4358','#79678075');
  for(let at=FROM;at<=END;at++)line(c,[plane(at,LOW,-1),plane(at,HIGH,-1)].map(p),at%8===0?'#e2b8ce80':'#ae90b54c',at%8===0?1.3:.8);
  for(let pitch=LOW;pitch<=HIGH;pitch+=1){
    if(pitch%3!==0&&pitch!==HIGH)continue;
    line(c,[plane(FROM,pitch,-1),plane(END,pitch,-1)].map(p),pitch%12===0?'#d5afd284':'#997fa74d');
    if(pitch%12===0||pitch===HIGH){
      c.fillStyle='#efd3e1';c.font=Math.max(9,Math.round(.013*w))+'px monospace';c.textAlign='right';
      c.fillText(noteName(pitch),...p(plane(FROM-.5,pitch,-1)));
    }
  }
  for(let at=FROM;at<END;at+=2){
    c.fillStyle='#ead5de';c.font=Math.max(9,Math.round(.014*w))+'px monospace';c.textAlign='center';
    c.fillText(String(Math.floor(at%8/2)+1),...p(plane(at+.24,LOW-2,-2.45)));
  }
}
function instruments(c,p,active){
  for(const [id,[x,y,z]] of Object.entries(seats)){
    const color=colors[id],on=active.includes(id);
    poly(c,round(x,-.78,z,id==='lead'?.74:1.21).map(p),on?color+'78':'#454051',color+'a9');
    if(id==='bass'){
      poly(c,[[x-.47,y-.15,z],[x-.70,y+.36,z],[x-.29,y+.92,z],[x+.12,y+.95,z],
        [x+.58,y+.44,z],[x+.41,y-.12,z]].map(p),on?'#be8e70':'#936650',color);
      line(c,[[x-.02,y+.57,z],[x+.47,y+2.1,z]].map(p),color,6);
      for(let j=0;j<4;j++)line(c,[[x-.10+j*.055,y+.10,z-.05],[x+.40+j*.055,y+1.93,z-.05]].map(p),'#e1c8ae',.75);
    }else if(id==='keys'){
      box(c,p,x,y,z,1.28,.28,.55,on?'#77ada3':'#617d83',color);
      for(let j=0;j<13;j++){
        const k=x-1.12+j*.178;
        poly(c,[[k,y+.30,z-.42],[k+.15,y+.30,z-.42],[k+.15,y+.30,z+.27],[k,y+.30,z+.27]].map(p),
          j%4===1?'#978695':'#dfd1d6');
      }
      line(c,[[x-1.1,y,z],[x-.88,-.78,z]].map(p),color,1.6);
      line(c,[[x+1.1,y,z],[x+.87,-.78,z]].map(p),color,1.6);
    }else if(id==='drums'){
      poly(c,round(x,y+.31,z,.55).map(p),on?'#b992cd':'#7b6487',color);
      poly(c,round(x-.63,y+.65,z-.22,.36).map(p),'#c4aeba',color);
      line(c,[[x+.72,-.7,z+.24],[x+.72,y+1.06,z+.24]].map(p),color,1.8);
      poly(c,round(x+.72,y+1.06,z+.24,.44).map(p),on?'#f1ce99':'#ad8975',color);
    }else{
      line(c,[[x,-.72,z],[x,y+1.48,z]].map(p),color,1.7);
      const head=p([x,y+1.50,z]);c.beginPath();c.arc(...head,3.8,0,Math.PI*2);c.fillStyle=on?'#eaffec':color;c.fill();
    }
  }
}
function marker(c,p,n,depth,color){
  const aa=n.at+.06,bb=n.at+n.length-.06;
  poly(c,[plane(aa,n.pitch-.30,depth),plane(bb,n.pitch-.30,depth),plane(bb,n.pitch+.30,depth),plane(aa,n.pitch+.30,depth)].map(p),color+'cc',color);
}
export function mountImprov(canvas){
  const c=canvas.getContext('2d',{alpha:false}),b=document.createElement('canvas'),bg=b.getContext('2d',{alpha:false});
  if(!c||!bg)return {available:false,render(){},pick(){return null;},dispose(){}};
  let state={},w=0,h=0,d=0,p;
  function draw(){
    const rr=canvas.getBoundingClientRect(),ratio=Math.min(2,window.devicePixelRatio||1);
    if(!rr.width||!rr.height)return;
    if(w!==rr.width||h!==rr.height||d!==ratio){
      w=rr.width;h=rr.height;d=ratio;
      b.width=canvas.width=Math.max(1,Math.round(w*d));b.height=canvas.height=Math.max(1,Math.round(h*d));p=camera(w,h);
      bg.setTransform(d,0,0,d,0,0);base(bg,p,w,h);
    }
    c.setTransform(1,0,0,1,0,0);c.drawImage(b,0,0);c.setTransform(d,0,0,d,0,0);
    instruments(c,p,state.active??[]);
    for(const n of state.example??[])marker(c,p,n,-1.32,'#f7ba89');
    for(const n of state.notes??[])marker(c,p,n,-2.12,'#a9efdf');
    if(!state.reduced&&Number.isFinite(state.step))
      line(c,[plane(state.step,LOW-1,-2.48),plane(state.step,HIGH,-2.48)].map(p),'#ffe3ddc9',1.5);
    if(state.cursor){
      const point=p(plane(state.cursor.at+.18,state.cursor.pitch,-2.35));
      c.beginPath();c.arc(...point,4,0,Math.PI*2);c.fillStyle='#fff3cd';c.fill();
    }
  }
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(draw):null;
  if(observer)observer.observe(canvas);else window.addEventListener('resize',draw);
  draw();
  return {available:true,render(v){state=v;draw();},pick(clientX,clientY){
    const rr=canvas.getBoundingClientRect(), x=clientX-rr.left,y=clientY-rr.top;
    if(!p)return null;
    let d=25,result=null;
    for(let at=FROM;at<END;at++)for(let pitch=LOW;pitch<=HIGH;pitch++){
      const point=p(plane(at+.18,pitch,-2.35)),distance=Math.hypot(point[0]-x,point[1]-y);
      if(distance<d){d=distance;result={at,pitch};}
    }
    return result;
  },dispose(){observer?.disconnect();if(!observer)window.removeEventListener('resize',draw);}};
}
