import {ROOMS,CHAIRS,CHAIR_IDS,CUES,LEVELS,performance,backingAttacks} from './ensemble-residency-model.js';
const eye=[1.15,8.8,-17.5],aim=[0,2.25,1.3],dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);
const unit=a=>a.map(x=>x/Math.hypot(...a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const f=unit(aim.map((x,i)=>x-eye[i])),r=unit(cross([0,1,0],f)),u=cross(f,r);
export function project(w,h,pt){
 const a=pt.map((x,i)=>x-eye[i]),k=Math.min(w/15.9,h/11.7)*Math.hypot(...eye)/Math.max(2,dot(a,f));
 return [w*.5+k*dot(a,r),h*.54-k*dot(a,u)];
}
const chairs=[-4.8,-1.6,1.6,4.8];
export const portalPoint=i=>[-5+i*5,6.28,5.55];
export const chairPoint=(i,role)=>[chairs[i]+(role==='lead'?-.66:.66),2.55,.15];
export const cuePoint=i=>[-5.39+i*1.54,1.57,-1.55];
export const entryPoint=(i,n)=>[3.0*(i-(n-1)/2)*Math.min(1,4/n),.95,-3.55];
export const levelPoint=i=>[-4.4+i*2.2,.51,-5.20];
export const backingPoint=at=>[-5.65+at*.72,2.02,.04];
const palettes=[
 ['#202b48','#5b6785','#3d4960','#9bb9df'],
 ['#293847','#6c776a','#485651','#edc18d'],
 ['#29283f','#65547e','#4e425e','#c6adfa'],
];
export function mountResidency(canvas,fallback,act){
 let g;try{g=canvas.getContext('2d');}catch{/* native fallback */}
 if(!g){canvas.hidden=true;fallback.hidden=false;return {paint(){}};}
 const layer=document.createElement('canvas'),bg=layer.getContext('2d');
 let w=0,h=0,d=1,index=-1,camera=0,rooms,reach=0,cursor=null,events=[],lastData=null,hits=[];
 const p=q=>project(w,h,q);
 function poly(ctx,pts,ink,line=0){
  ctx.beginPath();for(const [i,q] of pts.map(p).entries())i?ctx.lineTo(...q):ctx.moveTo(...q);
  if(line){ctx.strokeStyle=ink;ctx.lineWidth=line;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke();}
  else{ctx.closePath();ctx.fillStyle=ink;ctx.fill();}
 }
 function box(ctx,x,y,z,a,b,e,pal){
  const q=[[x-a,y,z-e],[x+a,y,z-e],[x+a,y,z+e],[x-a,y,z+e]],t=q.map(([x,y,z])=>[x,y+b,z]);
  poly(ctx,[q[0],q[1],t[1],t[0]],pal[1]);poly(ctx,[q[1],q[2],t[2],t[1]],pal[2]);poly(ctx,t,pal[0]);
 }
 function glow(ctx,loc,s,color){
  const [a,b]=p(loc),z=ctx.createRadialGradient(a,b,0,a,b,s);z.addColorStop(0,color);z.addColorStop(1,'transparent');
  ctx.fillStyle=z;ctx.fillRect(a-s,b-s,s*2,s*2);
 }
 function label(ctx,loc,t,col,size){
  ctx.font='700 '+size+'px ui-monospace,sans-serif';ctx.fillStyle=col;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(t,...p(loc));
 }
 function bake(ctx){
  const [a,b,c,tone]=palettes[camera],gr=ctx.createLinearGradient(0,0,0,h);
  gr.addColorStop(0,a);gr.addColorStop(.58,b);gr.addColorStop(1,c);ctx.fillStyle=gr;ctx.fillRect(0,0,w,h);
  for(let n=0;n<100;n++){
   const x=w*(n*.278532%1),y=h*.62*(n*.45263%1);ctx.fillStyle=n%8===0?'#ffeecc93':'#d4d9ea46';
   ctx.fillRect(x,y,n%8?.6:1.3,n%8?.6:1.3);
  }
  poly(ctx,[[-16,0,-10],[16,0,-10],[16,0,9],[-16,0,9]],c);
  for(let x=-15;x<16;x+=.74)poly(ctx,[[x,.01,-9],[x,.01,9]],'#b4b0bd4c',.75);
  for(let z=-9;z<9;z+=.62)poly(ctx,[[-16,.01,z],[16,.01,z]],'#acb4b84c',.75);
  box(ctx,0,.06,1.15,6.39,1.8,1.7,['#9793a5','#5e5b70','#76758a']);
  box(ctx,0,.04,-1.56,6.31,1.26,.76,['#8798a5','#59697e','#758197']);
  box(ctx,0,.04,-3.58,6.26,.73,.69,['#899e9d','#4e666f','#6a808e']);
  box(ctx,0,.04,-5.2,6.24,.36,.62,['#9694a6','#57596c','#697184']);
  for(const z of [.19,1.5,3.09]){
   const pts=Array.from({length:21},(_,i)=>[-6+i*.6,2.14+Math.cos(i*.61)*.045,z]);
   poly(ctx,pts,tone+'84',.7);
  }
  for(const [i,x] of chairs.entries()){
   box(ctx,x,1.87,1.16,1.11,.38,.67,['#666f88','#4a5064','#617086']);
   box(ctx,x,2.25,1.15,1.00,.82,.35,['#6e798f','#51566d','#5b6379']);
   const hues=CHAIRS[CHAIR_IDS[i]].color;
   poly(ctx,[[x-.76,2.85,.72],[x+.76,2.85,.72],[x+.76,3.50,1.15],[x-.76,3.50,1.15]],hues+'90');
   glow(ctx,[x,3.57,1.07],Math.max(14,w*.066),tone+'57');
  }
  for(let i=0;i<3;i++){
   const x=-5+i*5,z=5.61;
   box(ctx,x,.06,z,2.10,5.72,.26,['#626376','#444052','#5c566f']);
   for(const s of [-1,1])box(ctx,x+s*2.02,.08,z-.22,.17,6.04,.34,['#c5a69c','#6e626f','#9c7b87']);
   poly(ctx,[[x-2.05,5.99,z],[x-1.35,7.11,z],[x,7.63,z],[x+1.35,7.11,z],[x+2.05,5.99,z]],i===camera?tone:'#afa4b4',2);
   if(i===camera)glow(ctx,portalPoint(i),Math.max(24,w*.13),tone+'8c');
  }
 }
 function tile(at,title,sel,sz,font=10,pal=['#b7bac0','#6b7287','#828797']){
  const [x,y,z]=at;
  if(sel)glow(g,at,Math.max(12,w*.063),'#fce8b3af');
  box(g,x,y-.13,z,sz,.13,.27,sel?['#ffe1af','#9b877e','#be9f84']:pal);
  label(g,at,title,'#273449',font);
 }
 function drawBacking(s,d0){
  if(!d0)return;
  const rail=backingPoint(0),end=backingPoint(16);
  poly(g,[rail,end],'#353c59',1.05);
  for(const n of backingAttacks(s,d0)){
   const [x,y]=p(backingPoint(n.at)),k=Math.max(2.0,Math.min(4.8,w*.011));
   g.strokeStyle='#333746';g.lineWidth=1.1;
   if(n.status==='skipped'){
    g.strokeStyle='#fff1db';g.lineWidth=1.45;
    g.beginPath();g.moveTo(x-k,y-k);g.lineTo(x+k,y+k);g.moveTo(x+k,y-k);g.lineTo(x-k,y+k);g.stroke();
   }else{
    g.beginPath();g.arc(x,y,k,0,Math.PI*2);
    if(n.status==='sounding'){g.fillStyle='#c8f2b8';g.fill();}
    else g.strokeStyle='#fff1db';
    g.stroke();
   }
  }
 }
 function draw(){
  if(!w||!h)return;
  g.setTransform(d,0,0,d,0,0);
  if(bg)g.drawImage(layer,0,0,w,h);else bake(g);
  const font=Math.max(9,Math.min(16,w*.032)),d0=rooms?.[index],s=ROOMS[index];
  if(!s)return;
  hits=[];
  function hit(kind,v,loc,x,y){hits.push({kind,v,at:p(loc),x,y});}
  for(let i=0;i<3;i++){
   const at=portalPoint(i),accessible=i<=reach;
   label(g,at,['01 读谱','02 合排','03 返场'][i],accessible?'#ffebc6':'#b9b7c7',font);
   hit('room',i,at,Math.max(21,w*.103),Math.max(12,h*.068));
  }
  drawBacking(s,d0);
  const active=new Set(cursor?events.filter(n=>n.chair!=='signal'&&n.absolute<=cursor.beat&&n.absolute+n.dur>cursor.beat).map(n=>n.chair):[]);
  for(const [i,id] of CHAIR_IDS.entries()){
   const x=chairs[i],seat=CHAIRS[id];
   label(g,[x,3.25,1.01],seat.name,'#221f38',font);
   if(active.has(id))glow(g,[x,3.14,1.09],Math.max(15,w*.083),seat.color+'bd');
   for(const role of ['lead','bed']){
    const at=chairPoint(i,role);
    tile(at,role==='lead'?'领':'衬',d0?.[role]===id,.42,font);
    if(index>0)hit(role,id,at,Math.max(10,w*.035),Math.max(12,h*.042));
   }
  }
  for(const [i,a] of CUES.entries()){
   const at=cuePoint(i);
   tile(at,String(Math.floor(a)+1)+(i%2?'+':''),d0?.cue===a,.54,font);
   hit('cue',a,at,Math.max(13,w*.045),Math.max(11,h*.045));
  }
  if(cursor){
   const beat=cursor.beat-s.offset;
   if(beat>=0&&beat<4){
    const at=[-5.39+beat*3.08,1.75,-1.58];
    poly(g,[at,[at[0],2.16,at[2]]],'#ffd890',2.1);
   }
   label(g,[-3.73,4.13,3.89],'现在小节 '+(Math.floor(cursor.beat/4)+1),'#ffeac3',font);
  }
  if(index>0){
   for(const [i,v] of s.entry.entries()){
    const at=entryPoint(i,s.entry.length),text=String(Math.floor(v)+1)+(v%1?'+':'');
    tile(at,'入 '+text,d0?.inAt===v,.58,font,['#b2d0c0','#687d7c','#8f9b9b']);
    hit('inAt',v,at,Math.max(14,w*.051),Math.max(10,h*.044));
   }
   for(const [i,v] of LEVELS.entries()){
    const at=levelPoint(i);
    tile(at,v+'%',d0?.weight===v,.68,font,['#c8c2df','#777185','#9290ac']);
    hit('weight',v,at,Math.max(16,w*.056),Math.max(11,h*.046));
   }
  }else label(g,[0,.71,-3.8],'先安放主题入口提示','#eee4c3',font);
 }
 function rebake(){
  if(!bg||!w||!h)return;
  bg.setTransform(d,0,0,d,0,0);bake(bg);
 }
 function resize(){
  const a=canvas.getBoundingClientRect();w=a.width;h=a.height;if(!w||!h)return;
  d=Math.max(1,Math.min(2,devicePixelRatio||1));canvas.width=layer.width=Math.round(w*d);canvas.height=layer.height=Math.round(h*d);
  rebake();draw();
 }
 canvas.addEventListener('click',e=>{
  const a=canvas.getBoundingClientRect(),x=e.clientX-a.left,y=e.clientY-a.top;
  let best,dist=1;
  for(const q of hits){
   const v=Math.hypot((q.at[0]-x)/q.x,(q.at[1]-y)/q.y);if(v<dist){dist=v;best=q;}
  }
  if(best)act(best.kind,best.v);
 });
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(canvas);else window.addEventListener('resize',resize);
 resize();return {paint(i,a,n,played){
  index=i;rooms=a;reach=n;cursor=played;
  const key=JSON.stringify(a);
  if(lastData!==key){lastData=key;events=performance(a).events;}
  const cam=played?.room??i;if(camera!==cam){camera=cam;rebake();}
  draw();
 }};
}
