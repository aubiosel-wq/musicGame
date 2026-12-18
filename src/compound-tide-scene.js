const eye=[1.5,7.3,-13.8],dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0),unit=v=>v.map(x=>x/Math.hypot(...v));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const f=unit(eye.map(v=>-v)),r=unit(cross([0,1,0],f)),u=cross(f,r);
const row=[{z:-1.35,y:.58},{z:1.65,y:1.02}],x=i=>-4.76+1.9*i;
export function mountTide(canvas,fallback,choose){
 let g;try{g=canvas.getContext('2d');}catch{/* native controls */}
 if(!g){canvas.hidden=true;fallback.hidden=false;return {paint(){}};}
 const cache=document.createElement('canvas'),bg=cache.getContext('2d');
 let w=0,h=0,d=1,mark=[],spots=[];
 const p=t=>{const v=t.map((n,i)=>n-eye[i]),q=Math.min(w/14.65,h/8.2)*Math.hypot(...eye)/Math.max(2,dot(v,f));return [w*.5+q*dot(v,r),h*.55-q*dot(v,u)];};
 function shape(c,a,ink,num=0){
  c.beginPath();a.map(p).forEach((b,i)=>i?c.lineTo(...b):c.moveTo(...b));
  if(num){c.strokeStyle=ink;c.lineWidth=num;c.lineJoin='round';c.lineCap='round';c.stroke();}else{c.closePath();c.fillStyle=ink;c.fill();}
 }
 function volume(c,x,y,z,a,b,d,ink){
  const q=[[x-a,y,z-d],[x+a,y,z-d],[x+a,y,z+d],[x-a,y,z+d]],p=q.map(([x,y,z])=>[x,y+b,z]);
  shape(c,[q[0],q[1],p[1],p[0]],ink[1]);shape(c,[q[1],q[2],p[2],p[1]],ink[2]);shape(c,p,ink[0]);
 }
 function beacon(c,loc,size,col){
  const [x,y]=p(loc),q=c.createRadialGradient(x,y,0,x,y,size);q.addColorStop(0,col);q.addColorStop(1,'transparent');
  c.fillStyle=q;c.fillRect(x-size,y-size,size*2,size*2);
 }
 function room(g){
  const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#18283e');gr.addColorStop(.50,'#3e576f');gr.addColorStop(1,'#264759');g.fillStyle=gr;g.fillRect(0,0,w,h);
  shape(g,[[-17,-.10,-10],[17,-.10,-10],[17,-.10,10],[-17,-.10,10]],'#2b5366');
  for(let i=-15;i<15;i+=.73)shape(g,[[i,-.09,-8],[i,-.09,8]],'#7a9bac50',.65);
  for(let j=-8;j<8;j+=.65)shape(g,[[-15,-.09,j],[15,-.09,j]],'#7a9bac50',.65);
  for(const xx of [-6.35,6.35]){
   volume(g,xx,-.01,3.4,.22,4.55,.32,['#8ca1ac','#526a81','#3e566f']);
   shape(g,[[xx,.23,3.08],[xx,4.49,3.08]],'#e8c39b',1.4);
   beacon(g,[xx,3.82,3.08],Math.max(14,w*.117),'#f4c69259');
  }
  shape(g,[[-6.34,4.59,3.4],[-3.8,5.21,3.4],[0,5.42,3.4],[3.8,5.21,3.4],[6.34,4.59,3.4]],'#d8b4a0',1.45);
  for(const {y,z} of [...row].reverse()){
   volume(g,0,.03,z,5.72,y*.70,.82,['#678a95','#406678','#4d7087']);
   const line=Array.from({length:43},(_,i)=>[-5.50+i*.259,y*.73+.02,z+.37+Math.sin(i*.525)*.11]);
   shape(g,line,'#a6d8d1a8',1.2);
   for(let i=0;i<6;i++)volume(g,x(i),y*.74,z,.63,.132,.49,['#8aa6ad','#49717f','#57798e']);
  }
 }
 function draw(){
  if(!w||!h)return;g.setTransform(d,0,0,d,0,0);if(bg)g.drawImage(cache,0,0,w,h);else room(g);spots=[];
  for(const j of [1,0])for(let i=0;i<6;i++){
   const xx=x(i),{y,z}=row[j],at=y*.74+.16,chosen=mark.includes(j*6+i),[a,b]=p([xx,at,z]);
   if(chosen){beacon(g,[xx,at,z],Math.max(13,w*.075),'#9ce4dca8');volume(g,xx,at-.045,z,.47,.19,.30,['#a7e8da','#618e91','#608295']);}
   g.textAlign='center';g.textBaseline='middle';g.font='700 '+Math.max(10,Math.min(15,w*.027))+'px ui-monospace,monospace';
   g.fillStyle=chosen?'#173d43':'#e9f2ed';g.fillText(String(i+1),...p([xx,at+(chosen ? .12 : 0),z]));
   spots.push({a,b,tick:j*6+i});
  }
 }
 function resize(){const t=canvas.getBoundingClientRect();w=t.width;h=t.height;if(!w||!h)return;d=Math.max(1,Math.min(2,devicePixelRatio||1));
  canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);cache.width=canvas.width;cache.height=canvas.height;if(bg){bg.setTransform(d,0,0,d,0,0);room(bg);}draw();}
 canvas.addEventListener('click',e=>{const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;const q=spots.map(s=>({...s,d:Math.hypot(s.a-x,s.b-y)})).sort((a,b)=>a.d-b.d)[0];if(q&&q.d<Math.max(17,w*.05))choose(q.tick);});
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(canvas);else window.addEventListener('resize',resize);
 resize();return {paint(m){mark=m;draw();}};
}
