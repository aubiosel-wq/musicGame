// Original projected film sets. A film action has its own immutable clock;
// neither active musical edit nor the commission's cue chooses what the camera sees.
const P=(x,y,z)=>[x,y,z];
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const m=Math.hypot(...a);return a.map(x=>x/m);};
const sets={
 platform:{over:'#b8d9d6',floor:'#435058',world:'#233d4a',sky:'#101f34',amber:'#ecc78a',eye:[-2.65,4.8,-12.8],at:[0,1.18,5.5],
  anchors:{signal:P(-3.72,2.72,6.4),handoff:P(.06,1.03,4.18),depart:P(4.12,1.48,7.52)}},
 archive:{over:'#ead2aa',floor:'#564355',world:'#453944',sky:'#241d2e',amber:'#f1c590',eye:[2.8,5.05,-12.4],at:[0,1.43,5.4],
  anchors:{light:P(.28,4.27,7.8),drawer:P(3.48,1.02,4.32),footsteps:P(-1.76,.12,2.61)}},
 signal:{over:'#c6d5ef',floor:'#3b5265',world:'#293e60',sky:'#172641',amber:'#f0b2b3',eye:[-3.45,4.6,-13.6],at:[0,1.66,5.3],
  anchors:{settle:P(-2.5,2.12,4.8),connect:P(.54,4.45,6.1),fade:P(3.8,2.96,7.22)}},
 lift:{over:'#e3d0b2',floor:'#4b4a54',world:'#3a4146',sky:'#282734',amber:'#ffc996',eye:[3.18,4.83,-12.7],at:[0,1.37,5.1],
  anchors:{needle:P(.14,4.18,6.7),open:P(.22,1.36,6.42),lamp:P(3.76,2.6,6.64)}},
};
const plates=new WeakMap();
const idOf=v=>typeof v==='string'?v:v?.id;
const sceneOf=(study,view)=>study.scenes.find(s=>s.id===idOf(view.activeShot))??study.scenes[0];
const boxTarget=(x,y,w,h)=>({x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2});
function lens(set,frame){
 const f=unit(sub(set.at,set.eye)),r=unit(cross([0,1,0],f)),u=unit(cross(f,r));
 const raw=p=>{const v=sub(p,set.eye),d=dot(v,f);return {x:dot(v,r)/d,y:-dot(v,u)/d,d};};
 const q=[P(-6.35,0,-.7),P(6.35,0,-.7),P(-6.35,0,10),P(6.35,0,10),P(-6.35,5.2,9.1),P(6.35,5.2,9.1)].map(raw);
 const xs=q.map(x=>x.x),ys=q.map(x=>x.y),l=Math.min(...xs),t=Math.min(...ys),rgt=Math.max(...xs),btm=Math.max(...ys);
 const s=Math.min((frame.w-6)/(rgt-l),(frame.h-4)/(btm-t));
 const x=frame.x+frame.w/2-(l+rgt)*s/2,y=frame.y+frame.h*.52-(t+btm)*s/2;
 return p=>{const a=raw(p);return [x+a.x*s,y+a.y*s,a.d];};
}
export function projectScreenMotifScene(w,h,study,view={}){
 const shot=sceneOf(study,view);
 const set=sets[shot.style]??sets.platform;
 const frame={x:9,y:61,w:Math.max(1,w-18),h:Math.max(60,h-195)};
 const project=lens(set,frame),targets=[];
 const gutter=6,tabW=(w-18-gutter)/2;
 for(const [i,s] of study.scenes.entries()){
  const x=9+tabW/2+i*(tabW+gutter);
  targets.push({...boxTarget(x,30,tabW,44),kind:'shot',id:'shot-'+s.id,value:s.id,label:s.label,index:i});
 }
 const points=shot.anchors.map((a,i)=>{
  const source=set.anchors[a.id]??P(-3+i*3,1.6,5.6);
  const [x,y]=project(source);
  return {...a,index:i,source,anchor:[x,y]};
 });
 if(frame.w>=points.length*51&&frame.h>=64){
  const slot=frame.w/points.length;
  const inX=[...points].sort((a,b)=>a.anchor[0]-b.anchor[0]||a.anchor[1]-b.anchor[1]);
  for(const [i,a] of inX.entries()){
   const min=frame.x+i*slot+24,max=frame.x+(i+1)*slot-24;
   const x=clamp(a.anchor[0],min,max),y=clamp(a.anchor[1]-5,frame.y+24,frame.y+frame.h-24);
   targets.push({...boxTarget(x,y,44,44),kind:'marker',id:'world-'+a.id,value:a.id,label:a.label,index:a.index,anchor:a.anchor,place:'world'});
  }
 }
 const railY=h-117;
 const railX=17,railW=w-34;
 const railWCell=(w-18-(points.length-1)*gutter)/points.length;
 for(const [i,a] of points.entries()){
  const x=9+railWCell/2+i*(railWCell+gutter);
  targets.push({...boxTarget(x,h-30,railWCell,44),kind:'marker',id:'rail-'+a.id,value:a.id,label:a.label,index:i,anchor:a.anchor,place:'rail'});
 }
 return {w,h,shot,set,frame,project,points,targets,railX,railW,railY};
}
export function hitScreenMotifScene(p,x,y){
 return p.targets.find(a=>x>=a.left&&x<=a.right&&y>=a.top&&y<=a.bottom)??null;
}
function rect(c,x,y,w,h,r,fillColor,edge){
 c.beginPath();c.roundRect(x,y,w,h,r);
 if(fillColor){c.fillStyle=fillColor;c.fill();}
 if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}
}
function face(c,p,points,fillColor,edge,weight=.8,close=!!fillColor){
 c.beginPath();
 for(const [i,pt] of points.entries()){
  const [x,y]=p(pt);if(i)c.lineTo(x,y);else c.moveTo(x,y);
 }
 if(close)c.closePath();
 if(fillColor){c.fillStyle=fillColor;c.fill();}
 if(edge){c.strokeStyle=edge;c.lineWidth=weight;c.stroke();}
}
function disk(c,x,y,r,fillColor,stroke=null){
 c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=fillColor;c.fill();
 if(stroke){c.strokeStyle=stroke;c.lineWidth=.8;c.stroke();}
}
function shade(c,x,y,r,color){
 const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
 c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}
function box(c,p,x,y,z,w,h,d,[front,side,top],ink='#ac9d8c78'){
 const a=x,b=x+w,t=y+h,f=z+d;
 face(c,p,[P(a,y,z),P(a,y,f),P(a,t,f),P(a,t,z)],side,ink);
 face(c,p,[P(b,y,z),P(b,y,f),P(b,t,f),P(b,t,z)],side,ink);
 face(c,p,[P(a,t,z),P(b,t,z),P(b,t,f),P(a,t,f)],top,ink);
 face(c,p,[P(a,y,z),P(b,y,z),P(b,t,z),P(a,t,z)],front,ink);
}
function text(c,value,x,y,size=11,ink='#eee5d6',where='center',weight=680){
 c.fillStyle=ink;c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign=where;c.textBaseline='middle';c.fillText(value,x,y);
}
function worldClip(c,{frame}){
 c.beginPath();c.roundRect(frame.x,frame.y,frame.w,frame.h,7);c.clip();
}
function floor(c,p,set,opt={}){
 face(c,p,[P(-6.45,0,-1.1),P(6.45,0,-1.1),P(6.45,0,10.9),P(-6.45,0,10.9)],set.floor,'#a08f855a');
 const zShift=opt.long?1.22:.82;
 for(let z=-.84;z<10.9;z+=zShift)face(c,p,[P(-6.45,.008,z),P(6.45,.008,z)],null,'#1f2736a0',.72);
 for(let x=-5.75;x<=5.8;x+=opt.long ? .79 : 1.16)face(c,p,[P(x,.013,-1.07),P(x,.013,10.85)],null,'#c1b0a335',.7);
}
function platform(c,p,f,set){
 floor(c,p,set,{long:true});
 face(c,p,[P(-6.4,0,9.1),P(6.4,0,9.1),P(6.4,4.39,9.1),P(-6.4,4.39,9.1)],'#304958','#89a49c');
 for(let x=-6.12;x<6.3;x+=.73){
  face(c,p,[P(x,.20,9.07),P(x,4.39,9.07)],null,'#7f9c9f79',.85);
  face(c,p,[P(x+.06,1.36,9.055),P(x+.66,1.36,9.055),P(x+.66,2.88,9.055),P(x+.06,2.88,9.055)],'#4e7282a8','#8dbbc18a');
 }
 for(const x of [-5.35,4.62]){
  box(c,p,x,0,6.98,.51,4.2,.61,['#254252','#2b5667','#65838a']);
  face(c,p,[P(x+.25,2.5,6.94),P(x+.25,3.88,6.94)],null,'#c6dfcd',1.05);
 }
 face(c,p,[P(-6.4,4.05,6.8),P(6.4,4.05,6.8),P(6.4,4.55,9.1),P(-6.4,4.55,9.1)],'#203845','#a3afb580');
 for(const x of [2.79,4.29,5.36])face(c,p,[P(x,.034,-1),P(x,.034,10.6)],null,'#ad9d83b8',x===2.79?2.4:1.5);
 for(let z=-.6;z<10;z+=.69)face(c,p,[P(3.45,.019,z),P(6.19,.019,z)],null,'#3e3c4b',1.7);
 const [lx,ly]=p(P(-3.75,3.37,6.44));
 shade(c,lx,ly,f.w*.138,'#aeecdc2a');
 for(let i=0;i<29;i++){
  const x=f.x+((i*31)%97)/97*f.w,y=f.y+((i*43)%87)/87*f.h;
  face(c,v=>v,[[x,y],[x-3.5,y+8]],null,i%4===0?'#cce5e261':'#9bd2db36',.62);
 }
}
function archive(c,p,f,set){
 floor(c,p,set);
 face(c,p,[P(-6.4,0,9.5),P(6.4,0,9.5),P(6.4,5.05,9.5),P(-6.4,5.05,9.5)],'#654956','#aa8276');
 face(c,p,[P(-6.4,4.4,9.48),P(6.4,4.4,9.48),P(6.4,5.04,9.48),P(-6.4,5.04,9.48)],'#c1a17e','#e4ba8a');
 for(const x of [-4.82,3.8])for(let i=0;i<3;i++){
  const z=7.8-i*1.94,h=2.92+i*.13;
  box(c,p,x,0,z,1.18,h,.95,['#6f4f51','#59424f','#a07464'],'#b28d758b');
  for(let k=1;k<4;k++){
   const y=k*h/4;
   face(c,p,[P(x+.13,y,z-.012),P(x+1.09,y,z-.012)],null,'#e0af8daa',1);
   for(let b=1;b<6;b++){
    const xx=x+.06+b*.168;
    face(c,p,[P(xx,y+.055,z-.016),P(xx,y+.24+(b%3)*.074,z-.016)],null,b%3?'#aa9286':'#b7b196',.88);
   }
  }
 }
 face(c,p,[P(-1.22,.017,-.9),P(1.22,.017,-.9),P(1.56,.017,8.9),P(-1.56,.017,8.9)],'#705258b0','#d0a8908e');
 for(const x of [-.9,.9])face(c,p,[P(x,.022,-.89),P(x,.022,8.87)],null,'#cfac8e6b',.8);
 const [x,y]=p(P(.4,4.4,8.2));shade(c,x,y,f.w*.22,'#e3bf763b');
 face(c,p,[P(-1.1,4.59,6.36),P(1.42,4.59,6.36),P(1.42,4.73,8.8),P(-1.1,4.73,8.8)],'#cfae8cba','#f4d499',1);
 for(let x=-.84;x<1.27;x+=.25)face(c,p,[P(x,4.601,6.41),P(x,4.73,8.78)],null,'#6f5960af',.7);
}
function signal(c,p,f,set){
 floor(c,p,set,{long:true});
 for(let i=0;i<9;i++){
  const x=-6.6+i*1.62,h=.88+(i*17%6)*.41;
  box(c,p,x,.04,9.72,.92,h,.60,['#263c59','#273a56','#4f5873'],'#67718c88');
  for(let y=.65;y<h;y+=.49)face(c,p,[P(x+.26,y,9.70),P(x+.41,y,9.70)],null,'#e5a9b1a0',.92);
 }
 for(const x of [-4.78,4.64]){
  box(c,p,x,0,3.5,.32,2.03,6.0,['#44576b','#314359','#6a7d8b'],'#a3adba');
  for(let z=3.48;z<9.46;z+=.61)face(c,p,[P(x+.17,.73,z),P(x+.17,1.9,z)],null,'#8b9caa79',.8);
 }
 for(const x of [-.74,1.67]){
  box(c,p,x,0,6.18,.20,4.74,.39,['#506985','#405573','#8197ad'],'#abbae1ac');
  face(c,p,[P(x+.08,4.48,6.13),P(.56,5.26,6.12)],null,'#d8c4ca',1.15);
 }
 for(let y=.59;y<4.6;y+=.75){
  face(c,p,[P(-.64,y,6.12),P(1.76,y+.59,6.12)],null,'#9eb0ce',.97);
  face(c,p,[P(-.64,y+.59,6.12),P(1.76,y,6.12)],null,'#768da9',.9);
 }
 const [sx,sy]=p(P(3.76,2.94,7.22));shade(c,sx,sy,f.w*.15,'#d7a6bb26');
}
function lift(c,p,f,set){
 floor(c,p,set);
 face(c,p,[P(-6.42,0,7.05),P(6.42,0,7.05),P(6.42,4.98,7.05),P(-6.42,4.98,7.05)],'#4d5057','#a59484');
 for(let x=-6.08;x<6.02;x+=.62)face(c,p,[P(x,.13,7.01),P(x,4.87,7.01)],null,x%2?'#72787a86':'#a6a29293',.72);
 for(const x of [-2.1,1.91]){
  box(c,p,x,0,6.15,.54,3.95,.69,['#5f5559','#4d4e55','#a99980'],'#dfbb8a');
  face(c,p,[P(x+.17,.29,6.116),P(x+.17,3.72,6.116)],null,'#d9b48b',1);
 }
 box(c,p,-2.08,3.03,6.25,4.49,.82,.51,['#635860','#454555','#a8998b'],'#d0b187');
 for(let x=-1.95;x<2.14;x+=.28)face(c,p,[P(x,3.14,6.232),P(x,3.74,6.232)],null,'#a99986',.75);
 face(c,p,[P(-5.1,.05,.1),P(-2.75,.05,.1),P(-2.75,.05,6.5),P(-5.1,.05,6.5)],'#6754638e','#bc969d8c');
 const [x,y]=p(P(.36,4.51,6.66));shade(c,x,y,f.w*.23,'#e8b78a36');
}
const architecture={platform,archive,signal,lift};
function paintPlate(c,p){
 const {w,h,frame,set}=p;
 const bg=c.createLinearGradient(0,0,w,h);
 bg.addColorStop(0,'#171f2b');bg.addColorStop(.56,'#252d3a');bg.addColorStop(1,'#121c29');
 c.fillStyle=bg;c.fillRect(0,0,w,h);
 c.save();worldClip(c,p);
 const g=c.createLinearGradient(frame.x,frame.y,frame.x+frame.w*.72,frame.y+frame.h);
 g.addColorStop(0,set.sky);g.addColorStop(1,set.world);c.fillStyle=g;c.fillRect(frame.x,frame.y,frame.w,frame.h);
 shade(c,frame.x+frame.w*.57,frame.y+frame.h*.28,frame.w*.55,set.amber+'23');
 (architecture[p.shot.style]??platform)(c,p.project,frame,set);
 c.restore();rect(c,frame.x,frame.y,frame.w,frame.h,7,null,'#b49a81a2');
}
function cachedPlate(c,p){
 const surface=c.canvas,doc=surface?.ownerDocument;
 if(!doc?.createElement||!surface.width||!surface.height||surface.width>2300||surface.height>1500)return false;
 const key=[p.w,p.h,surface.width,surface.height,p.shot.style].join('|');
 let old=plates.get(c);
 if(old?.key!==key){
  try{
   const b=doc.createElement('canvas');b.width=surface.width;b.height=surface.height;
   const ctx=b.getContext('2d',{alpha:false});if(!ctx)return false;
   ctx.setTransform(b.width/p.w,0,0,b.height/p.h,0,0);paintPlate(ctx,p);old={key,b};plates.set(c,old);
  }catch{return false;}
 }
 c.drawImage(old.b,0,0,p.w,p.h);return true;
}
function tickOf(shot,view){
 const play=view.play;
 if(!play||idOf(play.shot)!==shot.id)return null;
 if(Number.isFinite(play.tick))return play.tick;
 if(Number.isFinite(play.localMs))return play.localMs/shot.tickMs;
 return null;
}
function action(shot,id,tick,still){
 const anchor=shot.anchors.find(x=>x.id===id);
 if(!anchor||tick===null||tick<anchor.startTick)return 0;
 if(tick>=anchor.endTick)return 1;
 return still ? .66 : clamp((tick-anchor.startTick)/(anchor.endTick-anchor.startTick),0,1);
}
function lamplight(c,p,at,ink,level){
 const [x,y]=p(at),power=clamp(Number(level),0,1);
 disk(c,x,y,2.6,'#5d6668','#a3ae9c');
 if(power>0){
  c.save();c.globalAlpha=power;
  shade(c,x,y,20,ink+'74');disk(c,x,y,3.4,ink,'#a3ae9c');
  c.restore();
 }
}
function person(c,p,x,z,s,color){
 const t=p(P(x,1.64*s,z));
 face(c,p,[P(x-.23*s,.07,z-.04),P(x+.22*s,.07,z+.02),P(x+.18*s,1.43*s,z),P(x-.20*s,1.43*s,z)],color,'#9492989e');
 disk(c,t[0],t[1],Math.max(2.5,3.1*s),'#cfab8c','#444452');
}
function drawAction(c,g,tick,still){
 const {shot,set,project:p}=g,at=(id)=>action(shot,id,tick,still);
 if(shot.style==='platform'){
  const mov=at('depart'),hand=at('handoff');
  box(c,p,3.52+mov*4.45,.28,7.05,2.45,1.68,1.76,['#364f5f','#2e3f52','#68838b'],'#acb4a4');
  for(let i=0;i<3;i++){
   const x=3.72+mov*4.45+i*.69;
   face(c,p,[P(x,1.22,7.036),P(x+.45,1.22,7.036),P(x+.45,1.69,7.036),P(x,1.69,7.036)],'#f2d09b','#6c8290',.65);
  }
  person(c,p,-.43,4.21,1.06,'#655166');person(c,p,.61,4.32,1.01,'#3c6570');
  face(c,p,[P(-.31,1.24,4.159),P(-.24+hand*.65,1.05,4.11)],null,'#d3a982',1.4);
  const x=-.29+hand*.66;
  face(c,p,[P(x-.11,.99,4.07),P(x+.105,.99,4.07),P(x+.10,1.117,4.07),P(x-.107,1.117,4.07)],'#f1d7a2','#554c48',.68);
  lamplight(c,p,P(-3.72,2.72,6.4),'#aceacc',at('signal')>0);
 }else if(shot.style==='archive'){
  const sweep=at('light'),drawer=at('drawer'),steps=at('footsteps');
  if(sweep>0&&sweep<1)face(c,p,[P(-.66,4.57,7.1),P(.4,4.57,7.1),P(1.84-sweep*4.5,.032,3.22),P(.31-sweep*4.5,.032,3.17)],'#f4ca8760',null);
  box(c,p,3.06,.75,4.32-.62*drawer,.86,.29,.43,['#a67b69','#624d58','#dbb588'],'#e0b484');
  const x=3.49,z=4.315-.62*drawer;
  face(c,p,[P(x-.15,.915,z),P(x+.13,.915,z)],null,'#e9c78f',1.15);
  person(c,p,-1.16-steps*2.95,3.86-steps*.98,1.02,'#695568');
  for(let i=0;i<4;i++)if(steps>(i+.5)/5){
   const [x0,y0]=p(P(-1.29-i*.61,.035,3.69-i*.24));disk(c,x0,y0,2.2,'#bca6a38a');
  }
 }else if(shot.style==='signal'){
  const [x,y]=[-2.48,2.35],settle=at('settle'),swing=(1-settle)*1.12+.10;
  face(c,p,[P(x,y,4.81),P(x+swing,y-.71,4.8)],null,'#d6aa8e',2.0);
  const [mx,my]=p(P(x+swing,y-.71,4.77));disk(c,mx,my,3.45,'#e6bfac','#574965');
  lamplight(c,p,P(.54,4.45,6.1),'#bce7ff',at('connect')>0);
  lamplight(c,p,P(3.8,2.96,7.22),'#f3aac9',1-at('fade'));
 }else{
  const gap=at('open')*.77;
  const bounds=[[-1.57-gap,-gap-.015],[gap+.015,1.57+gap]];
  face(c,p,[P(-1.54,.06,6.66),P(1.54,.06,6.66),P(1.54,3.04,6.66),P(-1.54,3.04,6.66)],'#1b2735','#977f71');
  for(const [l,r] of bounds){
   face(c,p,[P(l,.067,6.42),P(r,.067,6.42),P(r,3.02,6.42),P(l,3.02,6.42)],'#756469','#d0b695');
   for(let k=1;k<6;k++){
    const x=l+(r-l)*k/6;face(c,p,[P(x,.25,6.409),P(x,2.91,6.409)],null,k%3?'#c6af929f':'#988287',.72);
   }
  }
  const [x,y]=p(P(.14,4.18,6.7)),r=clamp(g.frame.w*.036,6,13),a=-.88+at('needle')*1.84;
  disk(c,x,y,r,'#2d333c','#edd0a8');
  face(c,i=>i,[[x,y],[x+Math.sin(a)*(r-2),y-Math.cos(a)*(r-2)]],null,'#f4d7a8',1.35);
  lamplight(c,p,P(3.76,2.60,6.64),'#f2bd87',1-at('lamp'));
 }
}
export function drawScreenMotifScene(c,p,study,view={}){
 if(!cachedPlate(c,p))paintPlate(c,p);
 const {w,h,shot,set,frame,railX,railW,railY}=p,tick=tickOf(shot,view);
 c.save();worldClip(c,p);
 drawAction(c,p,tick,Boolean(view.reducedMotion));
 c.restore();
 // Matte edge and film strip help locate the frame without changing the clock.
 c.save();c.lineWidth=.6;c.strokeStyle='#e0b38c70';
 for(const x of [frame.x+5,frame.x+frame.w-8])for(let y=frame.y+8;y<frame.y+frame.h-5;y+=12){
  c.strokeRect(x,y,3,4);
 }
 c.restore();
 text(c,'原创分镜  /  '+shot.label,frame.x+13,frame.y+13,clamp(w/35,10,14),'#fff1db','left');
 const focus=idOf(view.activeMarker),n=shot.tickCount||1,x=t=>railX+clamp(t/n,0,1)*railW;
 text(c,'画面时轨 / 毫秒',railX,railY-11,10.5,'#f1d0a6','left');
 face(c,i=>i,[[railX,railY],[railX+railW,railY]],null,'#a7a6ae',1);
 for(let i=0;i<=n;i++){
  const major=i===0||i===n||i%4===0;
  face(c,j=>j,[[x(i),railY-2],[x(i),railY+(major?5:3)]],null,major?'#b9a492':'#757c8d',.68);
 }
 text(c,'0',railX,railY+20,9.1,'#e0d7c8','left');
 text(c,String(n*shot.tickMs),railX+railW,railY+20,9.1,'#e0d7c8','right');
 for(const a of p.points){
  const selected=a.id===focus,xx=x(a.startTick),to=x(a.endTick);
  rect(c,xx,railY-7,Math.max(2,to-xx),5,1.5,selected?set.amber:'#92a9b5',null);
  text(c,String(a.index+1),(xx+to)/2,railY+12,8.2,selected?'#fff0ca':'#c7dce2');
 }
 if(tick!==null){
  const v=x(tick);
  face(c,i=>i,[[v,railY-11],[v,railY+8]],null,'#ffe1b2',1.7);
 }
 for(const target of p.targets){
  const t=target,selected=t.kind==='shot'?t.value===shot.id:t.value===focus;
  if(t.place==='world'){
   const xy=t.anchor;
   face(c,v=>v,[xy,[t.x,t.y]],null,selected?'#ffd29b':'#c3dcda94',selected?1.2:.72);
   disk(c,xy[0],xy[1],selected?3.2:2.0,selected?'#ffe7bc':set.over);
   disk(c,t.x,t.y,9,selected?'#ffd196':'#242d3cea',selected?'#f7d3a6':set.over);
   text(c,String(t.index+1),t.x,t.y+.4,10,selected?'#29232a':'#f5ebd8');
   continue;
  }
  rect(c,t.left,t.top,t.w,t.h,6,selected?'#eacc9f':'#313b4a',selected?'#f9deb1':'#b09683');
  const ink=selected?'#28252f':'#f5ecdc';
  if(t.kind==='shot'){
   text(c,'镜头 '+String(t.value).toUpperCase(),t.x,t.y-7,9,ink);
   text(c,t.label,t.x,t.y+9,clamp(t.w*.115,10,14),ink);
  }else{
   text(c,('0'+(t.index+1)).slice(-2),t.x,t.y-8,8.9,ink);
   text(c,t.label,t.x,t.y+8,clamp(t.w*.145,9.7,12),ink);
  }
 }
}

// The score desk is a read-only projection of committed model evidence. It
// never reads motif answers, grading, palettes or the commissioned cue ID.
const scoreNoteNames=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const scorePitch=midi=>Number.isInteger(midi)?scoreNoteNames[midi%12]+(Math.floor(midi/12)-1):'未写入';
export function projectScreenMotifScore(w,h,scene,view={}){
 const source=view.track?.scene===scene.id?view.track:null;
 const duration=source?.durationTicks??scene.tickCount;
 const top=44,bottom=h-117,actionY=h-88,axisY=h-106;
 const x0=42,x1=w-16;
 const time=t=>x0+(x1-x0)*clamp(t,0,duration)/Math.max(1,duration);
 const pitch=midi=>bottom-(bottom-top)*(midi-(source?.midiRange.min??45))/Math.max(1,(source?.midiRange.max??84)-(source?.midiRange.min??45));
 const gap=4,gutter=7,tw=(w-2*gutter-3*gap)/4;
 const targets=tw>=44&&h>=199?Array.from({length:4},(_,index)=>{
  const x=gutter+tw/2+index*(tw+gap),row=source?.notes[index];
  return {...boxTarget(x,h-31,tw,44),kind:'note',index,value:'n'+index,slot:row?.id??null,midi:row?.midi??null};
 }):[];
 const notes=(source?.notes??[]).filter(n=>Number.isInteger(n.midi)&&Number.isFinite(n.startTick)&&Number.isFinite(n.endTick)&&n.endTick>n.startTick&&n.startTick>=0&&n.endTick<=duration&&n.midi>=source.midiRange.min&&n.midi<=source.midiRange.max).map(n=>({...n,x:time(n.startTick),to:time(n.endTick),y:pitch(n.midi)}));
 const actions=scene.anchors.map((anchor,i)=>({id:anchor.id,label:anchor.label,index:i,startTick:anchor.startTick,endTick:anchor.endTick,x:time(anchor.startTick),to:time(anchor.endTick)}));
 return {w,h,scene,source,duration,top,bottom,actionY,axisY,x0,x1,time,pitch,targets,notes,actions};
}
export function hitScreenMotifScore(p,x,y){
 return p.targets.find(t=>x>=t.left&&x<=t.right&&y>=t.top&&y<=t.bottom)??null;
}
export function drawScreenMotifScore(c,p,view={}){
 const {w,h,scene,source,duration,top,bottom,actionY,axisY,x0,x1,time,pitch}=p;
 const amber='#f4ca9c',ink='#efe5d7',dim='#c6c5d0',edge='#907867',muted='#718b98';
 const xy=v=>v, label=scene.label, selection=Number.isInteger(view.selectedNote)?view.selectedNote:null;
 const bg=c.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#293345');bg.addColorStop(.64,'#242833');bg.addColorStop(1,'#38303a');
 c.fillStyle=bg;c.fillRect(0,0,w,h);
 const desk=c.createLinearGradient(0,28,0,h-59);desk.addColorStop(0,'#3c3e4a');desk.addColorStop(.67,'#393544');desk.addColorStop(1,'#555060');
 face(c,xy,[[18,32],[w-19,32],[w-8,h-70],[8,h-70]],desk,edge,1.1);
 face(c,xy,[[8,h-70],[w-8,h-70],[w-11,h-64],[11,h-64]],'#252434','#9d7c73',.8);
 for(let i=0;i<4;i++)face(c,xy,[[18+i,36+i*8],[9+i*.75,h-73]],null,'#cbac9037',.6);
 text(c,label,11,17,11.3,ink,'left');
 const written=source?.notes.reduce((n,row)=>n+(Number.isInteger(row.midi)?1:0),0)??0;
 const right=source?.startTick==null?'乐句未定位':'起点 '+source.startTick+' 格';
 text(c,right,w-11,17,10.7,amber,'right');
 if(!(bottom>top&&x1>x0)||!(duration>0))return;
 const lattice=c.createLinearGradient(x0,top,x1,bottom);lattice.addColorStop(0,'#232b3b');lattice.addColorStop(1,'#2d3443');
 rect(c,x0,top-1,x1-x0,bottom-top+2,3,lattice,'#95897d');
 for(let t=0;t<=duration;t++){
  const x=time(t),major=t===0||t===duration||t%4===0;
  face(c,xy,[[x,top],[x,axisY]],null,major?'#bda99391':'#8c8c9aa6',major?.85:.55);
  if(major)text(c,String(t),x,axisY+4,8.5,dim,t===0?'left':t===duration?'right':'center');
 }
 for(const m of [48,60,72,84]){
  const y=pitch(m);
  if(y<top-1||y>bottom+1)continue;
  face(c,xy,[[x0,y],[x1,y]],null,'#a7a3b17d',.71);
  text(c,scorePitch(m),x0-7,y,8.55,dim,'right');
 }
 text(c,'动作',x0-7,actionY-2,9.4,amber,'right');
 face(c,xy,[[x0,actionY],[x1,actionY]],null,'#b5a499',.68);
 for(const a of p.actions){
  rect(c,a.x,actionY-4,Math.max(2,a.to-a.x),5,1,muted,null);
  text(c,String(a.index+1),(a.x+a.to)/2,actionY+6,8,ink);
 }
 for(const n of p.notes){
  const selected=n.index===selection, fill=selected?'#ffd4a1':'#afe4df';
  face(c,xy,[[n.x,n.y],[n.to,n.y]],null,fill,selected?3:2.4);
  face(c,xy,[[n.to,n.y-2.4],[n.to,n.y+2.4]],null,fill,.8);
  disk(c,n.x,n.y,selected?4.15:3.5,fill,selected?'#593c36':'#1b3b46');
  const rightLabel=n.x<x1-11;
  text(c,String(n.index+1),n.x+(rightLabel?5:-5),Math.max(top+5,n.y-7),8.8,ink,rightLabel?'left':'right');
 }
 if(!p.notes.length){
  const message=written?(source?.startTick==null?'音高已写，尚未落到时轨':'尚无定位音符'):'还没有已写音符';
  const size=w<265?9.2:10.8;
  const width=Math.min(x1-x0-8,c.measureText(message).width+19);
  const middle=(x0+x1)/2;
  rect(c,middle-width/2,(top+bottom)/2-10,width,20,4,'#192331ee','#766b68');
  text(c,message,middle,(top+bottom)/2,size,ink);
 }
 for(const t of p.targets){
  const selected=t.index===selection;
  rect(c,t.left,t.top,t.w,t.h,5,selected?'#eacc9f':'#323d4d',selected?'#ffdeb1':'#a88d7d');
  const fg=selected?'#2c2730':ink;
  text(c,'第'+(t.index+1)+'音',t.x,t.y-7,10.2,fg);
  text(c,scorePitch(t.midi),t.x,t.y+9,10,t.midi===null&&!selected?'#c3bed0':fg);
 }
}
