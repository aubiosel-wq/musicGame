import { ZONES } from './adaptive-score-model.js';
const v=(x,y,z)=>[x,y,z];
const ring=(x,y,z,r)=>Array.from({length:28},(_,i)=>{const a=i*Math.PI/14;return v(x+Math.cos(a)*r,y,z+Math.sin(a)*r*.61);});
function drawPath(ctx,pts,fill,stroke,width=1,close=true){
  ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(const [x,y] of pts.slice(1))ctx.lineTo(x,y);
  if(close)ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function world(ctx,p){
  const face=(pts,fill,stroke,width)=>drawPath(ctx,pts.map(p),fill,stroke,width);
  const line=(pts,stroke,width)=>drawPath(ctx,pts.map(p),null,stroke,width,false);
  const box=(x,y,z,w,h,d,palette)=>{
    const l=x-w/2,r=x+w/2,a=z-d/2,b=z+d/2,t=y+h;
    face([v(l,t,a),v(r,t,a),v(r,t,b),v(l,t,b)],palette[0],palette[3]);
    face([v(l,y,a),v(r,y,a),v(r,t,a),v(l,t,a)],palette[1],palette[3]);
    const q=x>0?l:r;face([v(q,y,a),v(q,y,b),v(q,t,b),v(q,t,a)],palette[2],palette[3]);
  };
  return {face,line,box};
}
function camera(w,h){
  const zoom=Math.min(w*1.38,h*3.12),c=Math.cos(.34),s=Math.sin(.34);
  return ([x,y,z])=>{const a=y-10.45,b=z+19.6,d=b*c-a*s;
    return [w/2+x*zoom/d,h*.625-(a*c+b*s)*zoom/d];};
}
function halo(ctx,x,y,r,color,alpha){
  const g=ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color+alpha);g.addColorStop(1,color+'00');
  ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
}
function landscape(ctx,w,h,p){
  const {face,line,box}=world(ctx,p);
  const sky=ctx.createLinearGradient(0,0,0,h);
  sky.addColorStop(0,'#181d35');sky.addColorStop(.52,'#2d4456');sky.addColorStop(1,'#182d3c');
  ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  halo(ctx,w*.67,h*.31,w*.32,'#eab6ab','53');
  const hills=[[-18,2],[-13,5],[-9,4],[-6,7],[-1,3],[3,6],[8,4],[12,7],[17,3]];
  face([v(-19,-3,24),...hills.map(([x,y])=>v(x,y,24)),v(19,-3,24)],'#344455','#60707a');
  face([v(-18,-3,20),v(-18,1,20),v(-13,4,20),v(-6,1,20),v(-1,3,20),v(5,1,20),v(11,4,20),v(18,1,20),v(18,-3,20)],'#263c4b');
  face([v(-22,-.72,-8),v(22,-.72,-8),v(20,-.72,25),v(-20,-.72,25)],'#253f4d');
  for(let i=0;i<22;i++){
    const z=-7+i*1.4;
    line([v(-18,-.69,z),v(17,-.69,z)],i%4?'#47616a':'#6c878b',i%4?.7:1);
  }
  for(const side of [-1,1]){
    const x=side*6;
    face([v(side*2.72,.12,3.8),v(side*12,.12,-2),v(side*14,.12,15),v(side*2.6,.12,15.3)],
      '#485358','#748076');
    for(let i=0;i<9;i++){
      const a=x+(i%3)*side*1.08,b=2+Math.floor(i/3)*5,d=.3+(i%5)*.23;
      box(a,.18,b,.61+d,d,.76+d,['#65716a','#4b555c','#5a686b','#67736a']);
    }
  }
  for(let i=0;i<9;i++){
    const z=5.2+i*.70;
    box(0,.39,z,4.18,.30,.68,[i%2?'#9b7e70':'#927465','#564654','#74616a','#a18a7d']);
    for(const side of [-1,1])box(side*2.04,.68,z,.12,.78,.19,['#9d987b','#7c6c62','#9d7f70']);
  }
  for(const side of [-1,1])line([v(side*2.04,1.49,5.14),v(side*2.04,1.43,8),v(side*2.04,1.49,10.9)],'#c5a589',2);
  box(0,.17,2,2.06,.34,3.1,['#777b71','#566a66','#626b6c','#8c9486']);
}
function site(ctx,p,w,zone,active,queued,beatDown,committed,dispatch){
  const {x,z,color}=zone,{face,line,box}=world(ctx,p);
  const level=.71;
  face(ring(x,level,z,1.72),queued?color+'76':color+'35',active?'#fff1b5':color,active?1.8:1);
  if(active&&beatDown)face(ring(x,level+.014,z,1.98),null,'#e9f4d0',1.4);
  if(committed){
    face(ring(x,level+.03,z,1.97),null,'#ffd09c',1.7);
    face(ring(x,level+.03,z,2.12),null,'#ffd09c',.9);
  }
  box(x,level,z+.04,.96,1.18,.96,['#9daaa2','#4a6270','#697f88',color]);
  const dome=[v(x-.83,1.85,z),v(x-.44,2.43,z+.13),v(x+.44,2.43,z+.13),v(x+.83,1.85,z)];
  face(dome,color+'c6',color,1.16);
  line([v(x-.29,1.05,z-.51),v(x-.29,1.71,z-.51)],color,1.35);
  line([v(x+.29,1.05,z-.51),v(x+.29,1.71,z-.51)],color,1.35);
  const needle=p(v(x,1.52,z-.50));
  if(active||queued)halo(ctx,needle[0],needle[1],Math.max(9,w*.045),color,active?'74':'3b');
  const [lx,ly]=p(v(x,.73,z-1.22));
  const size=Math.round(Math.max(10,Math.min(15,w*.02)));
  ctx.font=`740 ${size}px system-ui,sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle='#202938';ctx.fillRect(lx-size*1.63,ly-size*.72,size*3.26,size*1.44);
  ctx.fillStyle=color;ctx.fillText(zone.title,lx,ly);
  if(dispatch){
    const [px,py]=p(v(x,2.83,z));
    const mark=committed?'已排':active?'当前':queued?'待排':null;
    if(mark){
      const ink=committed?'#ffd09c':active?'#d5f2df':'#c2e4ff';
      const r=size*.88;
      drawPath(ctx,[[px-r,py-size*.62],[px+r,py-size*.62],[px+r,py+size*.62],[px-r,py+size*.62]],
        '#152635',ink,1);
      ctx.font=`750 ${Math.round(size*.76)}px system-ui,sans-serif`;
      ctx.fillStyle=ink;ctx.fillText(mark,px,py);
    }
  }
  return {id:zone.id,p:needle,radius:Math.max(22,w*.042)};
}
export function mountJourney(canvas,visit){
  let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{/* native zones are equivalent */}
  if(!ctx){canvas.dataset.adaptiveRenderer='unavailable';return{render(){},dispose(){}};}
  canvas.dataset.adaptiveRenderer='perspective';
  const win=canvas.ownerDocument.defaultView,bg=canvas.ownerDocument.createElement('canvas'),cache=bg.getContext('2d',{alpha:false});
  let state,size='',p,dead=false,targets=[];
  function render(){
    if(!state||dead)return;
    const rect=canvas.getBoundingClientRect(),w=Math.max(1,Math.round(rect.width)),h=Math.max(1,Math.round(rect.height));
    const ratio=Math.min(win.devicePixelRatio||1,2,1650/w),next=[w,h,ratio].join('/');
    if(next!==size){size=next;p=camera(w,h);canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);ctx.setTransform(ratio,0,0,ratio,0,0);
      if(cache){bg.width=canvas.width;bg.height=canvas.height;cache.setTransform(ratio,0,0,ratio,0,0);landscape(cache,w,h,p);}}
    if(cache)ctx.drawImage(bg,0,0,w,h);else landscape(ctx,w,h,p);
    const showing=ZONES.find(({id})=>id===state.zone),queued=ZONES.find(({id})=>id===state.queued);
    const committed=ZONES.find(({id})=>id===state.committed);
    const {line,face}=world(ctx,p);
    if(showing){
      line([v(0,.52,1.45),v(0,.55,4.34),v(showing.x,.69,showing.z)],'#edd19bcc',2.2);
      if(committed){
        // Two rail edges end at the station already handed to the audio scheduler.
        const rail=side=>[v(showing.x+side*.14,.84,showing.z),v(side*.14,.84,8.5),v(committed.x+side*.14,.84,committed.z)];
        line(rail(-1),'#ffc382',1.25);line(rail(1),'#ffc382',1.25);
        face([v(-.34,.85,8.5),v(0,.85,8.82),v(.34,.85,8.5),v(0,.85,8.18)],'#ffca935c','#ffca93',1);
      }
      if(queued){
        const from=committed||showing;
        ctx.setLineDash([5,5]);
        line([v(from.x,.76,from.z),v(state.dispatch?.36:0,.76,8),v(queued.x,.76,queued.z)],
          state.dispatch?'#b1d9ff':'#b1e6cf',1.7);
        ctx.setLineDash([]);
      }
    }
    targets=ZONES.slice().sort((a,b)=>b.z-a.z).map((zone)=>site(ctx,p,w,zone,state.zone===zone.id,state.queued===zone.id,
      !state.reduced&&state.beatDown,state.committed===zone.id,state.dispatch));
  }
  function pick(event){
    const r=canvas.getBoundingClientRect(),x=event.clientX-r.left,y=event.clientY-r.top;
    const target=targets.map((t)=>({...t,d:Math.hypot(t.p[0]-x,t.p[1]-y)})).sort((a,b)=>a.d-b.d)[0];
    if(target&&target.d<=target.radius)visit(target.id);
  }
  canvas.addEventListener('pointerup',pick);
  const resize=win.ResizeObserver?new win.ResizeObserver(render):null;
  if(resize)resize.observe(canvas);else win.addEventListener('resize',render);
  return {
    render(next){state=next;render();},
    dispose(){dead=true;resize?.disconnect();if(!resize)win.removeEventListener('resize',render);canvas.removeEventListener('pointerup',pick);},
  };
}
