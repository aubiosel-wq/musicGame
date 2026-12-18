const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const unit=a=>a.map(v=>v/Math.hypot(...a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const eye=[2.15,7.81,-16.7],n=unit(sub([0,3.25,5.35],eye)),r=unit(cross([0,1,0],n)),u=cross(n,r);
const pods={cue:{x:0,z:4.80,light:'143,229,223',ink:'#b8f0e1',l:'I / CONTEXT'},tonic:{x:-4.92,z:3.46,light:'148,190,245',ink:'#bedbff',l:'II / TONIC'},motif:{x:4.92,z:3.46,light:'205,172,240',ink:'#efd2f6',l:'III / MOTIF'}};
export function hearingProject(w,h){
 const s=Math.min(w*1.16,h*2.60);
 return p=>{const d=sub(p,eye),z=Math.max(.27,dot(d,n));return[w*.50+s*dot(d,r)/z,h*.505-s*dot(d,u)/z,z];};
}
export const hearingPodPoint=(P,id)=>P([pods[id].x,1.14,pods[id].z]);
function draw(ctx,P,p,f,c,k=1){
 const pts=p.map(P);ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);
 for(const [x,y]of pts.slice(1))ctx.lineTo(x,y);
 if(f){ctx.closePath();ctx.fillStyle=f;ctx.fill();}if(c){ctx.strokeStyle=c;ctx.lineWidth=k;ctx.stroke();}
}
function label(ctx,[x,y],s,n,ink,dy=0){ctx.fillStyle=ink;ctx.textAlign='center';ctx.font='650 '+n+'px ui-monospace,monospace';ctx.fillText(s,x,y+dy);}
function glow(ctx,[x,y],rad,c,a){
 const g=ctx.createRadialGradient(x,y,0,x,y,rad);g.addColorStop(0,'rgba('+c+','+a+')');g.addColorStop(1,'rgba('+c+',0)');
 ctx.fillStyle=g;ctx.fillRect(x-rad,y-rad,rad*2,rad*2);
}
const arch=(cx,z,scale)=>[[cx-7.9*scale,0,z],...Array.from({length:37},(_,i)=>{const a=Math.PI*(1-i/36);return[cx+7.9*scale*Math.cos(a),3.1*scale+4.55*scale*Math.sin(a),z];}),[cx+7.9*scale,0,z]];
function room(ctx,P,w,h){
 const b=(p,f,c,k)=>draw(ctx,P,p,f,c,k);
 const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,'#262945');g.addColorStop(.50,'#465973');g.addColorStop(1,'#343e58');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 glow(ctx,[w*.47,h*.40],w*.55,'164,203,233',.27);glow(ctx,[w*.65,h*.30],w*.37,'190,155,220',.15);
 b([[-13,0,-6],[13,0,-6],[13,0,20],[-13,0,20]],'#454b65','#a6b6cdad',1);
 for(let x=-13;x<14;x++)b([[x,.020,-6],[x,.020,20]],null,x%2===0?'#c8d4ed3b':'#c8d4ed21',.78);
 for(let z=-6;z<21;z++)b([[-13,.025,z],[13,.025,z]],null,'#c8d4ed28',.75);
 // A silent corridor has no positions, pitches, timing markers or lights linked to hidden notes.
 for(const z of [18.6,15.2,11.65,8.7,6.29]){
  const a=arch(0,z,z===18.6?.72:1);
  if(z===18.6){
   b(a,'#303950','#a4c8e1a0',1.2);
   const whole=[[-3.0,.04,z-.4],[-3.0,4.02,z-.4],[-1.85,5.68,z-.4],[0,6.11,z-.4],[1.85,5.68,z-.4],[3.0,4.02,z-.4],[3.0,.04,z-.4]];
   b(whole,'#415771','#a5c9e19d',1.2);
   for(let x=-2.2;x<=2.2;x+=.55)b([[x,.05,z-.43],[x,5.36+(2.2-Math.abs(x))*.26,z-.43]],null,'#a4bed67b',.85);
  }
  b(a,null,'#3b465f',Math.max(6,w*.021));b(a,null,'#b6c1e7b4',1.30);
  for(const x of [-7.42,7.42]){
   const p=P([x,2.51,z]);glow(ctx,p,w*.039,'197,191,253',.56);
   b([[x-.063,2.15,z],[x+.064,2.15,z],[x+.064,2.82,z],[x-.063,2.82,z]],'#ead8fb','#c9b9f6');
  }
 }
 const rug=[[-7.1,.041,.68],[7.1,.041,.68],[6.55,.041,7.83],[-6.55,.041,7.83]];
 b(rug,'#524f697f','#bcafc260',1.12);
 for(const x of [-6.25,6.25])b([[x,.045,1.0],[x*.95,.045,7.19]],null,'#e3c6d178',1.3);
}
function stone(ctx,P,w,id,s){
 const {x,z,ink,l,light}=pods[id],selected=s.active===id;
 const p=(a,b,c=0)=>[x+a,b,z+c],q=(a,f,c,k)=>draw(ctx,P,a,f,c,k);
 glow(ctx,hearingPodPoint(P,id),Math.max(15,w*.076),light,selected?.31:.17);
 q([p(-1.47,.25,-.91),p(1.47,.25,-.91),p(1.47,.02,-.91),p(-1.47,.02,-.91)],'#455166',ink+'85');
 q([p(1.47,.25,-.91),p(1.47,.25,1.22),p(1.47,.02,1.22),p(1.47,.02,-.91)],'#414d65',ink+'6a');
 q([p(-1.47,.25,-.91),p(1.47,.25,-.91),p(1.47,.25,1.22),p(-1.47,.25,1.22)],selected?'#748496':'#5d6e87',ink+(selected?'ee':'95'),1.22);
 const front=[p(-.79,.45,-.21),p(.79,.45,-.21),p(.79,1.67,.48),p(-.79,1.67,.48)];
 q(front,selected?'#687e98':'#4f5f83',ink,1.32);
 if(id==='cue'){
  const t=Array.from({length:19},(_,i)=>{const a=Math.PI*i/18;return p(.43*Math.cos(a),.86+.45*Math.sin(a),.03+.18*Math.sin(a));});
  q(t,null,ink,2.12);
  q([p(-.42,.84,.03),p(-.42,.67,.03),p(.43,.67,.03),p(.43,.84,.03)],null,ink,1.15);
 }else if(id==='tonic'){
  q([p(0,1.38,.20),p(.32,1.02,.103),p(0,.67,-.04),p(-.32,1.02,.103)],ink+'69',ink,1.71);
 }else{
  for(let j=0;j<4;j++)q([p(-.51+j*.27,.74,.015),p(-.34+j*.27,.74,.015),p(-.34+j*.27,.96+.16*(j%2),.11),p(-.51+j*.27,.96+.16*(j%2),.11)],ink+'93',ink);
 }
 label(ctx,P(p(0,.17,-.98)),l,Math.max(7,Math.min(12,w*.014)),ink,2);
}
export function mountHearing(canvas,invoke){
 let ctx,bg,bgc;
 try{ctx=canvas.getContext('2d',{alpha:false});bg=canvas.ownerDocument.createElement('canvas');bgc=bg.getContext('2d',{alpha:false});}catch{}
 if(!ctx||!bgc){canvas.dataset.ihRenderer='unavailable';return{available:false,render(){}};}
 const win=canvas.ownerDocument.defaultView;
 let w=0,h=0,dpr=0,P=hearingProject(1,1),state;
 function paint(){
  const box=canvas.getBoundingClientRect(),nw=Math.max(1,Math.round(box.width)),nh=Math.max(1,Math.round(box.height)),d=Math.max(1,Math.min(win.devicePixelRatio||1,1.65,1500/nw));
  if(nw!==w||nh!==h||dpr!==d){
   w=nw;h=nh;dpr=d;P=hearingProject(w,h);bg.width=canvas.width=Math.round(w*d);bg.height=canvas.height=Math.round(h*d);
   ctx.setTransform(d,0,0,d,0,0);bgc.setTransform(d,0,0,d,0,0);room(bgc,P,w,h);
  }
  ctx.drawImage(bg,0,0,w,h);
  if(state)for(const id of Object.keys(pods).sort((a,b)=>pods[b].z-pods[a].z))stone(ctx,P,w,id,state);
 }
 canvas.addEventListener('click',e=>{
  const box=canvas.getBoundingClientRect(),x=e.clientX-box.left,y=e.clientY-box.top;
  const hit=Object.keys(pods).map(id=>{const [a,b]=hearingPodPoint(P,id);return{id,d:Math.hypot(x-a,(y-b)*.89)};}).sort((a,b)=>a.d-b.d)[0];
  if(hit.d<Math.max(23,Math.min(w*.111,65)))invoke(hit.id);
 });
 if(typeof win.ResizeObserver==='function')new win.ResizeObserver(paint).observe(canvas);
 win.addEventListener('resize',paint);canvas.dataset.ihRenderer='perspective';
 return{available:true,render(s){state=s;paint();}};
}
