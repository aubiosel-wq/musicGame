const color=['#afdcd2','#e3cc9d','#c9c7f4'];
const projection=(w,h,[x,y,z])=>{
  const factor=Math.min(w/13,h/7.4)*13/(z+13);
  return [w*.5+x*factor,h*.52+(z*.42-y)*factor];
};
export function showcaseTargets(w,h){
  return [-3.2,0,3.2].map((x,i)=>{
    const z=i===1?-.2:.82,[px,py]=projection(w,h,[x,1.1,z]);
    return {i,x,z,px,py};
  });
}
export function mountShowcase(canvas,onPick){
  let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{/* native navigator */}
  if(!ctx){canvas.dataset.sjRenderer='unavailable';return {render(){}};}
  canvas.dataset.sjRenderer='perspective';let state={done:0,preview:0},targets=[];
  function render(next=state){
    state=next;const box=canvas.getBoundingClientRect(),w=Math.round(box.width),h=Math.round(box.height),pixel=Math.min(2,window.devicePixelRatio||1);
    if(!w||!h)return;
    canvas.width=Math.round(w*pixel);canvas.height=Math.round(h*pixel);ctx.setTransform(pixel,0,0,pixel,0,0);
    const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#1a3442');sky.addColorStop(1,'#455a59');ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
    function poly(points,fill,line){
      ctx.beginPath();points.map(p=>projection(w,h,p)).forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
      if(fill){ctx.fillStyle=fill;ctx.fill();}if(line){ctx.strokeStyle=line;ctx.stroke();}
    }
    poly([[-9,0,-3],[9,0,-3],[8,0,9],[-8,0,9]],'#314756','#78918e');
    for(let i=0;i<6;i++){
      const z=-2.5+i*1.78;
      poly([[-8,0,z],[8,0,z+.03],[8,0,z+.15],[-8,0,z+.12]],i%2?'#4f6a70':'#465d64',null);
    }
    poly([[-5.1,.01,1.3],[5.1,.01,1.3],[3.5,.01,-3.4],[-3.5,.01,-3.4]],'#47595e','#b5a278');
    targets=showcaseTargets(w,h);
    for(const {i,x,z,px,py} of targets){
      const active=i===state.preview,filled=i<state.done,layer=color[i];
      const points=[[-1.09,.04], [1.09,.04],[1.09,1.88],[.7,2.49],[0,2.84],[-.7,2.49],[-1.09,1.88]];
      poly(points.map(([dx,y])=>[x+dx,y,z+.48]),'#546c6f',layer);
      poly(points.map(([dx,y])=>[x+dx,y,z]),active?'#af9980':'#436579',active?'#f2d39c':layer);
      poly(points.map(([dx,y])=>[x+dx*.78,.08+y*.81,z-.02]),filled?'#385e54':'#293d52',layer);
      ctx.fillStyle=active?'#fff2d3':layer;
      ctx.font='760 '+Math.max(12,Math.round(w*.025))+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText('0'+(i+1),px,py);
      if(filled){
        ctx.font='700 11px system-ui';ctx.fillText('READY',px,py+21);
      }
    }
  }
  if(window.ResizeObserver)new ResizeObserver(()=>render()).observe(canvas);else window.addEventListener('resize',()=>render());
  canvas.addEventListener('click',event=>{
    const b=canvas.getBoundingClientRect(),x=event.clientX-b.left,y=event.clientY-b.top;
    const hit=targets.map(t=>[t,Math.hypot(t.px-x,t.py-y)]).filter(([,r])=>r<=31).sort((a,b)=>a[1]-b[1])[0]?.[0];
    if(hit)onPick(hit.i);
  });
  return {render};
}
