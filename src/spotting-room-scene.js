import { shotAt } from './spotting-room-model.js';
export function sceneTimeline(w,h){
  const x=w<500?34:51,right=w-(w<500?13:28),y=h-156;
  return {x,right,y,span:right-x,tracks:[{y:y+48,h:45},{y:y+96,h:45}]};
}
export function mountSpottingScene(canvas,onEdit){
  let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{}
  if(!ctx)return null;
  let w=0,h=0,state=null,frame=null;
  const poly=(pts,fill,stroke)=>{
    ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
    if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}
  };
  const line=(a,b,color,width=1)=>{
    ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();ctx.lineWidth=1;
  };
  const text=(msg,x,y,{size=12,color='#fce8bf',align='center'}={})=>{
    ctx.font='680 '+size+'px system-ui';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(msg,x,y);
  };
  const fill=(x,y,width,height,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,width,height);};
  const circle=(x,y,radius,color)=>{ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();};
  function paint(){
    frame=null;
    const box=canvas.getBoundingClientRect();w=Math.round(box.width);h=Math.round(box.height);
    if(!w||!h||!state)return;
    const dpr=Math.min(2,devicePixelRatio||1),sw=Math.round(w*dpr),sh=Math.round(h*dpr);
    if(canvas.width!==sw||canvas.height!==sh){canvas.width=sw;canvas.height=sh;}
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const {room,draft,tick,marker,active,safe}=state,t=sceneTimeline(w,h),clear=room.visual==='quay',shot=shotAt(room,tick);
    const upper=t.y,gradient=ctx.createLinearGradient(0,0,0,upper);
    gradient.addColorStop(0,clear?'#293b56':'#171f38');gradient.addColorStop(.65,clear?'#6f9a93':'#424b69');gradient.addColorStop(1,clear?'#344b53':'#282b47');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
    const lightX=w*(clear?.25:.72),lightY=upper*(clear?.30:.24),halo=ctx.createRadialGradient(lightX,lightY,1,lightX,lightY,upper*.55);
    halo.addColorStop(0,clear?'#fff2b3a8':'#ffcf9d78');halo.addColorStop(1,'#e0a78400');ctx.fillStyle=halo;ctx.fillRect(0,0,w,upper);
    circle(lightX,lightY,clear?16:12,clear?'#fbdfab':'#ffe4b6');
    for(let i=0;i<29;i++) {
      const x=((i*137+41)%541)/541*w,y=((i*73+17)%151)/200*upper;
      circle(x,y,i%4===0?1.1:.66,clear?'#f7ead6a8':'#eeddf7be');
    }
    const scale=Math.min(w*.115,upper*.29)*(shot===2?1.06:1),pivot=upper*.72,
      yaw=(shot===0?-.09:shot===2?.15:shot===4?.04:-.035)+(safe?0:Math.sin(tick*.17)*.035);
    const project=([x,y,z])=>{
      const rx=x*Math.cos(yaw)-z*Math.sin(yaw),rz=z*Math.cos(yaw)+x*Math.sin(yaw),a=11/(11-rz*.93+y*.20);
      return [w*.51+rx*scale*a,pivot+(rz*.32-y*.87)*scale*a];
    };
    const flat=(pts,c,s)=>poly(pts.map(project),c,s);
    const wire=(a,b,c,width)=>line(project(a),project(b),c,width);
    const box3=(x,y,z,sx,sy,sz,c,o,b)=>{
      const x0=x-sx/2,x1=x+sx/2,z0=z-sz/2,z1=z+sz/2,y1=y+sy;
      flat([[x1,y,z0],[x1,y,z1],[x1,y1,z1],[x1,y1,z0]],b,'#d8c49c3b');
      flat([[x0,y,z1],[x1,y,z1],[x1,y1,z1],[x0,y1,z1]],c,'#d8c49c50');
      flat([[x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1]],o,'#e2cda76e');
    };
    flat([[-9,-.34,-6],[9,-.34,-6],[9,-.34,7],[-9,-.34,7]],clear?'#3b6371':'#34394f','#a9aab160');
    for(let i=-8;i<=8;i++)wire([i,-.33,-5],[i,-.33,5],clear?'#b8c7bd5a':'#596280');
    for(let z=-5;z<=5;z+=.45)wire([-8,-.33,z],[8,-.33,z],clear?'#90b5b461':'#6573997a');
    if(clear){
      // Stacks and the small terminal footbridge are original procedural geometry.
      box3(-2.9,.0,-2.66,2,.75,1.7,'#526287','#8791a6','#334b69');
      box3(2.88,.0,-2.97,1.7,1.25,1.1,'#536b7f','#809796','#425778');
      box3(-1.44,.0,-1.15,2.58,.3,2.5,'#57727b','#9aa58a','#435968');
      box3(1.4,.0,-.99,2.74,.31,2.30,'#476b73','#a8a98b','#364c5d');
      for(let i=-3;i<=3;i++){
        const x=i*.51,z=.26;
        box3(x,.0,z,.42,.14,.55,'#566679','#9cada0','#445466');
        if(shot>=4){const p=project([x,.17,z+.24]);circle(...p,3.2,'#ffeeac');}
      }
      box3(-1.39,.2,-1.23,.16,1.74,.16,'#53495e','#b39780','#373a55');
      box3(-1.39,1.83,-1.21,shot>=1?.67:.14,.28,.12,'#9c7258','#d4c395','#694f55');
    }else{
      box3(0,-.22,-1.2,5.8,.37,4.1,'#39415c','#6c6d81','#2e3b57');
      box3(0,.15,-1.15,3.68,1.42,2.1,'#504762','#776982','#35435c');
      const open=shot>=4?(safe?1:Math.min(1,(tick-room.events[1].tick)*.7+.2)):0;
      box3(-.94-open*.45,1.55,-1.15,1.8,.27,2.28,'#64566f','#a18c96','#4f455b');
      box3(.94+open*.45,1.55,-1.15,1.8,.27,2.28,'#64566f','#a18c96','#4f455b');
      const beacon=project([-1.46,1.02,-.09]);
      circle(...beacon,shot>=1?18:4,shot>=1?'#ffc97142':'#745d57');
      circle(...beacon,shot>=1?5.5:3,shot>=1?'#ffdc83':'#a28068');
      if(open>0)for(let i=0;i<=4;i++){
        const p=project([(i-2)*.34,2.1+i%2*.32,-1.10-open*.24]);
        circle(...p,3.4,'#e2ebd7');
        if(i)wire([(i-3)*.34,2.1+(i-1)%2*.32,-1.10-open*.24],[(i-2)*.34,2.1+i%2*.32,-1.10-open*.24],'#e7eab7b3');
      }
    }
    // Two anonymous dialogue figures, intentionally unvoiced.
    for(const x of [-.53,.68]){
      box3(x,.0,.98,.24,.54,.28,'#595066','#aea0ab','#3e4357');
      const p=project([x,.65,.99]);circle(...p,Math.max(3.8,scale*.09),'#e4b58c');
    }
    ctx.save();ctx.globalAlpha=.77;fill(11,12,w<500?106:136,27,'#202238');ctx.restore();
    text('SHOT  '+String(shot+1).padStart(2,'0')+' / 05',w<500?64:79,25,{size:11});
    const point=k=>t.x+t.span*k/room.ticks;
    fill(0,upper,w,h-upper,'#25283b');
    line([0,upper],[w,upper],'#9f8b8d');
    const main=room.dialogue;
    fill(point(main.start),upper+9,point(main.end)-point(main.start),145,'#6671815d');
    text('对话窗',point((main.start+main.end)/2),upper+18,{color:'#dfebee',size:10});
    for(const b of room.beats){
      const x=point(b);
      line([x,upper+28],[x,h-10],'#a49ab95b');
      if(b%(room.meter*2)===0)text(String(b/(room.meter*2)+1),x,upper+39,{size:9,color:'#d7cfdb'});
    }
    for(const [i,e] of room.events.entries()){
      const x=point(e.tick);
      line([x,upper+25],[x,h-13],i?'#e5bd7fa0':'#8ec8c9ae');
      text(i?'◆ B':'◆ A',x,upper+18,{size:10,color:i?'#ffe2a3':'#baf7ed'});
    }
    for(const [i,c] of draft.entries()){
      const r=t.tracks[i],color=i?'#deae69':'#81c3ba',p=point(c.start),q=point(c.end),inside=r.y+r.h/2;
      fill(t.x,r.y,t.span,r.h,'#1e2333e3');
      if(q>p){
        const fade=Math.max(0,Math.min(point(c.fade)-point(0),(q-p)/2));
        poly([[p,inside+13],[p+fade,inside-10],[q-fade,inside-10],[q,inside+13]],active===i?'#665a53':'#50485b',color);
      }
      line([point(c.hit),r.y+2],[point(c.hit),r.y+r.h-2],color,2);
      circle(point(c.hit),inside,5.5,color);
      text(i?'B':'A',18,inside,{color,size:13});
    }
    line([point(marker),upper+30],[point(marker),h-10],'#f9e6db',1.5);
    canvas.dataset.renderer='perspective';canvas.dataset.shot=String(shot);canvas.dataset.cue=String(active);
  }
  const draw=()=>{if(frame===null)frame=requestAnimationFrame(paint);};
  canvas.addEventListener('click',e=>{
    if(!state)return;
    const b=canvas.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top,t=sceneTimeline(w,h);
    if(y<t.y||x<t.x-6||x>t.right+6)return;
    const position=Math.round(state.room.ticks*(x-t.x)/t.span),view=Math.max(0,Math.min(state.room.ticks,position));
    const track=t.tracks.findIndex(r=>y>=r.y&&y<r.y+r.h);
    onEdit(track,view);
  });
  if(typeof ResizeObserver==='function')new ResizeObserver(draw).observe(canvas);else addEventListener('resize',draw);
  return {update(next){state=next;draw();}};
}
