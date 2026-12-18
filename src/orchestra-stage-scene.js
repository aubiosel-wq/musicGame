import { SECTIONS } from './orchestra-stage-model.js';

const X=[-5.4,-1.8,1.8,5.4],Z=[6,10,14];
const v=(x,y,z)=>[x,y,z];
const oval=(x,y,z,r,n=22,ratio=.72)=>Array.from({length:n},(_,i)=>{
  const turn=i*Math.PI*2/n;
  return v(x+r*Math.cos(turn),y,z+r*ratio*Math.sin(turn));
});
function camera(w,h){
  const focal=Math.min(w*1.53,h*3.47),c=Math.cos(.30),s=Math.sin(.30);
  return ([x,y,z])=>{
    const a=y-9.35,b=z+18.8,d=b*c-a*s;
    return [w/2+x*focal/d,h*.62-(a*c+b*s)*focal/d,d];
  };
}
function path(ctx,pts,fill,stroke,width=1,close=true){
  ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);
  for(const [x,y] of pts.slice(1))ctx.lineTo(x,y);
  if(close)ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function world(ctx,p){
  const face=(pts,fill,stroke,width)=>path(ctx,pts.map(p),fill,stroke,width);
  const line=(pts,stroke,width)=>path(ctx,pts.map(p),null,stroke,width,false);
  const cube=(x,y,z,w,h,d,[top,front,side])=>{
    const l=x-w/2,r=x+w/2,n=z-d/2,f=z+d/2,t=y+h;
    face([v(l,t,n),v(r,t,n),v(r,t,f),v(l,t,f)],top);
    face([v(l,y,n),v(r,y,n),v(r,t,n),v(l,t,n)],front);
    const a=x>0?l:r;
    face([v(a,y,n),v(a,y,f),v(a,t,f),v(a,t,n)],side);
  };
  return {face,line,cube};
}
function background(ctx,w,h,p){
  const {face,line,cube}=world(ctx,p);
  const shade=ctx.createLinearGradient(0,0,0,h);
  shade.addColorStop(0,'#1a192a');shade.addColorStop(.5,'#352936');shade.addColorStop(1,'#151b29');
  ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
  face([v(-12,0,17.6),v(12,0,17.6),v(12,9.1,17.6),v(-12,9.1,17.6)],'#352c37','#725b64');
  for(let i=-9;i<=9;i++){
    const x=i*1.14;
    cube(x,.6,17.4,.69,7+(9-Math.abs(i))*.22,.31,['#554644',i%2?'#514047':'#433740','#7d655f']);
    line([v(x,.72,17.18),v(x,6.4+Math.abs(i)*.06,17.18)],'#8c6b5a',.9);
  }
  for(const s of [-1,1]){
    face([v(s*10,0,2),v(s*9.5,0,17.5),v(s*9.5,9,17.5),v(s*10,11,2)],'#212332','#5e4c5c');
    for(const z of [5,9,13,17]){
      cube(s*9.88,0,z,.24,8,.34,['#655b68','#494152','#615361']);
      line([v(s*9.73,2.8,z-.18),v(s*9.73,6.8,z-.18)],'#d9af82',1.05);
    }
  }
  for(const z of [16,13,10,7]){
    const truss=[v(-9.4,6.2,z),v(-5.5,8.1,z),v(0,8.9,z),v(5.5,8.1,z),v(9.4,6.2,z)];
    line(truss,'#423948',2.65);line(truss,'#725c68',.70);
  }
  for(let i=0;i<15;i++){
    const x=(i-7)*1.28;
    face([v(x-.635,.55,3.6),v(x+.635,.55,3.6),v(x+.635,.55,17.4),v(x-.635,.55,17.4)],
      ['#66504b','#644e49','#59474a','#73594e'][i%4], '#382f3d',.45);
  }
  face([v(-9.6,0,3.6),v(9.6,0,3.6),v(9.6,.55,3.6),v(-9.6,.55,3.6)],'#4a3743','#a57c65');
  for(const z of [2.8,3.27])cube(0,0,z,3.9,z>3?.31:.18,.55,['#6d5252','#332a37','#6a5056']);
  for(let i=0;i<12;i++){
    const [x,y]=p(v((i-5.5)*1.5,.56,3.6));
    const r=Math.max(4,w*.013),l=ctx.createRadialGradient(x,y,0,x,y,r);
    l.addColorStop(0,'#fdd8929a');l.addColorStop(1,'#d5ab8700');
    ctx.fillStyle=l;ctx.fillRect(x-r,y-r,2*r,2*r);
  }
}
const strings=(x,y,z,scale)=>[
  v(x-.27*scale,y,z),v(x-.53*scale,y+.18*scale,z),v(x-.49*scale,y+.59*scale,z),
  v(x-.23*scale,y+.76*scale,z),v(x-.31*scale,y+1.08*scale,z),v(x-.22*scale,y+1.26*scale,z),
  v(x+.22*scale,y+1.26*scale,z),v(x+.31*scale,y+1.08*scale,z),v(x+.23*scale,y+.76*scale,z),
  v(x+.49*scale,y+.59*scale,z),v(x+.53*scale,y+.18*scale,z),v(x+.27*scale,y,z),
];

function player(ctx,p,x,z,id,lit){
  const {face,line,cube}=world(ctx,p);
  const section=SECTIONS[id],c=section.color,y=.58;
  cube(x,y,z,.69,.56,.62,['#4a414a','#37303e','#5e4852']);
  cube(x,y+.42,z,.84,.84,.62,['#5c5263','#343343','#51455a']);
  face(oval(x,y+1.68,z,.25,12), '#d5a58e');
  cube(x,y+1.28,z,.45,.36,.38,['#a87b72','#c19180','#9b7473']);
  face(oval(x,y+1.65,z,.28,12),'#393544');
  line([v(x+.32,y+1.1,z-.32),v(x+.53,y+.7,z-.67)],c,lit?2.4:1.2);
  if(id===1){
    line([v(x-.46,y+1.18,z-.70),v(x+.67,y+1.24,z-.7)],'#4a4356',4.2);
    line([v(x-.46,y+1.19,z-.74),v(x+.67,y+1.25,z-.74)],c,lit?3.2:2);
    for(let j=0;j<5;j++)line([v(x-.10+j*.13,y+1.15,z-.78),v(x-.09+j*.13,y+1.24,z-.78)],'#f1ead5',.9);
  }else{
    const cello=id===3,scale=cello?.99:id===2?.47:.37;
    const ix=x+(cello?.30:.29),iy=y+(cello?.07:.73),iz=z-.77;
    face(strings(ix,iy,iz,scale),id===2?'#8b6279':'#a26d50',c,lit?1.7:1);
    line([v(ix,iy+.29*scale,iz-.035),v(ix+.045,iy+1.65*scale,iz-.035)],'#f5d7ab',cello?1.5:.85);
    line([v(ix-.52*scale,iy+.80*scale,iz-.1),v(ix+.78*scale,iy+.90*scale,iz-.1)],c,lit?2.1:1.2);
  }
}

function inside(point,shape){
  let matched=false;const [x,y]=point;
  for(let i=0,j=shape.length-1;i<shape.length;j=i++){
    const [a,b]=shape[i],[c,d]=shape[j];
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)matched=!matched;
  }
  return matched;
}
export function mountOrchestraStage(canvas,onSeat){
  let ctx;
  try{ctx=canvas.getContext('2d',{alpha:false});}catch{/* use HTML seats */}
  if(!ctx){canvas.dataset.orchRenderer='unavailable';return{render(){},dispose(){}};}
  canvas.dataset.orchRenderer='perspective';
  const win=canvas.ownerDocument.defaultView;
  const buffer=canvas.ownerDocument.createElement('canvas'),cache=buffer.getContext('2d',{alpha:false});
  let state,dims='',project,dead=false,targets=[];
  function render(){
    if(dead||!state)return;
    const r=canvas.getBoundingClientRect(),w=Math.max(1,Math.round(r.width)),h=Math.max(1,Math.round(r.height)),px=Math.min(win.devicePixelRatio||1,2,1680/w);
    const next=[w,h,px].join('/');
    if(next!==dims){
      dims=next;project=camera(w,h);canvas.width=Math.round(w*px);canvas.height=Math.round(h*px);
      ctx.setTransform(px,0,0,px,0,0);
      if(cache){buffer.width=canvas.width;buffer.height=canvas.height;cache.setTransform(px,0,0,px,0,0);background(cache,w,h,project);}
    }
    if(cache)ctx.drawImage(buffer,0,0,w,h);else background(ctx,w,h,project);
    const {face}=world(ctx,project),{setup,active,sounding}=state;
    targets=[];
    for(let row=2;row>=0;row--)for(let seat=0;seat<4;seat++){
      const x=X[seat],z=Z[row],indices=setup.flatMap((s,i)=>s.row===row&&s.seat===seat?[i]:[]);
      const here=indices.includes(active),light=indices.some((i)=>sounding.includes(i));
      const surface=oval(x,.58,z,1.37);
      face(surface,here?'#deae8546':'#101b2950',light?'#fff0cc':here?'#f2cf9d':'#b7aaa2a0',here?1.8:1);
      for(const [j,i] of indices.entries())player(ctx,project,x + (j-(indices.length-1)/2)*.75,z,i,sounding.includes(i));
      const [sx,sy]=project(v(x,.59,z-1.05));
      ctx.fillStyle='#1c2130';ctx.fillRect(sx-19,sy-8,38,16);
      ctx.font=`700 ${Math.max(9,Math.min(13,w/51))}px system-ui,sans-serif`;
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillStyle=indices.length>1?'#fbc6a6':indices.length===1?SECTIONS[indices[0]].color:'#d8c5ad';
      ctx.fillText(indices.length>1?'叠座':indices.length===1?SECTIONS[indices[0]].short:'ABCD'[seat]+(row+1),sx,sy);
      targets.push({seat,row,area:surface.map(project),body:project(v(x,1.35,z))});
    }
    targets.reverse();
  }
  const click=(e)=>{
    const r=canvas.getBoundingClientRect(),p=[e.clientX-r.left,e.clientY-r.top];
    const found=targets.find((t)=>inside(p,t.area))??targets.find((t)=>Math.hypot(t.body[0]-p[0],t.body[1]-p[1])<=14);
    if(found)onSeat(found.seat,found.row);
  };
  canvas.addEventListener('pointerup',click);
  const size=win.ResizeObserver?new win.ResizeObserver(render):null;
  if(size)size.observe(canvas);else win.addEventListener('resize',render);
  return {
    render(next){state=next;render();},
    dispose(){dead=true;size?.disconnect();if(!size)win.removeEventListener('resize',render);canvas.removeEventListener('pointerup',click);},
  };
}
