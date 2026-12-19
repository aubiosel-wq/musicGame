const palette=['#ebbf77','#86cfc0','#c3afd9'];
const stroke='#687c79';
const centerLabel=['甲','乙','丙'];
const gestureSigns={clap:'◆',little:'Ⅰ',ring:'Ⅱ',middle:'Ⅲ',wave:'⌁'};
function target(kind,value,x,y,w=44,h=44){
 return {kind,value,x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2};
}
const groups=(meta,id)=>meta.groupings?.find(g=>g.id===id)?.beats??[];
export function projectAdiTalaCourt(w,h,meta,view={}){
 const compact=w<470,base=Math.min(w/2-28,compact?114:217),x0=w/2;
 // An eight-sided circuit in plan perspective, not eight decorative buttons:
 // all choices share the same stations used by both written phase tools.
 const x=[-.69,0,.69,1.04,.69,0,-.69,-1.04].map(v=>x0+v*base*.92);
 const top=Math.max(88,Math.min(145,h*.24)),spacing=Math.max(59,Math.min(88,h*.146));
 const y=[top,top-10,top,top+spacing,top+2*spacing,top+2*spacing+10,top+2*spacing,top+spacing];
 const stations=x.map((px,i)=>target('station',i,px,y[i]));
 const values=view.tool==='grouping'?(meta.groupings??[]):view.tool==='gesture'?(meta.gesturesOptions??[]):Array.from({length:meta.subdivisions},(_,i)=>({id:i}));
 const size=Math.min(54,(w-28-(values.length-1)*5)/Math.max(1,values.length)),tight=values.length>0&&size<44;
 const count=tight?Math.max(1,Math.floor((w-23)/49)):Math.max(1,values.length);
 const dy=50,by=h-58,one=Math.max(44,size),options=[];
 for(let i=0;i<values.length;i++){
  const row=Math.floor(i/count),num=Math.min(count,values.length-row*count),col=i%count;
  options.push({...target('option',values[i].id,x0+(col-(num-1)/2)*(one+5),by-(Math.ceil(values.length/count)-1-row)*dy,one,44),label:values[i].label});
 }
 return {w,h,x0,top,spacing,stations,options,targets:[...stations,...options]};
}
export function hitAdiTalaCourt(layout,x,y){
 return layout.targets.find(t=>x>=t.left&&x<=t.right&&y>=t.top&&y<=t.bottom)??null;
}
function path(ctx,coords,fill,line,width=1){
 ctx.beginPath();for(let i=0;i<coords.length;i++)(i?ctx.lineTo:ctx.moveTo).call(ctx,coords[i][0],coords[i][1]);
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
 if(line){ctx.strokeStyle=line;ctx.lineWidth=width;ctx.stroke();}
}
function label(ctx,text,x,y,color='#f9eacb',size=12,align='center'){
 ctx.fillStyle=color;ctx.font='600 '+size+'px system-ui,sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(text,x,y);
}
function ellipse(ctx,x,y,rx,ry,fill,line){
 ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);if(fill){ctx.fillStyle=fill;ctx.fill();}if(line){ctx.strokeStyle=line;ctx.lineWidth=1;ctx.stroke();}
}
function stone(ctx,x,y,w,h,lift,top,edge,outer){
 const o=w*.16;path(ctx,[[x-w/2,y-h/2],[x+w/2,y-h/2],[x+w/2,y+h/2+lift],[x-w/2,y+h/2+lift]],edge,outer);
 path(ctx,[[x-w/2,y+h/2],[x+w/2,y+h/2],[x+w/2-o,y-h/2],[x-w/2+o,y-h/2]],top,outer);
}
export function drawAdiTalaCourt(ctx,layout,meta,draft,view){
 const {w,h,x0,top,spacing,stations,options}=layout;
 const g=ctx.createLinearGradient(0,0,w*.74,h);g.addColorStop(0,'#2f4550');g.addColorStop(.53,'#19302f');g.addColorStop(1,'#101b24');
 ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 const sky=ctx.createRadialGradient(x0,top+spacing,5,x0,top+spacing,w*.55);
 sky.addColorStop(0,'#d7a26e37');sky.addColorStop(.73,'#e1b7810b');sky.addColorStop(1,'#192b3000');ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
 for(let i=0;i<18;i++){
  const s=((i*223.7)%1),q=((i*119.55+.22)%1),r=Math.max(.58,i%3*.5);
  ellipse(ctx,14+s*(w-28),28+q*(h-64),r,r*.76,i%5?'#d7c3a340':'#f7d59887');
 }
 let floorY=top+spacing+26;
 for(let i=-5;i<=5;i++)path(ctx,[[x0+i*9,top-27],[x0+i*w*.15,floorY+spacing]],null,'#5268623b');
 for(let i=0;i<5;i++)path(ctx,[[7,floorY+i*21],[w-7,floorY+i*21]],null,'#5c76694b');
 ellipse(ctx,x0,floorY,Math.max(15,(stations[3].x-x0)*1.05),spacing+15,'#263a32','#7b776449');
 ellipse(ctx,x0,floorY,Math.max(12,(stations[3].x-x0)*.53),spacing*.48,'#2f443b','#73877d8a');
 const selected=draft.grouping??null,gp=groups(meta,selected);
 let covered=0;const colorAt=[];
 gp.forEach((n,i)=>{for(let k=0;k<n;k++)colorAt[covered++]=i;});
 for(let i=0;i<8;i++){
  const p=stations[i],q=stations[(i+1)%8],end=gp.length&&colorAt[i]!==colorAt[(i+1)%8];
  const coords=[[p.x,p.y+11],[q.x,q.y+11]];
  path(ctx,coords,null,'#0f1b20',10);
  ctx.setLineDash(end?[4,6]:[]);path(ctx,coords,null,gp.length?palette[colorAt[i]]:stroke,2.3);ctx.setLineDash([]);
 }
 label(ctx,gp.length?gp.join(' · '):'循环未分组',x0,top+spacing-8,'#ffeaca',w>350?17:13);
 label(ctx,'samam ＝ 第一拍',x0,top+spacing+19,'#d5ddd0',w>350?12:10);
 stations.forEach((p,i)=>{
  const here=view.station===i,color=palette[colorAt[i]]??'#b9c8b4',shade=here?'#f5d398':'#355050',sel=draft.gestures?.[i];
  ellipse(ctx,p.x+2,p.y+15,26,10,'#111c21b9');
  stone(ctx,p.x,p.y,here?45:41,31,i>=3&&i<=6?8:5,shade,here?'#8a5e40':'#283c3b',color);
  label(ctx,''+(i+1),p.x,p.y-2,here?'#202a2e':'#f8f6e5',15);
  if(sel)label(ctx,gestureSigns[sel]??'+',p.x,p.y+21,color,14);
  if(gp.length&&i===gp.slice(0,colorAt[i]).reduce((a,b)=>a+b,0))label(ctx,centerLabel[colorAt[i]],p.x,p.y-24,color,12);
  const entry=Number.isInteger(draft.entryTick)&&Math.floor(draft.entryTick/meta.subdivisions)===i;
  const next=Number.isInteger(draft.returnTick)&&Math.floor(draft.returnTick/meta.subdivisions)===i;
  if(entry)label(ctx,'始',p.x-18,p.y-27,'#fcdf94',11);
  if(next)label(ctx,'续',p.x+18,p.y-27,'#acd5ea',11);
 });
 const boxTop=(options[0]?.top??h-80)-26;
 path(ctx,[[14,boxTop],[w-14,boxTop]],null,'#718e80',1);
 const title=view.tool==='grouping'?'选择循环分组':view.tool==='gesture'?('第 '+(view.station+1)+' 拍 · 选择手势'):('第 '+(view.station+1)+' 拍 · 分拍石');
 label(ctx,title,x0,boxTop+13,'#fbe3aa',13);
 options.forEach((p,i)=>{
  const active=view.pending!==null&&(view.tool==='entry'||view.tool==='return'?view.pending===view.station*meta.subdivisions+i:view.pending===p.value);
  stone(ctx,p.x,p.y,Math.min(46,p.w-3),29,5,active?'#e5cc99':'#3b5050',active?'#8f713f':'#28382f',active?'#f9e6aa':'#7e9890');
  label(ctx,view.tool==='grouping'?String(p.value).split('').join('·'):view.tool==='gesture'?(gestureSigns[p.value]??String(i+1)):i===0?'拍首':String(i+1),p.x,p.y-(view.tool==='gesture'?7:2),active?'#1e2825':'#f3edcf',view.tool==='grouping'?11:13);
  if(view.tool==='gesture'&&p.label)label(ctx,String(p.label).replace(/（.+/,'').slice(0,4),p.x,p.y+6,active?'#2b2b22':'#d9e0cf',9);
 });
}
