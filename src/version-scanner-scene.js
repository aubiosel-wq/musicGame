const eye=[1.6,7.1,-12.9],dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0),unit=v=>v.map(n=>n/Math.hypot(...v));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const f=unit(eye.map(v=>-v)),r=unit(cross([0,1,0],f)),u=cross(f,r);
const col=i=>-4.57+i*2.22;
export function mountScanner(canvas,fallback,select){
  let ctx;
  try{ctx=canvas.getContext('2d');}catch{/* native controls remain */}
  if(!ctx){canvas.hidden=true;fallback.hidden=false;return {paint(){}};}
  let w=0,h=0,dpr=1,data={},hits=[];
  function project(a){
    const v=a.map((x,i)=>x-eye[i]),s=Math.min(w/14.6,h/8)*Math.hypot(...eye)/Math.max(2,dot(v,f));
    return [w*.5+s*dot(v,r),h*.53-s*dot(v,u)];
  }
  const poly=(ps,color)=>{
    ctx.beginPath();ps.map(project).forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.fillStyle=color;ctx.fill();
  };
  const line=(ps,color,size)=>{
    ctx.beginPath();ps.map(project).forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.strokeStyle=color;ctx.lineWidth=size;ctx.lineCap='round';ctx.stroke();
  };
  function cube(x,y,z,dx,dy,dz,c){
    const a=[[x-dx,y,z-dz],[x+dx,y,z-dz],[x+dx,y,z+dz],[x-dx,y,z+dz]],b=a.map(([p,q,r])=>[p,q+dy,r]);
    poly([a[0],a[1],b[1],b[0]],c[1]);poly([a[1],a[2],b[2],b[1]],c[2]);poly(b,c[0]);
  }
  function text(t,pos,fill,size){
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 '+size+'px system-ui,sans-serif';ctx.fillStyle=fill;ctx.fillText(t,...project(pos));
  }
  function draw(){
    if(!w||!h)return;
    ctx.setTransform(dpr,0,0,dpr,0,0);hits=[];
    const grad=ctx.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#24232f');grad.addColorStop(.51,'#55505b');grad.addColorStop(1,'#3c383e');ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
    poly([[-15,-.08,-9],[15,-.08,-9],[15,-.08,9],[-15,-.08,9]],'#4a493f');
    for(let i=-14;i<14;i+=.67)line([[i,0,-8],[i,0,7]],'#81755c6a',.71);
    for(let i=-7;i<7;i+=.67)line([[-14,0,i],[14,0,i]],'#81755c6a',.71);
    for(const z of [2,-.23])cube(0,.05,z,5.78,.44,1.01,['#877158','#5e4d41','#6f634c']);
    for(const x of [-5.77,5.77]){
      cube(x,.02,2.96,.18,4.13,.32,['#b69c7b','#725e51','#51434e']);
      line([[x,.3,2.63],[x,4.0,2.63]],'#dbbd94',1.42);
    }
    line([[-5.7,4.14,2.95],[-3.32,4.92,2.95],[0,5.10,2.95],[3.32,4.92,2.95],[5.7,4.14,2.95]],'#cba789',1.4);
    if(!data.c)return;
    const c=data.c,size=Math.max(9,Math.min(15,w*.026));
    const firstY=1.77;
    for(const [row,id] of c.sources.entries()){
      const z=[2,-.23][row],rowColor=row?'#bae2d8':'#ead3b4';
      for(const [i,cell] of c.rows[id].entries()){
        const x=col(i);
        cube(x,.5,z,.95,.09,.77,[cell?rowColor:'#69655e','#62594e','#514a45']);
        for(let j=0;j<5;j++)line([[x-.81,.60,z-.44+j*.17],[x+.80,.60,z-.44+j*.17]],'#76685499',.72);
        text(cell?String(cell.bar):'—',[x,.62,z-.58],cell?'#3b352f':'#f0e4d9',size);
        if(cell?.name)text(cell.name,[x,.63,z+.20],'#3a3731',size);
        if(cell?.form){
          for(let k=0;k<5;k++){
            const xp=cell.form==='stack'?x-.27+(k>2?.52:0):x-.55+k*.25, z2=z-.24+k*.14;
            const [xx,yy]=project([xp,.63,z2]);
            ctx.beginPath();ctx.ellipse(xx,yy,Math.max(2,w*.0088),Math.max(1.5,w*.0047),-.25,0,Math.PI*2);
            if(cell.form==='stack'){ctx.strokeStyle='#504434';ctx.stroke();}else{ctx.fillStyle='#514137';ctx.fill();}
          }
        }
      }
      text(row===0?'A':'B',[-5.96,.70,z],rowColor,size);
    }
    for(let i=0;i<c.rows[c.sources[0]].length;i++){
      const x=col(i),z=-1.84,selected=data.slot===i;
      cube(x,.05,z,.65,.20,.35,[selected?'#f5d4a1':'#aa9181','#6a5550','#746159']);
      const [xx,yy]=project([x,.29,z]);hits.push({x:xx,y:yy,i});
      text(String(i+1).padStart(2,'0'),[x,.29,z],'#322c30',size);
    }
    if(Number.isInteger(data.slot)){
      const x=col(data.slot),[xx,yy]=project([x,firstY,1.0]),rad=Math.max(17,w*.11);
      const spot=ctx.createRadialGradient(xx,yy,0,xx,yy,rad);spot.addColorStop(0,'#fff0b460');spot.addColorStop(1,'transparent');ctx.fillStyle=spot;ctx.fillRect(xx-rad,yy-rad,rad*2,rad*2);
      poly([[x,.60,-.94],[x+.85,.60,2.75],[x,firstY,1],[x-.85,.60,2.75]],'#ffd38b25');
      line([[x,.59,-.94],[x,.59,2.75]],data.review?.slot?'#98dfb8':'#ffe0a7',1.6);
    }
  }
  function resize(){
    const a=canvas.getBoundingClientRect();w=a.width;h=a.height;if(!w||!h)return;
    dpr=Math.max(1,Math.min(2,devicePixelRatio||1));canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);draw();
  }
  canvas.addEventListener('click',e=>{
    const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
    const match=hits.map(p=>({...p,d:Math.hypot(p.x-x,p.y-y)})).sort((a,b)=>a.d-b.d)[0];
    if(match&&match.d<Math.max(19,w*.052))select(match.i);
  });
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(canvas);else window.addEventListener('resize',resize);
  resize();return {paint(s){data=s;draw();}};
}
