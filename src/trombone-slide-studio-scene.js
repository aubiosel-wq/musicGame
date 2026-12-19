// The bell and the U-slide are original perspective geometry. Any moving
// position belongs to the actual draft playback plan, never the reference.
const V=(x,y,z)=>[x,y,z];
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const m=Math.hypot(...a);return a.map(v=>v/m);};
const lerp=(a,b,t)=>a+(b-a)*t;
const looks={guide:{wall:'#403747',plinth:'#59464f',wood:'#65606a',top:'#2f3040',flood:'#dcac7f',rim:'#b59484',note:'#eac59b'},transfer:{wall:'#364655',plinth:'#465761',wood:'#526674',top:'#2b3c50',flood:'#a0c5cb',rim:'#a28d96',note:'#ecd5b8'}};
const cache=new WeakMap();
const xy=a=>a;
function bx(x,y,w,h){return{x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2};}
const slidePosition=n=>Number.isFinite(n)&&n>=1&&n<=7;
const length=p=>(2**((clamp(p,1,7)-1)/12)-1)/(Math.SQRT2-1);
const stopX=p=>1.46+length(p)*5.07;
function camera(frame){
 const eye=V(-3.7,4.45,-12.9),look=V(.66,1.58,3.37),f=unit(sub(look,eye)),r=unit(cross([0,1,0],f)),u=unit(cross(f,r));
 const raw=p=>{const v=sub(p,eye),d=dot(v,f);return [dot(v,r)/d,-dot(v,u)/d,d];};
 const bound=[V(-5.4,0,0),V(7,0,0),V(-5.4,0,7.7),V(7,0,7.7),V(-5.4,4.4,7.6),V(7,4.4,7.6)].map(raw);
 const X=bound.map(a=>a[0]),Y=bound.map(a=>a[1]),minX=Math.min(...X),maxX=Math.max(...X),minY=Math.min(...Y),maxY=Math.max(...Y);
 const k=Math.min((frame.w-6)/(maxX-minX),(frame.h-4)/(maxY-minY));
 const sx=frame.x+frame.w*.49-(minX+maxX)*k*.5,sy=frame.y+frame.h*.53-(minY+maxY)*k*.5;
 return p=>{const [x,y,d]=raw(p);return[sx+x*k,sy+y*k,d];};
}
export function projectTromboneSlideTheatre(w,h,study,view={}){
 const selectedEndpoint=view.selectedEndpoint??view.endpoint??0,frame={x:9,y:57,w:Math.max(1,w-18),h:Math.max(92,h-270)},project=camera(frame);
 const targets=[],endW=(w-23)/2;
 if(endW>=44)for(let index=0;index<2;index++){
  targets.push({...bx(8+endW/2+index*(endW+7),30,endW,44),kind:'endpoint',value:index,index,id:'endpoint-'+index});
 }
 const posW=(w-16-3*5)/4;
 if(posW>=44){
  for(const [i,value] of study.positions.entries()){
   const x=8+posW*.5+(i%4)*(posW+5),y=h-143+Math.floor(i/4)*48;
   targets.push({...bx(x,y,posW,44),kind:'position',value,index:i,id:'position-'+value});
  }
  for(const [i,value] of study.partials.entries()){
   const x=8+posW*.5+i*(posW+5);
   targets.push({...bx(x,h-28,posW,44),kind:'partial',value,index:i,id:'partial-'+value});
  }
 }
 const committed=view.draft?.endpoints?.[selectedEndpoint]??null;
 const play=view.play,hiddenOuter=play?.scope==='draft'&&['gap','silence'].includes(play.phase);
 let shown=slidePosition(committed?.position)?committed.position:null;
 if(play?.scope==='draft'&&['attack','hold','glide'].includes(play.phase)){
  const reducedStart=view.draft?.endpoints?.[0]?.position;
  const mechanical=view.reducedMotion&&play.phase==='glide'?reducedStart:play.physicalPosition;
  shown=slidePosition(mechanical)?mechanical:null;
 }else if(hiddenOuter)shown=null;
 // Reference has no mechanical position. The user's previously written
 // stationary position may remain as context, but ref input cannot move it.
 const stagePosition=shown??3.65;
 const rail={x0:22,x1:w-22,y:h-210};
 const time=p=>lerp(rail.x0,rail.x1,length(p));
 return {w,h,frame,project,targets,selectedEndpoint,shown,stagePosition,hiddenOuter,rail,time};
}
export function hitTromboneSlideTheatre(p,x,y){
 return p.targets.find(t=>x>=t.left&&x<=t.right&&y>=t.top&&y<=t.bottom)??null;
}
function path(c,p,pts,fill,line,width=.84,closed=!!fill){
 c.beginPath();pts.forEach((a,i)=>{const b=p(a);if(i)c.lineTo(b[0],b[1]);else c.moveTo(b[0],b[1]);});if(closed)c.closePath();
 if(fill){c.fillStyle=fill;c.fill();}if(line){c.strokeStyle=line;c.lineWidth=width;c.stroke();}
}
function rr(c,x,y,w,h,r,fill,edge){
 c.beginPath();c.roundRect(x,y,w,h,r);if(fill){c.fillStyle=fill;c.fill();}if(edge){c.strokeStyle=edge;c.lineWidth=.87;c.stroke();}
}
function ellipse(c,x,y,rx,ry,rotate,fill,edge){
 c.beginPath();c.ellipse(x,y,rx,ry,rotate,0,Math.PI*2);if(fill){c.fillStyle=fill;c.fill();}if(edge){c.strokeStyle=edge;c.lineWidth=.81;c.stroke();}
}
function text(c,txt,x,y,px,ink='#f9ede2',align='center',weight=680){
 c.font=weight+' '+px+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillStyle=ink;c.fillText(txt,x,y);
}
function glow(c,x,y,r,ink){
 const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,ink);g.addColorStop(1,ink.slice(0,7)+'00');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}
function clip(c,p){const f=p.frame;c.beginPath();c.roundRect(f.x,f.y,f.w,f.h,7);c.clip();}
function tube(c,p,points,width,ink='#daa375',light='#ffe2ae'){
 const screen=points.map(p);c.save();c.lineCap='round';c.lineJoin='round';
 path(c,xy,screen,null,'#4b424de8',width+2.1);path(c,xy,screen,null,ink,width);
 path(c,xy,screen.map(([x,y])=>[x,y-.48]),null,light,Math.max(.62,width*.26));c.restore();
}
function shell(c,p,study){
 const {w,h,frame:f,project:P}=p,s=looks[study.id]??looks.guide;
 const g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,'#333340');g.addColorStop(.63,'#373643');g.addColorStop(1,'#2c3440');c.fillStyle=g;c.fillRect(0,0,w,h);
 c.save();clip(c,p);
 const bg=c.createLinearGradient(f.x,f.y,f.x+f.w,f.y+f.h);bg.addColorStop(0,s.top);bg.addColorStop(1,s.wall);c.fillStyle=bg;c.fillRect(f.x,f.y,f.w,f.h);
 path(c,P,[V(-5.25,0,7.35),V(6.8,0,7.35),V(6.8,3.98,7.35),V(-5.25,3.98,7.35)],s.wall,s.rim);
 path(c,P,[V(-5.25,0,-.05),V(-5.25,0,7.31),V(-5.25,3.98,7.31),V(-5.25,3.98,-.05)],s.plinth,s.rim);
 path(c,P,[V(-5.25,0,-.09),V(6.8,0,-.09),V(6.8,0,7.4),V(-5.25,0,7.4)],s.wood,s.rim);
 for(let x=-4.9;x<6.7;x+=.65)path(c,P,[V(x,.009,-.09),V(x,.009,7.4)],null,'#cabaaf4e',.68);
 for(let z=.2;z<7.3;z+=.87)path(c,P,[V(-5.24,.011,z),V(6.79,.011,z)],null,'#242b4573',.68);
 for(let i=0;i<12;i++){
  const x=-4.97+i*.97;
  path(c,P,[V(x,.3,7.326),V(x,3.67,7.326)],null,'#e0bba15b',.72);
  path(c,P,[V(x+.30,.41,7.312),V(x+.76,.41,7.312),V(x+.76,3.37,7.312),V(x+.30,3.37,7.312)],null,'#e3c0a339',.69,true);
 }
 const lx=P(V(2.81,3.34,5.4)),rx=P(V(-2.37,3.49,5.25));
 glow(c,lx[0],lx[1],f.w*.215,s.flood+'51');glow(c,rx[0],rx[1],f.w*.15,s.flood+'33');
 for(const x of [-2.5,0.61,3.35])path(c,P,[V(x,.018,2.7),V(x+.39,.018,2.7),V(x+.39,.018,5.65),V(x,.018,5.65)],'#8f6e6782','#c8a88e9e',.68);
 const width=clamp(f.w*.0135,3.4,7.5);
 tube(c,P,[V(-4.51,1.24,2.75),V(-3.60,1.24,2.75),V(3.35,1.24,2.75)],width,'#bea391','#fce5c4');
 tube(c,P,[V(-3.60,1.56,2.77),V(3.35,1.56,2.77)],width,'#b39585','#f5dbc0');
 tube(c,P,[V(-4.29,1.23,2.75),V(-4.42,1.48,2.81),V(-4.11,1.95,3.18),V(-3.70,2.11,3.61),V(-3.12,2.12,3.88),V(-2.40,2.12,3.91)],width*.88,'#d5a278','#ffe2ae');
 tube(c,P,[V(-2.2,1.25,2.76),V(-2.2,2.09,3.88)],width*.6,'#b99178','#ebd0a4');
 const mouth=P(V(-4.67,1.24,2.74));ellipse(c,mouth[0],mouth[1],width*.48,width*.69,-.12,'#b9a2a4','#f3d9c2');
 const profile=[[-3.1,.076],[-2.0,.084],[-.8,.10],[.65,.135],[1.80,.19],[2.96,.32],[3.70,.51],[4.25,.79],[4.53,1.02]];
 const bellYZ=[2.12,3.93],shades=['#655058','#9a675c','#d49d72','#eec190','#f3d3a4','#d5a478','#8b625c','#77535a'];
 const section=(i,j)=>{const [x,r]=profile[i],a=j*Math.PI/4;return V(x,bellYZ[0]+r*Math.sin(a),bellYZ[1]+r*Math.cos(a));};
 for(let i=0;i<profile.length-1;i++)for(let j=0;j<8;j++){
  path(c,P,[section(i,j),section(i+1,j),section(i+1,j+1),section(i,j+1)],shades[j],null);
 }
 path(c,P,Array.from({length:21},(_,i)=>{const a=2*Math.PI*i/20;return V(4.545,bellYZ[0]+1.02*Math.sin(a),bellYZ[1]+1.02*Math.cos(a));}),'#6f5052','#f0bd8f',1.25);
 path(c,P,Array.from({length:19},(_,i)=>{const a=2*Math.PI*i/18;return V(4.552,bellYZ[0]+.79*Math.sin(a),bellYZ[1]+.79*Math.cos(a));}),'#403442','#c98e76',.83);
 c.restore();rr(c,f.x,f.y,f.w,f.h,7,null,s.rim);
}
function backdrop(c,p,study){
 const q=c.canvas,d=q?.ownerDocument;
 if(!d?.createElement||q.width<1||q.height<1||q.width>2100||q.height>1550){shell(c,p,study);return;}
 const key=[p.w,p.h,q.width,q.height,study.id].join('|');let prior=cache.get(c);
 if(prior?.key!==key)try{
  const b=d.createElement('canvas');b.width=q.width;b.height=q.height;
  const ctx=b.getContext('2d',{alpha:false});if(!ctx){shell(c,p,study);return;}
  ctx.setTransform(b.width/p.w,0,0,b.height/p.h,0,0);shell(ctx,p,study);prior={key,b};cache.set(c,prior);
 }catch{shell(c,p,study);return;}
 c.drawImage(prior.b,0,0,p.w,p.h);
}
function outer(c,p,focus){
 const P=p.project,X=stopX(p.stagePosition),a=X-5.03,width=clamp(p.frame.w*.016,4,8.8),ink=focus?'#d9a26e':'#a39391',shine=focus?'#ffe4ad':'#d6c7c0';
 const y=1.40,rad=.16,z=2.73;
 const U=Array.from({length:19},(_,i)=>{const t=-Math.PI/2+i*Math.PI/18;return V(X+Math.cos(t)*.42,y+rad*Math.sin(t),z);});
 c.save();clip(c,p);
 const long=[V(a,y-rad,z),...U,V(a,y+rad,z)];
 tube(c,P,long,width,ink,shine);
 tube(c,P,[V(a+.33,y-rad,z),V(a+.33,y+rad,z)],width*.68,ink,shine);
 if(focus){const at=P(V(X+.39,y,z));glow(c,at[0],at[1],15,'#fbd9a668');}
 c.restore();
}
export function drawTromboneSlideTheatre(c,p,study,view={}){
 backdrop(c,p,study);
 const {w,h,frame:f,rail:r,targets,selectedEndpoint:i}=p,s=looks[study.id]??looks.guide;
 const play=view.play,selectedPosition=view.selectedPosition??view.position,selectedPartial=view.selectedPartial??view.partial;
 const written=view.draft?.endpoints?.[i]??null,committed=written?.position;
 if(!p.hiddenOuter)outer(c,p,p.shown!==null);
 const status=play?.scope==='reference'?'目标音 · 不给把位':play?.scope==='draft'&&play.phase==='gap'?'两次起音之间的空隙':
  play?.scope==='draft'&&play.phase==='glide'?(view.reducedMotion?'同层滑行 · 静态示意':'本次同层滑行'):
  play?.scope==='draft'&&p.shown!==null?'当前实际发声：第 '+p.shown+' 位':
  p.shown!==null?'已写把位：'+committed:'当前没有已写把位';
 rr(c,f.x+6,f.y+7,Math.min(f.w-12,171),22,4,'#242637d9','#ba9e96');
 text(c,status,f.x+12,f.y+18,10.25,'#f7dec2','left');
 path(c,xy,[[r.x0,r.y],[r.x1,r.y]],null,s.rim,.95);
 for(const pos of study.positions){
  const x=p.time(pos),pick=pos===selectedPosition,locked=pos===committed;
  path(c,xy,[[x,r.y-3],[x,r.y+5]],null,pick?'#ffe3b9':locked?'#d6e9d8':'#c0a2a6',pick?1.52:.83);
  ellipse(c,x,r.y-2,pick?3.1:2,pick?3.1:2,pick?'#f2c28d':locked?'#a8ddcf':'#bdb2bb',null);
  text(c,String(pos),x,r.y+13,9.2,pick?'#ffe2b4':'#ead5d1');
 }
 if(p.shown!==null){const x=p.time(p.shown);path(c,xy,[[x,r.y-10],[x,r.y-4]],null,'#b6e0d6',1.29);}
 text(c,'七个把位 / 近 → 远',12,h-178,10.55,'#f0caaa','left');
 text(c,'另选分音层',12,h-61,10.55,'#f0caaa','left');
 for(const t of targets){
  if(t.kind==='endpoint'){
   const target=study.targets[t.value],selected=i===t.value;
   rr(c,t.left,t.top,t.w,t.h,6,selected?'#edcca8':'#455062',selected?'#ffe3be':'#ad9398');
   text(c,'端点 '+(t.value===0?'A':'B'),t.x,t.y-8,9.9,selected?'#332b39':'#fff2e5');
   text(c,'目标 '+target.pitch,t.x,t.y+9,10.5,selected?'#332b39':'#f0dbcf');continue;
  }
  const isPosition=t.kind==='position',chosen=t.value===(isPosition?selectedPosition:selectedPartial),locked=t.value===(isPosition?written?.position:written?.partial);
  rr(c,t.left,t.top,t.w,t.h,6,chosen?'#e9c8a5':'#444b5e',chosen?'#ffe0bf':locked?'#b3d9d0':'#ad9194');
  const ink=chosen?'#362e3b':'#fff2e6';
  text(c,isPosition?'第 '+t.value+' 位':'第 '+t.value+' 分音',t.x,t.y,10.9,ink);
  if(locked)ellipse(c,t.right-8,t.top+8,1.85,1.85,0,chosen?'#735e57':'#b7e2d2',null);
 }
}
