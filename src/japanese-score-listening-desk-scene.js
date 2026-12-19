// Original two-reading-bay exhibition. No institutional score images, player,
// instruments scans or original recording frames: all scenery is procedural.
export const DESK_BANK=4;
const clip=(a,b,c)=>Math.min(c,Math.max(b,a));
const boxFor=(kind,value,x,y,w=44,h=44)=>({kind,value,x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2});
const sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const s=Math.hypot(...a);return a.map(x=>x/s);};
const camera=[4.1,7.5,11.0],look=[0,.47,.02],f=unit(sub(look,camera)),r=unit(cross(f,[0,1,0])),u=unit(cross(r,f));
export function projectJapaneseScoreDesk(w,h,view={}){
 const sides=['a','b'].map((k,i)=>boxFor('board',k,w*(i?.747:.253),74,Math.max(44,Math.min(126,w*.405)),46));
 const fields=(view.fields??[]).slice((view.fieldBank??0)*DESK_BANK,((view.fieldBank??0)+1)*DESK_BANK);
 const values=(view.values??[]).slice((view.valueBank??0)*DESK_BANK,((view.valueBank??0)+1)*DESK_BANK);
 const bank=(a,y,kind)=>{
  const width=Math.max(44,Math.min(70,(w-6-7*Math.max(0,a.length-1))/Math.max(1,a.length))),edge=3+width/2;
  return a.map((k,i)=>boxFor(kind,typeof k==='object'?k.id:k,a.length===1?w/2:edge+(w-2*edge)*i/(a.length-1),y,width));
 };
 const fieldBank=bank(fields,h-153,'field'),valueBank=bank(values,h-49,'value'),pScale=Math.min(w*1.39,(h-110)*1.34),mid=(h-245)*.47+50;
 const project=(x,y,z)=>{const q=sub([x,y,z],camera),d=dot(q,f);return {x:w*.5+dot(q,r)/d*pScale,y:mid-dot(q,u)/d*pScale,d};};
 return {w,h,sides,fieldBank,valueBank,targets:[...sides,...fieldBank,...valueBank],project,left:23,right:w-23};
}
export function hitJapaneseScoreDesk(p,x,y){return p.targets.find(a=>x>=a.left&&x<=a.right&&y>=a.top&&y<=a.bottom)??null;}
function poly(c,p,fill,ink,w=1,dash=[]){
 c.beginPath();c.moveTo(p[0].x,p[0].y);for(const q of p.slice(1))c.lineTo(q.x,q.y);
 if(fill){c.closePath();c.fillStyle=fill;c.fill();}
 if(ink){c.strokeStyle=ink;c.lineWidth=w;c.setLineDash(dash);c.stroke();c.setLineDash([]);}
}
function face(c,p,s,f,i,w=1,dash=[]){poly(c,s.map(q=>p.project(...q)),f,i,w,dash);}
function stroke(c,x,y,a,b,col,size=1,dash=[]){poly(c,[{x,y},{x:a,y:b}],null,col,size,dash);}
function box(c,x,y,w,h,color,line,r=6){
 c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill();if(line){c.strokeStyle=line;c.lineWidth=1;c.stroke();}
}
function dot2(c,x,y,r,col,ink){
 c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=col;c.fill();if(ink){c.strokeStyle=ink;c.lineWidth=1;c.stroke();}
}
function txt(c,v,x,y,col='#f7eac8',size=10,align='center',weight=670){
 c.textAlign=align;c.font=weight+' '+size+'px system-ui,sans-serif';c.fillStyle=col;c.fillText(v,x,y);
}
function chip(c,q,label,on,done){
 box(c,q.left,q.top,q.w,q.h,on?'#ebd09a':'#4a5760',on?'#fff0c3':'#a4a694',7);
 txt(c,label,q.x,q.y+4,on?'#39403d':'#f4ead8',label.length>7?9:10,'center',720);
 if(done)dot2(c,q.right-7,q.top+8,2.15,on?'#76594c':'#f1d49f');
}
function cube(c,p,x,z,w,d,h,top,side,front,y=0){
 const l=x-w/2,r=x+w/2,b=z-d/2,t=z+d/2,yy=y+h;
 face(c,p,[[l,y,t],[r,y,t],[r,yy,t],[l,yy,t]],front,'#9b8973');
 face(c,p,[[r,y,t],[r,y,b],[r,yy,b],[r,yy,t]],side,'#ab957e');
 face(c,p,[[l,yy,b],[r,yy,b],[r,yy,t],[l,yy,t]],top,'#bfa77f');
}
const live=(e,t)=>Number.isFinite(t)&&t>=e.atMs&&t<e.atMs+e.durationMs;
function textRole(c,place,side,roles,now){
 const label=(side==='left'?'左':'右')+' · '+roles.map(r=>r==='line'?'线声':'音簇').join('／');
 txt(c,label,place.x,place.y+16,now.some(e=>roles.includes(e.stem))?'#fff2a9':'#f2dec0',8);
}
function glyph(c,p,x,y,z,key,lit){
 const a=p.project(x,y,z),edge=lit?'#fff2af':'#d3c4a0';
 const scale=clip(p.w/395,.7,1.7);
 c.save();c.translate(a.x,a.y);c.scale(scale,scale);
 if(key==='koto'){
  poly(c,[{x:-24,y:4},{x:-20,y:-1},{x:22,y:-11},{x:27,y:-4},{x:24,y:2},{x:-22,y:9}],'#99684b',edge);
  for(let i=0;i<4;i++)stroke(c,-19,-.4+i*1.6,23,-8+i*1.6,lit?'#fff1b1':'#e5cc9b',.65);
  for(const x of [-9,2,12])poly(c,[{x:x-3,y:0},{x,y:-5},{x:x+2,y:0}],null,'#6c523d',.9);
 }else if(key==='sho'){
  box(c,-6,0,13,8,'#9d7558',edge,3);
  for(const [i,y] of [-10,-17,-11,-20,-12,-18].entries())stroke(c,-5+i*2.2,4,-5+i*2.2,y,lit?'#f9edac':'#e1cf9c',1.1);
 }else{
  const transverse=key==='ryuteki',l=transverse?18:10,y=transverse?2:7;
  poly(c,[{x:-l,y:y},{x:-l,y:y+4},{x:l,y:-y+3},{x:l,y:-y-1}],transverse?'#816b61':'#a68b5f',edge);
  for(let i=0;i<4;i++)dot2(c,-l+4+i*(2*l-7)/4,y-2*y*i/4+1.5,.95,lit?'#fff4a7':'#3f554f');
 }
 c.restore();
}
function alcove(c,p,x,active,side,v){
 const top=side==='a'?'#816551':'#766654',fr=side==='a'?'#695146':'#5d5751',coat=side==='a'?'#a18161':'#9b875f',center=x,z=.22;
 cube(c,p,center,z,2.18,1.16,.12,coat,fr,top);
 cube(c,p,center,z+.17,1.55,.79,.48,top,'#574c48',fr,.12);
 cube(c,p,center,z+.15,1.74,.95,.071,coat,'#675448',top,.595);
 // Original paper markers: decorative blank registers, no reproduced scores.
 face(c,p,[[x-.62,.67,-.23],[x+.54,.67,-.23],[x+.58,1.22,-.54],[x-.61,1.22,-.54]],side==='a'?'#dfcca0':'#d4c6a4','#a99879');
 for(let i=0;i<6;i++){
  const gx=x-.53+i*.18;
  face(c,p,[[gx,.73,-.256],[gx,1.17,-.49]],null,side==='a'?'#ad956c':'#9c9390',.73);
 }
 for(const sep of [.15,.46])face(c,p,[[x-.631,sep,-.24],[x-.631,.73,-.24]],null,'#c8aa7f',.9);
 const sounds=v.playBoard===side?(v.plan?.events??[]).filter(e=>live(e,v.playMs)):[];
 const emitting=k=>sounds.some(e=>e.stem===k);
 if(side==='a')glyph(c,p,x,.69,.39,'koto',emitting('pluck'));
 else{
  const hi=p.project(x-.52,.70,.32),lo=p.project(x+.52,.70,.32);
  dot2(c,hi.x,hi.y,2,'#d2c9a1');dot2(c,lo.x,lo.y,2,'#d2c9a1');
 }
 const q=p.project(center,.49,.65);
 dot2(c,q.x,q.y,sounds.length?4:2.1,sounds.length?'#fff4ad':active?'#e6c991':'#a39c8a');
 return q;
}
export function drawJapaneseScoreDesk(c,p,v){
 const {w,h,left,right}=p,g=c.createLinearGradient(0,0,w,h);
 g.addColorStop(0,'#394b4e');g.addColorStop(.50,'#646665');g.addColorStop(1,'#3d4a58');c.fillStyle=g;c.fillRect(0,0,w,h);
 const floor=c.createLinearGradient(0,116,w,h-225);floor.addColorStop(0,'#796552');floor.addColorStop(1,'#5b5857');
 face(c,p,[[-3.52,0,-1.83],[3.52,0,-1.83],[3.52,0,1.62],[-3.52,0,1.62]],floor,'#b5a382');
 face(c,p,[[-3.52,-.13,1.62],[3.52,-.13,1.62],[3.52,0,1.62],[-3.52,0,1.62]],'#574b46','#92816c');
 for(let i=1;i<13;i++){
  const x=-3.52+i*.54;
  face(c,p,[[x,0,-1.83],[x,0,1.62]],null,'#be9b7566',.62);
 }
 for(let i=0;i<7;i++){
  const x=-3.41+i*.98,e=x+.81,z=-1.73;
  face(c,p,[[x,.10,z],[e,.10,z],[e,1.69,z],[x,1.69,z]],i===3?'#9b8a69':'#747a66','#8f8b73');
  for(const yy of [.54,1.05,1.55])face(c,p,[[x,yy,z+.002],[e,yy,z+.002]],null,'#adc6a477',.62);
 }
 face(c,p,[[-3.44,1.69,-1.75],[3.46,1.69,-1.75],[3.42,1.84,-1.88],[-3.48,1.84,-1.88]],'#695846','#a48a66');
 const a=alcove(c,p,-1.86,v.board==='a','a',v),b=alcove(c,p,1.84,v.board==='b','b',v);
 // The written stereo roles sit on the actual model's opposite side anchors,
 // in front of the two evidence shelves (never positions inferred from recordings).
 const audible=v.playBoard==='b'?(v.plan?.events??[]).filter(e=>live(e,v.playMs)):[];
 for(const seat of v.seatPoints??[]){
  const roles=['line','bed'].filter(k=>v.seats?.[k]===seat.id);
  if(!roles.length)continue;
  const x=seat.x,z=seat.z+.48,q=p.project(x,.18,z);
  cube(c,p,x,z,.77,.46,.17,'#88866f','#655e54','#71665a');
  for(const [i,k] of roles.entries()){
   glyph(c,p,x+(roles.length>1?(i===0?-.14:.14):0),.27,z,k==='line'?'hichiriki':'sho',audible.some(e=>e.stem===k));
  }
  textRole(c,q,seat.id,roles,audible);
 }
 txt(c,'两种文献桌 / 原创声部席位',w/2,27,'#fde4ad',12);
 for(const q of p.sides)chip(c,q,q.value==='a'?'六段读谱桌 A':'越殿乐对读桌 B',q.value===v.board,!!v.boardReady?.[q.value]);
 const mid=h-223,anchor=v.board==='a'?a:b;
 for(const [side,node] of [['a',a],['b',b]]){
  const stamps=v.stamps?.[side]??[null,null],left=clip(node.x-34,6,w-74),y=mid-45;
  stroke(c,node.x,node.y,left+34,y-2,'#bcb29374',.8,[3,3]);
  for(let i=0;i<2;i++){
   const x=left+i*37;
   box(c,x,y,32,20,stamps[i]?'#e2ca9e':'#4e5557',stamps[i]?'#eedcb6':'#9b9e89',4);
   txt(c,(i?'演':'谱')+(stamps[i]??'□'),x+16,y+13,stamps[i]?'#484135':'#efe1c7',8);
  }
 }
 stroke(c,anchor.x,anchor.y,clip(w*.5,25,w-25),mid-15,'#e2c99f94',1,[3,3]);
 box(c,left-4,mid-12,right-left+8,48,'#404a51','#a2967f',6);
 txt(c,(v.board==='a'?'A 台':'B 台')+' · '+(v.fieldLabel(v.field)??'选择牌位'),w/2,mid+1,'#e8d6a8',9);
 txt(c,v.summary??'尚未写入此槽',w/2,mid+18,'#e9ead4',9);
 for(const q of p.fieldBank)chip(c,q,v.fieldLabel(q.value),q.value===v.field,!!v.written?.[q.value]);
 for(const q of p.valueBank)chip(c,q,v.valueLabel(q.value),q.value===v.value,false);
 const noteY=h-109,total=v.plan?.durationMs??1,x=t=>p.left+(p.right-p.left)*clip(t/total,0,1);
 const color={pluck:'#e4c38a',line:'#aee0c9',bed:'#bdabdc'};
 box(c,left-5,noteY-13,right-left+10,22,'#40525a','#83938e',5);
 const win=v.selectedWindow;
 if(win){
  c.fillStyle='#e6cd8880';c.fillRect(x(win.startMs),noteY-11,Math.max(1,x(win.endMs)-x(win.startMs)),18);
 }
 for(const e of v.plan?.events??[]){
  const ink=color[e.stem]??'#c0d6ca',at=noteY+(e.stem==='line'?-6:e.stem==='bed'?5:0);
  stroke(c,x(e.atMs),at,x(e.atMs+e.durationMs),at,live(e,v.playMs)?'#fff5b4':ink,live(e,v.playMs)?3:1.7);
  dot2(c,x(e.atMs),at,1.45,ink);
 }
 if(Number.isFinite(v.playMs))stroke(c,x(v.playMs),noteY-8,x(v.playMs),noteY+5,'#ffedb1',1);
 txt(c,'来源在外窗 · 台上只响原创提示',w/2,h-10,'#f2dfbd',9);
}
