import { LOW,HIGH,TOTAL,PARTS,pitchName } from './transposition-theatre-model.js';

const eye=[3.1,5.9,-16.5];
const dot=(a,b)=>a.reduce((t,x,i)=>t+x*b[i],0);
const norm=(v)=>v.map(x=>x/Math.hypot(...v));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const forward=norm(eye.map(v=>-v)),right=norm(cross([0,1,0],forward)),up=cross(forward,right);
const seat={clarinet:[-4.1,.69,3.1],horn:[4.35,.62,3.1]};
const rail=(at,pitch,depth=-2.3)=>[(at-8)*.62,(pitch-LOW)*.09-.80,depth];
const equal=(a,b)=>a===b;
function projector(w,h){
  const zoom=Math.min(w/15.4,h/9.5)*Math.hypot(...eye);
  return (v)=>{const q=v.map((n,i)=>n-eye[i]),depth=dot(q,forward);
    return [w*.5+zoom*dot(q,right)/depth,h*.50-zoom*dot(q,up)/depth];};
}
function poly(ctx,points,fill,edge){
  ctx.beginPath();ctx.moveTo(...points[0]);for(const p of points.slice(1))ctx.lineTo(...p);ctx.closePath();
  ctx.fillStyle=fill;ctx.fill();if(edge){ctx.strokeStyle=edge;ctx.lineWidth=.8;ctx.stroke();}
}
function line(ctx,points,color,width=1){
  ctx.beginPath();ctx.moveTo(...points[0]);for(const p of points.slice(1))ctx.lineTo(...p);
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
}
function circle(y,x,z,r,n=30){
  return Array.from({length:n},(_,i)=>[x+Math.cos(i/n*Math.PI*2)*r,y,z+Math.sin(i/n*Math.PI*2)*r]);
}
function block(ctx,p,x,y,z,w,h,depth,color){
  const a=[[x-w,y,z-depth],[x+w,y,z-depth],[x+w,y+h,z-depth],[x-w,y+h,z-depth],
    [x-w,y,z+depth],[x+w,y,z+depth],[x+w,y+h,z+depth],[x-w,y+h,z+depth]].map(p);
  poly(ctx,[a[1],a[5],a[6],a[2]],'#2c2631',color);poly(ctx,[a[3],a[2],a[6],a[7]],'#4e4354',color);
  poly(ctx,a.slice(0,4),'#3a3443',color);
}
function instrument(ctx,p,id,hot){
  const [x,y,z]=seat[id], color=PARTS[id].color;
  const base=circle(-.88,x,z,1.26).map(p);
  poly(ctx,base,hot?color+'48':'#3d394a',color);
  block(ctx,p,x,-.86,z,.55,.58,.57,color+'61');
  if(id==='clarinet'){
    const body=[[x-.48,y-.25,z],[x+.42,y+2.0,z+.18]].map(p);
    line(ctx,body,'#161923',Math.max(3,Math.abs(body[0][1]-body[1][1])*.14));
    line(ctx,body,'#8195a6',1.7);
    for(let i=0;i<7;i++){
      const t=(i+1)/9,pin=p([x-.48+t*.9,y-.25+t*2.25,z+.18*t-.09]);
      ctx.beginPath();ctx.arc(...pin,2.3,0,Math.PI*2);ctx.fillStyle='#d7e5e7';ctx.fill();
    }
    const bell=p([x-.48,y-.25,z]);
    ctx.beginPath();ctx.ellipse(...bell,5.9,3.2,-.18,0,Math.PI*2);ctx.fillStyle='#293843';ctx.fill();
    ctx.strokeStyle=color;ctx.stroke();
  }else{
    for(let k=0;k<3;k++){
      const r=.84-k*.155;
      const loop=Array.from({length:47},(_,i)=>{
        const angle=i/46*Math.PI*2;
        return [x+Math.cos(angle)*r,y+.78+Math.sin(angle)*r,z+.02*k+.09*Math.sin(angle)];
      }).map(p);
      line(ctx,loop,k===0?'#806048':'#6c5144',5);
      line(ctx,loop,k===0?'#e8b978':'#c39e6f',2.2);
    }
    const lipA=[x+.49,y+1.18,z+.04], lipB=[x+1.28,y+1.58,z-.25];
    line(ctx,[lipA,lipB].map(p),'#c79c67',6);
    const bell=Array.from({length:28},(_,i)=>{
      const q=i/28*Math.PI*2;
      return [lipB[0]+.15*Math.cos(q),lipB[1]+.45*Math.sin(q),lipB[2]+.4*Math.cos(q)];
    }).map(p);
    poly(ctx,bell,'#9b6243',color);
  }
  const label=p([x,y+2.38,z]);
  ctx.fillStyle=color;ctx.font='750 '+Math.max(12,Math.round(Math.abs(label[1])*.17))+'px system-ui';
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(id==='clarinet'?'B♭ 单簧管':'F 圆号',...label);
}
function backdrop(ctx,p,w,h){
  const bg=ctx.createLinearGradient(0,0,w,h);
  bg.addColorStop(0,'#201c2f');bg.addColorStop(.50,'#3d3145');bg.addColorStop(1,'#253344');
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  poly(ctx,[[-7.5,-.89,-5.9],[7.5,-.89,-5.9],[7.5,-.89,5.5],[-7.5,-.89,5.5]].map(p),'#2b2f43','#7a6883');
  for(let x=-7;x<=7;x++)line(ctx,[[x,-.88,-5.9],[x,-.88,5.5]].map(p),'#c1adc72c');
  for(let z=-5;z<=5;z++)line(ctx,[[-7.5,-.88,z],[7.5,-.88,z]].map(p),'#c1adc72c');
  for(let i=-7;i<=7;i++){
    block(ctx,p,i,-.84,5.12,.38,3.7,.16,i%2?'#76617c':'#51495f');
    const lamp=p([i,2.9,4.79]);
    if (i%2===1){ctx.fillStyle='#ffcaa180';ctx.fillRect(lamp[0]-1.5,lamp[1]-1.5,3,3);}
  }
  for(let i=0;i<=TOTAL;i++){
    line(ctx,[rail(i,LOW,.2),rail(i,HIGH,.2)].map(p),i%8===0?'#dbbcd087':'#9286a54a',i%8===0?1.4:.75);
  }
  for(let pitch=LOW;pitch<=HIGH;pitch+=1){
    if(pitch%12!==0&&pitch%3!==0&&pitch!==LOW)continue;
    const high=pitch%12===0;
    line(ctx,[rail(0,pitch,.2),rail(TOTAL,pitch,.2)].map(p),high?'#d6b0c68f':'#aa9cc558',high?1.2:.8);
    if(high||pitch===LOW){
      const label=p(rail(-.35,pitch,.1));ctx.fillStyle='#e5cedd';ctx.font=Math.max(9,Math.round(w*.014))+'px monospace';
      ctx.textAlign='right';ctx.fillText(pitchName(pitch),...label);
    }
  }
  for(let i=0;i<TOTAL;i+=2){
    const label=p(rail(i+.3,LOW-1,-2.7));ctx.fillStyle='#e6c7c3';ctx.font=Math.max(9,Math.round(w*.014))+'px monospace';
    ctx.textAlign='center';ctx.fillText(String(Math.floor(i%8/2)+1),...label);
  }
}
function beam(ctx,p,event,depth,color){
  const {at,pitch,length}=event,x=at+.06,end=at+length-.06;
  const a=[rail(x,pitch-.32,depth),rail(end,pitch-.32,depth),rail(end,pitch+.32,depth),rail(x,pitch+.32,depth)].map(p);
  poly(ctx,a,color+'c5',color);
  line(ctx,[a[2],a[3]],'#fff5e3',1.0);
}
export function mountTheatre(canvas){
  const ctx=canvas.getContext('2d',{alpha:false});
  const base=document.createElement('canvas'),bg=base.getContext('2d',{alpha:false});
  if(!ctx||!bg)return {available:false,render(){},pick(){return null;},dispose(){}};
  let w=0,h=0,d=0,p,state={};
  function draw(){
    const r=canvas.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1);
    if(!r.width||!r.height)return;
    if(r.width!==w||r.height!==h||dpr!==d){
      w=r.width;h=r.height;d=dpr;
      base.width=canvas.width=Math.max(1,Math.round(w*d));base.height=canvas.height=Math.max(1,Math.round(h*d));
      p=projector(w,h);bg.setTransform(d,0,0,d,0,0);backdrop(bg,p,w,h);
    }
    ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(base,0,0);ctx.setTransform(d,0,0,d,0,0);
    const {part='clarinet',notes=[],guide=[],cursor,playing,active=[],reduced=false}=state;
    for(const id of ['clarinet','horn'])instrument(ctx,p,id,equal(id,part)||active.includes(id));
    for(const n of guide)beam(ctx,p,n,-1.17,'#f8bf88');
    for(const n of notes)beam(ctx,p,n,-2.12,PARTS[part].color);
    if(!reduced&&Number.isFinite(playing))line(ctx,[rail(playing,LOW-1,-2.45),rail(playing,HIGH,-2.45)].map(p),'#f0d1e2cf',1.4);
    if(cursor){
      const point=p(rail(cursor.at+.19,cursor.pitch,-2.35));
      ctx.beginPath();ctx.arc(...point,3.4,0,Math.PI*2);ctx.fillStyle='#fff1cb';ctx.fill();
    }
  }
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(draw):null;
  if(observer)observer.observe(canvas);else window.addEventListener('resize',draw);
  draw();
  return {
    available:true,render(next){state=next;draw();},
    pick(x,y){
      if(!p)return null;
      const r=canvas.getBoundingClientRect(),cx=x-r.left,cy=y-r.top;
      for(const id of ['clarinet','horn']){
        const [x0,y0,z0]=seat[id], point=p([x0,y0+1.22,z0]);
        if(Math.hypot(point[0]-cx,point[1]-cy)<27)return {part:id};
      }
      let d=26,result=null;
      for(let at=0;at<TOTAL;at++)for(let pitch=LOW;pitch<=HIGH;pitch++){
        const point=p(rail(at+.19,pitch,-2.35)),near=Math.hypot(point[0]-cx,point[1]-cy);
        if(near<d){d=near;result={at,pitch};}
      }
      return result;
    },
    dispose(){observer?.disconnect();if(!observer)window.removeEventListener('resize',draw);},
  };
}
