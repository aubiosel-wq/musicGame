const places=[{id:'shelves',label:'曲目架',x:-3.75,z:1.6},{id:'stage',label:'分部试听台',x:0,z:-1.74},{id:'decision',label:'选曲席',x:3.75,z:1.6}];
const ways={shelves:['stage'],stage:['shelves','decision'],decision:['stage']};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const keep=(id,ids)=>ids.includes(id)?id:null;
const middle=t=>[t.x+t.w/2,t.y+t.h/2];
export function projectChoralRepertoireHall(width,height,study,view={}){
 const w=Number(width),h=Number(height),cards=Array.isArray(study?.cards)?study.cards:[];
 const since=Array.isArray(study?.windows)?study.windows:[];
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<224||h<308||cards.length!==4||since.length!==3||cards.some(c=>typeof c.id!=='string'))return {available:false,width:w,height:h,targets:[]};
 const station=keep(view.station,Object.keys(ways))??'shelves',high=view.viewpoint==='gallery',yaw=high?.20:-.27,co=Math.cos(yaw),si=Math.sin(yaw),scale=Math.min(w/13.7,h/12.3,(h-134)/8.4);
 function P(x,y,z){const u=x*co-z*si,d=x*si+z*co,q=clamp(1.06-.058*d-.035*y,.60,1.58);return [w*.5+u*scale/q,h*.405+(d*(high?.52:.36)-y*(high?.77:.92))*scale/q,q];}
 const marks=places.map((pos,i)=>({kind:'station',value:pos.id,label:pos.label,x:w*(.176+.324*i)-31,y:38,w:62,h:44,anchor:P(pos.x,.89,pos.z),allowed:ways[station].includes(pos.id)}));
 const tags=cards.map((card,i)=>({kind:'score',value:card.id,label:card.label,x:w*(.128+.248*i)-23,y:h*.42,w:46,h:44,anchor:P(-4.46+i*1.24,1.61,1.48),allowed:station==='shelves'||!Array.isArray(view.opened)||view.opened.includes(card.id)}));
 const visible=Array.isArray(view.opened)&&!view.opened.includes(view.visibleCard)?null:view.visibleCard;
 const paper=cards.find(card=>card.id===visible)??null,dest=keep(view.destination,ways[station]);
 const written=view.draft?.caseId===study.id&&view.draft.card===paper?.id?since.find(q=>q.id===view.draft.window)??null:null;
 return {available:true,width:w,height:h,P,station,high,tags,marks,paper,windows:since,written,destination:dest,selected:keep(view.score,tags.map(t=>t.value)),targets:[...marks.filter(t=>t.allowed),...tags.filter(t=>t.allowed)]};
}
export function hitChoralRepertoireHall(s,x,y){
 if(!s?.available||!Number.isFinite(x)||!Number.isFinite(y))return null;
 const t=s.targets.find(t=>x>=t.x&&x<t.x+t.w&&y>=t.y&&y<t.y+t.h);
 return t?{kind:t.kind,value:t.value}:null;
}
function poly(c,ps,fill,edge,weight=1){
 c.beginPath();c.moveTo(...ps[0].slice(0,2));for(const p of ps.slice(1))c.lineTo(...p.slice(0,2));c.closePath();
 if(fill){c.fillStyle=fill;c.fill();}if(edge){c.strokeStyle=edge;c.lineWidth=weight;c.stroke();}
}
function line(c,ps,color,w=1,dashes=[]){c.beginPath();c.moveTo(...ps[0].slice(0,2));for(const p of ps.slice(1))c.lineTo(...p.slice(0,2));c.strokeStyle=color;c.lineWidth=w;c.setLineDash(dashes);c.stroke();c.setLineDash([]);}
function text(c,value,x,y,color='#ebe7e7',font='600 12px system-ui',align='center'){
 c.textBaseline='middle';c.textAlign=align;c.font=font;c.fillStyle=color;c.fillText(value,x,y);
}
function bulb(c,p,r,color){c.beginPath();c.arc(p[0],p[1],r,0,Math.PI*2);c.fillStyle=color;c.fill();}
function block(c,P,x,y,z,w,h,d,cols){
 const a=P(x,y,z),b=P(x+w,y,z),e=P(x,y+h,z),f=P(x+w,y+h,z),g=P(x+w,y+h,z+d),k=P(x,y+h,z+d),j=P(x+w,y,z+d);
 poly(c,[b,j,g,f],cols[1],'#272839');poly(c,[a,b,f,e],cols[0],'#282737');poly(c,[e,f,g,k],cols[2],'#302d40');
}
function architecture(c,s){
 const {P,width:w,height:h}=s;
 const dark=c.createLinearGradient(0,0,0,h);dark.addColorStop(0,'#37384a');dark.addColorStop(.53,'#262a3c');dark.addColorStop(1,'#1c2030');c.fillStyle=dark;c.fillRect(0,0,w,h);
 const floor=c.createLinearGradient(0,h*.18,0,h*.76);floor.addColorStop(0,'#54505f');floor.addColorStop(1,'#2b3043');
 poly(c,[P(-6.25,0,-4.55),P(6.25,0,-4.55),P(6.25,0,4.38),P(-6.25,0,4.38)],floor,'#7a7183');
 for(let z=-4;z<=4;z++)line(c,[P(-6.25,.007,z),P(6.25,.007,z)],'#625b6f',.68);
 for(let x=-6;x<=6;x++)line(c,[P(x,.008,-4.55),P(x,.008,4.38)],'#625b6f',.65);
 poly(c,[P(-6.25,.02,-4.55),P(6.25,.02,-4.55),P(6.25,3.72,-4.55),P(-6.25,3.72,-4.55)],'#424055','#615a72');
 for(let x=-6;x<=6.01;x+=1.2){
  block(c,P,x,.01,-4.49,.115,3.49,.28,['#766678','#54475f','#857386']);
  const end=P(x+.05,3.27,-4.44);bulb(c,end,1.6,'#dcc19d');
 }
 for(const x of [-4.9,4.9]){
  line(c,[P(x,.02,-3.9),P(x,.02,3.1)],'#7b777f',1,[3,4]);
  line(c,[P(x+.13,.019,-3.9),P(x+.13,.019,3.1)],'#706d7f',.8,[1,5]);
 }
 for(const t of places.filter(t=>t.id!=='stage')){
  const marked=s.destination===t.id||s.station===t.id,curve=[P(t.x,.07,t.z),P(t.x*.57,.07,.79),P(0,.07,-1.74)];
  line(c,curve,marked?'#d6bda4':'#8e8999',marked?2:1.15,marked?[]:[3,4]);
 }
 for(const x of [-4.95,-3.71,-2.47,-1.23]){
  block(c,P,x,.13,1.43,1,1.74,.46,['#5d5264','#3f3b50','#857488']);
  block(c,P,x+.09,.26,1.38,.82,1.29,.09,['#746573','#49465f','#a08b93']);
  line(c,[P(x+.21,.92,1.36),P(x+.80,.92,1.36)],'#c0aba8',1.05);bulb(c,P(x+.5,1.42,1.35),1.5,'#d7c2ae');
 }
 block(c,P,-1.44,.06,-2.41,2.88,.21,1.82,['#746276','#4c4057','#9a808b']);
 block(c,P,2.73,.07,1.11,1.99,.55,1.20,['#6f6075','#50455c','#a78c96']);
 block(c,P,2.60,.64,1.02,2.25,.15,1.37,['#8c7483','#5a4d66','#ad929c']);
 for(const [bank,start] of [[0,-1.13],[1,.18]])for(let j=0;j<3;j++){
  const x=start+j*.49,z=-1.91+bank*.23;block(c,P,x,.28,z,.31,.27,.34,bank?['#74677e','#574861','#8c7a89']:['#596979','#445367','#8394a0']);
  bulb(c,P(x+.14,.62,z+.06),2.05,bank?'#c9aabc':'#a8c6c9');
 }
 const one=places.find(t=>t.id===s.station);bulb(c,P(one.x,.91,one.z),3.6,'#f1d4a5');
}
const pitchNames=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const pitch=n=>pitchNames[((n%12)+12)%12]+(Math.floor(n/12)-1);
function scoreBoard(c,s){
 const {width:w,height:h,windows,paper}=s,first=windows[0].fromTick,last=windows.at(-1).toTick;
 const lowY=h*.665;
 function S(t,row,lift=0){const f=clamp((t-first)/(last-first),0,1),q=1+(row-.5)*.085+(f-.5)*(s.high?.045:-.07);return [w*.5+((f-.5)*w*.805+(row-.5)*7)/q,lowY+row*(s.high?33:39)+(f-.5)*(s.high?9:-10)-lift];}
 const band=(a,b,front,back)=>[S(a,front),S(b,front),S(b,back),S(a,back)];
 poly(c,band(first,last,-.14,1.76),'#222635','#7c7284',1.15);
 poly(c,band(first,last,.03,.69),'#2b3948','#4e6474',.85);poly(c,band(first,last,.89,1.54),'#403444','#72586f',.85);
 text(c,'上',12,Math.round(S(first,.34)[1]),'#c7dfdc','650 11px system-ui','left');text(c,'下',12,Math.round(S(first,1.22)[1]),'#ead0df','650 11px system-ui','left');
 for(let t=first;t<=last;t++){const hard=windows.some(b=>b.fromTick===t||b.toTick===t);line(c,[S(t,.02),S(t,1.55)],hard?'#a392ab':'#5c526b',hard?1.1:.65);}
 for(const [i,b] of windows.entries()){
  const center=S((b.fromTick+b.toTick)/2,1.75);
  text(c,'小节 '+(i+1),center[0],center[1]+8,'#ded9e2','600 10px system-ui');
 }
 if(!paper){text(c,'先在曲目架翻开一张谱卡',w*.5,lowY+29,'#dbcbd0','650 12px system-ui');return;}
 text(c,paper.label+' · 同一时间尺',12,lowY-17,'#f3d7ba','650 11px system-ui','left');
 const voices=[{notes:paper.upper,row:.36,color:'#9dc1c1',base:65},{notes:paper.lower,row:1.22,color:'#d2a9c0',base:56}];
 for(const v of voices)for(const n of v.notes){
  if(![n.atTick,n.endTick,n.midi].every(Number.isFinite)||n.endTick<=n.atTick)continue;
  const lift=clamp((n.midi-v.base)*.59,-6,6),a=S(n.atTick,v.row,lift),b=S(n.endTick,v.row,lift),len=Math.abs(b[0]-a[0]);
  poly(c,[[a[0]+.6,a[1]-4],[b[0]-.7,b[1]-4],[b[0]-.7,b[1]+3],[a[0]+.6,a[1]+3]],v.color,'#303246',.55);
  if(len>=14)text(c,pitch(n.midi),(a[0]+b[0])/2,(a[1]+b[1])/2-9,v.color,'600 8px system-ui');
 }
 if(s.written)poly(c,band(s.written.fromTick,s.written.toTick,-.045,1.63),null,'#f0d6a6',1.6);
}
function plaque(c,t,on,prepared,focused){
 const {x,y,w,h}=t,locked=!t.allowed&&!on;
 const fill=on?'#68534f':prepared?'#514859':locked?'#373647':'#3d4156';
 poly(c,[[x,y+5],[x+5,y],[x+w-5,y],[x+w,y+5],[x+w,y+h-5],[x+w-5,y+h],[x+5,y+h],[x,y+h-5]],fill,on||focused?'#f6d9ac':prepared?'#d0b8ac':'#928699',on||focused?2:1.05);
 const headline=t.kind==='score'?'卡 '+t.value.toUpperCase():t.label;
 text(c,headline,x+w/2,y+17,'#f3e9df','650 11px system-ui');
 text(c,on?'在此':prepared?'已选':locked?(t.kind==='score'?'未翻阅':'暂不可达'):'可选',x+w/2,y+31,on?'#ffe3bd':'#dbcfda','550 9px system-ui');
 if(focused)line(c,[[x+6,y+h-4],[x+w-6,y+h-4]],'#f8deb4',1,[2,3]);
}
export function drawChoralRepertoireHall(canvas,study,view={}){
 const w=canvas?.clientWidth??0,h=canvas?.clientHeight??0,s=projectChoralRepertoireHall(w,h,study,view);
 if(!s.available)return s;
 let c;try{c=canvas.getContext('2d');}catch{return {...s,available:false,targets:[]};}
 if(!c)return {...s,available:false,targets:[]};
 const dpr=clamp(Number(globalThis.devicePixelRatio)||1,1,2),bw=Math.round(w*dpr),bh=Math.round(h*dpr);
 if(canvas.width!==bw)canvas.width=bw;if(canvas.height!==bh)canvas.height=bh;
 c.setTransform(bw/w,0,0,bh/h,0,0);c.lineCap='round';c.lineJoin='round';architecture(c,s);
 const focus=view.focus??view.focusedTarget;
 text(c,s.high?'GALLERY / 看台视角':'AISLE / 走廊视角',12,19,'#dcd2da','650 10px system-ui','left');
 for(const t of [...s.marks,...s.tags]){
  const isStation=t.kind==='station',[x,y]=middle(t),current=isStation&&s.station===t.value,chosen=isStation?s.destination===t.value:s.selected===t.value,focused=focus?.kind===t.kind&&focus.value===t.value;
  const elbow=[t.anchor[0],(t.anchor[1]+y)*.5];line(c,[t.anchor,elbow,[x,y]],current||chosen?'#d5b69f':'#8c8499',current||chosen?1.2:.8,[2,4]);
  plaque(c,t,current,chosen,focused);
 }
 scoreBoard(c,s);return s;
}
