const places=[{id:'shelves',label:'原谱架',x:-3.9,z:1.6},{id:'stage',label:'排练席',x:0,z:-1.78},{id:'decision',label:'选曲台',x:3.9,z:1.6}];
const ways={shelves:['stage'],stage:['shelves','decision'],decision:['stage']};
const palette={a:'#e0c48e',b:'#b6cbd0',c:'#c6b6d5'};
const pitchNames=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const pitch=m=>pitchNames[((m%12)+12)%12]+(Math.floor(m/12)-1);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const middle=t=>[t.x+t.w/2,t.y+t.h/2];
const keep=(x,ys)=>ys.includes(x)?x:null;
export function projectScoreCoverageStage(width,height,study,view={}){
 const w=Number(width),h=Number(height),cards=Array.isArray(study?.cards)?study.cards:[],windows=Array.isArray(study?.windows)?study.windows:[],roster=Array.isArray(study?.chairs)?study.chairs:[];
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<224||h<324||cards.length!==3||windows.length!==3||roster.length!==3)return {available:false,width:w,height:h,targets:[]};
 const station=keep(view.station,Object.keys(ways))??'shelves',high=view.viewpoint==='gallery',yaw=high?.20:-.30,co=Math.cos(yaw),si=Math.sin(yaw),scale=Math.min(w/13.88,h/12.6,(h-143)/8.88);
 const absent=view.mode==='absent'?keep(study.brief?.absentChair,roster.map(c=>c.id)):null;
 function P(x,y,z){const u=x*co-z*si,d=x*si+z*co,q=clamp(1.07-.056*d-.03*y,.63,1.55);return [w*.5+u*scale/q,h*.417+(d*(high?.53:.39)-y*(high?.74:.91))*scale/q,q];}
 const seats=roster.map((c,i)=>({id:c.id,label:c.label,absent:c.id===absent,x:(i-1)*1.37,z:-1.22-Math.abs(i-1)*.14}));
 const marks=places.map((p,i)=>({kind:'station',value:p.id,label:p.label,x:w*(.173+.327*i)-31,y:38,w:62,h:44,allowed:ways[station].includes(p.id),anchor:P(p.x,.8,p.z)}));
 const tags=cards.map((c,i)=>({kind:'score',value:c.id,label:c.label,x:w*(.184+.316*i)-26,y:h*.409,w:52,h:44,allowed:station==='shelves'||!Array.isArray(view.opened)||view.opened.includes(c.id),anchor:P(-4.56+i*1.1,1.38,1.2)}));
 const card=cards.find(c=>c.id===view.visibleCard)??null;
 const written=view.draft?.caseId===study.id&&view.draft.card===card?.id?windows.find(x=>x.id===view.draft.window)??null:null;
 return {available:true,width:w,height:h,P,station,high,seats,absent,marks,tags,card,windows,written,notes:card&&Array.isArray(study.notes)?study.notes:[],destination:keep(view.destination,ways[station]),selected:keep(view.score,tags.map(t=>t.value)),targets:[...marks.filter(t=>t.allowed),...tags.filter(t=>t.allowed)]};
}
export function hitScoreCoverageStage(s,x,y){
 if(!s?.available||!Number.isFinite(x)||!Number.isFinite(y))return null;
 const t=s.targets.find(t=>x>=t.x&&x<t.x+t.w&&y>=t.y&&y<t.y+t.h);
 return t?{kind:t.kind,value:t.value}:null;
}
function poly(c,ps,fill,edge,weight=1){
 c.beginPath();c.moveTo(...ps[0].slice(0,2));for(const p of ps.slice(1))c.lineTo(...p.slice(0,2));c.closePath();
 if(fill){c.fillStyle=fill;c.fill();}if(edge){c.strokeStyle=edge;c.lineWidth=weight;c.stroke();}
}
function line(c,ps,color,width=1,dash=[]){c.beginPath();c.moveTo(...ps[0].slice(0,2));for(const p of ps.slice(1))c.lineTo(...p.slice(0,2));c.setLineDash(dash);c.strokeStyle=color;c.lineWidth=width;c.stroke();c.setLineDash([]);}
function text(c,label,x,y,color='#eee9dc',font='600 12px system-ui',align='center'){c.textAlign=align;c.textBaseline='middle';c.font=font;c.fillStyle=color;c.fillText(label,x,y);}
function dot(c,p,r,color){c.beginPath();c.arc(p[0],p[1],r,0,Math.PI*2);c.fillStyle=color;c.fill();}
function block(c,P,x,y,z,w,h,d,col){
 const a=P(x,y,z),b=P(x+w,y,z),e=P(x,y+h,z),f=P(x+w,y+h,z),g=P(x+w,y+h,z+d),k=P(x,y+h,z+d),j=P(x+w,y,z+d);
 poly(c,[b,j,g,f],col[1],'#25323d');poly(c,[a,b,f,e],col[0],'#293842');poly(c,[e,f,g,k],col[2],'#303e46');
}
function chair(c,s,v){
 const {P}=s,{x,z}=v,hue=palette[v.id]??'#cdd5cd';
 block(c,P,x-.29,.26,z-.21,.58,.17,.49,['#6a7776','#465460','#83918a']);
 block(c,P,x-.23,.43,z-.24,.46,.54,.10,['#596f74','#3d535c','#80928b']);
 for(const dx of [-.19,.19])line(c,[P(x+dx,.06,z+.23),P(x+dx,.32,z+.23)],'#9aa69b',1.08);
 if(v.absent){poly(c,[P(x-.27,.48,z+.06),P(x+.27,.48,z+.06),P(x+.27,.97,z+.06),P(x-.27,.97,z+.06)],null,hue,1.3);}
 else{block(c,P,x-.18,.48,z+.06,.36,.50,.25,['#758986','#556b72',hue]);dot(c,P(x,1.07,z+.17),4.3,hue);}
 const p=P(x,1.37,z+.02);text(c,String(v.id).toUpperCase()+(v.absent?(s.width<270?' 空':' 空席'):''),p[0],p[1],hue,'650 10px system-ui');
}
function room(c,s){
 const {P,width:w,height:h}=s,g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#435759');g.addColorStop(.52,'#263741');g.addColorStop(1,'#1b303a');c.fillStyle=g;c.fillRect(0,0,w,h);
 const shade=c.createLinearGradient(0,h*.16,0,h*.71);shade.addColorStop(0,'#627577');shade.addColorStop(1,'#31474d');
 poly(c,[P(-6.25,0,-4.2),P(6.25,0,-4.2),P(6.25,0,4.1),P(-6.25,0,4.1)],shade,'#7a8e8a');
 poly(c,[P(-6.25,0,-4.2),P(6.25,0,-4.2),P(6.25,3.65,-4.2),P(-6.25,3.65,-4.2)],'#455d60','#657e7c');
 for(let x=-6;x<=6;x++)line(c,[P(x,.007,-4.2),P(x,.007,4.1)],'#657a7c',.65);
 for(let z=-4;z<=4;z++)line(c,[P(-6.25,.008,z),P(6.25,.008,z)],'#657a7c',.68);
 for(let x=-6;x<=6.01;x+=1.35){block(c,P,x,.04,-4.08,.12,3.45,.22,['#758787','#5b7376','#9aa5a0']);dot(c,P(x+.05,3.27,-4.05),1.7,'#e5d8ad');}
 for(const p of places.filter(p=>p.id!=='stage')){const on=s.station===p.id||s.destination===p.id;line(c,[P(p.x,.04,p.z),P(p.x*.51,.04,.46),P(0,.04,-1.78)],on?'#dac9a6':'#899592',on?2.1:1.2,on?[]:[3,4]);}
 for(let i=0;i<3;i++){const x=-4.98+i*1.10;block(c,P,x,.08,1.15,.87,1.56,.76,['#60747a','#3f5964','#86958d']);line(c,[P(x+.13,.89,1.14),P(x+.73,.89,1.14)],'#b9c2ad',1.02);}
 block(c,P,-2.32,.05,-2.53,4.64,.18,2.16,['#788680','#4e666d','#9aa294']);
 block(c,P,2.89,.06,1.05,1.91,.66,1.03,['#6e8382','#53696e','#9ba99a']);block(c,P,2.80,.73,.98,2.08,.13,1.19,['#7c908c','#597177','#aab29f']);
 for(const v of [...s.seats].sort((a,b)=>P(b.x,.2,b.z)[2]-P(a.x,.2,a.z)[2]))chair(c,s,v);
 const p=places.find(p=>p.id===s.station);dot(c,P(p.x,.86,p.z+.49),3.2,'#f2d9a2');
}
function timeline(c,s){
 const {width:w,height:h,card,windows}=s,first=windows[0].fromTick,last=windows.at(-1).toTick,y=h*.651;
 const S=(tick,row,lift=0)=>{const f=clamp((tick-first)/(last-first),0,1),q=1+(row-.54)*.067+(f-.5)*(s.high?.05:-.062);return [w*.5+((f-.5)*w*.805+(row-.54)*8)/q,y+row*(s.high?31:36)+(f-.5)*(s.high?8:-8)-lift];};
 const polygon=(a,b,lo,hi)=>[S(a,lo),S(b,lo),S(b,hi),S(a,hi)];
 poly(c,polygon(first,last,-.16,2.05),'#26343f','#6e8285',1.12);
 poly(c,polygon(first,last,.04,.70),'#314653','#657e82',.84);poly(c,polygon(first,last,.85,1.50),'#394653','#718588',.84);
 for(let t=first;t<=last;t++){const border=windows.some(x=>x.fromTick===t||x.toTick===t);line(c,[S(t,.045),S(t,1.53)],border?'#92a1a0':'#657681',border?1.13:.67);}
 text(c,'旋',11,S(first,.36)[1],'#e2eae0','650 10px system-ui','left');text(c,'低',11,S(first,1.13)[1],'#e2eae0','650 10px system-ui','left');
 for(const [i,b] of windows.entries()){const p=S((b.fromTick+b.toTick)/2,2.02);text(c,'小节 '+(i+1),p[0],p[1]+8,'#d7e0d9','600 10px system-ui');}
 if(!card){text(c,'先在原谱架翻阅一张谱卡',w*.5,y+30,'#c8d8d5','650 12px system-ui');return;}
 text(c,card.label+' · 席号标明实际归属',12,y-17,'#eddfb9','650 11px system-ui','left');
 const index=new Map(s.notes.map(n=>[n.id,n]));
 for(const n of s.notes){
  if(![n.atTick,n.endTick,n.midi].every(Number.isFinite)||n.endTick<=n.atTick)continue;
  const owner=card.assignments?.[n.id];if(!owner)continue;
  const row=n.role==='melody'?.36:1.13,lift=clamp((n.midi-(n.role==='melody'?67:52))*.36,-4,4),a=S(n.atTick,row,lift),b=S(n.endTick,row,lift),gone=owner===s.absent,hue=palette[owner]??'#cbd5ce';
  const ribbon=[[a[0]+.35,a[1]-4],[b[0]-.35,b[1]-4],[b[0]-.35,b[1]+3],[a[0]+.35,a[1]+3]];
  if(gone){const outline=[...ribbon,ribbon[0]];line(c,outline,hue,1.1,[2,2]);}
  else poly(c,ribbon,hue,'#42545c',.63);
  if(b[0]-a[0]>=11)text(c,String(owner).toUpperCase(),(a[0]+b[0])/2,(a[1]+b[1])/2-.3,gone?hue:'#232f3a','750 8px system-ui');
  if(b[0]-a[0]>=23)text(c,pitch(n.midi),(a[0]+b[0])/2,(a[1]+b[1])/2-9,'#dae6dd','620 8px system-ui');
 }
 for(const [i,cue] of (card.printedCues??[]).entries()){
  const n=index.get(cue.noteId);if(!n)continue;
  const p=S((n.atTick+n.endTick)/2,1.73+i%2*.18);
  dot(c,p,2,'#eee4bd');text(c,'提示 '+String(cue.chair).toUpperCase(),Math.min(p[0]+6,w-36),p[1]+.1,'#eee4bd','630 9px system-ui','left');
 }
 if(s.written)poly(c,polygon(s.written.fromTick,s.written.toTick,-.04,1.92),null,'#f0d9a7',1.55);
}
function plaque(c,t,on,prepared,focused){
 const {x,y,w,h}=t,locked=!t.allowed&&!on;
 poly(c,[[x,y+5],[x+5,y],[x+w-5,y],[x+w,y+5],[x+w,y+h-5],[x+w-5,y+h],[x+5,y+h],[x,y+h-5]],on?'#5c6b60':prepared?'#4b6061':locked?'#35474e':'#3b565c',on||focused?'#f2d7a7':prepared?'#d5c59c':'#94a5a0',on||focused?2:1.05);
 const copy=t.kind==='score'?'卡 '+t.value.toUpperCase():t.label;
 text(c,copy,x+w/2,y+17,'#f5ede1','650 11px system-ui');
 text(c,on?'在此':prepared?'已选':locked?(t.kind==='score'?'未翻阅':'暂不可达'):'可选',x+w/2,y+31,on?'#ffe6b9':'#d2ded6','550 9px system-ui');
 if(focused)line(c,[[x+6,y+h-4],[x+w-6,y+h-4]],'#f4dcae',1,[2,3]);
}
export function drawScoreCoverageStage(canvas,study,view={}){
 const w=canvas?.clientWidth??0,h=canvas?.clientHeight??0,s=projectScoreCoverageStage(w,h,study,view);if(!s.available)return s;
 let c;try{c=canvas.getContext('2d');}catch{return {...s,available:false,targets:[]};}
 if(!c)return {...s,available:false,targets:[]};
 const dpr=clamp(Number(globalThis.devicePixelRatio)||1,1,2),bw=Math.round(w*dpr),bh=Math.round(h*dpr);
 if(canvas.width!==bw)canvas.width=bw;if(canvas.height!==bh)canvas.height=bh;c.setTransform(bw/w,0,0,bh/h,0,0);c.lineCap='round';c.lineJoin='round';room(c,s);
 const focus=view.focus??view.focusedTarget;
 text(c,s.high?'GALLERY / 看台视角':'AISLE / 走廊视角',12,19,'#d8e6dc','650 10px system-ui','left');
 for(const t of [...s.marks,...s.tags]){
  const isStation=t.kind==='station',[x,y]=middle(t),on=isStation&&t.value===s.station,prepared=isStation?t.value===s.destination:t.value===s.selected,focused=focus?.kind===t.kind&&focus.value===t.value;
  line(c,[t.anchor,[t.anchor[0],(t.anchor[1]+y)*.5],[x,y]],on||prepared?'#d7c79e':'#8c9e9a',on||prepared?1.16:.8,[2,4]);
  plaque(c,t,on,prepared,focused);
 }
 timeline(c,s);return s;
}
