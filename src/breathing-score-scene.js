import {TOTAL} from './breathing-score-model.js';
const eye=[.8,7.8,-14.6],dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),unit=v=>v.map(n=>n/Math.hypot(...v));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const f=unit(eye.map(x=>-x)),r=unit(cross([0,1,0],f)),u=cross(f,r);
const coord=t=>-5.85+t*.73;
const rand=x=>((Math.sin(x*211.336)*67545.905)%1+1)%1;
export function mountBreathing(canvas,fallback,pick){
  let ctx;
  try{ctx=canvas.getContext('2d');}catch{/* native alternatives */}
  if(!ctx){canvas.hidden=true;fallback.hidden=false;return {paint(){}};}
  const mat=document.createElement('canvas'),bg=mat.getContext('2d');
  let w=0,h=0,dpr=1,state={},options=[];
  const p=a=>{
    const v=a.map((value,i)=>value-eye[i]),k=Math.min(w/15,h/7.6)*Math.hypot(...eye)/Math.max(2,dot(v,f));
    return [w*.5+k*dot(v,r),h*.54-k*dot(v,u)];
  };
  function fill(g,a,c){
    g.beginPath();a.map(p).forEach((q,i)=>i?g.lineTo(...q):g.moveTo(...q));
    g.closePath();g.fillStyle=c;g.fill();
  }
  function line(g,a,c,w){
    g.beginPath();a.map(p).forEach((q,i)=>i?g.lineTo(...q):g.moveTo(...q));
    g.strokeStyle=c;g.lineWidth=w;g.lineJoin='round';g.lineCap='round';g.stroke();
  }
  function block(g,x,y,z,dx,dy,dz,c){
    const b=[[x-dx,y,z-dz],[x+dx,y,z-dz],[x+dx,y,z+dz],[x-dx,y,z+dz]],t=b.map(([x,a,z])=>[x,a+dy,z]);
    fill(g,[b[1],b[2],t[2],t[1]],c[2]);fill(g,[b[0],b[1],t[1],t[0]],c[1]);fill(g,t,c[0]);
  }
  function spot(g,loc,size,c){
    const [x,y]=p(loc),grad=g.createRadialGradient(x,y,0,x,y,size);
    grad.addColorStop(0,c);grad.addColorStop(1,'transparent');g.fillStyle=grad;g.fillRect(x-size,y-size,size*2,size*2);
  }
  function room(g){
    const grad=g.createLinearGradient(0,0,0,h);
    grad.addColorStop(0,'#12232e');grad.addColorStop(.50,'#2d4a53');grad.addColorStop(1,'#1e383d');
    g.fillStyle=grad;g.fillRect(0,0,w,h);
    for(let i=0;i<92;i++){
      g.fillStyle=i%5===0?'#e6d6bb70':'#96c1c446';g.fillRect(w*rand(i+8),h*.48*rand(i+131),1,1);
    }
    fill(g,[[-15,-.08,-9],[15,-.08,-9],[15,-.08,10],[-15,-.08,10]],'#2b4549');
    for(let v=-14;v<=14;v+=.69)line(g,[[v,-.07,-7],[v,-.07,8]],'#62838460',.63);
    for(let v=-7;v<=8;v+=.69)line(g,[[-14,-.07,v],[14,-.07,v]],'#62838460',.63);
    for(const x of [-6.8,6.8]){
      block(g,x,0,3.33,.27,4.36,.51,['#8a9b93','#4c6870','#2b4554']);
      line(g,[[x,.46,2.8],[x,4.14,2.8]],'#d4ab80',1.41);
      spot(g,[x,3.89,2.79],Math.max(13,w*.087),'#e9bc8359');
    }
    block(g,0,0,.4,6.44,.25,2.76,['#587477','#354c52','#3d5356']);
    for(const z of [-.67,1.41]){
      block(g,0,.26,z,6.12,.25,.65,['#3a565e','#2f4b55','#334f5c']);
      for(let row=-1;row<3;row++)line(g,[[-5.95,.512,z+row*.20],[5.91,.512,z+row*.20]],'#708f95a9',.73);
      for(let i=0;i<TOTAL;i++)line(g,[[coord(i),.512,z-.54],[coord(i),.512,z+.57]],i%8===0?'#ddb798':'#6b89927d',i%8===0?1.4:.74);
    }
    for(let i=0;i<TOTAL;i++)block(g,coord(i)+.32,.26,-1.92,.31,.12,.35,[i%8===0?'#d5b492':'#6e9299','#45616c','#536b75']);
    line(g,[[-6.08,.252,-2.31],[6.13,.252,-2.31]],'#c19977',1.02);
  }
  function draw(){
    if(!w||!h)return;
    ctx.setTransform(dpr,0,0,dpr,0,0);if(bg)ctx.drawImage(mat,0,0,w,h);else room(ctx);
    for(const [part,z,c,name] of [[state.original,1.41,'#d3aa85','A'],[state.current,-.67,'#9bdcd0','B']]){
      const label=p([-5.93,.63,z+.70]);ctx.fillStyle=c;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 '+Math.max(10,Math.min(16,w*.035))+'px ui-monospace,monospace';ctx.fillText(name,...label);
      for(const n of part??[]){
        const a=coord(n.at)+.05,b=coord(n.at+n.len)-.06,mid=(a+b)/2,sz=z+(n.midi-66)*.033;
        block(ctx,mid,.52,sz,Math.max(.07,(b-a)/2),.22,.105,[c,'#637c77','#577377']);
        line(ctx,[[a,.75,sz],[b,.75,sz]],c,1.75);
      }
    }
    for(const t of state.bows??[]){
      const x=coord(t)+.047;
      line(ctx,[[x,.54,-.83],[x,.97,-.83]],'#f1ccb0',1.6);
      block(ctx,x,.96,-.83,.11,.09,.1,['#fff2ca','#ad9774','#716f59']);
    }
    if(Number.isInteger(state.wanted)){
      const x=coord(state.wanted);
      line(ctx,[[x,.25,-2.20],[x,.99,1.96]],'#ffb196',1.7);
    }
    options=[];
    for(let i=0;i<TOTAL;i++){
      const x=coord(i)+.32,on=state.chosen===String(i);
      if(on){
        spot(ctx,[x,.41,-1.96],Math.max(13,w*.072),'#bee9e1b0');
        block(ctx,x,.378,-1.92,.31,.033,.35,['#a9e4d7','#648e89','#5b7c78']);
      }
      const [xx,yy]=p([x,.413,-1.93]);options.push({x:xx,y:yy,i});
      ctx.fillStyle=on?'#1f3c3e':'#e3e6da';ctx.font='700 '+Math.max(8,Math.min(12,w*.024))+'px ui-monospace,monospace';
      ctx.fillText(i%2===0?String(i/2%4+1):'·',xx,yy);
    }
  }
  function resize(){
    const rect=canvas.getBoundingClientRect();w=rect.width;h=rect.height;if(!w||!h)return;
    dpr=Math.max(1,Math.min(2,devicePixelRatio||1));canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    mat.width=canvas.width;mat.height=canvas.height;
    if(bg){bg.setTransform(dpr,0,0,dpr,0,0);room(bg);}draw();
  }
  canvas.addEventListener('click',e=>{
    const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
    const s=options.map(o=>({...o,d:Math.hypot(o.x-x,o.y-y)})).sort((a,b)=>a.d-b.d)[0];
    if(s&&s.d<Math.max(11,w*.034))pick(s.i);
  });
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(canvas);else window.addEventListener('resize',resize);
  resize();return {paint(s){state=s;draw();}};
}
