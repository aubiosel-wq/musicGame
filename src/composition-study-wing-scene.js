// Original static evidence foyer. Geometry only selects one public gallery;
// code here neither fetches nor infers courses, mastery, or links.
const doors=[
 {id:'structure',name:'结构与对位',x:-3.54,z:.50,half:1.26,style:'angle',trim:'#acd9d3',face:'#536f76',inner:'#3e5863'},
 {id:'orchestration',name:'音色与配器',x:0,z:-.24,half:1.34,style:'arch',trim:'#efd0a0',face:'#6c6873',inner:'#514c65'},
 {id:'portfolio',name:'写作与作品集',x:3.51,z:.84,half:1.28,style:'case',trim:'#d1c1dc',face:'#677287',inner:'#475679'},
];
const lineColor='#b59996';
function screen(w,h,point){
 const [x,y,z]=point,s=Math.min((w-18)/11.5,(h-70)/7.7)*13/(z+13);
 return [w*.5+x*s,h*.53+(z*.31-y)*s];
}
function makeFace(d){
 const x=d.half;
 if(d.style==='angle')return[[-x,.06],[x,.06],[x,2.23],[x*.60,2.65],[0,2.97],[-x*.60,2.65],[-x,2.23]];
 if(d.style==='arch'){
  const crown=Array.from({length:11},(_,i)=>{const a=i*Math.PI/10;return[x*Math.cos(a),2.19+.78*Math.sin(a)];});
  return [[-x,.06],[x,.06],...crown];
 }
 return [[-x,.06],[x,.06],[x,2.78],[x*.88,2.91],[-x*.88,2.91],[-x,2.78]];
}
function region(w,h,d){
 const outline=makeFace(d),polygon=outline.map(([x,y])=>screen(w,h,[x+d.x,y,d.z]));
 const X=polygon.map(a=>a[0]),Y=polygon.map(a=>a[1]),left=Math.min(...X),right=Math.max(...X),top=Math.min(...Y),bottom=Math.max(...Y);
 const [x,y]=screen(w,h,[d.x,1.16,d.z]);
 return {...d,worldX:d.x,kind:'gallery',value:d.id,x,y,px:x,py:y,outline,polygon,left,right,top,bottom,w:right-left,h:bottom-top};
}
export function projectCompositionStudyWing(w,h,_view={}){
 const points=doors.map(d=>region(w,h,d));
 return {w,h,doors:points,targets:points};
}
function within(t,x,y){
 if(x<t.left||x>t.right||y<t.top||y>t.bottom)return false;
 let inside=false;
 for(let i=0,j=t.polygon.length-1;i<t.polygon.length;j=i++){
  const [a,b]=t.polygon[i],[p,q]=t.polygon[j],delta=(x-a)*(q-b)-(y-b)*(p-a);
  if(Math.abs(delta)<1e-7&&x>=Math.min(a,p)&&x<=Math.max(a,p)&&y>=Math.min(b,q)&&y<=Math.max(b,q))return true;
  if((b>y)!==(q>y)&&x<(p-a)*(y-b)/(q-b)+a)inside=!inside;
 }
 return inside;
}
export function hitCompositionStudyWing(p,x,y){
 return p.targets.find(t=>within(t,x,y))??null;
}
function poly(c,p,pts,fill,stroke,width=.8,close=!!fill){
 c.beginPath();pts.forEach((a,i)=>{const q=p(a);if(i)c.lineTo(q[0],q[1]);else c.moveTo(q[0],q[1]);});if(close)c.closePath();
 if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function rect(c,x,y,w,h,r,fill,edge){
 c.beginPath();c.roundRect(x,y,w,h,r);if(fill){c.fillStyle=fill;c.fill();}if(edge){c.strokeStyle=edge;c.lineWidth=.84;c.stroke();}
}
function disc(c,x,y,r,fill,edge){
 c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=fill;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=.85;c.stroke();}
}
function label(c,t,x,y,size,ink='#faf0e2',align='center',weight=690){
 c.fillStyle=ink;c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillText(t,x,y);
}
function tint(c,x,y,r,ink){
 const q=c.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,ink);q.addColorStop(1,ink.slice(0,7)+'00');c.fillStyle=q;c.fillRect(x-r,y-r,r*2,r*2);
}
function box(c,P,x,y,z,w,h,d,ink){
 const X=x+w,Y=y+h,Z=z+d;
 poly(c,P,[[x,y,z],[x,y,Z],[x,Y,Z],[x,Y,z]],ink[1],ink[3]);
 poly(c,P,[[X,y,z],[X,y,Z],[X,Y,Z],[X,Y,z]],ink[1],ink[3]);
 poly(c,P,[[x,Y,z],[X,Y,z],[X,Y,Z],[x,Y,Z]],ink[2],ink[3]);
 poly(c,P,[[x,y,z],[X,y,z],[X,Y,z],[x,Y,z]],ink[0],ink[3]);
}
function architecture(c,p,P){
 const {w,h}=p,back=c.createLinearGradient(0,0,w,h);back.addColorStop(0,'#293c4b');back.addColorStop(.54,'#53666a');back.addColorStop(1,'#343e4d');c.fillStyle=back;c.fillRect(0,0,w,h);
 c.save();c.beginPath();c.roundRect(6,6,w-12,h-78,7);c.clip();
 poly(c,P,[[-7.15,0,6.7],[7.15,0,6.7],[7.15,4.29,6.7],[-7.15,4.29,6.7]],'#59616d','#a58e94');
 poly(c,P,[[-7.15,0,-3.8],[-7.15,0,6.7],[-7.15,4.29,6.7],[-7.15,4.29,-3.8]],'#4c5b66','#b9a3a1');
 poly(c,P,[[7.15,0,-3.8],[7.15,0,6.7],[7.15,4.29,6.7],[7.15,4.29,-3.8]],'#526671','#a7a0a8');
 poly(c,P,[[-7.15,0,-3.8],[7.15,0,-3.8],[7.15,0,8.7],[-7.15,0,8.7]],'#4a545d','#a89a93');
 for(let x=-6.25;x<6.6;x+=.65)poly(c,P,[[x,.017,-3.75],[x,.017,8.62]],null,'#d3aea667',.66);
 for(let z=-3.64;z<8.65;z+=.78)poly(c,P,[[-7.14,.011,z],[7.14,.011,z]],null,'#9db0ad72',.7);
 for(const [x,z,W,D] of [[-4.35,1.2,1.74,7.4],[-.92,.49,1.84,8.1],[2.64,1.5,1.74,7.07]]){
  poly(c,P,[[x,.020,z],[x+W,.020,z],[x+W,.020,z+D],[x,.020,z+D]],'#68727b90','#d0b6a1',.86);
  for(const j of [.11,W-.11])poly(c,P,[[x+j,.025,z+.1],[x+j,.025,z+D-.1]],null,'#e5caab9e',.68);
 }
 for(let z=-1.3;z<6.5;z+=2.07){
  box(c,P,-7.1,3.87,z,14.2,.19,.28,['#71626c','#525264','#8b777d','#ab9498']);
  const [x,y]=P([0,3.85,z+.10]);tint(c,x,y,w*.106,'#e5ba8b40');disc(c,x,y,2.35,'#f2c99d','#af9a92');
 }
 for(const x of [-5.17,-1.83,1.82,4.95]){
  const z=x<0?.13:.44;
  box(c,P,x-.28,0,z,.56,.32,.59,['#766a73','#56576b','#9b858c','#b49c9b']);
  box(c,P,x-.18,.28,z+.06,.36,2.81,.45,['#877680','#64727b','#a99292','#c2ada8']);
  box(c,P,x-.28,3.08,z,.56,.19,.53,['#917983','#696774','#b69791','#bea6ab']);
 }
 c.restore();rect(c,6,6,w-12,h-78,7,null,lineColor);
}
function motif(c,P,d,tone){
 const x=d.worldX,z=d.z-.039,T=(x0,y)=>[x+x0,y,z];
 if(d.style==='angle'){
  const rows=[[[ -.73,1.05],[-.36,1.31],[-.05,1.20],[.28,1.53],[.71,1.41]],
   [[-.73,1.48],[-.36,1.32],[-.05,1.58],[.28,1.43],[.71,1.68]]];
  for(const [i,row] of rows.entries()){
   poly(c,P,row.map(([u,y])=>T(u,y)),null,i===0?tone:'#eab4a5',1.55);
   for(const [u,y] of row){const [a,b]=P(T(u,y));disc(c,a,b,2.0,i===0?tone:'#eab4a5');}
  }
 }else if(d.style==='arch'){
  const xs=[-.53,-.27,0,.27,.53],ys=[1.25,1.47,1.73,1.48,1.25];
  xs.forEach((u,i)=>{
   poly(c,P,[T(u,1.05),T(u,ys[i])],null,i%2?tone:'#ddc2cb',2.3);
   const [a,b]=P(T(u,ys[i]));disc(c,a,b,2.4,tone);
  });
  for(let i=0;i<3;i++)poly(c,P,[T(-.68,.95-i*.16),T(.66,.95-i*.16)],null,'#dfc0a388',.72);
 }else{
  for(let i=0;i<3;i++){
   const a=-.72+i*.19,b=1.10+i*.18;
   poly(c,P,[T(a,b-.34),T(a+.93,b-.34),T(a+.93,b+.06),T(a,b+.06)],i===2?tone:'#776b91','#f0d0bd',.73);
   for(let r=0;r<2;r++)poly(c,P,[T(a+.12,b-.22+r*.095),T(a+.81,b-.22+r*.095)],null,i===2?'#786172':'#c5abd1',.65);
  }
 }
}
function showDoor(c,p,P,d,active){
 const back=(point,delta=0)=>d.outline.map(([x,y])=>[d.worldX+x,y+delta,d.z+point]);
 poly(c,P,back(.43),'#394b59',d.trim);
 for(let i=0;i<d.outline.length;i++){
  const next=(i+1)%d.outline.length,[a,b]=d.outline[i],[x,y]=d.outline[next];
  if(i)poly(c,P,[[d.worldX+a,b,d.z],[d.worldX+x,y,d.z],[d.worldX+x,y,d.z+.43],[d.worldX+a,b,d.z+.43]],d.face,d.trim,.47);
 }
 poly(c,P,back(0),active?'#a58c86':d.face,active?'#ffe1b6':d.trim,active?1.55:.95);
 const blade=d.outline.map(([x,y])=>[d.worldX+x*.865,.11+y*.827,d.z-.016]);
 poly(c,P,blade,d.inner,active?'#fed2a0':d.trim,.85);
 motif(c,P,d,d.trim);
 const tag=P([d.worldX,2.31,d.z-.043]),b=P([d.worldX,.38,d.z-.044]);
 disc(c,tag[0],tag[1],6.4,active?'#edc9a4':d.trim,'#655469');
 textDot(c,b,d);
 const wordSize=Math.max(9.5,Math.min(13.2,p.w*.036)),labelY=Math.min(p.h-97,d.bottom+19);
 const tagW=Math.min(Math.max(67,p.w*.26),114);
 rect(c,d.px-tagW/2,labelY-11,tagW,22,4,active?'#ebceaa':'#303c50',active?'#ffdeb7':d.trim);
 label(c,d.name,d.px,labelY,wordSize,active?'#382f40':'#fff0e3');
}
function textDot(c,p,d){
 disc(c,p[0]-5,p[1],1.5,d.trim);disc(c,p[0],p[1],1.5,d.trim);disc(c,p[0]+5,p[1],1.5,d.trim);
}
export function drawCompositionStudyWing(c,p,view={}){
 const {w,h}=p,P=a=>screen(w,h,a),current=view.selectedGallery??view.selected??view.gallery??'structure';
 architecture(c,p,P);
 for(const d of [...p.doors].sort((a,b)=>b.z-a.z))showDoor(c,p,P,d,d.id===current);
 const picked=p.doors.find(d=>d.id===current);
 if(picked){
  rect(c,12,h-49,w-24,33,6,'#3b4a57','#b59a92');
  const ink=picked.trim;disc(c,25,h-32,3.1,ink);
  label(c,'正在查阅：'+picked.name,37,h-32,11.0,'#fff0dc','left');
 }
 label(c,'选择展廊，不打开页面',13,24,10.2,'#f7dcc6','left');
}
