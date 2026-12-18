const EYE=[2.5,7.9,-13.7];
const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0),unit=v=>v.map(x=>x/Math.hypot(...v));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const front=unit(EYE.map(x=>-x)), right=unit(cross([0,1,0],front)),up=cross(front,right);
const COUNT=15, X0=-5.95, SPAN=.85;
const keyX=i=>X0+i*SPAN;
const ACTIVE={0:'left',7:60,8:62,9:64,10:65,11:67};
const BLACK=new Set([0,1,3,4,5,7,8,10,11,12]);
const random=n=>((Math.sin(n*293.123)*65673.77)%1+1)%1;
export function mountTwoHands(canvas,fallback,touch){
  let ctx;
  try{ctx=canvas?.getContext('2d');}catch{/* fallback */}
  if(!ctx){canvas.hidden=true;fallback.hidden=false;return {paint(){}};}
  const buffer=document.createElement('canvas'),base=buffer.getContext('2d');
  let w=0,h=0,dpr=1,hit=[],state={};
  const project=v=>{
    const p=v.map((a,i)=>a-EYE[i]),f=Math.min(w/15.5,h/8.65)*Math.hypot(...EYE)/Math.max(2,dot(p,front));
    return [w*.5+f*dot(p,right),h*.525-f*dot(p,up)];
  };
  function stroke(g,ps,c,width){
    g.beginPath();ps.map(project).forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));
    g.strokeStyle=c;g.lineWidth=width;g.lineCap='round';g.lineJoin='round';g.stroke();
  }
  function fill(g,ps,c){
    g.beginPath();ps.map(project).forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));
    g.closePath();g.fillStyle=c;g.fill();
  }
  function block(g,x,y,z,dx,dy,dz,cs){
    const p=[[x-dx,y,z-dz],[x+dx,y,z-dz],[x+dx,y,z+dz],[x-dx,y,z+dz]],q=p.map(([a,b,c])=>[a,b+dy,c]);
    fill(g,[p[1],p[2],q[2],q[1]],cs[2]);fill(g,[p[0],p[1],q[1],q[0]],cs[1]);fill(g,q,cs[0]);
  }
  function glow(g,p,c,r){
    const [x,y]=project(p),glo=g.createRadialGradient(x,y,0,x,y,r);
    glo.addColorStop(0,c);glo.addColorStop(1,'transparent');g.fillStyle=glo;g.fillRect(x-r,y-r,r*2,r*2);
  }
  function lab(g){
    const grad=g.createLinearGradient(0,0,0,h);
    grad.addColorStop(0,'#0b172a');grad.addColorStop(.49,'#173b52');grad.addColorStop(1,'#122839');
    g.fillStyle=grad;g.fillRect(0,0,w,h);
    for(let i=0;i<69;i++){g.fillStyle='#a5d5e1'+(i%2?'38':'63');g.fillRect(w*random(i+12),h*random(i+115)*.50,1,1);}
    fill(g,[[-17,-.07,-11],[17,-.07,-11],[17,-.07,7],[-17,-.07,7]],'#17374a');
    for(let x=-14;x<14;x+=.65)stroke(g,[[x,0,-9],[x,0,6]],'#36597180',.7);
    for(let z=-9;z<6;z+=.65)stroke(g,[[-14,0,z],[14,0,z]],'#36597180',.7);
    const frame=[[-6.8,.03,-2.52],[6.8,.03,-2.52],[6.8,.03,3.4],[-6.8,.03,3.4]];
    fill(g,frame,'#4c4a4a');stroke(g,[...frame,frame[0]],'#bd906c',1.1);
    for(const x of [-6.38,6.38]){
      block(g,x,.079,1.9,.24,3.78,.31,['#7594a5','#293d56','#142b41']);
      stroke(g,[[x,2.13,1.57],[x,3.83,1.57]],'#96dfed',2.5);
      glow(g,[x,3.6,1.57],'#9bd8f57c',Math.max(10,w*.065));
    }
    block(g,0,.12,-.21,6.27,.45,1.8,['#768ca3','#25374f','#304c67']);
    block(g,0,.50,1.02,6.26,.27,.58,['#375573','#1a2c46','#233d56']);
    stroke(g,[[-6.17,.805,1.31],[6.16,.805,1.31]],'#aeccdd',1.7);
    for(let i=0;i<12;i++)stroke(g,[[keyX(i)-.08,.805,1.2],[keyX(i)+.08,.805,1.2]],i%4===0?'#eec098':'#99b8cd',1.2);
    for(let z=1.9;z<=2.3;z+=.4)stroke(g,[[-5.9,1.5,z],[-5.9,3.65,z]],'#59798d',2);
    block(g,0,3.65,2.32,6,.09,.14,['#a3c2cf','#5d8498','#4d687c']);
    for(let i=0;i<15;i++){
      const x=keyX(i),y=.58;
      block(g,x,y,-.5,.41,.14,1.16,['#c5cfce','#8fa1ab','#667b8e']);
      if(BLACK.has(i))block(g,x+.43,y+.14,-.02,.21,.18,.69,['#35435c','#15253a','#1c324c']);
    }
  }
  function draw(){
    if(!w||!h)return;
    ctx.setTransform(dpr,0,0,dpr,0,0);if(base)ctx.drawImage(buffer,0,0,w,h);else lab(ctx);
    for(const [hand,yy] of [['right',3.15],['left',2.0]]){
      fill(ctx,[[-5.84,yy-.48,2.25],[5.84,yy-.48,2.25],[5.84,yy+.43,2.25],[-5.84,yy+.43,2.25]],'#11273ddb');
      for(let y=yy-.33;y<=yy+.36;y+=.16)stroke(ctx,[[-5.8,y,2.24],[5.8,y,2.24]],'#91b5c16e',.8);
      for(const n of state.plan?.[hand]??[]){
        const x=-5.67+n.at*1.42,y=yy+(hand==='left'?.01:(n.midi-63)*.067);
        const c=hand==='left'?'#f5bb97':'#9bdcfa',on=state.guide?.[hand]?.includes(n.index);
        if(on)glow(ctx,[x,y,2.2],c+'ab',Math.max(9,w*.056));
        const [sx,sy]=project([x,y,2.23]);
        ctx.fillStyle=on?'#fff6d9':c;ctx.beginPath();ctx.ellipse(sx,sy,Math.max(3,w*.010),Math.max(2,w*.005),-.22,0,Math.PI*2);ctx.fill();
        stroke(ctx,[[x+.12,y,2.22],[x+.12,y+.22,2.22]],c,1);
      }
    }
    hit=[];
    for(const [i0,v] of Object.entries(ACTIVE)){
      const i=v==='left'?state.pedalIndex??0:Number(i0),x=keyX(i),down=state.pressed?.has(v),color=v==='left'?'#f5bc96':'#a8dbea';
      if(down)glow(ctx,[x,.74,-1.11],color+'b0',Math.max(12,w*.058));
      block(ctx,x,.722,-1.08,.348,.022,.45,[down?'#fff0cb':color,'#7e9dad','#648fa5']);
      const [xx,yy]=project([x,.757,-1.10]);ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 '+Math.max(9,Math.min(13,w*.024))+'px ui-monospace,monospace';
      ctx.fillStyle='#243047';ctx.fillText(v==='left'?'F':['H','J','K','L',';'][i-7],xx,yy);
      hit.push({v,x:xx,y:yy});
    }
  }
  function resize(){
    const rect=canvas.getBoundingClientRect();w=rect.width;h=rect.height;if(!w||!h)return;
    dpr=Math.max(1,Math.min(2,devicePixelRatio||1));canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    buffer.width=canvas.width;buffer.height=canvas.height;
    if(base){base.setTransform(dpr,0,0,dpr,0,0);lab(base);}draw();
  }
  canvas.addEventListener('pointerdown',event=>{
    if(event.button!==0)return;
    const rect=canvas.getBoundingClientRect(),px=event.clientX-rect.left,py=event.clientY-rect.top;
    const p=hit.map(k=>({...k,d:Math.hypot(k.x-px,k.y-py)})).sort((a,b)=>a.d-b.d)[0];
    if(p&&p.d<Math.max(14,Math.min(26,w*.047)))touch(event,p.v,canvas);
  });
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(canvas);
  else window.addEventListener('resize',resize);
  resize();return {paint(s){state=s;draw();}};
}
