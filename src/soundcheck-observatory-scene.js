import {TRIM_MIN,TRIM_MAX} from './soundcheck-observatory-model.js';
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const unit=a=>a.map(v=>v/Math.hypot(...a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const eye=[3.05,8.25,-17.4],f=unit(sub([0,2.95,5.40],eye)),r=unit(cross([0,1,0],f)),u=cross(f,r);
const trackX=-6.54,trackZ=1.77,trackY=value=>1.28+3.05*(value-TRIM_MIN)/(TRIM_MAX-TRIM_MIN);
const bays={A:{x:.15,z:7.50,ink:'#a5f1e0',rgb:'140,224,205'},B:{x:5.45,z:7.18,ink:'#f6cab3',rgb:'236,164,131'}};
export function soundcheckProject(w,h){
 const scale=Math.min(w*1.13,h*2.38);
 return p=>{const d=sub(p,eye),z=Math.max(.25,dot(d,f));return[w*.50+scale*dot(d,r)/z,h*.487-scale*dot(d,u)/z,z];};
}
export const soundcheckFaderPoint=(P,trim)=>P([trackX,trackY(trim),trackZ-.09]);
const meterZ=(q,d)=>q.z-.80-Math.max(1,d)*.79;
export const soundcheckBayPoint=(P,id,brief)=>{const q=bays[id];return P([q.x,1.57,meterZ(q,brief.bays[id].distance)]);};
function poly(ctx,P,p,fill,ink,k=1){
 const pts=p.map(P);ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(const [x,y]of pts.slice(1))ctx.lineTo(x,y);
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}if(ink){ctx.strokeStyle=ink;ctx.lineWidth=k;ctx.stroke();}
}
function label(ctx,[x,y],s,n,fill,dy=0){
 ctx.fillStyle=fill;ctx.textAlign='center';ctx.font='650 '+n+'px ui-monospace,monospace';ctx.fillText(s,x,y+dy);
}
function glow(ctx,[x,y],rad,c,a){
 const g=ctx.createRadialGradient(x,y,0,x,y,rad);g.addColorStop(0,'rgba('+c+','+a+')');g.addColorStop(1,'rgba('+c+',0)');
 ctx.fillStyle=g;ctx.fillRect(x-rad,y-rad,rad*2,rad*2);
}
function disk(x,y,z,rad){return Array.from({length:29},(_,i)=>{const a=i/29*Math.PI*2;return[x+rad*Math.cos(a),y+rad*Math.sin(a),z];});}
function room(ctx,P,w,h){
 const draw=(p,fill,line,k)=>poly(ctx,P,p,fill,line,k);
 const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,'#1b2b39');g.addColorStop(.58,'#415c70');g.addColorStop(1,'#343e54');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 glow(ctx,[w*.63,h*.27],w*.62,'123,191,205',.24);glow(ctx,[w*.47,h*.73],w*.57,'216,156,122',.12);
 draw([[-17,0,-5],[17,0,-5],[17,0,21],[-17,0,21]],'#49596b','#adbfbe70');
 for(let x=-17;x<=17;x++)draw([[x,.015,-5],[x,.015,21]],null,'#abbfd327',.74);
 for(let z=-5;z<=21;z++)draw([[-17,.019,z],[17,.019,z]],null,'#baced436',.75);
 for(const z of [17,13.4,10.5,8.5]){
  const frame=[[-9.8,0,z],[-9.8,4.9,z],[-8.5,6.33,z],[-3.0,7.28,z],[3,7.28,z],[8.5,6.33,z],[9.8,4.9,z],[9.8,0,z]];
  draw(frame,null,'#3d4f64',Math.max(6,w*.021));draw(frame,null,'#b3c4ca9b',1.16);
  for(const x of [-9.30,9.30]){
   const spot=P([x,3.09,z]);glow(ctx,spot,Math.max(13,w*.038),'175,221,220',.52);
   draw([[x-.051,2.62,z],[x+.057,2.62,z],[x+.057,3.56,z],[x-.051,3.56,z]],'#dfefe4','#9bbfbd');
  }
 }
 for(const id of ['A','B']){
  const b=bays[id],x=b.x,z=b.z,c=b.ink;
  draw([[x-2.35,.034,2.2],[x+2.35,.034,2.2],[x+2.35,.034,10.9],[x-2.35,.034,10.9]],c+'17',c+'6d');
  draw([[x-1.53,.21,z-.22],[x+1.53,.21,z-.22],[x+1.53,.21,z+1.65],[x-1.53,.21,z+1.65]],'#536b77',c+'bd');
  draw([[x-1.53,.21,z-.22],[x+1.53,.21,z-.22],[x+1.53,.02,z-.22],[x-1.53,.02,z-.22]],'#415563',c+'90');
  const shape=[[x-.82, .24,z+.09],[x+.82,.24,z+.09],[x+.82,2.86,z+.09],[x-.82,2.86,z+.09]];
  draw([[x-.82,2.86,z+.09],[x+.82,2.86,z+.09],[x+1.14,3.07,z+.58],[x-.52,3.07,z+.58]],'#5a7783',c+'93');
  draw([[x+.82,.24,z+.09],[x+1.14,.44,z+.58],[x+1.14,3.07,z+.58],[x+.82,2.86,z+.09]],'#364e59',c+'91');
  draw(shape,'#304857',c+'c3',1.3);
  for(const [y,rad]of [[2.18,.27],[1.15,.55]]){
   draw(disk(x,y,z+.06,rad),'#212f40',c+'94',1.1);draw(disk(x,y,z+.051,rad*.51),'#576b7b',c+'66');
  }
  label(ctx,P([x,3.27,z]),'BAY '+id,Math.max(8,Math.min(15,w*.015)),c);
 }
 const lx=trackX;
 const border=[[lx-1.66,.83,trackZ],[lx+1.66,.83,trackZ],[lx+1.66,4.71,trackZ],[lx-1.66,4.71,trackZ]];
 draw(border.map(([x,y,z])=>[x+.21,y+.15,z+.42]),'#536979','#b4bdc6');
 draw(border,'#3a5268','#adc3c9',1.25);
 draw([[lx-.12,trackY(TRIM_MIN),trackZ-.03],[lx+.12,trackY(TRIM_MIN),trackZ-.03],[lx+.12,trackY(TRIM_MAX),trackZ-.03],[lx-.12,trackY(TRIM_MAX),trackZ-.03]],'#243243','#92b7b8',1.0);
 for(let db=TRIM_MIN;db<=0;db+=4){
  const y=trackY(db);draw([[lx-.58,y,trackZ-.05],[lx-.17,y,trackZ-.05]],null,'#baded7',.93);
  label(ctx,P([lx-.87,y,trackZ-.09]),String(db),Math.max(7,Math.min(11,w*.012)),'#cfede7',3);
 }
 const p=P([lx,4.90,trackZ]);label(ctx,p,'DIGITAL TRIM',Math.max(7,Math.min(12,w*.013)),'#e1f2ee');
}
function dynamic(ctx,P,w,s){
 const draw=(p,fill,line,k)=>poly(ctx,P,p,fill,line,k),x=trackX,z=trackZ,y=trackY(s.trim);
 glow(ctx,soundcheckFaderPoint(P,s.trim),Math.max(11,w*.058),'147,223,221',s.playing?.35:.23);
 draw([[x-.57,y-.14,z-.25],[x+.58,y-.14,z-.25],[x+.58,y+.15,z-.25],[x-.57,y+.15,z-.25]],'#698e9c','#c6fff0',1.55);
 draw([[x-.44,y+.044,z-.31],[x+.48,y+.044,z-.31]],null,'#e5fbec',1.7);
 const height=(s.digital.dbfs+50)/50,mx=x+.77;
 const line=Math.max(.04,Math.min(1,height));
 draw([[mx,.99,z-.09],[mx+.35,.99,z-.09],[mx+.35,4.42,z-.09],[mx,4.42,z-.09]],'#2b3b4d','#a8c6c6');
 draw([[mx+.063,1.05,z-.16],[mx+.285,1.05,z-.16],[mx+.285,1.05+line*3.31,z-.16],[mx+.063,1.05+line*3.31,z-.16]],'#89e4cfa8','#b0f6e6');
 label(ctx,P([x, .53,z]),s.digital.dbfs.toFixed(1)+' dBFS PK',Math.max(7,Math.min(13,w*.014)),'#d8fff0',2);
 for(const id of ['A','B']){
  const b=bays[id],active=s.bay===id,met=s.brief.bays[id],c=b.ink,x=b.x,z=meterZ(b,met.distance),rec=s.readings[id];
  const center=soundcheckBayPoint(P,id,s.brief);
  glow(ctx,center,Math.max(12,w*.061),b.rgb,active?.31:.14);
  draw([[x,.05,z],[x,.05,b.z-.16]],null,c+'d0',1.3);
  for(const dx of [-.69,.69])draw([[x,.96,z],[x+dx,.05,z-.37]],null,'#c6d8d8',1.2);
  draw([[x,.96,z],[x,.05,z+.53]],null,'#b4c0ca',1.2);
  draw([[x-.58,1.10,z],[x+.58,1.10,z],[x+.58,2.0,z],[x-.58,2.0,z]],active?'#6a8790':'#506d7f',c,active?1.75:1.1);
  draw([[x-.47,1.38,z-.045],[x+.47,1.38,z-.045],[x+.47,1.86,z-.045],[x-.47,1.86,z-.045]],'#283e49',c+'d9',.9);
  label(ctx,P([x,1.60,z-.09]),rec?rec.level.toFixed(1):'––',Math.max(8,Math.min(13,w*.014)),c,2);
  draw([[x-.064,2,z],[x+.064,2,z],[x+.064,2.31,z],[x-.064,2.31,z]],c,c,1);
  label(ctx,P([x,.25,z-.12]),id+' · SIM',Math.max(7,Math.min(12,w*.013)),c,3);
 }
}
export function mountObservatory(canvas,select,trim){
 let ctx,bg,bgc;
 try{ctx=canvas.getContext('2d',{alpha:false});bg=canvas.ownerDocument.createElement('canvas');bgc=bg.getContext('2d',{alpha:false});}catch{}
 if(!ctx||!bgc){canvas.dataset.scRenderer='unavailable';return{available:false,render(){}};}
 const win=canvas.ownerDocument.defaultView;let w=0,h=0,dpr=0,P=soundcheckProject(1,1),state=null,drag=null;
 function repaint(){
  const b=canvas.getBoundingClientRect(),nw=Math.max(1,Math.round(b.width)),nh=Math.max(1,Math.round(b.height)),d=Math.max(1,Math.min(win.devicePixelRatio||1,1.65,1500/nw));
  if(nw!==w||nh!==h||dpr!==d){
   w=nw;h=nh;dpr=d;P=soundcheckProject(w,h);bg.width=canvas.width=Math.round(w*d);bg.height=canvas.height=Math.round(h*d);
   ctx.setTransform(d,0,0,d,0,0);bgc.setTransform(d,0,0,d,0,0);room(bgc,P,w,h);
  }
  ctx.drawImage(bg,0,0,w,h);if(state)dynamic(ctx,P,w,state);
 }
 const local=e=>{const b=canvas.getBoundingClientRect();return[e.clientX-b.left,e.clientY-b.top];};
 function slide(x,y){
  // Distance to discrete projected trimmings follows the real perspective, not a 2D slider approximation.
  let best=TRIM_MIN,dist=Infinity;
  for(let v=TRIM_MIN;v<=TRIM_MAX;v++){
   const [sx,sy]=soundcheckFaderPoint(P,v),d=Math.hypot(sx-x,sy-y);
   if(d<dist){dist=d;best=v;}
  }
  return {best,dist};
 }
 canvas.addEventListener('pointerdown',e=>{
  if(!state||e.button!==0||e.isPrimary===false)return;
  const [x,y]=local(e),pos=slide(x,y);
  if(pos.dist<Math.max(22,Math.min(49,w*.079))){
   drag=e.pointerId;try{canvas.setPointerCapture(drag);}catch{}
   e.preventDefault();trim(pos.best);return;
  }
  const p=Object.keys(bays).map(id=>{const [a,b]=soundcheckBayPoint(P,id,state.brief);return{id,d:Math.hypot(a-x,b-y)};}).sort((a,b)=>a.d-b.d)[0];
  if(p.d<Math.max(22,Math.min(69,w*.090))){e.preventDefault();select(p.id);}
 });
 canvas.addEventListener('pointermove',e=>{if(e.pointerId===drag){const [x,y]=local(e);trim(slide(x,y).best);}});
 for(const k of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(k,e=>{if(e.pointerId===drag)drag=null;});
 if(typeof win.ResizeObserver==='function')new win.ResizeObserver(repaint).observe(canvas);
 win.addEventListener('resize',repaint);canvas.dataset.scRenderer='perspective';
 return{available:true,render(s){state=s;repaint();}};
}
