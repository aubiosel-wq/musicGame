const subtract=(a,b)=>a.map((v,i)=>v-b[i]);
const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const normalize=v=>v.map(n=>n/Math.hypot(...v));
const eye=[3.5,7.2,-15.9],view=normalize(subtract([0,2,5.6],eye)),right=normalize(cross([0,1,0],view)),up=cross(view,right);
export function vaultCamera(w,h){
 const f=Math.min(w*1.24,h*2.8);
 return point=>{const v=subtract(point,eye),z=Math.max(.25,dot(v,view));return[w*.51+f*dot(v,right)/z,h*.49-f*dot(v,up)/z,z];};
}
const station=i=>[(i%3-1)*4.0,1.62,i<3?7.28:2.28];
export const cardPoint=(P,i)=>P(station(i));
function draw(ctx,points,fill,stroke,width=1){
 ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);for(const [x,y] of points.slice(1))ctx.lineTo(x,y);
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function glow(ctx,[x,y],r,rgb,a){
 const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba('+rgb+','+a+')');g.addColorStop(1,'rgba('+rgb+',0)');
 ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
}
function box(ctx,P,x,y,z,w,h,dep,colors){
 const l=x-w/2,r=x+w/2,n=z-dep/2,f=z+dep/2,t=y+h,s=(a,c)=>draw(ctx,a.map(P),c,'#e3b6a139',.77);
 s([[l,t,n],[r,t,n],[r,t,f],[l,t,f]],colors[0]);
 s([[l,y,n],[r,y,n],[r,t,n],[l,t,n]],colors[1]);
 if(x>0)s([[l,y,f],[l,y,n],[l,t,n],[l,t,f]],colors[2]);
 else s([[r,y,n],[r,y,f],[r,t,f],[r,t,n]],colors[2]);
}
function chamber(ctx,P,w,h){
 const s=(a,c,i,k)=>draw(ctx,a.map(P),c,i,k),b=(...a)=>box(ctx,P,...a);
 const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,'#271f38');g.addColorStop(.51,'#4d414e');g.addColorStop(1,'#20192d');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 glow(ctx,[w*.52,h*.45],w*.56,'207,148,108',.21);
 s([[-11,0,-1],[11,0,-1],[11,0,17],[-11,0,17]],'#46363d','#ad82865d',.8);
 for(let x=-11;x<12;x++)s([[x,.024,-2],[x,.024,17]],null,'#e6c2a835',.7);
 for(let z=0;z<18;z++)s([[-11,.025,z],[11,.025,z]],null,'#d9a9aa27',.7);
 s([[-10,0,15],[10,0,15],[10,7.5,15],[-10,7.5,15]],'#3e3246','#c78f9e42');
 for(let x=-9.6;x<10;x+=1.7){
  b(x,.13,14.6,1.51,6.8,.5,['#6a4b57','#543a48','#2f2639']);
  for(let y=.42;y<6.6;y+=.65){
   b(x,y,14.14,1.28,.08,.41,['#b39978','#674d51','#493647']);
   for(let j=0;j<9;j++)b(x-.54+j*.133,y+.11,14.19,.102,.39+(j%3)*.046,.24,
    [ ['#a2826e','#785660','#4b3745'],['#977788','#69596a','#433349'],['#8c866d','#555141','#403241'] ][(j+Math.round(x*10)+30)%3]??['#8c866d','#555141','#403241']);
  }
 }
 for(const z of [4.5,10.2]){
  const all=Array.from({length:21},(_,i)=>{const v=Math.PI-i*Math.PI/20;return[9.9*Math.cos(v),4.2+3.9*Math.sin(v),z];});
  const shapes=[[-9.9,0,z],...all,[9.9,0,z]];
  s(shapes,null,'#392941',w*.013);s(shapes,null,'#ba889786',1.35);
  for(const x of [-8.8,8.8])glow(ctx,P([x,2.8,z]),w*.046,'255,171,126',.59);
 }
 for(let z=0;z<14;z+=1.4)for(const x of [-7.3,7.3]){
  glow(ctx,P([x,.12,z]),Math.max(8,w*.020),'255,177,143',.36);
 }
}
function exhibit(ctx,P,w,state){
 const candidates=state.packet.candidates, hits=[];
 const paintOrder=[0,1,2,3,4,5];
 for(const i of paintOrder){
  const [x,y,z]=station(i),card=candidates[i];
  const active=state.active===card.id,c=''+(active?'#ffdb9d':'#ac8b9a');
  box(ctx,P,x,.0,z,2.82,.96,1.52,['#79646b','#483744','#382f40']);
  box(ctx,P,x,.92,z,2.69,.10,1.43,['#b18b7a','#675049','#4e3a49']);
  const quad=[[x-1.12,1.14,z],[x+1.12,1.14,z],[x+1.12,2.10,z+.47],[x-1.12,2.10,z+.47]].map(P);
  if(active)glow(ctx,cardPoint(P,i),w*.067,'255,194,132',.46);
  draw(ctx,quad,active?'#5c4b56':'#4b3f54',c,active?2.0:1.1);
  const [u,v]=P([x,1.75,z+.27]);
  ctx.textAlign='center';ctx.fillStyle=active?'#ffe6c5':'#dfcabc';ctx.font=Math.max(8,Math.min(12,w*.014))+'px ui-monospace,monospace';
  ctx.fillText(String(i+1).padStart(2,'0')+' / '+(card.type==='audio'?'AUDIO':'PAGE'),u,v);
  if(w>430){ctx.fillStyle='#ecc09e';ctx.font='10px ui-monospace,monospace';ctx.fillText(card.date,u,v+15);}
  hits.push({id:card.id,p:[u,v],width:Math.max(18,Math.abs(quad[1][0]-quad[0][0])*.58),height:Math.max(12,Math.abs(quad[3][1]-quad[0][1])*.9)});
 }
 return hits;
}
export function mountVault(canvas,onCard){
 let ctx,bg,bgc;
 try{ctx=canvas.getContext('2d',{alpha:false});bg=canvas.ownerDocument.createElement('canvas');bgc=bg.getContext('2d',{alpha:false});}catch{}
 if(!ctx||!bgc){canvas.dataset.evRenderer='unavailable';return{available:false,render(){},dispose(){}};}
 const win=canvas.ownerDocument.defaultView;
 let state=null,w=0,h=0,ratio=1,project=vaultCamera(1,1),hits=[];
 const render=()=>{
  if(!state)return;
  const r=canvas.getBoundingClientRect(),nw=Math.max(1,Math.round(r.width)),nh=Math.max(1,Math.round(r.height)),nr=Math.max(1,Math.min(win.devicePixelRatio||1,1.7,1460/nw));
  if(nw!==w||nh!==h||nr!==ratio){w=nw;h=nh;ratio=nr;project=vaultCamera(w,h);bg.width=canvas.width=w*ratio;bg.height=canvas.height=h*ratio;ctx.setTransform(ratio,0,0,ratio,0,0);bgc.setTransform(ratio,0,0,ratio,0,0);chamber(bgc,project,w,h);}
  ctx.drawImage(bg,0,0,w,h);hits=exhibit(ctx,project,w,state);
 };
 const click=(event)=>{
  if(event.button!==0||event.isPrimary===false)return;
  const r=canvas.getBoundingClientRect(),x=event.clientX-r.left,y=event.clientY-r.top;
  const match=hits.map(item=>({item,dist:Math.hypot((x-item.p[0])/item.width,(y-item.p[1])/item.height)})).sort((a,b)=>a.dist-b.dist)[0];
  if(match&&match.dist<=1.23)onCard(match.item.id);
 };
 const observer=win.ResizeObserver?new win.ResizeObserver(render):null;observer?.observe(canvas);if(!observer)win.addEventListener('resize',render);
 canvas.addEventListener('pointerdown',click);canvas.dataset.evRenderer='perspective';
 return{available:true,render(next){state=next;render();},dispose(){observer?.disconnect();if(!observer)win.removeEventListener('resize',render);canvas.removeEventListener('pointerdown',click);}};
}
