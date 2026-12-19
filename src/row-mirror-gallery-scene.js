// A chromatic ring and an ordinal writing promenade. The art is intentionally
// not a solver: no arithmetic transform, expected row or rubric lives here.
const captions=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const labelOf=pc=>Number.isInteger(pc)&&pc>=0&&pc<12?captions[pc]:'—';
const tone={guide:{url:'#29273b',depth:'#3a3146',beam:'#795a69',stone:'#594f64',floor:'#524b63',rim:'#d1a189',cove:'#e3b6a8',glass:'#b4b6d5',guide:'#f0caa8'},transfer:{url:'#233245',depth:'#314056',beam:'#586475',stone:'#4e5d74',floor:'#465568',rim:'#91b2b9',cove:'#9ec8cc',glass:'#b6d4e1',guide:'#f1c9a8'}};
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
const lerp=(a,b,t)=>a+(b-a)*t;
function box(x,y,w,h){return{x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2};}
function disjoint(targets){
 return targets.every((t,i)=>targets.slice(i+1).every(u=>
  Math.max(t.left-u.right,u.left-t.right,t.top-u.bottom,u.top-t.bottom)>=2));
}
export function projectRowMirrorGallery(w,h,study,view={}){
 const sourceY=h-212,frame={x:8,y:9,w:Math.max(1,w-16),h:Math.max(130,sourceY-23)},cx=w/2,cy=frame.y+frame.h/2;
 const extreme=Math.cos(Math.PI/12);
 const radius=Math.max(42,Math.min(164,(frame.w-49)/(2*extreme),(frame.h-50)/(2*extreme)));
 const ring=Array.from({length:12},(_,pc)=>{
  const angle=(-75+pc*30)*Math.PI/180,x=cx+radius*Math.cos(angle),y=cy+radius*Math.sin(angle);
  return {...box(x,y,44,44),kind:'pitch',value:pc,index:pc,name:labelOf(pc),id:'pitch-'+pc,angle};
 });
 const targets=disjoint(ring)?[...ring]:[];
 const gap=5,padW=(w-16-gap*3)/4;
 const cells=Array.isArray(view.draft?.cells)?view.draft.cells:Array.isArray(view.cells)?view.cells:[];
 const slots=Array.from({length:12},(_,i)=>{
  const x=8+padW*.5+(i%4)*(padW+gap),y=h-27-(2-Math.floor(i/4))*51;
  return {...box(x,y,padW,44),kind:'slot',index:i,value:i,id:'slot-'+i,pc:cells[i]??null};
 });
 if(padW>=44)targets.push(...slots);
 const source=study.prime.map((pc,i)=>({pc,index:i,x:12+i*((w-24)/12),width:(w-24)/12}));
 return {w,h,sourceY,frame,cx,cy,radius,ring,slots,source,targets,skin:tone[study.id]??tone.guide};
}
export function hitRowMirrorGallery(p,x,y){
 return p.targets.find(t=>x>=t.left&&x<=t.right&&y>=t.top&&y<=t.bottom)??null;
}
function path(c,pts,fill,stroke,width=.84){
 c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));if(fill){c.closePath();c.fillStyle=fill;c.fill();}
 if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function rr(c,x,y,w,h,r,fill,stroke){
 c.beginPath();c.roundRect(x,y,w,h,r);if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=.85;c.stroke();}
}
function ellipse(c,x,y,rx,ry,fill,stroke,width=.84){
 c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function text(c,t,x,y,s,ink='#f6ebe7',align='center',weight=685){
 c.font=weight+' '+s+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillStyle=ink;c.fillText(t,x,y);
}
function haze(c,x,y,r,ink){
 const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,ink);g.addColorStop(1,ink.slice(0,7)+'00');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}
const backgrounds=new WeakMap();
function stage(c,p,study){
 const {w,h,frame:f,skin:s,cx,cy,radius:R}=p;
 const base=c.createLinearGradient(0,0,w,h);base.addColorStop(0,'#323145');base.addColorStop(.55,'#37354a');base.addColorStop(1,'#282d40');c.fillStyle=base;c.fillRect(0,0,w,h);
 c.save();c.beginPath();c.roundRect(f.x,f.y,f.w,f.h,7);c.clip();
 const fx=t=>f.x+f.w*t,fy=t=>f.y+f.h*t;
 const light=c.createLinearGradient(f.x,f.y,f.x+f.w,f.y+f.h);light.addColorStop(0,s.url);light.addColorStop(1,s.depth);c.fillStyle=light;c.fillRect(f.x,f.y,f.w,f.h);
 path(c,[[fx(.01),fy(.041)],[fx(.299),fy(.13)],[fx(.299),fy(.557)],[fx(.007),fy(.762)]],s.beam,s.rim);
 path(c,[[fx(.99),fy(.041)],[fx(.701),fy(.13)],[fx(.701),fy(.557)],[fx(.995),fy(.762)]],s.stone,s.rim);
 path(c,[[fx(.007),fy(.762)],[fx(.30),fy(.557)],[fx(.70),fy(.557)],[fx(.995),fy(.762)],[fx(.995),fy(1)],[fx(.007),fy(1)]],s.floor,s.rim);
 for(let j=1;j<10;j++){
  const t=j/10;
  for(const [L,T] of [[.007,.299],[.995,.701]])path(c,[[fx(lerp(L,T,t)),fy(lerp(.041,.13,t))],[fx(lerp(L,T,t)),fy(lerp(.762,.557,t))]],null,'#efc5b541',.62);
  path(c,[[fx(.275+.45*t),fy(.556)],[fx(-.025+1.05*t),fy(1)]],null,'#c2aaba59',.67);
 }
 for(const y of [.75,.82,.91,.965])path(c,[[fx(.01),fy(y)],[fx(.99),fy(y)]],null,'#dfbfc13d',.70);
 haze(c,cx,cy-R*.35,Math.max(f.w*.38,R*1.1),s.cove+'3b');
 // Dark circular plinth with thickness and two concentric inlay rings.
 ellipse(c,cx,cy+8,R*.909,R*.842,'#24253a',s.rim,1.05);
 ellipse(c,cx,cy,R*.91,R*.837,study.id==='transfer'?'#3c5863':'#534159',s.rim,1.1);
 ellipse(c,cx,cy,R*.787,R*.723,null,'#f2ccb689',.82);
 ellipse(c,cx,cy,R*.241,R*.210,'#303244',s.rim,1);
 for(const t of p.ring){
  const a=t.angle,x=cx+R*.79*Math.cos(a),y=cy+R*.72*Math.sin(a);
  path(c,[[x,y],[cx+R*.25*Math.cos(a),cy+R*.217*Math.sin(a)]],null,'#e0bbae53',.71);
 }
 const d=R*.336;
 const A=[cx-d*.82,cy-R*.42],B=[cx+d*.40,cy-R*.49],C=[cx+d*.91,cy+R*.36],D=[cx-d*.43,cy+R*.41];
 path(c,[[A[0]-4,A[1]+3],[B[0]+4,B[1]+1],[C[0]+8,C[1]+4],[D[0]-2,D[1]+6]],'#271f35',s.rim,1.1);
 const G=c.createLinearGradient(A[0],A[1],C[0],C[1]);G.addColorStop(0,s.glass);G.addColorStop(.31,'#a6a0b8');G.addColorStop(.39,'#d9c9d5');G.addColorStop(.75,'#6c728f');G.addColorStop(1,'#8a7a9b');
 path(c,[A,B,C,D],G,'#f0d1b7',1.2);
 for(let i=0;i<3;i++){
  const v=.11+i*.11;path(c,[[lerp(A[0],D[0],v),lerp(A[1],D[1],v)],[lerp(B[0],C[0],v+.13),lerp(B[1],C[1],v+.13)]],null,'#fff5e68b',.89);
 }
 ellipse(c,cx+R*.075,cy+R*.47,R*.28,R*.043,'#322537','#b69c9d');
 c.restore();rr(c,f.x,f.y,f.w,f.h,7,null,s.rim);
}
function cached(c,p,study){
 const a=c.canvas,d=a?.ownerDocument;
 if(!d?.createElement||a.width<1||a.height<1||a.width>2200||a.height>1550){stage(c,p,study);return;}
 const key=[a.width,a.height,p.w,p.h,study.id].join('|');let now=backgrounds.get(c);
 if(now?.key!==key){try{
  const buffer=d.createElement('canvas');buffer.width=a.width;buffer.height=a.height;
  const ctx=buffer.getContext('2d',{alpha:false});if(!ctx){stage(c,p,study);return;}
  ctx.setTransform(buffer.width/p.w,0,0,buffer.height/p.h,0,0);stage(ctx,p,study);now={key,buffer};backgrounds.set(c,now);
 }catch{stage(c,p,study);return;}}
 c.drawImage(now.buffer,0,0,p.w,p.h);
}
export function drawRowMirrorGallery(c,p,study,view={}){
 cached(c,p,study);
 const {w,frame:f,skin:s,sourceY,slots}=p,pc=view.selectedPitch??view.pitch,slot=view.selectedSlot??view.slot;
 const play=view.play,scope=play?.scope,ordinal=play?.index;
 const active=Number.isInteger(ordinal)&&(scope==='prime'||scope==='draft')?
  (scope==='prime'?study.prime[ordinal]:slots[ordinal]?.pc):null;
 if(p.targets.filter(x=>x.kind==='pitch').length===0)text(c,'可在下方原生菜单选择全部音级',p.cx,f.y+f.h-13,9.7,'#f0d9ce');
 for(const t of [...p.ring].sort((a,b)=>a.y-b.y)){
  const chosen=t.value===pc,sounding=active===t.value;
  const activeColor=scope==='prime'?'#dce5fd':'#a9e9db';
  if(sounding)haze(c,t.x,t.y,24,activeColor+'81');
  ellipse(c,t.x,t.y+6,16.9,12.7,'#322d44',s.rim);
  ellipse(c,t.x,t.y,17.3,14.6,chosen?'#eac8a6':sounding?activeColor:'#435064',chosen?'#ffe2c1':s.rim,1.05);
  text(c,t.name,t.x,t.y,12,chosen||sounding?'#302939':'#fff1e6');
 }
 const x0=12;
 text(c,'原列 / 固定顺序',x0,sourceY-6,10.6,'#f3d0b7','left');
 for(const e of p.source){
  const active=e.index===ordinal&&scope==='prime',width=e.width-2;
  rr(c,e.x,sourceY+5,width,28,3,active?'#baccdf':'#4d5267',active?'#e7eafa':'#a18c9a');
  text(c,String(e.index+1),e.x+width/2,sourceY+12,7.65,active?'#3e3548':'#e2d4df');
  text(c,labelOf(e.pc),e.x+width/2,sourceY+23,9.2,active?'#2c2938':'#fff1e8');
 }
 text(c,'我的写入顺序 / 空格保持未写',x0,sourceY+51,10.6,'#f3d0b7','left');
 for(const t of slots){
  const chosen=t.index===slot,alive=t.index===ordinal&&scope==='draft'&&t.pc!==null;
  rr(c,t.left,t.top,t.w,t.h,5,chosen?'#ecccaa':alive?'#b1dfd7':'#42485d',chosen?'#ffe2c3':alive?'#dcf4e7':'#ad9096');
  const ink=chosen||alive?'#342c3b':'#fff1e6';
  text(c,'第 '+(t.index+1)+' 格',t.x,t.y-7,9.5,ink);text(c,labelOf(t.pc),t.x,t.y+8,12.1,ink);
 }
 text(c,'十二音级环',f.x+10,f.y+13,10.3,'#f2dbc9','left');
 if(Number.isInteger(pc))text(c,'预选 '+labelOf(pc),f.x+f.w-9,f.y+13,10.1,'#f8d8ad','right');
}
