const eye=[3.15,6.8,-14.8],dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),unit=a=>a.map(v=>v/Math.hypot(...a));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const f=unit(eye.map((x)=>-x)),r=unit(cross([0,1,0],f)),u=cross(f,r);
const teacher=[-3.4,.1,2],learner=[3.55,.1,2];
function camera(w,h){
  const scale=Math.min(w/15.05,h/8.8)*Math.hypot(...eye);
  return (a)=>{const b=a.map((x,i)=>x-eye[i]),d=dot(b,f);return [w*.5+scale*dot(b,r)/d,h*.51-scale*dot(b,u)/d];};
}
const ground=(x,z)=>[x,-.89,z];
const key=(i,n)=>-5.7+(i+.5)*11.4/n;
function ring(x,y,z,rx,rz=rx,n=28){
  return Array.from({length:n},(_,i)=>[x+rx*Math.cos(i/n*Math.PI*2),y,z+rz*Math.sin(i/n*Math.PI*2)]);
}
function poly(c,a,color,edge){
  c.beginPath();c.moveTo(...a[0]);for(const p of a.slice(1))c.lineTo(...p);c.closePath();c.fillStyle=color;c.fill();
  if(edge){c.lineWidth=.85;c.strokeStyle=edge;c.stroke();}
}
function line(c,a,color,width=1){
  c.beginPath();c.moveTo(...a[0]);for(const p of a.slice(1))c.lineTo(...p);c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
function box(c,p,x,y,z,w,h,d,top,edge){
  const a=[[x-w,y,z-d],[x+w,y,z-d],[x+w,y+h,z-d],[x-w,y+h,z-d],[x-w,y,z+d],[x+w,y,z+d],[x+w,y+h,z+d],[x-w,y+h,z+d]].map(p);
  poly(c,[a[1],a[5],a[6],a[2]],'#304250',edge);poly(c,[a[3],a[2],a[6],a[7]],top,edge);poly(c,a.slice(0,4),'#3b4958',edge);
}
function backdrop(c,p,w,h){
  const gradient=c.createLinearGradient(0,0,w,h);gradient.addColorStop(0,'#202f4a');
  gradient.addColorStop(.5,'#435666');gradient.addColorStop(1,'#2b344c');c.fillStyle=gradient;c.fillRect(0,0,w,h);
  poly(c,[ground(-7.5,-5.4),ground(7.5,-5.4),ground(7.5,5.1),ground(-7.5,5.1)].map(p),'#394855','#8d9fa6');
  for(let i=-7;i<=7;i++){
    line(c,[ground(i,-5.4),ground(i,5.1)].map(p),'#b2becb36');
    box(c,p,i,-.85,4.85,.38,3.65,.09,i%2?'#526b78':'#4b617d','#8098a370');
  }
  for(let z=-5;z<=5;z++)line(c,[ground(-7.5,z),ground(7.5,z)].map(p),'#becbd031');
  box(c,p,0,1.02,4.03,2.92,1.57,.10,'#3d5461','#a3c7c9');
  for(let row=0;row<5;row++)line(c,[[-2.65,1.7+row*.15,3.9],[2.65,1.7+row*.15,3.9]].map(p),'#9ab7c166');
  for(const [i,pitch] of [0,1,3,2,4].entries()){
    const dot=p([-2+i*.88,1.7+pitch*.15,3.89]);
    c.beginPath();c.arc(...dot,3.5,0,Math.PI*2);c.fillStyle='#eec798c4';c.fill();
    line(c,[[dot[0]+2.5,dot[1]],[dot[0]+2.5,dot[1]-14]],'#eec798aa');
  }
}
function seat(c,p,id,active){
  const [x,y,z]=id==='teacher'?teacher:learner;
  const hue=id==='teacher'?'#f2cc98':'#b2f3dd';
  poly(c,ring(x,-.84,z,1.55,1.27).map(p),active?hue+'53':'#485b66',hue+'96');
  box(c,p,x,-.88,z+1,.57,.95,.44,'#637a89',hue+'95');
  const outer=ring(x,y+.53,z,.72,.63).map(p);
  const shell=ring(x,y,z,.68,.60).map(p);
  for(let j=0;j<outer.length;j++){
    const k=(j+1)%outer.length;
    poly(c,[outer[j],outer[k],shell[k],shell[j]],j%2?'#526577':'#5b7183',hue+'92');
  }
  poly(c,outer,active?hue:'#b1b3b6',hue);
  poly(c,ring(x,y+.54,z,.49,.48).map(p),'#4d65717d',hue+'88');
  const name=p([x,y+1.26,z]);c.fillStyle=hue;c.font='730 '+Math.max(11,Math.round(Math.abs(name[1])*.14))+'px system-ui';
  c.textAlign='center';c.textBaseline='middle';c.fillText(id==='teacher'?'教师示范':'练习生',...name);
}
export function mountStudio(canvas){
  const ctx=canvas.getContext('2d',{alpha:false}),base=document.createElement('canvas'),bg=base.getContext('2d',{alpha:false});
  if(!ctx||!bg)return {available:false,render(){},pick(){return null;},dispose(){}};
  let state={},w=0,h=0,d=0,p;
  function draw(){
    const rr=canvas.getBoundingClientRect(),ratio=Math.min(2,window.devicePixelRatio||1);
    if(!rr.width||!rr.height)return;
    if(w!==rr.width||h!==rr.height||d!==ratio){
      w=rr.width;h=rr.height;d=ratio;base.width=canvas.width=Math.max(1,Math.round(w*d));base.height=canvas.height=Math.max(1,Math.round(h*d));p=camera(w,h);
      bg.setTransform(d,0,0,d,0,0);backdrop(bg,p,w,h);
    }
    ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(base,0,0);ctx.setTransform(d,0,0,d,0,0);
    const {size=7,cuts=[],cursor=1,active=[],step=-1,reduced}=state;
    seat(ctx,p,'teacher',active.includes('teacher'));seat(ctx,p,'learner',active.includes('learner'));
    const spacing=11.4/size;
    for(let i=0;i<size;i++){
      const x=key(i,size),mark=i===0||cuts.includes(i), selected=i===cursor;
      box(ctx,p,x,-.69,-2.35,spacing*.42,mark ? .56 : .24,.68,mark?'#9cd6c8':'#657d8d',selected?'#ffe1ac':mark?'#bdf7d9':'#8a9caa');
      if(!reduced&&i===step)line(ctx,[[x-spacing*.4,-.045,-3.05],[x+spacing*.4,-.045,-3.05]].map(p),'#ffe4ba',2.3);
      const label=p([x,-.8,-3.23]);ctx.fillStyle='#f1e8e2';ctx.font='700 '+Math.max(10,Math.round(w*.018))+'px monospace';
      ctx.textAlign='center';ctx.fillText(String(i+1),...label);
    }
  }
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(draw):null;
  if(observer)observer.observe(canvas);else window.addEventListener('resize',draw);
  draw();
  return {available:true,render(next){state=next;draw();},pick(clientX,clientY){
    if(!p)return null;
    const rr=canvas.getBoundingClientRect(),x=clientX-rr.left,y=clientY-rr.top,n=state.size||7;
    let best=null,distance=34;
    for(let i=1;i<n;i++){
      const q=p([key(i,n),-.36,-2.35]);const d=Math.hypot(q[0]-x,q[1]-y);
      if(d<distance){distance=d;best=i;}
    }
    return best;
  },dispose(){observer?.disconnect();if(!observer)window.removeEventListener('resize',draw);}};
}
