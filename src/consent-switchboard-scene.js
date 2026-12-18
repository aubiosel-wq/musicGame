const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const unit=a=>a.map(v=>v/Math.hypot(...a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const eye=[-2.25,11.7,-22],f=unit(sub([0,2,4.1],eye)),r=unit(cross([0,1,0],f)),u=cross(f,r);
function reel(i){return[-6.75+2.7*i,2.27,7.36];}
function dock(i){return[-7.08+3.54*i,1.25,.68];}
export function consentProject(w,h){const scale=Math.min(w*1.30,h*2.9);return p=>{const d=sub(p,eye),z=Math.max(.3,dot(d,f));return[w*.50+scale*dot(d,r)/z,h*.495-scale*dot(d,u)/z,z];};}
export const consentReelPoint=(P,i)=>P(reel(i));
export const consentDockPoint=(P,i)=>P(dock(i));
function poly(c,P,refs,fill,ink,w=1){
 const p=refs.map(P);c.beginPath();c.moveTo(p[0][0],p[0][1]);for(const a of p.slice(1))c.lineTo(a[0],a[1]);
 if(fill){c.closePath();c.fillStyle=fill;c.fill();}if(ink){c.strokeStyle=ink;c.lineWidth=w;c.stroke();}
}
function halo(c,[x,y],radius,rgb,a){const g=c.createRadialGradient(x,y,0,x,y,radius);g.addColorStop(0,'rgba('+rgb+','+a+')');g.addColorStop(1,'rgba('+rgb+',0)');c.fillStyle=g;c.fillRect(x-radius,y-radius,radius*2,radius*2);}
function label(c,[x,y],value,size,ink,dy=0){c.fillStyle=ink;c.textAlign='center';c.font='720 '+size+'px ui-monospace,monospace';c.fillText(value,x,y+dy);}
const disc=(x,y,z,w,h)=>Array.from({length:26},(_,i)=>{const a=i*Math.PI/13;return[x+w*Math.cos(a),y+h*Math.sin(a),z];});
function box(c,P,[x,y,z],w,h,d,front,top,side,ink){
 const a=x-w/2,b=x+w/2,v=y-h/2,t=y+h/2,k=z-d/2,l=z+d/2;
 poly(c,P,[[a,v,k],[a,v,l],[a,t,l],[a,t,k]],side,ink);
 poly(c,P,[[a,t,k],[a,t,l],[b,t,l],[b,t,k]],top,ink);
 poly(c,P,[[a,v,k],[b,v,k],[b,t,k],[a,t,k]],front,ink);
}
function chamber(c,P,w,h){
 const b=(a,f,s,k)=>poly(c,P,a,f,s,k);
 const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#342739');g.addColorStop(.54,'#594050');g.addColorStop(1,'#342939');c.fillStyle=g;c.fillRect(0,0,w,h);
 halo(c,[w*.5,h*.37],w*.51,'182,117,131',.43);
 b([[-20,0,-10],[20,0,-10],[20,0,26],[-20,0,26]],'#473346','#a08589');
 for(let x=-20;x<=20;x+=1.1)b([[x,.013,-10],[x,.013,26]],null,'#e1a8a92e',.8);
 for(let z=-10;z<=26;z+=1.08)b([[-20,.016,z],[20,.016,z]],null,'#d59f9b23',.8);
 for(const z of [22,17.5,12.5,9.9]){
  const a=[[-10,0,z],[-10,5.2,z],[-8.1,7.04,z],[8.1,7.04,z],[10,5.2,z],[10,0,z]];
  b(a,null,'#514052',Math.max(6,w*.017));b(a,null,'#bc90978a',1.65);
  for(const x of [-9.71,9.71]){
   halo(c,P([x,4.42,z]),Math.max(12,w*.05),'240,161,112',.54);
   b([[x-.09,4.06,z],[x+.09,4.06,z],[x+.09,4.80,z],[x-.09,4.80,z]],'#ffe2bd','#d6a485');
  }
 }
 box(c,P,[0,1.28,8.10],17.05,2.47,2.46,'#493847','#755466','#332c40','#ae8491');
 for(let i=-7.62;i<8.0;i+=.58)b([[i,.30,6.86],[i,1.52,6.86]],null,'#ad7a8973',.82);
 box(c,P,[0,.50,1.20],17.80,.89,3.41,'#4b384d','#70596b','#312d3c','#bc9898');
 b([[-8.9,.05,3.06],[8.9,.05,3.06],[8.9,.05,6.74],[-8.9,.05,6.74]],'#47394c','#dbb1a065');
 for(let z=3.45;z<6.6;z+=.69)b([[-8.8,.067,z],[8.8,.067,z]],null,'#b89ba666',.85);
}
const tone=['#e1ad9a','#ccb5de','#b5d6c9','#ecce99','#c6becb'];
function deck(c,P,w,s){
 const b=(a,f,k,n)=>poly(c,P,a,f,k,n),q=Math.max(8,Math.min(14,w*.019)),n=s.routes.length;
 const live=s.picks[s.selected],d=s.routes.indexOf(live),[sx,sy,sz]=reel(s.selected);
 if(d>=0){
  const [x,y,z]=dock(d);
  const ext=[[sx,sy-.69,sz-.24],[sx,.29,sz-1.1],[sx,.17,4.91],[x,.17,4.91],[x,.39,2.48],[x,y-.21,z+.21]];
  b(ext,null,'#432f42',Math.max(3,w*.012));b(ext,null,tone[d],1.9);
  const at=P([x,1.91,z]);halo(c,at,Math.max(13,w*.06),'248,203,146',.39);
  box(c,P,[x,1.93,z+.18],.55,.41,.48,'#b77e75','#e2af9b','#765a64','#ffe0bd');
 }
 for(let i=0;i<s.picks.length;i++){
  const [x,y,z]=reel(i),on=i===s.selected,used=s.routes.indexOf(s.picks[i]);
  if(on)halo(c,P([x,y,z]),Math.max(14,w*.07),'254,190,137',.41);
  box(c,P,[x,y-.24,z+.21],1.95,1.32,1.31,on?'#8e626b':'#725160',on?'#b98179':'#917180','#523d50',on?'#ffdbaf':'#bc96a5');
  b(disc(x,y-.03,z-.48,.49,.47),on?'#eead91':'#a37c86',on?'#ffe1c1':'#d5abc0',1.15);
  b(disc(x,y-.03,z-.498,.11,.11),'#513a4c','#e2b7ad',.9);
  for(let j=0;j<6;j++){const a=j*Math.PI/3;b(disc(x+.30*Math.cos(a),y-.03+.30*Math.sin(a),z-.503,.057,.057),'#523e50',null);}
  if(used>=0)b(disc(x+.67,y-.43,z-.485,.078,.078),tone[used],tone[used]);
  label(c,P([x,y-.63,z-.489]),String(i+1).padStart(2,'0'),q,on?'#fff1cc':'#edd4e0',6);
 }
 for(let i=0;i<n;i++){
  const [x,y,z]=dock(i),on=d===i;
  box(c,P,[x,y-.10,z+.31],2.76,1.17,1.18,on?'#825a68':'#634b63',on?'#b28687':'#856979','#433448',on?tone[i]:'#ab889c');
  b([[x-.98,y-.18,z-.302],[x+.98,y-.18,z-.302],[x+.98,y+.14,z-.302],[x-.98,y+.14,z-.302]],'#3f3145',tone[i],1.4);
  label(c,P([x,y,z-.33]),String(i+1),q,tone[i],3);
  if(w>=470)label(c,P([x,y-.36,z-.36]),s.names[i],q*.78,'#f1dce4',6);
  let a=0;for(const used of s.picks)if(s.routes.indexOf(used)===i){
   const t=x-.88+a*.29;a++;b(disc(t,y+.34,z-.30,.074,.062),tone[i],null);
  }
 }
}
export function mountConsentSwitchboard(canvas,action){
 let c,bg,bgc;
 try{c=canvas.getContext('2d',{alpha:false});bg=canvas.ownerDocument.createElement('canvas');bgc=bg.getContext('2d',{alpha:false});}catch{}
 if(!c||!bgc){canvas.dataset.csRenderer='unavailable';return {available:false,render(){}};}
 const win=canvas.ownerDocument.defaultView;let w=0,h=0,d=0,P=consentProject(1,1),s=null;
 function paint(){
  const q=canvas.getBoundingClientRect(),x=Math.max(1,Math.round(q.width)),y=Math.max(1,Math.round(q.height)),p=Math.max(1,Math.min(win.devicePixelRatio||1,1.7,1440/x));
  if(w!==x||h!==y||p!==d){w=x;h=y;d=p;P=consentProject(w,h);bg.width=canvas.width=Math.round(w*d);bg.height=canvas.height=Math.round(h*d);c.setTransform(d,0,0,d,0,0);bgc.setTransform(d,0,0,d,0,0);chamber(bgc,P,w,h);}
  c.drawImage(bg,0,0,w,h);if(s)deck(c,P,w,s);
 }
 canvas.addEventListener('pointerup',e=>{
  if(!s||e.button!==0||e.isPrimary===false)return;
  const q=canvas.getBoundingClientRect(),x=e.clientX-q.left,y=e.clientY-q.top,dist=([a,b])=>Math.hypot(x-a,y-b);
  const cs=[...s.picks.map((v,i)=>({kind:'reel',i,d:dist(consentReelPoint(P,i))})),...s.routes.map((v,i)=>({kind:'dock',i,d:dist(consentDockPoint(P,i))}))];
  cs.sort((a,b)=>a.d-b.d);if(cs[0].d<Math.max(12,Math.min(34,w*.045))){e.preventDefault();action(cs[0]);}
 });
 if(typeof win.ResizeObserver==='function')new win.ResizeObserver(paint).observe(canvas);
 win.addEventListener('resize',paint);canvas.dataset.csRenderer='perspective';
 return{available:true,render(data){s=data;paint();}};
}
