const eye=[1.4,7.8,-13.9],dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),unit=v=>v.map(x=>x/Math.hypot(...v));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const f=unit(eye.map(v=>-v)),r=unit(cross([0,1,0],f)),u=cross(f,r);
const z=[1.82,-1.38],y=[.81,.40],cell=i=>-5.63+i*2.77;
const rand=n=>((Math.sin(n*216.467)*67123.49)%1+1)%1;
export function mountSwing(canvas,fallback,{onPlace,onSelect}){
  let g;
  try{g=canvas.getContext('2d');}catch{/* native editor */}
  if(!g){canvas.hidden=true;fallback.hidden=false;return {paint(){}};}
  const layer=document.createElement('canvas'),bg=layer.getContext('2d');
  let w=0,h=0,d=1,data={},pads=[],drag=null;
  function p(v){
    const t=v.map((x,i)=>x-eye[i]),a=Math.min(w/15,h/8.24)*Math.hypot(...eye)/Math.max(2,dot(t,f));
    return [w*.5+a*dot(t,r),h*.54-a*dot(t,u)];
  }
  function poly(c,pts,ink,width=0){
    c.beginPath();pts.map(p).forEach((a,i)=>i?c.lineTo(...a):c.moveTo(...a));
    if(width){c.strokeStyle=ink;c.lineWidth=width;c.lineCap='round';c.lineJoin='round';c.stroke();}
    else{c.closePath();c.fillStyle=ink;c.fill();}
  }
  function cube(g,x,y,z,a,b,c,ink){
    const q=[[x-a,y,z-c],[x+a,y,z-c],[x+a,y,z+c],[x-a,y,z+c]],t=q.map(([x,y,z])=>[x,y+b,z]);
    poly(g,[q[0],q[1],t[1],t[0]],ink[1]);poly(g,[q[1],q[2],t[2],t[1]],ink[2]);poly(g,t,ink[0]);
  }
  function label(g,t,pos,ink){
    g.font='680 '+Math.max(9,Math.min(15,w*.026))+'px ui-monospace,monospace';g.textAlign='center';g.textBaseline='middle';g.fillStyle=ink;g.fillText(t,...p(pos));
  }
  function shine(g,pos,rad,ink){
    const [x,y]=p(pos),gr=g.createRadialGradient(x,y,0,x,y,rad);gr.addColorStop(0,ink);gr.addColorStop(1,'transparent');
    g.fillStyle=gr;g.fillRect(x-rad,y-rad,rad*2,rad*2);
  }
  function room(g){
    const sky=g.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#281c35');sky.addColorStop(.5,'#58465f');sky.addColorStop(1,'#443a53');g.fillStyle=sky;g.fillRect(0,0,w,h);
    for(let i=0;i<101;i++){g.fillStyle=i%4===0?'#ffe0b983':'#dcc5df4f';g.fillRect(w*rand(i+5),h*.49*rand(i+106),.86,1);}
    poly(g,[[-16,-.1,-10],[16,-.1,-10],[16,-.1,8],[-16,-.1,8]],'#493b54');
    for(let i=-14;i<=14;i+=.68)poly(g,[[i,-.08,-8],[i,-.08,8]],'#9f819a42',.72);
    for(let i=-8;i<8;i+=.68)poly(g,[[-14,-.08,i],[14,-.08,i]],'#9f819a42',.72);
    for(const xx of [-6.18,6.18]){
      cube(g,xx,0,3.32,.32,4.3,.42,['#c1a793','#735e7c','#675573']);
      poly(g,[[xx,.34,2.88],[xx,4.17,2.88]],'#f0cca1',1.39);
      shine(g,[xx,3.61,2.87],Math.max(14,w*.108),'#fbd39766');
    }
    poly(g,[[-6.16,4.37,3.28],[-3.26,5.22,3.28],[0,5.39,3.28],[3.26,5.22,3.28],[6.16,4.37,3.28]],'#d5ad9a',1.56);
    for(const j of [0,1]){
      const zz=z[j],yy=y[j];
      cube(g,-.07,0,zz,6.02,yy,.85,['#7b6884','#5b4967','#665473']);
      for(const v of [-.23,.23])poly(g,[[cell(0),yy+.11,zz+v],[cell(4),yy+.11,zz+v]],'#e4b784',1.82);
      for(let k=0;k<4;k++){
        const a=cell(k),b=cell(k+1);
        for(let f=.10;f<1;f+=.10){
          const t=a+(b-a)*f;
          poly(g,[[t,yy+.017,zz-.34],[t,yy+.017,zz+.34]],'#ab96ad60',.74);
        }
        label(g,String(k+1),[(a+b)*.5,yy+.02,zz-.56],'#f1d9e6');
      }
      for(let k=0;k<=4;k++){
        const t=cell(k);
        cube(g,t,yy,zz,.055,.37,.46,['#eac49c','#957777','#79657d']);
        poly(g,[[t,yy+.38,zz-.45],[t,yy+.38,zz+.45]],'#ffe4b9',1.08);
      }
    }
  }
  function draw(){
    if(!w||!h)return;
    g.setTransform(d,0,0,d,0,0);if(bg)g.drawImage(layer,0,0,w,h);else room(g);
    pads=[];
    for(let i=0;i<8;i++){
      const j=Math.floor(i/4),k=i%4,yy=y[j],zz=z[j],start=cell(k),end=cell(k+1);
      const p1=p([start,yy+.14,zz]),p2=p([end,yy+.14,zz]);pads.push({i,j,k,p1,p2});
      if(i===data.active)poly(g,[[start+.04,yy+.037,zz-.57],[end-.04,yy+.037,zz-.57]],'#ffe5ac',2.23);
      const m=data.phases?.[i];
      if(!Number.isFinite(m))continue;
      const xx=start+(end-start)*m,ink=data.scored?.results[i]?.correct===false?'#ffae9e':'#b4e7da';
      if(i===data.active)shine(g,[xx,yy+.31,zz],Math.max(12,w*.057),ink+'86');
      cube(g,xx,yy+.08,zz,.21,.25,.30,[ink,'#597877','#537377']);
      label(g,String(Math.round(m*100)),[xx,yy+.37,zz-.24],'#fff1d9');
    }
  }
  function resize(){
    const t=canvas.getBoundingClientRect();w=t.width;h=t.height;if(!w||!h)return;
    d=Math.min(2,Math.max(1,devicePixelRatio||1));canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
    layer.width=canvas.width;layer.height=canvas.height;if(bg){bg.setTransform(d,0,0,d,0,0);room(bg);}draw();
  }
  function point(e){const t=canvas.getBoundingClientRect();return [e.clientX-t.left,e.clientY-t.top];}
  function locate(pad,x){
    let lo=0,hi=1;
    for(let i=0;i<16;i++){
      const m=(lo+hi)/2,a=p([cell(pad.k)+2.77*m,y[pad.j]+.14,z[pad.j]])[0];
      if(a<x)lo=m;else hi=m;
    }
    return (lo+hi)/2;
  }
  canvas.addEventListener('pointerdown',event=>{
    if(event.button!==0||drag)return;
    const [x,y]=point(event);
    const best=pads.map(q=>{
      const [a,b]=q.p1,[c,d]=q.p2,u=Math.max(0,Math.min(1,(x-a)/(c-a)));
      return {...q,d:Math.hypot(x-a-(c-a)*u,y-b-(d-b)*u)};
    }).sort((a,b)=>a.d-b.d)[0];
    if(!best||best.d>Math.max(14,w*.045))return;
    drag={pad:best,id:event.pointerId};onSelect(best.i);onPlace(best.i,locate(best,x));
    try{canvas.setPointerCapture(event.pointerId);}catch{/* tap can still edit */}
  });
  canvas.addEventListener('pointermove',e=>{if(drag?.id===e.pointerId)onPlace(drag.pad.i,locate(drag.pad,point(e)[0]));});
  for(const t of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(t,e=>{if(drag?.id===e.pointerId)drag=null;});
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(canvas);else window.addEventListener('resize',resize);
  resize();return {paint(s){data=s;draw();}};
}
