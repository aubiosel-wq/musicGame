const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const norm=a=>a.map(v=>v/Math.hypot(...a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const eye=[1.9,11.5,-21.0],f=norm(sub([0,1.7,4.35],eye)),r=norm(cross([0,1,0],f)),u=cross(f,r);
const wall='#405962',pale='#b8d7d2',brass='#dfad70',teal='#9bddda';
const edge=b=>-7.2+3.6*b,Y=1.46,deck=5.1;
const track=(beat,d)=>[edge(beat)+d*3.6,Y+.18,deck];
const control=(beat,n)=>[edge(beat)+.53+(n-1)*.82,.96,1.38];
export function pulseProject(w,h){
 const scale=Math.min(w*1.30,h*2.87);
 return p=>{const d=sub(p,eye),z=Math.max(.2,dot(d,f));return[w*.50+scale*dot(d,r)/z,h*.51-scale*dot(d,u)/z,z];};
}
export const pulseStrikePoint=(P,b,j,n)=>P(track(b,j/n));
export const pulseSizePoint=(P,b,n)=>P(control(b,n));
function poly(ctx,P,a,fill,stroke,width=1){
 const p=a.map(P);ctx.beginPath();ctx.moveTo(p[0][0],p[0][1]);for(const [x,y]of p.slice(1))ctx.lineTo(x,y);
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function circle(x,y,z,rx,rz=rx){
 return Array.from({length:24},(_,i)=>{const a=i*Math.PI/12;return[x+rx*Math.cos(a),y,z+rz*Math.sin(a)];});
}
function label(ctx,[x,y],value,size,ink,offset=0){
 ctx.fillStyle=ink;ctx.textAlign='center';ctx.font='650 '+size+'px ui-monospace,monospace';ctx.fillText(value,x,y+offset);
}
function glow(ctx,[x,y],radius,rgb,alpha){
 const g=ctx.createRadialGradient(x,y,0,x,y,radius);g.addColorStop(0,'rgba('+rgb+','+alpha+')');g.addColorStop(1,'rgba('+rgb+',0)');
 ctx.fillStyle=g;ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
}
function background(ctx,P,w,h){
 const b=(a,f,s,k)=>poly(ctx,P,a,f,s,k);
 const bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#142837');bg.addColorStop(.46,'#2e4b58');bg.addColorStop(1,'#2c3d47');
 ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 glow(ctx,[w*.48,h*.36],w*.42,'105,150,153',.36);
 b([[-22,0,-11],[22,0,-11],[22,0,26],[-22,0,26]],'#304750','#647d7f');
 for(let x=-20;x<=20;x+=1.25)b([[x,.017,-11],[x,.017,26]],null,'#8fa9a429',.8);
 for(let z=-11;z<26;z+=1.35)b([[-22,.018,z],[22,.018,z]],null,'#bad3ce19',.8);
 const apse=(x,z,m)=>[x,1.7+Math.sqrt(Math.max(0,1-(x/m)**2))*m*.71,z];
 for(const z of [22.5,17.1,11.0,7.92]){
  const m=10.35,arch=[[-m,0,z],...Array.from({length:35},(_,i)=>apse(m*(i/17-1),z,m)),[m,0,z]];
  b(arch,null,z===22.5?'#253f4d':wall,Math.max(6,w*.015));
  b(arch,null,'#c5ba916e',1.48);
  for(const x of [-9.98,9.98]){
   const a=[x,2.70,z-.043];
   glow(ctx,P(a),Math.max(12,w*.057),'245,181,111',.40);
   b([[x-.09,2.21,z],[x+.09,2.21,z],[x+.09,3.16,z],[x-.09,3.16,z]],'#ffe2a9','#c49868',.8);
  }
 }
 for(let i=-8;i<=8;i+=2){
  const h=3.3+Math.cos(i/7)*1.5,z=16.94;
  b([[i-.30,1.9,z],[i+.30,1.9,z],[i+.30,h,z],[i-.30,h,z]],'#546e73','#d2c19a8e');
  b([[i,2.08,z-.01],[i,h-.1,z-.01]],null,'#94b1ae8c',1.8);
 }
 for(const z of [2.2,6.7,9])b([[-8.62,.029,z],[8.62,.029,z]],null,'#ad9c736e',1.25);
 b([[-8.33,.05,.7],[8.33,.05,.7],[8.33,.05,7.1],[-8.33,.05,7.1]],'#192f3c','#778e88',1.2);
}
function workings(ctx,P,w,state){
 const b=(a,f,s,k)=>poly(ctx,P,a,f,s,k),s=state;
 const warm=s.mode==='transfer',metal=warm?'#8f796a':'#5b757c',shadow=warm?'#534b50':'#344b54';
 const q=Math.max(7,Math.min(13,w*.016));
 const [zero]=P(track(0,0));
 const unit=Math.max(12,Math.min(24,w*.045));
 if(s.passed)glow(ctx,[w*.5,P([0,3.8,11])[1]],Math.max(25,w*.22),'102,213,168',.22);
 for(let i=0;i<4;i++){
  const l=edge(i)+.048,h=edge(i+1)-.046;
  b([[l,Y-.39,3.18],[h,Y-.39,3.18],[h,Y,3.18],[l,Y,3.18]],shadow,'#b9b6a385');
  b([[l,Y,3.18],[h,Y,3.18],[h,Y,6.73],[l,Y,6.73]],metal,'#d3cab09c',1.15);
  b([[l+.11,Y+.02,3.46],[h-.11,Y+.02,3.46],[h-.11,Y+.02,6.53],[l+.11,Y+.02,6.53]],warm?'#756453':'#4b6872','#c3be9e6d');
  for(const z of [3.61,3.82,6.18,6.36])b([[l+.16,Y+.026,z],[h-.16,Y+.026,z]],null,'#bdb88c82',.78);
  b([[l+.045,.71,.81],[h-.01,.71,.81],[h-.01,.71,2.54],[l+.045,.71,2.54]],shadow,'#8caaab');
  b([[l+.08,.70,.81],[h-.03,.70,.81],[h-.03,.48,.81],[l+.08,.48,.81]],'#243c47','#9daaa0');
  b([[edge(i),Y+.08,deck],[edge(i+1),Y+.08,deck]],null,'#31535b',Math.max(4,w*.012));
  b([[edge(i),Y+.13,deck],[edge(i+1),Y+.13,deck]],null,teal,1.86);
  const x=edge(i);
  b([[x,Y+.03,3.36],[x,Y+.03,6.58]],null,teal,1.6);
  label(ctx,P([x+.29,Y+.04,6.22]),'0'+(i+1)+' / ♩',q,pale,-3);
  const n=s.patch.groups[i];
  for(let j=0;j<n;j++){
   const [x,y,z]=track(i,j/n),mark=s.patch.accent?.[0]===i&&s.patch.accent[1]===j,pt=P([x,y,z]);
   if(mark)glow(ctx,pt,unit*1.06,'255,186,108',.51);
   b(circle(x,y-.17,z,.17,.32),mark?'#9d724c':'#334e58',mark?brass:pale,.97);
   b(circle(x,y,z,.151,.235),mark?'#f0b974':'#b5dfd6',mark?'#ffe1b3':'#e2fcf1',.97);
   if(w>560)label(ctx,pt,j===0?'●':j+'/'+n,q*.68,mark?'#513c33':'#293d45',j===0?2:-6);
  }
  for(let n=1;n<=4;n++){
   const [x,y,z]=control(i,n),selected=s.patch.groups[i]===n,pt=P([x,y,z]);
   if(selected)glow(ctx,pt,unit*.86,'107,217,208',.30);
   b(circle(x,y-.18,z,.36,.44),shadow,'#a9a381',.89);
   b(circle(x,y,z,.31,.40),selected?'#a5d8cb':'#52656a',selected?'#e4ffef':'#c5ba91',1.05);
   label(ctx,pt,String(n),q,selected?'#183b42':'#eee3c3',3.4);
  }
 }
 b([[edge(4),Y+.04,3.35],[edge(4),Y+.04,6.59]],null,teal,1.6);
 label(ctx,P([edge(4)-.165,Y+.04,6.2]),'↶',q*1.12,teal,-3);
 if(s.phase!==null){
  const bend=(s.phase%4+4)%4,x=edge(0)+3.6*bend;
  glow(ctx,P([x,Y+.44,deck]),unit*1.16,'224,254,192',.55);
  b([[x,Y+.16,deck-1.19],[x,Y+.23,deck+1.10]],null,'#f4ffc1',Math.max(2,w*.006));
 }
 label(ctx,[zero+w*.025,P([0,.31,-1.25])[1]],'4 × ♩',q,teal,5);
}
export function mountPulseChamber(canvas,apply){
 let ctx,bg,bgc;
 try{ctx=canvas.getContext('2d',{alpha:false});bg=canvas.ownerDocument.createElement('canvas');bgc=bg.getContext('2d',{alpha:false});}catch{}
 if(!ctx||!bgc){canvas.dataset.pcRenderer='unavailable';return {available:false,render(){}};}
 const win=canvas.ownerDocument.defaultView;
 let w=0,h=0,d=0,P=pulseProject(1,1),state=null;
 function paint(){
  const rect=canvas.getBoundingClientRect(),x=Math.max(1,Math.round(rect.width)),y=Math.max(1,Math.round(rect.height)),p=Math.max(1,Math.min(win.devicePixelRatio||1,1.7,1450/x));
  if(w!==x||h!==y||p!==d){
   w=x;h=y;d=p;P=pulseProject(w,h);bg.width=canvas.width=Math.round(w*d);bg.height=canvas.height=Math.round(h*d);
   ctx.setTransform(d,0,0,d,0,0);bgc.setTransform(d,0,0,d,0,0);background(bgc,P,w,h);
  }
  ctx.drawImage(bg,0,0,w,h);if(state)workings(ctx,P,w,state);
 }
 canvas.addEventListener('pointerup',e=>{
  if(!state||e.button!==0||e.isPrimary===false)return;
  const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
  const d=([a,b])=>Math.hypot(x-a,(y-b)*1.12);
  const list=[];for(let b=0;b<4;b++){
   for(let n=1;n<=4;n++)list.push({kind:'size',b,n,d:d(pulseSizePoint(P,b,n))});
   const n=state.patch.groups[b];for(let j=0;j<n;j++)list.push({kind:'accent',b,j,d:d(pulseStrikePoint(P,b,j,n))});
  }
  list.sort((a,b)=>a.d-b.d);if(list[0].d<=Math.min(30,Math.max(10,w*.032))){e.preventDefault();apply(list[0]);}
 });
 if(typeof win.ResizeObserver==='function')new win.ResizeObserver(paint).observe(canvas);
 win.addEventListener('resize',paint);canvas.dataset.pcRenderer='perspective';
 return {available:true,render(s){state=s;paint();}};
}
