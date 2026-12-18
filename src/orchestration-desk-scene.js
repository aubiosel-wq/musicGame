import {INSTRUMENT_IDS,INSTRUMENTS,ROLE_IDS,ROLES} from './orchestration-desk-model.js';
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),sub=(a,b)=>a.map((v,i)=>v-b[i]);
const norm=a=>a.map(x=>x/Math.hypot(...a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const eye=[3.15,7.35,-15.9],forward=norm(sub([0,3.15,3.1],eye)),right=norm(cross([0,1,0],forward)),up=cross(forward,right);
const podium={clarinet:[-5.45,.36,-.35],horn:[-1.95,.36,-.7],viola:[1.65,.36,-.73],bassoon:[5.28,.36,-.06]};
const noteX=t=>-6.15+t*1.53,noteY=n=>1.84+(n-24)*.079,zScore=6.05;
const colors=Object.fromEntries(INSTRUMENT_IDS.map(k=>[k,INSTRUMENTS[k].color]));
export function orchestrationProject(w,h){
 const scale=Math.min(w*1.20,h*2.00);
 return x=>{const v=sub(x,eye),depth=Math.max(.2,dot(v,forward));return[w*.50+scale*dot(v,right)/depth,h*.503-scale*dot(v,up)/depth,depth];};
}
export const deskSeatPoint=(project,id)=>{const [x,y,z]=podium[id];return project([x,y+.8,z]);};
function path(ctx,pts,fill,ink,width=1){
 ctx.beginPath();ctx.moveTo(...pts[0].slice(0,2));for(const p of pts.slice(1))ctx.lineTo(...p.slice(0,2));
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}if(ink){ctx.strokeStyle=ink;ctx.lineWidth=width;ctx.stroke();}
}
const poly=(ctx,P,p,f,i,k)=>path(ctx,p.map(P),f,i,k);
function glow(ctx,x,y,r,c,a){
 const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba('+c+','+a+')');g.addColorStop(1,'rgba('+c+',0)');
 ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
}
function label(ctx,x,y,name,size,ink,align='center'){
 ctx.fillStyle=ink;ctx.textAlign=align;ctx.font='600 '+size+'px ui-monospace,monospace';ctx.fillText(name,x,y);
}
function frame(ctx,P,w,h){
 const draw=(p,f,i,k)=>poly(ctx,P,p,f,i,k);
 const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#292132');sky.addColorStop(.54,'#343647');sky.addColorStop(1,'#27252e');
 ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);glow(ctx,w*.48,h*.34,w*.63,'214,146,105',.22);
 draw([[-14,0,-5],[14,0,-5],[14,0,17],[-14,0,17]],'#3b3844','#827081ae');
 for(let x=-14;x<=14;x++)draw([[x,.01,-5],[x,.01,17]],null,'#b5a0a82d');
 for(let z=-5;z<=17;z++)draw([[-14,.01,z],[14,.01,z]],null,'#b8a9aa2e');
 for(const z of [14.8,11.2,7.8]){
  const arch=[[-9.5,0,z],...Array.from({length:31},(_,i)=>{const a=Math.PI*(1-i/30);return[9.5*Math.cos(a),4.1+4.8*Math.sin(a),z];}),[9.5,0,z]];
  draw(arch,null,'#352f3e',w*.021);draw(arch,null,'#88748b',1.12);
  for(const x of [-9.18,9.18]){
   const [sx,sy]=P([x,3.34,z]);glow(ctx,sx,sy,Math.max(13,w*.042),'255,184,107',.50);
   const [lx,ly]=P([x,3.05,z]);path(ctx,[[sx,sy-5],[sx-2,sy+2],[lx,ly+1],[sx+3,sy+2]],'#ffdb9e','#ffdeae');
  }
 }
 const frameBounds=[[-6.4,noteY(24),zScore],[6.42,noteY(24),zScore],[6.42,noteY(98),zScore],[-6.4,noteY(98),zScore]];
 draw(frameBounds,'#272831e8','#c4a1a1bc',1.4);
 draw([[-6.4,noteY(98),zScore],[6.42,noteY(98),zScore],[6.44,noteY(99.4),zScore+.36],[-6.37,noteY(99.4),zScore+.36]],'#756170','#c2a4a3b0');
 for(let n=24;n<=96;n+=3){
  const y=noteY(n);draw([[-6.38,y,zScore],[6.4,y,zScore]],null,n%12===0?'#dbc5c969':'#dbc5c92a',n%12===0?1:.6);
  if(n%12===0){const q=P([-6.39,y,zScore]);label(ctx,q[0]-4,q[1]+2,'C'+(n/12-1),Math.max(7,w*.010),'#efd0ce','right');}
 }
 for(let i=0;i<=16;i++){
  const x=noteX(i/2);draw([[x,noteY(24),zScore],[x,noteY(98),zScore]],null,i%2===0?'#d9bac85a':'#d9bac829',i%2===0?1:.55);
  if(i<16&&i%2===0){const q=P([x+.1,noteY(98)+.17,zScore]);label(ctx,q[0],q[1]+4,String(1+i/2),Math.max(7,w*.010),'#ffdbb8');}
 }
 for(const k of INSTRUMENT_IDS){
  const [x,,z]=podium[k];
  draw([[x-1.43,.01,z-.6],[x+1.43,.01,z-.6],[x+1.43,.01,z+1.7],[x-1.43,.01,z+1.7]],'#302b3b','#a392a44f',1);
 }
}
function tube(ctx,P,coords,color,s){
 const pts=coords.map(P);
 path(ctx,pts,null,'#1a1824',s+3);path(ctx,pts,null,color,s);path(ctx,pts.map(([x,y])=>[x-.45,y-.53]),null,'#fff1cc70',Math.max(.6,s*.18));
}
function icon(ctx,P,k,x,y,z,s){
 const p=(a,b,c=0)=>[x+a,y+b,z+c],g=colors[k];
 if(k==='clarinet'||k==='bassoon'){
  const b=k==='bassoon',shape=b?[p(-.68,.15),p(-.34,.62),p(.31,1.50),p(.50,1.52),p(.61,1.42),p(-.16,.30),p(-.32,.19)]:[p(-.56,.07),p(-.33,.41),p(.32,1.37),p(.47,1.51)];
  tube(ctx,P,shape,g,s*(b?.98:.73));poly(ctx,P,[p(-.67,.08),p(-.43,.01),p(-.33,.23),p(-.51,.32)],g,'#27202d');
  for(let i=0;i<4;i++){const [X,Y]=P(p(-.33+i*.17,.47+i*.23));ctx.fillStyle='#ffe5b4';ctx.beginPath();ctx.arc(X-1,Y,Math.max(.9,s*.22),0,Math.PI*2);ctx.fill();}
 }else if(k==='horn'){
  const coil=Array.from({length:46},(_,i)=>{const a=-.75+i/45*Math.PI*3.6,r=.15+i/45*.44;return p(-.10+r*Math.cos(a),.68+r*Math.sin(a),.015*i);});
  const tail=coil[45];tube(ctx,P,[...coil,p(.50,1.21,tail[2]),p(.70,1.12,tail[2]),p(.84,.92,tail[2])],g,s*.72);
  poly(ctx,P,[p(.63,1.02,.68),p(.89,1.20,.67),p(1.00,.82,.67),p(.78,.79,.72)],'#d59258',g,1.4);
 }else{
  const outline=[[-.26,.08],[-.50,.20],[-.55,.38],[-.46,.61],[-.27,.68],[-.35,.83],[-.32,1.02],[-.18,1.09],[-.01,.99],[.17,1.09],[.32,1.01],[.32,.84],[.24,.68],[.44,.61],[.50,.37],[.45,.19],[.24,.08]].map(([a,b])=>p(a,b));
  poly(ctx,P,outline.map(([a,b,c])=>[a+.08,b-.065,c+.17]),'#a65e8f','#f2a9cd86');
  poly(ctx,P,outline,'#865679',g,1.5);
  tube(ctx,P,[p(-.02,.23),p(0,.49),p(.035,1.22),p(.045,1.59)],g,s*.51);
  tube(ctx,P,[p(-.65,.55,.07),p(.61,.47,.07)],'#fbd2a5',s*.20);
 }
}
function drawSeat(ctx,P,w,k,state){
 const [x,y,z]=podium[k],c=colors[k],f=(a,b,d=0)=>[x+a,y+b,z+d];
 const roles=ROLE_IDS.filter(r=>state?.score[r].inst===k);
 const selected=roles.includes(state?.selected);
 const rgb=k==='horn'?'243,170,101':k==='bassoon'?'156,175,255':k==='viola'?'230,144,198':'129,228,199';
 const [sx,sy]=deskSeatPoint(P,k);glow(ctx,sx,sy,Math.max(17,w*.078),rgb,selected?.36:.17);
 poly(ctx,P,[f(-1.32,-.05,-.49),f(1.32,-.05,-.49),f(1.32,-.31,-.49),f(-1.32,-.31,-.49)],'#4a3b49',c+(selected?'bc':'53'),1.25);
 poly(ctx,P,[f(1.32,-.05,-.49),f(1.32,-.05,1.58),f(1.32,-.31,1.58),f(1.32,-.31,-.49)],'#3f3544',c+'56');
 poly(ctx,P,[f(-1.32,-.05,-.49),f(1.32,-.05,-.49),f(1.32,-.05,1.58),f(-1.32,-.05,1.58)],selected?'#756070':'#5d5260',c+(selected?'e1':'76'),1.3);
 if(state?.frame!=null&&state.audition?.some(e=>e.inst===k&&e.playable&&state.frame>=e.at&&state.frame<e.at+e.sound+e.release)){
  poly(ctx,P,[f(-1.23,-.023,-.37),f(1.23,-.023,-.37),f(1.23,-.023,1.46),f(-1.23,-.023,1.46)],c+'3f',c,1.6);
 }
 icon(ctx,P,k,x,y+.05,z+.37,Math.max(2,w*.0062));
 const q=P(f(0,-.03,-.61));label(ctx,q[0],q[1]+5,INSTRUMENTS[k].short,Math.max(8,Math.min(12,w*.015)),c);
 if(roles.length){const m=P(f(0,1.76,.59));label(ctx,m[0],m[1]-2,roles.map(r=>ROLES[r].en).join(' + '),Math.max(7,Math.min(11,w*.013)),selected?'#ffead2':'#ecd9df');}
}
function route(ctx,P,w,state){
 for(const role of ROLE_IDS){
  const events=state.parts[role],color=ROLES[role].color,active=state.selected===role,z=zScore-.058;
  if(!events.length)continue;
  const line=events.map(e=>[noteX(e.beat)+.05,noteY(e.pitch),z]);
  ctx.setLineDash(active?[5,3]:[2,3]);poly(ctx,P,line,null,color+(active?'9f':'6f'),active?1.4:1);
  const seat=podium[state.score[role].inst];
  if(active)poly(ctx,P,[[seat[0],seat[1]+1.22,seat[2]+.50],[seat[0],1.15,4.55],[line[0][0],1.35,5.62],line[0]],null,color+'71',1.34);
  ctx.setLineDash([]);
  for(const e of events){
   const x=noteX(e.beat)+.055,end=noteX(e.beat+e.sound*state.bpm/60)-.04,y=noteY(e.pitch),r=.061;
   const notesY=[y-r,y+r],p=[x,y,z];
   if(e.playable){
    poly(ctx,P,[[x,notesY[0],z],[end,notesY[0],z],[end,notesY[1],z],[x,notesY[1],z]],color+(active?'e8':'9d'),color,active?1.1:.62);
    poly(ctx,P,[[x,notesY[1],z],[end,notesY[1],z],[end,notesY[1],z+.17],[x,notesY[1],z+.17]],color+'51',color+'ab',.66);
   }else{
    const ink='#ffc1bd',q=P(p);
    path(ctx,[[q[0]-3,q[1]-3],[q[0]+3,q[1]+3]],null,ink,1.4);path(ctx,[[q[0]-3,q[1]+3],[q[0]+3,q[1]-3]],null,ink,1.4);
   }
  }
 }
 if(state.frame!=null){
  const x=noteX(state.frame*state.bpm/60);if(x>=noteX(0)&&x<noteX(8))poly(ctx,P,[[x,noteY(24),zScore-.19],[x,noteY(98),zScore-.19]],null,'#ffebae',1.6);
 }
}
export function mountDesk(canvas,select){
 let ctx,bg,bgc;
 try{ctx=canvas.getContext('2d',{alpha:false});bg=canvas.ownerDocument.createElement('canvas');bgc=bg.getContext('2d',{alpha:false});}catch{}
 if(!ctx||!bgc){canvas.dataset.odRenderer='unavailable';return {available:false,render(){},dispose(){}};}
 const win=canvas.ownerDocument.defaultView;let w=0,h=0,dpr=0,P=orchestrationProject(1,1),state=null;
 function repaint(){
  const r=canvas.getBoundingClientRect(),nw=Math.max(1,Math.round(r.width)),nh=Math.max(1,Math.round(r.height)),ratio=Math.max(1,Math.min(win.devicePixelRatio||1,1.65,1500/nw));
  if(nw!==w||nh!==h||dpr!==ratio){
   w=nw;h=nh;dpr=ratio;P=orchestrationProject(w,h);bg.width=canvas.width=Math.round(w*dpr);bg.height=canvas.height=Math.round(h*dpr);
   ctx.setTransform(dpr,0,0,dpr,0,0);bgc.setTransform(dpr,0,0,dpr,0,0);frame(bgc,P,w,h);
  }
  ctx.drawImage(bg,0,0,w,h);if(state)route(ctx,P,w,state);
  for(const k of [...INSTRUMENT_IDS].sort((a,b)=>P(podium[b])[2]-P(podium[a])[2]))drawSeat(ctx,P,w,k,state);
 }
 function click(e){
  const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
  const p=INSTRUMENT_IDS.map(k=>{const q=deskSeatPoint(P,k);return {k,d:Math.hypot((q[0]-x)*.86,q[1]-y)};}).sort((a,b)=>a.d-b.d)[0];
  if(p.d<Math.max(19,Math.min(68,w*.092)))select(p.k);
 }
 const ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(repaint):null;
 ro?.observe(canvas);win.addEventListener('resize',repaint);canvas.addEventListener('click',click);canvas.dataset.odRenderer='ready';
 return {available:true,render(next){state=next;repaint();},dispose(){ro?.disconnect();win.removeEventListener('resize',repaint);canvas.removeEventListener('click',click);}};
}
