import {BEATS,REGIONS,cumulative,atBeat} from './interpretation-studio-model.js';
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),sub=(a,b)=>a.map((v,i)=>v-b[i]),unit=a=>a.map(v=>v/Math.hypot(...a));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const eye=[2.25,8.45,-19.24],ahead=unit(sub([0,3.10,4.95],eye)),right=unit(cross([0,1,0],ahead)),up=cross(ahead,right);
const world=t=>-8.80+17.6*t;
const rails={A:{z:7.4,y:3.51,ink:'#b8ecfa',light:'149,209,247'},B:{z:4.30,y:2.15,ink:'#ffd2a9',light:'249,175,121'}};
const rgb=['159,231,215','198,183,252','251,191,145','231,171,201'];
const regionColor=['#b1e9d8','#d3c4f2','#ffd3a9','#f3bfd9'];
export function interpretationProject(w,h){
 const s=Math.min(w*1.12,h*2.44);
 return p=>{const d=sub(p,eye),z=Math.max(.25,dot(d,ahead));return[w*.5+s*dot(d,right)/z,h*.506-s*dot(d,up)/z,z];};
}
export const regionPoint=(P,i)=>P([world((i+.5)/4),.82,1.12]);
const font=(w)=>Math.max(7,Math.min(14,w*.014));
function poly(ctx,P,p,fill,line,width=1){
 const pts=p.map(P);ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(const [x,y]of pts.slice(1))ctx.lineTo(x,y);
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}if(line){ctx.strokeStyle=line;ctx.lineWidth=width;ctx.stroke();}
}
function label(ctx,[x,y],s,z,c,dy=0){
 ctx.fillStyle=c;ctx.font='650 '+z+'px ui-monospace,monospace';ctx.textAlign='center';ctx.fillText(s,x,y+dy);
}
function glow(ctx,[x,y],radius,color,opacity){
 const g=ctx.createRadialGradient(x,y,0,x,y,radius);g.addColorStop(0,'rgba('+color+','+opacity+')');g.addColorStop(1,'rgba('+color+',0)');
 ctx.fillStyle=g;ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
}
function room(ctx,P,w,h){
 const draw=(p,f,c,k)=>poly(ctx,P,p,f,c,k);
 const voids=ctx.createLinearGradient(0,0,0,h);voids.addColorStop(0,'#202a39');voids.addColorStop(.61,'#353e56');voids.addColorStop(1,'#272d41');
 ctx.fillStyle=voids;ctx.fillRect(0,0,w,h);
 glow(ctx,[w*.47,h*.31],w*.62,'135,171,235',.26);glow(ctx,[w*.57,h*.72],w*.50,'227,151,127',.13);
 draw([[-18,.01,-6],[18,.01,-6],[18,.01,20],[-18,.01,20]],'#39445a','#8193ad80');
 for(let x=-18;x<=18;x++)draw([[x,.024,-6],[x,.024,20]],null,x%3===0?'#aab3d057':'#aab3d01f',.8);
 for(let z=-6;z<=20;z++)draw([[-18,.024,z],[18,.024,z]],null,z%3===0?'#aab3d057':'#aab3d01f',.8);
 for(const z of [15.3,11.6,8.6]){
  const a=[[-10.65,0,z],...Array.from({length:45},(_,i)=>{const t=Math.PI*(1-i/44);return[10.65*Math.cos(t),3.55+4.68*Math.sin(t),z];}),[10.65,0,z]];
  draw(a,null,'#374156',w*.018);draw(a,null,'#b7c7e5aa',1.2);
  for(const x of [-10.04,10.04]){
   const p=P([x,2.85,z]);glow(ctx,p,Math.max(15,w*.04),'196,191,255',.51);draw([[x-.062,2.26,z],[x+.07,2.26,z],[x+.07,3.4,z],[x-.062,3.4,z]],'#d7d0ff','#9991cb');
  }
 }
 for(const r of Object.values(rails)){
  for(const x of [-8.68,-4.45,0,4.40,8.65])draw([[x,.06,r.z+.49],[x,r.y-.18,r.z+.49]],null,r.ink+'5d',2.2);
  draw([[-8.91,r.y-.25,r.z],[8.91,r.y-.25,r.z],[8.91,r.y+.02,r.z],[-8.91,r.y+.02,r.z]],'#303b51',r.ink+'83',1.05);
  draw([[-8.91,r.y+.02,r.z],[8.91,r.y+.02,r.z],[8.91,r.y+.02,r.z+1.17],[-8.91,r.y+.02,r.z+1.17]],'#536078',r.ink+'a2',1.11);
 }
}
function tracks(ctx,P,w,state){
 const study=state.study,actual=state.visible;
 const draw=(p,f,c,k)=>poly(ctx,P,p,f,c,k);
 for(const track of study.versions){
  const r=rails[track.name],steps=cumulative(track.ms),boundary=steps.at(-1);
  const xAt=b=>world(actual?atBeat(steps,b)/boundary:b/BEATS);
  const floor=r.z+.06,back=r.z+1.10,y=r.y+.05;
  for(const chunk of REGIONS){
   const a=xAt(chunk.start),b=xAt(chunk.end),active=chunk.i===state.region,c=regionColor[chunk.i];
   draw([[a,y,floor],[b,y,floor],[b,y,back],[a,y,back]],c+(active?'63':'25'),c+(active?'ba':'5d'),active?1.3:.6);
  }
  for(let i=0;i<=BEATS;i++){
   const a=xAt(i),border=i%3===0;
   draw([[a,y+.025,floor],[a,y+.025,back]],null,(border?r.ink:'#a1afc5')+(border?'e9':'95'),border?1.5:.78);
   if(i<BEATS&&!border)label(ctx,P([a,y+.15,floor-.02]),String(i+1),Math.max(6,font(w)-2),'#e4d8dc',2);
  }
  for(const note of study.notes.filter(n=>n.voice==='upper')){
   const x=xAt(note.beat)+.02,h=.15+(note.pitch-64)*.023,z=r.z+.56,a=.028;
   draw([[x-a,y,z],[x+a,y,z],[x+a,y+h,z],[x-a,y+h,z]],r.ink+'ac',null);
   draw([[x-.067,y+h-.05,z],[x+.067,y+h-.05,z],[x+.067,y+h+.065,z],[x-.067,y+h+.065,z]],r.ink,null);
  }
  label(ctx,P([-9.31,y+.19,floor]),track.name,font(w)+2,r.ink,0);
  if(actual&&state.side===track.name&&state.cursor!=null&&state.cursor>=0&&state.cursor<=boundary){
   const x=world(state.cursor/boundary);
   draw([[x,r.y+.02,r.z-.1],[x,r.y+.79,r.z-.1],[x,r.y+.79,r.z+1.26],[x,r.y+.02,r.z+1.26]],r.ink+'29',r.ink,1.14);
  }
 }
 for(const r of REGIONS){
  const x=world((r.i+.5)/4),c=regionColor[r.i],on=r.i===state.region;
  if(on)glow(ctx,regionPoint(P,r.i),Math.max(15,w*.077),rgb[r.i],.29);
  draw([[x-1.42,.16,.25],[x+1.42,.16,.25],[x+1.42,.16,2.06],[x-1.42,.16,2.06]],'#49516a',c+(on?'e5':'69'),1.2);
  draw([[x-1.20,.41,.68],[x+1.20,.41,.68],[x+1.20,1.12,1.53],[x-1.20,1.12,1.53]],on?'#677589':'#4b5b73',c+(on?'ff':'90'),1.2);
  label(ctx,regionPoint(P,r.i),'0'+(r.i+1),font(w),c,2);
 }
}
export function mountInterpretation(canvas,select){
 let ctx,bg,bgc;
 try{ctx=canvas.getContext('2d',{alpha:false});bg=canvas.ownerDocument.createElement('canvas');bgc=bg.getContext('2d',{alpha:false});}catch{}
 if(!ctx||!bgc){canvas.dataset.isRenderer='unavailable';return{available:false,render(){}};}
 const win=canvas.ownerDocument.defaultView;let w=0,h=0,dpr=0,P=interpretationProject(1,1),state;
 function paint(){
  const rect=canvas.getBoundingClientRect(),nw=Math.max(1,Math.round(rect.width)),nh=Math.max(1,Math.round(rect.height)),d=Math.max(1,Math.min(win.devicePixelRatio||1,1.65,1500/nw));
  if(w!==nw||h!==nh||dpr!==d){w=nw;h=nh;dpr=d;P=interpretationProject(w,h);bg.width=canvas.width=Math.round(w*d);bg.height=canvas.height=Math.round(h*d);ctx.setTransform(d,0,0,d,0,0);bgc.setTransform(d,0,0,d,0,0);room(bgc,P,w,h);}
  ctx.drawImage(bg,0,0,w,h);if(state)tracks(ctx,P,w,state);
 }
 canvas.addEventListener('click',e=>{
  const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
  const q=REGIONS.map(({i})=>{const [a,b]=regionPoint(P,i);return{i,d:Math.hypot(x-a,(y-b)*.9)};}).sort((a,b)=>a.d-b.d)[0];
  if(q?.d<Math.max(26,Math.min(74,w*.117)))select(q.i);
 });
 if(typeof win.ResizeObserver==='function')new win.ResizeObserver(paint).observe(canvas);
 win.addEventListener('resize',paint);canvas.dataset.isRenderer='perspective';
 return{available:true,render(s){state=s;paint();}};
}
