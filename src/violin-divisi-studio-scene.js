const tones=['#9ccdc9','#dec492','#d8b5da','#afc9e5'];
const duty={low:'下声部',high:'上声部',both:'两条都拉'};
const names={low:'下',high:'上',both:'上＋下'};
function pick(kind,value,x,y,w=52,h=46){
 return {kind,value,x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2};
}
export function projectViolinDivisi(w,h,_view={}){
 const centers=[w*.235,w*.325,w*.675,w*.765],cx=w/2,first=Math.max(85,Math.min(111,h*.199)),second=first+67;
 const players=centers.map((x,i)=>({...pick('player','p'+(i+1),x,i%2?second:first,56,52),desk:i<2?1:2,index:i}));
 const slots=[0,1].map(i=>pick('slot',i,cx+(i-.5)*94,h-124,87,44));
 const roles=['low','high','both'].map((s,i)=>pick('assignment',s,cx+(i-1)*71,h-54,65,44));
 const portal=w>=260?pick('portal','unison',w*.455,56,46,44):pick('portal','unison',cx,second+56,44,44);
 return {w,h,cx,first,second,players,slots,roles,portal,targets:[...players,...slots,...roles,portal]};
}
export function hitViolinDivisi(p,x,y){
 return p.targets.find(t=>t.left<=x&&x<=t.right&&t.top<=y&&y<=t.bottom)??null;
}
function path(c,pts,fill,stroke,width=1,dash=[]){
 c.beginPath();for(let i=0;i<pts.length;i++)(i?c.lineTo:c.moveTo).call(c,pts[i][0],pts[i][1]);
 if(fill){c.closePath();c.fillStyle=fill;c.fill();}
 if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.setLineDash(dash);c.stroke();c.setLineDash([]);}
}
function oval(c,x,y,rx,ry,fill,stroke){
 c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);
 if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}
}
function label(c,s,x,y,ink='#f9e6c3',size=12,max=500){
 c.font='600 '+size+'px system-ui';c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle';c.fillText(s,x,y,max);
}
function button(c,t,copy,active,focus){
 c.fillStyle=active?'#f3ca91':'#3b5361';c.fillRect(t.left,t.top,t.w,t.h);
 c.strokeStyle=focus?'#fff4bd':'#8ea1ad';c.strokeRect(t.left+.5,t.top+.5,t.w-1,t.h-1);
 label(c,copy,t.x,t.y,active?'#342d36':'#f1e8d3',11,t.w-5);
}
export function drawViolinDivisi(c,p,study,draft,view){
 const {w,h,cx,players,slots,roles,portal}=p,active=study.slots[view.slot],
  take=draft.takes.find(t=>t.id===view.take),layer=take.slots[view.slot];
 if(view.backplate){
  // Room materials are separate from all musical and interactive geometry.
  c.fillStyle='#263944';c.fillRect(0,0,w,h);c.drawImage(view.backplate,0,0,w,h);
  const shade=c.createLinearGradient(0,0,0,h);
  shade.addColorStop(0,'#14252d28');shade.addColorStop(.31,'#172d3920');
  shade.addColorStop(.62,'#1b2d3a35');shade.addColorStop(1,'#1727398c');
  c.fillStyle=shade;c.fillRect(0,0,w,h);
 }else{
  const bg=c.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#47616a');bg.addColorStop(.42,'#304c56');bg.addColorStop(1,'#252b3d');
  c.fillStyle=bg;c.fillRect(0,0,w,h);
  const glow=c.createRadialGradient(cx,h*.23,8,cx,h*.27,w*.61);glow.addColorStop(0,'#f2d7a83b');glow.addColorStop(1,'#f2d7a800');
  c.fillStyle=glow;c.fillRect(0,0,w,h);
  for(let i=-6;i<=6;i++)path(c,[[cx+i*10,p.first-43],[cx+i*w*.126,h-135]],null,'#86a0a045');
  for(let j=0;j<6;j++){
   const y=p.first-13+j*28;path(c,[[7,y],[w-7,y]],null,'#8d9f9b40');
  }
 }
 label(c,'VIOLIN SECTION / TWO DESKS',cx,25,'#fae1ba',12,w-20);
 for(const n of [1,2]){
  const seats=players.filter(p=>p.desk===n),x=seats.reduce((sum,p)=>sum+p.x,0)/2,
   l=Math.max(14,x-Math.min(w*.16,96)),r=Math.min(w-14,x+Math.min(w*.16,96));
  const top=p.first-24,bottom=p.second+32;
  if(view.backplate){
   // Ground the teaching desk in the backplate without changing its old outline,
   // screen-space roles, hit coordinates, chips or typography.
   const foot=Math.max(bottom+44,Math.round(h*.552)),span=r-l;
   oval(c,x,foot+2,span*.50,Math.max(3,span*.042),'#111e296e');
   for(const [stem,lean] of [[l+7,-5],[r-7,5]]){
    path(c,[[stem-2,bottom-2],[stem+3,bottom-2],[stem+lean+3,foot],[stem+lean-2,foot]],
      '#263b3e','#7c806f');
    path(c,[[stem+3,bottom-1],[stem+lean+3,foot-1]],null,'#bda48187');
   }
   const glass=c.createLinearGradient(0,top,0,bottom);
   glass.addColorStop(0,'#556461bc');glass.addColorStop(.48,'#395557a4');glass.addColorStop(1,'#2d4a5791');
   path(c,[[l,top],[r,top-9],[r+6,bottom],[l-6,bottom]],glass,'#9eaca5');
   path(c,[[l-6,bottom],[r+6,bottom],[r+3,bottom+7],[l-5,bottom+11]],'#344b50c7','#819591');
  }else{
   path(c,[[l,top],[r,top-9],[r+6,bottom],[l-6,bottom]],'#3c4f55','#8c9a97');
   path(c,[[l-6,bottom],[r+6,bottom],[r+3,bottom+7],[l-5,bottom+11]],'#263840','#627f88');
  }
  label(c,'第 '+n+' 桌',x,top-13,'#e3dabe',11,100);
 }
 const deckY=p.second+64,base=Math.min(h-162,deckY+39),focused=t=>view.focus?.kind===t.kind&&view.focus.value===t.value;
 const door=view.passageStatus??'locked',pLeft=portal.left+2,pRight=portal.right-2,pTop=portal.top+3,pBottom=portal.bottom-2;
 const open=door==='staged'||door==='unavailable',ready=door!=='locked',rim=focused(portal)?'#fff5bc':ready?'#f2cc95':'#b5beb7';
 // Architectural doorway is an optional preview station, not a navigation surface.
 path(c,[[portal.x-12,pBottom-2],[portal.x+10,pBottom-2],[portal.x+23,pBottom+17],[portal.x-19,pBottom+17]],'#d5c0872a',ready?'#d1ba7b88':'#9ba59958',1,[3,3]);
 path(c,[[pLeft,pTop+6],[pRight-5,pTop],[pRight,pBottom],[pLeft,pBottom]],open?'#8f774f':'#263e47',rim,focused(portal)?2:1);
 path(c,[[pLeft+6,pTop+17],[pRight-9,pTop+14],[pRight-6,pBottom-2],[pLeft+6,pBottom-2]],open?'#e1c491':'#435e60',rim);
 if(open)path(c,[[pLeft+7,pTop+18],[portal.x,pTop+22],[portal.x,pBottom-5],[pLeft+7,pBottom-2]],'#614b43',rim);
 oval(c,pRight-12,pTop+24,2.6,2.6,ready?'#ffd596':'#a9b6af');
 label(c,'归齐门',portal.x,pTop+10,ready?'#fff0c2':'#e1e5dd',9,portal.w-7);
 for(const p of players){
  const assignment=layer.players[p.index],selected=view.player===p.value,ink=tones[p.index],x=p.x,y=p.y;
  const dark=layer.method==='blocked';
  if(assignment==='low'||assignment==='both')path(c,[[x,y],[x,deckY],[w*.34,deckY],[w*.34,base]],null,'#94d3ce95',1.3,[3,3]);
  if(assignment==='high'||assignment==='both')path(c,[[x,y],[x,deckY+4],[w*.66,deckY+4],[w*.66,base]],null,'#e3b888bb',1.3,[3,3]);
  oval(c,x,y+20,27,8,'#263541','#728986');
  path(c,[[x-20,y+9],[x+18,y+9],[x+22,y+17],[x-22,y+17]],'#536b6d',ink);
  path(c,[[x-16,y-17],[x+13,y-17],[x+17,y+9],[x-17,y+9]],dark?'#4b505d':selected?'#e1bd83':'#5d7884',focused(p)?'#ffebac':ink,focused(p)?2:1);
  oval(c,x,y-17,6,5,dark?'#adb0ba':'#e9c8a1');
  path(c,[[x+2,y-3],[x+15,y+6],[x+18,y+1]],null,selected?'#61432b':'#e0c9a4',2);
  label(c,'0'+(p.index+1),x,y+4,selected&&!dark?'#463a40':'#f6f5e9',11);
  label(c,assignment?names[assignment]:'未写',x,y+31,ink,11,56);
 }
 path(c,[[w*.28-33,base-9],[w*.72+33,base-9],[w*.72+38,base+14],[w*.28-38,base+14]],'#283e4c','#718995');
 label(c,'下 '+active.notes.find(n=>n.role==='low').pitch,w*.34,base+2,'#c1e4d7',12,75);
 label(c,'上 '+active.notes.find(n=>n.role==='high').pitch,w*.66,base+2,'#f7d4ad',12,75);
 label(c,(view.take==='a'?'A 双音尝试':'B 分奏方案')+' · 图层显示已写分工',cx,h-89,'#efd9ac',11,w-20);
 for(const t of slots)button(c,t,'谱槽 '+(t.value+1),t.value===view.slot,focused(t));
 for(const t of roles)button(c,t,duty[t.value],view.pendingAssignment===t.value,focused(t));
 label(c,'预选分工，写入后才改变草稿',cx,h-15,'#dbd8cc',10,w-17);
}
