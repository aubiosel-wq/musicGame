import {RANGE,noteName} from './figured-bass-workshop-model.js';
const Pt=(...p)=>p,clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
function perspective(w,h){
 const a=.56,c=Math.cos(a),s=Math.sin(a),f=Math.min(w*1.18,h*1.99);
 return ([x,y,z])=>{const Y=y-11.4,Z=z+18.0,D=Z*c-Y*s;return [w*.5+x*f/D,h*.83-(Y*c+Z*s)*f/D];};
}
const index={bass:0,soprano:1,tenor:2,alto:3};
const depth=[15.5,10.9,5.55,.0];
const paint=['#f1bd87','#f0d5ac','#82c1cd','#a4dac7'];
const deck=['#605149','#605744','#456370','#41635c'];
const title=['B','S','T','A'];
const laneOrder=['bass','soprano','tenor','alto'];
const position=(count,col,part)=>{
 const k=index[part];return [(col-(count-1)/2)*2.72,.62,depth[k]];
};
const standHeight=(part,pitch)=>Number.isInteger(pitch)?.58+clamp((pitch-(part==='bass'?40:part==='soprano'?62:RANGE[part][0]))*.05,0,.9):.16;
export const framePoint=(w,h,count,slot,lane,note=null)=>{
 const [x,y,z]=position(count,slot,lane);
 return perspective(w,h)([x,y+standHeight(lane,note),z]);
};
function poly(ctx,p,pins,fill,stroke=null,wide=.85){
 ctx.beginPath();
 for(const [i,v] of pins.entries()){const [x,y]=p(v);i?ctx.lineTo(x,y):ctx.moveTo(x,y);}
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=wide;ctx.stroke();}
}
function room(c,p,w,h){
 const bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#1e2738');bg.addColorStop(.6,'#526064');bg.addColorStop(1,'#253947');
 c.fillStyle=bg;c.fillRect(0,0,w,h);
 const light=c.createRadialGradient(w*.52,h*.28,4,w*.53,h*.28,w*.58);light.addColorStop(0,'#f1b8844d');light.addColorStop(1,'#92768300');c.fillStyle=light;c.fillRect(0,0,w,h);
 poly(c,p,[Pt(-13,0,-3),Pt(13,0,-3),Pt(13,0,24),Pt(-13,0,24)],'#3c4e5d','#8e918d');
 for(let x=-12;x<=12;x+=1.35)poly(c,p,[Pt(x,.02,-3),Pt(x,.02,24)],null,'#566b7b',.65);
 for(let z=-3;z<24;z+=1.9)poly(c,p,[Pt(-13,.04,z),Pt(13,.04,z)],null,'#596d7b',.69);
 poly(c,p,[Pt(-12,0,24),Pt(12,0,24),Pt(12,7.0,24),Pt(-12,7.0,24)],'#354252','#818a90');
 for(let x=-12;x<=12;x+=1.35)poly(c,p,[Pt(x,.06,23.93),Pt(x,6.7,23.93)],null,'#546271',1);
 for(const x of [-9.3,8.6]){
  poly(c,p,[Pt(x,0,19),Pt(x+.65,0,19),Pt(x+.65,5.2,19),Pt(x,5.2,19)],'#4c4a58','#967b72');
  poly(c,p,[Pt(x+.30,1.21,18.98),Pt(x+.30,4.5,18.98)],null,'#f2bc85',1.9);
 }
}
const diameter=(w)=>Math.max(2.6,Math.min(5.7,w*.012));
function pitches(s,slot,lane){
 if(lane==='bass'||lane==='soprano')return s.brief.slots[slot][lane];
 if(s.drag?.slot===slot&&s.drag?.lane===lane)return s.drag.pitch;
 return s.draft[slot][lane==='tenor'?0:1];
}
function drawVoice(c,p,w,s,lane){
 const k=index[lane],count=s.brief.slots.length,editable=Boolean(RANGE[lane]);
 const nodes=Array.from({length:count},(_,i)=>{
  const [x,y,z]=position(count,i,lane),pitch=pitches(s,i,lane),y1=y+standHeight(lane,pitch);
  return {x,y,z,y1,pitch};
 });
 const fill=deck[k],tint=paint[k];
 poly(c,p,[Pt(nodes[0].x-1.2,.13,nodes[0].z-.66),Pt(nodes.at(-1).x+1.25,.13,nodes[0].z-.66),
  Pt(nodes.at(-1).x+1.25,.13,nodes[0].z+.67),Pt(nodes[0].x-1.2,.13,nodes[0].z+.67)],fill,tint,.68);
 for(let i=1;i<count;i++){
  const a=nodes[i-1],b=nodes[i];
  if(Number.isInteger(a.pitch)&&Number.isInteger(b.pitch))poly(c,p,[Pt(a.x,a.y1,a.z),Pt(b.x,b.y1,b.z)],null,tint,1.66);
 }
 const left=nodes[0];
 const [lx,ly]=p(Pt(left.x-1.16,left.y+.29,left.z));
 c.font='770 '+Math.max(8,Math.min(13,w*.027))+'px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillStyle=tint;c.fillText(title[k],lx,ly);
 for(const [i,n] of nodes.entries()){
  const chosen=editable&&s.selected===i&&s.lane===lane,playing=s.active===i;
  const [x,y]=p(Pt(n.x,n.y1,n.z));
  poly(c,p,[Pt(n.x,.15,n.z),Pt(n.x,n.y1,n.z)],null,chosen?'#fff1c6':tint,chosen?1.65:1.06);
  c.beginPath();c.arc(x,y,diameter(w)+(chosen?1:0),0,Math.PI*2);c.fillStyle=playing?'#fff0d0':Number.isInteger(n.pitch)?tint:'#2e3e4c';c.fill();
  c.strokeStyle=chosen?'#fff4cc':tint;c.lineWidth=chosen?2:1.1;c.stroke();
  if(w>=370||chosen){
   c.font='690 '+Math.max(8,Math.min(11,w*.020))+'px system-ui';c.fillStyle=chosen?'#ffeddc':'#f0ece0';
   c.fillText(Number.isInteger(n.pitch)?noteName(n.pitch):String(i+1),x,y-8);
  }
 }
}
export function mountBass(canvas,select,write){
 let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{/* native fallback */}
 if(!ctx){canvas.dataset.renderer='unavailable';return {render(){}};}
 canvas.dataset.renderer='perspective';
 const win=canvas.ownerDocument.defaultView;
 const bg=canvas.ownerDocument.createElement('canvas');let back;
 try{back=bg.getContext('2d',{alpha:false});}catch{/* direct draw */}
 let w=0,h=0,dpr=0,state,p,gesture=null;
 function render(){
  if(!state)return;const r=canvas.getBoundingClientRect(),nw=Math.max(1,Math.round(r.width)),nh=Math.max(1,Math.round(r.height)),nd=Math.min(win.devicePixelRatio||1,2,1600/nw);
  if(w!==nw||h!==nh||dpr!==nd){
   w=nw;h=nh;dpr=nd;p=perspective(w,h);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
   ctx.setTransform(dpr,0,0,dpr,0,0);
   if(back){bg.width=canvas.width;bg.height=canvas.height;back.setTransform(dpr,0,0,dpr,0,0);room(back,p,w,h);}
  }
  if(back)ctx.drawImage(bg,0,0,w,h);else room(ctx,p,w,h);
  const drawState=gesture?.changed?{...state,drag:gesture}:state;
  for(const lane of laneOrder)drawVoice(ctx,p,w,drawState,lane);
 }
 canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0||e.isPrimary===false||!state)return;
  const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*w/r.width,y=(e.clientY-r.top)*h/r.height;
  let best=Math.min(29,Math.max(14,w*.059)),target=null;
  for(const lane of ['tenor','alto'])for(let slot=0;slot<state.draft.length;slot++){
   const n=pitches(state,slot,lane),[u,v]=framePoint(w,h,state.draft.length,slot,lane,n),d=Math.hypot(u-x,v-y);
   if(d<best){best=d;target={lane,slot,pitch:n};}
  }
  if(!target)return;
  e.preventDefault();canvas.setPointerCapture(e.pointerId);select(target.slot,target.lane);
  gesture={...target,key:e.pointerId,anchor:e.clientY,pitch:target.pitch??(target.lane==='tenor'?55:63),initial:target.pitch??(target.lane==='tenor'?55:63),changed:false};
 });
 canvas.addEventListener('pointermove',e=>{
  if(!gesture||gesture.key!==e.pointerId)return;
  const dist=gesture.anchor-e.clientY,step=Math.round(dist/Math.max(4,h*.022));
  if(Math.abs(dist)>3||gesture.changed){
   gesture.changed=true;gesture.pitch=clamp(gesture.initial+step,...RANGE[gesture.lane]);render();
  }
 });
 canvas.addEventListener('pointerup',e=>{
  if(!gesture||gesture.key!==e.pointerId)return;
  const update=gesture;gesture=null;
  if(update.changed)write(update.slot,update.lane,update.pitch);
  render();
 });
 canvas.addEventListener('pointercancel',()=>{gesture=null;render();});
 canvas.addEventListener('lostpointercapture',()=>{if(gesture){gesture=null;render();}});
 if(win.ResizeObserver)new win.ResizeObserver(render).observe(canvas);else win.addEventListener('resize',render);
 return {render(next){state=next;render();}};
}
