// A procedural piano rehearsal desk with readable projected score-lift targets.
const banks=4;
export const ARIA_LIFT_BANK=banks;
const rect=(kind,value,x,y,w=44,h=44)=>({kind,value,x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2});
const vsub=(a,b)=>a.map((q,i)=>q-b[i]),dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const mag=Math.hypot(...a);return a.map(v=>v/mag);};
const eye=[5,6.7,10.5],aim=[0,.6,0],forward=unit(vsub(aim,eye)),right=unit(cross(forward,[0,1,0])),up=unit(cross(right,forward));
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
export function projectAriaProsodyStudio(w,h,view={}){
 const notes=view.notes??view.study?.notes??[],values=view.values??[];
 const source=notes.slice((view.noteBank??0)*banks,((view.noteBank??0)+1)*banks);
 const pending=values.slice((view.valueBank??0)*banks,((view.valueBank??0)+1)*banks);
 const layout=(a,y,kind,id)=>a.map((v,i)=>rect(kind,id(v),a.length===1?w/2:25+(w-50)*i/(a.length-1),y));
 const lifts=layout(source,h-153,'note',n=>n.id),slips=layout(pending,h-45,'value',v=>typeof v==='object'?v.id:v);
 const unitScale=Math.min(w*1.32,h*1.71),deck=h-230;
 const p=(x,y,z)=>{const a=vsub([x,y,z],eye),d=dot(a,forward);return {x:w*.5+(dot(a,right)/d)*unitScale,y:deck*.48-(dot(a,up)/d)*unitScale,d};};
 return {w,h,lifts,slips,targets:[...lifts,...slips],p,deck,left:20,right:w-19};
}
export function hitAriaProsodyStudio(p,x,y){return p.targets.find(a=>x>=a.left&&x<=a.right&&y>=a.top&&y<=a.bottom)??null;}
function paint(c,a,fill,stroke,width=1,dash=[]){
 c.beginPath();c.moveTo(a[0].x,a[0].y);for(const q of a.slice(1))c.lineTo(q.x,q.y);
 if(fill){c.closePath();c.fillStyle=fill;c.fill();}
 if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.setLineDash(dash);c.stroke();c.setLineDash([]);}
}
function face(c,pr,coords,fill,stroke,w=1,dash=[]){paint(c,coords.map(s=>pr.p(...s)),fill,stroke,w,dash);}
function line(c,x,y,x2,y2,ink,w=1,dash=[]){paint(c,[{x,y},{x:x2,y:y2}],null,ink,w,dash);}
function box(c,x,y,w,h,fill,ink,r=6){
 c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();if(ink){c.strokeStyle=ink;c.lineWidth=1;c.stroke();}
}
function dot3(c,x,y,r,fill,outline=null){
 c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=fill;c.fill();if(outline){c.strokeStyle=outline;c.lineWidth=1;c.stroke();}
}
function text(c,s,x,y,ink='#f5dfb9',size=11,align='center',weight=650){
 c.font=weight+' '+size+'px system-ui,sans-serif';c.fillStyle=ink;c.textAlign=align;c.fillText(s,x,y);
}
function chip(c,q,label,on,exists=false){
 box(c,q.left,q.top,q.w,q.h,on?'#edd0a7':'#474e5f',on?'#ffebcc':'#aaa0ae');
 text(c,label,q.x,q.y+3,on?'#393245':'#f5e3d2',10,'center',710);
 if(exists)dot3(c,q.right-7,q.top+7,2.1,on?'#8f6149':'#d7b887');
}
const on=(e,ms)=>Number.isFinite(ms)&&ms>=e.atMs&&ms<e.atMs+e.durationMs;
function stage(c,p,v){
 const z0=-2.1,z1=1.48;const active=(v.plan?.events??[]).filter(e=>on(e,v.playMs));
 const background=c.createLinearGradient(0,0,0,p.h);background.addColorStop(0,'#423a50');background.addColorStop(.49,'#555563');background.addColorStop(1,'#323d50');
 c.fillStyle=background;c.fillRect(0,0,p.w,p.h);
 const wood=c.createLinearGradient(0,0,p.w,p.deck);wood.addColorStop(0,'#826257');wood.addColorStop(1,'#584655');
 face(c,p,[[-3.45,0,z0],[3.45,0,z0],[3.45,0,z1],[-3.45,0,z1]],wood,'#bd947e');
 face(c,p,[[-3.45,-.10,z1],[3.45,-.10,z1],[3.45,0,z1],[-3.45,0,z1]],'#514150','#b29980');
 for(let i=0;i<10;i++){
  const x=-3.4+i*.67;face(c,p,[[x,0,z0],[x,0,z1]],null,'#bd91745e',.8);
 }
 for(let i=0;i<7;i++){
  const x=-3.19+i*.91,z=-1.99,l=x+.78;
  face(c,p,[[x,.05,z],[l,.05,z],[l,2.35,z],[x,2.35,z]],i%2===0?'#654a56':'#6b4f61','#9b7e8e',.8);
  face(c,p,[[x+.07,.09,z+.01],[l-.06,.09,z+.01],[l-.06,2.24,z+.01],[x+.07,2.24,z+.01]],i===3?'#a48276':'#755661','#986c73',.7);
 }
 face(c,p,[[-2.55,.008,-.42],[2.2,.008,-.42],[2.68,.008,1.24],[-2.1,.008,1.24]],'#3e394b6f','#b0827b6f');
 // Lid and cabinet faces; several planes mean no generic 2D background art.
 face(c,p,[[-2.55,0,-1.05],[2.55,0,-1.05],[2.55,1.61,-1.05],[-2.55,1.61,-1.05]],'#594552','#b2917e');
 face(c,p,[[-2.55,1.61,-1.05],[2.55,1.61,-1.05],[2.50,1.61,.13],[-2.50,1.61,.13]],'#8e6d64','#c69b7c');
 face(c,p,[[2.55,0,-1.05],[2.50,0,.13],[2.50,1.61,.13],[2.55,1.61,-1.05]],'#544352','#a57b6d');
 face(c,p,[[-2.50,0,.13],[2.50,0,.13],[2.50,1.54,.13],[-2.50,1.54,.13]],'#534052','#96808c');
 face(c,p,[[-2.34,.84,.13],[2.34,.84,.13],[2.27,.84,.90],[-2.31,.84,.90]],'#cbb79e','#8a6d64');
 face(c,p,[[-2.31,.72,.90],[2.27,.72,.90],[2.27,.84,.90],[-2.31,.84,.90]],'#504259','#a6887b');
 const white=[0,2,4,5,7,9,11],base=48;
 const isKey=m=>active.some(e=>e.voice==='piano'&&e.midi===m);
 for(let i=0;i<22;i++){
  const x=-2.25+i*.202,z=.17,m=base+12*Math.floor(i/7)+white[i%7];
  face(c,p,[[x,.852,z],[x+.185,.852,z],[x+.177,.852,.87],[x,.852,.87]],isKey(m)?'#fff0b7':'#e3d0bc','#8c7a7a',.45);
 }
 for(let i=0;i<21;i++)if(i%7!==2&&i%7!==6){
  const x=-2.25+i*.202,z=.17,m=base+12*Math.floor(i/7)+white[i%7]+1;
  face(c,p,[[x+.15,.88,z],[x+.254,.88,z],[x+.242,.88,.54],[x+.147,.88,.54]],isKey(m)?'#ecd3a0':'#4c4052','#393443',.45);
 }
 // Raised score boards in two pages with etched ordinal stave lines.
 face(c,p,[[-.88,1.66,-.14],[.89,1.66,-.14],[.89,2.23,-.42],[-.88,2.23,-.42]],'#f4d9a8','#a57f6d');
 for(let i=1;i<5;i++){
  const y=1.69+i*.101,z=-.15-i*.045;
  face(c,p,[[-.78,y,z],[.79,y,z]],null,'#bb9783',.64);
 }
 face(c,p,[[0,1.67,-.14],[0,2.23,-.42]],null,'#aa856f',.84);
 const mark=p.p(1.05,1.43,.35),score=p.p(-.03,2.23,-.4),lifted=Number.isFinite(v.playMs)&&active.some(e=>e.voice!=='piano');
 for(const [k,ink] of [[-.96,'#dfaf95'],[1.01,'#ebcc90']]){
  const a=p.p(k,1.83,-.31),b=p.p(k,1.12,-.12);
  line(c,b.x,b.y,a.x,a.y,ink,2);
  dot3(c,a.x,a.y,lifted?3.4:2.1,lifted?'#fff2bd':ink);
 }
 dot3(c,mark.x,mark.y,2.1,'#e3c597');
 text(c,'词谱升降架',score.x,Math.max(47,score.y-5),'#ffe9bc',9);
}
export function drawAriaProsodyStudio(c,p,v){
 stage(c,p,v);
 const {w,h,left,right,deck}=p,y0=h-118,y1=h-93,total=v.study.durationMs||1,
  x=t=>left+(right-left)*clamp(t,0,total)/total,events=v.plan?.events??[];
 text(c,'谱音不移 · 独立写入词片',w/2,25,'#fce3b3',12);
 for(const q of p.lifts){
  const n=(v.study.notes??[]).find(k=>k.id===q.value);
  const written=v.written?.[q.value],active=v.note===q.value;
  if(written){
   box(c,q.left,q.top,q.w,q.h,active?'#edd0a7':'#474e5f',active?'#ffebcc':'#aaa0ae');
   const ink=active?'#393245':'#f5e3d2';
   text(c,v.noteLabel(n),q.x,q.y-3,ink,10);
   text(c,String(written).slice(0,7),q.x,q.y+11,ink,8);
  }else chip(c,q,v.noteLabel(n),active);
 }
 box(c,left-8,y0-10,right-left+16,47,'#38475a','#77838d',6);
 for(const e of events){
  const piano=e.voice==='piano',y=piano?y1:y0+2,active=on(e,v.playMs),a=e.atMs,b=e.atMs+e.durationMs;
  if(!piano&&e.segments?.length>1){
   for(const [i,s] of e.segments.entries()){
    const live=Number.isFinite(v.playMs)&&v.playMs>=s.atMs&&v.playMs<s.atMs+s.durationMs;
    line(c,x(s.atMs),y,x(s.atMs+s.durationMs),y,live?'#fff0ad':i?'#d7b3d6':'#a4dbc9',live?4:2.8);
   }
  }else line(c,x(a),y,x(b),y,active?'#fff0ad':piano?'#e6bd93':'#a4dbc9',active?4:2.2);
  dot3(c,x(a),y,piano?1.7:2.3,piano?'#e4b78c':'#c4dfc9');
  for(const k of (e.segments??e.knots??[]).slice(1)){
   const time=k.atMs??k.startMs??null;
   if(Number.isFinite(time)&&time>=a&&time<b){
    line(c,x(time),y-6,x(time),y+5,'#f6d9aa',1,[2,2]);
   }
  }
 }
 if(Number.isFinite(v.playMs))line(c,x(v.playMs),y0-8,x(v.playMs),y1+6,'#ffe6bc',1.3);
 for(const q of p.slips)chip(c,q,v.valueLabel(q.value),q.value===v.value);
 text(c,'原创练习时钟 · 与专业录音时间轴独立',w/2,h-9,'#f0e0c9',9);
}
