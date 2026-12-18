import {IDS} from './contour-relay-model.js';
const eye=[1.2,7.6,-14.8],dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0),unit=v=>v.map(x=>x/Math.hypot(...v));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const f=unit(eye.map(v=>-v)),r=unit(cross([0,1,0],f)),u=cross(f,r);
const rows=[{z:2.37,y:1.28,c:'#edc599'},{z:.44,y:.91,c:'#9de4d2'},{z:-1.55,y:.58,c:'#d0b9ee'}];
const x=i=>-5.1+2.04*i;
const rand=n=>((Math.sin(n*124.49)*66614.595)%1+1)%1;
export function mountRelay(canvas,fallback,{select,change}){
  let g;
  try{g=canvas.getContext('2d');}catch{/* native controls stay available */}
  if(!g){canvas.hidden=true;fallback.hidden=false;return {paint(){}};}
  const buffer=document.createElement('canvas'),bg=buffer.getContext('2d');
  let w=0,h=0,dp=1,s={},hit=[],drag=null;
  function p(v){
    const t=v.map((n,i)=>n-eye[i]),q=Math.min(w/15,h/8.15)*Math.hypot(...eye)/Math.max(2,dot(t,f));
    return [w*.5+q*dot(t,r),h*.54-q*dot(t,u)];
  }
  function drawShape(ctx,pv,ink,line=0){
    ctx.beginPath();pv.map(p).forEach((v,i)=>i?ctx.lineTo(...v):ctx.moveTo(...v));
    if(line){ctx.strokeStyle=ink;ctx.lineWidth=line;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke();}
    else{ctx.closePath();ctx.fillStyle=ink;ctx.fill();}
  }
  function cube(ctx,x,y,z,a,b,c,colors){
    const lows=[[x-a,y,z-c],[x+a,y,z-c],[x+a,y,z+c],[x-a,y,z+c]],tops=lows.map(([x,y,z])=>[x,y+b,z]);
    drawShape(ctx,[lows[0],lows[1],tops[1],tops[0]],colors[1]);drawShape(ctx,[lows[1],lows[2],tops[2],tops[1]],colors[2]);drawShape(ctx,tops,colors[0]);
  }
  function room(ctx){
    const gr=ctx.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#14222d');gr.addColorStop(.49,'#2b4a53');gr.addColorStop(1,'#233845');ctx.fillStyle=gr;ctx.fillRect(0,0,w,h);
    for(let i=0;i<125;i++){ctx.fillStyle=i%5===0?'#ead5ab49':'#adc5ca2f';ctx.fillRect(w*rand(i+3),h*.49*rand(i+144),.9,1);}
    // Quiet stone surrounds the instrument rather than sharing its brightly lit top.
    const [floorX,floorY]=p([0,-.10,-8]),[backX,backY]=p([0,-.10,7]);
    const stone=ctx.createLinearGradient(floorX,floorY,backX,backY);
    stone.addColorStop(0,'#213744');stone.addColorStop(.46,'#304955');stone.addColorStop(1,'#21353c');
    drawShape(ctx,[[-16,-.1,-10],[16,-.1,-10],[16,-.1,8],[-16,-.1,8]],stone);
    for(let i=-15;i<=15;i+=.77)drawShape(ctx,[[i,-.09,-8],[i,-.09,8]],'#8babaa36',.71);
    for(let z=-8;z<8;z+=.65)drawShape(ctx,[[-14,-.09,z],[14,-.09,z]],'#8babaa36',.71);
    for(const xx of [-5.91,5.91]){
      cube(ctx,xx,0,2.89,.23,4.10,.25,['#b4a590','#4e6165','#3c4b55']);
      cube(ctx,xx,0,-2.40,.17,3.26,.24,['#b4a590','#4e6165','#3c4b55']);
      drawShape(ctx,[[xx,4.03,2.84],[xx,3.22,-2.40]],'#cfac80',1.55);
      drawShape(ctx,[[xx,.16,2.61],[xx,3.84,2.61]],'#d2ba91',1.3);
    }
    const arch=Array.from({length:33},(_,i)=>[-5.91+i*11.82/32,4.18-Math.sin(i/32*Math.PI)*.99,2.89]);
    drawShape(ctx,arch,'#c8aa85',1.32);
    // Cache one contact plane for each housing; marks, hit positions and moving
    // lines intentionally continue to use their existing geometry.
    for(const {z} of rows){
      drawShape(ctx,[[-5.85,.012,z-.79],[5.88,.012,z-.79],[5.66,.012,z+.79],[-5.70,.012,z+.79]],'#14242db1');
    }
    const decks=[['#50616a','#2e424e','#213540','#1e2f3b'],
      ['#47636a','#2a444c','#203943','#1d303a'],['#525b72','#363f58','#27354b','#1f2d3d']];
    for(const [i,{y,z,c}] of rows.entries()){
      const [lit,recess,nose,side]=decks[i],a=p([-1.0,y*.57,z-.7]),b=p([1.7,y*.57,z+.62]);
      const enamel=ctx.createLinearGradient(...a,...b);
      enamel.addColorStop(0,recess);enamel.addColorStop(.58,lit);enamel.addColorStop(1,recess);
      cube(ctx,0,.05,z,5.63,y*.57,.68,[enamel,nose,side]);
      drawShape(ctx,[[-5.57,y*.39,z-.682],[5.57,y*.39,z-.682]],'#0d222b95',1);
      cube(ctx,-5.24,y*.58,z,.22,.51,.25,['#8ca39e','#515f66','#3c515d']);
      cube(ctx,5.24,y*.58,z,.22,.51,.25,['#8ca39e','#515f66','#3c515d']);
      drawShape(ctx,[[-5.36,y*.57,z-.68],[5.36,y*.57,z-.68]],c+'a8',.92);
      for(let j=0;j<6;j++)drawShape(ctx,[[x(j),y*.58,z-.39],[x(j),y*.58,z+.39]],'#a3c2c238',.73);
      for(let j=0;j<5;j++){
        const xx=x(j)+1.02;
        cube(ctx,xx,y*.57,z-.56,.58,.096,.24,['#304751','#233844','#1e3040']);
        drawShape(ctx,[[xx-.52,y*.57+.098,z-.80],[xx+.52,y*.57+.098,z-.80]],'#a4bdbe89',.82);
      }
    }
  }
  function label(t,pos,c){
    g.textAlign='center';g.textBaseline='middle';g.font='700 '+Math.max(8,Math.min(14,w*.025))+'px ui-monospace,monospace';g.fillStyle=c;g.fillText(t,...p(pos));
  }
  function draw(){
    if(!w||!h)return;
    g.setTransform(dp,0,0,dp,0,0);if(bg)g.drawImage(buffer,0,0,w,h);else room(g);hit=[];
    for(const [i,id] of IDS.entries()){
      const {y,z,c}=rows[i],user=s.marks?.[id]??[],heights=[y];
      for(let j=0;j<5;j++)heights.push(heights[j]+(user[j]??0)*.27);
      for(let j=0;j<5;j++){
        const xx=x(j)+1.02,active=s.id===id&&s.edge===j,yd=y*.57+.108,zd=z-.56;
        const [sx,sy]=p([xx,yd+.015,zd]);hit.push({id,edge:j,x:sx,y:sy});
        if(active){
          const rr=Math.max(13,w*.067),glow=g.createRadialGradient(sx,sy,0,sx,sy,rr);glow.addColorStop(0,c+'af');glow.addColorStop(1,'transparent');
          g.fillStyle=glow;g.fillRect(sx-rr,sy-rr,rr*2,rr*2);
          cube(g,xx,yd-.018,zd,.54,.018,.211,[c,'#4e7080','#4e7080']);
        }
        label(user[j]===undefined||user[j]===null?String(j+1):user[j]>0?'↑':user[j]===0?'=':'↓',[xx,yd+.024,zd],active?'#233946':'#edf1e4');
        const ps=[[x(j),heights[j],z],[xx,((heights[j]+heights[j+1])*.5)-.10,z],[x(j+1),heights[j+1],z]];
        drawShape(g,ps,user[j]==null?'#a4b9b279':'#183543',user[j]==null?1:4.0);
        if(user[j]!=null)drawShape(g,ps,c,2.1);
      }
      for(let j=0;j<6;j++){
        const [a,b]=p([x(j),heights[j],z]);g.fillStyle=c;g.beginPath();g.arc(a,b,Math.max(2,w*.007),0,Math.PI*2);g.fill();
      }
      label(id,[-5.51,y*.62,z+.27],c);
    }
  }
  function resize(){const t=canvas.getBoundingClientRect();w=t.width;h=t.height;if(!w||!h)return;
    dp=Math.min(2,Math.max(1,devicePixelRatio||1));canvas.width=Math.round(w*dp);canvas.height=Math.round(h*dp);buffer.width=canvas.width;buffer.height=canvas.height;
    if(bg){bg.setTransform(dp,0,0,dp,0,0);room(bg);}draw();}
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0||drag)return;
    const r=canvas.getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top;
    const point=hit.map(a=>({...a,d:Math.hypot(a.x-px,a.y-py)})).sort((a,b)=>a.d-b.d)[0];
    if(!point||point.d>Math.max(14,w*.042))return;
    drag={id:e.pointerId,from:e.clientY,pad:point};select(point.id,point.edge);
    try{canvas.setPointerCapture(e.pointerId);}catch{/* actual taps still select */}
  });
  canvas.addEventListener('pointerup',e=>{
    if(drag?.id!==e.pointerId)return;
    const diff=e.clientY-drag.from;drag=null;
    if(Math.abs(diff)>=16)change(diff<0?1:-1);
  });
  for(const t of ['pointercancel','lostpointercapture'])canvas.addEventListener(t,e=>{if(drag?.id===e.pointerId)drag=null;});
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(canvas);else window.addEventListener('resize',resize);
  resize();return {paint(state){s=state;draw();}};
}
