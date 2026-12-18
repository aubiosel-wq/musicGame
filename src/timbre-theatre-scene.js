import {SOURCES} from './timbre-theatre-model.js';
const VIEW=[.4,7.7,-15.8],dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),unit=v=>v.map(x=>x/Math.hypot(...v));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const front=unit(VIEW.map(x=>-x)),right=unit(cross([0,1,0],front)),up=cross(front,right);
const SEATS=[[-3.6,0,.3],[0,0,1.9],[3.6,0,.3]];
const PADS=[-3.3,-1.1,1.1,3.3].map(x=>[x,0,-2.74]);
const rand=n=>((Math.sin(n*113.11)*65432.77)%1+1)%1;

export function mountTheatre(canvas,fallback,{selectPhrase,inspectSeat}){
  let ctx;
  try{ctx=canvas?.getContext('2d');}catch{/* native controls remain */}
  if(!ctx){canvas.hidden=true;fallback.hidden=false;return {paint(){}};}
  const backdrop=document.createElement('canvas'),bg=backdrop.getContext('2d');
  let w=0,h=0,dpr=1,hit=[],state={};const projection=p=>{
    const v=p.map((x,i)=>x-VIEW[i]);
    const s=Math.min(w/15.7,h/8.6)*Math.hypot(...VIEW)/Math.max(2,dot(v,front));
    return [w*.5+s*dot(v,right),h*.525-s*dot(v,up)];
  };
  function shape(g,points,{fill,stroke,size=1}){
    const points2=points.map(projection);
    g.beginPath();points2.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));
    if(fill){g.closePath();g.fillStyle=fill;g.fill();}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=size;g.lineCap='round';g.lineJoin='round';g.stroke();}
  }
  function cube(g,x,y,z,dx,dy,dz,shade){
    const top=[[x-dx,y+dy,z-dz],[x+dx,y+dy,z-dz],[x+dx,y+dy,z+dz],[x-dx,y+dy,z+dz]];
    const floor=top.map(([a,,c])=>[a,y,c]);
    shape(g,[floor[1],floor[2],top[2],top[1]],{fill:shade[2]});
    shape(g,[floor[0],floor[1],top[1],top[0]],{fill:shade[1]});
    shape(g,top,{fill:shade[0]});
  }
  function halo(g,p,r,color){
    const [x,y]=projection(p),gr=g.createRadialGradient(x,y,0,x,y,r);
    gr.addColorStop(0,color);gr.addColorStop(1,'transparent');g.fillStyle=gr;g.fillRect(x-r,y-r,r*2,r*2);
  }
  function room(g){
    const grad=g.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#221321');grad.addColorStop(.51,'#392840');grad.addColorStop(1,'#180f1c');g.fillStyle=grad;g.fillRect(0,0,w,h);
    shape(g,[[-12,0,-7.5],[12,0,-7.5],[12,0,5.25],[-12,0,5.25]],{fill:'#221927'});
    shape(g,[[-7.3,0,4],[7.3,0,4],[7.3,8,4],[-7.3,8,4]],{fill:'#492538'});
    for(let i=0;i<29;i++){
      const x=-7.15+i*.51,point=rand(i+3),col=point>.50?'#613449':'#552b3f';
      shape(g,[[x,0,3.95],[x+.38,0,3.95],[x+.48,8,3.95],[x-.02,8,3.95]],{fill:col});
      shape(g,[[x,0,3.935],[x-.02,8,3.935]],{stroke:'#2f2330',size:1.5});
    }
    shape(g,[[-7.45,4.2,3.6],[-4.1,5,3.6],[0,5.3,3.6],[4.1,5,3.6],[7.45,4.2,3.6]],{stroke:'#cc9565',size:2});
    shape(g,[[-7.45,4.38,3.58],[-4.1,5.18,3.58],[0,5.48,3.58],[4.1,5.18,3.58],[7.45,4.38,3.58]],{stroke:'#8d5363',size:2});
    for(const sign of [-1,1]){
      const x=sign*7.05;
      cube(g,x,0,1.73,.33,6.2,1.72,['#885f60','#3f3046','#271c32']);
      cube(g,x,0,.0,.51,.32,.35,['#ad7967','#5d434b','#483141']);
      cube(g,x,5.63,.0,.52,.25,.36,['#b28064','#634257','#573349']);
      shape(g,[[x,0,-.035],[x,5.64,-.035]],{stroke:'#d19a72',size:2});
      for(let i=0;i<5;i++){
        const y=.58+i*.89;
        shape(g,[[x-.19,y,-.044],[x,y+.23,-.044],[x+.19,y,-.044],[x,y-.23,-.044]],{fill:'#714a57',stroke:'#986474'});
      }
      halo(g,[x,3.426,-.085],Math.max(15,w*.094),'#f7bb7170');
      const [sx,sy]=projection([x,3.426,-.13]);g.fillStyle='#ffc280';g.fillRect(sx-1.7,sy-9,3.4,18);
    }
    cube(g,0,.01,0,6.04,.18,3.33,['#71504e','#4c2c3c','#39293b']);
    for(let i=0;i<34;i++){
      const x=-5.8+i*.347;
      const z=rand(i+83)*2.4;
      shape(g,[[x,.193,-3.24],[x,.193,3.23]],{stroke:'#39263a',size:.8});
      shape(g,[[x+.017,.196,-2.5+z],[x+.017,.196,-1.7+z]],{stroke:'#ca8f7555',size:1.2});
    }
    for(let i=0;i<27;i++){
      const x=-5.8+i*.447;
      const [sx,sy]=projection([x,.1,-3.36]);
      g.fillStyle='#fbb376b0';g.fillRect(sx-1,sy-1,2,2);
      if(i%3===0)halo(g,[x,.1,-3.36],Math.max(5,w*.018),'#f9b16360');
    }
    for(const [x,,z] of [...SEATS].reverse()){
      cube(g,x,.2,z,.8,.19,.67,['#423246','#2d2335','#33253a']);
      cube(g,x,.39,z,.62,.29,.56,['#624b5d','#503648','#3a2d43']);
      shape(g,[[x-.59,.42,z-.572],[x+.59,.42,z-.572]],{stroke:'#c4896b',size:1});
    }
  }
  function symbol(g,x,y,z,source,size){
    const c=source?.color??'#866d96';
    if(source?.shape==='菱形')shape(g,[[x-size,y,z],[x,y+size*1.45,z],[x+size,y,z],[x,y-size*1.45,z]],{stroke:c,size:2});
    else if(source?.shape==='三角形')shape(g,[[x-size,y-.36,z],[x,y+size*1.47,z],[x+size,y-.36,z],[x-size,y-.36,z]],{stroke:c,size:2});
    else{
      const coords=Array.from({length:25},(_,i)=>[x+Math.cos(i*Math.PI/12)*size,y+Math.sin(i*Math.PI/12)*size,z]);
      shape(g,coords,{stroke:c,size:2});
    }
  }
  function draw(){
    if(!w||!h)return;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    if(bg)ctx.drawImage(backdrop,0,0,w,h);else room(ctx);
    hit=[];
    for(const i of [1,0,2]){
      const [x,,z]=SEATS[i],id=state.seats?.[i],source=SOURCES[id],lit=id&&state.lit?.has(id);
      if(lit){
        shape(ctx,[[x,.64,z-.35],[x-.44,5.02,z+.9],[x+.58,5.02,z+.9]],{fill:source.color+'13'});
        halo(ctx,[x,1.08,z],Math.max(13,w*.105),source.color+'ba');
      }
      cube(ctx,x,.68,z,.44,1.14,.4,[lit?source.color:'#80738d',lit?'#574559':'#48374e','#3a3048']);
      if(id==='pluck'){
        for(let k=0;k<5;k++)shape(ctx,[[x-.23+k*.114,.91,z-.425],[x-.26+k*.09,1.64,z-.425]],{stroke:source.color,size:1.2});
      }else if(id==='reed'){
        for(let k=0;k<4;k++)cube(ctx,x-.24+k*.16,1.79,z,.04,.27+k*.11,.10,['#84b2aa','#39776e','#2e4b47']);
      }else if(id==='bell'){
        shape(ctx,[[x-.37,1.49,z-.42],[x-.25,1.8,z-.42],[x+.25,1.8,z-.42],[x+.37,1.49,z-.42],[x-.37,1.49,z-.42]],{fill:'#9e86b7',stroke:source.color,size:1.8});
      }
      symbol(ctx,x,1.22,z-.49,source,.21);
      const p=projection([x,1.18,z-.48]);hit.push({kind:'seat',i,p,r:Math.max(18,Math.min(35,w*.075))});
      const [xx,yy]=projection([x,.67,z-.61]);
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fae4cc';ctx.font='650 '+Math.max(9,Math.min(13,w*.026))+'px system-ui,sans-serif';
      ctx.fillText(id?source.name:String(i+1)+' 席',xx,yy+1);
    }
    const links=PADS.map(([x,,z])=>[x,.27,z]); shape(ctx,links,{stroke:'#b9947d',size:1.6});
    for(const [i,[x,,z]] of PADS.entries()){
      const src=SOURCES[state.answers?.[i]],tone=src?.color??'#c6a48c',outlined=state.active===i;
      if(state.correct&&state.correct[i]===false)halo(ctx,[x,.32,z],Math.max(10,w*.064),'#fa8b7580');
      if(outlined)halo(ctx,[x,.33,z],Math.max(10,w*.064),tone+'a5');
      cube(ctx,x,.22,z,.58,.18,.39,[src?tone:'#736078',outlined?'#c59d8c':'#533950','#594158']);
      if(outlined){
        const p=[[x-.65,.44,z-.46],[x+.65,.44,z-.46],[x+.65,.44,z+.46],[x-.65,.44,z+.46]];
        shape(ctx,[...p,p[0]],{stroke:'#fff0cf',size:1.5});
      }
      const pt=projection([x,.407,z]);ctx.font='700 '+Math.max(10,Math.min(14,w*.028))+'px ui-monospace,monospace';
      ctx.textBaseline='middle';ctx.fillStyle=src?'#301e33':'#fff0dd';ctx.fillText(String(i+1),pt[0],pt[1]);
      hit.push({kind:'pad',i,p:pt,r:Math.max(17,Math.min(28,w*.06))});
    }
  }
  function resize(){
    const rect=canvas.getBoundingClientRect();w=rect.width;h=rect.height;if(!w||!h)return;
    dpr=Math.max(1,Math.min(2,devicePixelRatio||1));canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    backdrop.width=canvas.width;backdrop.height=canvas.height;if(bg){bg.setTransform(dpr,0,0,dpr,0,0);room(bg);}
    draw();
  }
  canvas.addEventListener('click',e=>{
    const rect=canvas.getBoundingClientRect(),p=[e.clientX-rect.left,e.clientY-rect.top];
    const target=hit.map(h=>({...h,d:Math.hypot(h.p[0]-p[0],h.p[1]-p[1])})).sort((a,b)=>a.d-b.d)[0];
    if(target&&target.d<target.r){
      if(target.kind==='pad')selectPhrase(target.i);
      else if(state.seats)inspectSeat(state.seats[target.i]);
    }
  });
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(canvas);
  else window.addEventListener('resize',resize);
  resize();
  return {paint(s){state=s;draw();}};
}
