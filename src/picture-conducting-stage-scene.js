import {picturedAt} from './picture-conducting-stage-model.js';
const P=(...a)=>a;
const panel=(ctx,project,coords,fill,stroke=null,width=1)=>{
 ctx.beginPath();coords.forEach((pt,i)=>{const [x,y]=project(pt);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
};
const hue=['#edb781','#9dd8d9','#c7a6e2'];
const projection=(w,h,shot)=>{
 const a=.47+.03*shot,c=Math.cos(a),s=Math.sin(a),f=Math.min(w*1.23,h*1.96);
 return ([x,y,z])=>{
  const Y=y-8.6,Z=z+15.6,D=Z*c-Y*s;
  return [w*.5+(x-(shot===2?.8:shot===0?-.7:0))*f/D,h*.82-(Y*c+Z*s)*f/D];
 };
};
const bump=(t,at,span)=>Math.max(0,1-Math.abs(t-at)/span);
const clamp=x=>Math.max(0,Math.min(1,x));
function box(c,p,x,y,z,w,h,d,front,side,top,line='#777981'){
 const X=x+w,Z=z+d,Y=y+h;
 panel(c,p,[P(x,y,z),P(X,y,z),P(X,Y,z),P(x,Y,z)],front,line,.8);
 panel(c,p,[P(X,y,z),P(X,y,Z),P(X,Y,Z),P(X,Y,z)],side,line,.8);
 panel(c,p,[P(x,Y,z),P(X,Y,z),P(X,Y,Z),P(x,Y,Z)],top,line,.8);
}
function set(c,p,w,h,hangar,shot){
 const sky=c.createLinearGradient(0,0,0,h);sky.addColorStop(0,hangar?'#1d2034':'#172837');sky.addColorStop(.62,hangar?'#553f52':'#3c5260');sky.addColorStop(1,'#182b39');
 c.fillStyle=sky;c.fillRect(0,0,w,h);
 const glow=c.createRadialGradient(w*(shot===2?.68:.38),h*.28,3,w*.56,h*.31,w*.61);
 glow.addColorStop(0,hangar?'#e2a78d62':'#ffc08355');glow.addColorStop(1,'#9a609300');c.fillStyle=glow;c.fillRect(0,0,w,h);
 panel(c,p,[P(-14,0,-5),P(14,0,-5),P(15,0,24),P(-15,0,24)],hangar?'#403a53':'#315568','#8e8b8e');
 for(let x=-14;x<=14;x+=1.45)panel(c,p,[P(x,.015,-5),P(x,.015,24)],null,hangar?'#5c5065':'#407486',.7);
 for(let z=-4;z<24;z+=1.85)panel(c,p,[P(-14,.025,z),P(14,.025,z)],null,hangar?'#5b5269':'#4b708c',.75);
 for(const x of [-10.3,9.4]){
  box(c,p,x,0,13.3,.65,6.1,.65,'#51475b','#332e42','#b48c83');
  panel(c,p,[P(x+.33,4.7,13.28),P(x+.33,5.6,13.28)],null,'#fad098',2);
 }
 panel(c,p,[P(-8.4,4.5,16),P(8.4,4.5,16),P(8.4,6.7,16),P(-8.4,6.7,16)],hangar?'#453045':'#304658','#7e818e');
}
function canal(c,p,t,scene,shot){
 const [lantern,boat,winch]=scene.events.map(e=>e.time);
 const swing=t<lantern?Math.cos(t*3.2)*.70*(1-clamp(t/lantern)):.0;
 box(c,p,-6.3,0,7.6,1.15,5.8,1.2,'#4c4246','#292f3b','#86786f');
 panel(c,p,[P(-5.7,5.55,8.05),P(-3.0,5.55,8.05),P(-3+swing,3.75,8.05)],null,'#cfad85',2.2);
 box(c,p,-3.32+swing,3.32,7.80,.64,.6,.52,t>=lantern?'#f5bc83':'#aa755e','#705961','#edcf9f','#a0847a');
 // The vessel centre reaches this foreground portal at the authored cue time.
 const local=clamp((t-(boat-.45))/2.4),bx=-.65+5.25*local,bz=11-7.3*local;
 box(c,p,-1.4,0,9.65,.26,2.89,.35,'#655267','#383a4d','#b78c84');
 box(c,p,1.81,0,9.65,.26,2.89,.35,'#655267','#383a4d','#b78c84');
 panel(c,p,[P(-1.27,2.75,9.63),P(1.94,2.75,9.63)],null,'#dfb786',1.6);
 panel(c,p,[P(bx-1.65,.15,bz),P(bx+1.65,.15,bz),P(bx+.86,.31,bz+2.15),P(bx-.88,.31,bz+2.15)],'#223743','#a4b7bd',1.05);
 box(c,p,bx-.59,.17,bz+.48,1.12,.72,.96,'#864f57','#613f54','#d2a593');
 box(c,p,5.2,0,8.0,1.6,.85,.94,'#6c5148','#4b4653','#c19b7d');
 const angle=(Math.min(t,winch)*5)%6.29;
 panel(c,p,[P(6,.95,8.05),P(6+.76*Math.cos(angle),.95+.55*Math.sin(angle),8.05)],null,'#f3c482',2.4);
 if(bump(t,scene.quiet.time,.31)>.12)panel(c,p,[P(-6,.05,4.2),P(7,.05,4.65)],null,'#b9dfe7',1.8);
}
function hangar(c,p,t,scene,shot){
 const [weight,wing,launch]=scene.events.map(e=>e.time);
 box(c,p,-5.6,0,6.95,1.5,.7,1.2,'#624a60','#48394f','#9f7984');
 const y=.7+2.5*(1-clamp((t-(weight-.7))/.7));
 box(c,p,-5.26,y,7.1,.82,.73,.74,'#a67773','#553b4d','#ebbc92');
 box(c,p,1.1,0,7.0,2.25,.68,1.35,'#675668','#43394f','#a68c83');
 const wingWidth=.53+2.68*clamp((t-(wing-.54))/.54),lift=clamp((t-launch)/1.5),x=2.25+lift*3.6,z=7.9+lift*4.15,vy=.91+lift*4.3;
 panel(c,p,[P(x-wingWidth,vy,z),P(x,vy+.73,z-.65),P(x+wingWidth,vy,z),P(x,vy+.10,z+2.15)],'#8abfc8','#e4d0ae',1.5);
 panel(c,p,[P(x,vy+.73,z-.65),P(x,vy+.10,z+2.15)],null,'#445768',1.45);
 if(bump(t,scene.quiet.time,.29)>.13)panel(c,p,[P(-8,4.45,15.4),P(8,6.35,15.25)],null,'#e7c9a9',1.45);
}
const stations=[-.65,3.12,6.89].map(x=>[x-3.12,.55,-1.1]);
export const padPoint=(w,h,shot,i)=>projection(w,h,shot)(stations[i]);
export function mountPicture(canvas,pad){
 let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{/* native fallback */}
 if(!ctx){canvas.dataset.renderer='unavailable';return {render(){}};}
 canvas.dataset.renderer='perspective';
 const win=canvas.ownerDocument.defaultView;
 let w=0,h=0,dpr=0,state,p,part=-1;
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
 function draw(){
  if(!state)return;
  const r=canvas.getBoundingClientRect(),nw=Math.max(1,Math.round(r.width)),nh=Math.max(1,Math.round(r.height)),nd=Math.min(win.devicePixelRatio||1,2,1600/nw);
  const moment=picturedAt(state.scene,state.time),shot=moment.section;
  if(w!==nw||h!==nh||dpr!==nd){
   w=nw;h=nh;dpr=nd;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);part=-1;
  }
  if(part!==shot){p=projection(w,h,shot);part=shot;}
  const inHangar=state.scene.palette==='hangar';
  const time=reduced.matches?(moment.event?.time??state.scene.anchors[shot]):state.time;
  set(ctx,p,w,h,inHangar,shot);
  if(inHangar)hangar(ctx,p,time,state.scene,shot);else canal(ctx,p,time,state.scene,shot);
  const actual=moment.event,glow=actual&&!actual.silent&&state.time-actual.time<.25;
  if(glow){
   const x=shot===0?-4.55:shot===1?1:5.8;
   panel(ctx,p,[P(x-.55,.09,4.4),P(x+.55,.09,4.4),P(x+.55,.09,5.45),P(x-.55,.09,5.45)],'#e8c4a2','#f6e2b9',.7);
  }
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='760 '+Math.max(11,Math.min(18,w*.034))+'px system-ui';
  for(const [i,[x,y,z]] of stations.entries()){
   box(ctx,p,x-1.25,.10,z-.47,2.5,.42,1.18,'#453d51','#3a384a',hue[i]);
   const [u,v]=p(P(x,y,z));ctx.fillStyle='#17232f';ctx.fillText(String(i+1),u,v);
  }
 }
 canvas.addEventListener('pointerdown',event=>{
  if(event.button!==0||event.isPrimary===false||!state?.isLive)return;
  const r=canvas.getBoundingClientRect(),x=(event.clientX-r.left)*w/r.width,y=(event.clientY-r.top)*h/r.height;
  let best=Math.min(45,Math.max(18,w*.067)),choice=-1;
  stations.forEach((pt,i)=>{const[a,b]=p(pt);const d=Math.hypot(a-x,b-y);if(d<best){best=d;choice=i;}});
  if(choice>=0){event.preventDefault();pad(['a','b','c'][choice],event);}
 });
 if(win.ResizeObserver)new win.ResizeObserver(draw).observe(canvas);else win.addEventListener('resize',draw);
 return {render(next){state=next;draw();}};
}
