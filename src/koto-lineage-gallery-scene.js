// These are model stands for credited roles, not historical instrument reconstructions.
export const GALLERY_FIELDS=['zone','workCredit','kotoCredit','partnerCredit','editorCredit','instrument','publication','coverage'];
export const GALLERY_LABELS={zone:'载体',workCredit:'作品署名',kotoCredit:'筝席',partnerCredit:'搭档席',editorCredit:'改编／译谱',instrument:'另一声部乐器',publication:'出版记录',coverage:'展件范围'};
const mark=(kind,value,x,y,w=44,h=44)=>({kind,value,x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2});
export function projectKotoLineageGallery(w,h,view={}){
 const rows=['a','b'].map((d,i)=>mark('board',d,w*(i===0?.245:.755),68,Math.max(44,Math.min(w*.43,134)),44));
 const items=(view.study?.items??[]).map((i,n,all)=>mark('item',i.id,w*(n+1)/(all.length+1),h-257,
  Math.max(44,Math.min(116,w*.315)),44));
 const fields=GALLERY_FIELDS.slice((view.seatBank??0)*4,((view.seatBank??0)+1)*4);
 const fw=Math.max(44,Math.min(83,(w-27)/4)),edge=3+fw/2;
 const seats=fields.map((k,i)=>mark('field',k,edge+(w-2*edge)*i/3,h-168,fw,44));
 const bodyY=Math.max(217,h-350),playY=h-66;
 return {w,h,rows,items,seats,targets:[...rows,...items,...seats],bodyY,playY,l:20,r:w-20};
}
export function hitKotoLineageGallery(p,x,y){return p.targets.find(a=>a.left<=x&&x<=a.right&&a.top<=y&&y<=a.bottom)??null;}
function path(c,pts,fill,ink,width=1,dash=[]){
 c.beginPath();c.moveTo(...pts[0]);for(const q of pts.slice(1))c.lineTo(...q);
 if(fill){c.closePath();c.fillStyle=fill;c.fill();}if(ink){c.strokeStyle=ink;c.lineWidth=width;c.setLineDash(dash);c.stroke();c.setLineDash([]);}
}
function box(c,x,y,w,h,fill,ink,r=5){
 c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();if(ink){c.strokeStyle=ink;c.lineWidth=1;c.stroke();}
}
function text(c,copy,x,y,ink='#f8edcd',size=11,align='center',weight=650){
 c.font=weight+' '+size+'px system-ui,sans-serif';c.fillStyle=ink;c.textAlign=align;c.fillText(copy,x,y);
}
function disk(c,x,y,r,fill,ink){
 c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=fill;c.fill();if(ink){c.strokeStyle=ink;c.lineWidth=1;c.stroke();}
}
function chip(c,q,label,on,written=false){
 box(c,q.left,q.top,q.w,q.h,on?'#e5cf9a':'#4e5547',on?'#fff0bf':'#a69d7b',5);
 text(c,label,q.x,q.y+4,on?'#3c3a30':'#f4e5bd',10,'center',710);
 if(written)disk(c,q.right-7,q.top+8,2.6,on?'#755544':'#e9d4a2');
}
function instrument(c,k,x,y,s,on){
 c.save();c.translate(x,y);c.scale(s,s);
 const hi=on?'#ffdd85':'#cea36f';
 if(k==='koto'){
  path(c,[[-32,-8],[22,-14],[34,-6],[29,3],[-29,11],[-35,5]],'#854f3a',hi);
  path(c,[[-30,-7],[21,-12],[29,-8],[-26,7]],'#bd8a5d','#e8c997');
  for(const d of [-4,-1,2,5])path(c,[[-29,d],[28,d-12]],null,on?'#fff1b7':'#ead4a4',.75);
  for(const d of [-11,3,15])path(c,[[d-3,-2],[d,-8],[d+2,-3]],null,'#6a4836',1.15);
 }else if(k==='shakuhachi'){
  path(c,[[-17,7],[-13,13],[19,-10],[18,-16],[13,-16]],'#b28d58',hi);
  for(let i=0;i<5;i++)disk(c,-10+i*5,7-i*4,1.3,'#4f5549',on?'#e3c896':null);
 }else if(k==='violin'){
  c.beginPath();c.moveTo(-15,10);c.bezierCurveTo(-21,1,-10,-9,-7,-3);c.bezierCurveTo(-6,2,-1,1,1,-5);
  c.bezierCurveTo(9,-13,15,-7,11,0);c.bezierCurveTo(9,5,5,4,2,7);c.bezierCurveTo(-3,15,-10,16,-15,10);c.fillStyle='#a86048';c.fill();c.strokeStyle=hi;c.stroke();
  path(c,[[4,-3],[21,-18],[24,-15],[7,1]],'#8a5e44',hi);
  path(c,[[-11,7],[22,-16]],null,'#e9d3a7',.7);
 }else if(k==='score'){
  path(c,[[-19,-15],[5,-23],[22,-12],[21,7],[-1,11],[-19,0]],'#aaa787',hi);
  path(c,[[-18,-14],[1,-18],[8,-15],[19,-10],[16,-1],[0,-1],[-15,1]],'#ece0b3','#d6c68e');
  for(let i=0;i<3;i++)path(c,[[-13,-10+i*3],[12,-10+i*3]],null,'#615a46',.7);
 }else{
  path(c,[[-19,0],[-8,-12],[10,-12],[20,0],[8,10],[-9,10]],'#4b5146','#8d9274',1,[3,2]);
 }
 if(on){disk(c,0,-23,2.6,'#fff3ac');path(c,[[-20,15],[19,15]],null,'#ffdc73',1);}
 c.restore();
}
const alive=(e,t)=>Number.isFinite(t)&&t>=e.atMs&&t<e.atMs+e.durationMs;
function exhibit(c,p,q,b,v){
 const {w,bodyY}=p,wide=Math.min(w*.235,164),l=q.x-wide,r=q.x+wide,hr=bodyY+17,
  selected=v.board===q.value,active=v.playBoard===q.value&&Number.isFinite(v.playMs),
  notes=active?v.plan.events.filter(e=>alive(e,v.playMs)):[],koto=!!b?.kotoCredit&&b.kotoCredit!=='none',
  score=b?.zone==='score',partner=['violin','shakuhachi'].includes(b?.instrument)?b.instrument:null;
 const g=c.createLinearGradient(l,111,r,hr);g.addColorStop(0,'#5a5f4f');g.addColorStop(.75,'#454f46');g.addColorStop(1,'#3b433c');
 path(c,[[l+3,113],[r-3,113],[r-11,hr],[l+11,hr]],g,selected?'#dcc293':'#8e9077');
 path(c,[[l+15,hr-1],[r-15,hr-1],[r-28,hr+23],[l+28,hr+23]],'#7a6250','#ac9470');
 path(c,[[l+30,hr+23],[r-27,hr+23],[r-32,hr+31],[l+34,hr+31]],'#413b34','#6e6656');
 path(c,[[l+25,134],[q.x,126],[r-25,134]],null,'#aba384',1);
 path(c,[[q.x,126],[q.x,161]],null,'#b5a580',.8,[2,3]);
 const y=bodyY-4,u=Math.min(1.24,Math.max(.52,wide/90)),note=k=>notes.some(e=>e.voice===k);
 if(score){
  instrument(c,'score',q.x,y-22,u*1.15,note('score'));
  text(c,'刊本标示 · 原创提示',q.x,y+24,'#efdfb5',9);
 }else{
  const leftX=partner?q.x-wide*.38:q.x,rightX=q.x+wide*.45;
  instrument(c,koto?'koto':null,leftX,y-16,u,note('koto'));
  if(partner)instrument(c,partner,rightX,y-20,u,note(partner));
  text(c,koto?(partner?'筝席  /  搭档席':'筝席标示'):'席位尚未写入',q.x,y+25,'#efdfb5',9);
 }
 const item=v.study.items.find(i=>i.id===b?.item),tail=item?.archiveId??item?.catalogId??item?.number??b?.item?.slice(2);
 text(c,tail?String(tail):'等候挂上档号牌',q.x,145,tail?'#f2d6a0':'#d7d4b7',10);
 chip(c,q,'展台 '+q.value.toUpperCase(),selected,!!b?.item);
}
export function drawKotoLineageGallery(c,p,v){
 const {w,h,l,r,playY}=p;
 const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#334b44');g.addColorStop(.53,'#5a6250');g.addColorStop(1,'#43483d');c.fillStyle=g;c.fillRect(0,0,w,h);
 for(let i=1;i<10;i++)path(c,[[w*i/10,0],[w*i/10,h]],null,'#a7976130',.7);
 text(c,'两座展台 / 署名与载体分开',w/2,26,'#f5ddab',13);
 for(const q of p.rows)exhibit(c,p,q,v.draft.boards.find(b=>b.id===q.value),v);
 for(const [i,q] of p.items.entries()){
  const it=v.study.items.find(y=>y.id===q.value),suffix=it?.archiveId??it?.catalogId??it?.number??q.value.slice(2);
  chip(c,q,typeof suffix==='string'&&suffix.length<15?suffix:'展件 '+(i+1),v.item===q.value,
   v.draft.boards.find(x=>x.id===v.board)?.item===q.value);
 }
 text(c,'从档号抽屉调出展件',w/2,h-225,'#f2e2b9',10);
 for(const q of p.seats){
  const b=v.draft.boards.find(x=>x.id===v.board);
  chip(c,q,GALLERY_LABELS[q.value],v.field===q.value,b?.[q.value]!==null);
 }
 text(c,'选中标签席后，在写入台选择牌面',w/2,h-135,'#f2e2b9',10);
 box(c,l-7,playY-28,r-l+14,59,'#3a493f','#9c9074');
 const events=v.plan?.events??[],span=v.plan?.durationMs??1,t=v.playMs;
 if(events.length){
  const place=ms=>l+(r-l)*ms/span;
  for(const e of events){
   const y=playY+(e.part==='upper'?-14:e.part==='lower'?11:0),color=e.voice==='koto'?'#d9c18d':e.voice==='score'?'#cbcbb0':'#b2e0c0';
   path(c,[[place(e.atMs),y],[place(e.atMs+e.durationMs),y]],null,alive(e,t)?'#fff083':color,alive(e,t)?3.5:2);
   if(e.section!==null)text(c,String(e.section),place(e.atMs)+4,y-7,'#ece4c0',8);
  }
  if(Number.isFinite(t))path(c,[[place(Math.min(span,t)),playY-23],[place(Math.min(span,t)),playY+21]],null,'#ffeea4',1.1);
 }
 text(c,'原创合成提示轨 · 不含馆藏声音',w/2,h-9,'#f0e3bf',10);
}
