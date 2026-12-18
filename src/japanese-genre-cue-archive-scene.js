const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const rect=(x,z,w,d,h=0)=>[[x,z,h],[x+w,z,h],[x+w,z+d,h],[x,z+d,h]];
export function geometry(w,h,n){
 const project=([x,z,l=0])=>{
  const k=.59+.41*z;return [w*(.5+(x-.5)*k*.96),h*(.183+.74*z-l*k)];
 };
 const shape=(x,z,l,d,y=0)=>rect(x,z,l,d,y).map(project);
 const ticks=.88/n,x=t=>.06+ticks*t;
 const line=(t,index)=>project([x(t),index==='a'?.491:index==='b'?.63:index==='proof'?.925:.776,index==='proof'?.04:.055]);
 return {project,shape,x,ticks,line,time:(px,row)=>{
  const a=line(0,row)[0],b=line(n,row)[0];return clamp((row==='pulse'?Math.floor:Math.round)((px-a)*n/(b-a)),0,n);
 }};
}
export function mount(canvas,act){
 let ctx;
 try{ctx=canvas.getContext('2d');}catch{}
 if(!ctx){canvas.dataset.renderer='unavailable';return {render(){}};}
 canvas.dataset.renderer='genre-perspective';
 let view=null,geo=null,hits=[],drag=null;
 function render(v){
  view=v;
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const dpr=Math.min(2,devicePixelRatio||1);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
   canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);const g=geometry(w,h,v.section.size),n=v.section.size;geo=g;
  const poly=(pts,fill,stroke)=>{
   ctx.beginPath();ctx.moveTo(...pts[0]);for(const p of pts.slice(1))ctx.lineTo(...p);ctx.closePath();
   ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.lineWidth=1;ctx.strokeStyle=stroke;ctx.stroke();}
  };
  const box=(x,z,ww,dd,l,a,b,c,edge=null)=>{
   const p=g.shape(x,z,ww,dd,l),q=g.shape(x,z,ww,dd);
   poly([p[1],q[1],q[2],p[2]],c);poly([p[3],p[2],q[2],q[3]],b);poly(p,a,edge);
  };
  const line=(p,q,color,width=1)=>{
   ctx.beginPath();ctx.moveTo(...p);ctx.lineTo(...q);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  };
  const text=(str,p,fill='#f4e3cf',size=11,align='center')=>{
   ctx.fillStyle=fill;ctx.font='650 '+size+'px system-ui,sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(str,...p);
  };
  const G=v.genre==='g',bg=ctx.createLinearGradient(0,0,w*.36,h);
  bg.addColorStop(0,G?'#101d33':'#251a30');bg.addColorStop(.55,G?'#344947':'#483b50');bg.addColorStop(1,'#17232b');
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  const glow=ctx.createRadialGradient(w*.51,h*.2,0,w*.51,h*.2,h*.53);glow.addColorStop(0,G?'#a6e6c664':'#ecc39564');glow.addColorStop(1,'#42515700');
  ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
  for(let i=0;i<8;i++)line(g.project([-.18+i*.20,.032,0]),g.project([-.18+i*.20,1,0]),'#8d9f9f2e');
  box(.065,.04,.87,.87,.032,G?'#324b50':'#423b4c','#202e3e','#23303d','#7b9299');
  text(G?'KANGEN / 两层并听':'JIUTA / 歌与器乐交替',g.project([.5,.133,.079]),'#fff2d9',w<360?12:15);
  const fixed=G?v.section.reed:v.section.sangen;
  const other=G?[]:v.section.koto;
  text(G?'固定旋律':'不随歌幕停下的拨弦',g.project([.06,.25,.06]),G?'#b9f5de':'#ffe0ae',w<355?10:12,'left');
  for(const [t,len,p] of fixed)
   box(g.x(t),.29+(p%4)*.009,g.ticks*len,.038,.052,G?'#abedce':'#efb37d','#567971','#3a4b58');
  for(const [t,len] of other)
   box(g.x(t),.365,g.ticks*len,.035,.055,'#e7d4a3','#856548','#574851');
  const [a,b]=v.draft.band;
  if(G){
   box(g.x(a),.465,g.ticks*(b-a),.18,.070,'#3d887e','#265960','#2d5b60','#91ddc8');
   text('笙模拟层 · 并响',g.project([g.x(a)+(b-a)*g.ticks/2,.55,.089]),'#f1fbdf',w<350?9:12);
   text('短拨拍点',g.project([.068,.704,.045]),'#ffe4a9',w<355?10:12,'left');
   for(let i=0;i<n;i++){
    const x=g.x(i)+g.ticks*.11,id=v.draft.marks.includes(i);
    box(x,.745,g.ticks*.77,.069,.057,id?'#ffd297':'#405661',id?'#98734f':'#263a45','#344855',id?'#ffe5b9':'#708991');
    if(i%2===0||id)text(String(i),g.project([x+g.ticks*.35,.807,.061]),id?'#332719':'#f1e5d8',w<350?8:10);
   }
  }else{
   box(.065,.43,.87,.254,.041,'#806456','#5b4141','#4f3945','#aa8f82');
   for(const [t,len] of v.section.song){
    const parts=[[t,Math.min(a,t+len)],[Math.max(t,b),t+len]];
    for(const [u,q] of parts)if(q>u)box(g.x(u),.553,g.ticks*(q-u),.046,.058,'#e7a949','#ba8840','#7f6249');
   }
   box(g.x(a),.47,g.ticks*(b-a),.193,.093,'#795985','#4f3b61','#513d68','#d7a9dd');
   text('歌幕关闭 · 器乐仍响',g.project([g.x(a)+(b-a)*g.ticks/2,.559,.098]),'#ffeff9',w<350?9:12);
   for(let i=0;i<=n;i+=2)text(String(i),g.line(i,'pulse'),'#ffe3bd',w<350?9:11);
  }
  for(const [key,t] of [['a',a],['b',b]]){
   const p=g.line(t,key),color=key==='a'?'#b2f0d4':'#ffd4a3';
   ctx.fillStyle=color;ctx.beginPath();ctx.arc(...p,8.8,0,Math.PI*2);ctx.fill();
   text(key==='a'?'始':'止',p,'#26343b',9);
  }
  hits=[];
  for(const item of v.exhibits){
   const p=g.line(item.at,'proof'),s=v.selected===item.id,t=v.tags[item.id];
   ctx.fillStyle=s?'#ffddaa':t?'#8fccc1':'#798399';ctx.beginPath();ctx.arc(...p,9,0,Math.PI*2);ctx.fill();
   text(t?({'rest':'休',unknown:'?',infer:'推'}[t]??'·'):'·',p,'#1a2431',10);
   hits.push({p,id:item.id});
  }
  if(v.active)text('试听中',g.project([.76,.961,.042]),'#ffe1b3',w<350?9:11);
 }
 const xy=e=>{
  const r=canvas.getBoundingClientRect();
  return [(e.clientX-r.left)*canvas.clientWidth/r.width,(e.clientY-r.top)*canvas.clientHeight/r.height];
 };
 canvas.addEventListener('pointerdown',e=>{
  if(!geo||!view||drag||!e.isPrimary||e.button!==0)return;
  const [x,y]=xy(e);
  const exhibit=hits.find(o=>Math.hypot(x-o.p[0],y-o.p[1])<=13);
  if(exhibit){act('proof',exhibit.id);return;}
  if(x<geo.line(0,'a')[0]-12||x>geo.line(view.section.size,'a')[0]+12)return;
  const candidates=['a','b',...(view.genre==='g'?['pulse']:[])];
  const row=candidates.find(k=>Math.abs(y-geo.line(0,k)[1])<16);
  if(!row)return;
  const t=geo.time(x,row);
  if(row==='pulse'){act('pulse',t);return;}
  drag={id:e.pointerId,row};canvas.setPointerCapture(e.pointerId);act(row,t);
 });
 canvas.addEventListener('pointermove',e=>{
  if(drag?.id===e.pointerId)act(drag.row,geo.time(xy(e)[0],drag.row));
 });
 const stop=e=>{if(drag?.id===e.pointerId)drag=null;};
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,stop);
 if(typeof ResizeObserver==='function')new ResizeObserver(()=>{if(view)render(view);}).observe(canvas);
 else window.addEventListener('resize',()=>{if(view)render(view);});
 return {render};
}
