import {IDS,PARTS,meter,slots} from './entrance-gallery-model.js';
const eye=[1.5,8.35,-14.7],dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0),unit=a=>a.map(x=>x/Math.hypot(...a));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const f=unit(eye.map(v=>-v)),r=unit(cross([0,1,0],f)),u=cross(f,r);
const lane=[{z:2.05,y:1.18},{z:.10,y:.66},{z:-1.85,y:.15}];
const toX=(i,total)=>-5.67+11.25*i/total;
const seed=x=>((Math.sin(227.13*x)*65137.19)%1+1)%1;
export function mountEntrance(canvas,fallback,pick){
  let ctx;
  try{ctx=canvas.getContext('2d');}catch{/* the native fields are always present */}
  if(!ctx){canvas.hidden=true;fallback.hidden=false;return {paint(){}};}
  const background=document.createElement('canvas'),bg=background.getContext('2d');
  let w=0,h=0,dpr=1,data={},hit=[];
  function project(v){
    const p=v.map((a,i)=>a-eye[i]),m=Math.min(w/15.3,h/8.2)*Math.hypot(...eye)/Math.max(2,dot(p,f));
    return [w*.5+m*dot(p,r),h*.54-m*dot(p,u)];
  }
  function fill(g,points,color){
    g.beginPath();points.map(project).forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.closePath();
    g.fillStyle=color;g.fill();
  }
  function line(g,points,color,size){
    g.beginPath();points.map(project).forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));
    g.strokeStyle=color;g.lineWidth=size;g.lineCap='round';g.lineJoin='round';g.stroke();
  }
  function cube(g,x,y,z,dx,dy,dz,c){
    const p=[[x-dx,y,z-dz],[x+dx,y,z-dz],[x+dx,y,z+dz],[x-dx,y,z+dz]];
    const q=p.map(([a,b,c])=>[a,b+dy,c]);
    fill(g,[p[1],p[2],q[2],q[1]],c[2]);fill(g,[p[0],p[1],q[1],q[0]],c[1]);fill(g,q,c[0]);
  }
  function halo(g,pos,size,color){
    const [x,y]=project(pos),glo=g.createRadialGradient(x,y,0,x,y,size);glo.addColorStop(0,color);glo.addColorStop(1,'transparent');
    g.fillStyle=glo;g.fillRect(x-size,y-size,size*2,size*2);
  }
  function room(g){
    const sky=g.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,'#151a32');sky.addColorStop(.45,'#354a66');sky.addColorStop(1,'#253a58');
    g.fillStyle=sky;g.fillRect(0,0,w,h);
    for(let i=0;i<92;i++){
      g.fillStyle=i%5===0?'#dbbca883':'#aabded50';g.fillRect(w*seed(i+3),h*.54*seed(i+99),1,1);
    }
    fill(g,[[-15,-.09,-8],[15,-.09,-8],[15,-.09,8],[-15,-.09,8]],'#2b4161');
    for(let i=-14;i<14;i+=.76)line(g,[[i,-.08,-8],[i,-.08,7]],'#6686a457',.68);
    for(let z=-8;z<7;z+=.65)line(g,[[-14,-.08,z],[14,-.08,z]],'#6686a457',.68);
    for(const x of [-6.65,-4.32,4.32,6.65]){
      cube(g,x,0,3.52,.20,4.38,.32,['#8293aa','#4e607b','#374b69']);
      line(g,[[x,.22,3.195],[x,4.25,3.195]],'#dbbe9f',1.33);
      halo(g,[x,3.73,3.17],Math.max(13,w*.067),'#f8cc9b58');
    }
    line(g,[[-6.65,4.42,3.50],[-4.32,5.13,3.50],[0,5.47,3.50],[4.32,5.13,3.50],[6.65,4.42,3.50]],'#dab294',1.4);
    for(const {z,y} of lane){
      cube(g,0,-.06,z,6.22,y+.19,.79,['#597990','#3d5473','#465f80']);
      cube(g,0,y+.12,z,6.03,.13,.70,['#395a73','#2c4262','#3f5f7d']);
      line(g,[[-6.01,y+.255,z-.70],[6.01,y+.255,z-.70]],'#b4bbd1',.9);
      for(let s=-2;s<=2;s++)line(g,[[-5.67,y+.262,z+s*.175],[5.57,y+.262,z+s*.175]],'#7898b3aa',.73);
    }
  }
  function draw(){
    if(!w||!h)return;
    ctx.setTransform(dpr,0,0,dpr,0,0);if(bg)ctx.drawImage(background,0,0,w,h);else room(ctx);
    hit=[];
    if(!data.c)return;
    const c=data.c,total=slots(c),m=meter(c);
    for(const [part,i] of IDS.map((p,i)=>[p,i])){
      const {z,y}=lane[i],col=PARTS[part].color;
      for(let j=0;j<total;j++){
        const x=toX(j,total),partPick=data.mark?.part===part&&data.mark.tick===j,proof=data.review?.part===part&&data.review.tick===j;
        if(partPick||proof){
          const glow=proof?'#afe6b6':'#e9c5f5';
          halo(ctx,[x,y+.31,z-.56],Math.max(9,w*.063),glow+'a1');
          cube(ctx,x,y+.255,z-.56,.23,.058,.13,[glow,'#687b99','#5e7294']);
        }
        line(ctx,[[x,y+.262,z-.54],[x,y+.262,z+.54]],j%m.sub===0?'#b1bed2a4':'#66829d77',j%m.bar===0?1.22:.67);
        const [a,b]=project([x,y+.271,z-.56]);hit.push({x:a,y:b,part,tick:j});
        ctx.font='650 '+Math.max(7,Math.min(10,w*.024))+'px ui-monospace,monospace';ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.fillStyle=partPick?'#25385a':'#e3d9eb';ctx.fillText(j%m.sub===0?String(Math.floor(j%m.bar/m.sub)+1):'·',a,b);
      }
      for(const n of c.parts[part]){
        const a=toX(n.at,total),b=toX(n.at+n.dur,total),zz=z+(n.midi-(part==='cello'?52:65))*.024;
        cube(ctx,(a+b)*.5,y+.27,zz,Math.max(.054,(b-a)*.5-.045),.15,.095,[n.tie?col+'b4':col,'#566f83','#677791']);
        if(n.tie){
          line(ctx,[[a-.24,y+.405,zz],[a,y+.49,zz],[a+.23,y+.405,zz]],'#fbe8cb',1.45);
        }else{
          const [a2,b2]=project([a,y+.447,zz]);ctx.beginPath();ctx.arc(a2,b2,Math.max(2,w*.0066),0,Math.PI*2);ctx.fillStyle='#fff1de';ctx.fill();
        }
      }
      const label=project([-5.99,y+.355,z+.34]);ctx.font='750 '+Math.max(9,Math.min(14,w*.026))+'px system-ui,sans-serif';
      ctx.fillStyle=col;ctx.fillText(PARTS[part].short,...label);
      const x=toX(c.cursor,total);
      line(ctx,[[x,y+.272,z-.68],[x,y+.272,z+.68]],'#ffd18b',1.6);
    }
    const x=toX(c.cursor,total);
    line(ctx,[[x,1.45,2.84],[x,.432,-2.61]],'#ffd18baa',1.2);
  }
  function resize(){
    const rect=canvas.getBoundingClientRect();w=rect.width;h=rect.height;if(!w||!h)return;
    dpr=Math.max(1,Math.min(2,devicePixelRatio||1));canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    background.width=canvas.width;background.height=canvas.height;
    if(bg){bg.setTransform(dpr,0,0,dpr,0,0);room(bg);}draw();
  }
  canvas.addEventListener('click',event=>{
    const rect=canvas.getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top;
    const n=hit.map(h=>({...h,d:Math.hypot(x-h.x,y-h.y)})).sort((a,b)=>a.d-b.d)[0];
    if(n&&n.d<Math.max(11,w*.034))pick(n.part,n.tick);
  });
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(canvas);else window.addEventListener('resize',resize);
  resize();return {paint(s){data=s;draw();}};
}
