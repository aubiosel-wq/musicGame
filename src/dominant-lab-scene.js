const e=[-.8,7.1,-13.9],dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),unit=v=>v.map(a=>a/Math.hypot(...v));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const vf=unit(e.map(x=>-x)),vr=unit(cross([0,1,0],vf)),vu=cross(vf,vr);
const cols=[-3.05,3.05],colors=['#f0b682','#98dfce','#c9b5e9','#f1d896'];
const rnd=n=>((Math.sin(212.13*n)*85642.19)%1+1)%1;
const bar=(v,j,p)=>[cols[j],.75+((p??49+5*v)-42)*.079,1.01+(v-1.5)*.81];
export function mountDominant(canvas,fallback,select){
  let ctx;
  try{ctx=canvas.getContext('2d');}catch{/* native alternatives remain */}
  if(!ctx){canvas.hidden=true;fallback.hidden=false;return {paint(){}};}
  const staticCanvas=document.createElement('canvas'),g=staticCanvas.getContext('2d');
  let w=0,h=0,dpr=1,data={},hits=[];
  const project=p=>{
    const a=p.map((v,i)=>v-e[i]),m=Math.min(w/15,h/8.4)*Math.hypot(...e)/Math.max(2,dot(a,vf));
    return [w*.5+m*dot(a,vr),h*.52-m*dot(a,vu)];
  };
  function poly(g,points,c){
    g.beginPath();points.map(project).forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));
    g.closePath();g.fillStyle=c;g.fill();
  }
  function line(g,points,c,size){
    g.beginPath();points.map(project).forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));
    g.strokeStyle=c;g.lineWidth=size;g.lineJoin='round';g.lineCap='round';g.stroke();
  }
  function block(g,x,y,z,dx,dy,dz,c){
    const p=[[x-dx,y,z-dz],[x+dx,y,z-dz],[x+dx,y,z+dz],[x-dx,y,z+dz]],q=p.map(([a,b,c])=>[a,b+dy,c]);
    poly(g,[p[1],p[2],q[2],q[1]],c[2]);poly(g,[p[0],p[1],q[1],q[0]],c[1]);poly(g,q,c[0]);
  }
  function glow(g,p,r,c){
    const [x,y]=project(p),z=g.createRadialGradient(x,y,0,x,y,r);
    z.addColorStop(0,c);z.addColorStop(1,'transparent');g.fillStyle=z;g.fillRect(x-r,y-r,r*2,r*2);
  }
  function room(g){
    const grad=g.createLinearGradient(0,0,0,h);
    grad.addColorStop(0,'#152c2a');grad.addColorStop(.49,'#33514c');grad.addColorStop(1,'#213c32');g.fillStyle=grad;g.fillRect(0,0,w,h);
    poly(g,[[-16,0,-9],[16,0,-9],[16,0,10],[-16,0,10]],'#29453b');
    for(let x=-14;x<=14;x+=.66)line(g,[[x,0,-8],[x,0,8]],'#71918a49',.75);
    for(let z=-8;z<=8;z+=.66)line(g,[[-14,0,z],[14,0,z]],'#71918a49',.75);
    poly(g,[[-8,.01,-4.45],[8,.01,-4.45],[8,.01,5],[-8,.01,5]],'#334a3f');
    for(let i=0;i<86;i++){
      const x=rnd(i+4)*16-8,z=rnd(i+84)*9-4.5;
      poly(g,[[x,.021,z],[x+.27,.021,z],[x+.27,.021,z+.23],[x,.021,z+.23]],i%4===0?'#738b7052':'#253c3361');
    }
    for(const x of [-7.5,-5,5,7.5]){
      block(g,x,0,4.1,.18,4.7,.22,['#748d76','#456254','#314941']);
      line(g,[[x,.2,3.86],[x,4.56,3.86]],'#d8b17a99',1.2);
    }
    line(g,[[-7.5,4.62,3.96],[-5,5.45,3.96],[0,6.13,3.96],[5,5.45,3.96],[7.5,4.62,3.96]],'#dbb480',2.2);
    for(const x of [-6.6,0,6.6]){
      const s=[x,4.7,3.2];
      glow(g,s,Math.max(12,w*.125),'#ffe8aa56');
      line(g,[[x,5.4,3.2],s],'#a5aa73',1.45);
      block(g,x,4.48,3.2,.2,.21,.25,['#d0bc83','#9a9368','#66674d']);
    }
    block(g,0,.027,.8,5.45,.24,2.22,['#758275','#41584d','#35483e']);
    for(const x of cols){
      block(g,x,.28,.95,1.03,.35,1.88,['#637d70','#40584e','#4f6358']);
      block(g,x,.63,2.79,1.02,3.18,.12,['#92a797','#3b544c','#526e61']);
      for(let i=0;i<4;i++){
        const z=1.01+(i-1.5)*.81;
        block(g,x,.63,z,.62,2.42,.05,['#70897b','#476559','#324d42']);
        for(let a=1;a<13;a++)line(g,[[x-.43,.7+a*.172,z-.054],[x+.43,.7+a*.172,z-.054]],'#b4c3aa69',.76);
      }
      line(g,[[x-.95,.64,-.84],[x+.95,.64,-.84]],'#edc48e',1.8);
    }
  }
  function draw(){
    if(!w||!h)return;
    ctx.setTransform(dpr,0,0,dpr,0,0);if(g)ctx.drawImage(staticCanvas,0,0,w,h);else room(ctx);
    hits=[];
    for(const i of [3,2,1,0]){
      const a=data.draft?.[0]?.[i],b=data.draft?.[1]?.[i],l=bar(i,0,a),r=bar(i,1,b),c=colors[i];
      const has=a!=null&&b!=null,checked=data.correct?.leadIndex===i?data.correct.lead:data.correct?.sevenIndex===i?data.correct.seventhDown:null;
      const tint=checked==null?c:checked?'#9ee1b7':'#ffa498';
      const path=[l,[-1.33,l[1]+.04,l[2]],[1.33,r[1]+.04,r[2]],r];
      line(ctx,path,has?'#162d2b':'#344e43',has?4.7:2.1);line(ctx,path,has?tint:c+'4c',has?2.4:1.08);
      for(const [j,p] of [l,r].entries()){
        const active=data.active?.[0]===j&&data.active?.[1]===i,placed=(j?b:a)!=null;
        if(active)glow(ctx,p,Math.max(13,w*.067),c+'90');
        block(ctx,p[0],p[1]-.12,p[2],.28,.22,.25,[placed?tint:'#a3af96',placed?'#697d64':'#576f62','#385c4c']);
        const [x,y]=project(p);hits.push({j,i,x,y});
        if(placed){
          const text=data.labels?.[j]?.[i]??'';
          ctx.font='700 '+Math.max(8,Math.min(13,w*.02))+'px ui-monospace,monospace';ctx.textAlign='center';ctx.textBaseline='middle';
          const width=ctx.measureText(text).width+8;
          ctx.fillStyle='#1c362d';ctx.fillRect(x-width/2,y-14,width,14);
          ctx.fillStyle='#fce8cb';ctx.fillText(text,x,y-7);
        }
      }
    }
    for(const [i,x] of cols.entries()){
      const p=project([x,.63,-1.26]);
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='600 '+Math.max(10,Math.min(15,w*.026))+'px system-ui,sans-serif';
      ctx.fillStyle='#ffe4ad';ctx.fillText(i?'02 · 解决和弦':'01 · 副属七',...p);
    }
  }
  function resize(){
    const rect=canvas.getBoundingClientRect();w=rect.width;h=rect.height;if(!w||!h)return;
    dpr=Math.max(1,Math.min(2,devicePixelRatio||1));canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    staticCanvas.width=canvas.width;staticCanvas.height=canvas.height;
    if(g){g.setTransform(dpr,0,0,dpr,0,0);room(g);}draw();
  }
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(canvas);else window.addEventListener('resize',resize);
  canvas.addEventListener('click',ev=>{
    const rect=canvas.getBoundingClientRect(),x=ev.clientX-rect.left,y=ev.clientY-rect.top;
    const h=hits.map(p=>({...p,d:Math.hypot(x-p.x,y-p.y)})).sort((a,b)=>a.d-b.d)[0];
    if(h&&h.d<Math.max(18,Math.min(29,w*.052)))select(h.j,h.i);
  });
  resize();return {paint(s){data=s;draw();}};
}
