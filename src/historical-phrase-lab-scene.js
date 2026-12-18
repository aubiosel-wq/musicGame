import {MODES,SOURCES} from './historical-phrase-lab-model.js';
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((t,v,i)=>t+v*b[i],0);
const unit=a=>a.map(v=>v/Math.hypot(...a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const eye=[2.32,8.83,-18.6],ahead=unit(sub([0,3.55,5.35],eye)),right=unit(cross([0,1,0],ahead)),up=cross(ahead,right);
const bookIds=Object.keys(SOURCES),bookColors=['#cd8f64','#e2bd8d','#96b9a8'],bookXs=[-6.52,-4.70,-2.88],zBook=2.20,zSheet=7.13;
export function historicalProject(w,h){
 const scale=Math.min(w*1.06,h*2.47);
 return p=>{const d=sub(p,eye),k=Math.max(.25,dot(d,ahead));return[w*.50+scale*dot(d,right)/k,h*.51-scale*dot(d,up)/k,k];};
}
const sx=(i,n)=>-8.80+17.60*i/n;
export const labMarkPoint=(P,i,n)=>P([sx(i+.5,n),4.19,zSheet]);
export const labBookPoint=(P,id)=>P([bookXs[bookIds.indexOf(id)],1.75,zBook]);
function poly(ctx,P,p,fill,ink,k=1){
 const pts=p.map(P);ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(const [x,y]of pts.slice(1))ctx.lineTo(x,y);
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}if(ink){ctx.strokeStyle=ink;ctx.lineWidth=k;ctx.stroke();}
}
function text(ctx,[x,y],s,n,c,dy=0){
 ctx.textAlign='center';ctx.fillStyle=c;ctx.font='650 '+n+'px ui-monospace,monospace';ctx.fillText(s,x,y+dy);
}
function light(ctx,[x,y],rad,color,amount){
 const g=ctx.createRadialGradient(x,y,0,x,y,rad);g.addColorStop(0,'rgba('+color+','+amount+')');g.addColorStop(1,'rgba('+color+',0)');
 ctx.fillStyle=g;ctx.fillRect(x-rad,y-rad,rad*2,rad*2);
}
function room(ctx,P,w,h){
 const draw=(p,f,i,k)=>poly(ctx,P,p,f,i,k);
 const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#292632');sky.addColorStop(.6,'#60423f');sky.addColorStop(1,'#423337');
 ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);light(ctx,[w*.48,h*.37],w*.67,'214,133,82',.25);
 draw([[-18,.01,-8],[18,.01,-8],[18,.01,22],[-18,.01,22]],'#514043','#9f7466');
 for(let x=-18;x<=18;x++)draw([[x,.02,-8],[x,.02,22]],null,x%2?'#d3a78924':'#d3a78950',.74);
 for(let z=-8;z<=22;z++)draw([[-18,.02,z],[18,.02,z]],null,'#cb9f842d',.65);
 for(const z of [17.2,13.8,10.82]){
  const curve=[[-11.8,0,z],...Array.from({length:35},(_,i)=>{const a=Math.PI*(1-i/34);return[11.8*Math.cos(a),4.2+5.21*Math.sin(a),z];}),[11.8,0,z]];
  draw(curve,null,'#433035',w*.020);draw(curve,null,'#ba8b72ab',1.34);
  for(const x of [-11.3,11.3]){
   const f=P([x,3.1,z]);light(ctx,f,w*.05,'252,170,84',.54);
   draw([[x-.16,3.00,z],[x+.14,3.00,z],[x+.09,3.30,z],[x-.04,3.55,z]],'#fff0b0','#ce834f');
  }
 }
 // Harpsichord silhouette is scenic, not an identification of a historical instrument.
 const hull=[[.0,1.18,1.14],[6.53,1.18,1.14],[6.53,1.18,4.55],[4.1,1.18,4.08],[2.08,1.18,3.43],[.0,1.18,3.14]];
 for(const x of [.27,5.99])for(const z of [1.43,3.03])draw([[x,.04,z],[x,1.13,z]],null,'#bb8c72',3.15);
 draw(hull.map(([x,y,z])=>[x,y-.20,z]),'#452f34','#b38b72');
 draw(hull,'#795053','#e5b095',1.1);
 draw([[.06,1.22,1.13],[6.45,1.22,1.13],[6.45,1.22,1.99],[.06,1.22,1.99]],'#e4c3a2','#583d3d');
 for(let i=1;i<31;i++){
  const x=.07+i*.204;draw([[x,1.23,1.15],[x,1.23,1.97]],null,'#684d47',.75);
  if(![2,6].includes(i%7))draw([[x-.044,1.24,1.61],[x+.047,1.24,1.61],[x+.047,1.24,1.97],[x-.044,1.24,1.97]],'#30272d',null);
 }
 draw([[.03,1.23,3.12],[6.53,1.23,4.54],[6.53,2.38,4.98],[2.08,1.86,4.17],[.03,1.58,3.83]],'#644449','#bc8b78a0',1.1);
 // Low library cabinet and backboard.
 draw([[-7.84,1.17,1.5],[-1.62,1.17,1.5],[-1.62,1.17,3.77],[-7.84,1.17,3.77]],'#7f584e','#d8aa81');
 draw([[-7.84,1.17,1.5],[-1.62,1.17,1.5],[-1.62,.14,1.5],[-7.84,.14,1.5]],'#503843','#b48676');
 draw([[-7.58,.92,1.48],[-1.97,.92,1.48],[-1.97,.38,1.48],[-7.58,.38,1.48]],'#694755','#ae8176');
 text(ctx,P([-4.66,.56,1.45]),'SOURCE MATERIALS',Math.max(7,Math.min(11,w*.012)),'#ffdbb4',2);
 draw([[-8.97,3.48,zSheet],[9.02,3.48,zSheet],[9.02,8.05,zSheet],[-8.97,8.05,zSheet]],'#d6bba2','#fce0b7',1.7);
 draw([[-8.77,3.69,zSheet-.03],[8.81,3.69,zSheet-.03],[8.81,7.83,zSheet-.03],[-8.77,7.83,zSheet-.03]],'#e4ccad','#815c58',.8);
 for(const x of [-8.82,8.84])draw([[x,1.12,zSheet+.40],[x,3.50,zSheet+.13]],null,'#c5a58e',3);
}
function books(ctx,P,w,s){
 for(const [i,id] of bookIds.entries()){
  const x=bookXs[i],c=bookColors[i],active=s.source===id;
  const paper=[ [x-.58,1.25,zBook],[x+.53,1.25,zBook],[x+.53,2.16,zBook],[x-.58,2.16,zBook] ];
  light(ctx,labBookPoint(P,id),Math.max(12,w*.038),'255,205,144',active?.29:.09);
  poly(ctx,P,paper.map(([x,y,z])=>[x+.1,y+.08,z+.35]),'#d4af8f','#eed0a5');
  poly(ctx,P,paper,c,active?'#fff0b7':'#754a48',active?1.8:1.05);
  poly(ctx,P,[[x-.46,1.40,zBook-.02],[x+.42,1.40,zBook-.02],[x+.42,2.04,zBook-.02],[x-.46,2.04,zBook-.02]],null,'#694451',.8);
  text(ctx,P([x,1.68,zBook-.07]),['1717','2013','AB'][i],Math.max(8,Math.min(12,w*.014)),'#372831',2);
 }
}
function marks(ctx,P,w,s){
 const draw=(p,f,c,k)=>poly(ctx,P,p,f,c,k),n=s.lesson.score.length,z=zSheet-.08,yBottom=4.03,yTop=7.57;
 const ty=d=>5.19+.225*d;
 const color='#78504c',dim='#77565188',size=Math.max(7,Math.min(12,w*.015));
 for(let line=0;line<5;line++)draw([[sx(0,n),5.01+line*.42,z],[sx(n,n),5.01+line*.42,z]],null,'#835e5583',.9);
 for(const [i,c]of s.lesson.score.entries()){
  const a=sx(i,n),b=sx(i+1,n);
  if(s.selected===i||s.frame!=null&&Math.floor(s.frame)===i){
   draw([[a+.04,yBottom,z],[b-.04,yBottom,z],[b-.04,yTop,z],[a+.04,yTop,z]],s.selected===i?'#f8dda9ae':'#efb77382','#9f6660',s.selected===i?1.2:.65);
  }
  draw([[a,yBottom,z],[a,yTop,z]],null,i%2===0?color:dim,i%2===0?1.35:.65);
  if(i%2===0)text(ctx,P([(a+b)/2,yTop+.12,z]),'M'+(i/2+1),size,'#56353c');
  const edit=s.annotations[i]||'literal';
  for(const [j,d]of c.degrees.entries()){
   const x=a+(b-a)*(j===0?.27:.70);
   if(d==null){text(ctx,P([x,ty(2),z]),'ᴢ',size*1.15,'#59393f');continue;}
   const y=ty(d),r=(b-a)*.108;
   draw([[x-r,y,z],[x-.54*r,y+.117,z],[x+r*.79,y+.08,z],[x+r,y-.028,z],[x+.41*r,y-.116,z],[x-.83*r,y-.083,z]],'#57353e',null);
   draw([[x+r*.8,y+.045,z],[x+r*.8,y+.58,z]],null,'#57353e',1.2);
   if(j===0&&c.type==='dotted')text(ctx,P([x+r*1.65,y-.02,z]),'·',size*1.20,'#442c35',1);
   if(c.type==='equal'||c.type==='dotted'||c.type==='rest')draw([[x+r*.8,y+.58,z],[x+r*1.27,y+.48,z],[x+r*1.4,y+.313,z]],null,'#57353e',1);
  }
  const obs=[s.evidence.support?.i===i?'S':'',s.evidence.scope?.i===i?'L':''].filter(Boolean).join('/');
  const code=edit==='literal'?'':Math.round(MODES[edit].part*100)+'/'+Math.round((1-MODES[edit].part)*100);
  text(ctx,P([(a+b)/2,4.38,z]),[code,obs].filter(Boolean).join(' · ')||('0'+(i+1)).slice(-2),size,edit==='literal'?'#5b4243':'#6d352f',2);
 }
 if(s.frame!=null&&s.frame>=0&&s.frame<n){
  const x=sx(s.frame,n);draw([[x,yBottom,z-.22],[x,yTop,z-.22]],null,'#833d4c',1.85);
 }
}
export function mountHistorical(canvas,choose,source){
 let ctx,bg,bgc;
 try{ctx=canvas.getContext('2d',{alpha:false});bg=canvas.ownerDocument.createElement('canvas');bgc=bg.getContext('2d',{alpha:false});}catch{}
 if(!ctx||!bgc){canvas.dataset.hpRenderer='unavailable';return{available:false,render(){}};}
 const win=canvas.ownerDocument.defaultView;let w=0,h=0,dpr=0,P=historicalProject(1,1),s;
 function repaint(){
  const b=canvas.getBoundingClientRect(),nw=Math.max(1,Math.round(b.width)),nh=Math.max(1,Math.round(b.height)),d=Math.max(1,Math.min(win.devicePixelRatio||1,1.65,1500/nw));
  if(nw!==w||nh!==h||dpr!==d){w=nw;h=nh;dpr=d;P=historicalProject(w,h);bg.width=canvas.width=Math.round(w*d);bg.height=canvas.height=Math.round(h*d);
   ctx.setTransform(d,0,0,d,0,0);bgc.setTransform(d,0,0,d,0,0);room(bgc,P,w,h);}
  ctx.drawImage(bg,0,0,w,h);if(s){marks(ctx,P,w,s);books(ctx,P,w,s);}
 }
 canvas.addEventListener('click',e=>{
  if(!s)return;
  const box=canvas.getBoundingClientRect(),x=e.clientX-box.left,y=e.clientY-box.top;
  const delta=([a,b])=>Math.hypot(a-x,(b-y)*.92);
  const target=[...s.lesson.score.map((_,i)=>({i,d:delta(labMarkPoint(P,i,s.lesson.score.length))})),
   ...bookIds.map(k=>({k,d:delta(labBookPoint(P,k))}))].sort((a,b)=>a.d-b.d)[0];
  if(target?.d<Math.max(20,Math.min(72,w*.105)))target.k?source(target.k):choose(target.i);
 });
 if(typeof win.ResizeObserver==='function')new win.ResizeObserver(repaint).observe(canvas);
 win.addEventListener('resize',repaint);canvas.dataset.hpRenderer='perspective';
 return {available:true,render(state){s=state;repaint();}};
}
