import { VIEWS } from './listening-evidence-model.js';

export function evidenceTargets(width,height,views) {
  const total=Math.min(width-18,430),step=total/views.length,left=(width-total)/2;
  return views.map((id,i)=>({id,x:left+i*step+2,y:height-57,w:step-4,h:46}));
}

const ink={
  A:{front:'#177567',side:'#155449',top:'#88dec6',mark:'#d2fff1'},
  B:{front:'#a97437',side:'#735033',top:'#f5cb77',mark:'#ffebad'}
};

export function createEvidenceScene(canvas,onView){
  let ctx;
  try{ctx=canvas.getContext('2d',{alpha:false});}catch{}
  if(!ctx)return null;
  let frame=null,w=0,h=0,display=null;
  const polygon=(pts,fill,edge)=>{ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(edge){ctx.strokeStyle=edge;ctx.stroke();}};
  const line=(p,q,color)=>{ctx.beginPath();ctx.moveTo(...p);ctx.lineTo(...q);ctx.strokeStyle=color;ctx.stroke();};
  const write=(value,x,y,{font='600 12px system-ui',color='#ecede1',align='left'}={})=>{ctx.font=font;ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(value,x,y);};
  function paint(){
    frame=null;if(!display)return;
    const box=canvas.getBoundingClientRect();
    w=Math.round(box.width);h=Math.round(box.height);
    if(!w||!h)return;
    const dpr=Math.min(2,globalThis.devicePixelRatio||1);
    const sw=Math.round(w*dpr),sh=Math.round(h*dpr);
    if(canvas.width!==sw||canvas.height!==sh){canvas.width=sw;canvas.height=sh;}
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.lineWidth=1;
    const {view,views,result}=display,pal=ctx.createLinearGradient(0,0,0,h);
    pal.addColorStop(0,'#162c2b');pal.addColorStop(.7,'#263c36');pal.addColorStop(1,'#111f20');ctx.fillStyle=pal;ctx.fillRect(0,0,w,h);
    const glow=ctx.createRadialGradient(w*.52,h*.16,4,w*.52,h*.16,w*.66);
    glow.addColorStop(0,'#76958c28');glow.addColorStop(1,'#17302b00');ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
    const unit=Math.min(w*.103,h*.183);
    function project([x,y,z]){
      const px=x*.993-z*.12,pz=z*.993+x*.12;
      const uy=y*.922+pz*.387,rz=pz*.922-y*.387;
      const k=11/(11-rz);
      return [w*.52+px*unit*k,h*.64+(-uy+pz*.774)*unit*k];
    }
    const poly=(pts,...colors)=>polygon(pts.map(project),...colors);
    const seg=(a,b,c)=>line(project(a),project(b),c);
    // Rear glass panel and the recessed, calibrated study deck.
    poly([[-4.1,0,-2.05],[4.1,0,-2.05],[4.1,3.8,-2.05],[-4.1,3.8,-2.05]],'#1e3733','#547466');
    for(let i=-4;i<=4;i++)seg([i,0,-2.05],[i,3.8,-2.05],'#47665a80');
    for(let y=0;y<=3.8;y+=.4)seg([-4.1,y,-2.05],[4.1,y,-2.05],'#496b5b88');
    poly([[-4.1,0,-2.05],[4.1,0,-2.05],[4.1,0,1.30],[-4.1,0,1.30]],'#253c34','#7c9a82');
    poly([[-4.1,0,1.30],[4.1,0,1.30],[4.1,-.22,1.30],[-4.1,-.22,1.30]],'#172822','#668472');
    for(let i=-4;i<=4;i++)seg([i,0,-2.0],[i,0,1.28],'#62826d88');
    for(let z=-1.8;z<=1.2;z+=.3)seg([-4.07,0,z],[4.07,0,z],'#57796877');
    const height=3.42,levels=[0,.25,.5,.75,1];
    for(const value of levels){
      const y=.13+height*value;
      seg([-3.63,y,-1.95],[3.81,y,-1.95],'#91b6a28a');
      const p=project([-3.73,y,-1.98]);
      write(String(value*100),p[0],p[1],{color:'#eeeee3',font:'600 10px system-ui',align:'right'});
    }
    const values=result.values;
    values.forEach((v,i)=>{
      const x=(i-(values.length-1)/2)*(values.length===2?2.4:1.69)+.25;
      const z=-.16,base=.13,t=base+v.value*height,dx=.39,dz=.43;
      const vtx=(a,b,c)=>[x+a,b,z+c],left=(y)=>vtx(-dx,y,dz),right=(y)=>vtx(dx,y,dz);
      const a=ink[v.id];
      poly([vtx(-.51,.012,.61),vtx(.62,.012,.61),vtx(.52,.012,-.64),vtx(-.53,.012,-.62)],'#111d18ba');
      poly([vtx(-.52,.03,-.55),vtx(.52,.03,-.55),vtx(.52,.03,.55),vtx(-.52,.03,.55)],'#4b6352','#aebb97');
      poly([vtx(-.52,.03,.55),vtx(.52,.03,.55),vtx(.52,.13,.55),vtx(-.52,.13,.55)],'#3a4d40','#87a68f');
      const far=x<0?-dx:dx;
      poly([vtx(far,base,-dz),vtx(far,base,dz),vtx(far,t,dz),vtx(far,t,-dz)],a.side,'#b5ceaa7d');
      poly([left(base),right(base),right(t),left(t)],a.front,'#a7cda98a');
      for(let tick=base+height/8;tick<t-.03;tick+=height/8)seg(left(tick),right(tick),'#11251f67');
      poly([left(t),right(t),vtx(dx,t,-dz),vtx(-dx,t,-dz)],a.top,a.mark);
      const p=project([x,t+.2,z]);write((v.value*100).toFixed(1)+'%',p[0],p[1],{align:'center',font:'700 12px system-ui',color:a.mark});
      const label=project([x,.03,1.0]);write(v.label.includes(' · ')&&values.length===4?v.label:v.id,label[0],label[1]+4,{align:'center',font:'650 10px system-ui',color:a.mark});
    });
    const barY=h-66;
    ctx.fillStyle='#152425';ctx.fillRect(0,barY,w,66);line([0,barY],[w,barY],'#55756a');
    for(const b of evidenceTargets(w,h,views)){
      const active=b.id===view;
      ctx.fillStyle=active?'#6b532c':'#223b35';ctx.fillRect(b.x,b.y,b.w,b.h);
      ctx.strokeStyle=active?'#ffdb8d':'#638c7d';ctx.strokeRect(b.x+.5,b.y+.5,b.w-1,b.h-1);
      write(VIEWS[b.id].short,b.x+b.w/2,b.y+23,{align:'center',font:'700 12px system-ui',color:active?'#fff0bf':'#e9f5ea'});
    }
    canvas.dataset.view=view;
    canvas.dataset.renderer='perspective';
  }
  const redraw=()=>{if(frame===null)frame=requestAnimationFrame(paint);};
  canvas.addEventListener('click',e=>{
    const b=canvas.getBoundingClientRect();
    const x=e.clientX-b.left,y=e.clientY-b.top;
    const target=evidenceTargets(w,h,display?.views||[]).find(p=>x>=p.x&&x<=p.x+p.w&&y>=p.y&&y<=p.y+p.h);
    if(target)onView(target.id);
  });
  if(typeof ResizeObserver==='function')new ResizeObserver(redraw).observe(canvas);
  else addEventListener('resize',redraw);
  return {update({view,views,result}){display={view,views,result};redraw();}};
}
