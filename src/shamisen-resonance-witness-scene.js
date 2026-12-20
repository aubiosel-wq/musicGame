const spec={
 early:{short:'较早窗',ink:'#efcb9a'},
 late:{short:'后段窗',ink:'#b5dccd'},
 whole:{short:'全段',ink:'#b9cde4'},
};
const order=['early','late','whole'];
const anchors=[[-3.15,.78,3.02],[0,.78,3.10],[3.15,.78,3.02]];
const eyes={bench:[-2.2,7.9,12.1],body:[2.32,9.1,11.36]};
const sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>{const r=Math.hypot(...v);return v.map(x=>x/r);};
function approvedWindow(study,id){
 if(!Object.hasOwn(spec,id)||!Array.isArray(study?.windows))return null;
 return study.windows.find(w=>w.id===id&&Number.isFinite(w.fromMs)&&Number.isFinite(w.toMs)&&w.fromMs>=0&&
  w.toMs>w.fromMs&&w.toMs<=study.durationMs)??null;
}
export function projectShamisenWitness(w,h,study,view={}){
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<248||h<300||!(study?.durationMs>0)||
  !order.every(id=>approvedWindow(study,id)))return {available:false,targets:[]};
 const viewpoint=view.viewpoint==='body'?'body':'bench', camera=eyes[viewpoint],front=unit(sub([0,1.13,0],camera));
 const right=unit(cross(front,[0,1,0])),up=cross(right,front);
 const raw=p=>{const a=sub(p,camera),z=dot(a,front);return {x:dot(a,right)/z,y:-dot(a,up)/z,z};};
 const corners=[];
 for(const x of [-4.35,4.35])for(const y of [0,3.92])for(const z of [-2.95,3.32])corners.push(raw([x,y,z]));
 const xs=corners.map(q=>q.x),ys=corners.map(q=>q.y),left=Math.min(...xs),rightEdge=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
 const scale=Math.min((w-36)/(rightEdge-left),(h-131)/(bottom-top)),ox=w/2-(left+rightEdge)/2*scale,oy=(h+1)/2-(top+bottom)/2*scale;
 const point=p=>{const q=raw(p);return {x:ox+q.x*scale,y:oy+q.y*scale,z:q.z};};
 const targets=anchors.map((a,i)=>{const p=point(a);return {kind:'window',value:order[i],x:p.x-27,y:p.y-22,w:54,h:44};});
 return {available:true,w,h,viewpoint,point,targets};
}
export function hitShamisenWitness(shape,x,y){
 if(!shape?.available||!Number.isFinite(x)||!Number.isFinite(y))return null;
 const t=shape.targets.find(q=>x>=q.x&&x<q.x+q.w&&y>=q.y&&y<q.y+q.h);
 return t?{kind:t.kind,value:t.value}:null;
}
function poly(c,p,ink){
 c.beginPath();c.moveTo(p[0].x,p[0].y);for(const q of p.slice(1))c.lineTo(q.x,q.y);
 c.closePath();c.fillStyle=ink;c.fill();
}
function line(c,p,ink,width=1,dashes=[]){
 if(p.length<2)return;
 c.beginPath();c.moveTo(p[0].x,p[0].y);for(const q of p.slice(1))c.lineTo(q.x,q.y);
 c.strokeStyle=ink;c.lineWidth=width;c.setLineDash(dashes);c.stroke();c.setLineDash([]);
}
function txt(c,word,x,y,ink='#f5e8d4',size=10.5,align='left',weight=620){
 c.fillStyle=ink;c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillText(word,x,y);
}
function box(c,{x,y,w,h},fill,stroke=null){
 c.fillStyle=fill;c.fillRect(x,y,w,h);
 if(stroke){c.lineWidth=1;c.strokeStyle=stroke;c.strokeRect(x+.5,y+.5,w-1,h-1);}
}
function dotAt(c,p,r,fill,edge=null){
 c.beginPath();c.arc(p.x,p.y,r,0,Math.PI*2);c.fillStyle=fill;c.fill();
 if(edge){c.lineWidth=1;c.strokeStyle=edge;c.stroke();}
}
function instrument(c,P){
 const q=(x,y,z)=>P([x,y,z]),base=.36,table=1.03;
 const floor=[q(-4.25,base,-2.63),q(4.25,base,-2.63),q(4.25,base,2.98),q(-4.25,base,2.98)];
 const tray=[q(-4.12,table,-2.60),q(4.11,table,-2.60),q(4.11,table,2.90),q(-4.12,table,2.90)];
 poly(c,[floor[0],floor[1],q(4.25,3.49,-2.63),q(-4.25,3.49,-2.63)],'#344749');
 for(let x=-3.97;x<4.14;x+=.46)line(c,[q(x,table,-2.615),q(x,3.44,-2.615)],'#68837b83',.7);
 poly(c,[floor[2],floor[3],tray[3],tray[2]],'#364e48');
 poly(c,[floor[1],floor[2],tray[2],tray[1]],'#273c3c');
 poly(c,tray,'#526761');
 line(c,[tray[3],tray[2]],'#a8a886',1.3);
 for(let x=-3.88;x<3.99;x+=.66)line(c,[q(x,table+.006,-2.57),q(x,table+.006,2.85)],'#82928161',.65);
 const z0=-.87,z1=.66;
 const plank=(a,b,h)=>[q(a,h,z0),q(b,h,z0),q(b,h,z1),q(a,h,z1)];
 poly(c,plank(-3.62,3.92,1.052),'#344641');
 const baseBody=[[1.32,-1.59],[3.57,-1.57],[3.9,-1.29],[3.9,.95],[3.62,1.27],[1.34,1.28],[1.07,.98],[1.07,-1.27]];
 const rim=y=>baseBody.map(([x,z])=>q(x,y,z));
 const sides=rim(1.10),cover=rim(1.50);
 for(const i of [2,3,4,5])poly(c,[sides[i-1],sides[i],cover[i],cover[i-1]],i%2?'#694f45':'#503d39');
 poly(c,cover,'#8b6b54');
 const faceTop=baseBody.map(([x,z])=>q(2.47+(x-2.47)*.90,1.510,-.16+(z+.16)*.90));
 poly(c,faceTop,'#e4d4b4');
 line(c,[faceTop[5],faceTop[4],faceTop[3]],'#f4e7cb',.8);
 const neck=[q(-3.55,1.45,-.33),q(1.24,1.45,-.33),q(1.24,1.45,.12),q(-3.55,1.45,.12)];
 poly(c,[q(-3.55,1.18,.12),q(1.24,1.18,.12),neck[2],neck[3]],'#614b41');
 poly(c,neck,'#92725a');line(c,[neck[3],neck[2]],'#b89977',.8);
 poly(c,[q(-3.84,1.52,-.46),q(-3.25,1.52,-.42),q(-3.20,1.52,.18),q(-3.77,1.52,.26)],'#7e6053');
 for(const z of [-.26,-.10,.05]){
  line(c,[q(-3.60,1.55,z),q(1.07,1.55,z),q(3.60,1.58,z)],'#f7e1b4',.92);
  dotAt(c,q(3.62,1.57,z),1.4,'#a58258');
 }
 const contact=q(-3.19,1.66,-.27);
 dotAt(c,contact,5.25,'#f2c792','#593f34');
 const callout=q(-2.78,2.63,-1.03);
 line(c,[contact,callout],'#f1c793',1.15);
 txt(c,'接触区示意',callout.x,callout.y-7,'#ffe0aa',9.5,'center',710);
}
export function drawShamisenWitness(c,shape,study,view={}){
 if(!c||!shape?.available)return;
 const {point:P,w,h,viewpoint}=shape;
 const selected=approvedWindow(study,view.selectedWindow),written=approvedWindow(study,
  view.draft?.caseId===study.id?view.draft.witnessWindow:null);
 // Neither the listening card, current sound, playhead, waveform nor verdict is
 // accepted by the scene. This is only the physical diorama and public ruler.
 const bg=c.createLinearGradient(0,0,0,h);
 bg.addColorStop(0,'#435d5b');bg.addColorStop(.54,'#344c49');bg.addColorStop(1,'#23383b');
 c.fillStyle=bg;c.fillRect(0,0,w,h);
 box(c,{x:13,y:14,w:18,h:2},'#efd4a2');
 txt(c,viewpoint==='body'?'琴胴角度 · 独立看时间窗':'工作台 · 不显示匿名样本答案',37,15,'#ffe1ac',11.7,'left',740);
 txt(c,'形体为原创示意，不按实际配件比例',13,38,'#e2eadb',10.0);
 instrument(c,P);
 const left=17,right=w-17,y=h-63,duration=study.durationMs;
 const time=ms=>left+(right-left)*ms/duration;
 line(c,[{x:left,y},{x:right,y}],'#bfccc2',1);
 for(let i=0;i<=5;i++){
  const x=left+(right-left)*i/5;
  line(c,[{x,y:y-4},{x,y:y+4}],'#a7bdb0',.8);
 }
 if(selected)line(c,[{x:time(selected.fromMs),y:y+9},{x:time(selected.toMs),y:y+9}],spec[selected.id].ink,2);
 if(written)line(c,[{x:time(written.fromMs),y:y-8},{x:time(written.toMs),y:y-8}],spec[written.id].ink,2.7,[3,2]);
 for(const t of shape.targets){
  const on=t.value===selected?.id, marked=t.value===written?.id, chip=spec[t.value];
  box(c,t,on?'#efd1a7':'#364e50',on?'#ffebc6':chip.ink);
  txt(c,chip.short,t.x+t.w/2,t.y+14,on?'#273b3b':chip.ink,10.4,'center',760);
  txt(c,marked?'已写':on?'预选':'观察',t.x+t.w/2,t.y+31,on?'#384441':'#d8e9df',8.9,'center',650);
 }
 txt(c,'0 ms',left,y+21,'#dce8d7',9.1);txt(c,duration+' ms',right,y+21,'#dce8d7',9.1,'right');
 txt(c,'下实线：预选    上虚线：已写',w/2,h-20,'#d7e5d6',9.5,'center');
}
