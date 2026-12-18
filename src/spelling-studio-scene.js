import {diatonic,naturalAt,spell} from './spelling-studio-model.js';
const cam=[1.5,6.5,-14.4],dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0),unit=v=>v.map(x=>x/Math.hypot(...v));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const fv=unit(cam.map(x=>-x)),rv=unit(cross([0,1,0],fv)),uv=cross(fv,rv);
const column=i=>-4.85+1.94*i;
const rungY=d=>.56+(d-28)*.21;
const plane=1.25;
const random=n=>((Math.sin(n*153.16)*67482.39)%1+1)%1;
export function mountSpelling(canvas,fallback,{select,place}){
  let ctx;
  try{ctx=canvas.getContext('2d');}catch{/* lexical controls still work */}
  if(!ctx){canvas.hidden=true;fallback.hidden=false;return {paint(){}};}
  const layer=document.createElement('canvas'),painter=layer.getContext('2d');
  let w=0,h=0,dpr=1,s={},spots=[],pads=[];
  function project(a){
    const v=a.map((x,i)=>x-cam[i]),k=Math.min(w/15.15,h/7.2)*Math.hypot(...cam)/Math.max(2,dot(v,fv));
    return [w*.5+k*dot(v,rv),h*.54-k*dot(v,uv)];
  }
  function line(g,ps,c,width){
    g.beginPath();ps.map(project).forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));
    g.strokeStyle=c;g.lineWidth=width;g.lineJoin='round';g.lineCap='round';g.stroke();
  }
  function fill(g,ps,c){
    g.beginPath();ps.map(project).forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));
    g.closePath();g.fillStyle=c;g.fill();
  }
  function block(g,x,y,z,a,b,c,colors){
    const p=[[x-a,y,z-c],[x+a,y,z-c],[x+a,y,z+c],[x-a,y,z+c]],q=p.map(([u,v,w])=>[u,v+b,w]);
    fill(g,[p[1],p[2],q[2],q[1]],colors[2]);fill(g,[p[0],p[1],q[1],q[0]],colors[1]);fill(g,q,colors[0]);
  }
  function glow(g,p,r,c){
    const [x,y]=project(p),grad=g.createRadialGradient(x,y,0,x,y,r);grad.addColorStop(0,c);grad.addColorStop(1,'transparent');
    g.fillStyle=grad;g.fillRect(x-r,y-r,r*2,r*2);
  }
  function room(g){
    const sky=g.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,'#19132d');sky.addColorStop(.48,'#3a3055');sky.addColorStop(1,'#282341');
    g.fillStyle=sky;g.fillRect(0,0,w,h);
    for(let i=0;i<111;i++){
      g.fillStyle=i%4===0?'#e0c6b280':'#b6b2ef53';g.fillRect(w*random(i+3),h*.58*random(i+124),i%7===0?1.4:.7,1);
    }
    fill(g,[[-15,-.1,-10],[15,-.1,-10],[15,-.1,8],[-15,-.1,8]],'#38334f');
    for(let u=-15;u<=15;u+=.56)line(g,[[u,-.09,-8],[u,-.09,8]],'#71678958',.73);
    for(let v=-8;v<=8;v+=.56)line(g,[[-15,-.09,v],[15,-.09,v]],'#71678958',.73);
    block(g,0,0,1.04,6.6,.20,2.28,['#6b5f7c','#352e4b','#464057']);
    for(const z of [-.53,2.75]){
      line(g,[[-6.67,.23,z],[6.62,.23,z]],'#b89a84',1.1);
      for(let i=0;i<19;i++)glow(g,[-6.5+i*.72,.23,z],Math.min(10,w*.022),'#d2a98630');
    }
    for(const x of [-6.19,6.19]){
      block(g,x,.21,plane,.20,3.49,.26,['#e2bba1','#6f607f','#554a6e']);
      line(g,[[x,.43,plane-.27],[x,3.6,plane-.27]],'#eac4a1',1.35);
      glow(g,[x,3.57,plane-.31],Math.max(14,w*.097),'#facda173');
    }
    fill(g,[[-6.03,.44,plane],[6.03,.44,plane],[6.03,3.58,plane],[-6.03,3.58,plane]],'#1e1835e8');
    for(let d=28;d<=41;d++){
      const y=rungY(d),staff=d>=30&&d<=38&&d%2===0,oct=d%7===0;
      line(g,[[-5.73,y,plane-.013],[5.73,y,plane-.013]],staff?'#b6adddb1':oct?'#bca4868a':'#655b856e',staff?1.13:.68);
      if(staff||oct){
        const [x,yy]=project([-5.87,y,plane-.045]);
        g.font='600 '+Math.max(8,Math.min(12,w*.024))+'px ui-monospace,monospace';g.textAlign='right';g.textBaseline='middle';g.fillStyle=oct?'#ffe1bf':'#c7bce8';g.fillText(spell(naturalAt(d)),x,yy);
      }
    }
    for(let i=0;i<6;i++){
      const xx=column(i);
      line(g,[[xx,.49,plane-.02],[xx,3.37,plane-.02]],'#9386b385',.75);
      block(g,xx,.22,-.33,.60,.13,.38,['#787092','#4d4168','#534563']);
    }
  }
  function draw(){
    if(!w||!h)return;
    ctx.setTransform(dpr,0,0,dpr,0,0);if(painter)ctx.drawImage(layer,0,0,w,h);else room(ctx);
    spots=[];pads=[];
    for(let i=0;i<6;i++){
      const xx=column(i),on=s.active===i,n=s.notes?.[i];
      const y0=.35,z0=-.37;
      if(on){
        glow(ctx,[xx,y0+.10,z0],Math.max(14,w*.070),'#e8bd91aa');
        line(ctx,[[xx,.5,plane-.03],[xx,3.4,plane-.03]],'#f3cd9c',1.4);
      }
      const p0=project([xx,y0+.04,z0]);
      ctx.font='700 '+Math.max(9,Math.min(14,w*.026))+'px ui-monospace,monospace';ctx.fillStyle=on?'#fff1da':'#e0d3f1';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(String(i+1).padStart(2,'0'),...p0);pads.push({x:p0[0],y:p0[1],i});
      for(let j=28;j<=41;j++){
        const [x,y]=project([xx,rungY(j),plane-.07]);spots.push({x,y,i,j});
      }
      if(!n)continue;
      const at=[xx,rungY(diatonic(n)),plane-.07],accepted=s.score?.cells[i]?.spelling;
      const tint=accepted==null?'#d1bdf0':accepted?'#b4e1bf':'#ffa999';
      if(on)glow(ctx,at,Math.max(11,w*.053),tint+'78');
      const [x,y]=project(at);ctx.fillStyle=tint;ctx.beginPath();ctx.ellipse(x,y,Math.max(4,w*.012),Math.max(2,w*.006),-.19,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#2a1c40';const label=spell(n),length=ctx.measureText(label).width+9;ctx.fillRect(x-length/2,y-19,length,13);
      ctx.fillStyle='#fff0da';ctx.fillText(label,x,y-12);
    }
    if(s.ghost&&Number.isInteger(s.active)){
      const [x,y]=project([column(s.active),rungY(diatonic(s.ghost)),plane-.07]);
      ctx.strokeStyle='#f9d4a6';ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(x,y,Math.max(5,w*.017),0,Math.PI*2);ctx.stroke();
    }
  }
  function resize(){
    const r=canvas.getBoundingClientRect();w=r.width;h=r.height;if(!w||!h)return;
    dpr=Math.max(1,Math.min(2,devicePixelRatio||1));canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    layer.width=canvas.width;layer.height=canvas.height;
    if(painter){painter.setTransform(dpr,0,0,dpr,0,0);room(painter);}draw();
  }
  canvas.addEventListener('click',event=>{
    const r=canvas.getBoundingClientRect(),x=event.clientX-r.left,y=event.clientY-r.top;
    const nearest=points=>points.map(p=>({...p,d:Math.hypot(x-p.x,y-p.y)})).sort((a,b)=>a.d-b.d)[0];
    const p=nearest(pads),n=nearest(spots);
    if(p&&p.d<Math.max(10,w*.028)&&(!n||p.d<n.d)){select(p.i);return;}
    if(n&&n.d<Math.max(13,w*.031))place(n.i,naturalAt(n.j));
  });
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(canvas);else window.addEventListener('resize',resize);
  resize();return {paint(state){s=state;draw();}};
}
